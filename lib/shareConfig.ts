/**
 * 专属生日祝福配置与纯前端 URL 编解码工具（无需后端）
 * 通过 URL hash `#gift=<base64url>` 分享寿星昵称、岁数、生日日期、祝福信与署名。
 */

export interface BirthdayGiftConfig {
  name: string;
  age?: number;
  month?: number; // 1-12
  day?: number;   // 1-31
  letter?: string;
  from?: string;
}

export interface WishItem {
  id: string;
  text: string;
  createdAt: number;
}

const GIFT_STORAGE_KEY = 'bc_gift_config';
const LEGACY_PREFS_KEY = 'bc_birthday_prefs';
const WISHES_STORAGE_KEY = 'bc_wishes';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function sanitizeConfig(raw: any): BirthdayGiftConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 20) : '';
  const ageNum = typeof raw.age === 'number' && Number.isFinite(raw.age) ? Math.round(raw.age) : undefined;
  const age = ageNum && ageNum >= 1 && ageNum <= 999 ? ageNum : undefined;
  const monthNum = typeof raw.month === 'number' ? Math.round(raw.month) : undefined;
  const dayNum = typeof raw.day === 'number' ? Math.round(raw.day) : undefined;
  const month = monthNum && monthNum >= 1 && monthNum <= 12 ? monthNum : undefined;
  const day = month && dayNum && dayNum >= 1 && dayNum <= 31
    ? Math.min(new Date(2024, month, 0).getDate(), dayNum)
    : undefined;
  const letter = typeof raw.letter === 'string' ? raw.letter.trim().slice(0, 600) : undefined;
  const from = typeof raw.from === 'string' ? raw.from.trim().slice(0, 20) : undefined;

  if (!name && !age && !month && !letter && !from) return null;
  return { name, age, month, day, letter: letter || undefined, from: from || undefined };
}

/** 从当前 URL hash 读取分享配置（优先于本地存储） */
export function parseGiftFromUrl(): BirthdayGiftConfig | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const match = hash.match(/gift=([A-Za-z0-9\-_]+)/);
  if (!match) return null;
  try {
    const json = fromBase64Url(match[1]);
    return sanitizeConfig(JSON.parse(json));
  } catch {
    return null;
  }
}

/** 将专属生日配置编码为可直接分享的完整链接 */
export function buildShareUrl(config: BirthdayGiftConfig): string {
  const payload: Record<string, string | number> = {};
  if (config.name.trim()) payload.name = config.name.trim().slice(0, 20);
  if (config.age && config.age >= 1 && config.age <= 999) payload.age = Math.round(config.age);
  if (config.month && config.day) {
    payload.month = config.month;
    payload.day = config.day;
  }
  if (config.letter?.trim()) payload.letter = config.letter.trim().slice(0, 600);
  if (config.from?.trim()) payload.from = config.from.trim().slice(0, 20);

  const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
  if (Object.keys(payload).length === 0) return base;
  return `${base}#gift=${toBase64Url(JSON.stringify(payload))}`;
}

export function loadLocalGiftConfig(): BirthdayGiftConfig | null {
  try {
    const raw = localStorage.getItem(GIFT_STORAGE_KEY);
    if (raw) return sanitizeConfig(JSON.parse(raw));
    // 兼容旧版倒计时存储
    const legacy = localStorage.getItem(LEGACY_PREFS_KEY);
    if (legacy) return sanitizeConfig(JSON.parse(legacy));
    return null;
  } catch {
    return null;
  }
}

export function saveLocalGiftConfig(config: BirthdayGiftConfig | null): void {
  try {
    if (!config) {
      localStorage.removeItem(GIFT_STORAGE_KEY);
      localStorage.removeItem(LEGACY_PREFS_KEY);
    } else {
      localStorage.setItem(GIFT_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadWishes(): WishItem[] {
  try {
    const raw = localStorage.getItem(WISHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((w) => w && typeof w.id === 'string' && typeof w.text === 'string' && w.text.trim())
      .slice(-24);
  } catch {
    return [];
  }
}

export function saveWishes(wishes: WishItem[]): void {
  try {
    localStorage.setItem(WISHES_STORAGE_KEY, JSON.stringify(wishes.slice(-24)));
  } catch {
    // ignore storage errors
  }
}

export function formatOrdinalAge(age: number): string {
  const mod100 = age % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${age}th`;
  const mod10 = age % 10;
  if (mod10 === 1) return `${age}st`;
  if (mod10 === 2) return `${age}nd`;
  if (mod10 === 3) return `${age}rd`;
  return `${age}th`;
}
