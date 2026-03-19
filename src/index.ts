#!/usr/bin/env node

/**
 * FTPS Accelerator - Main Entry Point
 */

export { CLI, main } from './cli';
export {
  ConnectionPool,
  FTPSConnection,
  FileManager,
  DownloadAccelerator
} from './core';
export * from './types';
export * from './utils';

// Run CLI if executed directly
if (require.main === module) {
  const { main } = require('./cli');
  main().catch((error: Error) => {
    console.error('Fatal error:', error.message);
    process.exit(1);
  });
}