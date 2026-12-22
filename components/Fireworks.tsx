import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { playFireworkSound } from '../lib/soundEffects';
import { getEightPointStarTexture, getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  trigger: number;
  lite?: boolean;
}

const MAX_BURSTS = 10;

// 复刻视频 00:13–00:16 的招牌双体系烟花配色：
// 前半波「大朵鎏金菊花 / 金棕冠冕」，后半波「绚丽五彩垂柳星瀑」
interface FireworkTheme {
  head: string;
  mid: string;
  tail: string;
  flash: string;
  isWillow: boolean;
}

const GOLDEN_THEMES: FireworkTheme[] = [
  { head: '#ffffff', mid: '#ffe082', tail: '#ff9b38', flash: '#ffe29a', isWillow: false }, // 经典鎏金大菊花
  { head: '#fffaf0', mid: '#ffd26a', tail: '#ff8a4c', flash: '#ffd68a', isWillow: true },  // 锦冠鎏金垂柳
  { head: '#ffffff', mid: '#ffe6a8', tail: '#ff96b8', flash: '#ffd0c4', isWillow: false }, // 香槟玫瑰金星菊
];

const RAINBOW_WILLOW_THEMES: FireworkTheme[] = [
  { head: '#fffbe8', mid: '#ffd866', tail: '#ff8c2e', flash: '#ffe08a', isWillow: true }, // 鎏金垂柳
  { head: '#fff0f6', mid: '#ff6e9c', tail: '#ff2e6d', flash: '#ff8cb4', isWillow: true }, // 玫红星瀑
  { head: '#ebfff7', mid: '#5ef2ad', tail: '#18b878', flash: '#7cf5be', isWillow: true }, // 翠绿霓虹柳
  { head: '#eefaff', mid: '#62d4ff', tail: '#287cff', flash: '#88e0ff', isWillow: true }, // 冰蓝星河柳
  { head: '#fff4eb', mid: '#ff9452', tail: '#e84438', flash: '#ffaa72', isWillow: true }, // 炽橙流火柳
  { head: '#f6eeff', mid: '#c688ff', tail: '#7848ff', flash: '#d6a4ff', isWillow: true }, // 梦幻紫罗兰柳
];

