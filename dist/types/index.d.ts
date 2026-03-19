/**
 * Type definitions for FTPS Accelerator
 */
export interface ServerConfig {
    id: string;
    name: string;
    host: string;
    port: number;
    user: string;
    password: string;
    secure: 'implicit' | 'explicit';
    createdAt: Date;
    lastUsed: Date;
}
export interface ConnectionOptions {
    host: string;
    port: number;
    user: string;
    password: string;
    secure?: 'implicit' | 'explicit';
    timeout?: number;
}
export interface PoolStatus {
    total: number;
    idle: number;
    busy: number;
    waiting: number;
}
export interface FileInfo {
    name: string;
    type: 'file' | 'directory' | 'symlink';
    size: number;
    modifiedAt: Date;
    permissions: string;
    path: string;
}
export interface FileListOptions {
    path?: string;
    pattern?: string;
}
export interface DownloadOptions {
    remotePath: string;
    localPath: string;
    start?: number;
    end?: number;
    onProgress?: (progress: ProgressInfo) => void;
}
export interface ProgressInfo {
    bytesDownloaded: number;
    totalBytes: number;
    percentage: number;
    speed: number;
    eta: number;
}
export interface DownloadTask {
    id: string;
    remotePath: string;
    localPath: string;
    size: number;
    status: TaskStatus;
    progress: number;
    speed: number;
    bytesDownloaded: number;
    error?: string;
}
export type TaskStatus = 'pending' | 'downloading' | 'completed' | 'failed' | 'paused';
export interface ChunkInfo {
    index: number;
    start: number;
    end: number;
    downloaded: number;
    completed: boolean;
    localPath: string;
}
export interface ResumeRecord {
    taskId: string;
    remotePath: string;
    localPath: string;
    size: number;
    chunks: ChunkInfo[];
    startedAt: Date;
    updatedAt: Date;
}
export interface AcceleratorOptions {
    concurrent?: number;
    chunksPerFile?: number;
    minChunkSize?: number;
    minFileSizeForChunk?: number;
    outputDir?: string;
    onProgress?: (task: DownloadTask) => void;
    onComplete?: (task: DownloadTask) => void;
    onError?: (task: DownloadTask, error: Error) => void;
}
export interface StrategyOptions {
    onProgress?: (progress: ProgressInfo) => void;
    onChunkProgress?: (chunkIndex: number, progress: ProgressInfo) => void;
}
export type StrategyType = 'chunk' | 'parallel' | 'auto' | 'simple';
export interface AppConfig {
    servers: ServerConfig[];
    defaults: DefaultConfig;
}
export interface DefaultConfig {
    concurrent: number;
    chunksPerFile: number;
    outputDir: string;
    timeout: number;
}
export interface ParsedArgs {
    host?: string;
    port?: number;
    user?: string;
    password?: string;
    config?: string;
    download?: string;
    output?: string;
    jobs?: number;
    chunks?: number;
    noChunk?: boolean;
    saveConfig?: boolean;
    list?: boolean;
}
export interface BrowseResult {
    action: 'download' | 'navigate' | 'back' | 'search' | 'quit' | 'refresh';
    path?: string;
    files?: FileInfo[];
    selectedFiles?: FileInfo[];
    searchPattern?: string;
}
export interface DownloadResult {
    task: DownloadTask;
    success: boolean;
    duration: number;
    averageSpeed: number;
}
export type ErrorCode = 'ECONNREFUSED' | 'ETIMEDOUT' | 'EAUTH' | 'ENOENT' | 'EDQUOT' | 'EPERM' | 'ENOSPC' | 'EUNKNOWN';
export interface FTPSError extends Error {
    code: ErrorCode;
    originalError?: Error;
}
export interface RetryConfig {
    maxRetries: number;
    baseDelay: number;
    maxDelay: number;
    backoffFactor: number;
}
//# sourceMappingURL=index.d.ts.map