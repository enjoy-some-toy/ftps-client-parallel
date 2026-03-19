/**
 * Download Accelerator - Core speed optimization module
 *
 * Implements multiple strategies for accelerating FTPS downloads:
 * 1. Chunk Download: Split single file into chunks for parallel download
 * 2. Parallel Files: Download multiple files simultaneously
 * 3. Auto Strategy: Automatically select optimal strategy
 */

import * as fs from 'fs';
import * as path from 'path';
import { EventEmitter } from 'events';
import chalk from 'chalk';
import {
  FileInfo,
  DownloadTask,
  ProgressInfo,
  AcceleratorOptions,
  StrategyType
} from '../types';
import { ConnectionPool, FTPSConnection } from './connection';
import { createChunks, mergeChunks, ensureDir, calculateETA, sleep } from './helpers';
import { logger } from '../utils/logger';
import { formatBytes, formatSpeed, generateId } from '../utils/formatter';

// Default options
const DEFAULT_OPTIONS: Required<Omit<AcceleratorOptions, 'onProgress' | 'onComplete' | 'onError'>> = {
  concurrent: 5,
  chunksPerFile: 8,              // Increased for better parallelism
  minChunkSize: 512 * 1024,      // 512KB - larger minimum to avoid too many small chunks
  minFileSizeForChunk: 2 * 1024 * 1024, // 2MB - only chunk larger files
  outputDir: process.cwd()
};

// Retry configuration
const MAX_RETRIES = 3;
const RETRY_DELAY = 5000; // 5 seconds

/**
 * Download Accelerator
 */
export class DownloadAccelerator extends EventEmitter {
  private pool: ConnectionPool;
  private options: Required<AcceleratorOptions>;
  private tasks: Map<string, DownloadTask> = new Map();
  private running: boolean = false;
  private activeDownloads: number = 0;

  constructor(pool: ConnectionPool, options: AcceleratorOptions = {}) {
    super();
    this.pool = pool;
    this.options = { ...DEFAULT_OPTIONS, ...options } as Required<AcceleratorOptions>;
  }

  /**
   * Add download task
   */
  addTask(file: FileInfo, localPath?: string): DownloadTask {
    const task: DownloadTask = {
      id: generateId(),
      remotePath: file.path ? path.join(file.path, file.name) : file.name,
      localPath: localPath || path.join(this.options.outputDir, file.name),
      size: file.size,
      status: 'pending',
      progress: 0,
      speed: 0,
      bytesDownloaded: 0
    };

    this.tasks.set(task.id, task);
    return task;
  }

  /**
   * Add multiple tasks
   */
  addTasks(files: FileInfo[]): DownloadTask[] {
    return files.map(file => this.addTask(file));
  }

  /**
   * Get task by ID
   */
  getTask(id: string): DownloadTask | undefined {
    return this.tasks.get(id);
  }

  /**
   * Get all tasks
   */
  getTasks(): DownloadTask[] {
    return Array.from(this.tasks.values());
  }

  /**
   * Start downloading all tasks
   */
  async start(): Promise<void> {
    if (this.running) {
      throw new Error('Already running');
    }

    this.running = true;
    const pendingTasks = Array.from(this.tasks.values()).filter(t => t.status === 'pending');

    logger.info(`Starting download of ${pendingTasks.length} files...`);

    // Create output directory
    await ensureDir(this.options.outputDir);

    // Process tasks with concurrency limit
    const concurrentLimit = this.options.concurrent;
    const queue = [...pendingTasks];

    const processNext = async (): Promise<void> => {
      if (!this.running || queue.length === 0) return;

      const task = queue.shift();
      if (!task) return;

      this.activeDownloads++;
      task.status = 'downloading';

      try {
        await this.downloadTask(task);
        task.status = 'completed';
        this.emit('complete', task);
        this.options.onComplete?.(task);
      } catch (error) {
        task.status = 'failed';
        task.error = (error as Error).message;
        this.emit('error', task, error as Error);
        this.options.onError?.(task, error as Error);
      }

      this.activeDownloads--;
      await processNext();
    };

    // Start concurrent downloads
    const workers = Array(Math.min(concurrentLimit, pendingTasks.length))
      .fill(null)
      .map(() => processNext());

    await Promise.all(workers);
    this.running = false;

    logger.success('All downloads completed');
  }

