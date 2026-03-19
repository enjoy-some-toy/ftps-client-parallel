/**
 * Configuration management utility
 */

// @ts-ignore - conf has ESM issues
import Conf from 'conf';
import CryptoJS from 'crypto-js';
import { v4 as uuidv4 } from 'uuid';
import { ServerConfig, AppConfig, DefaultConfig } from '../types';
import { logger } from './logger';

const ENCRYPTION_KEY = 'ftps-accelerator-secret-key';

export class ConfigManager {
  // @ts-ignore
  private config: Conf<AppConfig>;
  private encryptionKey: string;

  constructor(encryptionKey: string = ENCRYPTION_KEY) {
    this.encryptionKey = encryptionKey;
    // @ts-ignore
    this.config = new Conf<AppConfig>({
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
  private encrypt(password: string): string {
    return CryptoJS.AES.encrypt(password, this.encryptionKey).toString();
  }

  /**
   * Decrypt password
   */
  private decrypt(encrypted: string): string {
    try {
      const bytes = CryptoJS.AES.decrypt(encrypted, this.encryptionKey);
      return bytes.toString(CryptoJS.enc.Utf8);
    } catch {
      // If decryption fails, assume it's not encrypted (plain text)
      return encrypted;
    }
  }

  /**
   * Check if a string is encrypted
   */
  private isEncrypted(str: string): boolean {
    return str.startsWith('U2F') || str.includes('==');
  }

  /**
   * Convert stored server to ServerConfig
   */
  private toServerConfig(server: any): ServerConfig {
    return {
      ...server,
      createdAt: new Date(server.createdAt),
      lastUsed: new Date(server.lastUsed)
    };
  }

  /**
   * Get all servers
   */
  getServers(): ServerConfig[] {
    const servers = this.config.get('servers') as any[];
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
  getServer(id: string): ServerConfig | undefined {
    const servers = this.getServers();
    return servers.find(s => s.id === id);
  }

  /**
   * Add or update server
   */
  saveServer(server: Omit<ServerConfig, 'id' | 'createdAt' | 'lastUsed'> & { id?: string }): ServerConfig {
    const servers = this.config.get('servers') as any[];
    const now = new Date();

    let savedServer: any;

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
      } else {
        throw new Error(`Server with id ${server.id} not found`);
      }
    } else {
      // Create new
      savedServer = {
        ...server,
        id: uuidv4(),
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
  removeServer(id: string): boolean {
    const servers = this.config.get('servers') as any[];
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
  updateLastUsed(id: string): void {
    const servers = this.config.get('servers') as any[];
    const index = servers.findIndex(s => s.id === id);
    if (index >= 0) {
      servers[index].lastUsed = new Date().toISOString();
      this.config.set('servers', servers);
    }
  }

  /**
   * Get default configuration
   */
  getDefaults(): DefaultConfig {
    return this.config.get('defaults');
  }

  /**
   * Set default configuration
   */
  setDefaults(defaults: Partial<DefaultConfig>): void {
    this.config.set('defaults', {
      ...this.getDefaults(),
      ...defaults
    });
  }

  /**
   * Get output directory
   */
  getOutputDir(): string {
    const outputDir = this.config.get('defaults').outputDir;
    return outputDir.replace('~', process.env.HOME || '');
  }

  /**
   * Set output directory
   */
  setOutputDir(dir: string): void {
    this.setDefaults({ outputDir: dir });
  }

  /**
   * Clear all configuration
   */
  clear(): void {
    this.config.clear();
    logger.info('Configuration cleared');
  }

  /**
   * Get config path
   */
  getConfigPath(): string {
    return this.config.path;
  }
}

// Default instance
export const configManager = new ConfigManager();