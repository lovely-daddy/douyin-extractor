/**
 * douyin-extractor OpenClaw Skill 接口
 * 双阶段架构：extract() → LLM AI增强 → format()
 */

const Processor = require('./core/processor');
const config = require('./config');
const path = require('path');
const fs = require('fs');

/**
 * 技能状态管理类
 * 维护多次调用间的数据状态
 */
class SkillStateManager {
  constructor() {
    this.sessions = new Map(); // sessionId -> { videoInfo, transcript, segments, timestamp }
  }

  /**
   * 生成会话ID
   */
  generateId(url) {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 保存会话状态
   */
  saveSession(sessionId, data) {
    this.sessions.set(sessionId, {
      ...data,
      timestamp: Date.now()
    });
    console.log(`[SkillStateManager] 会话已保存: ${sessionId}`);
  }

  /**
   * 获取会话状态
   */
  getSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`会话不存在或已过期: ${sessionId}`);
    }
    return session;
  }

  /**
   * 删除会话
   */
  deleteSession(sessionId) {
    this.sessions.delete(sessionId);
    console.log(`[SkillStateManager] 会话已删除: ${sessionId}`);
  }

  /**
   * 清理过期会话（超过1小时）
   */
  cleanupOldSessions() {
    const oneHour = 60 * 60 * 1000;
    const now = Date.now();

    for (const [sessionId, session] of this.sessions.entries()) {
      if (now - session.timestamp > oneHour) {
        this.sessions.delete(sessionId);
        console.log(`[SkillStateManager] 清理过期会话: ${sessionId}`);
      }
    }
  }
}

/**
 * 全局状态管理器实例
 */
const stateManager = new SkillStateManager();

// 每小时清理一次过期会话
setInterval(() => stateManager.cleanupOldSessions(), 60 * 60 * 1000);

/**
 * douyin-extractor Skill 类
 * 实现双阶段工作流
 */
class DouyinExtractorSkill {
  constructor() {
    this.processor = null;
  }

  /**
   * 初始化处理器
   */
  initProcessor(options = {}) {
    if (!this.processor) {
      this.processor = new Processor({
        output_format: config.get('output.default_format', 'obsidian'),
        keep_video: config.get('file_management.keep_video', false),
        keep_audio: config.get('file_management.keep_audio', false),
        temp_cleanup: config.get('file_management.temp_cleanup', true),
        semantic_segment: config.get('transcription.semantic_segment', true)
      });
    }
    return this.processor;
  }

  /**
   * 第一阶段：提取视频转录
   * @param {string} url - 抖音视频链接或 modal_id
   * @returns {Promise<object>} 转录结果 + AI请求模板
   */
  async extract(url) {
    try {
      console.log(`[douyin-extractor] 🎬 第一阶段：开始提取转录`);
      console.log(`[douyin-extractor] 📥 输入链接: ${url}`);

      const processor = this.initProcessor();

      // 使用Processor的完整workflow
      console.log(`[douyin-extractor] 🚀 启动完整处理流程...`);
      const processResult = await processor.process(url, {});

      if (!processResult.success) {
        throw new Error(processResult.message || '处理失败');
      }

      console.log(`[douyin-extractor] ✅ 处理完成: ${processResult.video_info.title}`);

      // 读取转录文本和segments
      const transcript = processResult.transcript;
      const videoInfo = processResult.video_info;

      // 从任务文件夹中读取segments数据
      let segments = [];
      try {
        const fs = require('fs');
        const metadataPath = require('path').join(processResult.task_folder, `${videoInfo.video_id}.json`);
        if (fs.existsSync(metadataPath)) {
          const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
          // 尝试从转录文件获取segments
          const srtPath = require('path').join(processResult.task_folder, `${videoInfo.video_id}.srt`);
          if (fs.existsSync(srtPath)) {
            segments = this.parseSRT(fs.readFileSync(srtPath, 'utf8'));
          }
        }
      } catch (error) {
        console.log(`[douyin-extractor] ⚠️  无法读取segments数据: ${error.message}`);
      }

      // 生成会话ID并保存状态
      const sessionId = stateManager.generateId(url);
      const transcriptData = {
        videoInfo: videoInfo,
        transcript: transcript,
        segments: segments,
        taskFolder: processResult.task_folder
      };

      stateManager.saveSession(sessionId, transcriptData);

      // 构建AI请求模板
      const aiRequest = this.buildAIRequest(transcriptData);

      console.log(`[douyin-extractor] 🎯 第一阶段完成！`);
      console.log(`[douyin-extractor] 📝 会话ID: ${sessionId}`);
      console.log(`[douyin-extractor] 🤖 请使用此会话ID调用 format() 方法并传入AI增强结果`);

      // 构建结构化原始数据给Agent
      const rawContentForLLM = this.buildRawContentForLLM(transcriptData);

      return {
        success: true,
        sessionId: sessionId,
        transcript: transcript,
        videoInfo: videoInfo,
        raw_content_for_llm: rawContentForLLM,
        aiRequest: aiRequest,
        task_folder: processResult.task_folder,
        output_files: processResult.saved_files,
        next_step: "Agent应基于raw_content_for_llm进行智能优化，然后在任务文件夹中创建optimized.md文件。"
      };

    } catch (error) {
      console.error(`[douyin-extractor] ❌ 提取阶段失败: ${error.message}`);
      return {
        success: false,
        error: error.message,
        transcript: null,
        aiRequest: null
      };
    }
  }

