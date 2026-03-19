/**
 * Interactive CLI UI components
 */

// @ts-ignore
import inquirer from 'inquirer';
import chalk from 'chalk';
import cliProgress from 'cli-progress';
import * as path from 'path';
import {
  ServerConfig,
  FileInfo,
  DownloadTask,
  ProgressInfo,
  BrowseResult
} from '../../types';
import { formatBytes, formatSpeed, formatETA } from '../../utils/formatter';

/**
 * UI Manager for interactive CLI
 */
export class UIManager {
  private multibar: cliProgress.MultiBar;
  private progressBars: Map<string, cliProgress.SingleBar>;

  constructor() {
    this.multibar = new cliProgress.MultiBar({
      clearOnComplete: false,
      hideCursor: true,
      format: '{filename} |{bar}| {percentage}% | {speed}/s | ETA: {eta}',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591'
    });
    this.progressBars = new Map();
  }

  /**
   * Show welcome message
   */
  showWelcome(): void {
    console.log('\n');
    console.log(chalk.cyan('╔═══════════════════════════════════════════════════════════╗'));
    console.log(chalk.cyan('║') + chalk.yellow.bold('         🚀 FTPS Accelerator - High Speed Downloader        ') + chalk.cyan('║'));
    console.log(chalk.cyan('║') + '              Speed up your FTPS downloads 5-10x           ' + chalk.cyan('║'));
    console.log(chalk.cyan('╚═══════════════════════════════════════════════════════════╝'));
    console.log(chalk.gray('\n  💡 Press Ctrl+O to toggle verbose logging\n'));
  }

  /**
   * Prompt for server selection or new connection
   */
  async selectServer(servers: ServerConfig[]): Promise<ServerConfig | null> {
    if (servers.length === 0) {
      console.log(chalk.yellow('\nNo saved servers found. Please add a new server.\n'));
      return this.inputServerInfo();
    }

    // Show welcome with saved servers count
    console.log(chalk.gray(`\nFound ${servers.length} saved server(s)\n`));

    const choices = [
      ...servers.map(s => ({
        name: `${s.name || s.host} (${s.user}) - Last used: ${s.lastUsed?.toLocaleDateString() || 'Never'}`,
        value: s.id
      })),
      { name: chalk.green('➕ Add new server'), value: 'new' },
      { name: chalk.red('🗑️  Manage saved servers'), value: 'manage' }
    ];

    const { selected } = await inquirer.prompt([
      {
        type: 'list',
        name: 'selected',
        message: 'Select a server:',
        choices,
        pageSize: 12
      }
    ]);

    if (selected === 'new') {
      return this.inputServerInfo();
    }

    if (selected === 'manage') {
      return this.manageServers(servers);
    }

    return servers.find(s => s.id === selected) || null;
  }

