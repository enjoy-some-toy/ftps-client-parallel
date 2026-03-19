/**
 * Logger utility for FTPS Accelerator
 */

import chalk from 'chalk';
import * as readline from 'readline';

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  SILENT = 4
}

export class Logger {
  private level: LogLevel;
  private prefix: string;

  constructor(prefix: string = '', level: LogLevel = LogLevel.INFO) {
    this.prefix = prefix;
    this.level = level;
  }

  private formatMessage(level: string, message: string): string {
    const timestamp = new Date().toISOString();
    return `${chalk.gray(timestamp)} ${level} ${this.prefix ? `[${this.prefix}] ` : ''}${message}`;
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.DEBUG) {
      console.debug(this.formatMessage(chalk.magenta('DEBUG'), message), ...args);
    }
  }

  info(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.INFO) {
      console.info(this.formatMessage(chalk.blue('INFO'), message), ...args);
    }
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.WARN) {
      console.warn(this.formatMessage(chalk.yellow('WARN'), message), ...args);
    }
  }

  error(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.ERROR) {
      console.error(this.formatMessage(chalk.red('ERROR'), message), ...args);
    }
  }

  success(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.INFO) {
      console.log(this.formatMessage(chalk.green('✓'), message), ...args);
    }
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  child(prefix: string): Logger {
    return new Logger(`${this.prefix}${prefix}`, this.level);
  }
}

// Default logger instance
export const logger = new Logger('FTPS');

export function createLogger(prefix: string, level?: LogLevel): Logger {
  return new Logger(prefix, level);
}

/**
 * Verbose Logger - Toggle detailed logging with Ctrl+O
 */
export class VerboseLogger {
  private static instance: VerboseLogger;
  private enabled: boolean = false;
  private logs: string[] = [];
  private maxLogs: number = 1000;
  private statusLine: string = '';

  private constructor() {
    this.setupKeyListener();
  }

  static getInstance(): VerboseLogger {
    if (!VerboseLogger.instance) {
      VerboseLogger.instance = new VerboseLogger();
    }
    return VerboseLogger.instance;
  }

  private setupKeyListener(): void {
    if (process.stdin.isTTY) {
      readline.emitKeypressEvents(process.stdin);
      process.stdin.setRawMode(true);

      process.stdin.on('keypress', (str: string, key: any) => {
        // Ctrl+O to toggle
        if (key && key.ctrl && key.name === 'o') {
          this.toggle();
        }
        // Ctrl+C to exit
        if (key && key.ctrl && key.name === 'c') {
          process.exit();
        }
      });
    }
  }

  toggle(): void {
    this.enabled = !this.enabled;
    if (this.enabled) {
      console.log(chalk.cyan('\n📋 Verbose mode ON - Press Ctrl+O to hide'));
      this.showLogs();
    } else {
      console.log(chalk.gray('\n📋 Verbose mode OFF'));
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  log(message: string, type: 'info' | 'debug' | 'warn' | 'error' | 'success' = 'info'): void {
    const timestamp = new Date().toLocaleTimeString();
    const formatted = `[${timestamp}] ${message}`;
    this.logs.push(formatted);

    // Keep only last N logs
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }

    // Show if enabled
    if (this.enabled) {
      const colors = {
        info: chalk.blue,
        debug: chalk.magenta,
        warn: chalk.yellow,
        error: chalk.red,
        success: chalk.green
      };
      console.log(colors[type](formatted));
    }
  }

  private showLogs(): void {
    if (this.logs.length > 0) {
      console.log(chalk.gray('─'.repeat(50)));
      console.log(chalk.gray(`Recent logs (${this.logs.length}):`));
      this.logs.slice(-20).forEach(log => console.log(chalk.gray(log)));
      console.log(chalk.gray('─'.repeat(50)));
    }
  }

  clear(): void {
    this.logs = [];
  }

  setStatus(status: string): void {
    this.statusLine = status;
    if (this.enabled) {
      process.stdout.write(`\r${chalk.cyan(status)}`);
    }
  }

  // Connection specific logs
  connecting(host: string, port: number): void {
    this.log(`Connecting to ${host}:${port}...`, 'info');
  }

  connected(host: string): void {
    this.log(`Connected to ${host}`, 'success');
  }

  authenticating(): void {
    this.log('Authenticating...', 'info');
  }

  authenticated(): void {
    this.log('Authentication successful', 'success');
  }

  listing(path: string): void {
    this.log(`Listing directory: ${path}`, 'info');
  }

  downloading(file: string, size: number): void {
    this.log(`Downloading: ${file} (${(size / 1024).toFixed(2)} KB)`, 'info');
  }

  chunkProgress(chunk: number, total: number, speed: number): void {
    this.log(`Chunk ${chunk}/${total} - ${(speed / 1024).toFixed(2)} KB/s`, 'info');
  }

  error(message: string): void {
    this.log(message, 'error');
  }

  warn(message: string): void {
    this.log(message, 'warn');
  }
}

// Export singleton
export const verboseLogger = VerboseLogger.getInstance();