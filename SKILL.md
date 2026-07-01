---
name: douyin-extractor
description: 抖音视频转录工具，支持本地语音转文字和Markdown输出。extract()提取转录内容，format()生成Obsidian优化Markdown。支持视频下载、语音转写、内容提取、知识库整理。当用户提到：抖音视频、视频转文字、语音转写、内容提取、知识库整理、视频下载、视频转录时使用此skill。
args: <douyin_url> - 抖音视频链接或 modal_id
version: 1.0.0
---

# 🎥 douyin-extractor - 抖音视频转文本工具

> **专为知识库优化** | **零依赖** | **完全可移植** | **本地处理**

---

## ⚡ 30秒快速开始

### 1️⃣ 安装必需工具

**FFmpeg** (音频处理) + **Whisper** (语音识别)
```bash
# macOS
# Windows: 下载 ffmpeg + whisper.cpp
# Linux: sudo apt install ffmpeg
```

**配置路径**:
```bash
export FFMPEG_PATH="/usr/bin/ffmpeg"
export WHISPER_PATH="/usr/local/bin/whisper"
```

### 2️⃣ 验证安装

```bash
node src/cli.js check
```

### 3️⃣ 配置路径（可选）

**方案A：直接修改config.json（推荐）**
```json
{
  "paths": {
    "video": "D:/temp/video",
    "audio": "D:/temp/audio", 
    "transcript": "D:/temp/transcript",
    "output": "D:/temp/obsidian"
  }
}
```

**方案B：命令行参数（临时覆盖）**
```bash
node src/cli.js extract "链接" --output-path "./custom_output"
node src/cli.js extract "链接" --video-path "D:/temp/video" --audio-path "D:/temp/audio"
```

**方案C：环境变量**
```bash
export DOUYIN_OUTPUT_DIR="./outputs"
export OBSIDIAN_VAULT_PATH="$HOME/Documents/ObsidianVault"
```

### 4️⃣ 开始使用

```bash
# 处理视频
node src/cli.js extract "抖音视频链接"

# 获取信息
node src/cli.js info "抖音视频链接"
```

---

## 🎯 核心功能

✅ **智能下载** - 直接解析优先，yt-dlp备选  
✅ **本地转写** - Whisper-cli，零API费用  
✅ **知识库优化** - Obsidian原生支持，YAML + 双链  
✅ **完全可移植** - 零依赖，复制到任何环境可用  
✅ **双模式运行** - CLI工具 + OpenClaw Skill

---

## 🚀 使用方式

### 双阶段处理架构（推荐）

**🎯 支持LLM增强的内容生成工作流**

```javascript
// 第一阶段：提取转录内容
const extractResult = await douyin.extract("视频链接");

// 返回：转录文字 + AI请求模板
{
  success: true,
  sessionId: "session_1234567890_abc123",
  transcript: "完整的转录文字...",
  aiRequest: {
    tasks: {
      summary: { prompt: "..." },
      keypoints: { prompt: "..." },
      tags: { prompt: "..." },
      links: { prompt: "..." },
      section_titles: { prompt: "..." }
    }
  }
}

// LLM自动处理AI任务
const aiResults = {
  summary: "AI生成的摘要...",
  keypoints: ["要点1", "要点2"],
  tags: ["标签1", "标签2"],
  links: ["概念1", "概念2"],
  section_titles: ["标题1", "标题2"]
};

// 第二阶段：生成最终Markdown
const finalResult = await douyin.format(sessionId, aiResults);
```

### OpenClaw Skill 接口

```javascript
// 主要的双阶段接口
const extractResult = await douyin.extract("视频链接");
const finalResult = await douyin.format(sessionId, aiResults);

// 辅助方法
const info = await douyin.info("视频链接");
const status = await douyin.check();
```

### CLI 工具

```bash
# 主要命令
node src/cli.js extract "链接"    # 提取文本
node src/cli.js info "链接"       # 获取信息
node src/cli.js check             # 环境检查

# 常用选项
--format obsidian              # 输出格式
--obsidian-path "路径"         # Obsidian vault
--model small                  # Whisper 模型
--show-progress                # 显示进度
```

📥 **完整命令**: `references/cli-reference.md`

---

## 📨 输出格式

### Obsidian 格式（默认，推荐）

专为知识库优化，完整的 YAML frontmatter + 双向链接：

```markdown
---
source: 抖音
video_id: "7123456789012345678"
title: "视频标题"
author: "创作者"
tags: ["抖音转录", "[[创作者]]", "知识分享"]
related_wikis: [["相关Wiki1]], [["相关Wiki2]]]
category_tags: [["作者/创作者]], [["标签/主题]]"]
---

# 视频标题

**来源**：[抖音](URL) | **作者**：[[创作者]] | **时长**：185s

## 📋 内容摘要

{AI生成的精炼摘要}

## 📝 转写文稿

### 🎯 第1部分：AI生成的语义分段标题

**[🕐 00:00]** 转录内容第一段，带时间戳...

📎 **相关链接**：[[相关概念1]], [[相关Wiki]]

## 🎯 核心要点

1. **核心要点1**
2. **核心要点2**
```

