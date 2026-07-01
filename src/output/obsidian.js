/**
 * Obsidian Markdown 格式生成器
 * 专为 Obsidian 知识库优化的输出格式
 */

class ObsidianFormatter {
  constructor(config = {}) {
    this.config = {
      vault_path: config.obsidian_vault || '',
      subfolder: config.subfolder || '抖音内容',
      create_folders: config.create_folders !== false,
      keep_original_title: config.keep_original_title !== false,
      keep_timestamps: config.keep_timestamps !== false,
      ...config
    };
  }

  /**
   * 格式化为 Obsidian Markdown
   * @param {object} videoInfo - 视频信息
   * @param {string} transcript - 转写文本
   * @param {object} options - 格式化选项
   * @returns {object} 包含filename, content, extension的对象
   */
  format(videoInfo, transcript, options = {}) {
    const {
      ai_summary = '',
      ai_keypoints = [],
      ai_tags = [],
      ai_links = [],
      segmented_content = null,
      segments = [], // 添加segments参数
      ai_section_titles = [] // AI生成的分段标题
    } = options;

    // 调试信息
    console.log('格式化选项检查:');
    console.log('- segments数量:', segments.length);

    // 生成文件名
    const filename = this.generateFilename(videoInfo);

    // 构建前端元数据 (YAML)
    const frontmatter = this.buildFrontmatter(videoInfo, {
      ai_summary,
      ai_keypoints,
      ai_tags,
      ai_links
    });

    // 构建内容主体，传递所有选项包括segments和AI标题
    const content = this.buildContent(videoInfo, transcript, {
      segmented_content,
      ai_summary,
      ai_keypoints,
      ai_tags,
      ai_links,
      segments,
      ai_section_titles // 传递AI生成的分段标题
    });

    // 返回对象格式，确保content是字符串
    return {
      filename,
      content: `${frontmatter}\n\n${content}`,
      extension: '.md'
    };
  }

  /**
   * 生成安全的文件名
   */
  generateFilename(videoInfo) {
    const { sanitizeFilename } = require('../utils/helpers');
    const title = this.config.keep_original_title
      ? videoInfo.title
      : `douyin_${videoInfo.video_id}`;

    const safeTitle = sanitizeFilename(title);
    const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    return `${timestamp}_${safeTitle}`;
  }

  /**
   * 构建 Obsidian 前端元数据 (YAML) - 简化版本
   */
  buildFrontmatter(videoInfo, aiData = {}) {
    const { video_id, title, author, duration, url, create_time } = videoInfo;

    // 处理标题中的#标签，提取到tags数组
    const processedTitle = this.processTitleTags(title);
    const extractedTags = processedTitle.extractedTags || [];

    // 转换duration从毫秒到"分秒"格式
    const formattedDuration = this.formatDurationFromMs(duration || 0);

    // 转换upload_date从unix时间戳到日期格式
    const formattedUploadDate = this.formatUnixTimestamp(create_time);

    // 生成简洁的标签系统
    const tags = [
      '抖音转录',
      author || '',
      ...extractedTags
    ].filter(Boolean);

    return `---
source: 抖音
original_title: "${processedTitle.cleanedTitle || title || '未知标题'}"
video_id: "${video_id}"
url: ${url}
author: ${author || '未知作者'}
duration: "${formattedDuration}"
upload_date: "${formattedUploadDate}"
extracted_date: "${this.formatDateTime(new Date())}"
tags: [${tags.map(t => `"${t}"`).join(', ')}]
---`;
  }

