/**
 * 核心处理流程
 * 整合所有功能模块的主处理流程
 */
const path = require('path');
const { HybridDownloadManager } = require('./adapters');
const { WhisperTranscriber, AudioProcessor } = require('./transcriber');
const ObsidianFormatter = require('../output/obsidian');
const TaskFileManager = require('./fileManager');
const config = require('../config');

class Processor {
  constructor(options = {}) {
    this.config = {
      output_format: options.output_format ?? config.get('output.default_format', 'obsidian'),
      keep_video: options.keep_video ?? config.get('file_management.keep_video', false),
      keep_audio: options.keep_audio ?? config.get('file_management.keep_audio', false),
      temp_cleanup: options.temp_cleanup ?? config.get('file_management.temp_cleanup', true),
      semantic_segment: options.semantic_segment ?? config.get('transcription.semantic_segment', true),
      ...options
    };

    // 初始化文件管理器
    this.fileManager = new TaskFileManager(config.get('paths', {}));

    // 初始化各个模块
    this.downloadManager = new HybridDownloadManager(config.get('download', {}));
    this.transcriber = new WhisperTranscriber({
      transcription: config.get('transcription', {}),
      whisper_path: config.get('tools.whisper_path', ''),
      whisper_model_dir: config.get('tools.whisper_model_dir', '')  // 传递模型目录配置
    });
    this.audioProcessor = new AudioProcessor({
      audio: config.get('audio', {}),
      ffmpeg_path: config.get('tools.ffmpeg_path', '')
    });

    // 初始化输出格式化器
    this.formatters = {
      obsidian: new ObsidianFormatter(config.get('output.obsidian', {}))
    };
  }

  /**
   * 主处理流程
   * @param {string} url - 抖音视频链接或 modal_id
   * @param {object} options - 处理选项
   * @returns {Promise<object>} 处理结果
   */
  async process(url, options = {}) {
    const startTime = Date.now();
    console.log(`开始处理: ${url}`);

    try {
      // 0. 先获取视频信息，用于创建任务文件夹
      console.log('📋 正在获取视频信息...');
      const videoInfo = await this.getVideoInfo(url);
      console.log(`✅ 视频信息获取完成: ${videoInfo.title}`);

      // 1. 创建任务文件夹
      console.log('📁 正在创建任务文件夹...');
      const taskFolder = this.fileManager.createTaskFolder(videoInfo);
      this.currentTaskFolder = taskFolder; // 保存当前任务文件夹引用
      console.log(`✅ 任务文件夹创建完成: ${taskFolder.name}`);

      // 2. 下载视频到任务文件夹
      console.log('📥 正在下载视频...');
      const videoPath = await this.downloadVideo(url, taskFolder, options);
      videoInfo.localPath = videoPath;
      console.log(`✅ 视频下载完成: ${path.basename(videoPath)}`);

      // 3. 提取音频到任务文件夹
      console.log('🎵 正在提取音频...');
      const audioPath = await this.extractAudio(videoPath, taskFolder);
      console.log(`✅ 音频提取完成: ${path.basename(audioPath)}`);

      // 4. 语音转文字
      console.log('🎤 正在识别语音...');
      const transcriptionResult = await this.transcribe(audioPath, taskFolder);
      console.log(`✅ 语音识别完成: ${transcriptionResult.transcript.substring(0, 50)}...`);

      // 5. 格式化输出
      console.log('📝 正在格式化输出...');
      const formattedOutput = await this.formatOutputs(videoInfo, transcriptionResult);

      // 6. 保存文件到任务文件夹
      console.log('💾 正在保存文件...');
      const savedFiles = await this.saveAllOutputs(formattedOutput, taskFolder, videoInfo, transcriptionResult);

      // 7. 清理临时文件（可选）
      if (this.config.temp_cleanup) {
        console.log('🧹 正在清理临时文件...');
        await this.cleanup(videoPath, audioPath, taskFolder);
      }

      const endTime = Date.now();
      const processingTime = ((endTime - startTime) / 1000).toFixed(1);

      // 获取任务文件夹信息
      const taskInfo = this.fileManager.getTaskInfo(taskFolder.path);

      const result = {
        success: true,
        video_info: videoInfo,
        transcript: transcriptionResult.transcript,
        task_folder: taskFolder.path,
        saved_files: savedFiles,
        processing_time: `${processingTime}s`,
        output_paths: savedFiles,
        task_info: taskInfo
      };

      console.log(`\n✨ 处理完成! 耗时: ${processingTime}s`);
      console.log(`💾 任务文件夹: ${taskFolder.name}`);
      console.log(`📊 保存文件: ${savedFiles.length} 个`);

      return result;

    } catch (error) {
      console.error(`❌ 处理失败: ${error.message}`);
      throw error;
    }
  }

