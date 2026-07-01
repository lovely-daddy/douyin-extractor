/**
 * Whisper-cli 转写器
 * 集成本地 whisper-cli 工具进行语音转文字
 */
class WhisperTranscriber {
  constructor(config = {}) {
    this.config = {
      model: 'small',
      language: 'zh',
      threads: 4,
      device: 'auto',
      keepTimestamps: true,
      ...config.transcription
    };

    this.whisperPath = config.whisper_path || 'whisper';
  }

  /**
   * 检查 whisper-cli 是否可用
   */
  async isAvailable() {
    try {
      await this.execWhisper('--version');
      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * 转写音频文件
   * @param {string} audioPath - 音频文件路径
   * @param {string} outputDir - 输出目录
   * @returns {Promise<object>} 转写结果
   */
  async transcribe(audioPath, outputDir) {
    try {
      console.log('正在使用 Whisper 进行语音识别...');

      // 构建输出文件名（不带扩展名）
      const audioFileName = require('path').basename(audioPath, require('path').extname(audioPath));
      const outputFileName = require('path').join(outputDir, audioFileName);

      // 使用绝对路径指定模型文件
      const modelSize = this.config.model || 'small';
      const modelPath = this.getModelPath(modelSize);

      await this.execWhisper(
        '-m', modelPath,
        '-l', this.config.language,
        '-otxt',
        '-osrt',  // 生成SRT字幕文件（包含时间戳）
        '-of', outputFileName,
        '-np',  // 不打印中间信息
        audioPath
      );

      // 读取转写结果
      const txtPath = outputFileName + '.txt';
      const transcript = require('fs').readFileSync(txtPath, 'utf-8');

      // 读取SRT文件（包含时间戳的分段数据）
      const srtPath = outputFileName + '.srt';
      let segments = [];

      try {
        const srtContent = require('fs').readFileSync(srtPath, 'utf-8');
        segments = this.parseSRT(srtContent);
      } catch (error) {
        console.warn('无法解析SRT文件，将使用纯文本:', error.message);
      }

      return {
        success: true,
        transcript: transcript.trim(),
        segments: segments,
        outputPath: txtPath,
        adapter: 'whisper_cli'
      };
    } catch (error) {
      throw new Error(`Whisper 转写失败: ${error.message}`);
    }
  }

  /**
   * 获取模型文件的绝对路径
   */
  getModelPath(modelSize) {
    const { execSync } = require('child_process');

    // 获取 whisper 可执行文件的路径
    let whisperPath;
    try {
      whisperPath = execSync('which whisper', { encoding: 'utf-8' }).trim();
    } catch (error) {
      // 如果 which 失败，使用默认路径（用户需要根据实际安装位置修改）
      whisperPath = 'whisper'; // 依赖系统PATH环境变量
    }

    // 获取 whisper 所在目录
    const whisperDir = whisperPath.substring(0, whisperPath.lastIndexOf('/'));

    // 转换为 Windows 风格路径：/d/SMUSoftware/... -> D:\SMUSoftware\...
    const windowsPath = whisperDir.replace(/^\/([a-z])\//, '$1:\\').replace(/\//g, '\\');

    // 构建模型文件路径（Windows风格）
    return `${windowsPath}\\ggml-${modelSize}.bin`;
  }

  /**
   * 执行 whisper 命令
   */
  async execWhisper(...args) {
    const { spawnSync } = require('child_process');

    const result = spawnSync(this.whisperPath, args, {
      stdio: 'pipe',
      encoding: 'utf-8'
    });

    if (result.status !== 0) {
      throw new Error(`Whisper exited with code ${result.status}: ${result.stderr}`);
    }

    return result.stdout;
  }

  /**
   * 解析SRT字幕文件
   * @param {string} srtContent - SRT文件内容
   * @returns {Array} 解析后的分段数据
   */
  parseSRT(srtContent) {
    const segments = [];

    // 使用更可靠的分割方式 - 按双换行符分割
    const blocks = srtContent.split(/\r?\n\r?\n/);

    blocks.forEach(block => {
      const lines = block.split(/\r?\n/).filter(line => line.trim() !== '');
      if (lines.length >= 3) {
        const index = parseInt(lines[0]);
        const timeMatch = lines[1].match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);

        if (timeMatch) {
          const startTime = this.parseSRTTime(timeMatch[1]);
          const endTime = this.parseSRTTime(timeMatch[2]);
          const text = lines.slice(2).join(' ').trim();

          segments.push({
            index: index,
            start: startTime,
            end: endTime,
            text: text
          });
        }
      }
    });

    console.log(`📊 解析SRT结果: ${segments.length} 个分段`);
    return segments;
  }

  /**
   * 解析SRT时间戳格式
   * @param {string} timeStr - SRT时间戳字符串 (00:00:00,000)
   * @returns {number} 转换为秒数
   */
  parseSRTTime(timeStr) {
    const parts = timeStr.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
    if (!parts) return 0;

    const [, hours, minutes, seconds, milliseconds] = parts;
    return (
      parseInt(hours) * 3600 +
      parseInt(minutes) * 60 +
      parseInt(seconds) +
      parseInt(milliseconds) / 1000
    );
  }

  /**
   * 获取适配器名称
   */
  getName() {
    return 'whisper_cli';
  }
}

/**
 * 音频处理器
 * 使用 FFmpeg 处理音频文件
 */
class AudioProcessor {
  constructor(config = {}) {
    this.config = {
      sampleRate: 16000,
      channels: 1,
      format: 'wav',
      codec: 'pcm_s16le',
      ...config.audio
    };

    this.ffmpegPath = config.ffmpeg_path || 'ffmpeg';
  }

  /**
   * 从视频中提取音频
   * @param {string} videoPath - 视频文件路径
   * @param {string} audioPath - 输出音频文件路径
   * @returns {Promise<string>} 音频文件路径
   */
  async extractAudio(videoPath, audioPath) {
    try {
      console.log('正在提取音频...');

      const { spawnSync } = require('child_process');

      const args = [
        '-i', videoPath,
        '-vn', '-ac', this.config.channels.toString(),
        '-ar', this.config.sampleRate.toString(),
        '-f', this.config.format,
        '-acodec', this.config.codec,
        '-y', audioPath
      ];

      const result = spawnSync(this.ffmpegPath, args, {
        stdio: 'ignore',
        windowsHide: true
      });

      if (result.status !== 0) {
        throw new Error('音频提取失败');
      }

      console.log(`音频已保存: ${audioPath}`);
      return audioPath;
    } catch (error) {
      throw new Error(`音频提取失败: ${error.message}`);
    }
  }

  /**
   * 检查 FFmpeg 是否可用
   */
  async isAvailable() {
    try {
      const { spawnSync } = require('child_process');
      const result = spawnSync(this.ffmpegPath, ['-version'], {
        stdio: 'ignore',
        windowsHide: true
      });
      return result.status === 0;
    } catch (error) {
      return false;
    }
  }

  /**
   * 获取处理器名称
   */
  getName() {
    return 'audio_processor';
  }
}

module.exports = {
  WhisperTranscriber,
  AudioProcessor
};