  /**
   * 构建内容主体 - 简洁版本，仅保留时间戳原文
   */
  buildContent(videoInfo, transcript, options = {}) {
    const { title, author, duration, url } = videoInfo;
    const { segments } = options;

    let content = '';

    // 处理标题标签
    const processedTitle = this.processTitleTags(title);

    // 标题部分 - 使用清理后的标题
    content += `# ${processedTitle.cleanedTitle || title || '未知标题'}\n\n`;

    // 来源信息
    const authorLink = author ? `[[${author}]]` : '未知作者';
    content += `**来源：** [抖音](${url}) | **作者：** ${authorLink} | **时长：** ${this.formatDurationFromMs(duration || 0)}\n\n`;

    // 转写文稿（带时间戳）
    content += `## 转写文稿\n\n`;

    if (segments && segments.length > 0) {
      // 使用时间戳分段
      content += this.formatTimestampSections(segments);
    } else {
      // 使用原始转录文本
      content += transcript + '\n\n';
    }

    return content;
  }

  /**
   * 构建结构化的智能总结
   * @param {Array} keypoints - 核心要点数组
   * @returns {string} 结构化的总结内容
   */
  buildStructuredSummary(keypoints) {
    if (!keypoints || keypoints.length === 0) {
      return '';
    }

    let summary = '';
    let currentSection = null;
    let currentPoints = [];

    // 分析要点并按主题分组
    for (let i = 0; i < keypoints.length; i++) {
      const point = keypoints[i];

      // 检查是否是新的主题部分（包含冒号或中文冒号）
      if (this.isSectionHeader(point)) {
        // 保存上一个部分
        if (currentSection) {
          summary += this.formatSummarySection(currentSection, currentPoints);
        }
        // 开始新部分
        currentSection = point;
        currentPoints = [];
      } else {
        // 添加到当前部分
        currentPoints.push(point);
      }
    }

    // 保存最后一个部分
    if (currentSection) {
      summary += this.formatSummarySection(currentSection, currentPoints);
    }

    // 如果没有分部分，直接作为单个部分
    if (!currentSection && keypoints.length > 0) {
      summary += this.formatSummarySection('核心要点', keypoints);
    }

    return summary;
  }

  /**
   * 判断是否是部分标题
   * @param {string} text - 文本内容
   * @returns {boolean} 是否是标题
   */
  isSectionHeader(text) {
    // 检查是否包含明显的标题标记
    const headerPatterns = [
      /^[一二三四五六七八九十]+[、．.]/,
      /^\d+[、．.]/,
      /[:：]$/,
      /^(核心|关键|主要|重要|总结|概述|结论)/,
      /^(第一|第二|第三|最后)/
    ];

    return headerPatterns.some(pattern => pattern.test(text));
  }

  /**
   * 格式化单个总结部分
   * @param {string} title - 部分标题
   * @param {Array} points - 要点数组
   * @returns {string} 格式化的部分内容
   */
  formatSummarySection(title, points) {
    if (!points || points.length === 0) {
      return '';
    }

    let section = `### ${title}\n\n`;

    // 如果只有一个要点，直接使用
    if (points.length === 1) {
      section += `**${points[0]}**\n\n`;
    } else {
      // 多个要点，使用列表
      points.forEach((point, idx) => {
        section += `${idx + 1}. **${point}**\n\n`;
      });
    }

    return section;
  }

