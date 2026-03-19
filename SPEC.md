# SPEC - FTPS 下载加速器技术规格

## 1. 架构设计

### 1.1 系统架构图

```
┌─────────────────────────────────────────────────────────────────┐
│                          CLI Layer                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Commands   │  │   Prompts    │  │   Progress   │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
├─────────────────────────────────────────────────────────────────┤
│                        Core Layer                                │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │ Connection   │  │  Downloader  │  │ Accelerator  │          │
│  │    Pool      │  │   Engine     │  │   Strategies │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Chunk      │  │   Parallel   │  │   Resume     │          │
│  │ Downloader   │  │  Downloader  │  │   Handler    │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
├─────────────────────────────────────────────────────────────────┤
│                        Utils Layer                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐          │
│  │   Logger     │  │  Formatter   │  │   Config     │          │
│  └──────────────┘  └──────────────┘  └──────────────┘          │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 模块依赖关系

```
CLI → Core → Utils
      ↓
   FTPS Server
```

---

## 2. 核心模块规格

### 2.1 ConnectionPool (连接池)

```typescript
interface ConnectionPoolOptions {
  host: string;
  port: number;
  user: string;
  password: string;
  secure?: 'implicit' | 'explicit';
  poolSize?: number;  // 默认 5
  timeout?: number;   // 默认 30000ms
}

interface ConnectionPool {
  // 获取连接
  acquire(): Promise<FTPSConnection>;

  // 释放连接
  release(conn: FTPSConnection): void;

  // 销毁所有连接
  destroy(): Promise<void>;

  // 获取池状态
  getStatus(): PoolStatus;
}

interface PoolStatus {
  total: number;
  idle: number;
  busy: number;
  waiting: number;
}
```

### 2.2 FTPSConnection (连接)

```typescript
interface FTPSConnection {
  // 连接到服务器
  connect(): Promise<void>;

  // 断开连接
  disconnect(): Promise<void>;

  // 检查连接状态
  isConnected(): boolean;

  // 列出目录内容
  list(path?: string): Promise<FileInfo[]>;

  // 切换目录
  cwd(path: string): Promise<string>;

  // 获取当前目录
  pwd(): Promise<string>;

  // 获取文件大小
  size(path: string): Promise<number>;

  // 下载文件（支持断点）
  download(
    remotePath: string,
    localPath: string,
    options?: DownloadOptions
  ): Promise<void>;

  // 检查是否支持断点续传
  supportsResume(): Promise<boolean>;
}

interface FileInfo {
  name: string;
  type: 'file' | 'directory' | 'symlink';
  size: number;
  modifiedAt: Date;
  permissions: string;
}

interface DownloadOptions {
  start?: number;    // 起始字节
  onProgress?: (progress: ProgressInfo) => void;
}
```

### 2.3 DownloaderEngine (下载引擎)

```typescript
interface DownloadTask {
  id: string;
  remotePath: string;
  localPath: string;
  size: number;
  status: 'pending' | 'downloading' | 'completed' | 'failed' | 'paused';
  progress: number;
  speed: number;
  bytesDownloaded: number;
}

interface DownloaderOptions {
  concurrent?: number;      // 并发数，默认 5
  chunkSize?: number;       // 分块大小，默认 1MB
  chunksPerFile?: number;   // 每文件分块数，默认 4
  outputDir?: string;       // 输出目录
  onProgress?: (task: DownloadTask) => void;
}

interface DownloaderEngine {
  // 添加下载任务
  addTask(task: DownloadTask): void;

  // 批量添加任务
  addTasks(tasks: DownloadTask[]): void;

  // 开始下载
  start(): Promise<void>;

  // 暂停
  pause(taskId?: string): void;

  // 恢复
  resume(taskId?: string): void;

  // 取消
  cancel(taskId?: string): void;

  // 获取任务状态
  getTask(taskId: string): DownloadTask | undefined;

  // 获取所有任务
  getTasks(): DownloadTask[];
}
```

### 2.4 Accelerator (加速策略)

```typescript
interface AcceleratorStrategy {
  name: string;

