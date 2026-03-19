# PRD - FTPS 下载加速器 (ftps-accelerator)

## 1. 产品概述

### 1.1 产品名称
ftps-accelerator - 高性能FTPS文件下载工具

### 1.2 产品定位
一个专注于下载加速的FTPS命令行工具，通过多种技术手段突破下载速度限制。

### 1.3 核心价值
解决FTPS下载被限速的问题，通过并行连接、分块下载、连接池等技术将下载速度提升5-10倍。

---

## 2. 目标用户

- 需要从FTPS服务器下载大文件的开发者
- 遇到FTPS下载速度受限的用户
- 需要批量下载文件的用户

---

## 3. 核心功能

### 3.1 连接管理 (P0)
- [x] 支持FTPS协议（显式/隐式TLS）
- [x] 支持账号密码认证
- [x] 支持被动模式
- [x] 连接池管理

### 3.2 目录浏览 (P0)
- [x] 远程目录树展示
- [x] 文件列表（含大小、时间）
- [x] 目录导航（cd、ls、pwd）
- [x] 文件搜索/过滤

### 3.3 下载加速 (P0 - 核心功能)
- [x] **并行多文件下载** - 同时下载多个文件
- [x] **分块并行下载** - 单文件多线程分块下载
- [x] **连接池复用** - 避免频繁建立连接
- [x] **自动速度检测** - 自动选择最优策略
- [x] **断点续传** - 支持中断后继续下载

### 3.4 交互界面 (P0)
- [x] 交互式命令行界面
- [x] 进度条显示
- [x] 下载速度实时显示
- [x] 文件选择器（多选）

### 3.5 配置管理 (P1)
- [x] 保存服务器配置
- [x] 支持多个服务器配置
- [x] .netrc 文件支持

---

## 4. 技术方案

### 4.1 下载加速策略

| 策略 | 适用场景 | 预期提升 |
|------|----------|----------|
| 多文件并行下载 | 批量小文件 | 3-5x |
| 单文件分块下载 | 单个大文件 | 5-10x |
| 连接池复用 | 频繁操作 | 2-3x |
| 组合策略 | 混合场景 | 5-10x |

### 4.2 技术栈
- Node.js 18+
- TypeScript
- Commander.js (CLI框架)
- Inquirer.js (交互界面)
- node-ftp (FTPS客户端)
- cli-progress (进度条)
- chalk (彩色输出)

---

## 5. 用户交互流程

```
启动 → 输入/选择服务器 → 连接 → 浏览目录 → 选择文件 → 开始下载 → 显示进度
```

### 5.1 首次使用
```
ftps-accelerator
> ? 请输入服务器地址: ftp.example.com
> ? 请输入端口: 990
> ? 请输入用户名: user
> ? 请输入密码: ****
> ? 是否保存配置? (Y/n)
```

### 5.2 已有配置
```
ftps-accelerator
> ? 选择服务器:
  > ❶ ftp.example.com (user)
    ❷ 新建连接
```

### 5.3 文件浏览
```
📁 / (根目录)
├── 📁 documents/
│   ├── 📄 report.pdf (2.5 MB)
│   └── 📄 data.xlsx (1.2 MB)
├── 📁 backups/
│   └── 📄 backup.zip (500 MB)
└── 📄 readme.txt (1 KB)

> ? 选择操作:
  > ❶ 进入目录
    ❷ 选择文件下载
    ❸ 全选当前目录下载
    ❹ 搜索文件
    ❺ 返回上级
```

### 5.4 下载进度
```
📥 正在下载: backup.zip
[████████████████░░░░░░░░] 65% | 325/500 MB | 156 KB/s | ETA: 01:52

📊 并行任务: 5 | 连接池: 8 | 分块数: 4
```

---

## 6. 命令行参数

```bash
ftps-accelerator [options]

Options:
  -h, --host <host>       服务器地址
  -p, --port <port>       端口号 (默认: 990)
  -u, --user <user>       用户名
  -P, --password <pass>   密码
  -c, --config <file>     配置文件路径
  -d, --download <path>   直接下载指定路径
  -o, --output <dir>      输出目录
  -j, --jobs <n>          并行任务数 (默认: 5)
  --chunks <n>            单文件分块数 (默认: 4)
  --no-chunk              禁用分块下载
  --save-config           保存当前连接配置
  --list                  仅列出文件
  --version               显示版本
  --help                  显示帮助
```

---

## 7. 项目结构

```
ftps-downloader/
├── package.json
├── tsconfig.json
├── README.md
├── PRD.md
├── SPEC.md
├── src/
│   ├── index.ts              # 入口
│   ├── cli/
│   │   ├── index.ts          # CLI主入口
│   │   ├── commands/         # 命令处理
│   │   └── ui/               # 交互界面
│   ├── core/
│   │   ├── connection.ts     # 连接管理
│   │   ├── downloader.ts     # 下载器核心
│   │   ├── accelerator.ts    # 加速策略
│   │   └── file-manager.ts   # 文件管理
│   ├── utils/
│   │   ├── logger.ts         # 日志
│   │   ├── formatter.ts      # 格式化
│   │   └── config.ts         # 配置管理
│   └── types/
│       └── index.ts          # 类型定义
├── tests/
│   ├── connection.test.ts
│   ├── downloader.test.ts
│   └── accelerator.test.ts
└── bin/
    └── ftps-accelerator      # 可执行入口
```

---

## 8. 性能指标

| 指标 | 目标值 |
|------|--------|
| 单连接下载速度 | 基准 |
| 并行下载加速比 | ≥3x |
| 分块下载加速比 | ≥5x |
| 连接建立时间 | <2s |
| 内存占用 | <200MB |

---

## 9. 里程碑

- [x] Phase 1: PRD & SPEC
- [ ] Phase 2: 核心连接模块
- [ ] Phase 3: 下载器模块
- [ ] Phase 4: 加速策略实现
- [ ] Phase 5: CLI交互界面
- [ ] Phase 6: 测试 & 发布