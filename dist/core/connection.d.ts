/**
 * FTPS Connection and Connection Pool
 */
import { EventEmitter } from 'events';
import { Writable } from 'stream';
import { ConnectionOptions, FileInfo, PoolStatus } from '../types';
export type ProgressHandler = (bytes: number) => void;
/**
 * FTPS Connection wrapper
 */
export declare class FTPSConnection extends EventEmitter {
    private client;
    private options;
    private _isConnected;
    private _supportsResume;
    constructor(options: ConnectionOptions);
    /**
     * Connect to FTPS server
     */
    connect(): Promise<void>;
    /**
     * Disconnect from server
     */
    disconnect(): Promise<void>;
    /**
     * Check if connected
     */
    isConnected(): boolean;
    /**
     * List directory contents
     */
    list(path?: string): Promise<FileInfo[]>;
    /**
     * Change working directory
     */
    cwd(path: string): Promise<string>;
    /**
     * Get current working directory
     */
    pwd(): Promise<string>;
    /**
     * Get file size
     */
    size(path: string): Promise<number>;
    /**
     * Download file with optional progress callback
     */
    download(remotePath: string, localPath: string, start?: number, onProgress?: ProgressHandler): Promise<void>;
    /**
     * Download to writable stream
     */
    downloadToStream(writable: Writable, remotePath: string, start?: number): Promise<void>;
    /**
     * Check if server supports resume (REST command)
     */
    supportsResume(): Promise<boolean>;
    /**
     * Send NOOP command to keep connection alive
     */
    sendNoop(): Promise<void>;
    /**
     * Ensure connection is active
     */
    private ensureConnected;
    /**
     * Map FTP file type to our type
     */
    private mapFileType;
    /**
     * Format permissions to string
     */
    private formatPermissions;
    /**
     * Get error code from error
     */
    private getErrorCode;
}
/**
 * Connection Pool
 */
export declare class ConnectionPool {
    private options;
    private poolSize;
    private connections;
    private idleConnections;
    private waitingQueue;
    private _isDestroyed;
    constructor(options: ConnectionOptions, poolSize?: number);
    /**
     * Initialize the pool
     */
    initialize(): Promise<void>;
    /**
     * Acquire a connection from the pool
     */
    acquire(): Promise<FTPSConnection>;
    /**
     * Release a connection back to the pool
     */
    release(conn: FTPSConnection): void;
    /**
     * Get pool status
     */
    getStatus(): PoolStatus;
    /**
     * Destroy all connections
     */
    destroy(): Promise<void>;
    /**
     * Resize the pool
     */
    resize(newSize: number): Promise<void>;
}
//# sourceMappingURL=connection.d.ts.map