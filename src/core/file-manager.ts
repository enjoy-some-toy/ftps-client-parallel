/**
 * File Manager - Directory browsing and file operations
 */

import * as path from 'path';
import { FileInfo, FileListOptions } from '../types';
import { FTPSConnection } from './connection';
import { logger } from '../utils/logger';

/**
 * File Manager for browsing and managing remote files
 */
export class FileManager {
  private conn: FTPSConnection;
  private currentPath: string = '/';

  constructor(conn: FTPSConnection) {
    this.conn = conn;
  }

  /**
   * Get current directory
   */
  getCurrentPath(): string {
    return this.currentPath;
  }

  /**
   * List files in current or specified directory
   */
  async listFiles(options: FileListOptions = {}): Promise<FileInfo[]> {
    const targetPath = options.path || this.currentPath;

    try {
      const files = await this.conn.list(targetPath);

      // Filter by pattern if specified
      let filteredFiles = files;
      if (options.pattern) {
        const pattern = options.pattern.toLowerCase();
        filteredFiles = files.filter(f => f.name.toLowerCase().includes(pattern));
      }

      // Update path for each file
      return filteredFiles.map(f => ({
        ...f,
        path: targetPath
      }));
    } catch (error) {
      logger.error(`Failed to list directory ${targetPath}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Change to specified directory
   */
  async changeDirectory(dirPath: string): Promise<string> {
    try {
      // Handle relative and absolute paths
      let newPath: string;
      if (dirPath.startsWith('/')) {
        newPath = dirPath;
      } else if (dirPath === '..') {
        newPath = path.dirname(this.currentPath);
      } else {
        newPath = path.join(this.currentPath, dirPath);
      }

      // Try to change directory
      await this.conn.cwd(newPath);
      this.currentPath = await this.conn.pwd();

      return this.currentPath;
    } catch (error) {
      logger.error(`Failed to change to directory ${dirPath}: ${(error as Error).message}`);
      throw error;
    }
  }

  /**
   * Go to parent directory
   */
  async goUp(): Promise<string> {
    return this.changeDirectory('..');
  }

  /**
   * Get file info
   */
  async getFileInfo(filePath: string): Promise<FileInfo | null> {
    try {
      const fullPath = this.resolvePath(filePath);
      const size = await this.conn.size(fullPath);

      return {
        name: path.basename(fullPath),
        type: 'file',
        size: size,
        modifiedAt: new Date(),
        permissions: '',
        path: path.dirname(fullPath)
      };
    } catch {
      return null;
    }
  }

  /**
   * Check if path exists
   */
  async exists(filePath: string): Promise<boolean> {
    const fullPath = this.resolvePath(filePath);
    try {
      await this.conn.size(fullPath);
      return true;
    } catch {
      // Check if it's a directory
      try {
        const currentPath = this.currentPath;
        await this.conn.cwd(fullPath);
        await this.conn.cwd(currentPath);
        return true;
      } catch {
        return false;
      }
    }
  }

  /**
   * Resolve relative path to absolute
   */
  resolvePath(relativePath: string): string {
    if (relativePath.startsWith('/')) {
      return relativePath;
    }
    return path.join(this.currentPath, relativePath);
  }

  /**
   * Format file list for display
   */
  formatFileList(files: FileInfo[]): string[] {
    return files.map(file => {
      const typeIcon = file.type === 'directory' ? '📁' : '📄';
      const size = file.type === 'directory' ? '' : this.formatSize(file.size);
      const date = file.modifiedAt ? file.modifiedAt.toLocaleDateString() : '';

      return `${typeIcon} ${file.name.padEnd(30)} ${size.padStart(12)} ${date}`;
    });
  }

  /**
   * Get total size of files
   */
  getTotalSize(files: FileInfo[]): number {
    return files
      .filter(f => f.type === 'file')
      .reduce((sum, f) => sum + f.size, 0);
  }

  /**
   * Group files by type
   */
  groupByType(files: FileInfo[]): {
    directories: FileInfo[];
    files: FileInfo[];
  } {
    return {
      directories: files.filter(f => f.type === 'directory'),
      files: files.filter(f => f.type === 'file')
    };
  }

  /**
   * Format size for display
   */
  private formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
}