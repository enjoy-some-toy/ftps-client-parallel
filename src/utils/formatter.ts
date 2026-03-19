/**
 * Formatter utility for FTPS Accelerator
 */

/**
 * Format bytes to human readable size
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 B';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Format speed (bytes per second) to human readable
 */
export function formatSpeed(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

/**
 * Format duration in seconds to human readable
 */
export function formatDuration(seconds: number): string {
  if (seconds < 0) return '--:--';
  if (!isFinite(seconds)) return '--:--';

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Format ETA (estimated time of arrival)
 */
export function formatETA(seconds: number): string {
  if (seconds < 0 || !isFinite(seconds)) return 'calculating...';
  if (seconds < 60) return `${Math.floor(seconds)}s`;

  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);

  if (minutes < 60) {
    return `${minutes}m ${secs}s`;
  }

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  return `${hours}h ${mins}m`;
}

/**
 * Format date to locale string
 */
export function formatDate(date: Date): string {
  if (!date || isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
}

/**
 * Format file permissions (rwxrwxrwx)
 */
export function formatPermissions(permissions: string): string {
  if (!permissions) return '---------';

  // If already in rwx format, return as is
  if (permissions.match(/^[rwx-]{9}$/)) {
    return permissions;
  }

  // Convert numeric to rwx
  if (permissions.match(/^[0-7]{3}$/)) {
    const toRwx = (n: number): string => {
      const r = n & 4 ? 'r' : '-';
      const w = n & 2 ? 'w' : '-';
      const x = n & 1 ? 'x' : '-';
      return r + w + x;
    };

    const owner = parseInt(permissions[0], 8);
    const group = parseInt(permissions[1], 8);
    const other = parseInt(permissions[2], 8);

    return toRwx(owner) + toRwx(group) + toRwx(other);
  }

  return permissions;
}

/**
 * Format percentage
 */
export function formatPercent(value: number, total: number): string {
  if (total === 0) return '0%';
  const percent = (value / total) * 100;
  return `${percent.toFixed(1)}%`;
}

/**
 * Truncate string to max length
 */
export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * Pad string to length
 */
export function pad(str: string, length: number, char: string = ' '): string {
  if (str.length >= length) return str;
  return str + char.repeat(length - str.length);
}

/**
 * Get file extension
 */
export function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
}

/**
 * Check if file is binary based on extension
 */
export function isBinaryFile(filename: string): boolean {
  const binaryExtensions = [
    'zip', 'gz', 'tar', 'rar', '7z',
    'exe', 'dll', 'so', 'dylib',
    'png', 'jpg', 'jpeg', 'gif', 'bmp', 'ico',
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
    'mp3', 'mp4', 'avi', 'mov', 'mkv', 'flv',
    'iso', 'bin', 'dmg', 'pkg'
  ];

  const ext = getFileExtension(filename);
  return binaryExtensions.includes(ext);
}

/**
 * Parse size string to bytes
 */
export function parseSizeToBytes(sizeStr: string): number {
  const match = sizeStr.match(/^([\d.]+)\s*(B|KB|MB|GB|TB)?$/i);
  if (!match) return 0;

  const value = parseFloat(match[1]);
  const unit = (match[2] || 'B').toUpperCase();

  const units: Record<string, number> = {
    'B': 1,
    'KB': 1024,
    'MB': 1024 ** 2,
    'GB': 1024 ** 3,
    'TB': 1024 ** 4
  };

  return value * (units[unit] || 1);
}

/**
 * Generate unique ID
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}