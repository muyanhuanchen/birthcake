import React, { useEffect, useRef, useState } from 'react';
import { formatOrdinalAge } from '../lib/shareConfig';

interface Props {
  onFinished: () => void;
  /** 有声自动播放被浏览器拦截时为 true：提示用户点击开声 */
  soundBlocked?: boolean;
  recipientName?: string;
  age?: number;
}

/**
 * 开场动画：2D Canvas 粒子生日蛋糕「汇聚成型 + 烛光点亮」效果
 * 配色：香槟金 + 奶油白 + 莓果粉（丝绒夜空基底）
 * 流程：星光尘埃从四周飞入 → 三层蛋糕与奶油淋面汇聚 → 星光丝带缠绕 → 顶部蜡烛逐一点亮
 *       → 停留片刻后自动淡出（也可点击跳过）
 */

const TAU = 2 * Math.PI;
const CAKE_TOP = 328;
const TOTAL_HEIGHT = 445;
const ASSEMBLED = 4.4;
const HOLD_SECONDS = 1.7;
const FADE_MS = 1300;

// 香槟金 + 莓果粉 + 柔和玫瑰 + 暖奶油白
const palette = [
  [255, 198, 128], // 0: 香槟暖金
  [255, 126, 168], // 1: 莓果樱花粉
  [255, 182, 206], // 2: 柔和玫瑰粉
  [255, 228, 184], // 3: 奶油香槟
  [255, 248, 236], // 4: 丝滑奶油白
];
const ink = palette.map(c => c.join(','));

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (v: number) => v * v * (3 - 2 * v);
const smooth = (a: number, b: number, x: number) => ease(clamp((x - a) / (b - a)));

let randomState = 2026;
function random() {
  randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
  return randomState / 4294967296;
}
const bell = () => random() + random() + random() - 1.5;
const choose = (weights: number[]) => {
  let chance = random();
  for (let i = 0; i < weights.length; i++) {
    chance -= weights[i];
    if (chance < 0) return i;
  }
  return weights.length - 1;
};

interface IntroTier {
  radius: number;
  y0: number;
  y1: number;
  lobes: number;
}

const INTRO_TIERS: IntroTier[] = [
  { radius: 174, y0: 0, y1: 132, lobes: 14 },
  { radius: 124, y0: 132, y1: 240, lobes: 10 },
  { radius: 80, y0: 240, y1: CAKE_TOP, lobes: 7 },
];

const INTRO_CANDLES = [
  { x: 0, z: 0, height: 84 },
  { x: 44, z: 0, height: 64 },
  { x: -44, z: 0, height: 64 },
  { x: 0, z: 44, height: 68 },
  { x: 0, z: -44, height: 68 },
];

const WRAP_TURNS = 3.2;
const WRAP_OFFSET = 0.35;

function cakeEnvelope(heightNorm: number) {
  const y = clamp(heightNorm) * CAKE_TOP;
  for (const tier of INTRO_TIERS) {
    if (y <= tier.y1) return tier.radius;
  }
  return INTRO_TIERS[INTRO_TIERS.length - 1].radius;
}

function ribbonAngle(heightNorm: number, spin: number) {
  return heightNorm * TAU * WRAP_TURNS + spin + WRAP_OFFSET;
}

interface CakePoint {
  x: number; z: number; y: number; kind: number;
  brightness: number; size: number; tint: number;
  phaseSin: number; phaseCos: number;
  delay: number; origin: number; distance: number; lift: number;
}

const cakePoints: CakePoint[] = [];
function addCakePoint(x: number, y: number, z: number, kind: number, brightness: number, size: number, tint: number) {
  const phase = random() * TAU;
  cakePoints.push({
    x, z, y, kind, brightness, size, tint,
    phaseSin: Math.sin(phase), phaseCos: Math.cos(phase),
    delay: random() * 0.92,
    origin: random() * TAU,
    distance: 230 + random() * 380,
    lift: (random() - 0.5) * 540,
  });
}

