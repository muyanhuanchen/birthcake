export const PARTICLE_COUNT = 44000;
export const PARTICLE_SIZE = 0.062;
export const CAMERA_FOV = 45;

export interface CakeTierSpec {
  radius: number;
  yBottom: number;
  yTop: number;
  weight: number;
}

/** 三层生日蛋糕的统一几何尺寸（供粒子、装饰、灯带与底座共享） */
export const CAKE_TIERS: CakeTierSpec[] = [
  { radius: 5.4, yBottom: -5.2, yTop: -1.8, weight: 0.48 }, // 底层
  { radius: 3.8, yBottom: -1.8, yTop: 1.0, weight: 0.32 },  // 中层
  { radius: 2.35, yBottom: 1.0, yTop: 3.1, weight: 0.20 },  // 顶层
];

export const CAKE_BASE_Y = CAKE_TIERS[0].yBottom;
export const CAKE_TOP_Y = CAKE_TIERS[CAKE_TIERS.length - 1].yTop;
export const CAKE_BASE_RADIUS = CAKE_TIERS[0].radius;

/** 顶层蜡烛排布（1根中心主烛 + 6根环绕蜡烛） */
export const CANDLE_SPECS = [
  { x: 0, z: 0, height: 2.35, color: '#fff3df', stripe: '#ff7aa2' },
  ...Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const r = 1.38;
    return {
      x: Math.cos(angle) * r,
      z: Math.sin(angle) * r,
      height: 1.85 + (i % 2) * 0.2,
      color: i % 2 === 0 ? '#ffd6e2' : '#fff4e2',
      stripe: i % 2 === 0 ? '#ffd89b' : '#ff7aa2',
    };
  }),
];

/** 香槟金 + 奶油莓果粉（夜空星光基底） */
export const COLOR_PALETTE = {
  primary: '#ffd89b',   // 香槟暖金
  secondary: '#ff7aa2', // 莓果樱花粉
  accent: '#fff7ee',    // 丝滑奶油白
  rose: '#ffb6c9',      // 柔和玫瑰粉
  bg: '#0c0814'         // 丝绒暗夜紫蓝
};

// 生成默认蛇年烫金「幸运签 · 生日祝福卡」Data URI（纯前端 UTF-8 SVG，不依赖外网）
interface LuckyCharmSpec {
  no: string;
  title: string;
  line1: string;
  line2: string;
  bg1: string;
  bg2: string;
  glow: string;
  gold: string;
  accent: string;
  emblem: string;
}

