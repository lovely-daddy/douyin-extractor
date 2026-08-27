/**
 * 视频下载适配器基类
 * 所有下载适配器都必须继承此基类
 */
class VideoDownloadAdapter {
  /**
   * 检查适配器是否可用
   * @returns {Promise<boolean>}
   */
  async isAvailable() {
    throw new Error('Must implement isAvailable()');
  }

  /**
   * 获取视频信息
   * @param {string} url - 视频URL或标识符
   * @returns {Promise<object>}
   */
  async getVideoInfo(url) {
    throw new Error('Must implement getVideoInfo()');
  }

  /**
   * 下载视频
   * @param {string} url - 视频URL或标识符
   * @param {string} outputPath - 输出文件路径
   * @param {Function} onProgress - 进度回调函数
   * @returns {Promise<object>}
   */
  async downloadVideo(url, outputPath, onProgress) {
    throw new Error('Must implement downloadVideo()');
  }

  /**
   * 获取适配器名称
   * @returns {string}
   */
  getName() {
    throw new Error('Must implement getName()');
  }

  /**
   * HTTP请求工具
   */
  async httpRequest(url, options = {}) {
    const https = require('https');
    const http = require('http');
    const { URL } = require('url');
    const zlib = require('zlib');

    // 请求延迟模拟（防止被识别为爬虫）
    if (this.config.requestDelay > 0) {
      const now = Date.now();
      const timeSinceLastRequest = now - this.lastRequestTime;
      if (timeSinceLastRequest < this.config.requestDelay) {
        const delayTime = this.config.requestDelay - timeSinceLastRequest;
        await new Promise(resolve => setTimeout(resolve, delayTime));
      }
      this.lastRequestTime = Date.now();
    }

    // 增强的默认请求头（模拟真实iPhone访问）
    const defaultHeaders = {
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      'Accept-Encoding': 'gzip, deflate, br',
      'Connection': 'keep-alive',
      'Referer': 'https://www.douyin.com/',
      'Upgrade-Insecure-Requests': '1',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'same-origin',
      'Cache-Control': 'max-age=0',
      'DNT': '1',
    };

    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const client = parsedUrl.protocol === 'https:' ? https : http;

      const opts = {
        method: options.method || 'GET',
        headers: { ...defaultHeaders, ...options.headers }
      };

      const req = client.request(url, opts, (res) => {
        // 处理重定向（保持完整的请求头）
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const redirectUrl = res.headers.location;
          // 更新Referer为当前URL
          const updatedOptions = {
            ...options,
            headers: {
              ...options.headers,
              'Referer': url
            }
          };
          this.httpRequest(redirectUrl, updatedOptions)
            .then(resolve)
            .catch(reject);
          return;
        }

        // 处理压缩内容
        const encoding = res.headers['content-encoding'];
        let chunks = [];

        res.on('data', chunk => chunks.push(chunk));

        res.on('end', () => {
          let buffer = Buffer.concat(chunks);

          // 根据压缩类型解压
          if (encoding === 'gzip') {
            try {
              buffer = zlib.gunzipSync(buffer);
            } catch (error) {
              console.error('Gzip解压失败:', error.message);
            }
          } else if (encoding === 'deflate') {
            try {
              buffer = zlib.inflateSync(buffer);
            } catch (error) {
              console.error('Deflate解压失败:', error.message);
            }
          } else if (encoding === 'br') {
            try {
              buffer = zlib.brotliDecompressSync(buffer);
            } catch (error) {
              console.error('Brotli解压失败:', error.message);
            }
          }

          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: buffer.toString('utf8'),
            url: url
          });
        });
      });

      req.on('error', reject);
      req.setTimeout(30000, () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });

      if (options.body) {
        req.write(options.body);
      }
      req.end();
    });
  }
}

/**
 * 直接解析适配器（douyin.js 方式）
 * 优先使用，无外部依赖
 * 借鉴TikTokDownloader的策略和API理解
 */