// 1. 蛋糕三层主体与柔光内部填充
for (const tier of INTRO_TIERS) {
  const tierH = tier.y1 - tier.y0;
  const wallCount = Math.round(tier.radius * 30);
  const topCount = Math.round(tier.radius * 12);
  const dripCount = Math.round(tier.radius * 14);
  const innerCount = Math.round(tier.radius * 7);

  // 内部柔光填充
  for (let i = 0; i < innerCount; i++) {
    const a = random() * TAU;
    const r = tier.radius * (0.15 + 0.8 * Math.sqrt(random()));
    const y = tier.y0 + random() * tierH;
    addCakePoint(
      Math.cos(a) * r, y, Math.sin(a) * r,
      0, 0.16 + random() * 0.28, 0.7 + Math.pow(random(), 2) * 1.4,
      choose([0.42, 0.34, 0.16, 0.06, 0.02])
    );
  }

  // 外壁奶油粒子
  for (let i = 0; i < wallCount; i++) {
    const a = random() * TAU;
    const r = tier.radius * (0.94 + 0.07 * random()) + bell() * 2.5;
    const y = tier.y0 + random() * tierH + bell() * 2.2;
    addCakePoint(
      Math.cos(a) * r, y, Math.sin(a) * r,
      2, 0.28 + random() * 0.54, 0.65 + Math.pow(random(), 2.1) * 1.65,
      choose([0.38, 0.28, 0.16, 0.14, 0.04])
    );
  }

  // 每层顶部奶油圆盘
  for (let i = 0; i < topCount; i++) {
    const a = random() * TAU;
    const r = tier.radius * Math.sqrt(random());
    const y = tier.y1 + bell() * 2.6;
    addCakePoint(
      Math.cos(a) * r, y, Math.sin(a) * r,
      3, 0.42 + random() * 0.42, 0.8 + Math.pow(random(), 2.2) * 1.5,
      choose([0.08, 0.08, 0.20, 0.34, 0.30])
    );
  }

  // 奶油波浪淋面与底边珍珠裱花
  for (let i = 0; i < dripCount; i++) {
    const a = random() * TAU;
    const isBottomTrim = i % 3 === 0;
    if (isBottomTrim) {
      const r = tier.radius * 1.04 + bell() * 2;
      const y = tier.y0 + 3 + Math.abs(Math.sin(a * tier.lobes)) * 7 + bell() * 1.5;
      addCakePoint(
        Math.cos(a) * r, y, Math.sin(a) * r,
        3, 0.52 + random() * 0.4, 0.95 + Math.pow(random(), 2) * 1.55,
        choose([0.48, 0.12, 0.12, 0.16, 0.12])
      );
    } else {
      const drip = 10 + 24 * Math.pow(0.5 + 0.5 * Math.sin(a * tier.lobes), 1.8);
      const r = tier.radius * 1.02 + bell() * 2.2;
      const y = tier.y1 - random() * drip;
      addCakePoint(
        Math.cos(a) * r, y, Math.sin(a) * r,
        3, 0.48 + random() * 0.42, 0.92 + Math.pow(random(), 2.1) * 1.65,
        choose([0.04, 0.10, 0.22, 0.30, 0.34])
      );
    }
  }
}

// 2. 顶部 5 根蜡烛柱身粒子
for (const c of INTRO_CANDLES) {
  for (let i = 0; i < 160; i++) {
    const a = random() * TAU;
    const r = 4.2 + random() * 2.4;
    const y = CAKE_TOP + random() * c.height;
    addCakePoint(
      c.x + Math.cos(a) * r, y, c.z + Math.sin(a) * r,
      3, 0.48 + random() * 0.4, 0.8 + random() * 1.1,
      choose([0.22, 0.22, 0.18, 0.18, 0.20])
    );
  }
}

// 3. 环绕蛋糕的星光丝带粒子
for (let i = 0; i < 1300; i++) {
  const heightNorm = random();
  const a = ribbonAngle(heightNorm, 0) + bell() * 0.36;
  const r = cakeEnvelope(heightNorm) * 1.07 + bell() * 5;
  addCakePoint(
    Math.cos(a) * r, heightNorm * CAKE_TOP + bell() * 6, Math.sin(a) * r,
    1, 0.36 + random() * 0.52, 0.65 + Math.pow(random(), 2.5) * 1.5,
    choose([0.36, 0.22, 0.14, 0.14, 0.14])
  );
}