  /**
   * Manage saved servers (edit/delete)
   */
  private async manageServers(servers: ServerConfig[]): Promise<ServerConfig | null> {
    const choices = [
      ...servers.map(s => ({
        name: `${s.name || s.host} (${s.user})`,
        value: s.id
      })),
      { name: chalk.gray('← Back to server list'), value: 'back' }
    ];

    const { selected } = await inquirer.prompt([
      {
        type: 'list',
        name: 'selected',
        message: 'Select a server to manage:',
        choices,
        pageSize: 10
      }
    ]);

    if (selected === 'back') {
      return this.selectServer(servers);
    }

    const server = servers.find(s => s.id === selected);
    if (!server) return this.manageServers(servers);

    // Ask what to do
    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: `Server: ${server.name || server.host}`,
        choices: [
          { name: '✏️  Edit configuration', value: 'edit' },
          { name: '🗑️  Delete server', value: 'delete' },
          { name: '← Back', value: 'back' }
        ]
      }
    ]);

    if (action === 'back') {
      return this.manageServers(servers);
    }

    if (action === 'delete') {
      const { confirm } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'confirm',
          message: `Delete server "${server.name}"?`,
          default: false
        }
      ]);

      if (confirm) {
        return {
          id: selected,
          name: '',
          host: '',
          port: 0,
          user: '',
          password: '',
          secure: 'implicit',
          createdAt: new Date(),
          lastUsed: new Date(),
          _delete: true
        } as any;
      }
      return this.manageServers(servers);
    }

    if (action === 'edit') {
      // Edit server
      const answers = await inquirer.prompt([
        {
          type: 'input',
          name: 'host',
          message: 'Server address:',
          default: server.host
        },
        {
          type: 'number',
          name: 'port',
          message: 'Port:',
          default: server.port
        },
        {
          type: 'input',
          name: 'user',
          message: 'Username:',
          default: server.user
        },
        {
          type: 'password',
          name: 'password',
          message: 'Password (leave empty to keep current):',
          mask: '*'
        },
        {
          type: 'list',
          name: 'secure',
          message: 'Security mode:',
          choices: [
            { name: 'Implicit TLS (FTPS)', value: 'implicit' },
            { name: 'Explicit TLS (FTPES)', value: 'explicit' }
          ],
          default: server.secure
        },
        {
          type: 'input',
          name: 'name',
          message: 'Server name:',
          default: server.name
        }
      ]);

      return {
        ...server,
        host: answers.host,
        port: answers.port,
        user: answers.user,
        password: answers.password || server.password,
        secure: answers.secure,
        name: answers.name || answers.host,
        _edit: true
      } as any;
    }

    return this.manageServers(servers);
  }

  /**
   * Prompt for new server info
   */
  async inputServerInfo(): Promise<ServerConfig & { save?: boolean }> {
    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'host',
        message: 'Server address:',
        validate: (input: string) => input.length > 0 || 'Please enter a server address'
      },
      {
        type: 'number',
        name: 'port',
        message: 'Port:',
        default: 990
      },
      {
        type: 'input',
        name: 'user',
        message: 'Username:',
        validate: (input: string) => input.length > 0 || 'Please enter a username'
      },
      {
        type: 'password',
        name: 'password',
        message: 'Password:',
        mask: '*',
        validate: (input: string) => input.length > 0 || 'Please enter a password'
      },
      {
        type: 'list',
        name: 'secure',
        message: 'Security mode:',
        choices: [
          { name: 'Implicit TLS (FTPS)', value: 'implicit' },
          { name: 'Explicit TLS (FTPES)', value: 'explicit' }
        ],
        default: 'implicit'
      },
      {
        type: 'input',
        name: 'name',
        message: 'Server name (optional):',
        default: ''
      },
      {
        type: 'confirm',
        name: 'save',
        message: 'Save this server for future use?',
        default: true
      }
    ]);

    return {
      id: '',
      name: answers.name || answers.host,
      host: answers.host,
      port: answers.port,
      user: answers.user,
      password: answers.password,
      secure: answers.secure,
      createdAt: new Date(),
      lastUsed: new Date(),
      save: answers.save
    };
  }

  /**
   * Show file browser
   */
  async browseFiles(
    files: FileInfo[],
    currentPath: string
  ): Promise<BrowseResult> {
    // Group and sort files
    const dirs = files.filter(f => f.type === 'directory').sort((a, b) => a.name.localeCompare(b.name));
    const regularFiles = files.filter(f => f.type === 'file').sort((a, b) => a.name.localeCompare(b.name));
    const sortedFiles = [...dirs, ...regularFiles];

    // Build choices
    const choices: Array<{ name: string; value: string; short: string }> = [];

    // Add "go up" option if not at root
    if (currentPath !== '/') {
      choices.push({
        name: chalk.yellow('📁 ..') + ' (parent directory)',
        value: '__UP__',
        short: '..'
      });
    }

    // Add files
    sortedFiles.forEach(file => {
      const icon = file.type === 'directory' ? '📁' : '📄';
      const size = file.type === 'file' ? chalk.gray(`(${formatBytes(file.size)})`) : '';
      const name = file.type === 'directory' ? chalk.blue(file.name) : file.name;

      choices.push({
        name: `${icon} ${name} ${size}`,
        value: file.type === 'directory' ? `DIR:${file.name}` : `FILE:${file.name}`,
        short: file.name
      });
    });

    // Add action options
    choices.push(
      { name: '', value: '__SEPARATOR__', short: '' },
      { name: chalk.green('📥 Download selected files'), value: '__DOWNLOAD__', short: 'Download' },
      { name: chalk.cyan('🔍 Search files'), value: '__SEARCH__', short: 'Search' },
      { name: chalk.magenta('🔄 Refresh'), value: '__REFRESH__', short: 'Refresh' },
      { name: chalk.red('❌ Quit'), value: '__QUIT__', short: 'Quit' }
    );

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: `${chalk.cyan(currentPath)} - Select file or action:`,
        choices,
        pageSize: 20
      }
    ]);

    // Parse action
    switch (action) {
      case '__UP__':
        return { action: 'back' };
      case '__DOWNLOAD__':
        return { action: 'download' };
      case '__SEARCH__':
        const { pattern } = await inquirer.prompt([
          {
            type: 'input',
            name: 'pattern',
            message: 'Search pattern:'
          }
        ]);
        return { action: 'search', searchPattern: pattern };
      case '__REFRESH__':
        return { action: 'refresh' };
      case '__QUIT__':
        return { action: 'quit' };
      case '__SEPARATOR__':
        return { action: 'refresh' };
      default:
        if (action.startsWith('DIR:')) {
          return { action: 'navigate', path: action.slice(4) };
        } else if (action.startsWith('FILE:')) {
          // Single file selection - prompt for action
          const fileName = action.slice(5);
          const selectedFiles = files.filter(f => f.name === fileName);
          return { action: 'download', selectedFiles };
        }
        return { action: 'refresh' };
    }
  }

  /**
   * Select multiple files for download
   */
  async selectFilesForDownload(files: FileInfo[]): Promise<FileInfo[]> {
    const regularFiles = files.filter(f => f.type === 'file');

    if (regularFiles.length === 0) {
      console.log(chalk.yellow('No files to download in current directory.'));
      return [];
    }

    const choices = regularFiles.map(file => ({
      name: `📄 ${file.name} (${formatBytes(file.size)})`,
      value: file.name,
      short: file.name
    }));

    const { selected } = await inquirer.prompt([
      {
        type: 'checkbox',
        name: 'selected',
        message: 'Select files to download:',
        choices,
        pageSize: 15,
        validate: (input: string[]) => input.length > 0 || 'Please select at least one file'
      }
    ]);

    return regularFiles.filter(f => selected.includes(f.name));
  }

  /**
   * Show download settings
   */
  async getDownloadSettings(): Promise<{
    outputDir: string;
    concurrent: number;
    chunks: number;
  }> {
    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'outputDir',
        message: 'Output directory:',
        default: process.cwd()
      },
      {
        type: 'number',
        name: 'concurrent',
        message: 'Number of parallel downloads:',
        default: 5,
        validate: (input: number) => input > 0 && input <= 20 || 'Please enter a number between 1 and 20'
      },
      {
        type: 'number',
        name: 'chunks',
        message: 'Chunks per file (for large files):',
        default: 4,
        validate: (input: number) => input > 0 && input <= 16 || 'Please enter a number between 1 and 16'
      }
    ]);

    return answers;
  }

  /**
   * Confirm download
   */
  async confirmDownload(files: FileInfo[], totalSize: number): Promise<boolean> {
    console.log(chalk.cyan('\n📊 Download Summary:'));
    console.log(`   Files: ${files.length}`);
    console.log(`   Total size: ${formatBytes(totalSize)}`);
    console.log('');

    const { confirm } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: 'Start download?',
        default: true
      }
    ]);

    return confirm;
  }

  /**
   * Create progress bar for task
   */
  createProgressBar(task: DownloadTask): void {
    const bar = this.multibar.create(100, 0, {
      filename: this.truncateFilename(path.basename(task.localPath), 20),
      speed: '0 KB',
      eta: '--:--'
    });
    this.progressBars.set(task.id, bar);
  }

  /**
   * Update progress bar
   */
  updateProgress(task: DownloadTask, progress: ProgressInfo): void {
    const bar = this.progressBars.get(task.id);
    if (bar) {
      bar.update(progress.percentage, {
        filename: this.truncateFilename(path.basename(task.localPath), 20),
        speed: formatSpeed(progress.speed),
        eta: formatETA(progress.eta)
      });
    }
  }

  /**
   * Stop progress bar
   */
  stopProgressBar(taskId: string, success: boolean = true): void {
    const bar = this.progressBars.get(taskId);
    if (bar) {
      if (success) {
        bar.update(100, { speed: 'Done!', eta: '' });
      }
      this.progressBars.delete(taskId);
    }
  }

  /**
   * Stop all progress bars
   */
  stopAllProgress(): void {
    this.multibar.stop();
    this.progressBars.clear();
  }

  /**
   * Show download complete
   */
  showDownloadComplete(results: Array<{ task: DownloadTask; success: boolean; duration: number }>): void {
    console.log('\n');
    console.log(chalk.cyan('═══════════════════════════════════════════════════════'));
    console.log(chalk.green.bold('              📥 Download Complete!                     '));
    console.log(chalk.cyan('═══════════════════════════════════════════════════════'));
    console.log('\n');

    const successful = results.filter(r => r.success);
    const failed = results.filter(r => !r.success);

    if (successful.length > 0) {
      console.log(chalk.green(`✅ Successfully downloaded: ${successful.length} file(s)`));
      successful.forEach(r => {
        const speed = formatBytes(r.task.size / (r.duration / 1000)) + '/s';
        console.log(`   ${path.basename(r.task.localPath)} - ${formatBytes(r.task.size)} - ${speed}`);
      });
    }

    if (failed.length > 0) {
      console.log(chalk.red(`\n❌ Failed: ${failed.length} file(s)`));
      failed.forEach(r => {
        console.log(`   ${path.basename(r.task.localPath)} - ${r.task.error}`);
      });
    }

    console.log('');
  }

  /**
   * Show error message
   */
  showError(message: string): void {
    console.log(chalk.red(`\n❌ Error: ${message}\n`));
  }

  /**
   * Show info message
   */
  showInfo(message: string): void {
    console.log(chalk.blue(`\nℹ️  ${message}\n`));
  }

  /**
   * Show success message
   */
  showSuccess(message: string): void {
    console.log(chalk.green(`\n✅ ${message}\n`));
  }

  /**
   * Show loading spinner
   */
  showLoading(message: string): { stop: () => void } {
    const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    let i = 0;
    let interval: NodeJS.Timeout;

    process.stdout.write('\x1B[?25l'); // Hide cursor

    interval = setInterval(() => {
      process.stdout.write(`\r${frames[i]} ${message}`);
      i = (i + 1) % frames.length;
    }, 80);

    return {
      stop: () => {
        clearInterval(interval);
        process.stdout.write('\r' + ' '.repeat(message.length + 2) + '\r');
        process.stdout.write('\x1B[?25h'); // Show cursor
      }
    };
  }

  /**
   * Truncate filename for display
   */
  private truncateFilename(name: string, maxLen: number): string {
    if (name.length <= maxLen) return name;
    const ext = path.extname(name);
    const base = path.basename(name, ext);
    const truncated = base.slice(0, maxLen - ext.length - 3) + '...';
    return truncated + ext;
  }
}