import * as THREE from 'three';

let cachedHaloTex: THREE.CanvasTexture | null = null;
let cachedCrossStarTex: THREE.CanvasTexture | null = null;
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
