/**
 * Helper functions for core modules
 */
import { RetryConfig } from '../types';
/**
 * Sleep for specified milliseconds
 */
export declare function sleep(ms: number): Promise<void>;
/**
 * Execute function with retry logic
 */
export declare function withRetry<T>(fn: () => Promise<T>, config: RetryConfig): Promise<T>;
/**
 * Format speed for display
 */
export declare function formatSpeed(bytesPerSecond: number): string;
/**
 * Calculate ETA
 */
export declare function calculateETA(bytesDownloaded: number, totalBytes: number, speed: number): number;
/**
 * Create chunks for parallel download
 */
export declare function createChunks(fileSize: number, chunkCount: number, minChunkSize?: number): Array<{
    start: number;
    end: number;
}>;
/**
 * Merge chunks into single file (stream-based for memory efficiency)
 */
export declare function mergeChunks(chunkPaths: string[], outputPath: string, cleanup?: boolean): Promise<void>;
/**
 * Check if path is a directory
 */
export declare function isDirectory(path: string): Promise<boolean>;
/**
 * Ensure directory exists
 */
export declare function ensureDir(dir: string): Promise<void>;
/**
 * Get available disk space (simplified - returns large number)
 */
export declare function getAvailableSpace(path: string): Promise<number>;
/**
 * Check if enough disk space available
 */
export declare function checkDiskSpace(path: string, requiredSize: number): Promise<boolean>;
/**
 * Generate temporary file path
 */
export declare function getTempFilePath(basePath: string, suffix?: string): string;
//# sourceMappingURL=helpers.d.ts.map