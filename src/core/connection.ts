/**
 * FTPS Connection and Connection Pool
 */

import * as ftp from 'basic-ftp';
import { EventEmitter } from 'events';
import { Writable } from 'stream';
import {
  ConnectionOptions,
  FileInfo,
  PoolStatus,
  FTPSError,
  RetryConfig
} from '../types';
import { logger } from '../utils/logger';
import { withRetry, sleep } from './helpers';

// Progress handler type
export type ProgressHandler = (bytes: number) => void;

// Default retry configuration
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  backoffFactor: 2
};

/**
 * FTPS Connection wrapper
 */
export class FTPSConnection extends EventEmitter {
  private client: ftp.Client | null = null;
  private options: ConnectionOptions;
  private _isConnected: boolean = false;
  private _supportsResume: boolean | null = null;

  constructor(options: ConnectionOptions) {
    super();
    this.options = {
      secure: 'implicit',
      timeout: 30000,
      ...options
    };
  }

  /**
   * Connect to FTPS server
   */
  async connect(): Promise<void> {
    if (this._isConnected && this.client) {
      return;
    }

    this.client = new ftp.Client();
    this.client.ftp.verbose = false;

    // Set longer timeout for large file downloads
    this.client.ftp.socket?.setTimeout(600000); // 10 minutes

    try {
      await this.client.access({
        host: this.options.host,
        port: this.options.port,
        user: this.options.user,
        password: this.options.password,
        secure: this.options.secure === 'implicit' ? 'implicit' : true,
        secureOptions: {
          rejectUnauthorized: false // Allow self-signed certificates
        }
      });

      this._isConnected = true;
      this.emit('connected');
      logger.debug(`Connected to ${this.options.host}:${this.options.port}`);
    } catch (error) {
      this._isConnected = false;
      const ftpError: FTPSError = {
        name: 'FTPSError',
        message: `Connection failed: ${(error as Error).message}`,
        code: this.getErrorCode(error as Error),
        originalError: error as Error
      };
      throw ftpError;
    }
  }

  /**
   * Disconnect from server
   */
  async disconnect(): Promise<void> {
    if (this.client) {
      try {
        this.client.close();
      } catch {
        // Ignore close errors
      }
      this.client = null;
      this._isConnected = false;
      this.emit('disconnected');
    }
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this._isConnected && this.client !== null;
  }

