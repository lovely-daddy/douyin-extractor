#!/usr/bin/env node

/**
 * douyin-extractor CLI 工具（无依赖版本）
 * 命令行接口入口文件
 */
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

// 检查命令是否可用（替代which模块）
function commandExists(command) {
  try {
    if (process.platform === 'win32') {
      execSync(`where ${command}`, { stdio: 'ignore' });
    } else {
      execSync(`which ${command}`, { stdio: 'ignore' });
    }
    return true;
  } catch (error) {
    return false;
  }
}

// 简单的参数解析
function parseArgs() {
  const args = process.argv.slice(2);
  const command = args[0] || 'help';
  const params = { _: [] };

  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      if (key.includes('=')) {
        const [k, v] = key.split('=');
        params[k] = v;
      } else if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
        params[key] = args[++i];
      } else {
        params[key] = true;
      }
    } else if (arg.startsWith('-')) {
      if (i + 1 < args.length && !args[i + 1].startsWith('-')) {
        params[arg.slice(1)] = args[++i];
      } else {
        params[arg.slice(1)] = true;
      }
    } else {
      params._.push(arg);
    }
  }

  return { command, params };
}

// 简单的日志函数
const log = {
  info: (msg) => console.log(`ℹ️  ${msg}`),
  success: (msg) => console.log(`✅ ${msg}`),
  error: (msg) => console.error(`❌ ${msg}`),
  warn: (msg) => console.log(`⚠️  ${msg}`),
  section: (msg) => console.log(`\n📋 ${msg}`),
  divider: () => console.log('─'.repeat(50))
};

