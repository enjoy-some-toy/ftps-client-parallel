/**
 * Download Accelerator - Core speed optimization module
 *
 * Implements multiple strategies for accelerating FTPS downloads:
 * 1. Chunk Download: Split single file into chunks for parallel download
 * 2. Parallel Files: Download multiple files simultaneously
 * 3. Auto Strategy: Automatically select optimal strategy
 */
import { EventEmitter } from 'events';
import { FileInfo, DownloadTask, AcceleratorOptions } from '../types';
import { ConnectionPool } from './connection';
/**
 * Download Accelerator
 */
export declare class DownloadAccelerator extends EventEmitter {
    private pool;
    private options;
    private tasks;
    private running;
    private activeDownloads;
    constructor(pool: ConnectionPool, options?: AcceleratorOptions);
    /**
     * Add download task
     */
    addTask(file: FileInfo, localPath?: string): DownloadTask;
    /**
     * Add multiple tasks
     */
    addTasks(files: FileInfo[]): DownloadTask[];
    /**
     * Get task by ID
     */
    getTask(id: string): DownloadTask | undefined;
    /**
     * Get all tasks
     */
    getTasks(): DownloadTask[];
    /**
     * Start downloading all tasks
     */
    start(): Promise<void>;
    /**
     * Stop all downloads
     */
    stop(): void;
    /**
     * Download a single task with optimal strategy
     */
    private downloadTask;
    /**
     * Select optimal download strategy
     */
    private selectStrategy;
    /**
     * Simple download (single connection)
     */
    private downloadSimple;
    /**
     * Chunked parallel download with real-time progress
     */
    private downloadWithChunks;
    /**
     * Clear all tasks
     */
    clearTasks(): void;
    /**
     * Get statistics
     */
    getStats(): {
        totalTasks: number;
        pendingTasks: number;
        completedTasks: number;
        failedTasks: number;
        activeDownloads: number;
    };
}
//# sourceMappingURL=accelerator.d.ts.map