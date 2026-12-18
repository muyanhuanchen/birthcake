export const PARTICLE_COUNT = 6500;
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

// 生成默认蛇年生日占位图 Data URI，不依赖外网
const generatePlaceholder = (text: string, bg: string, color: string, accent: string) => {
  const svg = `
  <svg width="400" height="400" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="${bg}" opacity="0.92"/>
    <rect x="14" y="14" width="372" height="372" rx="16" fill="none" stroke="${color}" stroke-width="5" stroke-opacity="0.65"/>
    <circle cx="200" cy="170" r="62" fill="none" stroke="${accent}" stroke-width="1.8" stroke-dasharray="5,6" opacity="0.72"/>
    <path d="M236 130C250 144 252 170 241 193C230 216 205 227 180 219C158 212 146 189 152 164C158 139 180 123 205 125C220 126 230 135 230 146C230 156 220 160 212 156" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round" opacity="0.9"/>
    <circle cx="241" cy="129" r="5" fill="${accent}"/>
    <path d="M200 148 L205 166 L223 171 L205 176 L200 194 L195 176 L177 171 L195 166 Z" fill="${color}" opacity="0.95"/>
    <text x="50%" y="66%" font-family="serif" font-size="24" fill="${color}" font-weight="bold" dominant-baseline="middle" text-anchor="middle">${text}</text>
    <text x="50%" y="76%" font-family="serif" font-size="12" fill="${accent}" letter-spacing="4" dominant-baseline="middle" text-anchor="middle">YEAR OF THE SNAKE</text>
  </svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
};

export const GALLERY_IMAGES = [
  generatePlaceholder('BIRTHDAY 01', '#1a1026', '#ffd89b', '#ff7aa2'),
  generatePlaceholder('BIRTHDAY 02', '#261120', '#ff8fb1', '#ffd89b'),
  generatePlaceholder('BIRTHDAY 03', '#191229', '#fff1d6', '#ffb6c9'),
  generatePlaceholder('BIRTHDAY 04', '#231325', '#ffd89b', '#fff7ee'),
  generatePlaceholder('BIRTHDAY 05', '#1a1026', '#ff7aa2', '#ffd89b'),
  generatePlaceholder('BIRTHDAY 06', '#261120', '#ffd89b', '#ffb6c9'),
  generatePlaceholder('BIRTHDAY 07', '#191229', '#ffb6c9', '#fff7ee'),
  generatePlaceholder('BIRTHDAY 08', '#231325', '#ffd89b', '#ff7aa2'),
];
