/**
 * 任务文件管理器
 * 负责创建任务文件夹和统一管理所有相关文件
 */
const path = require('path');
const fs = require('fs');

class TaskFileManager {
  constructor(config = {}) {
    this.outputRoot = config.output_root || './outputs';
    this.autoCreate = config.auto_create !== false;
  }

  /**
   * 清理文件名，移除不安全字符
   * @param {string} filename - 原始文件名
   * @returns {string} 清理后的文件名
   */
  sanitizeFilename(filename) {
    // 移除或替换不安全的文件名字符
    return filename
      .replace(/[<>:"/\\|?*]/g, '')      // 移除Windows不支持的字符
      .replace(/\s+/g, '-')               // 空格替换为连字符
      .replace(/[^\w一-鿿-]/g, '') // 只保留字母、数字、中文和连字符
      .substring(0, 50);                  // 限制长度为50字符
  }

  /**
   * 生成日期字符串 YYYY-MM-DD
   * @returns {string} 日期字符串
   */
  getDatePrefix() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * 生成任务文件夹名称
   * 格式：YYYY-MM-DD-video_id-sanitized_title
   * @param {object} videoInfo - 视频信息
   * @returns {string} 任务文件夹名称
   */
  generateTaskFolderName(videoInfo) {
    const datePrefix = this.getDatePrefix();
    const videoId = videoInfo.video_id || 'unknown';
    const sanitizedTitle = this.sanitizeFilename(videoInfo.title || 'untitled');

    return `${datePrefix}-${videoId}-${sanitizedTitle}`;
  }

  /**
   * 生成基础文件名（不含扩展名）
   * 格式：YYYY-MM-DD-video_id
   * @param {object} videoInfo - 视频信息
   * @returns {string} 基础文件名
   */
  generateBaseFileName(videoInfo) {
    const datePrefix = this.getDatePrefix();
    const videoId = videoInfo.video_id || 'unknown';
    return `${datePrefix}-${videoId}`;
  }

  /**
   * 创建任务文件夹
   * @param {object} videoInfo - 视频信息
   * @returns {object} 任务文件夹信息
   */
  createTaskFolder(videoInfo) {
    const taskFolderName = this.generateTaskFolderName(videoInfo);
    const taskFolderPath = path.join(this.outputRoot, taskFolderName);

    // 确保根目录存在
    if (this.autoCreate && !fs.existsSync(this.outputRoot)) {
      fs.mkdirSync(this.outputRoot, { recursive: true });
      console.log(`[TaskFileManager] 创建根目录: ${this.outputRoot}`);
    }

    // 创建任务文件夹
    if (this.autoCreate && !fs.existsSync(taskFolderPath)) {
      fs.mkdirSync(taskFolderPath, { recursive: true });
      console.log(`[TaskFileManager] 创建任务文件夹: ${taskFolderName}`);
    }

    return {
      name: taskFolderName,
      path: taskFolderPath,
      baseFileName: this.generateBaseFileName(videoInfo)
    };
  }

  /**
   * 生成视频文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {string} 视频文件路径
   */
  getVideoPath(taskFolder) {
    return path.join(taskFolder.path, `${taskFolder.baseFileName}.mp4`);
  }

  /**
   * 生成音频文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {string} 音频文件路径
   */
  getAudioPath(taskFolder) {
    return path.join(taskFolder.path, `${taskFolder.baseFileName}.wav`);
  }

  /**
   * 生成转录文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {string} 转录文件路径
   */
  getTranscriptPath(taskFolder) {
    return path.join(taskFolder.path, `${taskFolder.baseFileName}.txt`);
  }

  /**
   * 生成元数据文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {string} 元数据文件路径
   */
  getMetadataPath(taskFolder) {
    return path.join(taskFolder.path, `${taskFolder.baseFileName}.json`);
  }

  /**
   * 生成Markdown文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {string} Markdown文件路径
   */
  getMarkdownPath(taskFolder) {
    return path.join(taskFolder.path, `${taskFolder.baseFileName}.md`);
  }

  /**
   * 保存视频元数据
   * @param {object} taskFolder - 任务文件夹信息
   * @param {object} videoInfo - 视频信息
   * @param {object} additionalData - 额外数据（转录、处理信息等）
   */
  saveMetadata(taskFolder, videoInfo, additionalData = {}) {
    const metadataPath = this.getMetadataPath(taskFolder);
    const metadata = {
      timestamp: new Date().toISOString(),
      video: videoInfo,
      processing: additionalData
    };

    try {
      fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8');
      console.log(`[TaskFileManager] 元数据已保存: ${path.basename(metadataPath)}`);
      return metadataPath;
    } catch (error) {
      console.warn(`[TaskFileManager] 保存元数据失败: ${error.message}`);
      return null;
    }
  }

  /**
   * 获取任务文件夹中的所有文件
   * @param {string} taskFolderPath - 任务文件夹路径
   * @returns {Array<string>} 文件列表
   */
  getTaskFiles(taskFolderPath) {
    try {
      if (fs.existsSync(taskFolderPath)) {
        return fs.readdirSync(taskFolderPath).map(file =>
          path.join(taskFolderPath, file)
        );
      }
      return [];
    } catch (error) {
      console.warn(`[TaskFileManager] 获取文件列表失败: ${error.message}`);
      return [];
    }
  }

  /**
   * 获取任务文件夹信息
   * @param {string} taskFolderPath - 任务文件夹路径
   * @returns {object} 任务文件夹信息
   */
  getTaskInfo(taskFolderPath) {
    const files = this.getTaskFiles(taskFolderPath);
    const folderName = path.basename(taskFolderPath);

    return {
      folder: folderName,
      path: taskFolderPath,
      files: files,
      fileCount: files.length,
      exists: fs.existsSync(taskFolderPath),
      size: this.calculateTaskSize(files)
    };
  }

  /**
   * 计算任务文件夹总大小
   * @param {Array<string>} files - 文件列表
   * @returns {number} 总大小（字节）
   */
  calculateTaskSize(files) {
    let totalSize = 0;
    for (const file of files) {
      try {
        const stats = fs.statSync(file);
        totalSize += stats.size;
      } catch (error) {
        // 忽略无法访问的文件
      }
    }
    return totalSize;
  }

  /**
   * 清理任务文件夹（可选功能）
   * @param {string} taskFolderPath - 任务文件夹路径
   * @param {boolean} keepMetadata - 是否保留元数据文件
   */
  cleanupTask(taskFolderPath, keepMetadata = false) {
    try {
      if (!fs.existsSync(taskFolderPath)) {
        return;
      }

      const files = this.getTaskFiles(taskFolderPath);
      for (const file of files) {
        // 如果保留元数据，跳过.json文件
        if (keepMetadata && file.endsWith('.json')) {
          continue;
        }

        try {
          fs.unlinkSync(file);
          console.log(`[TaskFileManager] 清理文件: ${path.basename(file)}`);
        } catch (error) {
          console.warn(`[TaskFileManager] 无法删除文件 ${file}: ${error.message}`);
        }
      }

      // 如果文件夹为空，删除文件夹
      const remainingFiles = this.getTaskFiles(taskFolderPath);
      if (remainingFiles.length === 0) {
        fs.rmdirSync(taskFolderPath);
        console.log(`[TaskFileManager] 删除空任务文件夹: ${path.basename(taskFolderPath)}`);
      }
    } catch (error) {
      console.warn(`[TaskFileManager] 清理任务失败: ${error.message}`);
    }
  }
}

module.exports = TaskFileManager;
