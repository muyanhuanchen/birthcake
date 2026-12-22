import * as THREE from 'three';

let strawberryColorTex: THREE.CanvasTexture | null = null;
let strawberryBumpTex: THREE.CanvasTexture | null = null;
let macaronBumpTex: THREE.CanvasTexture | null = null;
let softBlushTex: THREE.CanvasTexture | null = null;

/**
 * 真实草莓表皮贴图：从果蒂乳白淡粉到果身鲜红渐变 + 规则交错凹坑与金黄小籽
 */
export function getStrawberryTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (strawberryColorTex && strawberryBumpTex) {
    return { map: strawberryColorTex, bumpMap: strawberryBumpTex };
  }

  const w = 256;
  const h = 256;

  // 1. 色彩贴图
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  // LatheGeometry v=0 在底部(果蒂侧)，v=1 在顶部(果尖)
  // Canvas y=0 是贴图顶部(v=1 果尖)，y=h 是贴图底部(v=0 果蒂)
  const grad = cCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#b50f2b');  // 果尖深宝石红
  grad.addColorStop(0.32, '#d81b3d'); // 果身饱满草莓红
  grad.addColorStop(0.72, '#ea3550'); // 肩部鲜亮绯红
  grad.addColorStop(0.90, '#f47b84'); // 近果蒂淡粉红
  grad.addColorStop(1.0, '#f8d2c6');  // 果蒂根部微乳白
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  // 2. 凹凸贴图（籽坑凹陷 + 小籽微凸）
  const bCanvas = document.createElement('canvas');
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#a8a8a8';
  bCtx.fillRect(0, 0, w, h);

  // 规则螺旋错位排列草莓籽
  const rows = 13;
  const cols = 16;
  for (let r = 1; r < rows; r++) {
    const v = r / rows;
    const y = v * h;
    // 果尖和果蒂处籽更细密小巧
    const sizeScale = Math.sin(v * Math.PI);
    if (sizeScale < 0.25) continue;
    const rowCols = Math.max(8, Math.round(cols * (0.65 + 0.45 * sizeScale)));

    for (let c = 0; c < rowCols; c++) {
      const x = ((c + (r % 2) * 0.5) / rowCols) * w;
      const rx = (2.2 + sizeScale * 1.4);
      const ry = (3.4 + sizeScale * 1.8);

      // 籽坑微暗凹影
      const pitGrad = cCtx.createRadialGradient(x, y, 0.5, x, y, ry * 1.45);
      pitGrad.addColorStop(0.0, 'rgba(90, 6, 20, 0.58)');
      pitGrad.addColorStop(0.6, 'rgba(130, 12, 30, 0.22)');
      pitGrad.addColorStop(1.0, 'rgba(130, 12, 30, 0.0)');
      cCtx.fillStyle = pitGrad;
      cCtx.beginPath();
      cCtx.ellipse(x, y, rx * 1.45, ry * 1.45, 0, 0, Math.PI * 2);
      cCtx.fill();

      // 金黄色小草莓籽
      cCtx.fillStyle = '#f2cc72';
      cCtx.beginPath();
      cCtx.ellipse(x, y + 0.4, rx * 0.48, ry * 0.58, 0, 0, Math.PI * 2);
      cCtx.fill();

      // 籽上微小亮斑
      cCtx.fillStyle = '#fff3cf';
      cCtx.beginPath();
      cCtx.ellipse(x - 0.3, y - 0.3, rx * 0.2, ry * 0.22, 0, 0, Math.PI * 2);
      cCtx.fill();

      // Bump map: 周围暗凹，中心籽粒微亮凸起
      const bGrad = bCtx.createRadialGradient(x, y, 0.4, x, y, ry * 1.4);
      bGrad.addColorStop(0.0, '#363636');
      bGrad.addColorStop(0.65, '#6e6e6e');
      bGrad.addColorStop(1.0, '#a8a8a8');
      bCtx.fillStyle = bGrad;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx * 1.4, ry * 1.4, 0, 0, Math.PI * 2);
      bCtx.fill();

      bCtx.fillStyle = '#dcdcdc';
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx * 0.45, ry * 0.52, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  strawberryColorTex = new THREE.CanvasTexture(cCanvas);
  strawberryColorTex.wrapS = THREE.RepeatWrapping;
  strawberryColorTex.wrapT = THREE.ClampToEdgeWrapping;
  strawberryColorTex.colorSpace = THREE.SRGBColorSpace;
  strawberryColorTex.needsUpdate = true;

  strawberryBumpTex = new THREE.CanvasTexture(bCanvas);
  strawberryBumpTex.wrapS = THREE.RepeatWrapping;
  strawberryBumpTex.wrapT = THREE.ClampToEdgeWrapping;
  strawberryBumpTex.needsUpdate = true;

  return { map: strawberryColorTex, bumpMap: strawberryBumpTex };
}

