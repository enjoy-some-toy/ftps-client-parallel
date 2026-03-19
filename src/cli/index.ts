/**
 * Main CLI Entry Point
 */

import { Command } from 'commander';
import chalk from 'chalk';
import * as path from 'path';
import * as fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

import { ParsedArgs, ServerConfig, FileInfo } from '../types';
import { ConnectionPool, FTPSConnection, FileManager, DownloadAccelerator } from '../core';
import { configManager } from '../utils/config';
import { logger, verboseLogger } from '../utils/logger';
import { formatBytes } from '../utils/formatter';
import { UIManager } from './ui';

/**
 * FTPS Accelerator CLI
 */
export class CLI {
  private program: Command;
  private ui: UIManager;
  private pool: ConnectionPool | null = null;

  constructor() {
    this.program = new Command();
    this.ui = new UIManager();
    this.setupCommands();
  }

  /**
 * Setup CLI commands
   */
  private setupCommands(): void {
    this.program
      .name('ftps-accelerator')
      .description('High-performance FTPS file downloader with speed acceleration')
      .version('1.0.0')
      .option('-h, --host <host>', 'Server address')
      .option('-p, --port <port>', 'Port number', '990')
      .option('-u, --user <user>', 'Username')
      .option('-P, --password <password>', 'Password')
      .option('-c, --config <file>', 'Config file path')
      .option('-d, --download <path>', 'Download file directly')
      .option('-o, --output <dir>', 'Output directory')
      .option('-j, --jobs <n>', 'Parallel downloads', '5')
      .option('--chunks <n>', 'Chunks per file', '4')
      .option('--no-chunk', 'Disable chunked download')
      .option('--save-config', 'Save server configuration')
      .option('--list', 'List files only')
      .option('--debug', 'Enable debug logging');
  }

