/**
 * Tests for Helper functions
 */

import {
  createChunks,
  formatSpeed,
  calculateETA
} from '../src/core/helpers';

describe('createChunks', () => {
  it('should create single chunk for small files', () => {
    const chunks = createChunks(100, 4, 256 * 1024);

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual({ start: 0, end: 100 });
  });

  it('should create multiple chunks for large files', () => {
    const fileSize = 4 * 1024 * 1024; // 4MB
    const chunks = createChunks(fileSize, 4, 256 * 1024);

    expect(chunks).toHaveLength(4);
    expect(chunks[0].start).toBe(0);
    expect(chunks[chunks.length - 1].end).toBe(fileSize);
  });

  it('should create chunks that cover entire file', () => {
    const fileSize = 10 * 1024 * 1024; // 10MB
    const chunks = createChunks(fileSize, 5, 256 * 1024);

    // Verify total coverage
    const totalCoverage = chunks.reduce((sum, chunk) => sum + (chunk.end - chunk.start), 0);
    expect(totalCoverage).toBe(fileSize);
  });

  it('should have non-overlapping chunks', () => {
    const fileSize = 8 * 1024 * 1024; // 8MB
    const chunks = createChunks(fileSize, 4, 256 * 1024);

    for (let i = 1; i < chunks.length; i++) {
      expect(chunks[i].start).toBe(chunks[i - 1].end);
    }
  });
});

describe('formatSpeed', () => {
  it('should format bytes per second', () => {
    expect(formatSpeed(100)).toBe('100 B/s');
  });

  it('should format kilobytes per second', () => {
    expect(formatSpeed(1024)).toBe('1.00 KB/s');
    expect(formatSpeed(2048)).toBe('2.00 KB/s');
  });

  it('should format megabytes per second', () => {
    expect(formatSpeed(1024 * 1024)).toBe('1.00 MB/s');
  });
});

describe('calculateETA', () => {
  it('should calculate correct ETA', () => {
    const eta = calculateETA(500, 1000, 100);
    expect(eta).toBe(5); // 500 bytes remaining at 100 bytes/sec = 5 seconds
  });

  it('should return Infinity for zero speed', () => {
    const eta = calculateETA(0, 1000, 0);
    expect(eta).toBe(Infinity);
  });

  it('should return 0 when download complete', () => {
    const eta = calculateETA(1000, 1000, 100);
    expect(eta).toBe(0);
  });
});