  /**
   * 下载视频到任务文件夹
   * @param {string} url - 视频链接
   * @param {object} taskFolder - 任务文件夹信息
   * @param {object} options - 下载选项
   * @returns {Promise<string>} 视频文件路径
   */
  async downloadVideo(url, taskFolder, options = {}) {
    const outputPath = this.fileManager.getVideoPath(taskFolder);

    try {
      await this.downloadManager.download(url, outputPath, {
        forceAdapter: options.force_adapter,
        onProgress: (progress) => {
          if (options.show_progress !== false) {
            console.log(`下载进度: ${progress.percent || '处理中'}...`);
          }
        }
      });

      return outputPath;
    } catch (error) {
      throw new Error(`视频下载失败: ${error.message}`);
    }
  }

  /**
   * 提取音频到任务文件夹
   * @param {string} videoPath - 视频文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {Promise<string>} 音频文件路径
   */
  async extractAudio(videoPath, taskFolder) {
    const audioPath = this.fileManager.getAudioPath(taskFolder);

    try {
      await this.audioProcessor.extractAudio(videoPath, audioPath);
      return audioPath;
    } catch (error) {
      throw new Error(`音频提取失败: ${error.message}`);
    }
  }

  /**
   * 语音转文字，保存到任务文件夹
   * @param {string} audioPath - 音频文件路径
   * @param {object} taskFolder - 任务文件夹信息
   * @returns {Promise<object>} 转写结果
   */
  async transcribe(audioPath, taskFolder) {
    const transcriptPath = this.fileManager.getTranscriptPath(taskFolder);

    try {
      const result = await this.transcriber.transcribe(audioPath, taskFolder.path);
      // 保存转录文本到文件
      if (result.transcript) {
        const fs = require('fs');
        fs.writeFileSync(transcriptPath, result.transcript, 'utf-8');
        console.log(`[Transcribe] 转录文本已保存: ${path.basename(transcriptPath)}`);
      }
      return result;
    } catch (error) {
      throw new Error(`语音识别失败: ${error.message}`);
    }
  }

  /**
   * 格式化输出
   * @param {object} videoInfo - 视频信息
   * @param {object|string} transcriptionResult - 转写结果对象或纯文本
   * @param {object} aiResults - AI增强结果（可选，用于双阶段架构）
   * @returns {Promise<object>} 格式化输出对象
   */
  async formatOutputs(videoInfo, transcriptionResult, aiResults = null) {
    // 处理不同的输入格式
    const transcript = typeof transcriptionResult === 'string'
      ? transcriptionResult
      : transcriptionResult.transcript;

    const segments = typeof transcriptionResult === 'object' && transcriptionResult.segments
      ? transcriptionResult.segments
      : [];

    const formatOptions = {
      segments: segments
    };

    // 只使用 Obsidian 格式
    const obsidianFormatter = this.formatters.obsidian;
    const obsidianOutput = obsidianFormatter.format(videoInfo, transcript, formatOptions);

    return {
      format: 'obsidian',
      data: obsidianOutput,
      videoInfo: videoInfo
    };
  }

  /**
   * 保存所有输出文件到任务文件夹
   * @param {object} formattedOutput - 格式化输出对象
   * @param {object} taskFolder - 任务文件夹信息
   * @param {object} videoInfo - 视频信息
   * @param {object} transcriptionResult - 转录结果
   * @returns {Promise<Array<string>>} 保存的文件路径列表
   */
  async saveAllOutputs(formattedOutput, taskFolder, videoInfo, transcriptionResult) {
    const savedFiles = [];

    try {
      // 1. 保存Markdown文件
      if (formattedOutput.format === 'obsidian') {
        const fs = require('fs');
        // formattedOutput.data是Obsidian格式化器返回的对象 {filename, content, extension}
        const obsidianData = formattedOutput.data;
        const markdownContent = obsidianData.content;
        const filename = obsidianData.filename + obsidianData.extension;
        const markdownPath = path.join(taskFolder.path, filename);

        fs.writeFileSync(markdownPath, markdownContent, 'utf-8');
        savedFiles.push(markdownPath);
        console.log(`✅ Markdown文件已保存: ${filename}`);
      }

      // 2. 保存转录文本（如果还没有保存）
      const transcriptPath = this.fileManager.getTranscriptPath(taskFolder);
      const fs = require('fs');
      if (!fs.existsSync(transcriptPath) && transcriptionResult.transcript) {
        fs.writeFileSync(transcriptPath, transcriptionResult.transcript, 'utf-8');
        savedFiles.push(transcriptPath);
        console.log(`✅ 转录文本已保存: ${path.basename(transcriptPath)}`);
      }

      // 3. 保存元数据文件
      const metadataPath = this.fileManager.saveMetadata(taskFolder, videoInfo, {
        transcript: transcriptionResult.transcript ? '已保存' : '未生成',
        segments: transcriptionResult.segments ? transcriptionResult.segments.length : 0,
        format: formattedOutput.format,
        timestamp: new Date().toISOString()
      });
      if (metadataPath) {
        savedFiles.push(metadataPath);
      }

      return savedFiles;
    } catch (error) {
      throw new Error(`保存文件失败: ${error.message}`);
    }
  }

