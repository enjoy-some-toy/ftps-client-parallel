"use strict";
/**
 * Helper functions for core modules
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
exports.sleep = sleep;
exports.withRetry = withRetry;
exports.formatSpeed = formatSpeed;
exports.calculateETA = calculateETA;
exports.createChunks = createChunks;
exports.mergeChunks = mergeChunks;
exports.isDirectory = isDirectory;
exports.ensureDir = ensureDir;
exports.getAvailableSpace = getAvailableSpace;
exports.checkDiskSpace = checkDiskSpace;
exports.getTempFilePath = getTempFilePath;
/**
 * Sleep for specified milliseconds
 */
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
/**
 * Execute function with retry logic
 */
async function withRetry(fn, config) {
    let lastError;
    for (let attempt = 0; attempt < config.maxRetries; attempt++) {
        try {
            return await fn();
        }
        catch (error) {
            lastError = error;
            // Don't retry on authentication errors
            if (error.code === 'EAUTH') {
                throw error;
            }
            // Calculate delay with exponential backoff
            const delay = Math.min(config.baseDelay * Math.pow(config.backoffFactor, attempt), config.maxDelay);
            console.warn(`Attempt ${attempt + 1} failed, retrying in ${delay}ms...`);
            await sleep(delay);
        }
    }
    throw lastError || new Error('All retry attempts failed');
}
/**
 * Format speed for display
 */
function formatSpeed(bytesPerSecond) {
    if (bytesPerSecond < 1024) {
        return `${bytesPerSecond.toFixed(0)} B/s`;
    }
    else if (bytesPerSecond < 1024 * 1024) {
        return `${(bytesPerSecond / 1024).toFixed(2)} KB/s`;
    }
    else {
        return `${(bytesPerSecond / (1024 * 1024)).toFixed(2)} MB/s`;
    }
}
/**
 * Calculate ETA
 */
function calculateETA(bytesDownloaded, totalBytes, speed) {
    if (speed <= 0)
        return Infinity;
    const remaining = totalBytes - bytesDownloaded;
    return remaining / speed;
}
/**
 * Create chunks for parallel download
 */
function createChunks(fileSize, chunkCount, minChunkSize = 256 * 1024 // 256KB minimum
) {
    // If file is too small for chunking, use single chunk
    if (fileSize < minChunkSize) {
        return [{ start: 0, end: fileSize }];
    }
    // Calculate actual chunk count based on file size
    // Each chunk should be at least minChunkSize
    const actualChunkCount = Math.min(chunkCount, Math.floor(fileSize / minChunkSize));
    if (actualChunkCount <= 1) {
        return [{ start: 0, end: fileSize }];
    }
    const chunks = [];
    const chunkSize = Math.floor(fileSize / actualChunkCount);
    for (let i = 0; i < actualChunkCount; i++) {
        const start = i * chunkSize;
        const end = i === actualChunkCount - 1 ? fileSize : start + chunkSize;
        chunks.push({ start, end });
    }
    return chunks;
}
/**
 * Merge chunks into single file (stream-based for memory efficiency)
 */
async function mergeChunks(chunkPaths, outputPath, cleanup = true) {
    const fs = await Promise.resolve().then(() => __importStar(require('fs')));
    const path = await Promise.resolve().then(() => __importStar(require('path')));
    // Ensure output directory exists
    const outputDir = path.dirname(outputPath);
    await fs.promises.mkdir(outputDir, { recursive: true });
    // Create output file
    const outputFd = await fs.promises.open(outputPath, 'w');
    try {
        // Sort chunks by index
        const sortedChunks = chunkPaths
            .map((p, i) => ({ path: p, index: i }))
            .sort((a, b) => a.index - b.index);
        // Merge chunks in order using streams to avoid memory issues
        const CHUNK_BUFFER_SIZE = 1024 * 1024; // 1MB buffer
        for (const chunk of sortedChunks) {
            // Check if chunk file exists
            try {
                await fs.promises.access(chunk.path);
            }
            catch {
                throw new Error(`Chunk file not found: ${chunk.path}`);
            }
            // Read and write in chunks to avoid memory overflow
            const inputFd = await fs.promises.open(chunk.path, 'r');
            try {
                const buffer = Buffer.alloc(CHUNK_BUFFER_SIZE);
                let bytesRead = 0;
                while (true) {
                    const { bytesRead: read } = await inputFd.read(buffer, 0, CHUNK_BUFFER_SIZE, bytesRead);
                    if (read === 0)
                        break;
                    await outputFd.write(buffer, 0, read, null);
                    bytesRead += read;
                }
            }
            finally {
                await inputFd.close();
            }
            // Cleanup chunk file
            if (cleanup) {
                await fs.promises.unlink(chunk.path).catch(() => { });
            }
        }
    }
    finally {
        await outputFd.close();
    }
}
/**
 * Check if path is a directory
 */
async function isDirectory(path) {
    const fs = await Promise.resolve().then(() => __importStar(require('fs')));
    try {
        const stats = await fs.promises.stat(path);
        return stats.isDirectory();
    }
    catch {
        return false;
    }
}
/**
 * Ensure directory exists
 */
async function ensureDir(dir) {
    const fs = await Promise.resolve().then(() => __importStar(require('fs')));
    try {
        await fs.promises.mkdir(dir, { recursive: true });
    }
    catch (error) {
        // Ignore error if directory already exists
        if (error.code !== 'EEXIST') {
            throw error;
        }
    }
}
/**
 * Get available disk space (simplified - returns large number)
 */
async function getAvailableSpace(path) {
    // Simplified implementation - returns a large number
    // In production, you could use a native module like 'check-disk-space'
    return Number.MAX_SAFE_INTEGER;
}
/**
 * Check if enough disk space available
 */
async function checkDiskSpace(path, requiredSize) {
    try {
        const available = await getAvailableSpace(path);
        return available >= requiredSize;
    }
    catch {
        // If we can't check, assume there's enough space
        return true;
    }
}
/**
 * Generate temporary file path
 */
function getTempFilePath(basePath, suffix = 'tmp') {
    const path = require('path');
    const dir = path.dirname(basePath);
    const ext = path.extname(basePath);
    const name = path.basename(basePath, ext);
    return path.join(dir, `${name}.${suffix}${ext}`);
}
//# sourceMappingURL=helpers.js.map