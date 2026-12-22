import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AppMode, AudioData } from '../types';

interface Props {
  mode: AppMode;
  candlesLit: boolean;
  wishTrigger: number;
  letterModalOpen?: boolean;
  audioData: AudioData;
  lite?: boolean;
}

const CALLIGRAPHY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aScatter;
  attribute float aSize;
  attribute float aPhase;
  attribute float aOrder;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uMix;
  uniform float uLiftY;
  uniform float uBeat;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // 随文字从左到右逐笔划汇聚，呈现手写鎏金星尘流动感
    float delay = aOrder * 0.28;
    float p = clamp((uMix - delay) / 0.72, 0.0, 1.0);
    float ease = p * p * (3.0 - 2.0 * p);

    vec3 targetPos = position + vec3(0.0, uLiftY, 0.0);
    // 轻微呼吸与星尘飘动
    targetPos.y += sin(uTime * 1.9 + aPhase + position.x * 0.45) * 0.065;
    targetPos.z += cos(uTime * 1.4 + aPhase) * 0.05;

    vec3 scatterPos = aScatter + vec3(0.0, uLiftY, 0.0);
    scatterPos.y += sin(uTime * 0.8 + aPhase) * 0.45;

    vec3 pos = mix(scatterPos, targetPos, ease);
    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float tw = 0.65 + 0.35 * sin(uTime * 3.6 + aPhase);
    float glint = pow(max(0.0, sin(uTime * 2.4 + aPhase * 1.7)), 9.0);

    float dist = max(5.0, -mvPosition.z);
    float sizePx = aSize * uPixelRatio * (285.0 / dist) * (0.9 + tw * 0.25 + glint * 0.65 + uBeat * 0.25);
    gl_PointSize = clamp(sizePx, 1.2, 16.0);

    vColor = aColor * (1.12 + glint * 0.72 + uBeat * 0.22);
    vAlpha = clamp(ease * tw * 0.96, 0.0, 1.0);
  }
`;

const CALLIGRAPHY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacityScale;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float halo = exp(-d * d * 6.8) * 0.48;
    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.94), core * 0.62);
    gl_FragColor = vec4(col, (core + halo) * vAlpha * uOpacityScale);
  }
`;

/** 通过离屏 Canvas 采样「Happy Birthday」花体英文 +「生日快乐」衬线中文的 3D 粒子点云 */
function sampleCalligraphyPoints(maxPoints: number) {
  const w = 1024;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 上行：优雅斜体花体英文 Happy Birthday
  ctx.font = "italic 600 116px 'Playfair Display', 'Cormorant Garamond', Georgia, serif";
  ctx.fillText('Happy Birthday', w / 2, 128);

  // 中间精致细线与左右星点
  ctx.fillRect(w / 2 - 210, 224, 155, 2.5);
  ctx.fillRect(w / 2 + 55, 224, 155, 2.5);

  // 下行：典雅衬线中文 生日快乐
  ctx.font = "600 62px 'Noto Serif SC', 'Songti SC', 'SimSun', serif";
  const cnText = '生 日 快 乐';
  ctx.fillText(cnText, w / 2, 286);

  const img = ctx.getImageData(0, 0, w, h).data;
  const candidates: { x: number; y: number; row: number }[] = [];

  const step = 3;
  for (let py = 0; py < h; py += step) {
    for (let px = 0; px < w; px += step) {
      const alpha = img[(py * w + px) * 4 + 3];
      if (alpha > 110) {
        candidates.push({
          x: ((px - w / 2) / w) * 16.4,
          y: ((h / 2 - py) / h) * 5.75,
          row: py < 205 ? 0 : 1,
        });
      }
    }
  }

  // 洗牌并均匀下采样至目标粒子数
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  const count = Math.min(maxPoints, Math.max(1, candidates.length));
  const pos = new Float32Array(count * 3);
  const scatter = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  const order = new Float32Array(count);
  const color = new Float32Array(count * 3);

  const goldBright = new THREE.Color('#ffe6a6');
  const goldDeep = new THREE.Color('#ffbe5e');
  const creamWhite = new THREE.Color('#fffaf0');
  const roseTint = new THREE.Color('#ffb8d6');
  const iceTint = new THREE.Color('#bde8ff');

  for (let i = 0; i < count; i++) {
    const pt = candidates[i];
    const i3 = i * 3;
    pos[i3] = pt.x + (Math.random() - 0.5) * 0.045;
    pos[i3 + 1] = pt.y + (Math.random() - 0.5) * 0.045;
    pos[i3 + 2] = (Math.random() - 0.5) * 0.24;

    // 散开时的立体星空坐标
    const a = Math.random() * Math.PI * 2;
    const r = 4.5 + Math.random() * 11.5;
    scatter[i3] = Math.cos(a) * r;
    scatter[i3 + 1] = (Math.random() - 0.5) * 8.0;
    scatter[i3 + 2] = Math.sin(a) * r * 0.65 - 2.0;

    size[i] = pt.row === 0
      ? 0.075 + Math.pow(Math.random(), 2.2) * 0.145
      : 0.068 + Math.pow(Math.random(), 2.2) * 0.12;
    phase[i] = Math.random() * Math.PI * 2;
    order[i] = THREE.MathUtils.clamp((pt.x + 8.2) / 16.4, 0, 1);

    const pick = Math.random();
    const c =
      pick < 0.48 ? goldBright :
      pick < 0.74 ? goldDeep :
      pick < 0.88 ? creamWhite :
      pick < 0.95 ? roseTint :
      iceTint;
    color[i3] = c.r;
    color[i3 + 1] = c.g;
    color[i3 + 2] = c.b;
  }

  return { pos, scatter, size, phase, order, color };
}