  /**
   * Stop all downloads
   */
  stop(): void {
    this.running = false;
  }

  /**
   * Download a single task with optimal strategy
   */
  private async downloadTask(task: DownloadTask): Promise<void> {
    const conn = await this.pool.acquire();

    try {
      // Determine optimal strategy
      const strategy = await this.selectStrategy(conn, task);

      logger.info(`Downloading ${path.basename(task.remotePath)} (${formatBytes(task.size)}) using ${strategy} strategy`);

      const startTime = Date.now();

      const onProgress = (progress: ProgressInfo): void => {
        task.bytesDownloaded = progress.bytesDownloaded;
        task.progress = progress.percentage;
        task.speed = progress.speed;
        this.emit('progress', task, progress);
        this.options.onProgress?.(task);
      };

      // Execute strategy with retry
      let lastError: Error | null = null;
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          switch (strategy) {
            case 'chunk':
              await this.downloadWithChunks(task, onProgress);
              break;
            case 'parallel':
            case 'simple':
            default:
              await this.downloadSimple(task, onProgress);
              break;
          }

          // Success - update final progress
          task.bytesDownloaded = task.size;
          task.progress = 100;
          task.speed = task.size / ((Date.now() - startTime) / 1000);
          return;

        } catch (error) {
          lastError = error as Error;
          console.log(chalk.yellow(`\n  ⚠️ 尝试 ${attempt}/${MAX_RETRIES} 失败: ${(error as Error).message}`));

          if (attempt < MAX_RETRIES) {
            console.log(chalk.gray(`  等待 ${RETRY_DELAY / 1000} 秒后重试...`));
            await sleep(RETRY_DELAY);
          }
        }
      }