class DirectParseAdapter extends VideoDownloadAdapter {
  constructor(config = {}) {
    super();
    this.config = {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      maxRetries: 3,
      retryDelay: 2000,
      requestDelay: 1000, // 基础请求延迟（毫秒）
      enableCookie: true, // 是否启用Cookie管理
      cookieString: '', // Cookie字符串
      proxyUrl: '', // 代理URL
      adaptiveDelay: true, // 启用自适应延时
      ...config.direct_parser
    };
    this.lastRequestTime = 0; // 用于跟踪请求时间
    this.requestCount = 0; // 请求计数器
    this.failedRequests = 0; // 失败请求计数
    this.cookieJar = {}; // Cookie存储
  }

  async isAvailable() {
    return true; // 永远可用，无外部依赖
  }

  async getVideoInfo(shareText) {
    // 1. 检查是否直接给出 modal_id
    const modalIdMatch = shareText.match(/(?:modal_id[=:])?(\d{16,})/);
    if (modalIdMatch) {
      const modalId = modalIdMatch[1];
      return await this.getVideoInfoByModalId(modalId);
    }

    // 2. 从任意文字块中提取第一个 http(s) URL
    const urlMatch = shareText.match(/https?:\/\/[^\s]+/);
    if (!urlMatch) {
      throw new Error('未找到有效的分享链接');
    }
    let shareUrl = urlMatch[0];

    // 3. 清理 URL：去掉常见的结尾标点
    shareUrl = shareUrl.replace(/[\.,;!?，。！？]+$/g, '');

    // 4. 访问分享链接，获取重定向后的完整 URL
    const response1 = await this.httpRequest(shareUrl);
    const finalUrl = response1.url;

    // 5. 从最终 URL 中提取 video_id
    let videoIdMatch = finalUrl.match(/\/video\/(\d+)/) || finalUrl.match(/[?&]video_id=(\d+)/);
    if (!videoIdMatch) {
      throw new Error('无法从URL中提取视频ID');
    }
    const videoId = videoIdMatch[1];

    return await this.getVideoInfoByModalId(videoId);
  }