// 主函数
async function main() {
  const { command, params } = parseArgs();

  try {
    switch (command) {
      case 'extract':
        await extractVideo(params);
        break;
      case 'info':
        await getVideoInfo(params);
        break;
      case 'check':
        await checkEnvironment();
        break;
      case 'help':
      default:
        showHelp();
        break;
    }
  } catch (error) {
    log.error(error.message);
    if (params.debug) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

// extract 命令
async function extractVideo(params) {
  const url = params._?.[0] || params.url;

  if (!url) {
    throw new Error('请提供视频链接: extract <链接>');
  }

  log.section('douyin-extractor - 抖音视频转文本工具');
  log.divider();

  // 动态导入处理器（避免依赖问题）
  const Processor = require('./core/processor');
  const config = require('./config');

  // 处理路径参数：如果提供了命令行路径参数，临时覆盖配置
  if (params['video-path']) {
    config.set('paths.video', params['video-path']);
  }
  if (params['audio-path']) {
    config.set('paths.audio', params['audio-path']);
  }
  if (params['transcript-path']) {
    config.set('paths.transcript', params['transcript-path']);
  }
  if (params['output-path']) {
    config.set('paths.output', params['output-path']);
  }

  const processor = new Processor({
    output_format: params.format || params.f || 'obsidian',
    keep_video: params['keep-video'] || false,
    keep_audio: params['keep-audio'] || false,
    temp_cleanup: params['no-cleanup'] ? false : true,
    obsidian_path: params['obsidian-path'] || params.o,
    ai_enabled: false  // CLI模式禁用自动AI，由LLM处理
  });

  log.info('开始处理视频...');

  const result = await processor.process(url, {
    show_progress: params['show-progress'] || params.verbose,
    force_adapter: params['force-adapter']
  });

  log.success('处理完成!');
  log.divider();

  console.log('\n📊 处理结果:');
  console.log(`  标题: ${result.video_info.title}`);
  console.log(`  作者: ${result.video_info.author}`);
  console.log(`  时长: ${result.video_info.duration}秒`);
  console.log(`  视频 ID: ${result.video_info.video_id}`);

  if (result.transcript) {
    const preview = result.transcript.substring(0, 200);
    console.log(`\n📝 转写预览: ${preview}...`);
  }

  if (result.saved_files && result.saved_files.length > 0) {
    console.log('\n💾 保存文件:');
    result.saved_files.forEach((file, index) => {
      console.log(`  ${index + 1}. ${file}`);
    });
  }

  console.log(`\n⏱️  处理耗时: ${result.processing_time || '未知'}`);

  // 如果有AI请求模板，显示给LLM处理
  if (result.ai_request) {
    console.log('\n🤖 AI增强请求已生成！');
    console.log('━'.repeat(60));
    console.log('请使用以下提示词为转录内容生成AI增强数据：');
    console.log('━'.repeat(60));

    // 显示AI任务概览
    const tasks = Object.keys(result.ai_request.tasks || {});
    console.log('\n📋 AI增强任务:');
    tasks.forEach((task, index) => {
      console.log(`  ${index + 1}. ${task}: 生成${result.ai_request.tasks[task].output_format}`);
    });

    // 显示完整的AI请求模板（供LLM处理）
    console.log('\n📝 完整AI请求模板：');
    console.log('━'.repeat(60));

    // 显示转录内容（前500字）
    if (result.transcript) {
      console.log('\n📜 转录内容（用于AI处理）:');
      console.log(result.transcript.substring(0, 500) + '...');
    }

    // 显示每个AI任务的具体提示词
    console.log('\n🎯 AI任务提示词:');
    tasks.forEach((task, index) => {
      const taskInfo = result.ai_request.tasks[task];
      console.log(`\n${index + 1}. ${task.toUpperCase()}:`);
      console.log('━'.repeat(40));
      console.log(taskInfo.prompt);
      console.log(`\n期望输出: ${taskInfo.output_format}`);
    });

    console.log('\n' + '━'.repeat(60));
    console.log('💡 使用方法：');
    console.log('1. 在OpenClaw环境中，LLM会自动处理这些AI任务');
    console.log('2. 或手动处理转录内容，然后调用format()方法生成最终文件');
    console.log('💡 处理完成后，使用AI结果调用format()方法生成增强的Markdown文件');
  }
}

// info 命令
async function getVideoInfo(params) {
  const url = params._?.[0] || params.url;

  if (!url) {
    throw new Error('请提供视频链接: info <链接>');
  }

  const Processor = require('./core/processor');
  const processor = new Processor();

  log.section('视频信息');
  log.divider();

  const videoInfo = await processor.getVideoInfo(url);

  console.log(`标题: ${videoInfo.title}`);
  console.log(`作者: ${videoInfo.author}`);
  console.log(`时长: ${videoInfo.duration}秒`);
  console.log(`视频 ID: ${videoInfo.video_id}`);
  console.log(`描述: ${videoInfo.desc || '无'}`);

  if (videoInfo.url) {
    console.log(`下载链接: ${videoInfo.url}`);
  }
}

// check 命令
async function checkEnvironment(params = {}) {
  log.section('环境检查');
  log.divider();

  console.log('📥 下载适配器:');
  console.log('  ✅ direct_parse (内置)');

  console.log('\n🎵 音频处理:');
  if (commandExists('ffmpeg')) {
    console.log('  ✅ FFmpeg 可用');
  } else {
    console.log('  ❌ FFmpeg 不可用');
  }

  console.log('\n🎤 语音识别:');
  if (commandExists('whisper')) {
    console.log('  ✅ Whisper 可用');
  } else {
    console.log('  ❌ Whisper 不可用');
  }

  console.log('\n💾 输出目录:');
  const outputDir = params.output || './outputs';
  if (fs.existsSync(outputDir)) {
    console.log(`  ✅ 输出目录可用: ${outputDir}`);
  } else {
    console.log(`  ⚠️  输出目录不存在: ${outputDir}`);
  }

  log.success('\n环境检查完成!');
}

// 显示帮助
function showHelp() {
  console.log(`
🎥 douyin-extractor - 抖音视频转文本工具 v1.0.8

用法:
  node cli.js extract <链接> [选项]     提取视频文本
  node cli.js info <链接>              获取视频信息
  node cli.js check                    检查环境配置
  node cli.js help                     显示帮助

选项:
  --format <格式>       输出格式 (obsidian, markdown) [默认: obsidian]

  路径配置 (命令行参数，临时覆盖config.json):
  --video-path <路径>      视频临时下载目录
  --audio-path <路径>      音频临时提取目录
  --transcript-path <路径>  转录文件输出目录
  --output-path <路径>     最终输出目录
  --obsidian-path <路径>   Obsidian vault 路径

  文件管理:
  --keep-video          保留视频文件
  --keep-audio          保留音频文件
  --no-cleanup          不清理临时文件

  其他选项:
  --show-progress       显示处理进度
  --verbose             详细输出
  --debug               调试模式

配置文件:
  默认配置文件: config.json
  可直接修改config.json中的paths配置永久设置路径
  命令行参数会临时覆盖config.json中的设置

示例:
  node cli.js extract "https://v.douyin.com/xxx"
  node cli.js extract "链接" --output-path "./custom_output"
  node cli.js extract "链接" --video-path "D:/temp/video" --audio-path "D:/temp/audio"
  node cli.js extract "链接" --obsidian-path "./vault"
  node cli.js info "链接"
  node cli.js check
  `);
}

// 运行
if (require.main === module) {
  main();
}

module.exports = { parseArgs, log };
