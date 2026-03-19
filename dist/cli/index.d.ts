/**
 * Main CLI Entry Point
 */
/**
 * FTPS Accelerator CLI
 */
export declare class CLI {
    private program;
    private ui;
    private pool;
    constructor();
    /**
   * Setup CLI commands
     */
    private setupCommands;
    /**
     * Run the CLI
     */
    run(argv?: string[]): Promise<void>;
    /**
     * Get server configuration
     */
    private getServerConfig;
    /**
     * Connect to server
     */
    private connect;
    /**
     * Interactive browsing and download mode
     */
    private interactiveMode;
    /**
     * Download files
     */
    private downloadFiles;
    /**
     * Direct download mode
     */
    private directDownload;
    /**
     * List mode - just show files
     */
    private listMode;
    /**
     * Cleanup resources
     */
    private cleanup;
}
/**
 * Main entry point
 */
export declare function main(argv?: string[]): Promise<void>;
//# sourceMappingURL=index.d.ts.map