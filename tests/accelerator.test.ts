/**
 * Tests for Download Accelerator
 */

import { DownloadAccelerator } from '../src/core/accelerator';
import { ConnectionPool } from '../src/core/connection';
import { FileInfo } from '../src/types';

// Mock dependencies
jest.mock('../src/core/connection');
jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  promises: {
    mkdir: jest.fn().mockResolvedValue(undefined),
    stat: jest.fn().mockResolvedValue({ size: 0 }),
    readFile: jest.fn().mockResolvedValue(Buffer.from('')),
    writeFile: jest.fn().mockResolvedValue(undefined),
    unlink: jest.fn().mockResolvedValue(undefined)
  },
  existsSync: jest.fn().mockReturnValue(false),
  statSync: jest.fn().mockReturnValue({ size: 0 }),
  renameSync: jest.fn(),
  mkdirSync: jest.fn()
}));

describe('DownloadAccelerator', () => {
  let mockPool: jest.Mocked<ConnectionPool>;

  const mockConnection = {
    connect: jest.fn().mockResolvedValue(undefined),
    disconnect: jest.fn().mockResolvedValue(undefined),
    isConnected: jest.fn().mockReturnValue(true),
    list: jest.fn().mockResolvedValue([]),
    cwd: jest.fn().mockResolvedValue('/'),
    pwd: jest.fn().mockResolvedValue('/'),
    size: jest.fn().mockResolvedValue(1024),
    download: jest.fn().mockResolvedValue(undefined),
    downloadTo: jest.fn().mockResolvedValue(undefined),
    supportsResume: jest.fn().mockResolvedValue(true),
    send: jest.fn().mockResolvedValue('')
  };

  beforeEach(() => {
    mockPool = {
      initialize: jest.fn().mockResolvedValue(undefined),
      acquire: jest.fn().mockResolvedValue(mockConnection),
      release: jest.fn(),
      destroy: jest.fn().mockResolvedValue(undefined),
      getStatus: jest.fn().mockReturnValue({ total: 5, idle: 5, busy: 0, waiting: 0 })
    } as any;
  });

  describe('task management', () => {
    it('should add a download task', () => {
      const accelerator = new DownloadAccelerator(mockPool as any);

      const file: FileInfo = {
        name: 'test.txt',
        type: 'file',
        size: 1024,
        modifiedAt: new Date(),
        permissions: 'rw-r--r--',
        path: '/'
      };

      const task = accelerator.addTask(file);

      expect(task.id).toBeDefined();
      expect(task.remotePath).toBe('/test.txt');
      expect(task.status).toBe('pending');
    });

    it('should add multiple tasks', () => {
      const accelerator = new DownloadAccelerator(mockPool as any);

      const files: FileInfo[] = [
        { name: 'file1.txt', type: 'file', size: 1024, modifiedAt: new Date(), permissions: '', path: '/' },
        { name: 'file2.txt', type: 'file', size: 2048, modifiedAt: new Date(), permissions: '', path: '/' }
      ];

      const tasks = accelerator.addTasks(files);

      expect(tasks).toHaveLength(2);
      expect(accelerator.getTasks()).toHaveLength(2);
    });

    it('should get task by ID', () => {
      const accelerator = new DownloadAccelerator(mockPool as any);

      const file: FileInfo = {
        name: 'test.txt', type: 'file', size: 1024, modifiedAt: new Date(), permissions: '', path: '/'
      };

      const task = accelerator.addTask(file);
      const retrieved = accelerator.getTask(task.id);

      expect(retrieved).toEqual(task);
    });

    it('should return undefined for non-existent task', () => {
      const accelerator = new DownloadAccelerator(mockPool as any);
      const task = accelerator.getTask('non-existent');
      expect(task).toBeUndefined();
    });

    it('should clear all tasks', () => {
      const accelerator = new DownloadAccelerator(mockPool as any);

      const files: FileInfo[] = [
        { name: 'file1.txt', type: 'file', size: 1024, modifiedAt: new Date(), permissions: '', path: '/' },
        { name: 'file2.txt', type: 'file', size: 2048, modifiedAt: new Date(), permissions: '', path: '/' }
      ];

      accelerator.addTasks(files);
      accelerator.clearTasks();

      expect(accelerator.getTasks()).toHaveLength(0);
    });
  });

  describe('statistics', () => {
    it('should return correct statistics', () => {
      const accelerator = new DownloadAccelerator(mockPool as any);

      const files: FileInfo[] = [
        { name: 'file1.txt', type: 'file', size: 1024, modifiedAt: new Date(), permissions: '', path: '/' },
        { name: 'file2.txt', type: 'file', size: 2048, modifiedAt: new Date(), permissions: '', path: '/' }
      ];

      accelerator.addTasks(files);

      const stats = accelerator.getStats();

      expect(stats.totalTasks).toBe(2);
      expect(stats.pendingTasks).toBe(2);
      expect(stats.completedTasks).toBe(0);
    });
  });
});