/**
 * 3D 鎏金星尘手写祝福（复刻第二段视频 00:14–00:16 粒子文字效果）
 * - 吹灭蜡烛后持续停留于夜空背景，随关闭信笺/交互缓缓退至蛋糕后上方星空作为背景常驻，直到重新点亮蜡烛才散作星尘
 * - 切换至「星光漂浮模式 (FLOAT)」时，自动从背景向前居中悬停于蓝金星河之上
 */
const ParticleCalligraphy: React.FC<Props> = ({
  mode,
  candlesLit,
  wishTrigger,
  letterModalOpen = false,
  audioData,
  lite = false,
}) => {
  const { gl } = useThree();
  const pointsRef = useRef<THREE.Points>(null);
  const mixRef = useRef(0);
  const liftYRef = useRef(1.2);
  const depthZRef = useRef(-3.2);
  const scaleRef = useRef(1);
  const opacityScaleRef = useRef(1);
  const postCloseAgeRef = useRef(999);
  const prevModalOpenRef = useRef(letterModalOpen);
  const wishAgeRef = useRef(999);
  const lastWishRef = useRef(wishTrigger);

  const geometry = useMemo(() => {
    const data = sampleCalligraphyPoints(lite ? 1800 : 4200);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
    geom.setAttribute('aScatter', new THREE.BufferAttribute(data.scatter, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(data.size, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(data.phase, 1));
    geom.setAttribute('aOrder', new THREE.BufferAttribute(data.order, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(data.color, 3));
    return geom;
  }, [lite]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CALLIGRAPHY_VERTEX_SHADER,
        fragmentShader: CALLIGRAPHY_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uMix: { value: 0 },
          uLiftY: { value: 1.2 },
          uBeat: { value: 0 },
          uOpacityScale: { value: 1 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;

    if (wishTrigger !== lastWishRef.current) {
      lastWishRef.current = wishTrigger;
      if (wishTrigger > 0) {
        wishAgeRef.current = 0;
      }
    }
    if (wishAgeRef.current < 30) {
      wishAgeRef.current += dt;
    }

    // 监测用户关闭生日信笺回到 3D 场景：让 3D 粒子字先在上方明亮亮相 2.2s，再缓缓退至远景夜空背景常驻
    if (prevModalOpenRef.current && !letterModalOpen && !candlesLit) {
      postCloseAgeRef.current = 0;
    }
    prevModalOpenRef.current = letterModalOpen;
    if (postCloseAgeRef.current < 30) {
      postCloseAgeRef.current += dt;
    }

    const isFloatMode = mode === AppMode.FLOAT;
    const isBlownState = !candlesLit && wishTrigger > 0;
    const isVisible = isFloatMode || isBlownState;

    // 判断当前是「前景高亮展示」还是「缓缓退至背景」
    const isRecededToBg =
      !isFloatMode &&
      isBlownState &&
      (letterModalOpen || (wishAgeRef.current > 3.6 && postCloseAgeRef.current > 2.2));

    const targetMix = isVisible ? 1 : 0;
    const targetY = isFloatMode ? 1.15 : isRecededToBg ? 7.45 : 6.75;
    const targetZ = isFloatMode ? 0.5 : isRecededToBg ? -7.2 : -2.4;
    const targetScale = isFloatMode ? 1.0 : isRecededToBg ? 0.92 : 1.02;
    const targetOpacity = isFloatMode ? 1.0 : letterModalOpen ? 0.28 : isRecededToBg ? 0.62 : 0.98;

    mixRef.current = THREE.MathUtils.lerp(mixRef.current, targetMix, dt * (targetMix > 0.5 ? 2.2 : 2.8));
    liftYRef.current = THREE.MathUtils.lerp(liftYRef.current, targetY, dt * 1.65);
    depthZRef.current = THREE.MathUtils.lerp(depthZRef.current, targetZ, dt * 1.45);
    scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, targetScale, dt * 1.65);
    opacityScaleRef.current = THREE.MathUtils.lerp(opacityScaleRef.current, targetOpacity, dt * 1.85);

    material.uniforms.uTime.value = t;
    material.uniforms.uMix.value = mixRef.current;
    material.uniforms.uLiftY.value = liftYRef.current;
    material.uniforms.uBeat.value = beat;
    material.uniforms.uOpacityScale.value = opacityScaleRef.current;
    material.uniforms.uPixelRatio.value = gl.getPixelRatio();

    if (pointsRef.current) {
      pointsRef.current.position.z = depthZRef.current;
      pointsRef.current.scale.setScalar(scaleRef.current);
    }
  });

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} />;
};

export default ParticleCalligraphy;
