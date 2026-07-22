---
name: douyin-extractor
description: 抖音视频转文本工具，支持本地语音转文字和Markdown输出。extract()提取转录内容，format()生成Obsidian优化Markdown。**重要**：此Skill包含Agent原生应用架构，extract()返回raw_content_for_llm结构化字段，Agent应基于此字段进行智能优化生成二次版本。当用户提到：抖音视频、视频转文字、语音转写、内容提取、知识库整理、视频下载、AI优化、内容润色时使用此skill。
args: <douyin_url> - 抖音视频链接或 modal_id
version: 1.0.0
---

# 🎥 douyin-extractor - 抖音视频转文本工具

> **专为知识库优化** | **零依赖** | **完全可移植** | **本地处理**

## ⚡ 快速开始

### 1️⃣ 安装工具
```bash
# Windows: 下载 ffmpeg + whisper.cpp
# macOS: brew install ffmpeg whisper-cpp  
# Linux: sudo apt install ffmpeg
```

### 2️⃣ 配置工具路径
**修改config.json：**
```json
{
  "paths": {
    "output_root": "./outputs",
    "auto_create": true
  },
  "tools": {
    "ffmpeg_path": "",
    "whisper_path": "",
    "whisper_model_dir": "",
    "ytdlp_path": "",
    "auto_detect": true
  }
}
```

**或设置环境变量：**
```bash
export FFMPEG_PATH="/usr/bin/ffmpeg"
export WHISPER_PATH="/usr/local/bin/whisper"
```

### 3️⃣ 开始使用
```bash
node src/cli.js check              # 环境检查
node src/cli.js extract "链接"     # 提取转录
node src/cli.js info "链接"        # 获取信息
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

### CLI 工具
```bash
node src/cli.js extract "链接"    # 提取转录
node src/cli.js info "链接"       # 获取信息  
node src/cli.js check             # 环境检查
```

### Skill 接口
```javascript
// 提取视频转录
const result = await douyin.extract("视频链接");

// 生成Markdown文件
const finalResult = await douyin.format(result.sessionId);

// 辅助方法
await douyin.info("视频链接")     // 获取视频信息
await douyin.check()              // 环境检查
```

---

## 📨 输出格式

### Obsidian 格式（默认）
```markdown
---
source: 抖音
video_id: "7123456789012345678"
title: "视频标题"
author: "创作者"
tags: ["抖音转录", "[[创作者]]"]
---

# 视频标题

**来源**：[抖音](URL) | **作者**：[[创作者]] | **时长**：185s

## 📝 转写文稿

### [00:00] 第一段内容
转录文本内容，带时间戳...

### [00:45] 第二段内容
转录文本内容继续...
```

### 文件组织
```
outputs/
├── [2026-07-14]_dy_视频标题_7656434959373565120/
│   ├── 7656434959373565120.mp4    # 视频
│   ├── 7656434959373565120.wav    # 音频
│   ├── 7656434959373565120.txt    # 转录
│   ├── 视频标题.md                # Markdown
│   └── 视频标题_optimized.md      # Agent优化版本
```

### 文件命名规则

**任务文件夹**：`[YYYY-MM-DD]_dy_title_video_id`
- `[日期]` 方括号中的日期便于识别和排序
- `dy` 表示抖音（douyin）
- 包含视频标题便于浏览
- video_id确保唯一性

**Markdown文件**：`title.md`
- 直接使用清理后的视频标题
- 简洁易读，便于知识管理
- 优化版本：`title_optimized.md`

**内部文件**：`video_id.ext`
- 使用video_id作为文件名
- 避免重复日期和标题信息
- 支持格式：`.mp4`, `.wav`, `.txt`, `.srt`, `.json`

---

## ⚙️ 配置方式

### 配置文件 (config.json)
```json
{
  "paths": {
    "output_root": "./outputs",
    "auto_create": true
  },
  "tools": {
    "ffmpeg_path": "",
    "whisper_path": "",
    "whisper_model_dir": "",
    "ytdlp_path": "",
    "auto_detect": true
  },
  "transcription": {
    "model": "medium",
    "language": "zh",
    "keep_timestamps": true,
    "semantic_segment": true
  },
  "audio": {
    "sample_rate": 16000,
    "channels": 1
  },
  "output": {
    "default_format": "obsidian",
    "obsidian": {
      "subfolder": "抖音内容",
      "create_folders": true,
      "keep_original_title": true,
      "keep_timestamps": true
    }
  },
  "file_management": {
    "temp_cleanup": true,
    "keep_video": false,
    "keep_audio": false
  }
}
```

### 环境变量
```bash
# 工具路径
export FFMPEG_PATH="/usr/bin/ffmpeg"
export WHISPER_PATH="/usr/local/bin/whisper"
export YT_DLP_PATH="/usr/local/bin/yt-dlp"

# 输出路径
export DOUYIN_OUTPUT_DIR="./outputs"
export DOUYIN_TEMP_DIR="./temp"

