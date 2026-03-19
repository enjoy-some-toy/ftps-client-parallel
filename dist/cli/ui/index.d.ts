/**
 * Interactive CLI UI components
 */
import { ServerConfig, FileInfo, DownloadTask, ProgressInfo, BrowseResult } from '../../types';
/**
 * UI Manager for interactive CLI
 */
export declare class UIManager {
    private multibar;
    private progressBars;
    constructor();
    /**
     * Show welcome message
     */
    showWelcome(): void;
    /**
     * Prompt for server selection or new connection
     */
    selectServer(servers: ServerConfig[]): Promise<ServerConfig | null>;
    /**
     * Manage saved servers (edit/delete)
     */
    private manageServers;
    /**
     * Prompt for new server info
     */
    inputServerInfo(): Promise<ServerConfig & {
        save?: boolean;
    }>;
    /**
     * Show file browser
     */
    browseFiles(files: FileInfo[], currentPath: string): Promise<BrowseResult>;
    /**
     * Select multiple files for download
     */
    selectFilesForDownload(files: FileInfo[]): Promise<FileInfo[]>;
    /**
     * Show download settings
     */
    getDownloadSettings(): Promise<{
        outputDir: string;
        concurrent: number;
        chunks: number;
    }>;
    /**
     * Confirm download
     */
    confirmDownload(files: FileInfo[], totalSize: number): Promise<boolean>;
    /**
     * Create progress bar for task
     */
    createProgressBar(task: DownloadTask): void;
    /**
     * Update progress bar
     */
    updateProgress(task: DownloadTask, progress: ProgressInfo): void;
    /**
     * Stop progress bar
     */
    stopProgressBar(taskId: string, success?: boolean): void;
    /**
     * Stop all progress bars
     */
    stopAllProgress(): void;
    /**
     * Show download complete
     */
    showDownloadComplete(results: Array<{
        task: DownloadTask;
        success: boolean;
        duration: number;
    }>): void;
    /**
     * Show error message
     */
    showError(message: string): void;
    /**
     * Show info message
     */
    showInfo(message: string): void;
    /**
     * Show success message
     */
    showSuccess(message: string): void;
    /**
     * Show loading spinner
     */
    showLoading(message: string): {
        stop: () => void;
    };
    /**
     * Truncate filename for display
     */
    private truncateFilename;
}
//# sourceMappingURL=index.d.ts.map