// 共享的解析物理轨迹 GLSL 函数（让连续发光细丝 LineSegments 与高光火花 Points 严格零误差重合！）
const SHARED_PHYSICS_GLSL = /* glsl */ `
  uniform float uAge;
  uniform vec4 uStart[${MAX_BURSTS}];     // xyz = launch start, w = delay
  uniform vec4 uApex[${MAX_BURSTS}];      // xyz = burst apex,   w = launchDuration
  uniform vec4 uParams[${MAX_BURSTS}];    // x = explodeDur, y = dragK, z = gravity, w = trailDur
  uniform vec3 uColorHead[${MAX_BURSTS}];
  uniform vec3 uColorMid[${MAX_BURSTS}];
  uniform vec3 uColorTail[${MAX_BURSTS}];

  // 常量索引查询（确保在所有 Windows ANGLE / DirectX / 移动端 WebGL 驱动上 100% 稳定编译）
  vec4 getStart(int b) {
    if (b == 0) return uStart[0]; if (b == 1) return uStart[1]; if (b == 2) return uStart[2];
    if (b == 3) return uStart[3]; if (b == 4) return uStart[4]; if (b == 5) return uStart[5];
    if (b == 6) return uStart[6]; if (b == 7) return uStart[7]; if (b == 8) return uStart[8];
    return uStart[9];
  }
  vec4 getApex(int b) {
    if (b == 0) return uApex[0]; if (b == 1) return uApex[1]; if (b == 2) return uApex[2];
    if (b == 3) return uApex[3]; if (b == 4) return uApex[4]; if (b == 5) return uApex[5];
    if (b == 6) return uApex[6]; if (b == 7) return uApex[7]; if (b == 8) return uApex[8];
    return uApex[9];
  }
  vec4 getParams(int b) {
    if (b == 0) return uParams[0]; if (b == 1) return uParams[1]; if (b == 2) return uParams[2];
    if (b == 3) return uParams[3]; if (b == 4) return uParams[4]; if (b == 5) return uParams[5];
    if (b == 6) return uParams[6]; if (b == 7) return uParams[7]; if (b == 8) return uParams[8];
    return uParams[9];
  }
  vec3 getColorHead(int b) {
    if (b == 0) return uColorHead[0]; if (b == 1) return uColorHead[1]; if (b == 2) return uColorHead[2];
    if (b == 3) return uColorHead[3]; if (b == 4) return uColorHead[4]; if (b == 5) return uColorHead[5];
    if (b == 6) return uColorHead[6]; if (b == 7) return uColorHead[7]; if (b == 8) return uColorHead[8];
    return uColorHead[9];
  }
  vec3 getColorMid(int b) {
    if (b == 0) return uColorMid[0]; if (b == 1) return uColorMid[1]; if (b == 2) return uColorMid[2];
    if (b == 3) return uColorMid[3]; if (b == 4) return uColorMid[4]; if (b == 5) return uColorMid[5];
    if (b == 6) return uColorMid[6]; if (b == 7) return uColorMid[7]; if (b == 8) return uColorMid[8];
    return uColorMid[9];
  }
  vec3 getColorTail(int b) {
    if (b == 0) return uColorTail[0]; if (b == 1) return uColorTail[1]; if (b == 2) return uColorTail[2];
    if (b == 3) return uColorTail[3]; if (b == 4) return uColorTail[4]; if (b == 5) return uColorTail[5];
    if (b == 6) return uColorTail[6]; if (b == 7) return uColorTail[7]; if (b == 8) return uColorTail[8];
    return uColorTail[9];
  }

  // 计算单颗烟花星体在爆炸后 tau 秒时的解析位置（空气指数阻尼 + 重力自然下垂）
  vec3 evalBurstPos(vec3 apex, vec3 vel, float tau, float dragK, float grav, float phase) {
    float t = max(0.0, tau);
    float disp = (1.0 - exp(-dragK * t)) / max(0.25, dragK);
    // 末端轻微风拂摇曳感，还原真实垂柳烟花丝带
    float sway = sin(t * 2.2 + phase) * 0.08 * t * t;
    return apex + vel * disp + vec3(sway, -0.5 * grav * t * t, cos(t * 1.9 + phase) * 0.05 * t * t);
  }

  // 计算升空阶段火箭弧线位置
  vec3 evalLaunchPos(vec3 startP, vec3 apexP, float u) {
    float cu = clamp(u, 0.0, 1.0);
    float ease = 1.0 - pow(1.0 - cu, 2.0);
    vec3 p = mix(startP, apexP, ease);
    p.x += sin(cu * 3.14159265) * 0.35;
    return p;
  }
`;