# Obsidian配置
export OBSIDIAN_VAULT_PATH="$HOME/Documents/ObsidianVault"
```

---

## 🎯 支持的输入格式

```javascript
// 完整链接、短链接、modal_id或包含链接的文本
await douyin.extract("抖音视频链接或ID");
```

---

## ⚠️ 重要提示

### Whisper 参数格式
✅ **正确**：`whisper -m ggml-medium.bin -l zh audio.wav`
❌ **错误**：`whisper --model medium --language zh audio.wav`

### Windows 路径格式
✅ **正确**：`"ffmpeg_path": "D:\\\\Software\\\\ffmpeg\\\\bin\\\\ffmpeg.exe"`
❌ **错误**：`"ffmpeg_path": "D:\\Software\\ffmpeg\\bin\\ffmpeg.exe"`

---

## 📚 快速参考

### 核心方法
- `extract(url)` - 提取视频转录内容
- `format(sessionId)` - 生成Markdown文件
- `info(url)` - 获取视频信息
- `check()` - 环境检查

### 主要命令
```bash
node src/cli.js extract "链接"    # 提取转录
node src/cli.js info "链接"       # 获取信息
node src/cli.js check             # 环境检查
```

### 输出文件
- **.mp4** - 视频文件（可选保留）
- **.wav** - 音频文件（可选保留）
- **.txt** - 纯文本转录
- **.md** - Obsidian格式Markdown
- **.json** - 视频元数据

---

**🎯 现在您拥有一个精简、高效、完全可移植的抖音视频转文本工具！**

**开始使用：**
1. 配置工具路径 → 修改config.json或设置环境变量
2. 运行环境检查 → `node src/cli.js check`
3. 开始提取视频 → `node src/cli.js extract "链接"`

---

## 🤖 Agent联动与二次加工行为规范 (Post-Processing Protocol)

### 架构说明
此Skill采用Agent原生应用架构：
- **Skill职责（skill.js）**：提供结构化的原始数据（通过raw_content_for_llm字段）
- **Agent职责（你）**：基于自己的智能能力进行文本优化和二次加工

### 数据结构说明
`raw_content_for_llm` 字段包含以下结构化数据：

#### 1. full_text
完整的whisper转录文本（原始、未经处理）

#### 2. video_info
视频上下文信息，帮助理解主题和风格：
- **title**: 视频标题（帮助理解内容主题）
- **author**: 创作者（帮助了解内容风格）
- **duration**: 视频时长（毫秒）
- **url**: 原始视频链接

#### 3. segments
时间戳分段数据数组，每个分段包含：
- **start**: 开始时间（秒）
- **end**: 结束时间（秒）
- **text**: 该时间段的文本内容

#### 4. statistics
文本统计信息，帮助判断优化策略：
- **word_count**: 字数统计
- **segment_count**: 分段数量
- **duration_seconds**: 视频时长（秒）
- **text_length**: 文本长度

### Agent执行任务（可选但推荐）

如果 `raw_content_for_llm` 字段存在且不为null，执行以下任务：

#### 1. 理解上下文
基于结构化数据分析内容：
- 通过video_info.title理解视频主题
- 通过video_info.author了解创作者风格
- 通过statistics判断内容规模和复杂度

#### 2. 智能优化处理
使用你的文本处理能力，基于上下文进行优化：

**基础优化（必须执行）：**
- 修正明显的语音 or OCR识别错误
- 去除填充词和口语化表达
- 优化句子结构，提升可读性
- 保持原意不变

**上下文感知优化（推荐执行）：**
- 根据视频主题调整优化策略（技术教程 vs 生活分享）
- 根据作者风格调整语言风格（专业严谨 vs 轻松幽默）
- 根据内容长度决定优化深度（短视频简洁化 vs 长视频结构化）

**可选增强：**
- 生成内容摘要
- 提炼关键要点列表
- 进行语义分段
- 识别并高亮重要概念
- 基于segments保留时间结构信息

#### 3. 生成优化文件
在原始Markdown文件同级目录创建优化版本：

**文件命名**：`{标题}_optimized.md`
**示例**：如果原文件是`如何学习Python.md`，优化文件为`如何学习Python_optimized.md`

**文件内容要求**：
```markdown
---
与原始文件相同的YAML Front Matter
---

# {原标题} (优化版)

**来源**：[抖音]({URL}) | **作者**：[[{AUTHOR}]] | **时长**：{DURATION}

## 📝 优化后的转录内容

[这里是Agent基于上下文优化后的文本，保持原意但提升可读性]

---
*本文件由Agent基于原始转录智能优化生成*
```

#### 4. 向用户汇报
在完成双流输出后，向用户汇报：
```
✅ 原始转录：./outputs/[2026-07-14]_dy_视频标题_7656434959373565120/视频标题.md
✨ 优化版本：./outputs/[2026-07-14]_dy_视频标题_7656434959373565120/视频标题_optimized.md
```

### 处理质量标准

#### 准确性标准
- 保持原意不变，不得改变核心内容
- 只修正明显的错误，不做过度解读
- 保留所有关键信息

#### 可读性标准
- 结构清晰，逻辑连贯
- 根据主题调整风格（技术类保持准确，生活类增加趣味）
- 适合知识管理和长期保存

#### 规范性标准
- 符合Markdown语法规范
- 符合Obsidian双链格式
- YAML Front Matter格式正确

### 推荐工作流程

1. 调用 `extract(url)` 获取结构化数据
2. 检查 `raw_content_for_llm` 是否存在
3. 基于 video_info 理解内容上下文
4. 基于 segments 和 full_text 进行分段优化
5. 基于 statistics 调整优化策略
6. 在任务文件夹中创建 `{标题}_optimized.md` 文件
7. 向用户汇报双流输出结果

---
**注意**：这些是建议策略，Agent应根据具体情况灵活调整。