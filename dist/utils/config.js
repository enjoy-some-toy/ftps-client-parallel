"use strict";
/**
 * Configuration management utility
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.configManager = exports.ConfigManager = void 0;
// @ts-ignore - conf has ESM issues
const conf_1 = __importDefault(require("conf"));
const crypto_js_1 = __importDefault(require("crypto-js"));
const uuid_1 = require("uuid");
const logger_1 = require("./logger");
const ENCRYPTION_KEY = 'ftps-accelerator-secret-key';
class ConfigManager {
    constructor(encryptionKey = ENCRYPTION_KEY) {
        this.encryptionKey = encryptionKey;
        // @ts-ignore
        this.config = new conf_1.default({
            projectName: 'ftps-accelerator',
            defaults: {
                servers: [],
                defaults: {
                    concurrent: 5,
                    chunksPerFile: 4,
                    outputDir: process.cwd(),
                    timeout: 30000
                }
            }
        });
    }
    /**
     * Encrypt password
     */
    encrypt(password) {
        return crypto_js_1.default.AES.encrypt(password, this.encryptionKey).toString();
    }
    /**
     * Decrypt password
     */
    decrypt(encrypted) {
        try {
            const bytes = crypto_js_1.default.AES.decrypt(encrypted, this.encryptionKey);
            return bytes.toString(crypto_js_1.default.enc.Utf8);
        }
        catch {
            // If decryption fails, assume it's not encrypted (plain text)
            return encrypted;
        }
    }
    /**
     * Check if a string is encrypted
     */
    isEncrypted(str) {
        return str.startsWith('U2F') || str.includes('==');
    }
    /**
     * Convert stored server to ServerConfig
     */
    toServerConfig(server) {
        return {
            ...server,
            createdAt: new Date(server.createdAt),
            lastUsed: new Date(server.lastUsed)
        };
    }
    /**
     * Get all servers
     */
    getServers() {
        const servers = this.config.get('servers');
        return servers.map(server => this.toServerConfig({
            ...server,
            password: this.isEncrypted(server.password)
                ? this.decrypt(server.password)
                : server.password
        }));
    }
    /**
     * Get server by ID
     */
    getServer(id) {
        const servers = this.getServers();
        return servers.find(s => s.id === id);
    }
    /**
     * Add or update server
     */
    saveServer(server) {
        const servers = this.config.get('servers');
        const now = new Date();
        let savedServer;
        if (server.id) {
            // Update existing
            const index = servers.findIndex(s => s.id === server.id);
            if (index >= 0) {
                savedServer = {
                    ...servers[index],
                    ...server,
                    password: this.encrypt(server.password),
                    lastUsed: now.toISOString()
                };
                servers[index] = savedServer;
            }
            else {
                throw new Error(`Server with id ${server.id} not found`);
            }
        }
        else {
            // Create new
            savedServer = {
                ...server,
                id: (0, uuid_1.v4)(),
                password: this.encrypt(server.password),
                createdAt: now.toISOString(),
                lastUsed: now.toISOString()
            };
            servers.push(savedServer);
        }
        this.config.set('servers', servers);
        return this.toServerConfig({
            ...savedServer,
            password: server.password // Return with decrypted password
        });
    }
    /**
     * Remove server
     */
    removeServer(id) {
        const servers = this.config.get('servers');
        const index = servers.findIndex(s => s.id === id);
        if (index >= 0) {
            servers.splice(index, 1);
            this.config.set('servers', servers);
            return true;
        }
        return false;
    }
    /**
     * Update last used time
     */
    updateLastUsed(id) {
        const servers = this.config.get('servers');
        const index = servers.findIndex(s => s.id === id);
        if (index >= 0) {
            servers[index].lastUsed = new Date().toISOString();
            this.config.set('servers', servers);
        }
    }
    /**
     * Get default configuration
     */
    getDefaults() {
        return this.config.get('defaults');
    }
    /**
     * Set default configuration
     */
    setDefaults(defaults) {
        this.config.set('defaults', {
            ...this.getDefaults(),
            ...defaults
        });
    }
    /**
     * Get output directory
     */
    getOutputDir() {
        const outputDir = this.config.get('defaults').outputDir;
        return outputDir.replace('~', process.env.HOME || '');
    }
    /**
     * Set output directory
     */
    setOutputDir(dir) {
        this.setDefaults({ outputDir: dir });
    }
    /**
     * Clear all configuration
     */
    clear() {
        this.config.clear();
        logger_1.logger.info('Configuration cleared');
    }
    /**
     * Get config path
     */
    getConfigPath() {
        return this.config.path;
    }
}
exports.ConfigManager = ConfigManager;
// Default instance
exports.configManager = new ConfigManager();
//# sourceMappingURL=config.js.map