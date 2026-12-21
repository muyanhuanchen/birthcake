/**
 * 纯前端 AES-256-GCM 照片保险箱解密器（Web Crypto API）。
 * 密钥仅存在于分享链接的 URL hash（`#gift=...&k=<key>`）中，不会发送到服务器；
 * 没有密钥时，GitHub 仓库与线上站点均无法还原任何照片或配文。
 */
import type { GalleryPhoto } from '../types';

interface VaultManifestItem {
  id: string;
  file: string;
  mime: string;
  caption?: string;
}

function fromBase64UrlToBytes(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 从当前 URL hash 解析加密相册密钥（格式：`#...&k=<base64url>` 或 `#k=<base64url>`） */
export function parseVaultKeyFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const match = hash.match(/(?:^#|&)k=([A-Za-z0-9\-_]+)/);
  return match ? match[1] : null;
}

async function decryptAesGcm(packed: ArrayBuffer, key: CryptoKey): Promise<ArrayBuffer> {
  if (packed.byteLength <= 28) {
    throw new Error('Invalid ciphertext');
  }
  const iv = new Uint8Array(packed, 0, 12);
  const ciphertext = new Uint8Array(packed, 12);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
}

/** 根据 URL 密钥解密 `./vault/` 中的全部照片并返回可直接渲染的 Blob URL 列表 */
export async function loadEncryptedVaultPhotos(keyBase64Url: string): Promise<GalleryPhoto[]> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return [];
  }

  try {
    const keyBytes = fromBase64UrlToBytes(keyBase64Url);
    if (keyBytes.byteLength !== 32) return [];

    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    const manifestRes = await fetch('./vault/manifest.enc');
    if (!manifestRes.ok) return [];
    const manifestPacked = await manifestRes.arrayBuffer();
    const manifestPlain = await decryptAesGcm(manifestPacked, cryptoKey);
    const items = JSON.parse(new TextDecoder().decode(manifestPlain)) as VaultManifestItem[];
    if (!Array.isArray(items) || items.length === 0) return [];

    const decrypted = await Promise.all(
      items.map(async (item): Promise<GalleryPhoto | null> => {
        try {
          const res = await fetch(`./vault/${item.file}`);
          if (!res.ok) return null;
          const packed = await res.arrayBuffer();
          const plain = await decryptAesGcm(packed, cryptoKey);
          const blob = new Blob([plain], { type: item.mime || 'image/png' });
          return {
            id: item.id,
            url: URL.createObjectURL(blob),
            caption: item.caption || '',
          };
        } catch {
          return null;
        }
      })
    );

    return decrypted.filter((p): p is GalleryPhoto => p !== null);
  } catch {
    return [];
  }
}