// 1. 连续丝滑垂柳光丝着色器（THREE.LineSegments，100% GPU 解析生成拖尾曲线）
const TRAIL_LINE_VERTEX_SHADER = /* glsl */ `
  attribute float aBurstIdx;
  attribute vec3 aVel;
  attribute float aTrailFrac; // 0.0 = 亮白头部, 1.0 = 渐隐尾尖
  attribute float aPhase;
  attribute float aIsRocket;  // 1.0 = 升空光箭拖尾, 0.0 = 爆炸垂柳丝线

  ${SHARED_PHYSICS_GLSL}

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    int b = int(aBurstIdx + 0.5);
    vec4 startInfo = getStart(b);
    vec4 apexInfo  = getApex(b);
    vec4 param     = getParams(b);
    vec3 colHead   = getColorHead(b);
    vec3 colMid    = getColorMid(b);
    vec3 colTail   = getColorTail(b);

    float delay     = startInfo.w;
    float launchDur = apexInfo.w;
    float expDur    = param.x;
    float dragK     = param.y;
    float grav      = param.z;
    float trailDur  = param.w;

    float localT = uAge - delay;
    vec3 worldPos = vec3(0.0, -999.0, 0.0);
    vec3 col = vec3(1.0);
    float alpha = 0.0;

    if (aIsRocket > 0.5) {
      // 升空拖尾光箭
      if (localT > 0.0 && localT < launchDur + 0.14) {
        float u = clamp((localT - aTrailFrac * 0.14) / max(0.05, launchDur), 0.0, 1.0);
        worldPos = evalLaunchPos(startInfo.xyz, apexInfo.xyz, u);
        float headFade = 1.0 - smoothstep(launchDur, launchDur + 0.14, localT);
        alpha = pow(1.0 - aTrailFrac, 1.45) * headFade * 0.92;
        col = mix(vec3(1.0, 0.97, 0.88), colMid, aTrailFrac * 0.85) * 1.45;
      }
    } else {
      // 爆炸垂柳 / 菊花丝线拖尾
      float expT = localT - launchDur;
      if (expT > 0.0 && expT < expDur + trailDur) {
        float tau = max(0.0, expT - aTrailFrac * trailDur);
        float headProg = clamp(expT / max(0.1, expDur), 0.0, 1.0);
        float segProg  = clamp(tau / max(0.1, expDur), 0.0, 1.0);

        worldPos = evalBurstPos(apexInfo.xyz, aVel, tau, dragK, grav, aPhase);

        // 头部纯白耀眼 → 中段鲜艳主色 → 尾端温暖金/深色柔化消散
        vec3 segCol = aTrailFrac < 0.28
          ? mix(colHead, colMid, aTrailFrac / 0.28)
          : mix(colMid, colTail, (aTrailFrac - 0.28) / 0.72);

        // 末段呈现精致金粉闪烁（Brocade Crackle）
        float crackle = headProg > 0.52
          ? (0.62 + 0.38 * sin(uAge * 26.0 + aPhase * 7.0))
          : 1.0;

        float lifeFade = pow(max(0.0, 1.0 - segProg), 1.25);
        float tailTaper = pow(max(0.0, 1.0 - aTrailFrac), 1.35);
        float startMask = smoothstep(0.0, 0.04, expT - aTrailFrac * trailDur * 0.35);

        // 爆炸初瞬亮度拔高，驱动 Bloom 泛出真实烟花辉光
        float boost = 1.25 + (1.0 - headProg) * 0.85;
        col = segCol * boost;
        alpha = tailTaper * lifeFade * startMask * crackle * 0.92;
      }
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
    vColor = col;
    vAlpha = clamp(alpha, 0.0, 1.0);
  }
`;

const TRAIL_LINE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.008) discard;
    gl_FragColor = vec4(vColor, vAlpha);
  }
