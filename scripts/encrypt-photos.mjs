/**
 * 将本地 `图/` 目录中的私密照片用 AES-256-GCM 加密输出到 `public/vault/`。
 * - 原图目录 `图/` 保持在 .gitignore 中，永不上传 GitHub；
 * - `public/vault/` 中仅存放匿名化编号的密文（0.enc, 1.enc, ... 与 manifest.enc），
 *   文件名与配文也一并加密，没有 URL 中的密钥无法解密查看。
 *
 * 用法：npm run encrypt:photos
 * 可选复用旧密钥：node scripts/encrypt-photos.mjs --key=<base64url密钥>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const photosDir = path.join(root, '图');
const vaultDir = path.join(root, 'public', 'vault');

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function toBase64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

function encryptAesGcm(plainBuf, keyBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // [12-byte IV][ciphertext][16-byte authTag] —— 与浏览器 Web Crypto AES-GCM 格式完全兼容
  return Buffer.concat([iv, encrypted, authTag]);
}

if (!fs.existsSync(photosDir)) {
  console.error('[error] 未找到本地照片目录: 图/');
  process.exit(1);
}

const files = fs
  .readdirSync(photosDir)
  .filter((name) => IMAGE_EXTS.has(path.extname(name).toLowerCase()))
  .sort((a, b) => a.localeCompare(b, 'zh-CN'));

if (files.length === 0) {
  console.error('[error] 图/ 目录中没有找到图片文件');
  process.exit(1);
}

const keyArg = process.argv.find((a) => a.startsWith('--key='));
const keyBuf = keyArg ? fromBase64Url(keyArg.slice('--key='.length)) : crypto.randomBytes(32);
if (keyBuf.length !== 32) {
  console.error('[error] 密钥长度必须为 32 字节（AES-256）');
  process.exit(1);
}

// 清空旧密文目录后重新生成
fs.rmSync(vaultDir, { recursive: true, force: true });
fs.mkdirSync(vaultDir, { recursive: true });

function detectMime(buf, ext) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 4 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return MIME_BY_EXT[ext] || 'image/png';
}

const manifest = [];
for (let i = 0; i < files.length; i++) {
  const fileName = files[i];
  const ext = path.extname(fileName).toLowerCase();
  const caption = path.basename(fileName, ext);
  const plainBuf = fs.readFileSync(path.join(photosDir, fileName));
  const outName = `${i}.enc`;
  const cipherBuf = encryptAesGcm(plainBuf, keyBuf);
  fs.writeFileSync(path.join(vaultDir, outName), cipherBuf);
  manifest.push({
    id: `vault:${i}`,
    file: outName,
    mime: detectMime(plainBuf, ext),
    caption,
  });
  console.log(`encrypted [${i}] -> public/vault/${outName} (${(cipherBuf.length / 1024 / 1024).toFixed(2)} MB)`);
}

const manifestCipher = encryptAesGcm(Buffer.from(JSON.stringify(manifest), 'utf-8'), keyBuf);
fs.writeFileSync(path.join(vaultDir, 'manifest.enc'), manifestCipher);
console.log(`encrypted manifest -> public/vault/manifest.enc (${manifest.length} photos)`);
console.log(`VAULT_KEY=${toBase64Url(keyBuf)}`);
