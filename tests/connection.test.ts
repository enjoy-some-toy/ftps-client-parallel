/**
 * Tests for Connection Pool
 */

import { ConnectionPool, FTPSConnection } from '../src/core/connection';

// Mock basic-ftp
jest.mock('basic-ftp', () => {
  return {
    Client: jest.fn().mockImplementation(() => ({
      access: jest.fn().mockResolvedValue(undefined),
      close: jest.fn(),
      list: jest.fn().mockResolvedValue([
        { name: 'file1.txt', type: 1, size: 1024, modifiedAt: new Date() },
        { name: 'folder', type: 2, size: 0, modifiedAt: new Date() }
      ]),
      cd: jest.fn().mockResolvedValue(undefined),
      pwd: jest.fn().mockResolvedValue('/'),
      size: jest.fn().mockResolvedValue(1024),
      downloadTo: jest.fn().mockResolvedValue(undefined),
      download: jest.fn().mockResolvedValue(undefined),
      send: jest.fn().mockResolvedValue(''),
      ftp: { verbose: false }
    })),
    FileType: {
      File: 1,
      Directory: 2,
      SymbolicLink: 3
    }
  };
});

describe('ConnectionPool', () => {
  const defaultOptions = {
    host: 'localhost',
    port: 990,
    user: 'test',
    password: 'test',
    secure: 'implicit' as const
  };

  describe('initialization', () => {
    it('should create pool with specified size', async () => {
      const pool = new ConnectionPool(defaultOptions, 5);
      await pool.initialize();

      const status = pool.getStatus();
      expect(status.total).toBe(5);
      expect(status.idle).toBe(5);

      await pool.destroy();
    });

    it('should start with zero connections', () => {
      const pool = new ConnectionPool(defaultOptions, 3);
      const status = pool.getStatus();
      expect(status.total).toBe(0);
    });
  });

  describe('acquire and release', () => {
    it('should acquire a connection', async () => {
      const pool = new ConnectionPool(defaultOptions, 2);
      await pool.initialize();

      const conn = await pool.acquire();
      expect(conn).toBeDefined();

      const status = pool.getStatus();
      expect(status.busy).toBe(1);
      expect(status.idle).toBe(1);

      await pool.destroy();
    });

    it('should release connection back to pool', async () => {
      const pool = new ConnectionPool(defaultOptions, 2);
      await pool.initialize();

      const conn = await pool.acquire();
      pool.release(conn);

      const status = pool.getStatus();
      expect(status.idle).toBe(2);
      expect(status.busy).toBe(0);

      await pool.destroy();
    });
  });

  describe('pool status', () => {
    it('should return correct status', async () => {
      const pool = new ConnectionPool(defaultOptions, 3);
      await pool.initialize();

      const status = pool.getStatus();
      expect(status).toEqual({
        total: 3,
        idle: 3,
        busy: 0,
        waiting: 0
      });

      await pool.destroy();
    });
  });

  describe('destroy', () => {
    it('should clean up all connections', async () => {
      const pool = new ConnectionPool(defaultOptions, 3);
      await pool.initialize();
      await pool.destroy();

      const status = pool.getStatus();
      expect(status.total).toBe(0);
    });
  });
});

describe('FTPSConnection', () => {
  const defaultOptions = {
    host: 'localhost',
    port: 990,
    user: 'test',
    password: 'test',
    secure: 'implicit' as const
  };

  it('should create connection with options', () => {
    const conn = new FTPSConnection(defaultOptions);
    expect(conn.isConnected()).toBe(false);
  });

  it('should connect to server', async () => {
    const conn = new FTPSConnection(defaultOptions);
    await conn.connect();
    expect(conn.isConnected()).toBe(true);
    await conn.disconnect();
  });

  it('should list files', async () => {
    const conn = new FTPSConnection(defaultOptions);
    await conn.connect();

    const files = await conn.list();
    expect(files).toHaveLength(2);
    expect(files[0].name).toBe('file1.txt');
    expect(files[1].name).toBe('folder');

    await conn.disconnect();
  });
});