  /**
   * 构建给Agent的结构化原始数据
   * @param {object} transcriptData - 转录数据
   * @returns {object|null} 结构化的原始数据，如果无转录则返回null
   */
  buildRawContentForLLM(transcriptData) {
    const { videoInfo, transcript, segments } = transcriptData;

    // 如果没有转录数据，返回null
    if (!transcript) {
      return null;
    }

    return {
      // 核心转录文本
      full_text: transcript,

      // 视频上下文信息（帮助Agent理解主题和风格）
      video_info: {
        title: videoInfo?.title || '',
        author: videoInfo?.author || '',
        duration: videoInfo?.duration || 0,
        url: videoInfo?.url || ''
      },

      // 时间戳分段信息（帮助Agent分段处理）
      segments: segments?.map(seg => ({
        start: seg.start,
        end: seg.end,
        text: seg.text
      })) || [],

      // 统计信息（帮助Agent判断优化策略）
      statistics: {
        word_count: transcript.split(/\s+/).length,
        segment_count: segments?.length || 0,
        duration_seconds: Math.floor((videoInfo?.duration || 0) / 1000),
        text_length: transcript.length
      }
    };
  }

  /**
   * 构建AI请求模板
   * @param {object} transcriptData - 转录数据
   * @returns {object} AI请求模板
   */
  buildAIRequest(transcriptData) {
    const { videoInfo, transcript } = transcriptData;

    return {
      instructions: "请为以下抖音视频转录内容生成AI增强数据，包括摘要、核心要点、标签、相关链接和分段标题。",

      tasks: {
        summary: {
          prompt: `你是一个专业的内容编辑。请为以下抖音视频生成简洁的内容摘要。

**视频信息：**
- 标题：${videoInfo.title || '未知'}
- 作者：${videoInfo.author || '未知'}
- 时长：${this.formatDuration(videoInfo.duration)}秒

**转录文本：**
${this.truncateText(transcript, 2000)}

**要求：**
1. 生成200-300字的摘要
2. 准确概括视频核心内容和价值点
3. 使用简洁清晰的语言
4. 不要包含"视频讲述了"等冗余表达
5. 直接输出摘要内容，不要其他格式

**摘要：**`,
          output_format: "纯文本摘要，200-300字"
        },

        keypoints: {
          prompt: `你是一个专业的内容分析师。请从以下抖音视频中提取3-5个核心要点。

**视频信息：**
- 标题：${videoInfo.title || '未知'}
- 作者：${videoInfo.author || '未知'}

**转录文本：**
${this.truncateText(transcript, 2000)}

**要求：**
1. 提取3-5个最重要的核心要点
2. 每个要点用一句话概括，简洁有力
3. 按重要性排序
4. 使用"**核心要点** - 说明"的格式
5. 每个要点单独一行

**核心要点：**`,
          output_format: "数组格式，每个元素为一个核心要点"
        },

        tags: {
          prompt: `你是一个知识管理专家。请为以下抖音视频生成相关标签。

**视频信息：**
- 标题：${videoInfo.title || '未知'}
- 作者：${videoInfo.author || '未知'}

**转录文本：**
${this.truncateText(transcript, 1500)}

**要求：**
1. 生成5-8个相关标签
2. 标签应该涵盖：主题、关键词、概念、领域
3. 每个标签2-6个字
4. 避免过于泛泛的标签（如"视频"、"内容"）
5. 每个标签单独一行

**标签：**`,
          output_format: "数组格式，每个元素为一个标签"
        },

        links: {
          prompt: `你是一个知识图谱构建专家。请为以下抖音视频识别相关的Wiki概念和主题。

**视频信息：**
- 标题：${videoInfo.title || '未知'}
- 作者：${videoInfo.author || '未知'}

**转录文本：**
${this.truncateText(transcript, 1500)}

**要求：**
1. 识别5-10个可能相关的Wiki页面或概念
2. 优先选择专业概念、技术术语、知名人物、重要主题
3. 避免过于泛泛的概念（如"数据"、"用户"）
4. 每个概念单独一行
5. 只输出概念名称，不要链接格式

**相关概念：**`,
          output_format: "数组格式，每个元素为一个相关概念"
        },

        section_titles: {
          prompt: `你是一个专业的内容结构化专家。请为以下转录文本生成语义分段标题。

**视频信息：**
- 标题：${videoInfo.title || '未知'}
- 作者：${videoInfo.author || '未知'}

**转录文本：**
${this.truncateText(transcript, 2000)}

**要求：**
1. 分析文本内容，将其分为5-8个逻辑段落
2. 为每个段落生成4-10字的语义标题
3. 标题应该准确概括该段落的核心内容
4. 使用简洁的短语或词组
5. 每个标题单独一行，按顺序排列

**分段标题：**`,
          output_format: "数组格式，每个元素为一个分段标题"
        }
      },

      expected_output: {
        summary: "string (200-300字的摘要)",
        keypoints: "array<string> (3-5个核心要点)",
        tags: "array<string> (5-8个标签)",
        links: "array<string> (5-10个相关概念)",
        section_titles: "array<string> (5-8个分段标题)"
      }
    };
  }