      throw lastError || new Error('All retry attempts failed');

    } finally {
      this.pool.release(conn);
    }
  }

  /**
   * Select optimal download strategy
   */
  private async selectStrategy(conn: FTPSConnection, task: DownloadTask): Promise<StrategyType> {
    // Check file size
    if (task.size < this.options.minFileSizeForChunk) {
      return 'simple';
    }

    // Check if server supports resume
    try {
      const supportsResume = await conn.supportsResume();
      if (!supportsResume) {
        logger.warn('Server does not support resume, using simple download');
        return 'simple';
      }
    } catch {
      logger.warn('Could not check resume support, using simple download');
      return 'simple';
    }

    // Use chunk strategy for large files
    return 'chunk';
  }

  /**
   * Simple download (single connection)
   */
  private async downloadSimple(
    task: DownloadTask,
    onProgress: (progress: ProgressInfo) => void
  ): Promise<void> {
    const localDir = path.dirname(task.localPath);
    await ensureDir(localDir);

    console.log(chalk.cyan(`\n📁 开始下载: ${path.basename(task.localPath)}`));
    console.log(chalk.gray(`   文件大小: ${formatBytes(task.size)}`));
    console.log(chalk.gray(`   保存路径: ${task.localPath}`));
    console.log(chalk.gray(`   下载模式: 单连接`));
    console.log('');

    let downloaded = 0;
    const startTime = Date.now();
    const tempPath = task.localPath + '.downloading';

    // Check for partial download
    if (fs.existsSync(tempPath)) {
      const stats = fs.statSync(tempPath);
      downloaded = stats.size;
      if (downloaded > 0) {
        console.log(chalk.yellow(`   检测到部分下载，从 ${formatBytes(downloaded)} 处继续`));
      }
    }

    // Progress display interval
    let lastProgress = downloaded;
    const progressInterval = setInterval(() => {
      if (fs.existsSync(tempPath)) {
        const stats = fs.statSync(tempPath);
        const currentProgress = stats.size;
        const speed = (currentProgress - lastProgress) / 0.2;
        lastProgress = currentProgress;

        const percentage = ((currentProgress / task.size) * 100).toFixed(1);
        const eta = calculateETA(currentProgress, task.size, speed);

        process.stdout.write(`\r  下载进度: ${percentage}% | ${formatBytes(currentProgress)}/${formatBytes(task.size)} | 速度: ${formatSpeed(speed)} | 剩余: ${Math.round(eta)}秒   `);

        onProgress({
          bytesDownloaded: currentProgress,
          totalBytes: task.size,
          percentage: (currentProgress / task.size) * 100,
          speed: speed,
          eta: eta
        });
      }
    }, 200);

    try {
      const conn = await this.pool.acquire();
      try {
        await conn.download(task.remotePath, tempPath, downloaded);
        fs.renameSync(tempPath, task.localPath);
        console.log('\n');
        console.log(chalk.green(`  ✓ 下载完成!`));
      } finally {
        this.pool.release(conn);
      }
    } finally {
      clearInterval(progressInterval);
    }
  }

  /**
   * Chunked parallel download with real-time progress
   */
  private async downloadWithChunks(
    task: DownloadTask,
    onProgress: (progress: ProgressInfo) => void
  ): Promise<void> {
    const localDir = path.dirname(task.localPath);
    await ensureDir(localDir);

    const chunks = createChunks(task.size, this.options.chunksPerFile, this.options.minChunkSize);
    const chunkFiles: string[] = [];
    // Real-time bytes downloaded per chunk (updated by progress callback)
    const chunkBytesDownloaded: number[] = new Array(chunks.length).fill(0);
    const chunkStatus: string[] = new Array(chunks.length).fill('等待中');
    const startTime = Date.now();

    // Pre-create all chunk files
    console.log(chalk.cyan(`\n📁 准备下载: ${path.basename(task.localPath)}`));
    console.log(chalk.gray(`   文件大小: ${formatBytes(task.size)}`));
    console.log(chalk.gray(`   分块数量: ${chunks.length}`));
    console.log(chalk.gray(`   保存路径: ${task.localPath}`));
    console.log('');

    for (let i = 0; i < chunks.length; i++) {
      const chunkPath = `${task.localPath}.chunk${i}`;
      chunkFiles[i] = chunkPath;

      if (!fs.existsSync(chunkPath)) {
        const fd = fs.openSync(chunkPath, 'w');
        fs.closeSync(fd);
      } else {
        // Get existing progress
        const stats = fs.statSync(chunkPath);
        chunkBytesDownloaded[i] = stats.size;
        if (chunkBytesDownloaded[i] >= chunks[i].end - chunks[i].start) {
          chunkStatus[i] = '已完成';
        }
      }
    }

    // Progress display state
    let displayLines = 2;
    let lastTotalBytes = chunkBytesDownloaded.reduce((sum, p) => sum + p, 0);
    let lastCheckTime = Date.now();

    const updateProgressDisplay = (): void => {
      const totalDownloaded = chunkBytesDownloaded.reduce((sum, p) => sum + p, 0);
      const now = Date.now();
      const elapsed = (now - startTime) / 1000;

      // Calculate instant speed (from last check)
      const instantSpeed = (now - lastCheckTime) > 0
        ? (totalDownloaded - lastTotalBytes) / ((now - lastCheckTime) / 1000)
        : 0;

      // Average speed
      const avgSpeed = elapsed > 0 ? totalDownloaded / elapsed : 0;

      const percentage = ((totalDownloaded / task.size) * 100).toFixed(1);
      const eta = calculateETA(totalDownloaded, task.size, avgSpeed);

      // Clear previous lines
      process.stdout.write('\x1b[A'.repeat(displayLines));

      // Build display
      console.log(`  ${chalk.cyan('总进度:')} ${percentage}% | ${formatBytes(totalDownloaded)}/${formatBytes(task.size)} | ${chalk.green('速度:')} ${formatSpeed(avgSpeed)} | ${chalk.yellow('剩余:')} ${Math.round(eta)}秒`);

      // Show chunk details with speed
      const chunkDetails = chunks.map((_, i) => {
        const chunkSize = chunks[i].end - chunks[i].start;
        const pct = ((chunkBytesDownloaded[i] / chunkSize) * 100).toFixed(0);
        const status = chunkStatus[i];

        if (status === '已完成') {
          return chalk.green(`[${i + 1}:100%]`);
        } else if (status === '下载中') {
          return chalk.yellow(`[${i + 1}:${pct}%]`);
        } else if (status === '失败') {
          return chalk.red(`[${i + 1}:失败]`);
        } else if (status === '重试中') {
          return chalk.magenta(`[${i + 1}:重试]`);
        }
        return chalk.gray(`[${i + 1}:等待]`);
      }).join(' ');

      console.log(`  ${chalk.cyan('分块状态:')} ${chunkDetails}`);

      lastTotalBytes = totalDownloaded;
      lastCheckTime = now;

      onProgress({
        bytesDownloaded: totalDownloaded,
        totalBytes: task.size,
        percentage: (totalDownloaded / task.size) * 100,
        speed: avgSpeed,
        eta: eta
      });
    };

    // Download single chunk with real-time progress
    const downloadChunkWithRetry = async (chunkIndex: number): Promise<void> => {
      const chunk = chunks[chunkIndex];
      const chunkPath = chunkFiles[chunkIndex];
      const chunkSize = chunk.end - chunk.start;

      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        const conn = await this.pool.acquire();

        try {
          // Check existing download
          let startByte = 0;
          if (fs.existsSync(chunkPath)) {
            const stats = fs.statSync(chunkPath);
            startByte = stats.size;
          }

          // Skip if already complete
          if (startByte >= chunkSize) {
            chunkStatus[chunkIndex] = '已完成';
            chunkBytesDownloaded[chunkIndex] = chunkSize;
            return;
          }

          chunkStatus[chunkIndex] = '下载中';

          // Download with real-time progress callback
          await conn.download(
            task.remotePath,
            chunkPath,
            chunk.start + startByte,
            (bytes) => {
              // Update real-time progress
              // bytes is the total bytes transferred in this download session
              // We need to add the startByte to get actual position
              chunkBytesDownloaded[chunkIndex] = startByte + bytes;
            }
          );

          // Mark complete
          chunkBytesDownloaded[chunkIndex] = chunkSize;
          chunkStatus[chunkIndex] = '已完成';
          return;

        } catch (error) {
          chunkStatus[chunkIndex] = `失败`;

          if (attempt < MAX_RETRIES) {
            chunkStatus[chunkIndex] = '重试中';
            await sleep(RETRY_DELAY);
          } else {
            throw error;
          }
        } finally {
          this.pool.release(conn);
        }
      }
    };

    // Start progress monitor (update every 300ms)
    const progressInterval = setInterval(updateProgressDisplay, 300);

    console.log(chalk.yellow(`  开始并行下载 ${chunks.length} 个分块...\n`));
    console.log(''); // Empty line for progress display

    try {
      const chunkPromises = chunks.map((_, index) => downloadChunkWithRetry(index));
      await Promise.all(chunkPromises);
    } finally {
      clearInterval(progressInterval);
    }

    // Final progress update
    updateProgressDisplay();

    // Merge chunks
    console.log(chalk.yellow(`\n  正在合并分块...`));

    await mergeChunks(chunkFiles, task.localPath, true);

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    const avgSpeed = formatSpeed(task.size / parseFloat(totalTime));

    console.log(chalk.green(`  ✓ 下载完成!`));
    console.log(chalk.gray(`   总耗时: ${totalTime} 秒`));
    console.log(chalk.gray(`   平均速度: ${avgSpeed}`));
    console.log('');
  }

  /**
   * Clear all tasks
   */
  clearTasks(): void {
    this.tasks.clear();
  }

  /**
   * Get statistics
   */
  getStats(): {
    totalTasks: number;
    pendingTasks: number;
    completedTasks: number;
    failedTasks: number;
    activeDownloads: number;
  } {
    const tasks = Array.from(this.tasks.values());
    return {
      totalTasks: tasks.length,
      pendingTasks: tasks.filter(t => t.status === 'pending').length,
      completedTasks: tasks.filter(t => t.status === 'completed').length,
      failedTasks: tasks.filter(t => t.status === 'failed').length,
      activeDownloads: this.activeDownloads
    };
  }
}