  /**
   * List directory contents
   */
  async list(path?: string): Promise<FileInfo[]> {
    await this.ensureConnected();

    try {
      const files = await this.client!.list(path);
      return files.map(file => ({
        name: file.name,
        type: this.mapFileType(file.type),
        size: file.size,
        modifiedAt: file.modifiedAt || new Date(),
        permissions: this.formatPermissions(file.permissions),
        path: path || '/'
      }));
    } catch (error) {
      logger.error(`Failed to list directory: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Change working directory
   */
  async cwd(path: string): Promise<string> {
    await this.ensureConnected();

    try {
      await this.client!.cd(path);
      return await this.pwd();
    } catch (error) {
      logger.error(`Failed to change directory to ${path}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Get current working directory
   */
  async pwd(): Promise<string> {
    await this.ensureConnected();

    try {
      return await this.client!.pwd();
    } catch (error) {
      logger.error(`Failed to get current directory: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Get file size
   */
  async size(path: string): Promise<number> {
    await this.ensureConnected();

    try {
      const size = await this.client!.size(path);
      return size;
    } catch (error) {
      logger.error(`Failed to get size of ${path}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Download file with optional progress callback
   */
  async download(
    remotePath: string,
    localPath: string,
    start?: number,
    onProgress?: ProgressHandler
  ): Promise<void> {
    await this.ensureConnected();

    // Set up progress tracking if handler provided
    if (onProgress) {
      this.client!.trackProgress((info) => {
        onProgress(info.bytes);
      });
    }

    try {
      if (start && start > 0) {
        await this.client!.downloadTo(localPath, remotePath, start);
      } else {
        await this.client!.downloadTo(localPath, remotePath);
      }
    } catch (error) {
      logger.error(`Failed to download ${remotePath}: ${(error as Error).message}`);
      throw error;
    } finally {
      // Stop progress tracking
      if (onProgress) {
        this.client!.trackProgress();
      }
    }
  }

  /**
   * Download to writable stream
   */
  async downloadToStream(
    writable: Writable,
    remotePath: string,
    start?: number
  ): Promise<void> {
    await this.ensureConnected();

    try {
      if (start && start > 0) {
        await this.client!.download(writable, remotePath, start);
      } else {
        await this.client!.download(writable, remotePath);
      }
    } catch (error) {
      logger.error(`Failed to download ${remotePath}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Check if server supports resume (REST command)
   */
  async supportsResume(): Promise<boolean> {
    if (this._supportsResume !== null) {
      return this._supportsResume;
    }

    await this.ensureConnected();

    try {
      // Try to send REST command
      await this.client!.send('REST 0', false);
      this._supportsResume = true;
    } catch {
      this._supportsResume = false;
    }

    return this._supportsResume;
  }

  /**
   * Send NOOP command to keep connection alive
   */
  async sendNoop(): Promise<void> {
    if (this._isConnected && this.client) {
      try {
        await this.client.send('NOOP', false);
      } catch {
        // Ignore NOOP errors
      }
    }
  }

  /**
   * Ensure connection is active
   */
  private async ensureConnected(): Promise<void> {
    if (!this._isConnected || !this.client) {
      throw new Error('Not connected to server');
    }

    // Don't send NOOP here - it conflicts with ongoing downloads
    // Just check if client exists
  }

  /**
   * Map FTP file type to our type
   */
  private mapFileType(type: ftp.FileType): 'file' | 'directory' | 'symlink' {
    switch (type) {
      case ftp.FileType.Directory:
        return 'directory';
      case ftp.FileType.SymbolicLink:
        return 'symlink';
      default:
        return 'file';
    }
  }

  /**
   * Format permissions to string
   */
  private formatPermissions(permissions: ftp.UnixPermissions | string | undefined): string {
    if (!permissions) return '';
    if (typeof permissions === 'string') return permissions;
    // UnixPermissions object
    return `${permissions.user}${permissions.group}${permissions.world}`;
  }

  /**
   * Get error code from error
   */
  private getErrorCode(error: Error): FTPSError['code'] {
    const message = error.message.toLowerCase();

    if (message.includes('econnrefused') || message.includes('connection refused')) {
      return 'ECONNREFUSED';
    }
    if (message.includes('etimedout') || message.includes('timeout')) {
      return 'ETIMEDOUT';
    }
    if (message.includes('login') || message.includes('password') || message.includes('authentication')) {
      return 'EAUTH';
    }
    if (message.includes('not found') || message.includes('no such file')) {
      return 'ENOENT';
    }
    if (message.includes('permission') || message.includes('access denied')) {
      return 'EPERM';
    }

    return 'EUNKNOWN';
  }
}

/**
 * Connection Pool
 */
export class ConnectionPool {
  private options: ConnectionOptions;
  private poolSize: number;
  private connections: FTPSConnection[] = [];
  private idleConnections: FTPSConnection[] = [];
  private waitingQueue: Array<{
    resolve: (conn: FTPSConnection) => void;
    reject: (error: Error) => void;
  }> = [];
  private _isDestroyed: boolean = false;

  constructor(options: ConnectionOptions, poolSize: number = 5) {
    this.options = options;
    this.poolSize = poolSize;
  }

  /**
   * Initialize the pool
   */
  async initialize(): Promise<void> {
    logger.info(`Initializing connection pool with ${this.poolSize} connections...`);

    // Create connections but don't connect yet
    for (let i = 0; i < this.poolSize; i++) {
      const conn = new FTPSConnection(this.options);
      this.connections.push(conn);
      this.idleConnections.push(conn);
    }

    logger.success('Connection pool initialized');
  }

  /**
   * Acquire a connection from the pool
   */
  async acquire(): Promise<FTPSConnection> {
    if (this._isDestroyed) {
      throw new Error('Connection pool has been destroyed');
    }

    // Try to get an idle connection
    if (this.idleConnections.length > 0) {
      const conn = this.idleConnections.pop()!;

      // Ensure it's connected
      if (!conn.isConnected()) {
        await withRetry(() => conn.connect(), DEFAULT_RETRY_CONFIG);
      }

      return conn;
    }

    // Wait for a connection to become available
    return new Promise((resolve, reject) => {
      this.waitingQueue.push({ resolve, reject });
    });
  }

  /**
   * Release a connection back to the pool
   */
  release(conn: FTPSConnection): void {
    if (this._isDestroyed) {
      conn.disconnect();
      return;
    }

    // Check if anyone is waiting
    if (this.waitingQueue.length > 0) {
      const waiter = this.waitingQueue.shift()!;
      waiter.resolve(conn);
    } else {
      this.idleConnections.push(conn);
    }
  }

  /**
   * Get pool status
   */
  getStatus(): PoolStatus {
    return {
      total: this.connections.length,
      idle: this.idleConnections.length,
      busy: this.connections.length - this.idleConnections.length,
      waiting: this.waitingQueue.length
    };
  }

  /**
   * Destroy all connections
   */
  async destroy(): Promise<void> {
    this._isDestroyed = true;

    // Reject all waiting requests
    while (this.waitingQueue.length > 0) {
      const waiter = this.waitingQueue.shift()!;
      waiter.reject(new Error('Connection pool destroyed'));
    }

    // Disconnect all connections
    await Promise.all(this.connections.map(conn => conn.disconnect()));
    this.connections = [];
    this.idleConnections = [];

    logger.info('Connection pool destroyed');
  }

  /**
   * Resize the pool
   */
  async resize(newSize: number): Promise<void> {
    if (newSize < 1) {
      throw new Error('Pool size must be at least 1');
    }

    const currentSize = this.connections.length;

    if (newSize > currentSize) {
      // Add new connections
      for (let i = currentSize; i < newSize; i++) {
        const conn = new FTPSConnection(this.options);
        this.connections.push(conn);
        this.idleConnections.push(conn);
      }
    } else if (newSize < currentSize) {
      // Remove excess idle connections
      const excess = currentSize - newSize;
      for (let i = 0; i < excess && this.idleConnections.length > 0; i++) {
        const conn = this.idleConnections.pop()!;
        await conn.disconnect();
        const index = this.connections.indexOf(conn);
        if (index >= 0) {
          this.connections.splice(index, 1);
        }
      }
    }

    this.poolSize = newSize;
    logger.debug(`Pool resized to ${newSize} connections`);
  }
}