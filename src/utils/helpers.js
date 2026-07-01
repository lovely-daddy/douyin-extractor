/**
 * 工具函数集合
 */

/**
 * 查找系统中的可执行文件（零依赖版本）
 * @param {string} command - 要查找的命令
 * @returns {Promise<string|null>} 找到的路径，如果找不到返回 null
 */
async function findInPath(command) {
  try {
    const { execSync } = require('child_process');

    // 根据操作系统选择不同的命令
    let result;
    if (process.platform === 'win32') {
      result = execSync(`where ${command}`, { stdio: 'pipe', encoding: 'utf-8' });
    } else {
      result = execSync(`which ${command}`, { stdio: 'pipe', encoding: 'utf-8' });
    }

    // 返回第一行结果（去除换行符）
    return result.split('\n')[0].trim();
  } catch (error) {
    return null;
  }
}

/**
 * 清理文件名中的非法字符
 * @param {string} filename - 原始文件名
 * @returns {string} 清理后的文件名
 */
function sanitizeFilename(filename) {
  return filename
    .replace(/[\\/:*?"<>|#]/g, '_')
    .replace(/\s+/g, '_')
    .substring(0, 200); // 限制长度
}

/**
 * 格式化时间戳
 * @param {number} seconds - 秒数
 * @returns {string} 格式化的时间戳 mm:ss
 */
function formatTimestamp(seconds) {
  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * 生成安全的文件名
 * @param {string} title - 标题
 * @param {string} prefix - 前缀（如 video_id）
 * @returns {string} 安全的文件名
 */
function generateSafeFilename(title, prefix = '') {
  const safeTitle = sanitizeFilename(title);
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return prefix ? `${prefix}_${timestamp}_${safeTitle}` : `${timestamp}_${safeTitle}`;
}

/**
 * 确保目录存在
 * @param {string} dirPath - 目录路径
 */
function ensureDir(dirPath) {
  const fs = require('fs');
  const path = require('path');

  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

/**
 * 删除文件（安全）
 * @param {string} filePath - 文件路径
 */
function safeDeleteFile(filePath) {
  try {
    const fs = require('fs');
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    // 静默忽略删除错误
  }
}

/**
 * 格式化文件大小
 * @param {number} bytes - 字节数
 * @returns {string} 格式化的大小
 */
function formatFileSize(bytes) {
  if (bytes === 0) return '0 B';

  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

module.exports = {
  findInPath,
  sanitizeFilename,
  formatTimestamp,
  generateSafeFilename,
  ensureDir,
  safeDeleteFile,
  formatFileSize
};