  /**
   * Run the CLI
   */
  async run(argv?: string[]): Promise<void> {
    try {
      this.program.parse(argv || process.argv);
      const options = this.program.opts();

      // Set debug mode
      if (options.debug) {
        logger.setLevel(0); // DEBUG level
      }

      // Show welcome
      this.ui.showWelcome();

      // Get server configuration
      const serverConfig = await this.getServerConfig(options);

      if (!serverConfig) {
        this.ui.showError('No server configuration provided');
        process.exit(1);
      }

      // Connect to server
      await this.connect(serverConfig);

      // Run mode
      if (options.download) {
        // Direct download mode
        await this.directDownload(options.download, options);
      } else if (options.list) {
        // List mode
        await this.listMode();
      } else {
        // Interactive mode
        await this.interactiveMode(options);
      }

    } catch (error) {
      this.ui.showError((error as Error).message);
      process.exit(1);
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Get server configuration
   */
  private async getServerConfig(options: any): Promise<ServerConfig | null> {
    // Check if all required options are provided via command line
    if (options.host && options.user && options.password) {
      const config: ServerConfig = {
        id: '',
        name: options.host,
        host: options.host,
        port: parseInt(options.port),
        user: options.user,
        password: options.password,
        secure: 'implicit',
        createdAt: new Date(),
        lastUsed: new Date()
      };

      // Save if requested
      if (options.saveConfig) {
        const saved = configManager.saveServer(config);
        config.id = saved.id;
        this.ui.showSuccess('Server configuration saved');
      }

      return config;
    }

    // Load saved servers and let user select
    let servers = configManager.getServers();

    while (true) {
      const config = await this.ui.selectServer(servers);

      if (!config) {
        return null;
      }

      // Handle delete request
      if ((config as any)._delete) {
        configManager.removeServer(config.id);
        this.ui.showSuccess('Server deleted');
        servers = configManager.getServers();

        // If no more servers, prompt for new one
        if (servers.length === 0) {
          return this.ui.inputServerInfo().then(c => {
            if (c && (c as any).save) {
              const saved = configManager.saveServer(c);
              c.id = saved.id;
              this.ui.showSuccess(`Server "${c.name}" saved for future use`);
            }
            return c;
          });
        }
        continue;
      }

      // Handle edit request
      if ((config as any)._edit) {
        const updated = configManager.saveServer(config);
        this.ui.showSuccess(`Server "${config.name}" updated`);
        return updated;
      }

      // Save if user requested and it's a new server
      if ((config as any).save) {
        const saved = configManager.saveServer(config);
        config.id = saved.id;
        this.ui.showSuccess(`Server "${config.name}" saved for future use`);
      }

      // Update last used time for existing servers
      if (config.id) {
        configManager.updateLastUsed(config.id);
      }

      return config;
    }
  }

  /**
   * Connect to server
   */
  private async connect(config: ServerConfig): Promise<void> {
    const loading = this.ui.showLoading('Connecting to server...');

    try {
      verboseLogger.connecting(config.host, config.port);
      verboseLogger.log(`Security mode: ${config.secure}`, 'info');

      this.pool = new ConnectionPool({
        host: config.host,
        port: config.port,
        user: config.user,
        password: config.password,
        secure: config.secure
      }, 10); // Pool size of 10 for parallel downloads

      verboseLogger.log('Initializing connection pool (10 connections)...', 'info');
      await this.pool.initialize();

      // Test connection
      verboseLogger.log('Acquiring test connection...', 'info');
      const conn = await this.pool.acquire();
      verboseLogger.authenticating();
      verboseLogger.authenticated();

      verboseLogger.log('Getting current directory...', 'info');
      const pwd = await conn.pwd();
      this.pool.release(conn);

      verboseLogger.connected(config.host);

      loading.stop();
      this.ui.showSuccess(`Connected to ${config.host}:${config.port} - Current directory: ${pwd}`);

      // Update last used
      if (config.id) {
        configManager.updateLastUsed(config.id);
      }

    } catch (error) {
      loading.stop();
      verboseLogger.error(`Connection failed: ${(error as Error).message}`);
      throw new Error(`Failed to connect: ${(error as Error).message}`);
    }
  }

  /**
   * Interactive browsing and download mode
   */
  private async interactiveMode(options: any): Promise<void> {
    if (!this.pool) {
      throw new Error('Not connected');
    }

    const conn = await this.pool.acquire();
    const fileManager = new FileManager(conn);

    try {
      let running = true;
      let searchPattern = '';

      while (running) {
        // Get file list
        const files = await fileManager.listFiles({
          pattern: searchPattern || undefined
        });

        // Show browser
        const result = await this.ui.browseFiles(files, fileManager.getCurrentPath());

        switch (result.action) {
          case 'navigate':
            if (result.path) {
              await fileManager.changeDirectory(result.path);
              searchPattern = '';
            }
            break;

          case 'back':
            await fileManager.goUp();
            searchPattern = '';
            break;

          case 'search':
            searchPattern = result.searchPattern || '';
            break;

          case 'refresh':
            searchPattern = '';
            break;

          case 'download':
            const filesToDownload = result.selectedFiles || await this.ui.selectFilesForDownload(files);

            if (filesToDownload.length > 0) {
              await this.downloadFiles(fileManager, filesToDownload);
            }
            break;

          case 'quit':
            running = false;
            break;
        }
      }

    } finally {
      this.pool.release(conn);
    }
  }

  /**
   * Download files
   */
  private async downloadFiles(
    fileManager: FileManager,
    files: FileInfo[]
  ): Promise<void> {
    if (files.length === 0) return;
    if (!this.pool) {
      throw new Error('Not connected');
    }

    // Get download settings
    const settings = await this.ui.getDownloadSettings();

    // Create accelerator with user settings
    const userAccelerator = new DownloadAccelerator(this.pool, {
      concurrent: settings.concurrent || 5,
      chunksPerFile: settings.chunks || 4,
      outputDir: settings.outputDir || process.cwd()
    });

    // Set accelerator options
    const totalSize = files.reduce((sum, f) => sum + f.size, 0);

    // Confirm download
    const confirmed = await this.ui.confirmDownload(files, totalSize);
    if (!confirmed) {
      this.ui.showInfo('Download cancelled');
      return;
    }

    verboseLogger.log(`Starting download of ${files.length} file(s)`, 'info');
    verboseLogger.log(`Output directory: ${settings.outputDir}`, 'info');
    verboseLogger.log(`Concurrent downloads: ${settings.concurrent}`, 'info');
    verboseLogger.log(`Chunks per file: ${settings.chunks}`, 'info');

    // Add tasks
    files.forEach(file => {
      userAccelerator.addTask(file, path.join(settings.outputDir, file.name));
      verboseLogger.downloading(file.name, file.size);
    });

    // Setup progress tracking
    console.log('\n');
    console.log(chalk.cyan('═══════════════════════════════════════════════════════'));
    console.log(chalk.green.bold('              📥 Starting Download...                  '));
    console.log(chalk.gray('              💡 Press Ctrl+O for verbose logs          '));
    console.log(chalk.cyan('═══════════════════════════════════════════════════════'));
    console.log('\n');

    const tasks = userAccelerator.getTasks();
    tasks.forEach(task => this.ui.createProgressBar(task));

    userAccelerator.on('progress', (task, progress) => {
      this.ui.updateProgress(task, progress);
      if (progress.speed > 0) {
        verboseLogger.log(`${path.basename(task.localPath)}: ${formatBytes(progress.bytesDownloaded)}/${formatBytes(task.size)} - ${(progress.speed / 1024).toFixed(2)} KB/s`, 'info');
      }
    });

    userAccelerator.on('complete', (task) => {
      this.ui.stopProgressBar(task.id);
      console.log(chalk.green(`\n✅ ${path.basename(task.localPath)} - Complete!`));
    });

    userAccelerator.on('error', (task, error) => {
      this.ui.stopProgressBar(task.id, false);
      console.log(chalk.red(`\n❌ ${path.basename(task.localPath)} - Failed: ${error.message}`));
    });

    // Start download
    try {
      await userAccelerator.start();
    } catch (error) {
      this.ui.showError((error as Error).message);
    }

    this.ui.stopAllProgress();

    // Clear tasks for next batch
    userAccelerator.clearTasks();
  }

  /**
   * Direct download mode
   */
  private async directDownload(remotePath: string, options: any): Promise<void> {
    if (!this.pool) {
      throw new Error('Not connected');
    }

    const conn = await this.pool.acquire();
    const accelerator = new DownloadAccelerator(this.pool, {
      concurrent: parseInt(options.jobs) || 5,
      chunksPerFile: options.noChunk ? 1 : parseInt(options.chunks) || 4,
      outputDir: options.output || process.cwd()
    });

    try {
      // Get file info
      const size = await conn.size(remotePath);
      const fileName = path.basename(remotePath);

      const fileInfo: FileInfo = {
        name: fileName,
        type: 'file',
        size: size,
        modifiedAt: new Date(),
        permissions: '',
        path: path.dirname(remotePath)
      };

      console.log(chalk.cyan('\nFile:'), fileName);
      console.log(chalk.cyan('Size:'), formatBytes(size));
      console.log('');

      // Add task and download
      accelerator.addTask(fileInfo);
      const task = accelerator.getTasks()[0];

      this.ui.createProgressBar(task);

      accelerator.on('progress', (task, progress) => {
        this.ui.updateProgress(task, progress);
      });

      await accelerator.start();

      this.ui.stopProgressBar(task.id);
      this.ui.showSuccess(`Downloaded: ${fileName}`);

    } finally {
      this.pool.release(conn);
    }
  }

  /**
   * List mode - just show files
   */
  private async listMode(): Promise<void> {
    if (!this.pool) {
      throw new Error('Not connected');
    }

    const conn = await this.pool.acquire();
    const fileManager = new FileManager(conn);

    try {
      const files = await fileManager.listFiles();

      console.log(chalk.cyan(`\nDirectory: ${fileManager.getCurrentPath()}`));
      console.log(chalk.cyan('─'.repeat(60)));

      // Group files
      const dirs = files.filter(f => f.type === 'directory');
      const regularFiles = files.filter(f => f.type === 'file');

      // Show directories
      if (dirs.length > 0) {
        console.log(chalk.blue('\nDirectories:'));
        dirs.forEach(d => console.log(`  📁 ${d.name}`));
      }

      // Show files
      if (regularFiles.length > 0) {
        console.log(chalk.green('\nFiles:'));
        regularFiles.forEach(f => {
          console.log(`  📄 ${f.name.padEnd(30)} ${formatBytes(f.size).padStart(12)}`);
        });
      }

      console.log('');
      console.log(chalk.gray(`Total: ${dirs.length} directories, ${regularFiles.length} files`));
      console.log('');

    } finally {
      this.pool.release(conn);
    }
  }

  /**
   * Cleanup resources
   */
  private async cleanup(): Promise<void> {
    if (this.pool) {
      await this.pool.destroy();
    }
  }
}

/**
 * Main entry point
 */
export async function main(argv?: string[]): Promise<void> {
  const cli = new CLI();
  await cli.run(argv);
}