#!/usr/bin/env node
"use strict";
/**
 * FTPS Accelerator - Main Entry Point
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
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DownloadAccelerator = exports.FileManager = exports.FTPSConnection = exports.ConnectionPool = exports.main = exports.CLI = void 0;
var cli_1 = require("./cli");
Object.defineProperty(exports, "CLI", { enumerable: true, get: function () { return cli_1.CLI; } });
Object.defineProperty(exports, "main", { enumerable: true, get: function () { return cli_1.main; } });
var core_1 = require("./core");
Object.defineProperty(exports, "ConnectionPool", { enumerable: true, get: function () { return core_1.ConnectionPool; } });
Object.defineProperty(exports, "FTPSConnection", { enumerable: true, get: function () { return core_1.FTPSConnection; } });
Object.defineProperty(exports, "FileManager", { enumerable: true, get: function () { return core_1.FileManager; } });
Object.defineProperty(exports, "DownloadAccelerator", { enumerable: true, get: function () { return core_1.DownloadAccelerator; } });
__exportStar(require("./types"), exports);
__exportStar(require("./utils"), exports);
// Run CLI if executed directly
if (require.main === module) {
    const { main } = require('./cli');
    main().catch((error) => {
        console.error('Fatal error:', error.message);
        process.exit(1);
    });
}
//# sourceMappingURL=index.js.map