const generateLuckyCharmCard = (spec: LuckyCharmSpec) => {
  const { no, title, line1, line2, bg1, bg2, glow, gold, accent, emblem } = spec;
  const svg = `<svg width="520" height="520" viewBox="0 0 520 520" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg1}"/>
      <stop offset="100%" stop-color="${bg2}"/>
    </linearGradient>
    <radialGradient id="aura" cx="50%" cy="38%" r="52%">
      <stop offset="0%" stop-color="${glow}" stop-opacity="0.34"/>
      <stop offset="55%" stop-color="${glow}" stop-opacity="0.09"/>
      <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="foil" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff4d6"/>
      <stop offset="45%" stop-color="${gold}"/>
      <stop offset="100%" stop-color="#e2a862"/>
    </linearGradient>
  </defs>
  <rect width="520" height="520" rx="20" fill="url(#bg)"/>
  <rect width="520" height="520" rx="20" fill="url(#aura)"/>
  <!-- 外框烫金细线 -->
  <rect x="18" y="18" width="484" height="484" rx="14" fill="none" stroke="url(#foil)" stroke-width="2.2" stroke-opacity="0.78"/>
  <!-- 内框拱门雕花线 -->
  <path d="M 42 478 L 42 150 A 218 118 0 0 1 478 150 L 478 478 Z" fill="none" stroke="url(#foil)" stroke-width="1.2" stroke-opacity="0.45"/>
  <!-- 四角小星芒 -->
  <g fill="${gold}" opacity="0.82">
    <path d="M 38 38 L 41 46 L 49 49 L 41 52 L 38 60 L 35 52 L 27 49 L 35 46 Z"/>
    <path d="M 482 38 L 485 46 L 493 49 L 485 52 L 482 60 L 479 52 L 471 49 L 479 46 Z"/>
    <path d="M 38 460 L 41 468 L 49 471 L 41 474 L 38 482 L 35 474 L 27 471 L 35 468 Z"/>
    <path d="M 482 460 L 485 468 L 493 471 L 485 474 L 482 482 L 479 474 L 471 471 L 479 468 Z"/>
  </g>
  <!-- 顶部英文徽标 -->
  <text x="260" y="64" font-family="Georgia, 'Times New Roman', serif" font-size="12" fill="${gold}" letter-spacing="5" opacity="0.78" text-anchor="middle">YEAR OF THE SNAKE</text>
  <!-- 中央烫金星轨圆环 + 专属徽章 -->
  <circle cx="260" cy="186" r="76" fill="none" stroke="url(#foil)" stroke-width="1.3" stroke-dasharray="3 6" opacity="0.62"/>
  <circle cx="260" cy="186" r="64" fill="none" stroke="${accent}" stroke-width="0.9" opacity="0.38"/>
  <g stroke="url(#foil)" fill="none" stroke-linecap="round" stroke-linejoin="round">${emblem}</g>
  <!-- 主祝福标题 -->
  <text x="260" y="324" font-family="'Noto Serif SC', 'Songti SC', 'SimSun', serif" font-size="44" fill="url(#foil)" font-weight="700" letter-spacing="10" text-anchor="middle">${title}</text>
  <!-- 分隔星线 -->
  <line x1="126" y1="352" x2="236" y2="352" stroke="${gold}" stroke-width="1" stroke-opacity="0.45"/>
  <path d="M 260 343 L 263 350 L 270 352 L 263 354 L 260 361 L 257 354 L 250 352 L 257 350 Z" fill="${accent}"/>
  <line x1="284" y1="352" x2="394" y2="352" stroke="${gold}" stroke-width="1" stroke-opacity="0.45"/>
  <!-- 诗意祝福副文 -->
  <text x="260" y="394" font-family="'Noto Serif SC', 'Songti SC', 'SimSun', serif" font-size="18" fill="#fff3e6" opacity="0.9" letter-spacing="3" text-anchor="middle">${line1}</text>
  <text x="260" y="424" font-family="'Noto Serif SC', 'Songti SC', 'SimSun', serif" font-size="18" fill="#ffe0ea" opacity="0.82" letter-spacing="3" text-anchor="middle">${line2}</text>
  <!-- 底部签号 -->
  <text x="260" y="464" font-family="Georgia, 'Noto Serif SC', serif" font-size="12" fill="${gold}" letter-spacing="4" opacity="0.72" text-anchor="middle">· 蛇年幸运签 ${no} ·</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const LUCKY_CHARMS: LuckyCharmSpec[] = [
  {
    no: 'NO.01',
    title: '巳巳如意',
    line1: '灵蛇衔星照前路',
    line2: '岁岁安澜万事顺',
    bg1: '#231032', bg2: '#12081c', glow: '#ff85b3', gold: '#ffd996', accent: '#ff96be',
    // 盘旋灵蛇与星辰
    emblem: '<path d="M294 148 C308 164 308 194 294 214 C279 234 250 242 228 231 C208 221 200 197 210 174 C220 151 245 140 268 145 C283 148 290 158 287 169 C284 179 272 182 264 177" stroke-width="3.6"/><circle cx="297" cy="146" r="4.5" fill="#ffd996" stroke="none"/><path d="M258 166 L263 182 L279 187 L263 192 L258 208 L253 192 L237 187 L253 182 Z" fill="#ffd996" stroke="none"/>',
  },
  {
    no: 'NO.02',
    title: '万事胜意',
    line1: '凡是过往皆序章',
    line2: '所有将来皆可盼',
    bg1: '#2c1228', bg2: '#14091a', glow: '#ffb87a', gold: '#ffe0a3', accent: '#ffa3c2',
    // 精致小皇冠
    emblem: '<path d="M222 208 L215 168 L242 186 L260 156 L278 186 L305 168 L298 208 Z" stroke-width="3.2"/><line x1="224" y1="218" x2="296" y2="218" stroke-width="2.5"/><circle cx="260" cy="149" r="4.5" fill="#ffe0a3" stroke="none"/><circle cx="214" cy="162" r="3.5" fill="#ffa3c2" stroke="none"/><circle cx="306" cy="162" r="3.5" fill="#ffa3c2" stroke="none"/>',
  },
  {
    no: 'NO.03',
    title: '岁岁欢愉',
    line1: '愿你眼里总有光',
    line2: '笑里常藏小确幸',
    bg1: '#1d1233', bg2: '#0f081b', glow: '#d896ff', gold: '#ffe0a8', accent: '#ffb8d4',
    // 新月衔星
    emblem: '<path d="M276 146 A42 42 0 1 0 296 210 A32 32 0 1 1 276 146 Z" stroke-width="3.0"/><path d="M284 166 L288 176 L298 180 L288 184 L284 194 L280 184 L270 180 L280 176 Z" fill="#ffe0a8" stroke="none"/><circle cx="298" cy="156" r="2.8" fill="#ffb8d4" stroke="none"/>',
  },
  {
    no: 'NO.04',
    title: '被爱环绕',
    line1: '温柔与偏爱如约',
    line2: '浪漫与惊喜常伴',
    bg1: '#2d1124', bg2: '#150816', glow: '#ff78a8', gold: '#ffd89b', accent: '#ff8fb8',
    // 双翼星光爱心
    emblem: '<path d="M260 220 C222 195 212 164 232 152 C245 144 256 154 260 163 C264 154 275 144 288 152 C308 164 298 195 260 220 Z" stroke-width="3.2"/><path d="M260 172 L263 181 L272 184 L263 187 L260 196 L257 187 L248 184 L257 181 Z" fill="#ffd89b" stroke="none"/>',
  },
  {
    no: 'NO.05',
    title: '自由闪耀',
    line1: '不必借谁的光亮',
    line2: '你本就是满天星',
    bg1: '#221330', bg2: '#10081c', glow: '#ffcf86', gold: '#ffe2a6', accent: '#ff9cc0',
    // 八芒璀璨星辰
    emblem: '<path d="M260 140 L269 175 L304 186 L269 197 L260 232 L251 197 L216 186 L251 175 Z" stroke-width="2.8"/><path d="M235 161 L260 186 L285 161 M235 211 L260 186 L285 211" stroke-width="1.8" opacity="0.72"/><circle cx="260" cy="186" r="6" fill="#ffe2a6" stroke="none"/>',
  },
  {
    no: 'NO.06',
    title: '甜梦成真',
    line1: '吹灭今夜的烛火',
    line2: '奔赴崭新的浪漫',
    bg1: '#2a122a', bg2: '#14091b', glow: '#ff96be', gold: '#ffdba0', accent: '#ffe7c2',
    // 迷你星光蛋糕线描
    emblem: '<rect x="224" y="196" width="72" height="26" rx="5" stroke-width="2.8"/><rect x="236" y="174" width="48" height="22" rx="4" stroke-width="2.6"/><line x1="260" y1="174" x2="260" y2="156" stroke-width="2.8"/><path d="M260 140 C266 148 265 154 260 156 C255 154 254 148 260 140 Z" fill="#ffdba0" stroke="none"/>',
  },
  {
    no: 'NO.07',
    title: '福运满怀',
    line1: '好运悄悄落满肩',
    line2: '人间处处是欢喜',
    bg1: '#1e1431', bg2: '#0f091c', glow: '#ffaed0', gold: '#ffdf9e', accent: '#ff9ac0',
    // 四叶星光幸运草
    emblem: '<circle cx="246" cy="172" r="16" stroke-width="2.6"/><circle cx="274" cy="172" r="16" stroke-width="2.6"/><circle cx="246" cy="200" r="16" stroke-width="2.6"/><circle cx="274" cy="200" r="16" stroke-width="2.6"/><path d="M260 202 Q262 222 252 232" stroke-width="2.6"/><circle cx="260" cy="186" r="5" fill="#ffdf9e" stroke="none"/>',
  },
  {
    no: 'NO.08',
    title: '所愿皆成',
    line1: '把心愿寄给星空',
    line2: '来日必有好回音',
    bg1: '#291227', bg2: '#13081a', glow: '#ffca82', gold: '#ffdf9c', accent: '#ff8fb8',
    // 许愿孔明灯/星灯
    emblem: '<path d="M236 168 Q260 142 284 168 L276 212 Q260 218 244 212 Z" stroke-width="3.0"/><ellipse cx="260" cy="212" rx="16" ry="4.5" stroke-width="2.2"/><circle cx="260" cy="186" r="7" fill="#ffdf9c" stroke="none" opacity="0.85"/><line x1="260" y1="217" x2="260" y2="231" stroke-width="2.0"/>',
  },
];

export const GALLERY_IMAGES = LUCKY_CHARMS.map(generateLuckyCharmCard);

/** 供「星光流星弹幕」与默认祝福共享的蛇年生日诗意签文 */
export const LUCKY_BLESSING_LINES = LUCKY_CHARMS.map((c) => ({
  title: c.title,
  body: `${c.line1}，${c.line2}`,
  accent: c.accent,
}));