const stars = Array.from({ length: 260 }, () => ({
  x: random(), y: random(), phase: random() * TAU,
  size: 0.52 + Math.pow(random(), 5) * 1.65,
  strength: 0.22 + random() * 0.56,
  tint: choose([0.22, 0.16, 0.22, 0.20, 0.20]),
}));

const dust = Array.from({ length: 2000 }, () => ({
  angle: random() * TAU,
  radius: 26 + 520 * Math.pow(random(), 1.15),
  height: -14 + 20 * random() + Math.pow(random(), 5) * 10,
  size: 0.4 + Math.pow(random(), 3) * 1.6,
  phase: random() * TAU,
  strength: 0.12 + 0.52 * random(),
  tint: choose([0.34, 0.24, 0.20, 0.16, 0.06]),
}));

const confetti = Array.from({ length: 240 }, (_, index) => ({
  x: random(), y: random(), phase: random() * TAU,
  speed: 0.02 + Math.pow(random(), 1.6) * 0.062,
  sway: 0.01 + 0.028 * random(),
  size: 0.65 + Math.pow(random(), 2.5) * 2.3,
  strength: 0.32 + random() * 0.44,
  sparkle: index < 22,
  tint: choose([0.35, 0.28, 0.18, 0.12, 0.07]),
}));

const glints = Array.from({ length: 34 }, () => ({
  height: random() * 0.94, phase: random() * TAU,
  frequency: 1.1 + random() * 2.4, size: 2 + random() * 4.8,
}));