  // 检测策略是否适用
  detect(conn: FTPSConnection, file: FileInfo): Promise<boolean>;

  // 下载加速
  download(
    conn: ConnectionPool,
    file: FileInfo,
    localPath: string,
    options: StrategyOptions
  ): Promise<void>;
}

interface StrategyOptions {
  onProgress?: (progress: ProgressInfo) => void;
}

// 策略实现
class ChunkDownloadStrategy implements AcceleratorStrategy {
  name = 'chunk';
  // 单文件分块并行下载
}

class ParallelFilesStrategy implements AcceleratorStrategy {
  name = 'parallel';
  // 多文件并行下载
}

class AutoStrategy implements AcceleratorStrategy {
  name = 'auto';
  // 自动选择最优策略
}
```

---

## 3. API 规格

### 3.1 CLI 入口

```typescript
// src/cli/index.ts
export async function main(args: string[]): Promise<void> {
  const cli = new CLI();
  await cli.run(args);
}

// 命令行参数解析
interface ParsedArgs {
  host?: string;
  port?: number;
  user?: string;
  password?: string;
  config?: string;
  download?: string;
  output?: string;
  jobs?: number;
  chunks?: number;
  noChunk?: boolean;
  saveConfig?: boolean;
  list?: boolean;
}
```

### 3.2 交互式界面

```typescript
interface InteractiveUI {
  // 显示欢迎界面
  showWelcome(): void;

  // 选择服务器
  selectServer(servers: ServerConfig[]): Promise<ServerConfig>;

  // 输入服务器信息
  inputServerInfo(): Promise<ServerConfig>;

  // 文件浏览器
  browseFiles(conn: FTPSConnection): Promise<BrowseResult>;

  // 选择文件
  selectFiles(files: FileInfo[]): Promise<FileInfo[]>;

  // 显示下载进度
  showProgress(tasks: DownloadTask[]): void;

  // 显示结果
  showResult(results: DownloadResult[]): void;
}

interface BrowseResult {
  action: 'download' | 'navigate' | 'back' | 'search' | 'quit';
  path?: string;
  files?: FileInfo[];
}
```

---

## 4. 数据结构

### 4.1 配置文件格式

```json
{
  "servers": [
    {
      "id": "uuid",
      "name": "My FTP Server",
      "host": "ftp.example.com",
      "port": 990,
      "user": "username",
      "password": "encrypted:xxxx",
      "secure": "implicit",
      "createdAt": "2024-01-01T00:00:00Z",
      "lastUsed": "2024-01-02T00:00:00Z"
    }
  ],
  "defaults": {
    "concurrent": 5,
    "chunksPerFile": 4,
    "outputDir": "~/Downloads"
  }
}
```

配置文件位置: `~/.ftps-accelerator/config.json`

### 4.2 断点续传记录

```json
{
  "taskId": "uuid",
  "remotePath": "/path/to/file.zip",
  "localPath": "/local/file.zip",
  "size": 104857600,
  "chunks": [
    { "start": 0, "end": 26214400, "downloaded": 26214400, "completed": true },
    { "start": 26214400, "end": 52428800, "downloaded": 15000000, "completed": false },
    { "start": 52428800, "end": 78643200, "downloaded": 0, "completed": false },
    { "start": 78643200, "end": 104857600, "downloaded": 0, "completed": false }
  ],
  "startedAt": "2024-01-01T00:00:00Z",
  "updatedAt": "2024-01-01T01:00:00Z"
}
```

记录文件位置: `~/.ftps-accelerator/resume/`

---

## 5. 算法规格

### 5.1 分块下载算法

```
输入: file_size, chunk_count
输出: chunks[]

1. 如果 file_size < MIN_CHUNK_SIZE (256KB):
     返回单块下载

2. 计算 chunk_size = file_size / chunk_count