  /**
   * 清理临时文件
   * @param {string} videoPath - 视频文件路径
   * @param {string} audioPath - 音频文件路径
   * @param {object} taskFolder - 任务文件夹信息
   */
  async cleanup(videoPath, audioPath, taskFolder) {
    const { safeDeleteFile } = require('../utils/helpers');

    // 根据配置决定是否保留视频文件
    if (!this.config.keep_video && videoPath) {
      safeDeleteFile(videoPath);
      console.log(`[Cleanup] 已删除视频文件: ${path.basename(videoPath)}`);
    } else {
      console.log(`[Cleanup] 保留视频文件: ${path.basename(videoPath)}`);
    }

    // 根据配置决定是否保留音频文件
    if (!this.config.keep_audio && audioPath) {
      safeDeleteFile(audioPath);
      console.log(`[Cleanup] 已删除音频文件: ${path.basename(audioPath)}`);
    } else {
      console.log(`[Cleanup] 保留音频文件: ${path.basename(audioPath)}`);
    }

    // 显示任务文件夹信息
    const taskInfo = this.fileManager.getTaskInfo(taskFolder.path);
    console.log(`[Cleanup] 任务文件夹包含 ${taskInfo.fileCount} 个文件`);
  }

  /**
   * 批量处理多个视频
   * @param {Array<string>} urls - 视频链接数组
   * @param {object} options - 处理选项
   * @returns {Promise<Array>} 处理结果数组
   */
  async batchProcess(urls, options = {}) {
    console.log(`开始批量处理 ${urls.length} 个视频...`);

    const results = [];
    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      console.log(`\n[${i + 1}/${urls.length}] 处理: ${url}`);

      try {
        const result = await this.process(url, options);
        results.push(result);
        successCount++;
        console.log(`✅ 成功处理 ${successCount}/${urls.length}`);
      } catch (error) {
        failureCount++;
        console.error(`❌ 处理失败: ${error.message}`);
        results.push({
          success: false,
          url: url,
          error: error.message
        });
      }
    }

    console.log(`\n📊 批量处理完成:`);
    console.log(`✅ 成功: ${successCount}`);
    console.log(`❌ 失败: ${failureCount}`);
    console.log(`📈 成功率: ${((successCount / urls.length) * 100).toFixed(1)}%`);

    return results;
  }

  /**
   * 仅获取视频信息
   * @param {string} url - 视频链接
   * @returns {Promise<object>} 视频信息
   */
  async getVideoInfo(url) {
    try {
      console.log(`正在获取视频信息: ${url}`);
      const videoInfo = await this.downloadManager.getVideoInfo(url);

      console.log(`\n📋 视频信息:`);
      console.log(`标题: ${videoInfo.title}`);
      console.log(`作者: ${videoInfo.author}`);
      console.log(`时长: ${this.formatDuration(videoInfo.duration || 0)}`);
      console.log(`视频 ID: ${videoInfo.video_id}`);

      return videoInfo;
    } catch (error) {
      throw new Error(`获取视频信息失败: ${error.message}`);
    }
  }

  /**
   * 格式化时长显示
   * @param {number} seconds - 秒数
   * @returns {string} 格式化的时长
   */
  formatDuration(seconds) {
    if (seconds < 60) {
      return `${seconds}秒`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return remainingSeconds > 0
      ? `${minutes}分${remainingSeconds}秒`
      : `${minutes}分钟`;
  }

  /**
   * 截断文本到指定长度
   */
  truncateText(text, maxLength) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }
}

module.exports = Processor;
