"use strict";
/**
 * FTPS Connection and Connection Pool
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
exports.ConnectionPool = exports.FTPSConnection = void 0;
const ftp = __importStar(require("basic-ftp"));
const events_1 = require("events");
const logger_1 = require("../utils/logger");
const helpers_1 = require("./helpers");
// Default retry configuration
const DEFAULT_RETRY_CONFIG = {
    maxRetries: 3,
    baseDelay: 1000,
    maxDelay: 30000,
    backoffFactor: 2
};
/**
 * FTPS Connection wrapper
 */
class FTPSConnection extends events_1.EventEmitter {
    constructor(options) {
        super();
        this.client = null;
        this._isConnected = false;
        this._supportsResume = null;
        this.options = {
            secure: 'implicit',
            timeout: 30000,
            ...options
        };
    }
    /**
     * Connect to FTPS server
     */
    async connect() {
        if (this._isConnected && this.client) {
            return;
        }
        this.client = new ftp.Client();
        this.client.ftp.verbose = false;
        // Set longer timeout for large file downloads
        this.client.ftp.socket?.setTimeout(600000); // 10 minutes
        try {
            await this.client.access({
                host: this.options.host,
                port: this.options.port,
                user: this.options.user,
                password: this.options.password,
                secure: this.options.secure === 'implicit' ? 'implicit' : true,
                secureOptions: {
                    rejectUnauthorized: false // Allow self-signed certificates
                }
            });
            this._isConnected = true;
            this.emit('connected');
            logger_1.logger.debug(`Connected to ${this.options.host}:${this.options.port}`);
        }
        catch (error) {
            this._isConnected = false;
            const ftpError = {
                name: 'FTPSError',
                message: `Connection failed: ${error.message}`,
                code: this.getErrorCode(error),
                originalError: error
            };
            throw ftpError;
        }
    }
    /**
     * Disconnect from server
     */
    async disconnect() {
        if (this.client) {
            try {
                this.client.close();
            }
            catch {
                // Ignore close errors
            }
            this.client = null;
            this._isConnected = false;
            this.emit('disconnected');
        }
    }
    /**
     * Check if connected
     */
    isConnected() {
        return this._isConnected && this.client !== null;
    }
    /**
     * List directory contents
     */
    async list(path) {
        await this.ensureConnected();
        try {
            const files = await this.client.list(path);
            return files.map(file => ({
                name: file.name,
                type: this.mapFileType(file.type),
                size: file.size,
                modifiedAt: file.modifiedAt || new Date(),
                permissions: this.formatPermissions(file.permissions),
                path: path || '/'
            }));
        }
        catch (error) {
            logger_1.logger.error(`Failed to list directory: ${error.message}`);
            throw error;
        }
    }
    /**
     * Change working directory
     */
    async cwd(path) {
        await this.ensureConnected();
        try {
            await this.client.cd(path);
            return await this.pwd();
        }
        catch (error) {
            logger_1.logger.error(`Failed to change directory to ${path}: ${error.message}`);
            throw error;
        }
    }
    /**
     * Get current working directory
     */
    async pwd() {
        await this.ensureConnected();
        try {
            return await this.client.pwd();
        }
        catch (error) {
            logger_1.logger.error(`Failed to get current directory: ${error.message}`);
            throw error;
        }
    }
    /**
     * Get file size
     */
    async size(path) {
        await this.ensureConnected();
        try {
            const size = await this.client.size(path);
            return size;
        }
        catch (error) {
            logger_1.logger.error(`Failed to get size of ${path}: ${error.message}`);
            throw error;
        }
    }
    /**
     * Download file with optional progress callback
     */
    async download(remotePath, localPath, start, onProgress) {
        await this.ensureConnected();
        // Set up progress tracking if handler provided
        if (onProgress) {
            this.client.trackProgress((info) => {
                onProgress(info.bytes);
            });
        }
        try {
            if (start && start > 0) {
                await this.client.downloadTo(localPath, remotePath, start);
            }
            else {
                await this.client.downloadTo(localPath, remotePath);
            }
        }
        catch (error) {
            logger_1.logger.error(`Failed to download ${remotePath}: ${error.message}`);
            throw error;
        }
        finally {
            // Stop progress tracking
            if (onProgress) {
                this.client.trackProgress();
            }
        }
    }
    /**
     * Download to writable stream
     */
    async downloadToStream(writable, remotePath, start) {
        await this.ensureConnected();
        try {
            if (start && start > 0) {
                await this.client.download(writable, remotePath, start);
            }
            else {
                await this.client.download(writable, remotePath);
            }
        }
        catch (error) {
            logger_1.logger.error(`Failed to download ${remotePath}: ${error.message}`);
            throw error;
        }
    }
    /**
     * Check if server supports resume (REST command)
     */
    async supportsResume() {
        if (this._supportsResume !== null) {
            return this._supportsResume;
        }
        await this.ensureConnected();
        try {
            // Try to send REST command
            await this.client.send('REST 0', false);
            this._supportsResume = true;
        }
        catch {
            this._supportsResume = false;
        }
        return this._supportsResume;
    }
    /**
     * Send NOOP command to keep connection alive
     */
    async sendNoop() {
        if (this._isConnected && this.client) {
            try {
                await this.client.send('NOOP', false);
            }
            catch {
                // Ignore NOOP errors
            }
        }
    }
    /**
     * Ensure connection is active
     */
    async ensureConnected() {
        if (!this._isConnected || !this.client) {
            throw new Error('Not connected to server');
        }
        // Don't send NOOP here - it conflicts with ongoing downloads
        // Just check if client exists
    }
    /**
     * Map FTP file type to our type
     */
    mapFileType(type) {
        switch (type) {
            case ftp.FileType.Directory:
                return 'directory';
            case ftp.FileType.SymbolicLink:
                return 'symlink';
            default:
                return 'file';
        }
    }
    /**
     * Format permissions to string
     */
    formatPermissions(permissions) {
        if (!permissions)
            return '';
        if (typeof permissions === 'string')
            return permissions;
        // UnixPermissions object
        return `${permissions.user}${permissions.group}${permissions.world}`;
    }
    /**
     * Get error code from error
     */
    getErrorCode(error) {
        const message = error.message.toLowerCase();
        if (message.includes('econnrefused') || message.includes('connection refused')) {
            return 'ECONNREFUSED';
        }
        if (message.includes('etimedout') || message.includes('timeout')) {
            return 'ETIMEDOUT';
        }
        if (message.includes('login') || message.includes('password') || message.includes('authentication')) {
            return 'EAUTH';
        }
        if (message.includes('not found') || message.includes('no such file')) {
            return 'ENOENT';
        }
        if (message.includes('permission') || message.includes('access denied')) {
            return 'EPERM';
        }
        return 'EUNKNOWN';
    }
}
exports.FTPSConnection = FTPSConnection;
/**
 * Connection Pool
 */
