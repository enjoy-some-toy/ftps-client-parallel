/**
 * Formatter utility for FTPS Accelerator
 */
/**
 * Format bytes to human readable size
 */
export declare function formatBytes(bytes: number, decimals?: number): string;
/**
 * Format speed (bytes per second) to human readable
 */
export declare function formatSpeed(bytesPerSecond: number): string;
/**
 * Format duration in seconds to human readable
 */
export declare function formatDuration(seconds: number): string;
/**
 * Format ETA (estimated time of arrival)
 */
export declare function formatETA(seconds: number): string;
/**
 * Format date to locale string
 */
export declare function formatDate(date: Date): string;
/**
 * Format file permissions (rwxrwxrwx)
 */
export declare function formatPermissions(permissions: string): string;
/**
 * Format percentage
 */
export declare function formatPercent(value: number, total: number): string;
/**
 * Truncate string to max length
 */
export declare function truncate(str: string, maxLength: number): string;
/**
 * Pad string to length
 */
export declare function pad(str: string, length: number, char?: string): string;
/**
 * Get file extension
 */
export declare function getFileExtension(filename: string): string;
/**
 * Check if file is binary based on extension
 */
export declare function isBinaryFile(filename: string): boolean;
/**
 * Parse size string to bytes
 */
export declare function parseSizeToBytes(sizeStr: string): number;
/**
 * Generate unique ID
 */
export declare function generateId(): string;
//# sourceMappingURL=formatter.d.ts.map