3. 对于每个块 i (0 到 chunk_count-1):
     start = i * chunk_size
     end = (i == chunk_count-1) ? file_size : start + chunk_size - 1
     添加块 {start, end, downloaded: 0}

4. 返回所有块
```

### 5.2 速度优化算法

```
输入: current_speed, target_speed

1. 如果 current_speed < 10KB/s:
     尝试增加连接数到 max_connections

2. 如果分块下载中某些块速度较慢:
     重新分配块给更快的连接

3. 动态调整并发数:
     - 网络良好: 增加并发
     - 网络拥塞: 减少并发

4. 每 5 秒评估一次速度，调整策略
```

### 5.3 策略选择算法

```
输入: files[], connection_pool

1. 如果 files.length > 1:
     启用多文件并行下载

2. 对于每个大文件 (size > MIN_CHUNK_FILE_SIZE):
     检测服务器是否支持 REST 命令
     如果支持: 启用分块下载

3. 组合策略:
     - 多文件并行: 并发数 = min(文件数, jobs)
     - 单文件分块: 分块数 = chunks
     - 总连接数 = 并发数 × 分块数
     - 如果总连接数 > 连接池大小: 扩展连接池

4. 返回最优策略配置
```

---

## 6. 错误处理

### 6.1 错误码

| 错误码 | 描述 | 处理方式 |
|--------|------|----------|
| ECONNREFUSED | 连接被拒绝 | 重试3次，间隔递增 |
| ETIMEDOUT | 连接超时 | 重试，增加超时时间 |
| EAUTH | 认证失败 | 提示重新输入密码 |
| ENOENT | 文件不存在 | 跳过，记录错误 |
| EDQUOT | 磁盘配额 | 等待后重试 |
| EPERM | 权限不足 | 跳过，记录错误 |
| ENOSPC | 本地磁盘空间不足 | 暂停所有下载 |

### 6.2 重试策略

```typescript
interface RetryConfig {
  maxRetries: number;      // 最大重试次数，默认 3
  baseDelay: number;       // 基础延迟，默认 1000ms
  maxDelay: number;        // 最大延迟，默认 30000ms
  backoffFactor: number;   // 退避因子，默认 2
}

async function withRetry<T>(
  fn: () => Promise<T>,
  config: RetryConfig
): Promise<T> {
  let lastError: Error;
  for (let i = 0; i < config.maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const delay = Math.min(
        config.baseDelay * Math.pow(config.backoffFactor, i),
        config.maxDelay
      );
      await sleep(delay);
    }
  }
  throw lastError;
}
```

---

## 7. 测试规格

### 7.1 单元测试

```typescript
describe('ConnectionPool', () => {
  it('should create connections up to pool size', async () => {});
  it('should reuse idle connections', async () => {});
  it('should wait when pool is exhausted', async () => {});
  it('should reconnect on connection lost', async () => {});
});

describe('ChunkDownloader', () => {
  it('should split file into correct chunks', async () => {});
  it('should download chunks in parallel', async () => {});
  it('should merge chunks correctly', async () => {});
  it('should resume interrupted download', async () => {});
});

describe('Accelerator', () => {
  it('should select chunk strategy for large files', async () => {});
  it('should select parallel strategy for multiple files', async () => {});
  it('should fallback to simple download if resume not supported', async () => {});
});
```

### 7.2 集成测试

```typescript
describe('Download Flow', () => {
  it('should download single file', async () => {});
  it('should download multiple files in parallel', async () => {});
  it('should download large file with chunks', async () => {});
  it('should resume interrupted download', async () => {});
});
```

---

## 8. 性能优化规格

### 8.1 内存管理

- 使用流式写入，避免大文件占用内存
- 分块缓冲区大小: 64KB
- 最大并发分块写入: 4个

### 8.2 网络优化

- TCP 缓冲区大小: 256KB
- 连接超时: 30秒
- 数据传输超时: 60秒
- 心跳间隔: 15秒

### 8.3 磁盘优化

- 预分配文件空间
- 顺序写入合并后的分块
- 异步刷新到磁盘