`;

// 2. 耀眼星核弹头 + 拖尾星尘光珠着色器（THREE.Points，赋予垂柳丝线立体厚度与璀璨爆闪星芒）
const SPARK_POINTS_VERTEX_SHADER = /* glsl */ `
  attribute float aBurstIdx;
  attribute vec3 aVel;
  attribute float aTrailFrac;
  attribute float aSize;
  attribute float aPhase;
  attribute float aIsRocket;

  uniform float uPixelRatio;

  ${SHARED_PHYSICS_GLSL}

  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsHead;

  void main() {
    int b = int(aBurstIdx + 0.5);
    vec4 startInfo = getStart(b);
    vec4 apexInfo  = getApex(b);
    vec4 param     = getParams(b);
    vec3 colHead   = getColorHead(b);
    vec3 colMid    = getColorMid(b);
    vec3 colTail   = getColorTail(b);

    float delay     = startInfo.w;
    float launchDur = apexInfo.w;
    float expDur    = param.x;
    float dragK     = param.y;
    float grav      = param.z;
    float trailDur  = param.w;

    float localT = uAge - delay;
    vec3 worldPos = vec3(0.0, -999.0, 0.0);
    vec3 col = vec3(1.0);
    float alpha = 0.0;
    float sizePx = 1.0;
    float isHead = aTrailFrac < 0.03 ? 1.0 : 0.0;

    if (aIsRocket > 0.5) {
      if (localT > 0.0 && localT < launchDur) {
        float u = clamp((localT - aTrailFrac * 0.12) / max(0.05, launchDur), 0.0, 1.0);
        worldPos = evalLaunchPos(startInfo.xyz, apexInfo.xyz, u);
        alpha = pow(1.0 - aTrailFrac, 1.6);
        col = mix(vec3(1.0, 0.98, 0.9), colMid, aTrailFrac) * 1.6;
        sizePx = aSize * (1.25 - aTrailFrac * 0.7);
      }
    } else {
      float expT = localT - launchDur;
      if (expT > 0.0 && expT < expDur + trailDur) {
        float tau = max(0.0, expT - aTrailFrac * trailDur);
        float headProg = clamp(expT / max(0.1, expDur), 0.0, 1.0);
        float segProg  = clamp(tau / max(0.1, expDur), 0.0, 1.0);

        worldPos = evalBurstPos(apexInfo.xyz, aVel, tau, dragK, grav, aPhase);

        // 拖尾星尘带一点自然离散，营造丰盈柔雾光瀑感
        float jitter = aTrailFrac * 0.16;
        worldPos.x += sin(aPhase * 11.0 + aTrailFrac * 18.0) * jitter;
        worldPos.y += cos(aPhase * 9.0 + aTrailFrac * 15.0) * jitter;

        vec3 segCol = aTrailFrac < 0.22
          ? mix(colHead, colMid, aTrailFrac / 0.22)
          : mix(colMid, colTail, (aTrailFrac - 0.22) / 0.78);

        float strobe = headProg > 0.45
          ? (0.45 + 0.55 * pow(0.5 + 0.5 * sin(uAge * 28.0 + aPhase * 9.0), 2.0))
          : 1.0;

        float lifeFade = pow(max(0.0, 1.0 - segProg), 1.35);
        float tailFade = pow(max(0.0, 1.0 - aTrailFrac), 1.2);
        float startMask = smoothstep(0.0, 0.035, expT - aTrailFrac * trailDur * 0.35);

        col = segCol * (isHead > 0.5 ? 1.85 : 1.25);
        alpha = lifeFade * tailFade * startMask * strobe * (isHead > 0.5 ? 1.0 : 0.72);
        sizePx = aSize * (isHead > 0.5 ? (1.15 - headProg * 0.45) : (0.72 * (1.0 - aTrailFrac * 0.55)));
      }
    }

    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float dist = max(5.0, -mvPosition.z);
    gl_PointSize = alpha > 0.01 ? clamp(sizePx * uPixelRatio * (340.0 / dist), 1.2, 26.0) : 0.0;

    vColor = col;
    vAlpha = clamp(alpha, 0.0, 1.0);
    vIsHead = isHead;
  }
`;

const SPARK_POINTS_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsHead;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 26.0);
    float halo = exp(-d * d * 6.5) * 0.55;

    // 弹头星体带锐利微十字星芒
    float ax = abs(uv.x);
    float ay = abs(uv.y);
    float ray = vIsHead * (exp(-ax * 18.0) * exp(-ay * 4.2) + exp(-ay * 18.0) * exp(-ax * 4.2)) * 0.48;

    vec3 finalCol = mix(vColor, vec3(1.0, 0.99, 0.95), core * 0.55 + ray * 0.65);
    gl_FragColor = vec4(finalCol, (core + halo + ray) * vAlpha);
  }
`;

interface FlashMeta {
  apex: THREE.Vector3;
  explodeAt: number;
  color: THREE.Color;
  scale: number;
}

/**
 * 电影级 3D 垂柳 & 鎏金菊花粒子烟花秀（100% GPU 着色器驱动，零 CPU 逐帧计算，复刻视频 00:13–00:16）：
 * - 第一波：左右高空绽放盛大「鎏金菊花 / 金冠垂柳」立体星爆
 * - 第二波：横跨天际的「五彩垂柳星瀑」弧形齐放（鎏金/玫红/翠绿/冰蓝/炽橙/星紫，长拖尾下垂 + 末段金粉爆闪）
 */
