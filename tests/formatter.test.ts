/**
 * Tests for Formatter utility
 */

import {
  formatBytes,
  formatSpeed,
  formatDuration,
  formatETA,
  formatPercent,
  truncate,
  generateId
} from '../src/utils/formatter';

describe('formatBytes', () => {
  it('should format zero bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
  });

  it('should format bytes', () => {
    expect(formatBytes(100)).toBe('100 B');
    expect(formatBytes(999)).toBe('999 B');
  });

  it('should format kilobytes', () => {
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1024 * 10)).toBe('10 KB');
    expect(formatBytes(1024 * 1.5)).toBe('1.5 KB');
  });

  it('should format megabytes', () => {
    expect(formatBytes(1024 * 1024)).toBe('1 MB');
    expect(formatBytes(1024 * 1024 * 100)).toBe('100 MB');
  });

  it('should format gigabytes', () => {
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1 GB');
  });
});

describe('formatSpeed', () => {
  it('should format speed with /s suffix', () => {
    expect(formatSpeed(1024)).toBe('1 KB/s');
    expect(formatSpeed(1024 * 1024)).toBe('1 MB/s');
  });
});

describe('formatDuration', () => {
  it('should format seconds', () => {
    expect(formatDuration(30)).toBe('0:30');
    expect(formatDuration(59)).toBe('0:59');
  });

  it('should format minutes', () => {
    expect(formatDuration(60)).toBe('1:00');
    expect(formatDuration(90)).toBe('1:30');
  });

  it('should format hours', () => {
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3661)).toBe('1:01:01');
  });

  it('should handle negative values', () => {
    expect(formatDuration(-1)).toBe('--:--');
  });

  it('should handle infinity', () => {
    expect(formatDuration(Infinity)).toBe('--:--');
  });
});

describe('formatETA', () => {
  it('should format short durations', () => {
    expect(formatETA(30)).toBe('30s');
    expect(formatETA(90)).toBe('1m 30s');
  });

  it('should format hours', () => {
    expect(formatETA(3600)).toBe('1h 0m');
    expect(formatETA(3661)).toBe('1h 1m');
  });

  it('should handle edge cases', () => {
    expect(formatETA(-1)).toBe('calculating...');
    expect(formatETA(Infinity)).toBe('calculating...');
  });
});

describe('formatPercent', () => {
  it('should calculate percentage', () => {
    expect(formatPercent(50, 100)).toBe('50.0%');
    expect(formatPercent(1, 3)).toBe('33.3%');
  });

  it('should handle zero total', () => {
    expect(formatPercent(0, 0)).toBe('0%');
  });

  it('should handle 100%', () => {
    expect(formatPercent(100, 100)).toBe('100.0%');
  });
});

describe('truncate', () => {
  it('should not truncate short strings', () => {
    expect(truncate('hello', 10)).toBe('hello');
  });

  it('should truncate long strings', () => {
    expect(truncate('hello world', 8)).toBe('hello...');
  });

  it('should handle exact length', () => {
    expect(truncate('hello', 5)).toBe('hello');
  });
});

describe('generateId', () => {
  it('should generate unique IDs', () => {
    const id1 = generateId();
    const id2 = generateId();

    expect(id1).toBeDefined();
    expect(id2).toBeDefined();
    expect(id1).not.toBe(id2);
  });

  it('should generate non-empty string', () => {
    const id = generateId();
    expect(id.length).toBeGreaterThan(0);
  });
});