  async getVideoInfoByModalId(modalId) {
    // 访问 iesdouyin.com 页面
    const pageUrl = `https://www.iesdouyin.com/share/video/${modalId}/`;
    const response = await this.httpRequest(pageUrl);

    // 从 HTML 中提取 window._ROUTER_DATA
    const match = response.body.match(/window\._ROUTER_DATA\s*=\s*(.*?)<\/script>/);
    if (!match || !match[1]) {
      // 调试输出
      if (process.env.DEBUG) {
        console.error('HTML内容预览:', response.body.substring(0, 1000));
      }
      throw new Error('从HTML中解析视频信息失败');
    }

    try {
      const jsonData = JSON.parse(match[1].trim());
      const loaderData = jsonData.loaderData || jsonData;

      let videoData;
      if (loaderData['video_(id)/page']) {
        const videoPage = loaderData['video_(id)/page'];

        // 适配新旧API结构
        const videoInfo = videoPage.videoInfoRes || videoPage;

        // 检查视频是否可用
        if (videoInfo.status_code !== undefined && videoInfo.status_code !== 0) {
          throw new Error('视频不可用或已被删除');
        }

        // 检查item_list是否为空
        if (videoInfo.item_list && videoInfo.item_list.length > 0) {
          videoData = videoInfo.item_list[0];
        } else {
          // 新API可能直接在videoPage中包含视频信息
          if (videoInfo.aweme_id || videoInfo.itemId) {
            videoData = videoInfo;
          } else if (videoInfo.filter_list && videoInfo.filter_list.length > 0) {
            throw new Error(`视频不可用: ${videoInfo.filter_list[0].filter_reason}`);
          } else {
            throw new Error('视频信息不可用：无法找到视频数据');
          }
        }
      } else if (loaderData['note_(id)/page']) {
        const notePage = loaderData['note_(id)/page'];
        const noteInfo = notePage.videoInfoRes || notePage;

        if (noteInfo.item_list && noteInfo.item_list.length > 0) {
          videoData = noteInfo.item_list[0];
        } else if (noteInfo.aweme_id || noteInfo.itemId) {
          videoData = noteInfo;
        } else {
          throw new Error('笔记信息不可用');
        }
      }

      if (!videoData) {
        throw new Error('无法从JSON中解析视频信息');
      }

      const videoUrl = videoData.video?.play_addr?.url_list?.[0]?.replace('playwm', 'play') ||
                       videoData.video?.download_addr?.url_list?.[0];
      const desc = videoData.desc || `douyin_${modalId}`;

      return {
        url: videoUrl,
        title: desc.replace(/[\\/:*?"<>|]/g, '_'),
        video_id: modalId,
        author: videoData.author?.nickname || videoData.author?.unique_id || '',
        duration: videoData.video?.duration || 0,
        create_time: videoData.create_time || '',
        desc: desc
      };
    } catch (parseError) {
      // 在调试模式下显示详细错误
      if (process.env.DEBUG) {
        console.error('解析错误详情:', parseError.message);
        console.error('HTML内容预览:', response.body.substring(0, 1000));
        console.error('JSON数据预览:', match[1]?.substring(0, 500));
      }
      throw new Error('JSON解析失败: ' + parseError.message);
    }
  }

  async downloadVideo(shareText, outputPath, onProgress) {
    const videoInfo = await this.getVideoInfo(shareText);

    await this.downloadFile(videoInfo.url, outputPath, onProgress);

    return {
      ...videoInfo,
      localPath: outputPath,
      adapter: 'direct_parse'
    };
  }

  async downloadFile(url, filepath, showProgress = true) {
    return new Promise((resolve, reject) => {
      const https = require('https');
      const http = require('http');
      const fs = require('fs');

      const parsedUrl = new URL(url);
      const client = parsedUrl.protocol === 'https:' ? https : http;

      const req = client.get(url, { headers: { 'User-Agent': this.config.userAgent } }, (res) => {
        // 处理重定向
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          this.downloadFile(res.headers.location, filepath, showProgress)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }

        const totalSize = parseInt(res.headers['content-length'] || '0', 10);
        let downloaded = 0;

        const writer = fs.createWriteStream(filepath);

        res.on('data', (chunk) => {
          downloaded += chunk.length;
          if (showProgress && totalSize > 0) {
            const progress = (downloaded / totalSize * 100).toFixed(1);
            process.stdout.write(`\r下载进度: ${progress}%`);
          }
        });

        res.pipe(writer);

        writer.on('finish', () => {
          if (showProgress) console.log(`\n文件已保存: ${filepath}`);
          resolve(filepath);
        });

        writer.on('error', reject);
      });

      req.on('error', reject);
      req.setTimeout(120000, () => {
        req.destroy();
        reject(new Error('Download timeout'));
      });
    });
  }

  getName() {
    return 'direct_parse';
  }
}

/**
 * yt-dlp 适配器（备选方案）
 * 支持1000+网站，作为降级选项
 */
class YtdlpAdapter extends VideoDownloadAdapter {
  constructor(config = {}) {
    super();
    this.ytdlpPath = config.path || 'yt-dlp';
    this.args = config.args || [];
  }

  async isAvailable() {
    try {
      await this.execYtdlp('--version');
      return true;
    } catch (error) {
      return false;
    }
  }

  async getVideoInfo(url) {
    const jsonOutput = await this.execYtdlp('--dump-json', '--no-playlist', url);

    try {
      const info = JSON.parse(jsonOutput);

      return {
        video_id: info.id || info.webpage_url_id,
        title: info.title || '未知标题',
        author: info.uploader || '未知作者',
        duration: info.duration || 0,
        url: info.webpage_url || url,
        description: info.description || '',
        upload_date: info.upload_date || '',
        thumbnail: info.thumbnail || ''
      };
    } catch (parseError) {
      throw new Error('JSON解析失败: ' + parseError.message);
    }
  }