  /**
   * 第二阶段：格式化输出
   * @param {string} sessionId - 会话ID（从extract获得）
   * @param {object} aiResults - LLM AI增强结果
   * @returns {Promise<object>} 格式化的Markdown输出
   */
  async format(sessionId, aiResults) {
    try {
      console.log(`[douyin-extractor] 🎨 第二阶段：开始格式化输出`);
      console.log(`[douyin-extractor] 📝 会话ID: ${sessionId}`);

      // 获取保存的会话状态
      const session = stateManager.getSession(sessionId);
      console.log(`[douyin-extractor] ✅ 会话状态恢复成功`);

      const processor = this.initProcessor();

      // 验证AI结果格式
      const validatedAIResults = this.validateAIResults(aiResults);

      // 结合转录数据和AI结果生成最终输出
      console.log(`[douyin-extractor] 📝 生成Obsidian格式...`);
      const formattedOutput = await processor.formatOutputs(
        session.videoInfo,
        {
          transcript: session.transcript,
          segments: session.segments
        },
        validatedAIResults
      );

      // 保存文件
      console.log(`[douyin-extractor] 💾 保存文件...`);
      const savedPath = await processor.saveOutputs(formattedOutput);

      // 清理会话状态
      stateManager.deleteSession(sessionId);

      console.log(`[douyin-extractor] ✨ 第二阶段完成！`);
      console.log(`[douyin-extractor] 💾 文件已保存: ${savedPath}`);

      return {
        success: true,
        format: formattedOutput.format,
        content: formattedOutput.data,
        saved_path: savedPath,
        videoInfo: session.videoInfo,
        ai_enhancements: validatedAIResults
      };

    } catch (error) {
      console.error(`[douyin-extractor] ❌ 格式化阶段失败: ${error.message}`);
      return {
        success: false,
        error: error.message,
        content: null
      };
    }
  }

  /**
   * 验证AI结果格式
   * @param {object} aiResults - LLM返回的AI结果
   * @returns {object} 验证后的AI结果
   */
  validateAIResults(aiResults) {
    // 确保所有字段都存在，即使为空
    return {
      summary: aiResults.summary || '',
      keypoints: Array.isArray(aiResults.keypoints) ? aiResults.keypoints : [],
      tags: Array.isArray(aiResults.tags) ? aiResults.tags : [],
      links: Array.isArray(aiResults.links) ? aiResults.links : [],
      section_titles: Array.isArray(aiResults.section_titles) ? aiResults.section_titles : []
    };
  }

  /**
   * 辅助方法：截断文本
   */
  truncateText(text, maxLength) {
    if (!text) return '';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }

  /**
   * 解析SRT字幕文件
   * @param {string} srtContent - SRT文件内容
   * @returns {Array} segments数组
   */
  parseSRT(srtContent) {
    const segments = [];
    const lines = srtContent.split('\n');
    let i = 0;

    while (i < lines.length) {
      // 跳过空行和序号
      while (i < lines.length && lines[i].trim() === '') {
        i++;
      }
      if (i >= lines.length) break;

      // 跳过序号
      i++;

      // 解析时间轴
      if (i >= lines.length) break;
      const timeLine = lines[i].trim();
      i++;

      const timeMatch = timeLine.match(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/);
      if (!timeMatch) continue;

      const startTime = this.parseSRTTime(timeMatch[1]);
      const endTime = this.parseSRTTime(timeMatch[2]);

      // 收集文本内容
      let text = '';
      while (i < lines.length && lines[i].trim() !== '') {
        text += lines[i].trim() + ' ';
        i++;
      }

      segments.push({
        start: startTime,
        end: endTime,
        text: text.trim()
      });
    }

    return segments;
  }

