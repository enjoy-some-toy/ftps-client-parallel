/**
 * Helper functions for core modules
 */

import { RetryConfig } from '../types';

/**
 * Sleep for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Execute function with retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt < config.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      // Don't retry on authentication errors
      if ((error as any).code === 'EAUTH') {
        throw error;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        config.baseDelay * Math.pow(config.backoffFactor, attempt),
        config.maxDelay
      );

      console.warn(`Attempt ${attempt + 1} failed, retrying in ${delay}ms...`);
      await sleep(delay);
    }
  }

  throw lastError || new Error('All retry attempts failed');
}

/**
 * Format speed for display
 */
export function formatSpeed(bytesPerSecond: number): string {
  if (bytesPerSecond < 1024) {
    return `${bytesPerSecond.toFixed(0)} B/s`;
  } else if (bytesPerSecond < 1024 * 1024) {
    return `${(bytesPerSecond / 1024).toFixed(2)} KB/s`;
  } else {
    return `${(bytesPerSecond / (1024 * 1024)).toFixed(2)} MB/s`;
  }
}

/**
 * Calculate ETA
 */
export function calculateETA(
  bytesDownloaded: number,
  totalBytes: number,
  speed: number
): number {
  if (speed <= 0) return Infinity;
  const remaining = totalBytes - bytesDownloaded;
  return remaining / speed;
}

/**
 * Create chunks for parallel download
 */
export function createChunks(
  fileSize: number,
  chunkCount: number,
  minChunkSize: number = 256 * 1024 // 256KB minimum
): Array<{ start: number; end: number }> {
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

  const chunks: Array<{ start: number; end: number }> = [];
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
export async function mergeChunks(
  chunkPaths: string[],
  outputPath: string,
  cleanup: boolean = true
): Promise<void> {
  const fs = await import('fs');
  const path = await import('path');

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
      } catch {
        throw new Error(`Chunk file not found: ${chunk.path}`);
      }

      // Read and write in chunks to avoid memory overflow
      const inputFd = await fs.promises.open(chunk.path, 'r');
      try {
        const buffer = Buffer.alloc(CHUNK_BUFFER_SIZE);
        let bytesRead = 0;

        while (true) {
          const { bytesRead: read } = await inputFd.read(buffer, 0, CHUNK_BUFFER_SIZE, bytesRead);
          if (read === 0) break;

          await outputFd.write(buffer, 0, read, null);
          bytesRead += read;
        }
      } finally {
        await inputFd.close();
      }

      // Cleanup chunk file
      if (cleanup) {
        await fs.promises.unlink(chunk.path).catch(() => {});
      }
    }
  } finally {
    await outputFd.close();
  }
}

/**
 * Check if path is a directory
 */
export async function isDirectory(path: string): Promise<boolean> {
  const fs = await import('fs');
  try {
    const stats = await fs.promises.stat(path);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

/**
 * Ensure directory exists
 */
export async function ensureDir(dir: string): Promise<void> {
  const fs = await import('fs');
  try {
    await fs.promises.mkdir(dir, { recursive: true });
  } catch (error: any) {
    // Ignore error if directory already exists
    if (error.code !== 'EEXIST') {
      throw error;
    }
  }
}

/**
 * Get available disk space (simplified - returns large number)
 */
export async function getAvailableSpace(path: string): Promise<number> {
  // Simplified implementation - returns a large number
  // In production, you could use a native module like 'check-disk-space'
  return Number.MAX_SAFE_INTEGER;
}

/**
 * Check if enough disk space available
 */
export async function checkDiskSpace(path: string, requiredSize: number): Promise<boolean> {
  try {
    const available = await getAvailableSpace(path);
    return available >= requiredSize;
  } catch {
    // If we can't check, assume there's enough space
    return true;
  }
}

/**
 * Generate temporary file path
 */
export function getTempFilePath(basePath: string, suffix: string = 'tmp'): string {
  const path = require('path');
  const dir = path.dirname(basePath);
  const ext = path.extname(basePath);
  const name = path.basename(basePath, ext);
  return path.join(dir, `${name}.${suffix}${ext}`);
}