const Fireworks: React.FC<Props> = ({ trigger, lite = false }) => {
  const { gl } = useThree();
  const burstCount = lite ? 6 : MAX_BURSTS;
  const sparksPerBurst = lite ? 68 : 108;
  const lineSteps = lite ? 10 : 14;
  const dotSteps = lite ? 6 : 9;

  const haloTex = useMemo(() => getHaloGlowTexture(), []);
  const eightTex = useMemo(() => getEightPointStarTexture(), []);

  const flashGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const flashMetaRef = useRef<FlashMeta[]>(
    Array.from({ length: MAX_BURSTS }, () => ({
      apex: new THREE.Vector3(0, -999, 0),
      explodeAt: -999,
      color: new THREE.Color('#ffe08a'),
      scale: 6.5,
    }))
  );

  const lastTriggerRef = useRef(trigger);
  const ageRef = useRef(99);

  // 初始化共享 Uniform 数组（固定长度 MAX_BURSTS，便于 GLSL 编译一次复用）
  const sharedUniforms = useMemo(() => {
    const startArr = Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4(0, -10, -14, 999));
    const apexArr = Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4(0, 10, -14, 0.55));
    const paramArr = Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4(2.6, 1.3, 2.8, 0.52));
    const headArr = Array.from({ length: MAX_BURSTS }, () => new THREE.Color('#ffffff'));
    const midArr = Array.from({ length: MAX_BURSTS }, () => new THREE.Color('#ffe082'));
    const tailArr = Array.from({ length: MAX_BURSTS }, () => new THREE.Color('#ff9838'));
    return {
      uAge: { value: 99 },
      uStart: { value: startArr },
      uApex: { value: apexArr },
      uParams: { value: paramArr },
      uColorHead: { value: headArr },
      uColorMid: { value: midArr },
      uColorTail: { value: tailArr },
    };
  }, []);

  // 预生成全部烟花丝线（LineSegments）与星核光珠（Points）几何体（每发包含外层主冠 + 内层副芯 + 升空火箭）
  const { lineGeo, pointsGeo } = useMemo(() => {
    // 预计算每发烟花的球面速度矢量（采用黄金螺旋球面分布 + 自然扰动，花型比纯随机均匀饱满 3 倍！）
    const rocketSegsPerBurst = 8;
    const totalLineSegs = burstCount * (sparksPerBurst * lineSteps + rocketSegsPerBurst);
    const totalLineVerts = totalLineSegs * 2;

    const lPos = new Float32Array(totalLineVerts * 3);
    const lBurst = new Float32Array(totalLineVerts);
    const lVel = new Float32Array(totalLineVerts * 3);
    const lFrac = new Float32Array(totalLineVerts);
    const lPhase = new Float32Array(totalLineVerts);
    const lRocket = new Float32Array(totalLineVerts);

    const rocketDotsPerBurst = 8;
    const totalPoints = burstCount * (sparksPerBurst * dotSteps + rocketDotsPerBurst);
    const pPos = new Float32Array(totalPoints * 3);
    const pBurst = new Float32Array(totalPoints);
    const pVel = new Float32Array(totalPoints * 3);
    const pFrac = new Float32Array(totalPoints);
    const pSize = new Float32Array(totalPoints);
    const pPhase = new Float32Array(totalPoints);
    const pRocket = new Float32Array(totalPoints);

    let lv = 0;
    let pv = 0;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let b = 0; b < burstCount; b++) {
      // 1. 升空光箭线段与星核
      for (let r = 0; r < rocketSegsPerBurst; r++) {
        const f0 = r / rocketSegsPerBurst;
        const f1 = (r + 1) / rocketSegsPerBurst;
        for (const f of [f0, f1]) {
          lBurst[lv] = b;
          lFrac[lv] = f;
          lPhase[lv] = b * 1.7;
          lRocket[lv] = 1;
          lv++;
        }
      }
      for (let r = 0; r < rocketDotsPerBurst; r++) {
        pBurst[pv] = b;
        pFrac[pv] = r / rocketDotsPerBurst;
        pSize[pv] = r === 0 ? 0.24 : 0.14;
        pPhase[pv] = b * 1.7 + r;
        pRocket[pv] = 1;
        pv++;
      }

      // 2. 爆炸星体丝线与星珠（前 76% 外层宏大球冠，后 24% 内层璀璨副芯）
      const outerCount = Math.floor(sparksPerBurst * 0.76);
      for (let i = 0; i < sparksPerBurst; i++) {
        const isInner = i >= outerCount;
        const idxInLayer = isInner ? i - outerCount : i;
        const layerTotal = isInner ? sparksPerBurst - outerCount : outerCount;

        // 黄金螺旋均匀球面分布 + 轻微随机微扰，形成饱满大气的菊花/垂柳冠型
        const yUnit = 1 - ((idxInLayer + 0.5) / layerTotal) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - yUnit * yUnit));
        const theta = goldenAngle * idxInLayer + b * 2.13 + (Math.random() - 0.5) * 0.22;
        const dy = THREE.MathUtils.clamp(yUnit + (Math.random() - 0.5) * 0.14, -1, 1);

        const speedBase = isInner
          ? 4.4 + Math.random() * 1.5
          : 7.4 + Math.random() * 2.6;
        // 微微向上抛射偏置，让垂柳烟花先优雅上扬再成瀑布垂落
        const vx = Math.cos(theta) * radiusAtY * speedBase;
        const vy = dy * speedBase + 1.15;
        const vz = Math.sin(theta) * radiusAtY * speedBase;

        const phase = Math.random() * Math.PI * 2;
        const headSize = isInner ? 0.14 + Math.random() * 0.06 : 0.18 + Math.random() * 0.09;

        // 连续 lineSteps 段组成光滑弯曲垂柳丝线
        for (let s = 0; s < lineSteps; s++) {
          const f0 = s / lineSteps;
          const f1 = (s + 1) / lineSteps;
          for (const f of [f0, f1]) {
            lBurst[lv] = b;
            lVel[lv * 3] = vx;
            lVel[lv * 3 + 1] = vy;
            lVel[lv * 3 + 2] = vz;
            lFrac[lv] = f;
            lPhase[lv] = phase;
            lRocket[lv] = 0;
            lv++;
          }
        }

        // 沿同条丝线分布 dotSteps 颗高光星核与流光微尘
        for (let d = 0; d < dotSteps; d++) {
          const frac = Math.pow(d / Math.max(1, dotSteps - 1), 1.25);
          pBurst[pv] = b;
          pVel[pv * 3] = vx;
          pVel[pv * 3 + 1] = vy;
          pVel[pv * 3 + 2] = vz;
          pFrac[pv] = frac;
          pSize[pv] = d === 0 ? headSize : headSize * (0.58 + Math.random() * 0.25);
          pPhase[pv] = phase + d * 0.37;
          pRocket[pv] = 0;
          pv++;
        }
      }
    }

    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
    lg.setAttribute('aBurstIdx', new THREE.BufferAttribute(lBurst, 1));
    lg.setAttribute('aVel', new THREE.BufferAttribute(lVel, 3));
    lg.setAttribute('aTrailFrac', new THREE.BufferAttribute(lFrac, 1));
    lg.setAttribute('aPhase', new THREE.BufferAttribute(lPhase, 1));
    lg.setAttribute('aIsRocket', new THREE.BufferAttribute(lRocket, 1));

    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pg.setAttribute('aBurstIdx', new THREE.BufferAttribute(pBurst, 1));
    pg.setAttribute('aVel', new THREE.BufferAttribute(pVel, 3));
    pg.setAttribute('aTrailFrac', new THREE.BufferAttribute(pFrac, 1));
    pg.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    pg.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
    pg.setAttribute('aIsRocket', new THREE.BufferAttribute(pRocket, 1));

    return { lineGeo: lg, pointsGeo: pg };
  }, [burstCount, sparksPerBurst, lineSteps, dotSteps]);

  const lineMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: TRAIL_LINE_VERTEX_SHADER,
        fragmentShader: TRAIL_LINE_FRAGMENT_SHADER,
        uniforms: sharedUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [sharedUniforms]
  );

  const pointsMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SPARK_POINTS_VERTEX_SHADER,
        fragmentShader: SPARK_POINTS_FRAGMENT_SHADER,
        uniforms: {
          ...sharedUniforms,
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [sharedUniforms]
  );

  useEffect(() => {
    return () => {
      lineGeo.dispose();
      pointsGeo.dispose();
      lineMat.dispose();
      pointsMat.dispose();
    };
  }, [lineGeo, pointsGeo, lineMat, pointsMat]);

  // 编排一场两段式大片烟花秀：
  // 第一波（0–1.4s）：左右高空 4 朵大朵鎏金菊花 & 金冠垂柳（对应 00:13）
  // 第二波（1.7–3.2s）：横跨天幕 6 朵五彩垂柳弧形星瀑齐放（对应 00:14–00:16）
  const spawnShow = () => {
    const startArr = sharedUniforms.uStart.value as THREE.Vector4[];
    const apexArr = sharedUniforms.uApex.value as THREE.Vector4[];
    const paramArr = sharedUniforms.uParams.value as THREE.Vector4[];
    const headArr = sharedUniforms.uColorHead.value as THREE.Color[];
    const midArr = sharedUniforms.uColorMid.value as THREE.Color[];
    const tailArr = sharedUniforms.uColorTail.value as THREE.Color[];

    const goldenWaveCount = lite ? 2 : 4;
    const willowWaveCount = burstCount - goldenWaveCount;

    for (let b = 0; b < burstCount; b++) {
      let apexX = 0;
      let apexY = 9.5;
      let apexZ = -13;
      let delay = 0;
      let launchDur = 0.56;
      let theme: FireworkTheme;

      if (b < goldenWaveCount) {
        // 第一波：左右对称大气鎏金菊花 / 金冠
        const side = b % 2 === 0 ? -1 : 1;
        apexX = side * (6.8 + (b >= 2 ? 4.4 : 0) + (Math.random() - 0.5) * 2.2);
        apexY = 8.4 + (b >= 2 ? 2.4 : 0.8) + Math.random() * 1.8;
        apexZ = -14.5 + Math.random() * 4.0;
        delay = b * 0.42 + Math.random() * 0.1;
        launchDur = 0.52;
        theme = GOLDEN_THEMES[b % GOLDEN_THEMES.length];
      } else {
        // 第二波：横跨天际的五彩垂柳星瀑弧形齐放！
        const wIdx = b - goldenWaveCount;
        const norm = willowWaveCount > 1 ? wIdx / (willowWaveCount - 1) : 0.5; // 0..1 左→右
        const arc = Math.sin(norm * Math.PI); // 中高两侧微拱的宏大礼花幕墙
        apexX = THREE.MathUtils.lerp(-13.8, 13.8, norm) + (Math.random() - 0.5) * 1.4;
        apexY = 8.2 + arc * 3.8 + (Math.random() - 0.5) * 1.1;
        apexZ = -15.5 + (Math.random() - 0.5) * 3.2;
        // 中间向两侧波浪式或轻微错峰齐放，极具庆典层次感
        delay = 1.65 + Math.abs(norm - 0.5) * 0.95 + Math.random() * 0.16;
        launchDur = 0.58;
        theme = RAINBOW_WILLOW_THEMES[wIdx % RAINBOW_WILLOW_THEMES.length];
      }

      const startX = apexX * 0.62;
      const startY = -5.2;
      const startZ = apexZ + 1.5;

      const isWillow = theme.isWillow;
      const explodeDur = isWillow ? 3.25 + Math.random() * 0.45 : 2.65 + Math.random() * 0.35;
      const dragK = isWillow ? 1.18 : 1.52;
      const gravity = isWillow ? 3.25 : 2.15;
      const trailDur = isWillow ? 0.62 : 0.38;

      startArr[b].set(startX, startY, startZ, delay);
      apexArr[b].set(apexX, apexY, apexZ, launchDur);
      paramArr[b].set(explodeDur, dragK, gravity, trailDur);
      headArr[b].set(theme.head);
      midArr[b].set(theme.mid);
      tailArr[b].set(theme.tail);

      flashMetaRef.current[b].apex.set(apexX, apexY, apexZ);
      flashMetaRef.current[b].explodeAt = delay + launchDur;
      flashMetaRef.current[b].color.set(theme.flash);
      flashMetaRef.current[b].scale = isWillow ? 7.4 : 8.6;

      playFireworkSound(delay + launchDur);
    }

    // 多余槽位设为远期不触发
    for (let b = burstCount; b < MAX_BURSTS; b++) {
      startArr[b].set(0, -10, -14, 999);
      flashMetaRef.current[b].explodeAt = -999;
    }

    ageRef.current = 0;
    sharedUniforms.uAge.value = 0;
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    pointsMat.uniforms.uPixelRatio.value = gl.getPixelRatio();

    if (trigger !== lastTriggerRef.current) {
      lastTriggerRef.current = trigger;
      if (trigger > 0) {
        spawnShow();
      }
    }

    if (ageRef.current < 12) {
      ageRef.current += dt;
      sharedUniforms.uAge.value = ageRef.current;
    }

    const age = ageRef.current;
    // 更新每朵烟花爆开瞬间的中心柔光闪耀（0.48s 璀璨闪光后平滑淡出）
    for (let b = 0; b < burstCount; b++) {
      const grp = flashGroupRefs.current[b];
      if (!grp) continue;
      const meta = flashMetaRef.current[b];
      const dtExp = age - meta.explodeAt;
      if (dtExp <= 0 || dtExp >= 0.56) {
        grp.scale.setScalar(0.0001);
        continue;
      }
      const p = dtExp / 0.56;
      const env = Math.sin(Math.pow(p, 0.55) * Math.PI);
      grp.position.copy(meta.apex);
      grp.scale.setScalar(Math.max(0.0001, meta.scale * (0.45 + p * 0.95) * env));
      const haloSprite = grp.children[0] as THREE.Sprite | undefined;
      const starSprite = grp.children[1] as THREE.Sprite | undefined;
      if (haloSprite) {
        const mat = haloSprite.material as THREE.SpriteMaterial;
        mat.color.copy(meta.color);
        mat.opacity = env * 0.78;
      }
      if (starSprite) {
        const mat = starSprite.material as THREE.SpriteMaterial;
        mat.opacity = env * 0.95;
      }
    }
  });

  return (
    <group>
      {/* 1. 连续丝滑的鎏金菊花 & 五彩垂柳拖尾光丝（100% GPU 解析轨迹） */}
      <lineSegments geometry={lineGeo} material={lineMat} frustumCulled={false} />

      {/* 2. 耀眼白金星核弹头 + 拖尾星尘光珠与金粉爆闪 */}
      <points geometry={pointsGeo} material={pointsMat} frustumCulled={false} />

      {/* 3. 每朵烟花绽放瞬间的中心柔光爆闪核心 */}
      {Array.from({ length: burstCount }, (_, b) => (
        <group key={b} ref={(el) => { flashGroupRefs.current[b] = el; }} scale={[0.0001, 0.0001, 0.0001]}>
          <sprite scale={[1.2, 1.2, 1]}>
            <spriteMaterial
              map={haloTex}
              color="#ffe29a"
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          <sprite scale={[0.72, 0.72, 1]}>
            <spriteMaterial
              map={eightTex}
              color="#ffffff"
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        </group>
      ))}
    </group>
  );
};

export default Fireworks;