  /**
   * 解析SRT时间戳
   * @param {string} timeStr - 时间戳字符串 (00:00:00,000)
   * @returns {number} 秒数
   */
  parseSRTTime(timeStr) {
    const match = timeStr.match(/(\d{2}):(\d{2}):(\d{2}),(\d{3})/);
    if (!match) return 0;

    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const seconds = parseInt(match[3], 10);
    const milliseconds = parseInt(match[4], 10);

    return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000;
  }

  /**
   * 辅助方法：格式化时长
   */
  formatDuration(seconds) {
    if (!seconds) return '0';
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return minutes > 0 ? `${minutes}分${remainingSeconds}秒` : `${remainingSeconds}秒`;
  }

  /**
   * 获取视频信息（辅助方法）
   * @param {string} url - 抖音视频链接
   * @returns {Promise<object>} 视频信息
   */
  async info(url) {
    try {
      console.log(`[douyin-extractor] 获取视频信息: ${url}`);

      const processor = this.initProcessor();
      const videoInfo = await processor.getVideoInfo(url);

      return {
        success: true,
        videoInfo: videoInfo
      };

    } catch (error) {
      console.error(`[douyin-extractor] 获取信息失败: ${error.message}`);
      return {
        success: false,
        error: error.message,
        videoInfo: null
      };
    }
  }

  /**
   * 检查环境（辅助方法）
   * @returns {Promise<object>} 环境检查结果
   */
  async check() {
    try {
      console.log(`[douyin-extractor] 检查环境配置`);

      const { HybridDownloadManager } = require('./core/adapters');
      const { AudioProcessor } = require('./core/transcriber');

      const checks = {
        downloaders: [],
        ffmpeg: false,
        whisper: false
      };

      // 检查下载适配器
      const downloadManager = new HybridDownloadManager(config.get('download', {}));
      const availableAdapters = await downloadManager.getAvailableAdapters();
      checks.downloaders = availableAdapters.map(a => a.name);

      // 检查 FFmpeg
      const audioProcessor = new AudioProcessor({
        audio: config.get('audio', {}),
        ffmpeg_path: config.get('tools.ffmpeg_path', '')
      });
      checks.ffmpeg = await audioProcessor.isAvailable();

      // 检查 Whisper
      const { WhisperTranscriber } = require('./core/transcriber');
      const transcriber = new WhisperTranscriber({
        transcription: config.get('transcription', {}),
        whisper_path: config.get('tools.whisper_path', '')
      });
      checks.whisper = await transcriber.isAvailable();

      return {
        success: true,
        checks: checks,
        summary: {
          downloaders: checks.downloaders.length > 0,
          ffmpeg: checks.ffmpeg,
          whisper: checks.whisper,
          ready: checks.downloaders.length > 0 && checks.ffmpeg && checks.whisper
        }
      };

    } catch (error) {
      console.error(`[douyin-extractor] 环境检查失败: ${error.message}`);
      return {
        success: false,
        error: error.message,
        checks: null
      };
    }
  }
}

// 创建全局技能实例
const skillInstance = new DouyinExtractorSkill();

// 导出简化的接口供OpenClaw调用
module.exports = {
  // 主要的双阶段接口
  extract: (url) => skillInstance.extract(url),
  format: (sessionId, aiResults) => skillInstance.format(sessionId, aiResults),

  // 辅助方法
  info: (url) => skillInstance.info(url),
  check: () => skillInstance.check(),

  // 兼容旧接口（内部自动调用双阶段流程）
  default: async (url, options = {}) => {
    if (options.ai_enabled && options.auto_ai) {
      // 自动化双阶段流程
      console.log(`[douyin-extractor] 🚀 自动化双阶段流程`);

      // 第一阶段
      const extractResult = await skillInstance.extract(url);
      if (!extractResult.success) {
        return `❌ 提取失败: ${extractResult.error}`;
      }

      // 这里应该由LLM处理AI任务，但为了兼容性，我们返回提示
      return {
        stage: "extract_completed",
        sessionId: extractResult.sessionId,
        transcript: extractResult.transcript,
        aiRequest: extractResult.aiRequest,
        next_step: "请将aiRequest传给LLM处理，然后调用format(sessionId, aiResults)"
      };
    } else {
      // 传统单阶段流程
      const processor = new Processor({
        output_format: options.format || 'obsidian',
        ai_enabled: false,
        ...options
      });

      const result = await processor.process(url, {});
      return `✅ 处理完成: ${result.video_info.title}`;
    }
  }
};