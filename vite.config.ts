import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

/**
 * 本地私密照片插件：自动读取根目录 `图/` 中的图片并以文件名作为拍立得默认配文。
 * `图/` 已加入 .gitignore，不会上传至 GitHub；若目录不存在则优雅返回空列表。
 */
function localPhotosPlugin(rootDir: string): Plugin {
  const photosDir = path.resolve(rootDir, '图');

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

  return {
    name: 'local-photos-plugin',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url || '').split('?')[0];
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
          // 防止路径穿越，仅允许直接读取 `图/` 下的文件
          const safeName = path.basename(fileName);
          const fullPath = path.join(photosDir, safeName);
          if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
            const ext = path.extname(safeName).toLowerCase();
            res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
            fs.createReadStream(fullPath).pipe(res);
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
      const targetDir = path.join(outDir, 'local-photos');
      const items = scanLocalPhotos();
      fs.mkdirSync(targetDir, { recursive: true });
      for (const item of items) {
        const src = path.join(photosDir, item.fileName);
        const dest = path.join(targetDir, item.fileName);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
        }
      }
      const manifest = items.map(({ id, url, caption }) => ({ id, url, caption }));
      fs.writeFileSync(
        path.join(targetDir, 'manifest.json'),
        JSON.stringify(manifest, null, 2),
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
    plugins: [react(), tailwindcss(), localPhotosPlugin(__dirname)],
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
