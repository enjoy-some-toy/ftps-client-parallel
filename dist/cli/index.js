"use strict";
/**
 * Main CLI Entry Point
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
exports.CLI = void 0;
exports.main = main;
const commander_1 = require("commander");
const chalk_1 = __importDefault(require("chalk"));
const path = __importStar(require("path"));
const core_1 = require("../core");
const config_1 = require("../utils/config");
const logger_1 = require("../utils/logger");
const formatter_1 = require("../utils/formatter");
const ui_1 = require("./ui");
/**
 * FTPS Accelerator CLI
 */
class CLI {
    constructor() {
        this.pool = null;
        this.program = new commander_1.Command();
        this.ui = new ui_1.UIManager();
        this.setupCommands();
    }
    /**
   * Setup CLI commands
     */
    setupCommands() {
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
    async run(argv) {
        try {
            this.program.parse(argv || process.argv);
            const options = this.program.opts();
            // Set debug mode
            if (options.debug) {
                logger_1.logger.setLevel(0); // DEBUG level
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
            }
            else if (options.list) {
                // List mode
                await this.listMode();
            }
            else {
                // Interactive mode
                await this.interactiveMode(options);
            }
        }
        catch (error) {
            this.ui.showError(error.message);
            process.exit(1);
        }
        finally {
            await this.cleanup();
        }
    }
    /**
     * Get server configuration
     */
    async getServerConfig(options) {
        // Check if all required options are provided via command line
        if (options.host && options.user && options.password) {
            const config = {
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
                const saved = config_1.configManager.saveServer(config);
                config.id = saved.id;
                this.ui.showSuccess('Server configuration saved');
            }
            return config;
        }
        // Load saved servers and let user select
        let servers = config_1.configManager.getServers();
        while (true) {
            const config = await this.ui.selectServer(servers);
            if (!config) {
                return null;
            }
            // Handle delete request
            if (config._delete) {
                config_1.configManager.removeServer(config.id);
                this.ui.showSuccess('Server deleted');
                servers = config_1.configManager.getServers();
                // If no more servers, prompt for new one
                if (servers.length === 0) {
                    return this.ui.inputServerInfo().then(c => {
                        if (c && c.save) {
                            const saved = config_1.configManager.saveServer(c);
                            c.id = saved.id;
                            this.ui.showSuccess(`Server "${c.name}" saved for future use`);
                        }
                        return c;
                    });
                }
                continue;
            }
            // Handle edit request
            if (config._edit) {
                const updated = config_1.configManager.saveServer(config);
                this.ui.showSuccess(`Server "${config.name}" updated`);
                return updated;
            }
            // Save if user requested and it's a new server
            if (config.save) {
                const saved = config_1.configManager.saveServer(config);
                config.id = saved.id;
                this.ui.showSuccess(`Server "${config.name}" saved for future use`);
            }
            // Update last used time for existing servers
            if (config.id) {
                config_1.configManager.updateLastUsed(config.id);
            }
            return config;
        }
    }
    /**
     * Connect to server
     */
    async connect(config) {
        const loading = this.ui.showLoading('Connecting to server...');
        try {
            logger_1.verboseLogger.connecting(config.host, config.port);
            logger_1.verboseLogger.log(`Security mode: ${config.secure}`, 'info');
            this.pool = new core_1.ConnectionPool({
                host: config.host,
                port: config.port,
                user: config.user,
                password: config.password,
                secure: config.secure
            }, 10); // Pool size of 10 for parallel downloads
            logger_1.verboseLogger.log('Initializing connection pool (10 connections)...', 'info');
            await this.pool.initialize();
            // Test connection
            logger_1.verboseLogger.log('Acquiring test connection...', 'info');
            const conn = await this.pool.acquire();
            logger_1.verboseLogger.authenticating();
            logger_1.verboseLogger.authenticated();
            logger_1.verboseLogger.log('Getting current directory...', 'info');
            const pwd = await conn.pwd();
            this.pool.release(conn);
            logger_1.verboseLogger.connected(config.host);
            loading.stop();
            this.ui.showSuccess(`Connected to ${config.host}:${config.port} - Current directory: ${pwd}`);
            // Update last used
            if (config.id) {
                config_1.configManager.updateLastUsed(config.id);
            }
        }
        catch (error) {
            loading.stop();
            logger_1.verboseLogger.error(`Connection failed: ${error.message}`);
            throw new Error(`Failed to connect: ${error.message}`);
        }
    }
    /**
     * Interactive browsing and download mode
     */
    async interactiveMode(options) {
        if (!this.pool) {
            throw new Error('Not connected');
        }
        const conn = await this.pool.acquire();
        const fileManager = new core_1.FileManager(conn);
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
        }
        finally {
            this.pool.release(conn);
        }
    }
    /**
     * Download files
     */
    async downloadFiles(fileManager, files) {
        if (files.length === 0)
            return;
        if (!this.pool) {
            throw new Error('Not connected');
        }
        // Get download settings
        const settings = await this.ui.getDownloadSettings();
        // Create accelerator with user settings
        const userAccelerator = new core_1.DownloadAccelerator(this.pool, {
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
        logger_1.verboseLogger.log(`Starting download of ${files.length} file(s)`, 'info');
        logger_1.verboseLogger.log(`Output directory: ${settings.outputDir}`, 'info');
        logger_1.verboseLogger.log(`Concurrent downloads: ${settings.concurrent}`, 'info');
        logger_1.verboseLogger.log(`Chunks per file: ${settings.chunks}`, 'info');
        // Add tasks
        files.forEach(file => {
            userAccelerator.addTask(file, path.join(settings.outputDir, file.name));
            logger_1.verboseLogger.downloading(file.name, file.size);
        });
        // Setup progress tracking
        console.log('\n');
        console.log(chalk_1.default.cyan('═══════════════════════════════════════════════════════'));
        console.log(chalk_1.default.green.bold('              📥 Starting Download...                  '));
        console.log(chalk_1.default.gray('              💡 Press Ctrl+O for verbose logs          '));
        console.log(chalk_1.default.cyan('═══════════════════════════════════════════════════════'));
        console.log('\n');
        const tasks = userAccelerator.getTasks();
        tasks.forEach(task => this.ui.createProgressBar(task));
        userAccelerator.on('progress', (task, progress) => {
            this.ui.updateProgress(task, progress);
            if (progress.speed > 0) {
                logger_1.verboseLogger.log(`${path.basename(task.localPath)}: ${(0, formatter_1.formatBytes)(progress.bytesDownloaded)}/${(0, formatter_1.formatBytes)(task.size)} - ${(progress.speed / 1024).toFixed(2)} KB/s`, 'info');
            }
        });
        userAccelerator.on('complete', (task) => {
            this.ui.stopProgressBar(task.id);
            console.log(chalk_1.default.green(`\n✅ ${path.basename(task.localPath)} - Complete!`));
        });
        userAccelerator.on('error', (task, error) => {
            this.ui.stopProgressBar(task.id, false);
            console.log(chalk_1.default.red(`\n❌ ${path.basename(task.localPath)} - Failed: ${error.message}`));
        });
        // Start download
        try {
            await userAccelerator.start();
        }
        catch (error) {
            this.ui.showError(error.message);
        }
        this.ui.stopAllProgress();
        // Clear tasks for next batch
        userAccelerator.clearTasks();
    }
    /**
     * Direct download mode
     */
    async directDownload(remotePath, options) {
        if (!this.pool) {
            throw new Error('Not connected');
        }
        const conn = await this.pool.acquire();
        const accelerator = new core_1.DownloadAccelerator(this.pool, {
            concurrent: parseInt(options.jobs) || 5,
            chunksPerFile: options.noChunk ? 1 : parseInt(options.chunks) || 4,
            outputDir: options.output || process.cwd()
        });
        try {
            // Get file info
            const size = await conn.size(remotePath);
            const fileName = path.basename(remotePath);
            const fileInfo = {
                name: fileName,
                type: 'file',
                size: size,
                modifiedAt: new Date(),
                permissions: '',
                path: path.dirname(remotePath)
            };
            console.log(chalk_1.default.cyan('\nFile:'), fileName);
            console.log(chalk_1.default.cyan('Size:'), (0, formatter_1.formatBytes)(size));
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
        }
        finally {
            this.pool.release(conn);
        }
    }
    /**
     * List mode - just show files
     */
    async listMode() {
        if (!this.pool) {
            throw new Error('Not connected');
        }
        const conn = await this.pool.acquire();
        const fileManager = new core_1.FileManager(conn);
        try {
            const files = await fileManager.listFiles();
            console.log(chalk_1.default.cyan(`\nDirectory: ${fileManager.getCurrentPath()}`));
            console.log(chalk_1.default.cyan('─'.repeat(60)));
            // Group files
            const dirs = files.filter(f => f.type === 'directory');
            const regularFiles = files.filter(f => f.type === 'file');
            // Show directories
            if (dirs.length > 0) {
                console.log(chalk_1.default.blue('\nDirectories:'));
                dirs.forEach(d => console.log(`  📁 ${d.name}`));
            }
            // Show files
            if (regularFiles.length > 0) {
                console.log(chalk_1.default.green('\nFiles:'));
                regularFiles.forEach(f => {
                    console.log(`  📄 ${f.name.padEnd(30)} ${(0, formatter_1.formatBytes)(f.size).padStart(12)}`);
                });
            }
            console.log('');
            console.log(chalk_1.default.gray(`Total: ${dirs.length} directories, ${regularFiles.length} files`));
            console.log('');
        }
        finally {
            this.pool.release(conn);
        }
    }
    /**
     * Cleanup resources
     */
    async cleanup() {
        if (this.pool) {
            await this.pool.destroy();
        }
    }
}
exports.CLI = CLI;
/**
 * Main entry point
 */
async function main(argv) {
    const cli = new CLI();
    await cli.run(argv);
}
//# sourceMappingURL=index.js.map