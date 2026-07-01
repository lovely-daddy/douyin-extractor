/**
 * 配置管理系统
 * 支持环境变量、配置文件和默认值
 */
const path = require('path');
const fs = require('fs');

class ConfigManager {
  constructor() {
    this.config = {};
    this.configPath = '';
    this.loadConfig();
  }

  /**
   * 加载配置
   */
  loadConfig() {
    // 1. 加载默认配置
    this.loadDefaultConfig();

    // 2. 加载用户配置（如果存在）
    this.loadUserConfig();

    // 3. 应用环境变量覆盖
    this.applyEnvOverrides();

    // 4. 自动检测工具路径
    this.autoDetectTools();
  }

  /**
   * 加载默认配置
   */
  loadDefaultConfig() {
    const defaultConfigPath = path.join(__dirname, '../config.json');

    try {
      if (fs.existsSync(defaultConfigPath)) {
        const defaultConfig = JSON.parse(fs.readFileSync(defaultConfigPath, 'utf8'));
        this.mergeConfig(defaultConfig);
      }
    } catch (error) {
      console.warn('加载默认配置失败:', error.message);
    }
  }

  /**
   * 加载用户配置
   */
  loadUserConfig() {
    // 支持多个用户配置位置
    const userConfigPaths = [
      path.join(process.env.USERPROFILE || process.env.HOME || '.', '.douyin-extractor', 'config.json'),
      path.join(process.env.USERPROFILE || process.env.HOME || '.', '.douyin-extractor', 'config'),
      path.join(process.cwd(), 'config.json')
    ];

    for (const configPath of userConfigPaths) {
      try {
        if (fs.existsSync(configPath)) {
          const userConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
          this.mergeConfig(userConfig);
          this.configPath = configPath;
          break;
        }
      } catch (error) {
        // 跳过，尝试下一个位置
      }
    }
  }

  /**
   * 合并配置
   */
  mergeConfig(newConfig) {
    this.config = this.deepMerge(this.config, newConfig);
  }

  /**
   * 深度合并对象
   */
  deepMerge(target, source) {
    const output = Object.assign({}, target);

    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        if (target[key] && typeof target[key] === 'object') {
          output[key] = this.deepMerge(target[key], source[key]);
        } else {
          output[key] = this.deepMerge({}, source[key]);
        }
      } else {
        output[key] = source[key];
      }
    }

    return output;
  }

  /**
   * 应用环境变量覆盖
   */
  applyEnvOverrides() {
    // 工具路径
    if (process.env.FFMPEG_PATH) {
      this.config.tools.ffmpeg_path = process.env.FFMPEG_PATH;
    }
    if (process.env.WHISPER_PATH) {
      this.config.tools.whisper_path = process.env.WHISPER_PATH;
    }
    if (process.env.YT_DLP_PATH) {
      this.config.tools.ytdlp_path = process.env.YT_DLP_PATH;
    }

    // 输出路径
    if (process.env.DOUYIN_OUTPUT_DIR) {
      this.config.output.local_files.path = process.env.DOUYIN_OUTPUT_DIR;
    }
    if (process.env.DOUYIN_TEMP_DIR) {
      this.config.global.temp_dir = process.env.DOUYIN_TEMP_DIR;
    }

    // Obsidian 配置
    if (process.env.OBSIDIAN_VAULT_PATH) {
      this.config.output.obsidian.vault_path = process.env.OBSIDIAN_VAULT_PATH;
    }

    // AI 配置
    if (process.env.OPENAI_API_KEY) {
      this.config.ai.openai_api_key = process.env.OPENAI_API_KEY;
    }
    if (process.env.DOUYIN_AI_MODEL) {
      this.config.ai.model = process.env.DOUYIN_AI_MODEL;
    }
  }

  /**
   * 自动检测工具路径
   */
  async autoDetectTools() {
    const { findInPath } = require('./utils/helpers');

    if (!this.config.tools.ffmpeg_path) {
      this.config.tools.ffmpeg_path = await findInPath('ffmpeg');
    }
    if (!this.config.tools.whisper_path) {
      this.config.tools.whisper_path = await findInPath('whisper');
    }
    if (!this.config.tools.ytdlp_path) {
      this.config.tools.ytdlp_path = await findInPath('yt-dlp');
    }
  }

  /**
   * 获取配置值
   */
  get(key, defaultValue = null) {
    const keys = key.split('.');
    let value = this.config;

    for (const k of keys) {
      value = value?.[k];
    }

    return value !== undefined ? value : defaultValue;
  }

  /**
   * 设置配置值
   */
  set(key, value) {
    const keys = key.split('.');
    let obj = this.config;

    for (let i = 0; i < keys.length - 1; i++) {
      if (!obj[keys[i]]) {
        obj[keys[i]] = {};
      }
      obj = obj[keys[i]];
    }

    obj[keys[keys.length - 1]] = value;
  }

  /**
   * 保存用户配置
   */
  saveUserConfig() {
    const userConfigPath = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.douyin-extractor', 'config.json');
    const dir = path.dirname(userConfigPath);

    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(userConfigPath, JSON.stringify(this.config, null, 2));
      console.log(`配置已保存到: ${userConfigPath}`);
    } catch (error) {
      console.error('保存用户配置失败:', error.message);
    }
  }

  /**
   * 获取工具路径
   */
  getToolPaths() {
    return {
      ffmpeg: this.config.tools.ffmpeg_path || 'ffmpeg',
      whisper: this.config.tools.whisper_path || 'whisper',
      ytdlp: this.config.tools.ytdlp_path || 'yt-dlp'
    };
  }

  /**
   * 获取输出配置
   */
  getOutputConfig() {
    return this.config.output;
  }

  /**
   * 获取转录配置
   */
  getTranscriptionConfig() {
    return this.config.transcription;
  }

  /**
   * 获取 AI 配置
   */
  getAIConfig() {
    return this.config.ai;
  }
}

// 创建单例实例
const configInstance = new ConfigManager();

module.exports = configInstance;