/**
 * 真实法式马卡龙凹凸贴图：顶壳光滑细腻如蛋壳，底缘裙边（pied）呈现烘焙多孔酥脆颗粒感
 */
export function getMacaronBumpTexture(): THREE.CanvasTexture {
  if (macaronBumpTex) return macaronBumpTex;
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, w, h);

  // 伪随机稳定微孔噪声（下半段对应马卡龙裙边 pied 区域）
  let seed = 4219;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 顶壳微弱杏仁粉细颗粒
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h * 0.56;
    const shade = 124 + Math.round((rand() - 0.5) * 18);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // 裙边（pied）密集真实烘焙气孔与酥脆褶皱
  for (let i = 0; i < 1900; i++) {
    const x = rand() * w;
    const y = h * 0.56 + rand() * h * 0.44;
    const r = 0.9 + rand() * 2.4;
    const dark = rand() > 0.42;
    ctx.fillStyle = dark
      ? `rgba(42, 42, 42, ${0.35 + rand() * 0.45})`
      : `rgba(218, 218, 218, ${0.32 + rand() * 0.42})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  macaronBumpTex = new THREE.CanvasTexture(canvas);
  macaronBumpTex.wrapS = THREE.RepeatWrapping;
  macaronBumpTex.wrapT = THREE.ClampToEdgeWrapping;
  macaronBumpTex.needsUpdate = true;
  return macaronBumpTex;
}

/**
 * 软萌手办喷绘柔焦腮红贴图（柔和羽化，消除生硬贴片感）
 */
export function getSoftBlushTexture(): THREE.CanvasTexture {
  if (softBlushTex) return softBlushTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.62)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  softBlushTex = new THREE.CanvasTexture(canvas);
  softBlushTex.colorSpace = THREE.SRGBColorSpace;
  softBlushTex.needsUpdate = true;
  return softBlushTex;
}

const snakeFaceCache = new Map<string, THREE.CanvasTexture>();

/**
 * 为每只 Q 版小萌蛇生成 512×256 高清手办喷绘脸部贴图：
 * - 精准映射到 SphereGeometry 正面 +Z（u = 0.25）
 * - 包含软萌奶白下颌晕染、柔焦蜜桃喷绘腮红 + 卡通高光斜线、
 *   精致可可棕 `ω` 猫咪微笑嘴、迷你萌鼻点、俏皮眼角睫毛与额头小爱心/小菱印
 */
export function getSnakeFaceTexture(
  headColor: string,
  bellyColor: string,
  blushColor: string,
  accentColor: string
): THREE.CanvasTexture {
  const key = `${headColor}|${bellyColor}|${blushColor}|${accentColor}`;
  const cached = snakeFaceCache.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1. 头部主底色
  ctx.fillStyle = headColor;
  ctx.fillRect(0, 0, w, h);

  // SphereGeometry 正面 (+Z) 位于 u = 0.25 -> cx = 128, 赤道 y=0 位于 cy = 128
  const cx = w * 0.25;
  const cy = h * 0.5;

  // 2. 柔和奶白小下巴 & 嘴兜喷绘晕染（彻底无拼缝！）
  const muzzleGrad = ctx.createRadialGradient(cx, cy + 36, 4, cx, cy + 34, 46);
  muzzleGrad.addColorStop(0.0, bellyColor);
  muzzleGrad.addColorStop(0.65, bellyColor);
  muzzleGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.save();
  ctx.translate(cx, cy + 32);
  ctx.scale(1.38, 0.85);
  ctx.fillStyle = muzzleGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. 额头正中一颗超温柔的迷你小桃心/星印
  ctx.save();
  ctx.translate(cx, cy - 36);
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-7, -2, -8, -9, -3.2, -9.5);
  ctx.bezierCurveTo(-0.5, -9.8, 0, -6.5, 0, -5.5);
  ctx.bezierCurveTo(0, -6.5, 0.5, -9.8, 3.2, -9.5);
  ctx.bezierCurveTo(8, -9, 7, -2, 0, 5);
  ctx.fill();
  ctx.restore();

  // 4. 双侧柔焦蜜桃喷绘腮红 + 萌系高光小斜线
  const drawBlush = (side: -1 | 1) => {
    const bx = cx + side * 44;
    const by = cy + 16;

    // 柔焦径向渐变腮红
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(1.35, 0.86);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 17);
    g.addColorStop(0.0, blushColor);
    g.addColorStop(0.55, blushColor);
    g.addColorStop(1.0, 'rgba(255,120,160,0)');
    ctx.globalAlpha = 0.62;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 腮红里两道超可爱的柔白小斜杠高光（漫画软萌点睛）
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 250, 252, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx - 5, by + 3);
    ctx.lineTo(bx - 1, by - 3);
    ctx.moveTo(bx + 2, by + 3.5);
    ctx.lineTo(bx + 6, by - 2.5);
    ctx.stroke();
    ctx.restore();
  };
  drawBlush(-1);
  drawBlush(1);

  // 5. 精致眼角微翘小睫毛（贴合 3D 玻璃珠大眼外侧）
  const drawLash = (side: -1 | 1) => {
    const lx = cx + side * 38;
    const ly = cy - 10;
    ctx.save();
    ctx.strokeStyle = '#4a233b';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.quadraticCurveTo(lx + side * 6, ly - 2, lx + side * 9, ly - 7);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(lx + side * 1, ly + 4);
    ctx.quadraticCurveTo(lx + side * 5, ly + 3, lx + side * 8, ly + 0);
    ctx.stroke();
    ctx.restore();
  };
  drawLash(-1);
  drawLash(1);

  // 6. 两颗迷你软萌小鼻点（柔和玫瑰可可色）
  ctx.fillStyle = '#8b5469';
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.ellipse(cx - 5.5, cy + 6, 2.0, 1.5, -0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 5.5, cy + 6, 2.0, 1.5, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 7. 超萌精致 `ω` 猫咪微笑嘴（清晰饱满、永不穿模）
  ctx.save();
  ctx.strokeStyle = '#683148';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 14.5, cy + 17);
  ctx.quadraticCurveTo(cx - 7.5, cy + 26.5, cx, cy + 17.5);
  ctx.quadraticCurveTo(cx + 7.5, cy + 26.5, cx + 14.5, cy + 17);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  snakeFaceCache.set(key, tex);
  return tex;
}

export type BalloonPatternKind = 'boboPrint' | 'happyBirthday' | 'constellation' | 'polkaHeart' | 'snakeLucky';

const balloonTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * 为 3D 派对气球生成 1024×512 高清定制印花贴图（双面居中排布在 u=0.25 与 u=0.75，避开接缝且永不镜像）
 */
export function getBalloonPatternTexture(kind: BalloonPatternKind, baseColor: string): THREE.CanvasTexture {
  const key = `${kind}|${baseColor}`;
  const cached = balloonTexCache.get(key);
  if (cached) return cached;

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const drawSparkle = (cx: number, cy: number, r: number, color: string, alpha = 0.92) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.22, r, 0);
    ctx.quadraticCurveTo(r * 0.22, r * 0.22, 0, r);
    ctx.quadraticCurveTo(-r * 0.22, r * 0.22, -r, 0);
    ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const drawHeart = (cx: number, cy: number, s: number, color: string, alpha = 0.85, rot = 0) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.6);
    ctx.bezierCurveTo(-s * 1.1, -s * 0.1, -s * 1.15, -s * 1.0, -s * 0.48, -s * 1.0);
    ctx.bezierCurveTo(-s * 0.12, -s * 1.0, 0, -s * 0.62, 0, -s * 0.45);
    ctx.bezierCurveTo(0, -s * 0.62, s * 0.12, -s * 1.0, s * 0.48, -s * 1.0);
    ctx.bezierCurveTo(s * 1.15, -s * 1.0, s * 1.1, -s * 0.1, 0, s * 0.6);
    ctx.fill();
    ctx.restore();
  };

  if (kind === 'boboPrint') {
    // 透明波波球贴图：仅印制轻盈半透明烫金艺术字与星芒（背景全透明）
    ctx.clearRect(0, 0, w, h);

    for (const cx of [w * 0.25, w * 0.75]) {
      // 柔和金色圆环虚线装饰
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 182, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 10]);
      ctx.beginPath();
      ctx.arc(cx, h * 0.45, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 精致烫金双行手写体 Happy Birthday
      ctx.save();
      ctx.fillStyle = '#fff3d4';
      ctx.shadowColor = 'rgba(255, 198, 130, 0.85)';
      ctx.shadowBlur = 12;
      ctx.textAlign = 'center';
      ctx.font = 'italic 700 44px "Playfair Display", Georgia, serif';
      ctx.fillText('Happy', cx, h * 0.41);
      ctx.font = 'italic 700 48px "Playfair Display", Georgia, serif';
      ctx.fillText('Birthday', cx, h * 0.52);
      ctx.font = '600 16px "Noto Serif SC", Georgia, serif';
      ctx.fillStyle = '#ffd9e6';
      ctx.fillText('✦  MAKE A WISH  ✦', cx, h * 0.59);
      ctx.restore();

      drawSparkle(cx - 108, h * 0.34, 16, '#fff3cf', 0.95);
      drawSparkle(cx + 114, h * 0.54, 14, '#ffd4e6', 0.92);
      drawSparkle(cx + 88, h * 0.30, 10, '#fff7e6', 0.85);
      drawSparkle(cx - 86, h * 0.58, 11, '#ffe4a8', 0.88);
    }

    // 环绕球身散布细碎金色小星点
    let seed = 7711;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 42; i++) {
      const x = rand() * w;
      const y = h * 0.14 + rand() * h * 0.68;
      drawSparkle(x, y, 4 + rand() * 7, i % 2 === 0 ? '#ffe7b3' : '#ffc2da', 0.68);
    }
  } else {
    // 珠光实色气球：丝滑顶部柔光渐变底
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    const c = new THREE.Color(baseColor);
    const lighter = c.clone().lerp(new THREE.Color('#fff9f4'), 0.28);
    const deeper = c.clone().multiplyScalar(0.84);
    bg.addColorStop(0.0, `#${lighter.getHexString()}`);
    bg.addColorStop(0.55, `#${c.getHexString()}`);
    bg.addColorStop(1.0, `#${deeper.getHexString()}`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (kind === 'happyBirthday') {
      // 樱花粉/香槟金烫印 Happy Birthday 经典款
      for (const cx of [w * 0.25, w * 0.75]) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 245, 224, 0.55)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(cx, h * 0.45, 132, 92, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#fff8eb';
        ctx.textAlign = 'center';
        ctx.font = 'italic 700 42px "Playfair Display", Georgia, serif';
        ctx.fillText('Happy', cx, h * 0.41);
        ctx.font = 'italic 700 46px "Playfair Display", Georgia, serif';
        ctx.fillText('Birthday', cx, h * 0.52);
        ctx.restore();

        drawSparkle(cx - 118, h * 0.34, 14, '#fff4d4', 0.92);
        drawSparkle(cx + 122, h * 0.55, 13, '#fff4d4', 0.92);
        drawHeart(cx, h * 0.61, 12, '#fff0f5', 0.88);
        drawSparkle(cx, h * 0.27, 11, '#ffe4a6', 0.9);
      }
      // 侧面环绕小金点
      for (let i = 0; i < 24; i++) {
        const x = ((i + 0.5) / 24) * w;
        const y = h * (0.24 + (i % 4) * 0.14);
        ctx.fillStyle = 'rgba(255, 246, 224, 0.45)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2 + (i % 3) * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'constellation') {
      // 星辰银河弯月星轨款
      for (const cx of [w * 0.25, w * 0.75]) {
        // 精致金色弯月
        ctx.save();
        ctx.strokeStyle = '#fff6df';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx - 12, h * 0.44, 48, 0.35 * Math.PI, 1.68 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 8, h * 0.41, 38, 0.42 * Math.PI, 1.58 * Math.PI);
        ctx.stroke();
        ctx.restore();

        // 星轨连线
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 246, 224, 0.45)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(cx - 125, h * 0.52);
        ctx.quadraticCurveTo(cx, h * 0.30, cx + 130, h * 0.48);
        ctx.stroke();
        ctx.restore();

        drawSparkle(cx + 42, h * 0.42, 22, '#fff9eb', 0.96);
        drawSparkle(cx - 86, h * 0.36, 14, '#fff2cf', 0.9);
        drawSparkle(cx + 96, h * 0.54, 15, '#fff6df', 0.92);
        drawSparkle(cx - 24, h * 0.62, 11, '#ffe4ae', 0.86);
      }
      for (let i = 0; i < 36; i++) {
        const x = ((i * 73) % w);
        const y = h * (0.16 + ((i * 37) % 66) / 100);
        drawSparkle(x, y, 4 + (i % 4) * 2.2, '#fff7e4', 0.72);
      }
    } else if (kind === 'polkaHeart') {
      // 法式浪漫波点 + 迷你香槟金爱心
      const rows = 5;
      const cols = 12;
      for (let r = 0; r < rows; r++) {
        const y = h * (0.18 + r * 0.16);
        for (let col = 0; col < cols; col++) {
          const x = ((col + (r % 2) * 0.5) / cols) * w;
          if ((r + col) % 3 === 0) {
            drawHeart(x, y, 12, '#fff5dc', 0.82, ((col % 3) - 1) * 0.18);
          } else if ((r + col) % 3 === 1) {
            drawSparkle(x, y, 9, '#fff9ec', 0.85);
          } else {
            ctx.fillStyle = 'rgba(255, 246, 232, 0.68)';
            ctx.beginPath();
            ctx.arc(x, y, 5.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else if (kind === 'snakeLucky') {
      // 属蛇生肖限定烫金星辰小蛇纹样
      for (const cx of [w * 0.25, w * 0.75]) {
        ctx.save();
        ctx.strokeStyle = '#fff5dc';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, h * 0.43, 66, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 245, 220, 0.42)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.stroke();
        ctx.setLineDash([]);

        // 极简优雅盘旋星光蛇线条
        ctx.strokeStyle = '#fff6df';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(cx + 34, h * 0.34);
        ctx.bezierCurveTo(cx + 52, h * 0.42, cx + 44, h * 0.56, cx + 16, h * 0.58);
        ctx.bezierCurveTo(cx - 24, h * 0.61, cx - 44, h * 0.46, cx - 26, h * 0.34);
        ctx.bezierCurveTo(cx - 8, h * 0.24, cx + 22, h * 0.28, cx + 20, h * 0.40);
        ctx.stroke();

        ctx.fillStyle = '#fff7e4';
        ctx.textAlign = 'center';
        ctx.font = '600 22px "Noto Serif SC", Georgia, serif';
        ctx.fillText('巳 巳 如 意', cx, h * 0.67);
        ctx.restore();

        drawSparkle(cx - 4, h * 0.44, 15, '#ffe7a8', 0.96);
        drawSparkle(cx + 56, h * 0.32, 11, '#fff6df', 0.88);
        drawSparkle(cx - 60, h * 0.54, 10, '#ffd4e6', 0.88);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  balloonTexCache.set(key, tex);
  return tex;
}
