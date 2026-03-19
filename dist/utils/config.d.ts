/**
 * Configuration management utility
 */
import { ServerConfig, DefaultConfig } from '../types';
export declare class ConfigManager {
    private config;
    private encryptionKey;
    constructor(encryptionKey?: string);
    /**
     * Encrypt password
     */
    private encrypt;
    /**
     * Decrypt password
     */
    private decrypt;
    /**
     * Check if a string is encrypted
     */
    private isEncrypted;
    /**
     * Convert stored server to ServerConfig
     */
    private toServerConfig;
    /**
     * Get all servers
     */
    getServers(): ServerConfig[];
    /**
     * Get server by ID
     */
    getServer(id: string): ServerConfig | undefined;
    /**
     * Add or update server
     */
    saveServer(server: Omit<ServerConfig, 'id' | 'createdAt' | 'lastUsed'> & {
        id?: string;
    }): ServerConfig;
    /**
     * Remove server
     */
    removeServer(id: string): boolean;
    /**
     * Update last used time
     */
    updateLastUsed(id: string): void;
    /**
     * Get default configuration
     */
    getDefaults(): DefaultConfig;
    /**
     * Set default configuration
     */
    setDefaults(defaults: Partial<DefaultConfig>): void;
    /**
     * Get output directory
     */
    getOutputDir(): string;
    /**
     * Set output directory
     */
    setOutputDir(dir: string): void;
    /**
     * Clear all configuration
     */
    clear(): void;
    /**
     * Get config path
     */
    getConfigPath(): string;
}
export declare const configManager: ConfigManager;
//# sourceMappingURL=config.d.ts.map