📥 **详细格式**: `references/output-formats.md`

---

## 📝 基础转录功能

**核心功能：视频下载 → 语音转写 → Markdown输出**

### 主要工作流
```javascript
// 1. 提取视频并转录
const extractResult = await douyin.extract("视频链接");

// 返回结果
{
  success: true,
  sessionId: "session_1234567890_abc123",
  transcript: "完整的转录文字...",
  videoInfo: {...}
}

// 2. 生成Markdown文件
const finalResult = await douyin.format(sessionId);
```

### 输出内容
- 📝 **完整转录** - 带时间戳的原始转录文本
- 🏷️ **基础元数据** - 视频ID、标题、作者、时长等
- 🔗 **视频来源** - 原始链接和作者信息
- 📂 **知识库集成** - Obsidian优化格式

---

## ⚙️ 配置方式

### 优先级

```
环境变量 (最高)
    ↓
全局配置: ~/.douyin-extractor/config.json
    ↓
Skill配置: douyin-extractor/config.json
    ↓
自动检测
```

### 基础配置

```json
{
  "tools": {
    "ffmpeg_path": "/usr/bin/ffmpeg",
    "whisper_path": "/usr/local/bin/whisper",
    "auto_detect": true
  },
  "transcription": {
    "model": "small",
    "language": "zh"
  },
  "output": {
    "default_format": "obsidian",
    "obsidian": {
      "vault_path": "",
      "subfolder": "抖音内容"
    }
  }
}
```

### 环境变量

```bash
# 工具路径
export FFMPEG_PATH="/usr/bin/ffmpeg"
export WHISPER_PATH="/usr/local/bin/whisper"

# 输出路径
export DOUYIN_OUTPUT_DIR="./outputs"
export OBSIDIAN_VAULT_PATH="$HOME/Documents/ObsidianVault"
```

📥 **完整配置**: `references/configuration.md`

---

## 🎯 支持的输入格式

```javascript
// 完整链接
await douyin-extractor.extract("https://www.douyin.com/video/7123456789012345678");

// 短链接
await douyin-extractor.extract("https://v.douyin.com/xxxxx");

// 直接 modal_id
await douyin-extractor.extract("7123456789012345678");

// 从文本中提取链接
await douyin-extractor.extract("看看这个：https://www.douyin.com/video/7123456789012345678");
```

---

## ⚠️ 重要提示

### Whisper 参数格式

✅ **正确** - 单字母参数：
```bash
whisper -m ggml-small.bin -l zh audio.wav
```

❌ **错误** - 长格式参数：
```bash
whisper --model small --language zh audio.wav
```

### Windows 路径格式

✅ **正确**：
```json
"ffmpeg_path": "D:\\Software\\ffmpeg\\bin\\ffmpeg.exe"
```

❌ **错误**：
```json
"ffmpeg_path": "D:\Software\ffmpeg\bin\ffmpeg.exe"
```

---

## 🆘 常见问题

### 工具未找到
```bash
# 解决方案
export FFMPEG_PATH="你的FFmpeg路径"
export WHISPER_PATH="你的Whisper路径"
```

### Whisper 参数错误
```bash
# 使用单字母参数
whisper -m ggml-small.bin -l zh audio.wav
```

### 网络访问失败
```bash
# 使用 yt-dlp 备选方案
node src/cli.js extract "链接" --force-adapter ytdlp
```

📥 **详细故障排除**: `references/troubleshooting.md`

---

## 📚 详细文档

- **📋 环境配置** - `references/setup-guide.md`
- **⚙️ 完整配置** - `references/configuration.md`
- **🆘 故障排除** - `references/troubleshooting.md`
- **📨 输出格式** - `references/output-formats.md`
- **📊 CLI 命令** - `references/cli-reference.md`

---

## ✨ 特性总结

✅ **零依赖** - 无需 `npm install`，完全可移植  
✅ **智能下载** - 直接解析 + yt-dlp 双策略  
✅ **本地转写** - Whisper-cli，隐私安全  
✅ **知识库优化** - Obsidian 原生支持  
✅ **错误友好** - 详细提示和解决方案  
✅ **跨平台** - Windows/macOS/Linux  
✅ **灵活配置** - 环境变量 + 配置文件  
✅ **双模式** - CLI 工具 + OpenClaw Skill

---

**🎯 现在您拥有一个精简、高效、完全可移植的抖音视频转文本工具！**

**开始使用：**
1. 配置工具路径 → `references/setup-guide.md`
2. 运行环境检查 → `node src/cli.js check`
3. 开始提取视频 → `node src/cli.js extract "链接"`
4. 在OpenClaw中使用skill
5. 整理到知识库

**📚 详细文档：**
- 配置指南：`references/setup-guide.md`
- 故障排除：`references/troubleshooting.md`
- CLI参考：`references/cli-reference.md`
