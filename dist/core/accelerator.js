"use strict";
/**
 * Download Accelerator - Core speed optimization module
 *
 * Implements multiple strategies for accelerating FTPS downloads:
 * 1. Chunk Download: Split single file into chunks for parallel download
 * 2. Parallel Files: Download multiple files simultaneously
 * 3. Auto Strategy: Automatically select optimal strategy
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DownloadAccelerator = void 0;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const events_1 = require("events");
const chalk_1 = __importDefault(require("chalk"));
const helpers_1 = require("./helpers");
const logger_1 = require("../utils/logger");
const formatter_1 = require("../utils/formatter");
// Default options
const DEFAULT_OPTIONS = {
    concurrent: 5,
    chunksPerFile: 8, // Increased for better parallelism
    minChunkSize: 512 * 1024, // 512KB - larger minimum to avoid too many small chunks
    minFileSizeForChunk: 2 * 1024 * 1024, // 2MB - only chunk larger files
    outputDir: process.cwd()
};
// Retry configuration
const MAX_RETRIES = 3;
const RETRY_DELAY = 5000; // 5 seconds
/**
 * Download Accelerator
 */
class DownloadAccelerator extends events_1.EventEmitter {
    constructor(pool, options = {}) {
        super();
        this.tasks = new Map();
        this.running = false;
        this.activeDownloads = 0;
        this.pool = pool;
        this.options = { ...DEFAULT_OPTIONS, ...options };
    }
    /**
     * Add download task
     */
    addTask(file, localPath) {
        const task = {
            id: (0, formatter_1.generateId)(),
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
    addTasks(files) {
        return files.map(file => this.addTask(file));
    }
    /**
     * Get task by ID
     */
    getTask(id) {
        return this.tasks.get(id);
    }
    /**
     * Get all tasks
     */
    getTasks() {
        return Array.from(this.tasks.values());
    }
    /**
     * Start downloading all tasks
     */
    async start() {
        if (this.running) {
            throw new Error('Already running');
        }
        this.running = true;
        const pendingTasks = Array.from(this.tasks.values()).filter(t => t.status === 'pending');
        logger_1.logger.info(`Starting download of ${pendingTasks.length} files...`);
        // Create output directory
        await (0, helpers_1.ensureDir)(this.options.outputDir);
        // Process tasks with concurrency limit
        const concurrentLimit = this.options.concurrent;
        const queue = [...pendingTasks];
        const processNext = async () => {
            if (!this.running || queue.length === 0)
                return;
            const task = queue.shift();
            if (!task)
                return;
            this.activeDownloads++;
            task.status = 'downloading';
            try {
                await this.downloadTask(task);
                task.status = 'completed';
                this.emit('complete', task);
                this.options.onComplete?.(task);
            }
            catch (error) {
                task.status = 'failed';
                task.error = error.message;
                this.emit('error', task, error);
                this.options.onError?.(task, error);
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
        logger_1.logger.success('All downloads completed');
    }
    /**
     * Stop all downloads
     */
    stop() {
        this.running = false;
    }
    /**
     * Download a single task with optimal strategy
     */
    async downloadTask(task) {
        const conn = await this.pool.acquire();
        try {
            // Determine optimal strategy
            const strategy = await this.selectStrategy(conn, task);
            logger_1.logger.info(`Downloading ${path.basename(task.remotePath)} (${(0, formatter_1.formatBytes)(task.size)}) using ${strategy} strategy`);
            const startTime = Date.now();
            const onProgress = (progress) => {
                task.bytesDownloaded = progress.bytesDownloaded;
                task.progress = progress.percentage;
                task.speed = progress.speed;
                this.emit('progress', task, progress);
                this.options.onProgress?.(task);
            };
            // Execute strategy with retry
            let lastError = null;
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
                }
                catch (error) {
                    lastError = error;
                    console.log(chalk_1.default.yellow(`\n  ⚠️ 尝试 ${attempt}/${MAX_RETRIES} 失败: ${error.message}`));
                    if (attempt < MAX_RETRIES) {
                        console.log(chalk_1.default.gray(`  等待 ${RETRY_DELAY / 1000} 秒后重试...`));
                        await (0, helpers_1.sleep)(RETRY_DELAY);
                    }
                }
            }
            throw lastError || new Error('All retry attempts failed');
        }
        finally {
            this.pool.release(conn);
        }
    }
    /**
     * Select optimal download strategy
     */
    async selectStrategy(conn, task) {
        // Check file size
        if (task.size < this.options.minFileSizeForChunk) {
            return 'simple';
        }
        // Check if server supports resume
        try {
            const supportsResume = await conn.supportsResume();
            if (!supportsResume) {
                logger_1.logger.warn('Server does not support resume, using simple download');
                return 'simple';
            }
        }
        catch {
            logger_1.logger.warn('Could not check resume support, using simple download');
            return 'simple';
        }
        // Use chunk strategy for large files
        return 'chunk';
    }
    /**
     * Simple download (single connection)
     */
    async downloadSimple(task, onProgress) {
        const localDir = path.dirname(task.localPath);
        await (0, helpers_1.ensureDir)(localDir);
        console.log(chalk_1.default.cyan(`\n📁 开始下载: ${path.basename(task.localPath)}`));
        console.log(chalk_1.default.gray(`   文件大小: ${(0, formatter_1.formatBytes)(task.size)}`));
        console.log(chalk_1.default.gray(`   保存路径: ${task.localPath}`));
        console.log(chalk_1.default.gray(`   下载模式: 单连接`));
        console.log('');
        let downloaded = 0;
        const startTime = Date.now();
        const tempPath = task.localPath + '.downloading';
        // Check for partial download
        if (fs.existsSync(tempPath)) {
            const stats = fs.statSync(tempPath);
            downloaded = stats.size;
            if (downloaded > 0) {
                console.log(chalk_1.default.yellow(`   检测到部分下载，从 ${(0, formatter_1.formatBytes)(downloaded)} 处继续`));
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
                const eta = (0, helpers_1.calculateETA)(currentProgress, task.size, speed);
                process.stdout.write(`\r  下载进度: ${percentage}% | ${(0, formatter_1.formatBytes)(currentProgress)}/${(0, formatter_1.formatBytes)(task.size)} | 速度: ${(0, formatter_1.formatSpeed)(speed)} | 剩余: ${Math.round(eta)}秒   `);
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
                console.log(chalk_1.default.green(`  ✓ 下载完成!`));
            }
            finally {
                this.pool.release(conn);
            }
        }
        finally {
            clearInterval(progressInterval);
        }
    }
    /**
     * Chunked parallel download with real-time progress
     */
    async downloadWithChunks(task, onProgress) {
        const localDir = path.dirname(task.localPath);
        await (0, helpers_1.ensureDir)(localDir);
        const chunks = (0, helpers_1.createChunks)(task.size, this.options.chunksPerFile, this.options.minChunkSize);
        const chunkFiles = [];
        // Real-time bytes downloaded per chunk (updated by progress callback)
        const chunkBytesDownloaded = new Array(chunks.length).fill(0);
        const chunkStatus = new Array(chunks.length).fill('等待中');
        const startTime = Date.now();
        // Pre-create all chunk files
        console.log(chalk_1.default.cyan(`\n📁 准备下载: ${path.basename(task.localPath)}`));
        console.log(chalk_1.default.gray(`   文件大小: ${(0, formatter_1.formatBytes)(task.size)}`));
        console.log(chalk_1.default.gray(`   分块数量: ${chunks.length}`));
        console.log(chalk_1.default.gray(`   保存路径: ${task.localPath}`));
        console.log('');
        for (let i = 0; i < chunks.length; i++) {
            const chunkPath = `${task.localPath}.chunk${i}`;
            chunkFiles[i] = chunkPath;
            if (!fs.existsSync(chunkPath)) {
                const fd = fs.openSync(chunkPath, 'w');
                fs.closeSync(fd);
            }
            else {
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
        const updateProgressDisplay = () => {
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
            const eta = (0, helpers_1.calculateETA)(totalDownloaded, task.size, avgSpeed);
            // Clear previous lines
            process.stdout.write('\x1b[A'.repeat(displayLines));
            // Build display
            console.log(`  ${chalk_1.default.cyan('总进度:')} ${percentage}% | ${(0, formatter_1.formatBytes)(totalDownloaded)}/${(0, formatter_1.formatBytes)(task.size)} | ${chalk_1.default.green('速度:')} ${(0, formatter_1.formatSpeed)(avgSpeed)} | ${chalk_1.default.yellow('剩余:')} ${Math.round(eta)}秒`);
            // Show chunk details with speed
            const chunkDetails = chunks.map((_, i) => {
                const chunkSize = chunks[i].end - chunks[i].start;
                const pct = ((chunkBytesDownloaded[i] / chunkSize) * 100).toFixed(0);
                const status = chunkStatus[i];
                if (status === '已完成') {
                    return chalk_1.default.green(`[${i + 1}:100%]`);
                }
                else if (status === '下载中') {
                    return chalk_1.default.yellow(`[${i + 1}:${pct}%]`);
                }
                else if (status === '失败') {
                    return chalk_1.default.red(`[${i + 1}:失败]`);
                }
                else if (status === '重试中') {
                    return chalk_1.default.magenta(`[${i + 1}:重试]`);
                }
                return chalk_1.default.gray(`[${i + 1}:等待]`);
            }).join(' ');
            console.log(`  ${chalk_1.default.cyan('分块状态:')} ${chunkDetails}`);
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
        const downloadChunkWithRetry = async (chunkIndex) => {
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
                    await conn.download(task.remotePath, chunkPath, chunk.start + startByte, (bytes) => {
                        // Update real-time progress
                        // bytes is the total bytes transferred in this download session
                        // We need to add the startByte to get actual position
                        chunkBytesDownloaded[chunkIndex] = startByte + bytes;
                    });
                    // Mark complete
                    chunkBytesDownloaded[chunkIndex] = chunkSize;
                    chunkStatus[chunkIndex] = '已完成';
                    return;
                }
                catch (error) {
                    chunkStatus[chunkIndex] = `失败`;
                    if (attempt < MAX_RETRIES) {
                        chunkStatus[chunkIndex] = '重试中';
                        await (0, helpers_1.sleep)(RETRY_DELAY);
                    }
                    else {
                        throw error;
                    }
                }
                finally {
                    this.pool.release(conn);
                }
            }
        };
        // Start progress monitor (update every 300ms)
        const progressInterval = setInterval(updateProgressDisplay, 300);
        console.log(chalk_1.default.yellow(`  开始并行下载 ${chunks.length} 个分块...\n`));
        console.log(''); // Empty line for progress display
        try {
            const chunkPromises = chunks.map((_, index) => downloadChunkWithRetry(index));
            await Promise.all(chunkPromises);
        }
        finally {
            clearInterval(progressInterval);
        }
        // Final progress update
        updateProgressDisplay();
        // Merge chunks
        console.log(chalk_1.default.yellow(`\n  正在合并分块...`));
        await (0, helpers_1.mergeChunks)(chunkFiles, task.localPath, true);
        const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
        const avgSpeed = (0, formatter_1.formatSpeed)(task.size / parseFloat(totalTime));
        console.log(chalk_1.default.green(`  ✓ 下载完成!`));
        console.log(chalk_1.default.gray(`   总耗时: ${totalTime} 秒`));
        console.log(chalk_1.default.gray(`   平均速度: ${avgSpeed}`));
        console.log('');
    }
    /**
     * Clear all tasks
     */
    clearTasks() {
        this.tasks.clear();
    }
    /**
     * Get statistics
     */
    getStats() {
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
exports.DownloadAccelerator = DownloadAccelerator;
//# sourceMappingURL=accelerator.js.map