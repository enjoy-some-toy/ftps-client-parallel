/**
 * Logger utility for FTPS Accelerator
 */
export declare enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3,
    SILENT = 4
}
export declare class Logger {
    private level;
    private prefix;
    constructor(prefix?: string, level?: LogLevel);
    private formatMessage;
    debug(message: string, ...args: unknown[]): void;
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
    success(message: string, ...args: unknown[]): void;
    setLevel(level: LogLevel): void;
    child(prefix: string): Logger;
}
export declare const logger: Logger;
export declare function createLogger(prefix: string, level?: LogLevel): Logger;
/**
 * Verbose Logger - Toggle detailed logging with Ctrl+O
 */
export declare class VerboseLogger {
    private static instance;
    private enabled;
    private logs;
    private maxLogs;
    private statusLine;
    private constructor();
    static getInstance(): VerboseLogger;
    private setupKeyListener;
    toggle(): void;
    isEnabled(): boolean;
    log(message: string, type?: 'info' | 'debug' | 'warn' | 'error' | 'success'): void;
    private showLogs;
    clear(): void;
    setStatus(status: string): void;
    connecting(host: string, port: number): void;
    connected(host: string): void;
    authenticating(): void;
    authenticated(): void;
    listing(path: string): void;
    downloading(file: string, size: number): void;
    chunkProgress(chunk: number, total: number, speed: number): void;
    error(message: string): void;
    warn(message: string): void;
}
export declare const verboseLogger: VerboseLogger;
//# sourceMappingURL=logger.d.ts.map