  async downloadVideo(url, outputPath, onProgress) {
    const args = [
      '-o', outputPath,
      '--no-warnings',
      '--no-playlist',
      ...this.args,
      url
    ];

    try {
      await this.execYtdlp(...args);

      return {
        localPath: outputPath,
        adapter: 'ytdlp'
      };
    } catch (error) {
      throw new Error(`yt-dlp 下载失败: ${error.message}`);
    }
  }

  async execYtdlp(...args) {
    const { spawnSync } = require('child_process');

    try {
      const result = spawnSync(this.ytdlpPath, args, {
        stdio: 'pipe',
        encoding: 'utf-8'
      });

      if (result.status !== 0) {
        throw new Error(`yt-dlp exited with code ${result.status}: ${result.stderr}`);
      }

      return result.stdout;
    } catch (error) {
      throw new Error(`执行 yt-dlp 失败: ${error.message}`);
    }
  }

  getName() {
    return 'ytdlp';
  }
}

/**
 * 混合下载管理器
 * 智能选择最佳下载方式
 */
class HybridDownloadManager {
  constructor(config = {}) {
    this.adapters = [];
    this.config = {
      direct_priority: true,
      ytdlp_fallback: true,
      ...config
    };

    this.initializeAdapters();
  }

  initializeAdapters() {
    // 直接解析适配器（优先）
    this.adapters.push(new DirectParseAdapter(this.config));

    // yt-dlp 适配器（备选）
    if (this.config.ytdlp_fallback && this.config.ytdlp) {
      this.adapters.push(new YtdlpAdapter(this.config.ytdlp));
    }
  }

  /**
   * 智能选择适配器并下载
   */
  async download(url, outputPath, options = {}) {
    const { forceAdapter = null, onProgress } = options;

    // 如果强制使用特定适配器
    if (forceAdapter) {
      const adapter = this.adapters.find(a => a.getName() === forceAdapter);
      if (!adapter) {
        throw new Error(`找不到适配器: ${forceAdapter}`);
      }
      return await adapter.downloadVideo(url, outputPath, onProgress);
    }

    // 尝试每个适配器，直到成功
    const errors = [];
    for (const adapter of this.adapters) {
      try {
        if (await adapter.isAvailable()) {
          console.log(`使用 ${adapter.getName()} 适配器下载...`);
          return await adapter.downloadVideo(url, outputPath, onProgress);
        }
      } catch (error) {
        errors.push({
          adapter: adapter.getName(),
          error: error.message
        });
        console.warn(`${adapter.getName()} 下载失败，尝试下一个适配器...`);
      }
    }

    // 所有适配器都失败
    throw new Error(`所有下载方式都失败了: ${JSON.stringify(errors, null, 2)}`);
  }

  /**
   * 获取可用适配器列表
   */
  async getAvailableAdapters() {
    const available = [];
    for (const adapter of this.adapters) {
      try {
        const isAvailable = await adapter.isAvailable();
        if (isAvailable) {
          available.push({
            name: adapter.getName(),
            available: true
          });
        }
      } catch (error) {
        // 跳过不可用的适配器
      }
    }
    return available;
  }

  /**
   * 获取视频信息（自动选择适配器）
   */
  async getVideoInfo(url) {
    const errors = [];
    for (const adapter of this.adapters) {
      try {
        if (await adapter.isAvailable()) {
          return await adapter.getVideoInfo(url);
        }
      } catch (error) {
        errors.push({
          adapter: adapter.getName(),
          error: error.message
        });
      }
    }
    throw new Error(`所有适配器都无法获取视频信息: ${JSON.stringify(errors, null, 2)}`);
  }
}

module.exports = {
  VideoDownloadAdapter,
  DirectParseAdapter,
  YtdlpAdapter,
  HybridDownloadManager
};