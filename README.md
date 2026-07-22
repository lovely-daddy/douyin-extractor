# 🎥 douyin-extractor

> **抖音视频转文本工具** - 专为知识库优化

一个零依赖、完全可移植的抖音视频转文本工具，支持本地语音转写和Markdown输出。

## ✨ 特性

- ✅ **智能下载** - 直接解析优先，yt-dlp备选
- ✅ **本地转写** - Whisper-cli，零API费用
- ✅ **知识库优化** - Obsidian原生支持，YAML + 双链
- ✅ **任务文件组织** - 每个视频独立文件夹，统一命名
- ✅ **完全可移植** - 零依赖，复制到任何环境可用
- ✅ **双模式运行** - CLI工具 + OpenClaw Skill

## 🚀 快速开始

### 环境要求

- Node.js >= 14.0.0
- FFmpeg (音频处理)
- Whisper-cli (语音识别)

### 安装

1. **克隆项目**
```bash
git clone https://github.com/lovely-daddy/douyin-extractor.git
cd douyin-extractor
```

2. **安装工具**

**Windows:**
- 下载 [FFmpeg](https://ffmpeg.org/download.html)
- 下载 [Whisper.cpp](https://github.com/ggerganov/whisper.cpp)

**macOS:**
```bash
brew install ffmpeg whisper-cpp
```

**Linux:**
```bash
sudo apt install ffmpeg
# 从源码编译whisper.cpp
```

3. **配置工具路径**

编辑 `config.json`:
```json
{
  "tools": {
    "ffmpeg_path": "/usr/bin/ffmpeg",
    "whisper_path": "/usr/local/bin/whisper",
    "whisper_model_dir": "",
    "auto_detect": true
  }
}
```

### 基础使用

```bash
# 检查环境
node src/cli.js check

# 获取视频信息
node src/cli.js info "抖音视频链接"

# 提取视频文本
node src/cli.js extract "抖音视频链接"
```

## 📁 文件组织

新的任务文件组织系统：
```
outputs/
├── [2026-07-14]_dy_如何学习Python_7656434959373565120/
│   ├── 7656434959373565120.mp4           # 视频
│   ├── 7656434959373565120.wav           # 音频
│   ├── 7656434959373565120.txt           # 转录
│   ├── 7656434959373565120.srt           # 字幕
│   ├── 7656434959373565120.json          # 元数据
│   ├── 如何学习Python.md                 # Markdown
│   └── 如何学习Python_optimized.md       # Agent优化版本
```

### 文件命名规则

**任务文件夹**：`[YYYY-MM-DD]_dy_title_video_id`
- 方括号中的日期便于识别和排序
- `dy` 表示抖音（douyin）
- 包含视频标题便于浏览
- video_id确保唯一性

**Markdown文件**：`title.md`
- 直接使用视频标题
- 简洁易读，便于知识管理
- 优化版本：`title_optimized.md`

**内部文件**：`video_id.ext`
- 使用video_id作为文件名
- 避免重复日期和标题信息
- 支持格式：`.mp4`, `.wav`, `.txt`, `.srt`, `.json`

## 📝 使用说明

### 基础使用流程

```javascript
// 1. 提取视频并转录
const result = await douyin.extract("抖音视频链接");

// 2. 生成Markdown文件
const finalResult = await douyin.format(result.sessionId);
```

### 命令行使用

```bash
# 直接提取视频内容
node src/cli.js extract "抖音视频链接"

# 获取视频信息
node src/cli.js info "抖音视频链接"
```

## 📋 配置选项

### 命令行参数

```bash
# 基础命令
node src/cli.js extract "链接" --show-progress
node src/cli.js extract "链接" --keep-video --keep-audio

# 路径配置（临时覆盖）
node src/cli.js extract "链接" --output-path "./custom_output"
node src/cli.js extract "链接" --video-path "D:/temp/video"
```

### 配置文件

主要配置文件：`config.json`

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
  },
  "download": {
    "direct_priority": true,
    "ytdlp_fallback": true,
    "direct_parser": {
      "user_agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/121.0.2277.107 Version/17.0 Mobile/15E148 Safari/604.1"
    },
    "ytdlp": {
      "enabled": true,
      "path": "",
      "args": ["--no-warnings"]
    }
  }
}
```

## 📤 输出格式

### Obsidian格式（默认）

支持完整的Obsidian知识库集成：

```markdown
---
source: 抖音
video_id: "7123456789012345678"
title: "视频标题"
author: "创作者"
tags: ["抖音转录", "[[创作者]]", "知识分享"]
---

# 视频标题

**来源**：[抖音](URL) | **作者**：[[创作者]] | **时长**：185s

## 📝 转写文稿

### [00:00] 第一段内容

转录文本内容...

### [00:45] 第二段内容

转录文本内容...
```

## 🔧 开发

### 项目结构

```
douyin-extractor/
├── src/
│   ├── cli.js           # CLI工具入口
│   ├── skill.js         # OpenClaw Skill入口
│   ├── config.js        # 配置管理
│   ├── core/
│   │   ├── processor.js      # 核心处理流程
│   │   ├── adapters.js      # 下载适配器
│   │   ├── transcriber.js   # 语音转写
│   │   └── fileManager.js   # 文件管理
│   ├── output/
│   │   └── obsidian.js       # Obsidian格式化
│   └── utils/
│       └── helpers.js        # 工具函数
├── config.json            # 配置文件
├── package.json
└── README.md
```

### 技术栈

- **运行时**: Node.js (无外部依赖)
- **音频处理**: FFmpeg
- **语音识别**: Whisper-cli
- **输出格式**: Markdown (Obsidian优化)

## 📄 许可证

MIT-0

## 🤝 贡献

欢迎提交Issue和Pull Request！

## 📧 联系

如有问题或建议，请通过GitHub Issues联系。

---

**注意**: 本工具仅供个人学习和研究使用，请遵守相关平台的服务条款。
