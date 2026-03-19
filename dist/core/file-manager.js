"use strict";
/**
 * File Manager - Directory browsing and file operations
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileManager = void 0;
const path = __importStar(require("path"));
const logger_1 = require("../utils/logger");
/**
 * File Manager for browsing and managing remote files
 */
class FileManager {
    constructor(conn) {
        this.currentPath = '/';
        this.conn = conn;
    }
    /**
     * Get current directory
     */
    getCurrentPath() {
        return this.currentPath;
    }
    /**
     * List files in current or specified directory
     */
    async listFiles(options = {}) {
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
        }
        catch (error) {
            logger_1.logger.error(`Failed to list directory ${targetPath}: ${error.message}`);
            throw error;
        }
    }
    /**
     * Change to specified directory
     */
    async changeDirectory(dirPath) {
        try {
            // Handle relative and absolute paths
            let newPath;
            if (dirPath.startsWith('/')) {
                newPath = dirPath;
            }
            else if (dirPath === '..') {
                newPath = path.dirname(this.currentPath);
            }
            else {
                newPath = path.join(this.currentPath, dirPath);
            }
            // Try to change directory
            await this.conn.cwd(newPath);
            this.currentPath = await this.conn.pwd();
            return this.currentPath;
        }
        catch (error) {
            logger_1.logger.error(`Failed to change to directory ${dirPath}: ${error.message}`);
            throw error;
        }
    }
    /**
     * Go to parent directory
     */
    async goUp() {
        return this.changeDirectory('..');
    }
    /**
     * Get file info
     */
    async getFileInfo(filePath) {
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
        }
        catch {
            return null;
        }
    }
    /**
     * Check if path exists
     */
    async exists(filePath) {
        const fullPath = this.resolvePath(filePath);
        try {
            await this.conn.size(fullPath);
            return true;
        }
        catch {
            // Check if it's a directory
            try {
                const currentPath = this.currentPath;
                await this.conn.cwd(fullPath);
                await this.conn.cwd(currentPath);
                return true;
            }
            catch {
                return false;
            }
        }
    }
    /**
     * Resolve relative path to absolute
     */
    resolvePath(relativePath) {
        if (relativePath.startsWith('/')) {
            return relativePath;
        }
        return path.join(this.currentPath, relativePath);
    }
    /**
     * Format file list for display
     */
    formatFileList(files) {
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
    getTotalSize(files) {
        return files
            .filter(f => f.type === 'file')
            .reduce((sum, f) => sum + f.size, 0);
    }
    /**
     * Group files by type
     */
    groupByType(files) {
        return {
            directories: files.filter(f => f.type === 'directory'),
            files: files.filter(f => f.type === 'file')
        };
    }
    /**
     * Format size for display
     */
    formatSize(bytes) {
        if (bytes < 1024)
            return `${bytes} B`;
        if (bytes < 1024 * 1024)
            return `${(bytes / 1024).toFixed(1)} KB`;
        if (bytes < 1024 * 1024 * 1024)
            return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
        return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }
}
exports.FileManager = FileManager;
//# sourceMappingURL=file-manager.js.map