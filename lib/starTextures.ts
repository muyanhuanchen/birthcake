import * as THREE from 'three';

let cachedHaloTex: THREE.CanvasTexture | null = null;
let cachedCrossStarTex: THREE.CanvasTexture | null = null;
let cachedEightStarTex: THREE.CanvasTexture | null = null;
let cachedAnamorphicFlareTex: THREE.CanvasTexture | null = null;
let cachedSoftDotTex: THREE.CanvasTexture | null = null;

/**
 * 柔光径向辉光贴图（对应开场动画 makeGlow 质感）
 */
export function getHaloGlowTexture(): THREE.CanvasTexture {
  if (cachedHaloTex) return cachedHaloTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 252, 246, 1.0)');
  grad.addColorStop(0.12, 'rgba(255, 240, 220, 0.78)');
  grad.addColorStop(0.28, 'rgba(255, 212, 180, 0.30)');
  grad.addColorStop(0.55, 'rgba(255, 168, 198, 0.075)');
  grad.addColorStop(1.0, 'rgba(255, 140, 180, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedHaloTex = tex;
  return tex;
}

/**
 * 钻石感四角星芒贴图（精准复刻开场动画烛火 ✦ 饱满洁白四芒星 + 柔粉暖光晕）
 */
export function getCrossStarTexture(): THREE.CanvasTexture {
  if (cachedCrossStarTex) return cachedCrossStarTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // 外层柔和玫瑰暖金星晕
  const bg = ctx.createRadialGradient(c, c, 0, c, c, c * 0.94);
  bg.addColorStop(0.0, 'rgba(255, 255, 252, 1.0)');
  bg.addColorStop(0.18, 'rgba(255, 236, 224, 0.72)');
  bg.addColorStop(0.40, 'rgba(255, 174, 202, 0.24)');
  bg.addColorStop(0.72, 'rgba(255, 146, 188, 0.05)');
  bg.addColorStop(1.0, 'rgba(255, 140, 184, 0.0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // 饱满利落的四角凹弧菱星（✦），与开场动画蜡烛火焰造型一致
  const drawDiamondStar = (rx: number, ry: number, curveIn: number, fillStyle: string | CanvasGradient) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.quadraticCurveTo(rx * curveIn, -ry * curveIn, rx, 0);
    ctx.quadraticCurveTo(rx * curveIn, ry * curveIn, 0, ry);
    ctx.quadraticCurveTo(-rx * curveIn, ry * curveIn, -rx, 0);
    ctx.quadraticCurveTo(-rx * curveIn, -ry * curveIn, 0, -ry);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.restore();
  };

  // 外层柔光四芒星轮廓
  const outerGrad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.88);
  outerGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
  outerGrad.addColorStop(0.48, 'rgba(255, 245, 236, 0.88)');
  outerGrad.addColorStop(0.82, 'rgba(255, 206, 218, 0.42)');
  outerGrad.addColorStop(1.0, 'rgba(255, 180, 204, 0.0)');
  drawDiamondStar(c * 0.78, c * 0.92, 0.24, outerGrad);

  // 内层纯白璀璨星核
  drawDiamondStar(c * 0.56, c * 0.68, 0.26, 'rgba(255, 255, 255, 0.98)');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedCrossStarTex = tex;
  return tex;
}

/**
 * 细碎柔光点贴图（用于飘落星尘与许愿火花，避免 WebGL 默认方形硬边）
 */
export function getSoftDotTexture(): THREE.CanvasTexture {
  if (cachedSoftDotTex) return cachedSoftDotTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 248, 240, 0.85)');
  grad.addColorStop(0.62, 'rgba(255, 220, 210, 0.25)');
  grad.addColorStop(1.0, 'rgba(255, 200, 210, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSoftDotTex = tex;
  return tex;
}

/**
 * 璀璨八芒钻石星辉贴图（长主十字射线 + 45° 斜向短芒 + 纯白高光星核，对应视频中的彩色八芒钻闪）
 */
export function getEightPointStarTexture(): THREE.CanvasTexture {
  if (cachedEightStarTex) return cachedEightStarTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // 外圈柔雾星晕
  const halo = ctx.createRadialGradient(c, c, 0, c, c, c * 0.85);
  halo.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  halo.addColorStop(0.14, 'rgba(255, 248, 240, 0.72)');
  halo.addColorStop(0.36, 'rgba(235, 238, 255, 0.22)');
  halo.addColorStop(0.7, 'rgba(220, 225, 255, 0.04)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angle: number, len: number, width: number, alpha: number) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(-len, 0, len, 0);
    grad.addColorStop(0.0, `rgba(255,255,255,0)`);
    grad.addColorStop(0.32, `rgba(255,252,248,${(alpha * 0.45).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha.toFixed(3)})`);
    grad.addColorStop(0.68, `rgba(255,252,248,${(alpha * 0.45).toFixed(3)})`);
    grad.addColorStop(1.0, `rgba(255,255,255,0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -width, len, 0);
    ctx.quadraticCurveTo(0, width, -len, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // 主十字长芒（水平 & 垂直）
  drawRay(0, c * 0.96, c * 0.075, 0.98);
  drawRay(Math.PI / 2, c * 0.96, c * 0.075, 0.98);
  // 45° 斜向精致副芒
  drawRay(Math.PI / 4, c * 0.56, c * 0.052, 0.78);
  drawRay(-Math.PI / 4, c * 0.56, c * 0.052, 0.78);

  // 锐利纯白中心星核
  const core = ctx.createRadialGradient(c, c, 0, c, c, c * 0.24);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.55, 'rgba(255, 255, 252, 0.85)');
  core.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.24, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedEightStarTex = tex;
  return tex;
}

/**
 * 电影级宽银幕双轨横向拉丝耀斑贴图（复刻开场 00:02 超新星爆发时的标志性双横向光带）
 */
export function getAnamorphicFlareTexture(): THREE.CanvasTexture {
  if (cachedAnamorphicFlareTex) return cachedAnamorphicFlareTex;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const cx = w / 2;
  const cy = h / 2;

  // 中心耀眼白金光核
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, h * 0.48);
  core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.2, 'rgba(255, 248, 232, 0.92)');
  core.addColorStop(0.45, 'rgba(255, 224, 178, 0.42)');
  core.addColorStop(0.78, 'rgba(200, 224, 255, 0.09)');
  core.addColorStop(1.0, 'rgba(255, 220, 180, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, w, h);

  // 上下双轨平行横向电影镜头拉丝光束
  const drawStreak = (offsetY: number, halfH: number, alpha: number) => {
    const grad = ctx.createLinearGradient(0, cy + offsetY, w, cy + offsetY);
    grad.addColorStop(0.0, 'rgba(255,244,220,0)');
    grad.addColorStop(0.18, `rgba(255,240,214,${(alpha * 0.42).toFixed(3)})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha.toFixed(3)})`);
    grad.addColorStop(0.82, `rgba(255,240,214,${(alpha * 0.42).toFixed(3)})`);
    grad.addColorStop(1.0, 'rgba(255,244,220,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + offsetY, w * 0.49, halfH, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  drawStreak(-16, 6.5, 0.92);
  drawStreak(16, 6.5, 0.92);
  drawStreak(0, 11, 0.78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedAnamorphicFlareTex = tex;
  return tex;
}