  /**
   * 格式化时长
   */
  formatDuration(seconds) {
    if (seconds < 60) {
      return `${seconds}秒`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}分${remainingSeconds}秒`;
  }

  /**
   * 从毫秒格式化时长
   * @param {number} milliseconds - 毫秒数
   * @returns {string} 格式化的时长字符串
   */
  formatDurationFromMs(milliseconds) {
    if (!milliseconds || milliseconds === 0) {
      return '0秒';
    }

    // 如果是很大的数字，可能是毫秒
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    if (minutes === 0) {
      return `${seconds}秒`;
    }
    return `${minutes}分${seconds}秒`;
  }

  /**
   * 格式化Unix时间戳为日期字符串
   * @param {number} unixTimestamp - Unix时间戳
   * @returns {string} 格式化的日期字符串
   */
  formatUnixTimestamp(unixTimestamp) {
    if (!unixTimestamp || unixTimestamp === 0) {
      return new Date().toISOString().slice(0, 10);
    }

    // 处理秒级和毫秒级时间戳
    const timestamp = unixTimestamp > 10000000000
      ? unixTimestamp // 毫秒级
      : unixTimestamp * 1000; // 秒级

    const date = new Date(timestamp);
    return date.toISOString().slice(0, 10);
  }

  /**
   * 格式化日期时间为简单的datetime格式
   * @param {Date} date - 日期对象
   * @returns {string} 格式化的日期时间字符串 YYYY-MM-DD HH:mm:ss
   */
  formatDateTime(date) {
    if (!date) {
      date = new Date();
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }

  /**
   * 保存到 Obsidian vault
   * @param {object} formattedData - 格式化数据
   * @param {string} customPath - 自定义保存路径（可选）
   * @returns {Promise<string>} 保存的文件路径
   */
  async save(formattedData, customPath = null) {
    const fs = require('fs');
    const path = require('path');
    const { ensureDir } = require('../utils/helpers');
    const fsPromises = fs.promises;

    let targetPath;

    if (customPath) {
      targetPath = customPath;
    } else if (this.config.vault_path && this.config.vault_path.trim()) {
      // 保存到用户配置的 Obsidian vault
      const vaultBase = this.config.vault_path;
      const subfolder = this.config.subfolder || '抖音内容';

      targetPath = path.join(vaultBase, subfolder);

      if (this.config.create_folders) {
        ensureDir(targetPath);
      }
    } else {
      // 使用新的paths.output配置，回退到默认路径
      const config = require('../config');
      const outputDir = config.get('paths.output', './temp/obsidian');
      targetPath = outputDir;
      ensureDir(targetPath);
    }

    const finalPath = path.join(targetPath, formattedData.filename + formattedData.extension);

    try {
      await fsPromises.writeFile(finalPath, formattedData.content, 'utf-8');
      console.log(`文件已保存到: ${finalPath}`);
      return finalPath;
    } catch (error) {
      throw new Error(`保存文件失败: ${error.message}`);
    }
  }

  /**
   * 创建简洁的时间戳分段格式
   * @param {Array} segments - Whisper 分段数据
   * @returns {string} 纯净的时间戳原文
   */
  formatTimestampSections(segments) {
    if (!segments || segments.length === 0) {
      return '无时间戳分段数据';
    }

    const { formatTimestamp } = require('../utils/helpers');

    return segments.map(segment => {
      let startTime = segment.start || segment.begin || 0;
      const text = segment.text || segment;

      // 如果时间值很大（>10000），可能是毫秒，需要转换为秒
      if (startTime > 10000) {
        startTime = startTime / 1000;
      }

      // 跳过无效的时间戳
      if (!startTime || startTime === 0 || isNaN(startTime)) {
        return text;
      }

      const timestamp = formatTimestamp(startTime);
      return `${timestamp} ${text}`;
    }).join('\n\n');
  }

  /**
   * 创建时间戳格式的转录内容
   * @param {string} transcript - 转录文本
   * @param {Array} segments - Whisper 分段数据（包含时间戳）
   * @returns {string} 带时间戳的格式化内容
   */
  formatWithTimestamps(transcript, segments = []) {
    if (!segments || segments.length === 0) {
      return transcript;
    }

    const { formatTimestamp } = require('../utils/helpers');

    return segments.map(segment => {
      const timestamp = formatTimestamp(segment.start);
      return `**${timestamp}** ${segment.text}`;
    }).join('\n\n');
  }

  /**
   * 创建语义分段的转录内容
   * @param {Array} segments - 分段内容数组
   * @returns {string} 分段格式的内容
   */
  formatSegmented(segments) {
    if (!segments || segments.length === 0) {
      return '';
    }

    return segments.map((segment, index) => {
      const title = segment.title || `段落 ${index + 1}`;
      const content = segment.content || segment;
      const links = segment.links && segment.links.length > 0
        ? `\n相关链接：${segment.links.map(link => `[[${link}]]`).join(', ')}`
        : '';

      return `### ${title}\n\n${content}${links}`;
    }).join('\n\n');
  }

  /**
   * 处理标题中的#标签，提取标签并清理标题
   * @param {string} title - 原始标题
   * @returns {object} {cleanedTitle: string, extractedTags: Array}
   */
  processTitleTags(title) {
    if (!title) {
      return { cleanedTitle: '', extractedTags: [] };
    }

    const extractedTags = [];
    let cleanedTitle = title;

    // 匹配 #标签 格式（中文和英文标签）
    const tagPattern = /#([a-zA-Z0-9_一-龥]+)/g;
    let match;

    while ((match = tagPattern.exec(title)) !== null) {
      const tag = match[1];
      if (!extractedTags.includes(tag)) {
        extractedTags.push(tag);
      }
    }

    // 移除所有#标签，但保留其他内容
    cleanedTitle = title.replace(tagPattern, '').trim();

    // 清理多余的空格和标点
    cleanedTitle = cleanedTitle.replace(/\s+/g, ' ').replace(/[,，、。！？]*$/, '');

    return {
      cleanedTitle: cleanedTitle || title, // 如果清理后为空，使用原标题
      extractedTags: extractedTags
    };
  }

  /**
   * 生成分类标签 - 基于内容分析和知识图谱
   * @param {object} videoInfo - 视频信息
   * @param {object} aiData - AI数据
   * @returns {Array} 分类标签数组
   */
  generateCategoryTags(videoInfo, aiData = {}) {
    const categoryTags = [];

    // 基于作者生成标签
    if (videoInfo.author) {
      categoryTags.push(`[[作者/${videoInfo.author}]]`);
    }

    // 基于AI分析的内容分类
    if (aiData.ai_tags && aiData.ai_tags.length > 0) {
      aiData.ai_tags.forEach(tag => {
        // 为标签创建分类链接
        categoryTags.push(`[[标签/${tag}]]`);
      });
    }

    // 基于内容主题的智能标签
    const contentKeywords = this.extractContentKeywords(videoInfo, aiData);
    contentKeywords.forEach(keyword => {
      categoryTags.push(`[[主题/${keyword}]]`);
    });

    return categoryTags;
  }

  /**
   * 提取内容关键词用于标签
   * @param {object} videoInfo - 视频信息
   * @param {object} aiData - AI数据
   * @returns {Array} 关键词数组
   */
  extractContentKeywords(videoInfo, aiData = {}) {
    const keywords = [];
    const title = videoInfo.title || '';
    const summary = aiData.ai_summary || '';

    // 简单的关键词提取逻辑
    const keywordPatterns = [
      /运营|推广|营销|流量/g,
      /教程|技巧|方法|经验/g,
      /创业|商业|职场|管理/g,
      /技术|开发|编程|算法/g,
      /生活|健康|美食|旅游/g
    ];

    keywordPatterns.forEach(pattern => {
      const matches = title.match(pattern) || summary.match(pattern);
      if (matches && matches.length > 0) {
        keywords.push(...matches);
      }
    });

    return [...new Set(keywords)]; // 去重
  }

  /**
   * 混合方式格式化内容 - 时间戳 + 语义分段
   * @param {Array} segments - Whisper分段数据
   * @param {object} options - 格式化选项
   * @returns {string} 混合格式的内容
   */
  formatMixedContent(segments, options = {}) {
    const { formatTimestamp } = require('../utils/helpers');
    const { semantic_segments } = options;

    // 如果有语义分段，使用语义分段 + 时间戳
    if (semantic_segments && semantic_segments.length > 0) {
      return semantic_segments.map((segment, index) => {
        const title = segment.title || `🎯 第${index + 1}部分`;
        const content = this.formatSegmentWithTimestamps(segment.segments || segment.content);
        const relatedLinks = segment.links && segment.links.length > 0
          ? `\n\n📎 **相关链接：** ${segment.links.map(link => `[[${link}]]`).join(' · ')}`
          : '';

        return `### ${title}\n\n${content}${relatedLinks}\n\n`;
      }).join('---\n\n');
    }

    // 否则使用原始时间戳分段
    return segments.map(segment => {
      const timestamp = formatTimestamp(segment.start);
      const text = segment.text || segment;
      return `**[🕐 ${timestamp}]** ${text}`;
    }).join('\n\n');
  }

  /**
   * 格式化段落及其时间戳
   * @param {Array} segmentParts - 段落部分
   * @returns {string} 格式化后的段落
   */
  formatSegmentWithTimestamps(segmentParts) {
    const { formatTimestamp } = require('../utils/helpers');

    if (!Array.isArray(segmentParts)) {
      return segmentParts; // 如果不是数组，直接返回
    }

    return segmentParts.map(part => {
      const timestamp = part.start ? formatTimestamp(part.start) : '';
      const text = part.text || part;
      return timestamp ? `**[🕐 ${timestamp}]** ${text}` : text;
    }).join('\n\n');
  }

  /**
   * 构建增强的标签系统 - 支持Obsidian知识图谱
   * @param {object} videoInfo - 视频信息
   * @param {object} options - 选项
   * @returns {string} 增强的标签字符串
   */
  buildEnhancedTags(videoInfo, options = {}) {
    const { ai_tags = [], ai_links = [] } = options;
    const author = videoInfo.author;

    let tags = [];

    // 作者标签（双链格式）
    if (author) {
      tags.push(`[[${author}]]`);
    }

    // 内容分类标签
    tags.push('#抖音内容');
    tags.push('#视频转录');

    // AI生成的主题标签
    ai_tags.forEach(tag => {
      tags.push(`[[${tag}]]`);
    });

    // 相关Wiki链接
    ai_links.forEach(link => {
      if (!link.startsWith('[[')) {
        tags.push(`[[${link}]]`);
      } else {
        tags.push(link);
      }
    });

    // 系统标签
    tags.push('#知识管理');
    tags.push('#内容提取');

    return tags.join(' · ');
  }

  /**
   * 格式化语义分段 - 完全符合参考格式
   * @param {Array} segments - Whisper分段数据
   * @param {object} options - 格式化选项
   * @returns {string} 语义分段格式的内容
   */
  formatSemanticSections(segments, options = {}) {
    const { formatTimestamp } = require('../utils/helpers');
    const { semantic_segments } = options;

    // 如果有语义分段，使用AI生成的标题
    if (semantic_segments && semantic_segments.length > 0) {
      return semantic_segments.map((segment, index) => {
        const title = segment.title || `🎯 第${index + 1}部分：${this.generateSectionTitle(segment)}`;
        const content = this.formatSegmentContent(segment.segments || segment.content);
        const relatedLinks = segment.links && segment.links.length > 0
          ? `\n📎 **相关链接：** ${segment.links.map(link => `[[${link}]]`).join(', ')}`
          : '';

        return `### ${title}\n\n${content}${relatedLinks}\n\n---\n\n`;
      }).join('');
    }

    // 否则基于内容自动分段并生成标题
    return this.formatAutoSections(segments, options);
  }

  /**
   * 格式化简单分段（用于没有时间戳的情况）
   * @param {string} transcript - 转录文本
   * @param {object} options - 格式化选项
   * @returns {string} 分段格式的内容
   */
  formatSimpleSections(transcript, options = {}) {
    // 基于句子和段落进行智能分段
    const sentences = transcript.split(/(?<=[。！？])/);
    const sections = [];
    let currentSection = '';
    let sentenceCount = 0;
    const sentencesPerSection = 4; // 每4句话形成一个段落

    sentences.forEach((sentence, index) => {
      const trimmed = sentence.trim();
      if (!trimmed) return;

      currentSection += trimmed;

      sentenceCount++;

      if (sentenceCount >= sentencesPerSection || index === sentences.length - 1) {
        sections.push(currentSection.trim());
        currentSection = '';
        sentenceCount = 0;
      }
    });

    // 为每个分段生成标题和格式
    return sections.map((section, index) => {
      const title = `🎯 第${index + 1}部分：${this.generateSectionTitle(section)}`;
      const aiTags = options.ai_tags || [];
      const relatedLinks = aiTags.length > 0
        ? `\n📎 **相关链接：** ${aiTags.slice(0, 2).map(tag => `[[${tag}]]`).join(', ')}`
        : '';

      return `### ${title}\n\n${section}${relatedLinks}\n\n---\n\n`;
    }).join('');
  }

  /**
   * 自动分段并生成标题
   * @param {Array} segments - Whisper分段数据
   * @param {object} options - 格式化选项
   * @returns {string} 自动分段格式的内容
   */
  formatAutoSections(segments, options = {}) {
    const { formatTimestamp } = require('../utils/helpers');
    const { ai_section_titles = [], ai_tags = [] } = options;

    // 将分段按时间组织，每3-5个分段形成一个语义段落
    const sections = [];
    let currentSection = [];
    const segmentGroupSize = 4; // 每4个时间戳分段合并为一个语义段落

    segments.forEach((segment, index) => {
      currentSection.push(segment);

      if (currentSection.length >= segmentGroupSize || index === segments.length - 1) {
        sections.push([...currentSection]);
        currentSection = [];
      }
    });

    // 为每个段落生成格式化输出
    return sections.map((sectionSegments, index) => {
      // 优先使用AI生成的标题，否则使用自动生成的标题
      const sectionTitle = ai_section_titles[index] || this.generateSectionTitle(sectionSegments);
      const title = `🎯 第${index + 1}部分：${sectionTitle}`;

      const content = sectionSegments.map(seg => {
        const timestamp = formatTimestamp(seg.start);
        return `**[🕐 ${timestamp}]** ${seg.text || seg}`;
      }).join('\n\n');

      const relatedLinks = ai_tags.length > 0
        ? `\n📎 **相关链接：** ${ai_tags.slice(0, 2).map(tag => `[[${tag}]]`).join(', ')}`
        : '';

      return `### ${title}\n\n${content}${relatedLinks}\n\n---\n\n`;
    }).join('');
  }

  /**
   * 生成分段标题（基于内容分析）
   * @param {string|Array} content - 段落内容
   * @returns {string} 生成的标题
   */
  generateSectionTitle(content) {
    // 如果是数组，合并文本
    const text = Array.isArray(content)
      ? content.map(c => c.text || c).join(' ')
      : content;

    // 提取关键词和主题作为标题
    const keywords = this.extractKeywords(text);
    if (keywords.length > 0) {
      return keywords.slice(0, 3).join('、');
    }

    // 如果无法提取关键词，使用通用标题
    return '内容段落';
  }

  /**
   * 提取关键词用于生成标题
   * @param {string} text - 文本内容
   * @returns {Array} 关键词数组
   */
  extractKeywords(text) {
    // 简单的关键词提取逻辑
    const keywords = [];

    // 提取常见主题词
    const topicPatterns = [
      /流量|推荐|算法/g,
      /数据|指标|分析/g,
      /内容|创作|视频/g,
      /运营|策略|优化/g,
      /用户|互动|留存/g,
      /增长|推广|营销/g,
      /产品|服务|体验/g,
      /技术|开发|系统/g
    ];

    topicPatterns.forEach(pattern => {
      const matches = text.match(pattern);
      if (matches && matches.length > 0) {
        keywords.push(...matches);
      }
    });

    // 去重并返回
    return [...new Set(keywords)];
  }

  /**
   * 格式化段落内容
   * @param {Array} segmentParts - 段落部分
   * @returns {string} 格式化后的段落
   */
  formatSegmentContent(segmentParts) {
    const { formatTimestamp } = require('../utils/helpers');

    if (!Array.isArray(segmentParts)) {
      return segmentParts; // 如果不是数组，直接返回
    }

    return segmentParts.map(part => {
      const timestamp = part.start ? formatTimestamp(part.start) : '';
      const text = part.text || part;
      return timestamp ? `**[🕐 ${timestamp}]** ${text}` : text;
    }).join('\n\n');
  }
}

module.exports = ObsidianFormatter;

module.exports = ObsidianFormatter;