import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac']);

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
};

/** 清理音频文件名中常见下载站尾缀，让界面显示的曲名清爽美观 */
function formatAudioDisplayName(fileName: string): string {
  const raw = path.basename(fileName, path.extname(fileName));
  // 若含类似 "(..._爱给网_aigei_com" 的下载站后缀，保留前面干净的曲名
  const cleaned = raw
    .replace(/[\(（][^\)）]*(爱给网|aigei|网易云|酷狗|qq音乐)[^\)）]*[\)）]?/gi, '')
    .replace(/[_-]+(爱给网|aigei[_a-z]*)$/gi, '')
    .trim();
  return cleaned || raw;
}

/**
 * 本地私密资源插件：自动读取根目录 `图/` 与 `音乐/`。
 * 两个目录均已加入 .gitignore，不会上传至 GitHub；若目录不存在则优雅返回空列表。
 */
function localMediaPlugin(rootDir: string): Plugin {
  const photosDir = path.resolve(rootDir, '图');
  const audioDir = path.resolve(rootDir, '音乐');

  const scanLocalPhotos = () => {
    if (!fs.existsSync(photosDir)) return [];
    const files = fs
      .readdirSync(photosDir)
      .filter((name) => IMAGE_EXTS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));

    return files.map((fileName) => {
      const caption = path.basename(fileName, path.extname(fileName));
      return {
        id: `local:${fileName}`,
        fileName,
        url: `./local-photos/${encodeURIComponent(fileName)}`,
        caption,
      };
    });
  };

  const scanLocalAudio = () => {
    if (!fs.existsSync(audioDir)) return [];
    const files = fs
      .readdirSync(audioDir)
      .filter((name) => AUDIO_EXTS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));

    return files.map((fileName) => ({
      fileName,
      name: formatAudioDisplayName(fileName),
      url: `./local-audio/${encodeURIComponent(fileName)}`,
    }));
  };

  const streamFileWithRange = (
    req: import('http').IncomingMessage,
    res: import('http').ServerResponse,
    fullPath: string
  ) => {
    const stat = fs.statSync(fullPath);
    const total = stat.size;
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const match = range.match(/bytes=(\d*)-(\d*)/);
      const start = match && match[1] ? parseInt(match[1], 10) : 0;
      const end = match && match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
      if (start >= total || start > end) {
        res.statusCode = 416;
        res.setHeader('Content-Range', `bytes */${total}`);
        res.end();
        return;
      }
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', String(end - start + 1));
      res.setHeader('Content-Type', contentType);
      fs.createReadStream(fullPath, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', String(total));
    res.setHeader('Content-Type', contentType);
    fs.createReadStream(fullPath).pipe(res);
  };

  return {
    name: 'local-media-plugin',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url || '').split('?')[0];

        // 1. 本地照片接口
        if (rawUrl === '/local-photos/manifest.json') {
          const list = scanLocalPhotos().map(({ id, url, caption }) => ({ id, url, caption }));
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(JSON.stringify(list));
          return;
        }
        if (rawUrl.startsWith('/local-photos/')) {
          const encodedName = rawUrl.slice('/local-photos/'.length);
          let fileName = '';
          try {
            fileName = decodeURIComponent(encodedName);
          } catch {
            res.statusCode = 400;
            res.end('Bad Request');
            return;
          }
          const safeName = path.basename(fileName);
          const fullPath = path.join(photosDir, safeName);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            streamFileWithRange(req, res, fullPath);
            return;
          }
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }

        // 2. 本地背景音乐接口
        if (rawUrl === '/local-audio/manifest.json') {
          const list = scanLocalAudio().map(({ name, url }) => ({ name, url }));
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(JSON.stringify(list));
          return;
        }
        if (rawUrl.startsWith('/local-audio/')) {
          const encodedName = rawUrl.slice('/local-audio/'.length);
          let fileName = '';
          try {
            fileName = decodeURIComponent(encodedName);
          } catch {
            res.statusCode = 400;
            res.end('Bad Request');
            return;
          }
          const safeName = path.basename(fileName);
          const fullPath = path.join(audioDir, safeName);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            streamFileWithRange(req, res, fullPath);
            return;
          }
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }

        next();
      });
    },
    writeBundle(options) {
      const outDir = options.dir || path.resolve(rootDir, 'dist');

      // 打包本地照片清单与图片（dist/ 已在 .gitignore 中）
      const targetPhotoDir = path.join(outDir, 'local-photos');
      const photoItems = scanLocalPhotos();
      fs.mkdirSync(targetPhotoDir, { recursive: true });
      for (const item of photoItems) {
        const src = path.join(photosDir, item.fileName);
        const dest = path.join(targetPhotoDir, item.fileName);
        if (fs.existsSync(src)) fs.copyFileSync(src, dest);
      }
      fs.writeFileSync(
        path.join(targetPhotoDir, 'manifest.json'),
        JSON.stringify(photoItems.map(({ id, url, caption }) => ({ id, url, caption })), null, 2),
        'utf-8'
      );

      // 打包本地背景音乐清单与音频
      const targetAudioDir = path.join(outDir, 'local-audio');
      const audioItems = scanLocalAudio();
      fs.mkdirSync(targetAudioDir, { recursive: true });
      for (const item of audioItems) {
        const src = path.join(audioDir, item.fileName);
        const dest = path.join(targetAudioDir, item.fileName);
        if (fs.existsSync(src)) fs.copyFileSync(src, dest);
      }
      fs.writeFileSync(
        path.join(targetAudioDir, 'manifest.json'),
        JSON.stringify(audioItems.map(({ name, url }) => ({ name, url })), null, 2),
        'utf-8'
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    // 相对路径，便于部署到 GitHub Pages 等子路径
    base: './',
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [react(), tailwindcss(), localMediaPlugin(__dirname)],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
