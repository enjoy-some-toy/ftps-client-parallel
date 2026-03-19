"use strict";
/**
 * Logger utility for FTPS Accelerator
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verboseLogger = exports.VerboseLogger = exports.logger = exports.Logger = exports.LogLevel = void 0;
exports.createLogger = createLogger;
const chalk_1 = __importDefault(require("chalk"));
const readline = __importStar(require("readline"));
var LogLevel;
(function (LogLevel) {
    LogLevel[LogLevel["DEBUG"] = 0] = "DEBUG";
    LogLevel[LogLevel["INFO"] = 1] = "INFO";
    LogLevel[LogLevel["WARN"] = 2] = "WARN";
    LogLevel[LogLevel["ERROR"] = 3] = "ERROR";
    LogLevel[LogLevel["SILENT"] = 4] = "SILENT";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
class Logger {
    constructor(prefix = '', level = LogLevel.INFO) {
        this.prefix = prefix;
        this.level = level;
    }
    formatMessage(level, message) {
        const timestamp = new Date().toISOString();
        return `${chalk_1.default.gray(timestamp)} ${level} ${this.prefix ? `[${this.prefix}] ` : ''}${message}`;
    }
    debug(message, ...args) {
        if (this.level <= LogLevel.DEBUG) {
            console.debug(this.formatMessage(chalk_1.default.magenta('DEBUG'), message), ...args);
        }
    }
    info(message, ...args) {
        if (this.level <= LogLevel.INFO) {
            console.info(this.formatMessage(chalk_1.default.blue('INFO'), message), ...args);
        }
    }
    warn(message, ...args) {
        if (this.level <= LogLevel.WARN) {
            console.warn(this.formatMessage(chalk_1.default.yellow('WARN'), message), ...args);
        }
    }
    error(message, ...args) {
        if (this.level <= LogLevel.ERROR) {
            console.error(this.formatMessage(chalk_1.default.red('ERROR'), message), ...args);
        }
    }
    success(message, ...args) {
        if (this.level <= LogLevel.INFO) {
            console.log(this.formatMessage(chalk_1.default.green('✓'), message), ...args);
        }
    }
    setLevel(level) {
        this.level = level;
    }
    child(prefix) {
        return new Logger(`${this.prefix}${prefix}`, this.level);
    }
}
exports.Logger = Logger;
// Default logger instance
exports.logger = new Logger('FTPS');
function createLogger(prefix, level) {
    return new Logger(prefix, level);
}
/**
 * Verbose Logger - Toggle detailed logging with Ctrl+O
 */
class VerboseLogger {
    constructor() {
        this.enabled = false;
        this.logs = [];
        this.maxLogs = 1000;
        this.statusLine = '';
        this.setupKeyListener();
    }
    static getInstance() {
        if (!VerboseLogger.instance) {
            VerboseLogger.instance = new VerboseLogger();
        }
        return VerboseLogger.instance;
    }
    setupKeyListener() {
        if (process.stdin.isTTY) {
            readline.emitKeypressEvents(process.stdin);
            process.stdin.setRawMode(true);
            process.stdin.on('keypress', (str, key) => {
                // Ctrl+O to toggle
                if (key && key.ctrl && key.name === 'o') {
                    this.toggle();
                }
                // Ctrl+C to exit
                if (key && key.ctrl && key.name === 'c') {
                    process.exit();
                }
            });
        }
    }
    toggle() {
        this.enabled = !this.enabled;
        if (this.enabled) {
            console.log(chalk_1.default.cyan('\n📋 Verbose mode ON - Press Ctrl+O to hide'));
            this.showLogs();
        }
        else {
            console.log(chalk_1.default.gray('\n📋 Verbose mode OFF'));
        }
    }
    isEnabled() {
        return this.enabled;
    }
    log(message, type = 'info') {
        const timestamp = new Date().toLocaleTimeString();
        const formatted = `[${timestamp}] ${message}`;
        this.logs.push(formatted);
        // Keep only last N logs
        if (this.logs.length > this.maxLogs) {
            this.logs.shift();
        }
        // Show if enabled
        if (this.enabled) {
            const colors = {
                info: chalk_1.default.blue,
                debug: chalk_1.default.magenta,
                warn: chalk_1.default.yellow,
                error: chalk_1.default.red,
                success: chalk_1.default.green
            };
            console.log(colors[type](formatted));
        }
    }
    showLogs() {
        if (this.logs.length > 0) {
            console.log(chalk_1.default.gray('─'.repeat(50)));
            console.log(chalk_1.default.gray(`Recent logs (${this.logs.length}):`));
            this.logs.slice(-20).forEach(log => console.log(chalk_1.default.gray(log)));
            console.log(chalk_1.default.gray('─'.repeat(50)));
        }
    }
    clear() {
        this.logs = [];
    }
    setStatus(status) {
        this.statusLine = status;
        if (this.enabled) {
            process.stdout.write(`\r${chalk_1.default.cyan(status)}`);
        }
    }
    // Connection specific logs
    connecting(host, port) {
        this.log(`Connecting to ${host}:${port}...`, 'info');
    }
    connected(host) {
        this.log(`Connected to ${host}`, 'success');
    }
    authenticating() {
        this.log('Authenticating...', 'info');
    }
    authenticated() {
        this.log('Authentication successful', 'success');
    }
    listing(path) {
        this.log(`Listing directory: ${path}`, 'info');
    }
    downloading(file, size) {
        this.log(`Downloading: ${file} (${(size / 1024).toFixed(2)} KB)`, 'info');
    }
    chunkProgress(chunk, total, speed) {
        this.log(`Chunk ${chunk}/${total} - ${(speed / 1024).toFixed(2)} KB/s`, 'info');
    }
    error(message) {
        this.log(message, 'error');
    }
    warn(message) {
        this.log(message, 'warn');
    }
}
exports.VerboseLogger = VerboseLogger;
// Export singleton
exports.verboseLogger = VerboseLogger.getInstance();
//# sourceMappingURL=logger.js.map