class ConnectionPool {
    constructor(options, poolSize = 5) {
        this.connections = [];
        this.idleConnections = [];
        this.waitingQueue = [];
        this._isDestroyed = false;
        this.options = options;
        this.poolSize = poolSize;
    }
    /**
     * Initialize the pool
     */
    async initialize() {
        logger_1.logger.info(`Initializing connection pool with ${this.poolSize} connections...`);
        // Create connections but don't connect yet
        for (let i = 0; i < this.poolSize; i++) {
            const conn = new FTPSConnection(this.options);
            this.connections.push(conn);
            this.idleConnections.push(conn);
        }
        logger_1.logger.success('Connection pool initialized');
    }
    /**
     * Acquire a connection from the pool
     */
    async acquire() {
        if (this._isDestroyed) {
            throw new Error('Connection pool has been destroyed');
        }
        // Try to get an idle connection
        if (this.idleConnections.length > 0) {
            const conn = this.idleConnections.pop();
            // Ensure it's connected
            if (!conn.isConnected()) {
                await (0, helpers_1.withRetry)(() => conn.connect(), DEFAULT_RETRY_CONFIG);
            }
            return conn;
        }
        // Wait for a connection to become available
        return new Promise((resolve, reject) => {
            this.waitingQueue.push({ resolve, reject });
        });
    }
    /**
     * Release a connection back to the pool
     */
    release(conn) {
        if (this._isDestroyed) {
            conn.disconnect();
            return;
        }
        // Check if anyone is waiting
        if (this.waitingQueue.length > 0) {
            const waiter = this.waitingQueue.shift();
            waiter.resolve(conn);
        }
        else {
            this.idleConnections.push(conn);
        }
    }
    /**
     * Get pool status
     */
    getStatus() {
        return {
            total: this.connections.length,
            idle: this.idleConnections.length,
            busy: this.connections.length - this.idleConnections.length,
            waiting: this.waitingQueue.length
        };
    }
    /**
     * Destroy all connections
     */
    async destroy() {
        this._isDestroyed = true;
        // Reject all waiting requests
        while (this.waitingQueue.length > 0) {
            const waiter = this.waitingQueue.shift();
            waiter.reject(new Error('Connection pool destroyed'));
        }
        // Disconnect all connections
        await Promise.all(this.connections.map(conn => conn.disconnect()));
        this.connections = [];
        this.idleConnections = [];
        logger_1.logger.info('Connection pool destroyed');
    }
    /**
     * Resize the pool
     */
    async resize(newSize) {
        if (newSize < 1) {
            throw new Error('Pool size must be at least 1');
        }
        const currentSize = this.connections.length;
        if (newSize > currentSize) {
            // Add new connections
            for (let i = currentSize; i < newSize; i++) {
                const conn = new FTPSConnection(this.options);
                this.connections.push(conn);
                this.idleConnections.push(conn);
            }
        }
        else if (newSize < currentSize) {
            // Remove excess idle connections
            const excess = currentSize - newSize;
            for (let i = 0; i < excess && this.idleConnections.length > 0; i++) {
                const conn = this.idleConnections.pop();
                await conn.disconnect();
                const index = this.connections.indexOf(conn);
                if (index >= 0) {
                    this.connections.splice(index, 1);
                }
            }
        }
        this.poolSize = newSize;
        logger_1.logger.debug(`Pool resized to ${newSize} connections`);
    }
}
exports.ConnectionPool = ConnectionPool;
//# sourceMappingURL=connection.js.map