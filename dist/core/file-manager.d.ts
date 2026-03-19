/**
 * File Manager - Directory browsing and file operations
 */
import { FileInfo, FileListOptions } from '../types';
import { FTPSConnection } from './connection';
/**
 * File Manager for browsing and managing remote files
 */
export declare class FileManager {
    private conn;
    private currentPath;
    constructor(conn: FTPSConnection);
    /**
     * Get current directory
     */
    getCurrentPath(): string;
    /**
     * List files in current or specified directory
     */
    listFiles(options?: FileListOptions): Promise<FileInfo[]>;
    /**
     * Change to specified directory
     */
    changeDirectory(dirPath: string): Promise<string>;
    /**
     * Go to parent directory
     */
    goUp(): Promise<string>;
    /**
     * Get file info
     */
    getFileInfo(filePath: string): Promise<FileInfo | null>;
    /**
     * Check if path exists
     */
    exists(filePath: string): Promise<boolean>;
    /**
     * Resolve relative path to absolute
     */
    resolvePath(relativePath: string): string;
    /**
     * Format file list for display
     */
    formatFileList(files: FileInfo[]): string[];
    /**
     * Get total size of files
     */
    getTotalSize(files: FileInfo[]): number;
    /**
     * Group files by type
     */
    groupByType(files: FileInfo[]): {
        directories: FileInfo[];
        files: FileInfo[];
    };
    /**
     * Format size for display
     */
    private formatSize;
}
//# sourceMappingURL=file-manager.d.ts.map