const IntroOverlay: React.FC<Props> = ({ onFinished, soundBlocked, recipientName, age }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dismissRef = useRef<() => void>(() => {});
  const [fading, setFading] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const finishedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) { onFinished(); return; }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const stackedLayout = window.matchMedia('(orientation: portrait), (max-width: 650px)');
    const shortLandscape = window.matchMedia('(orientation: landscape) and (max-height: 450px)');

    const shadeSteps = 8;
    const buckets: number[][] = Array.from({ length: palette.length * shadeSteps }, () => []);
    const bucketColors = buckets.map((_, i) =>
      'rgba(' + ink[Math.floor(i / shadeSteps)] + ',' + Math.pow((i % shadeSteps + 1) / shadeSteps, 1.3) + ')');
    const opacitySteps = Array.from({ length: 257 }, (_, i) =>
      clamp(Math.round(Math.pow(i / 256, 1 / 1.3) * shadeSteps) - 1, 0, shadeSteps - 1));

    let width = 0, height = 0, ratio = 1, compact = false;
    let centerX = 0, baseY = 0, scale = 1, verticalScale = 1;
    let background: HTMLCanvasElement | null = null;
    let playhead = reducedMotion.matches ? ASSEMBLED : 0;
    let lastTime = 0;
    let frame = 0;
    let pointerX = 0, pointerY = 0, driftX = 0, driftY = 0;
    let dismissed = false;
    let hintTimer = 0;

    function point(x: number, y: number, size: number, opacity: number, tint: number) {
      if (opacity < 0.033 || x < -15 || x > width + 15 || y < -15 || y > height + 15) return;
      const step = opacitySteps[Math.min(256, Math.round(opacity * 256))];
      buckets[tint * shadeSteps + step].push(x, y, size);
    }

    function paintPoints() {
      for (let i = 0; i < buckets.length; i++) {
        const batch = buckets[i];
        if (!batch.length) continue;
        ctx.fillStyle = bucketColors[i];
        for (let j = 0; j < batch.length; j += 3) {
          const size = batch[j + 2];
          ctx.fillRect(batch[j] - size / 2, batch[j + 1] - size / 2, size, size);
        }
        batch.length = 0;
      }
    }

    function makeGlow(tint: number) {
      const layer = document.createElement('canvas');
      layer.width = layer.height = 96;
      const brush = layer.getContext('2d')!;
      const glowGrad = brush.createRadialGradient(48, 48, 0, 48, 48, 48);
      glowGrad.addColorStop(0, 'rgba(255,250,242,.95)');
      glowGrad.addColorStop(0.1, 'rgba(' + ink[tint] + ',.70)');
      glowGrad.addColorStop(0.25, 'rgba(' + ink[tint] + ',.25)');
      glowGrad.addColorStop(0.56, 'rgba(' + ink[tint] + ',.055)');
      glowGrad.addColorStop(1, 'rgba(' + ink[tint] + ',0)');
      brush.fillStyle = glowGrad;
      brush.fillRect(0, 0, 96, 96);
      return layer;
    }

    const champagneGlow = makeGlow(0);
    const roseGlow = makeGlow(1);
    const creamGlow = makeGlow(4);

    function haze(brush: CanvasRenderingContext2D, x: number, y: number, radiusX: number, radiusY: number, stops: [number, string][]) {
      brush.save();
      brush.translate(x, y);
      brush.scale(radiusX, radiusY);
      const gradient = brush.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      brush.fillStyle = gradient;
      brush.fillRect(-1, -1, 2, 2);
      brush.restore();
    }

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      compact = stackedLayout.matches && !shortLandscape.matches;
      ratio = Math.min(window.devicePixelRatio || 1, compact ? 1.55 : 1.85);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      centerX = width * 0.5;
      const greetingEl = document.querySelector('.intro-greeting');
      const greetingTop = greetingEl ? greetingEl.getBoundingClientRect().top : height * 0.72;
      const availableTop = height * (compact ? 0.12 : 0.08);
      baseY = greetingTop - Math.max(20, height * (compact ? 0.025 : 0.035));
      scale = Math.min((baseY - availableTop) / 500, width / (compact ? 430 : 720), 2.0);
      scale = Math.max(0.12, scale);
      verticalScale = compact ? Math.min((baseY - availableTop) / 485, scale * 1.18) : scale;
      verticalScale = Math.max(0.12, verticalScale);

      background = document.createElement('canvas');
      background.width = canvas.width;
      background.height = canvas.height;
      const brush = background.getContext('2d', { alpha: false })!;
      brush.setTransform(ratio, 0, 0, ratio, 0, 0);

      // 丝绒暗夜紫蓝渐变基底
      const night = brush.createLinearGradient(0, 0, width * 0.25, height);
      night.addColorStop(0, '#1d122c');
      night.addColorStop(0.52, '#120b1f');
      night.addColorStop(1, '#0c0814');
      brush.fillStyle = night;
      brush.fillRect(0, 0, width, height);

      // 蛋糕与底座的香槟暖粉光晕
      haze(brush, centerX, baseY - 220 * scale, 390 * scale, 360 * scale,
        [[0, '#5a2d44cc'], [0.42, '#3a1f3299'], [0.74, '#21122055'], [1, '#21122000']]);
      haze(brush, centerX, baseY + 6 * scale, 480 * scale, 98 * scale,
        [[0, '#8c5d309a'], [0.46, '#59333c5a'], [1, '#26142000']]);

      // 柔和斜射庆典星光束
      for (const [location, slant, spread, colorHex] of [
        [0.20, -0.35, 0.13, '#e8b47038'],
        [0.32, -0.22, 0.12, '#ff8fb32b'],
        [0.44, -0.15, 0.17, '#e8b47026'],
        [0.68, 0.28, 0.15, '#ff8fb332'],
        [0.80, 0.16, 0.21, '#e8b47028'],
        [0.89, 0.32, 0.13, '#ffb6c924'],
      ] as [number, number, number, string][]) {
        brush.save();
        brush.translate(width * location, height * 0.11);
        brush.rotate(slant);
        haze(brush, 0, 0, Math.max(42, width * spread), height * 0.56,
          [[0, colorHex], [0.5, '#b068801a'], [1, '#b0688000']]);
        brush.restore();
      }
      render();
    }

    const projection = { x: 0, y: 0, depth: 1 };
    function project(x: number, y: number, z: number) {
      const cameraDepth = 0.988 * z - 0.155 * (y - 190);
      const factor = 935 / (935 - cameraDepth);
      projection.x = centerX + (x + driftX) * scale * factor;
      projection.y = baseY - (y * 0.988 + z * 0.155 - driftY) * verticalScale * factor;
      projection.depth = factor;
      return projection;
    }

    function glow(sprite: HTMLCanvasElement, x: number, y: number, size: number, opacity: number) {
      ctx.globalAlpha = clamp(opacity);
      ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      ctx.globalAlpha = 1;
    }

    function cross(x: number, y: number, size: number, opacity: number, color: string) {
      ctx.globalAlpha = clamp(opacity);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - size, y);
      ctx.quadraticCurveTo(x - 0.68, y - 0.55, x, y - size);
      ctx.quadraticCurveTo(x + 0.68, y - 0.55, x + size, y);
      ctx.quadraticCurveTo(x + 0.68, y + 0.55, x, y + size);
      ctx.quadraticCurveTo(x - 0.68, y + 0.55, x - size, y);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawStars(time: number, unit: number) {
      for (const star of stars) {
        const x = star.x * width + driftX * 0.18;
        const y = star.y * height + driftY * 0.18;
        const pulse = 0.72 + 0.28 * Math.sin(time * 1.4 + star.phase);
        point(x, y, star.size * unit, pulse * star.strength, star.tint);
        if (star.size > 1.85 && pulse > 0.8) {
          glow(creamGlow, x, y, star.size * 8.5 * unit, pulse * star.strength * 0.5);
        }
      }
      paintPoints();

      // 偶发许愿流星
      const passage = (time + 3) % 11.5;
      if (passage > 1.25 || time < ASSEMBLED || reducedMotion.matches) return;
      const fraction = passage / 1.25;
      const x = width * (0.24 + 0.48 * fraction);
      const y = height * (0.07 + 0.2 * fraction);
      const tail = Math.min(width * 0.15, 128) * Math.sin(Math.PI * fraction);
      const endY = y - tail * 0.36;
      const trail = ctx.createLinearGradient(x, y, x - tail - 0.01, endY);
      trail.addColorStop(0, '#fff0d6dd');
      trail.addColorStop(0.25, '#ff9ec070');
      trail.addColorStop(1, '#ffd89b00');
      ctx.strokeStyle = trail;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(x - tail, endY);
      ctx.lineTo(x, y);
      ctx.stroke();
      glow(creamGlow, x, y, 18 * unit, Math.sin(Math.PI * fraction));
    }

    function drawGround(time: number, unit: number, presence: number) {
      const orbit = time * 0.115;
      const stride = compact ? 2 : 1;
      for (let i = 0; i < dust.length; i += stride) {
        const mote = dust[i];
        const angle = mote.angle + orbit * (1.85 - mote.radius * 0.002) + mote.radius * 0.0085;
        const r = mote.radius + 8 * Math.sin(angle * 2 + mote.phase);
        const position = project(Math.cos(angle) * r, mote.height, Math.sin(angle) * r);
        const light = (0.64 + 0.36 * Math.sin(time * 2.6 + mote.phase)) * mote.strength;
        const rings = 0.48 + 0.52 * Math.pow(0.5 + 0.5 * Math.cos(r * 0.08 - angle * 1.5), 2);
        const fade = Math.max(0.18, 1 - mote.radius / 620);
        point(position.x, position.y, mote.size * unit * position.depth, light * rings * fade * presence, mote.tint);
      }
      paintPoints();

      // 托盘香槟金与玫瑰光环
      const ring = project(0, 0.5, 0);
      for (let i = 0; i < 7; i++) {
        const radius = (128 + i * 28) * scale;
        const sweep = orbit * (1.75 - i * 0.13) + i * 1.68;
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(255,214,152,${0.32 / (1 + i * 0.26) * presence})`
          : `rgba(255,146,184,${0.26 / (1 + i * 0.28) * presence})`;
        ctx.lineWidth = (0.9 - i * 0.045) * unit;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y + i * 1.8 * scale, radius, radius * 0.19, 0, sweep, sweep + 0.88 + i * 0.05);
        ctx.stroke();
      }
    }

    function drawRibbon(time: number, unit: number, spin: number) {
      const reveal = smooth(1.2, 3.7, time);
      if (reveal === 0) return;
      for (const front of [false, true]) {
        ctx.beginPath();
        let connected = false;
        for (let i = 0; i <= Math.ceil(420 * reveal); i++) {
          const h = i / 420;
          const theta = ribbonAngle(h, spin);
          const radius = cakeEnvelope(h) * 1.07;
          const z = Math.sin(theta) * radius;
          if ((z >= 0) !== front) {
            connected = false;
            continue;
          }
          const position = project(Math.cos(theta) * radius, h * CAKE_TOP + 4, z);
          if (connected) ctx.lineTo(position.x, position.y);
          else ctx.moveTo(position.x, position.y);
          connected = true;
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const [w, color] of [
          [13.0, 'rgba(255,142,182,.04)'],
          [6.0, 'rgba(255,204,142,.13)'],
          [2.4, 'rgba(255,226,180,.28)'],
          [0.95, 'rgba(255,248,236,.48)'],
        ] as [number, string][]) {
          ctx.globalAlpha = (front ? 0.88 : 0.4) * Math.min(1, reveal * 3);
          ctx.lineWidth = w * unit;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (reveal < 1) {
        const theta = ribbonAngle(reveal, spin);
        const radius = cakeEnvelope(reveal) * 1.07;
        const tip = project(Math.cos(theta) * radius, reveal * CAKE_TOP + 4, Math.sin(theta) * radius);
        const sparkle = Math.sin(Math.PI * reveal) * 0.95;
        glow(roseGlow, tip.x, tip.y, 98 * unit, sparkle);
        cross(tip.x, tip.y, 11 * unit, sparkle, '#fff6eb');
      }
    }

    function drawCandleFlames(time: number, unit: number, cosSpin: number, sinSpin: number) {
      const reveal = smooth(2.75, 4.25, time);
      if (!reveal) return;

      INTRO_CANDLES.forEach((c, idx) => {
        const rx = c.x * cosSpin - c.z * sinSpin;
        const rz = c.x * sinSpin + c.z * cosSpin;
        const flamePos = project(rx, CAKE_TOP + c.height + 16, rz);
        const flicker = 0.82 + 0.18 * Math.sin(time * 7.5 + idx * 1.9);
        const isCenter = idx === 0;
        const radius = (isCenter ? 15.5 : 11.5) * unit * flamePos.depth;
        const stagger = clamp((reveal - idx * 0.08) / 0.65);
        if (stagger <= 0) return;

        glow(champagneGlow, flamePos.x, flamePos.y, radius * 7.5, stagger * 0.58 * flicker);
        glow(isCenter ? creamGlow : roseGlow, flamePos.x, flamePos.y, radius * 3.4, stagger * 0.88 * flicker);
        cross(flamePos.x, flamePos.y, radius * 0.95, stagger * flicker, '#fff8eb');
      });
    }

    function drawCake(time: number, unit: number) {
      const spin = time * 0.175;
      const cosSpin = Math.cos(spin);
      const sinSpin = Math.sin(spin);
      const sinPulse = Math.sin(time * 2.6);
      const cosPulse = Math.cos(time * 2.6);
      const breathing = 1 + 0.009 * Math.sin(time * 1.3);
      const assembling = time < ASSEMBLED;
      const stride = compact ? 2 : 1;
      const pointUnit = unit * (compact ? 1.12 : 1.03);

      drawRibbon(time, unit, spin);

      for (let i = 0; i < cakePoints.length; i += stride) {
        const pt = cakePoints[i];
        let x = (pt.x * cosSpin - pt.z * sinSpin) * breathing;
        let z = (pt.x * sinSpin + pt.z * cosSpin) * breathing;
        const pulse = pt.phaseSin * cosPulse + pt.phaseCos * sinPulse;
        let altitude = pt.y + pulse * (pt.kind >= 2 ? 0.65 : 1.3);
        let reveal = 1;

        if (assembling) {
          const delay = clamp(pt.y / TOTAL_HEIGHT) * 0.95 + pt.delay;
          const arrival = smooth(delay, delay + 2.15, time);
          const incoming = pt.origin + time * (1.05 + 0.52 * pt.delay);
          const orbit = (1 - arrival) * pt.distance * (0.83 + arrival * 0.27);
          x = x * arrival + Math.cos(incoming) * orbit;
          z = z * arrival + Math.sin(incoming) * orbit * 0.58;
          altitude = mix(200 + pt.lift, altitude, arrival);
          reveal = (0.22 + 0.78 * arrival) * smooth(0, 0.62, time);
        }

        const position = project(x, altitude, z);
        const settled = pt.kind >= 2;
        const lit = clamp((settled ? 0.78 : 0.68) + z / 250, 0.36, 1.15);
        const twinkle = settled ? 0.9 + 0.1 * pulse : 0.75 + 0.25 * pulse;
        const size = pt.size * (settled ? pointUnit : unit) * position.depth;
        point(position.x, position.y, size, pt.brightness * twinkle * lit * reveal, pt.tint);
      }
      paintPoints();

      // 丝带游走星闪
      const ribbonReady = smooth(1.55, 3.6, time);
      for (const glint of glints) {
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * glint.frequency + glint.phase), 11);
        if (pulse * ribbonReady < 0.16) continue;
        const theta = ribbonAngle(glint.height, spin);
        const radius = cakeEnvelope(glint.height) * 1.07;
        const z = Math.sin(theta) * radius;
        const position = project(Math.cos(theta) * radius, glint.height * CAKE_TOP + 4, z);
        const brightness = pulse * ribbonReady * clamp(0.68 + z / 260, 0.25, 1);
        const size = glint.size * unit;
        glow(glint.phase > 3 ? champagneGlow : roseGlow, position.x, position.y, size * 5.6, brightness * 0.68);
        cross(position.x, position.y, size, brightness * 0.85, '#fff6eb');
      }

      drawCandleFlames(time, unit, cosSpin, sinSpin);
    }

    function drawConfetti(time: number, unit: number) {
      const stride = compact ? 2 : 1;
      for (let i = 0; i < confetti.length; i += stride) {
        const flake = confetti[i];
        const path = (flake.y + time * flake.speed) % 1;
        const swing = Math.sin(time * 0.85 + flake.phase);
        const x = width * (flake.x + swing * flake.sway) + driftX * 0.4;
        const y = path * (height + 36) - 18;
        const fade = smooth(0, 0.08, path) * (1 - smooth(0.91, 1, path));
        const brightness = fade * flake.strength * (0.82 + 0.18 * swing);
        const nearCake = Math.abs(x - centerX) < scale * 185 && y < baseY && y > baseY - TOTAL_HEIGHT * verticalScale;
        if (flake.sparkle && !nearCake) {
          cross(x, y, (2.4 + flake.size) * unit, brightness * 0.78, flake.tint === 1 ? '#ffc4d8' : '#fff0d6');
        } else {
          point(x, y, flake.size * unit, brightness, flake.tint);
          if (flake.size > 2.15 && !nearCake) glow(roseGlow, x, y, 16 * unit, brightness * 0.26);
        }
      }
      paintPoints();
    }

    function render() {
      if (!background) return;
      const unit = clamp(scale, 0.62, 1.46);
      const presence = 0.3 + smooth(0.25, 2.9, playhead) * 0.7;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(background, 0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      drawStars(playhead, unit);
      drawGround(playhead, unit, presence);
      drawCake(playhead, unit);
      drawConfetti(playhead, unit);
      ctx.globalCompositeOperation = 'source-over';
    }

    function dismiss() {
      if (dismissed) return;
      dismissed = true;
      setFading(true);
      window.setTimeout(() => {
        if (!finishedRef.current) {
          finishedRef.current = true;
          onFinished();
        }
      }, FADE_MS);
    }
    dismissRef.current = dismiss;

    function tick(now: number) {
      frame = 0;
      if (document.hidden) return;
      const elapsed = lastTime ? Math.min((now - lastTime) / 1000, 0.064) : 0;
      lastTime = now;
      playhead += elapsed;
      const follow = 1 - Math.exp(-elapsed * 4);
      driftX = mix(driftX, pointerX, follow);
      driftY = mix(driftY, pointerY, follow);
      render();

      if (playhead >= ASSEMBLED && !hintVisible) setHintVisible(true);
      if (playhead >= ASSEMBLED + HOLD_SECONDS && !dismissed) {
        dismiss();
        return;
      }
      frame = requestAnimationFrame(tick);
    }

    function schedule() {
      lastTime = 0;
      if (frame) cancelAnimationFrame(frame);
      frame = !document.hidden ? requestAnimationFrame(tick) : 0;
    }

    function handleClick() {
      if (dismissed) return;
      if (playhead < ASSEMBLED) {
        playhead = ASSEMBLED;
        setHintVisible(true);
        render();
      } else {
        dismiss();
      }
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerType === 'touch' || reducedMotion.matches) return;
      pointerX = (event.clientX / width - 0.5) * 22;
      pointerY = (event.clientY / height - 0.5) * 12;
    }
    function handlePointerLeave() { pointerX = pointerY = 0; }
    function handleVisibility() { schedule(); }

    canvas.addEventListener('click', handleClick);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('resize', resize);

    resize();

    if (reducedMotion.matches) {
      render();
      hintTimer = window.setTimeout(dismiss, 1600);
    } else {
      schedule();
    }

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(hintTimer);
      canvas.removeEventListener('click', handleClick);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', resize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[100] transition-opacity duration-[1300ms] ease-out ${fading ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      style={{ background: '#0c0814' }}
      aria-hidden={fading}
    >
      <canvas ref={canvasRef} className="intro-canvas absolute inset-0 w-full h-full block" style={{ touchAction: 'manipulation' }} />

      {/* 暗角 */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse at 50% 44%, transparent 53%, rgba(8,4,14,0.64) 100%)' }}
      />

      {/* 生日问候语 */}
      <header className="intro-greeting absolute text-center pointer-events-none"
              style={{ left: 'max(18px, env(safe-area-inset-left))', right: 'max(18px, env(safe-area-inset-right))', bottom: 'clamp(38px, 6.2vh, 86px)' }}>
        <h1 className="font-display italic m-0"
            style={{
              fontWeight: 500,
              fontSize: 'clamp(35px, 5.25vw, 79px)',
              letterSpacing: '-0.02em',
              lineHeight: 1.09,
              color: '#fff4e4',
              textShadow: '0 2px 10px #1c0f1a, 0 0 28px rgba(255,160,192,0.45)'
            }}>
          {age ? `Happy ${formatOrdinalAge(age)} Birthday` : 'Happy Birthday'}
        </h1>
        <p className="m-0 mt-1.5"
           style={{
             color: '#f7d8b5',
             fontSize: 'clamp(11px, 1.02vw, 15px)',
             letterSpacing: '.22em',
             lineHeight: 1.65,
             textShadow: '0 2px 8px #0c0814'
           }}>
          {recipientName ? `致 ${recipientName} · 灵蛇衔星，愿今夜的烛光点亮你所有的心愿。` : '灵蛇衔星 · 愿今夜的烛光，点亮你所有的心愿。'}
        </p>
        <p className={`m-0 mt-3 text-[11px] tracking-[.3em] text-amber-200/75 transition-opacity duration-700 ${hintVisible ? 'opacity-100 shimmer' : 'opacity-0'}`}>
          {soundBlocked ? '🔇 浏览器拦截了自动发声 · 点击任意处进入并开启音乐' : '点击任意处 · 进入璀璨生日蛋糕'}
        </p>
      </header>

      {/* 跳过按钮 */}
      <button
        type="button"
        onClick={() => dismissRef.current()}
        className="absolute top-4 right-4 z-10 px-3.5 py-1.5 rounded-full border border-pink-200/30 bg-black/50 text-amber-200/85 text-xs tracking-widest backdrop-blur-md hover:border-pink-300/70 hover:text-amber-100 transition-colors cursor-pointer"
        style={{ fontFamily: "'Noto Serif SC', serif" }}
      >
        跳过 ›
      </button>
    </div>
  );
};

export default IntroOverlay;
