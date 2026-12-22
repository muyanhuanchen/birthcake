import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import {
  CAKE_TIERS,
  CAKE_BASE_Y,
  CAKE_TOP_Y,
  CANDLE_SPECS,
  COLOR_PALETTE,
} from '../constants';
import { getDigitCandleSpec, DIGIT_TUBE_RADIUS, DigitCandleSpec } from '../lib/digitGeometry';
import { getCrossStarTexture, getHaloGlowTexture, getSoftDotTexture } from '../lib/starTextures';

export type CakeCandleMode = 'fused' | 'starlight' | 'digit' | 'classic';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData?: HandData;
  count: number;
  color1: string;
  color2: string;
  age?: number;
  candlesLit: boolean;
  blowStrength: number; // 0..1 麦克风实时气流强度
  blowProgress: number; // 0..1 累计吹灭进度（用于渐次熄灭）
  wishTrigger: number;
  candleMode?: CakeCandleMode;
  onToggleCandles: () => void;
  /** 开场粒子喷泉螺旋汇聚进度 ref（0..1，互动常态恒为 1） */
  introAssembleRef?: React.MutableRefObject<number>;
  /** 开场蜡烛点亮显形进度 ref（0..1，互动常态恒为 1） */
  introCandlesRevealRef?: React.MutableRefObject<number>;
}

const WISH_SPARK_COUNT = 220;
const CAKE_TOTAL_HEIGHT = CAKE_TOP_Y - CAKE_BASE_Y;
const WRAP_TURNS = 3.2;

/** 开场同款 5 根高低错落的星光粒子蜡烛排布（无岁数或纯星光模式时使用） */
const STARLIGHT_CANDLE_SPECS = [
  { x: 0, z: 0, height: 2.55 },
  { x: 1.18, z: 0, height: 2.05 },
  { x: -1.18, z: 0, height: 2.05 },
  { x: 0, z: 1.18, height: 1.65 },
  { x: 0, z: -1.18, height: 1.65 },
];

/** 星光数字融合模式：环绕 3D 数字的 4 根星光伴生蜡烛（精准避开中央数字与右前皇冠小萌蛇） */
const DIGIT_COMPANION_CANDLES = [
  { x: -1.52, z: -0.58, height: 1.72 },
  { x: 1.52, z: -0.62, height: 1.78 },
  { x: -1.26, z: 1.14, height: 1.38 },
  { x: 0.08, z: -1.46, height: 1.98 },
];

const bell = () => Math.random() + Math.random() + Math.random() - 1.5;

function sampleCakeRadius(hNorm: number): number {
  const y = CAKE_BASE_Y + THREE.MathUtils.clamp(hNorm, 0, 1) * CAKE_TOTAL_HEIGHT;
  for (const tier of CAKE_TIERS) {
    if (y <= tier.yTop + 0.001) return tier.radius;
  }
  return CAKE_TIERS[CAKE_TIERS.length - 1].radius;
}

const CAKE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aFloatPos;
  attribute vec3 aExplodeDir;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aKind;

  uniform float uTime;
  uniform float uBeat;
  uniform float uMixFloat;
  uniform float uShatter;
  uniform float uPixelRatio;
  uniform float uDensityComp;
  uniform float uAssemble;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;
  varying float vIridescence;

  void main() {
    float breathing = 1.0 + 0.0085 * sin(uTime * 1.3);
    vec3 cakeP = position;
    cakeP.xz *= breathing;

    // 轻微微粒呼吸浮沉（与开场星尘呼应）
    float pulse = sin(uTime * 2.4 + aPhase);
    cakeP.y += pulse * (aKind >= 1.5 ? 0.018 : 0.038);

    float assembleVis = 1.0;
    float wakeGlow = 0.0;
    // 开场电影级「领航飞星沿丝带盘旋 → 尾迹洒下星尘逐层织成三层蛋糕」（复刻视频 00:04–00:09）
    if (uAssemble < 0.999) {
      // 每颗粒子对应的蛋糕归一化高度（底层 0.0 → 顶层 1.0）
      float hNorm = clamp((position.y - (-5.2)) / 8.3, 0.0, 1.0);
      // 轻微按丝带角度微错峰，让星尘紧跟飞星扫过的那一侧率先洒落
      float partAngle = atan(position.z, position.x);
      float ribbonTheta = hNorm * 20.42035 + 0.35; // 3.25 圈主丝带角度
      float angularLag = 0.025 * (0.5 - 0.5 * cos(partAngle - ribbonTheta));
      float jitter = fract(aPhase * 1.73) * 0.045;
      float triggerAt = hNorm * 0.76 + angularLag + jitter;

      // 当领航飞星扫过该高度时，粒子从飞星丝带尾迹处轻盈洒出并回卷落位成蛋糕
      float p = clamp((uAssemble - triggerAt) / 0.17, 0.0, 1.0);
      float easeP = p * p * (3.0 - 2.0 * p);

      // 起点恰好贴合该高度处的丝带飞星位置，形成「飞星挥洒星瀑织蛋糕」的魔幻质感
      float wakeR = length(position.xz) * 1.12 + 0.35 + (1.0 - easeP) * (0.55 + fract(aPhase * 3.7) * 1.15);
      float wakeAngle = ribbonTheta - (1.0 - easeP) * (1.25 + fract(aPhase * 2.3) * 1.35);
      float wakeY = position.y + (1.0 - easeP) * (0.45 + sin(aPhase * 5.0) * 0.35);

      vec3 wakePos = vec3(cos(wakeAngle) * wakeR, wakeY, sin(wakeAngle) * wakeR);
      cakeP = mix(wakePos, cakeP, easeP);

      // 刚从飞星尾迹洒落的粒子额外提亮成星瀑碎钻，落位后柔和回归本色
      wakeGlow = sin(p * 3.14159265) * 0.78;
      assembleVis = smoothstep(0.0, 0.14, p) * smoothstep(0.0, 0.04, uAssemble);
    }

    vec3 floatP = aFloatPos;
    floatP.y += sin(uTime * 0.9 + aPhase) * 0.35;
    floatP.x += cos(uTime * 0.55 + aPhase) * 0.28;

    vec3 pos = mix(cakeP, floatP, uMixFloat);

    // 手势张开/捏合绽放扩散
    if (uShatter > 0.001) {
      pos += aExplodeDir * (10.5 * uShatter * (1.0 + uBeat * 0.48));
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // 前后景深明暗层次（前景更璀璨、背侧更朦胧）
    float depthFade = clamp(0.88 + (mvPosition.z + 22.0) * 0.045, 0.34, 1.22);

    // 细腻的碎钻星光闪烁 + 音乐律动脉冲（飞星尾迹洒出瞬间额外提亮成璀璨钻瀑）
    float tw = 0.68 + 0.32 * sin(uTime * aSpeed + aPhase);
    float glint = pow(max(0.0, sin(uTime * (aSpeed * 0.72) + aPhase * 1.7)), 9.0);
    float beatBoost = 1.0 + uBeat * (aKind > 2.5 ? 0.85 : 0.42);

    float dist = max(4.0, -mvPosition.z);
    float sizePx = aSize * uPixelRatio * (278.0 / dist) * (0.92 + tw * 0.24 + glint * 0.85 + wakeGlow * 0.55) * (1.0 + uBeat * 0.25);
    gl_PointSize = clamp(sizePx, 1.15, 25.0);

    // 极少量高光钻点带轻微冰蓝/淡紫/玫瑰七彩火彩（飞星尾迹瞬间偏冰白星银）
    float iridSeed = fract(aPhase * 7.31);
    vec3 fireTint = iridSeed < 0.33
      ? vec3(0.76, 0.93, 1.0)
      : (iridSeed < 0.66 ? vec3(1.0, 0.78, 0.94) : vec3(1.0, 0.92, 0.72));
    vec3 baseCol = mix(aColor, fireTint, glint * 0.55);
    baseCol = mix(baseCol, vec3(0.92, 0.97, 1.0), wakeGlow * 0.45);

    vColor = baseCol * (1.1 + glint * 0.82 + uBeat * 0.24 + wakeGlow * 0.65);
    vAlpha = clamp(aAlpha * uDensityComp * tw * depthFade * beatBoost * assembleVis, 0.0, 1.0);
    vSparkle = clamp(glint + wakeGlow * 0.5, 0.0, 1.0);
    vIridescence = iridSeed;
  }
`;

const CAKE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSparkle;
  varying float vIridescence;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // 柔和圆核 + 锐利中心钻点
    float core = exp(-d * d * 28.0);
    float halo = exp(-d * d * 7.2) * 0.54;

    // 高光碎钻呈现十字 + 45° 斜向八芒钻星火彩
    float ax = abs(uv.x);
    float ay = abs(uv.y);
    float diag1 = abs(uv.x + uv.y) * 0.7071;
    float diag2 = abs(uv.x - uv.y) * 0.7071;
    float mainStar = (exp(-ax * 19.0) * exp(-ay * 3.6) + exp(-ay * 19.0) * exp(-ax * 3.6)) * 0.58;
    float diagStar = (exp(-diag1 * 22.0) * exp(-diag2 * 5.2) + exp(-diag2 * 22.0) * exp(-diag1 * 5.2)) * 0.34;
    float starRay = (mainStar + diagStar) * vSparkle;

    float intensity = core + halo + starRay;
    vec3 finalColor = mix(vColor, vec3(1.0, 0.99, 0.96), core * 0.58 + starRay * 0.74);

    gl_FragColor = vec4(finalColor, intensity * vAlpha);
  }
`;

/** 单个星芒烛火（精准复刻开场钻石四角星芒 ✦ + 暖金/玫瑰双层光晕） */
const StarlightFlame: React.FC<{
  flameRef: (el: THREE.Group | null) => void;
  position: [number, number, number];
  isPrimary?: boolean;
  pureStar?: boolean;
  crossTex: THREE.CanvasTexture;
  haloTex: THREE.CanvasTexture;
}> = ({ flameRef, position, isPrimary = false, pureStar = false, crossTex, haloTex }) => {
  const s = isPrimary ? 1.32 : 1.04;
  return (
    <group ref={flameRef} position={position}>
      {/* 外层暖香槟大气光晕 */}
      <sprite position={[0, 0.22 * s, 0]} scale={[2.45 * s, 2.45 * s, 1]}>
        <spriteMaterial
          map={haloTex}
          color="#ffd199"
          transparent
          opacity={0.48}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 中层玫瑰柔粉光晕 */}
      <sprite position={[0, 0.20 * s, 0]} scale={[1.38 * s, 1.38 * s, 1]}>
        <spriteMaterial
          map={haloTex}
          color={isPrimary ? '#fff4e0' : '#ffa6c6'}
          transparent
          opacity={0.75}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 饱满洁白钻石四角星芒 ✦ */}
      <sprite position={[0, 0.20 * s, 0]} scale={[1.28 * s, 1.28 * s, 1]}>
        <spriteMaterial
          map={crossTex}
          color="#ffffff"
          transparent
          opacity={1.0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {/* 经典实体蜡烛保留微暖泪滴芯，星光粒子蜡烛采用纯净 ✦ 钻石星芒 */}
      {!pureStar && (
        <mesh position={[0, 0.14 * s, 0]} scale={[0.055 * s, 0.13 * s, 0.055 * s]}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshBasicMaterial color="#fffbf2" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
};

/** 开场同款星光粒子蜡烛柱身（每根由 320 颗粉金奶白碎钻微粒构成，空灵闪烁） */
const StarlightCandleColumn: React.FC<{
  height: number;
  seed: number;
  candlesLit: boolean;
  dotTex: THREE.CanvasTexture;
}> = ({ height, seed, candlesLit, dotTex }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 320;

  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#ffd99a'),
      new THREE.Color('#ff8fb8'),
      new THREE.Color('#ffb8d2'),
      new THREE.Color('#ffe8c4'),
      new THREE.Color('#fffaf2'),
    ];
    let s = (seed + 1) * 9719;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.068 + rand() * 0.068;
      const y = rand() * height;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r;

      const c = palette[Math.floor(rand() * palette.length)];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, colors: col };
  }, [height, seed]);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const t = state.clock.getElapsedTime();
    const mat = pointsRef.current.material as THREE.PointsMaterial;
    const baseOpacity = candlesLit ? 0.92 : 0.45;
    mat.opacity = baseOpacity + Math.sin(t * 3.2 + seed * 1.9) * 0.08;
  });

  return (
    <group>
      {/* 隐形点击碰撞柱体，确保点击蜡烛吹灭依旧灵敏 */}
      <mesh position={[0, height / 2, 0]} visible={false}>
        <cylinderGeometry args={[0.18, 0.18, height + 0.4, 8]} />
        <meshBasicMaterial />
      </mesh>
      {/* 碎钻星光柱身 */}
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={dotTex}
          size={0.14}
          vertexColors
          transparent
          opacity={0.92}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>
    </group>
  );
};

/** 沿 3D 数字蜡烛笔画曲线凝聚的 520 颗碎钻星光粒子外衣（让数字与开场星光蛋糕浑然一体） */
const StarlightDigitAura: React.FC<{
  spec: DigitCandleSpec;
  seed: number;
  candlesLit: boolean;
  dotTex: THREE.CanvasTexture;
}> = ({ spec, seed, candlesLit, dotTex }) => {
  const pointsRef = useRef<THREE.Points>(null);

  const { positions, colors } = useMemo(() => {
    const count = 520;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#ffe09e'),
      new THREE.Color('#ff8fb8'),
      new THREE.Color('#ffc4dc'),
      new THREE.Color('#ffedd0'),
      new THREE.Color('#ffffff'),
    ];

    let s = (seed + 7) * 13337;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };

    // 按各笔画长度分配采样粒子数，密度完全均匀
    const lengths = spec.strokes.map((st) => Math.max(0.1, st.curve.getLength()));
    const totalLen = lengths.reduce((a, b) => a + b, 0);
    const pt = new THREE.Vector3();

    let cursor = 0;
    spec.strokes.forEach((st, sIdx) => {
      const isLast = sIdx === spec.strokes.length - 1;
      const n = isLast ? count - cursor : Math.round((lengths[sIdx] / totalLen) * count);
      for (let i = 0; i < n && cursor < count; i++, cursor++) {
        const u = rand();
        st.curve.getPointAt(u, pt);

        // 82% 贴合数字管壁表面璀璨成廓，18% 向外微散成梦幻星尘光晕
        const isHalo = rand() < 0.18;
        const r = isHalo
          ? DIGIT_TUBE_RADIUS * (1.2 + rand() * 0.9)
          : DIGIT_TUBE_RADIUS * (0.78 + rand() * 0.45);
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);

        pos[cursor * 3] = pt.x + r * Math.sin(phi) * Math.cos(theta);
        pos[cursor * 3 + 1] = pt.y + r * Math.cos(phi);
        pos[cursor * 3 + 2] = pt.z + r * Math.sin(phi) * Math.sin(theta);

        const c = palette[Math.floor(rand() * palette.length)];
        col[cursor * 3] = c.r;
        col[cursor * 3 + 1] = c.g;
        col[cursor * 3 + 2] = c.b;
      }
    });

    return { positions: pos, colors: col };
  }, [spec, seed]);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const t = state.clock.getElapsedTime();
    const mat = pointsRef.current.material as THREE.PointsMaterial;
    const baseOp = candlesLit ? 0.94 : 0.48;
    mat.opacity = baseOp + Math.sin(t * 2.8 + seed * 1.7) * 0.06;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={dotTex}
        size={0.135}
        vertexColors
        transparent
        opacity={0.94}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
};

const ParticleCake: React.FC<Props> = ({
  mode,
  audioData,
  handData,
  count,
  color1,
  color2,
  age,
  candlesLit,
  blowStrength,
  blowProgress,
  wishTrigger,
  candleMode = 'fused',
  onToggleCandles,
  introAssembleRef,
  introCandlesRevealRef,
}) => {
  const { gl } = useThree();
  const candleGroupRef = useRef<THREE.Group>(null);
  const flameRefs = useRef<(THREE.Group | null)[]>([]);
  const lightRef = useRef<THREE.PointLight>(null);
  const wishPointsRef = useRef<THREE.Points>(null);

  const crossTex = useMemo(() => getCrossStarTexture(), []);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);
  const softDotTex = useMemo(() => getSoftDotTexture(), []);

  // 3D 数字蜡烛布局（当设置了岁数 1-999 且处于「星光数字融合」或「纯数字」模式时启用）
  const showDigits = Boolean(age && age >= 1 && age <= 999 && (candleMode === 'fused' || candleMode === 'digit'));
  const showCompanionStarlights = showDigits && candleMode === 'fused';
  const showPureStarlights = !showDigits && candleMode !== 'classic';

  const digitCandles = useMemo(() => {
    if (!showDigits || !age) return null;
    const chars = String(Math.round(age)).split('');
    const scale = chars.length >= 3 ? 0.84 : 1.05;
    const gap = 0.22;
    const specs = chars.map((ch) => ({ ch, spec: getDigitCandleSpec(ch) }));
    const totalW =
      specs.reduce((sum, item) => sum + item.spec.width * scale, 0) +
      gap * (specs.length - 1);

    let cursorX = -totalW / 2;
    return specs.map((item) => {
      const w = item.spec.width * scale;
      const centerX = cursorX + w / 2;
      cursorX += w + gap;
      return {
        ch: item.ch,
        spec: item.spec,
        offsetX: centerX,
        scale,
      };
    });
  }, [showDigits, age]);

  // 统一提取当前顶部所有蜡烛的烛芯局部坐标（顺序与 flameRefs 严格一致：伴星蜡烛在前、主角数字在后，吹气时外圈先灭）
  const activeWicks = useMemo(() => {
    if (digitCandles) {
      const companions = showCompanionStarlights
        ? DIGIT_COMPANION_CANDLES.map((c) => ({
            x: c.x,
            y: CAKE_TOP_Y + c.height + 0.2,
            z: c.z,
          }))
        : [];
      const digits = digitCandles.map((d) => ({
        x: d.offsetX + d.spec.wickPos.x * d.scale,
        y: CAKE_TOP_Y + 0.64 + d.spec.wickPos.y * d.scale,
        z: 0,
      }));
      return [...companions, ...digits];
    }
    if (showPureStarlights) {
      return STARLIGHT_CANDLE_SPECS.map((c) => ({
        x: c.x,
        y: CAKE_TOP_Y + c.height + 0.22,
        z: c.z,
      }));
    }
    return CANDLE_SPECS.map((c) => ({
      x: c.x,
      y: CAKE_TOP_Y + c.height + 0.25,
      z: c.z,
    }));
  }, [digitCandles, showCompanionStarlights, showPureStarlights]);

  // 22,000+ 碎钻星尘蛋糕粒子几何与属性（GPU 渲染，零 CPU 逐帧矩阵开销）
  const cakeGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();

    const posArr = new Float32Array(count * 3);
    const floatArr = new Float32Array(count * 3);
    const explodeArr = new Float32Array(count * 3);
    const colorArr = new Float32Array(count * 3);
    const sizeArr = new Float32Array(count);
    const alphaArr = new Float32Array(count);
    const phaseArr = new Float32Array(count);
    const speedArr = new Float32Array(count);
    const kindArr = new Float32Array(count);

    // 5 色碎钻调色板（尊重面板 color1 / color2，同时保持开场同款高定粉金奶白层次）
    const cGold = new THREE.Color(color1);
    const cBerry = new THREE.Color(color2);
    const cRose = new THREE.Color('#ffb8d0').lerp(cBerry, 0.22);
    const cChampagneCream = new THREE.Color('#ffe4ba').lerp(cGold, 0.25);
    const cCreamWhite = new THREE.Color(COLOR_PALETTE.accent);
    const palette = [cGold, cBerry, cRose, cChampagneCream, cCreamWhite];

    const pickColor = (weights: [number, number, number, number, number]) => {
      let r = Math.random();
      for (let k = 0; k < 5; k++) {
        r -= weights[k];
        if (r <= 0) return palette[k];
      }
      return palette[4];
    };

    const tierCuts: number[] = [];
    let acc = 0;
    for (const tier of CAKE_TIERS) {
      acc += tier.weight;
      tierCuts.push(acc);
    }

    for (let i = 0; i < count; i++) {
      const feature = Math.random();
      let x = 0;
      let y = 0;
      let z = 0;
      let chosen = cGold;
      let size = 0.11;
      let alpha = 0.72;
      let kind = 2; // 0=内填, 1=丝带星尘, 2=外壁, 3=顶面/淋面/底边裱花

      if (feature < 0.08) {
        // 环绕蛋糕的柔美星光丝带伴生星尘
        const hNorm = Math.random();
        const theta = hNorm * Math.PI * 2 * WRAP_TURNS + 0.35 + bell() * 0.28;
        const r = sampleCakeRadius(hNorm) * 1.07 + bell() * 0.14;
        x = Math.cos(theta) * r;
        y = CAKE_BASE_Y + hNorm * CAKE_TOTAL_HEIGHT + bell() * 0.14;
        z = Math.sin(theta) * r;
        chosen = pickColor([0.36, 0.22, 0.15, 0.15, 0.12]);
        size = 0.08 + Math.pow(Math.random(), 2.4) * 0.18;
        alpha = 0.42 + Math.random() * 0.48;
        kind = 1;
      } else {
        const tierPick = Math.random();
        let tierIdx = CAKE_TIERS.length - 1;
        for (let t = 0; t < tierCuts.length; t++) {
          if (tierPick <= tierCuts[t]) {
            tierIdx = t;
            break;
          }
        }
        const tier = CAKE_TIERS[tierIdx];
        const tierH = tier.yTop - tier.yBottom;
        const lobes = tierIdx === 0 ? 14 : tierIdx === 1 ? 10 : 7;
        const angle = Math.random() * Math.PI * 2;
        const sub = (feature - 0.08) / 0.92;

        if (sub < 0.14) {
          // 1. 内部柔光星雾填充（营造通透立体感）
          const r = tier.radius * (0.15 + 0.8 * Math.sqrt(Math.random()));
          x = Math.cos(angle) * r;
          z = Math.sin(angle) * r;
          y = tier.yBottom + Math.random() * tierH;
          chosen = pickColor([0.38, 0.34, 0.18, 0.07, 0.03]);
          size = 0.085 + Math.pow(Math.random(), 2.0) * 0.15;
          alpha = 0.18 + Math.random() * 0.26;
          kind = 0;
        } else if (sub < 0.58) {
          // 2. 外壁碎钻奶油粒子（高密度主体轮廓）
          const r = tier.radius * (0.945 + Math.random() * 0.065) + bell() * 0.055;
          x = Math.cos(angle) * r;
          z = Math.sin(angle) * r;
          y = tier.yBottom + Math.random() * tierH + bell() * 0.045;
          chosen = pickColor([0.34, 0.28, 0.18, 0.14, 0.06]);
          size = 0.075 + Math.pow(Math.random(), 2.2) * 0.19;
          alpha = 0.36 + Math.random() * 0.56;
          kind = 2;
        } else if (sub < 0.74) {
          // 3. 每层顶部奶油圆盘
          const r = tier.radius * Math.sqrt(Math.random());
          x = Math.cos(angle) * r;
          z = Math.sin(angle) * r;
          y = tier.yTop + bell() * 0.05;
          chosen = pickColor([0.10, 0.08, 0.22, 0.30, 0.30]);
          size = 0.085 + Math.pow(Math.random(), 2.2) * 0.17;
          alpha = 0.45 + Math.random() * 0.45;
          kind = 3;
        } else if (sub < 0.90) {
          // 4. 波浪奶油淋面（滴落花边）
          const dripDepth = 0.26 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(angle * lobes + tierIdx * 0.7), 1.8);
          const r = tier.radius * 1.018 + bell() * 0.045;
          x = Math.cos(angle) * r;
          z = Math.sin(angle) * r;
          y = tier.yTop - Math.random() * dripDepth;
          chosen = pickColor([0.06, 0.10, 0.24, 0.28, 0.32]);
          size = 0.095 + Math.pow(Math.random(), 2.1) * 0.19;
          alpha = 0.52 + Math.random() * 0.44;
          kind = 3;
        } else {
          // 5. 每层底边香槟珍珠裱花滚边
          const r = tier.radius * 1.035 + bell() * 0.04;
          x = Math.cos(angle) * r;
          z = Math.sin(angle) * r;
          y = tier.yBottom + 0.06 + Math.abs(Math.sin(angle * lobes)) * 0.16 + bell() * 0.03;
          chosen = pickColor([0.46, 0.12, 0.14, 0.16, 0.12]);
          size = 0.105 + Math.pow(Math.random(), 2.0) * 0.19;
          alpha = 0.56 + Math.random() * 0.42;
          kind = 3;
        }
      }

      const i3 = i * 3;
      posArr[i3] = x;
      posArr[i3 + 1] = y;
      posArr[i3 + 2] = z;

      floatArr[i3] = (Math.random() - 0.5) * 26;
      floatArr[i3 + 1] = (Math.random() - 0.5) * 19;
      floatArr[i3 + 2] = (Math.random() - 0.5) * 22;

      const ex = (Math.random() - 0.5) * 2;
      const ey = (Math.random() - 0.5) * 2;
      const ez = (Math.random() - 0.5) * 2;
      const len = Math.hypot(ex, ey, ez) || 1;
      explodeArr[i3] = ex / len;
      explodeArr[i3 + 1] = ey / len;
      explodeArr[i3 + 2] = ez / len;

      colorArr[i3] = chosen.r;
      colorArr[i3 + 1] = chosen.g;
      colorArr[i3 + 2] = chosen.b;

      sizeArr[i] = size;
      alphaArr[i] = alpha;
      phaseArr[i] = Math.random() * Math.PI * 2;
      speedArr[i] = 1.1 + Math.random() * 2.8;
      kindArr[i] = kind;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geom.setAttribute('aFloatPos', new THREE.BufferAttribute(floatArr, 3));
    geom.setAttribute('aExplodeDir', new THREE.BufferAttribute(explodeArr, 3));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colorArr, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(alphaArr, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    geom.setAttribute('aSpeed', new THREE.BufferAttribute(speedArr, 1));
    geom.setAttribute('aKind', new THREE.BufferAttribute(kindArr, 1));

    return geom;
  }, [count, color1, color2]);

  useEffect(() => {
    return () => {
      cakeGeometry.dispose();
    };
  }, [cakeGeometry]);

  const cakeMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CAKE_VERTEX_SHADER,
        fragmentShader: CAKE_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uBeat: { value: 0 },
          uMixFloat: { value: 0 },
          uShatter: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uDensityComp: { value: 0.85 },
          uAssemble: { value: 1 },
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
      cakeMaterial.dispose();
    };
  }, [cakeMaterial]);

  // 吹灭蜡烛后的许愿星光与袅袅星尘粒子数据（绑定到当前蜡烛的烛芯位置）
  const wishData = useMemo(() => {
    const positions = new Float32Array(WISH_SPARK_COUNT * 3);
    const colors = new Float32Array(WISH_SPARK_COUNT * 3);
    const gold = new THREE.Color('#ffe0a3');
    const pink = new THREE.Color('#ff8fb8');
    const cream = new THREE.Color('#fff8ee');
    const smoke = new THREE.Color('#d8c6ee');

    const particles = Array.from({ length: WISH_SPARK_COUNT }, (_, i) => {
      const wick = activeWicks[i % activeWicks.length];
      const angle = Math.random() * Math.PI * 2;
      const isSmoke = i % 5 === 0;
      const c = isSmoke ? smoke : i % 3 === 0 ? pink : i % 3 === 1 ? gold : cream;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      positions[i * 3] = 0;
      positions[i * 3 + 1] = -999;
      positions[i * 3 + 2] = 0;
      return {
        originX: wick.x + (Math.random() - 0.5) * 0.14,
        originY: wick.y,
        originZ: wick.z + (Math.random() - 0.5) * 0.14,
        speedY: isSmoke ? 1.4 + Math.random() * 1.1 : 2.1 + Math.random() * 2.8,
        swirlRadius: isSmoke ? 0.25 + Math.random() * 0.6 : 0.65 + Math.random() * 2.5,
        swirlSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 2.0),
        angle,
        delay: Math.random() * 0.55,
        life: 2.6 + Math.random() * 2.0,
        isSmoke,
      };
    });

    return { positions, colors, particles };
  }, [activeWicks]);

  const wishAgeRef = useRef(999);
  const lastWishTriggerRef = useRef(wishTrigger);
  const flameLevelsRef = useRef<number[]>([]);
  const mixFloatRef = useRef(0);
  const shatterRef = useRef(0);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;

    const isShattering = handData?.gesture === Gesture.OPEN || handData?.gesture === Gesture.PINCH;

    // 平滑更新 GPU Shader Uniforms
    const targetFloat = mode === AppMode.FLOAT ? 1 : 0;
    const targetShatter = isShattering ? 1 : 0;
    mixFloatRef.current = THREE.MathUtils.lerp(mixFloatRef.current, targetFloat, dt * 2.4);
    shatterRef.current = THREE.MathUtils.lerp(shatterRef.current, targetShatter, dt * (isShattering ? 4.2 : 2.6));

    cakeMaterial.uniforms.uTime.value = t;
    cakeMaterial.uniforms.uBeat.value = beat;
    cakeMaterial.uniforms.uMixFloat.value = mixFloatRef.current;
    cakeMaterial.uniforms.uShatter.value = shatterRef.current;
    cakeMaterial.uniforms.uPixelRatio.value = gl.getPixelRatio();
    cakeMaterial.uniforms.uAssemble.value = introAssembleRef ? THREE.MathUtils.clamp(introAssembleRef.current, 0, 1) : 1;
    cakeMaterial.uniforms.uDensityComp.value = THREE.MathUtils.clamp(
      Math.sqrt(30000 / Math.max(count, 8000)),
      0.62,
      1.15
    );

    if (wishTrigger !== lastWishTriggerRef.current) {
      lastWishTriggerRef.current = wishTrigger;
      wishAgeRef.current = 0;
    }
    if (wishAgeRef.current < 10) {
      wishAgeRef.current += dt;
    }

    const totalCandles = activeWicks.length;
    let avgFlame = 0;

    // 逐根更新星芒烛火：支持麦克风吹气风力摇曳、闪烁与渐次熄灭
    for (let idx = 0; idx < totalCandles; idx++) {
      const flame = flameRefs.current[idx];
      if (!flame) continue;

      const prevLevel = flameLevelsRef.current[idx] ?? (candlesLit ? 1 : 0);
      const snuffThreshold = ((idx + 1) / totalCandles) * 0.92;
      const isThisLit = candlesLit && blowProgress < snuffThreshold;
      const target = isThisLit ? 1 : 0;
      const level = THREE.MathUtils.lerp(prevLevel, target, dt * (isThisLit ? 7 : 12));
      flameLevelsRef.current[idx] = level;
      avgFlame += level;

      if (level < 0.01) {
        flame.scale.setScalar(0.0001);
        continue;
      }

      const wind = blowStrength;
      const flutterFreq = 6.5 + wind * 26;
      const swayX = Math.sin(t * flutterFreq + idx * 1.7) * (0.11 + wind * 0.44) + wind * 0.62;
      const swayZ = Math.cos(t * (5.2 + wind * 20) + idx * 2.1) * (0.09 + wind * 0.34) - wind * 0.30;
      const pulse = 0.9 + 0.14 * Math.sin(t * (7.8 + wind * 18) + idx * 1.9) + beat * 0.28;
      const stretchY = pulse * (1 - wind * 0.18);
      const widthS = (0.94 + 0.08 * Math.cos(t * 6.5 + idx) + beat * 0.18) * (1 + wind * 0.16);

      flame.rotation.set(swayZ, 0, swayX);
      flame.scale.set(widthS * level, stretchY * level, widthS * level);
    }

    avgFlame = totalCandles > 0 ? avgFlame / totalCandles : 0;

    const candleReveal = introCandlesRevealRef ? THREE.MathUtils.clamp(introCandlesRevealRef.current, 0, 1) : 1;

    if (lightRef.current) {
      const flicker = Math.sin(t * (9.5 + blowStrength * 20)) * (0.5 + blowStrength * 1.4) + Math.cos(t * 15.2) * 0.35;
      const wishFlash = wishAgeRef.current < 1.8 ? Math.sin((wishAgeRef.current / 1.8) * Math.PI) * 10 : 0;
      lightRef.current.intensity = ((7.2 + beat * 9 + flicker) * avgFlame + 1.0 + wishFlash) * candleReveal;
    }

    if (candleGroupRef.current) {
      const targetCandleY = isShattering ? 2.4 : mode === AppMode.FLOAT ? 1.5 + Math.sin(t * 1.4) * 0.35 : 0;
      candleGroupRef.current.position.y = THREE.MathUtils.lerp(candleGroupRef.current.position.y, targetCandleY, dt * 3);
      candleGroupRef.current.scale.setScalar(Math.max(0.0001, candleReveal));
    }

    // 更新吹灭蜡烛后的星光烟尘粒子
    if (wishPointsRef.current && wishAgeRef.current < 6.2) {
      const posAttr = wishPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const elapsed = wishAgeRef.current;

      for (let i = 0; i < WISH_SPARK_COUNT; i++) {
        const p = wishData.particles[i];
        const localT = elapsed - p.delay;
        if (localT <= 0 || localT >= p.life) {
          arr[i * 3 + 1] = -999;
          continue;
        }
        const progress = localT / p.life;
        const spread = Math.sin(progress * Math.PI * 0.75);
        const theta = p.angle + localT * p.swirlSpeed;
        const r = p.swirlRadius * spread;
        arr[i * 3] = p.originX + Math.cos(theta) * r;
        arr[i * 3 + 1] = p.originY + localT * p.speedY;
        arr[i * 3 + 2] = p.originZ + Math.sin(theta) * r;
      }
      posAttr.needsUpdate = true;

      const mat = wishPointsRef.current.material as THREE.PointsMaterial;
      mat.opacity = elapsed < 4.8 ? Math.min(0.95, elapsed * 3) * (1 - Math.max(0, (elapsed - 2.6) / 2.6)) : 0;
    }
  });

  // 切换经典蜡烛 / 数字蜡烛时清空旧 ref 引用，防止残留索引
  flameRefs.current.length = activeWicks.length;

  return (
    <group>
      {/* 顶部烛光暖色点光源 */}
      <pointLight
        ref={lightRef}
        position={[0, CAKE_TOP_Y + 3.2, 0]}
        distance={28}
        decay={2}
        color="#ffd094"
      />

      {/* 顶部蜡烛组：支持「星光数字融合」「纯星光」「纯数字」「经典实体」 */}
      <group
        ref={candleGroupRef}
        onClick={(e) => {
          e.stopPropagation();
          onToggleCandles();
        }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = 'auto'; }}
      >
        {digitCandles ? (
          <>
            {/* 融合模式：4 根环绕数字的开场同款星光伴生蜡烛（与数字顶端星火组成璀璨星群） */}
            {showCompanionStarlights &&
              DIGIT_COMPANION_CANDLES.map((c, cIdx) => (
                <group key={`companion-${cIdx}`} position={[c.x, CAKE_TOP_Y, c.z]}>
                  <StarlightCandleColumn
                    height={c.height}
                    seed={cIdx + 10}
                    candlesLit={candlesLit}
                    dotTex={softDotTex}
                  />
                  <StarlightFlame
                    flameRef={(el) => { flameRefs.current[cIdx] = el; }}
                    position={[0, c.height + 0.12, 0]}
                    isPrimary={false}
                    pureStar={true}
                    crossTex={crossTex}
                    haloTex={haloTex}
                  />
                </group>
              ))}

            {/* 3D 数字主体（融合模式下包裹 520 颗碎钻星光外衣 + 柔和流光香槟金芯） */}
            {digitCandles.map((d, idx) => {
              const flameIdx = (showCompanionStarlights ? DIGIT_COMPANION_CANDLES.length : 0) + idx;
              const isFused = candleMode === 'fused';
              return (
                <group key={`digit-${idx}-${d.ch}`} position={[d.offsetX, CAKE_TOP_Y, 0]}>
                  {/* 金色底座插针 */}
                  <mesh position={[d.spec.pinX * d.scale, 0.38, 0]}>
                    <cylinderGeometry args={[0.042, 0.032, 0.78, 12]} />
                    <meshStandardMaterial
                      color="#f5d18c"
                      metalness={0.95}
                      roughness={0.14}
                      transparent={isFused}
                      opacity={isFused ? 0.78 : 1}
                    />
                  </mesh>
                  <mesh position={[d.spec.pinX * d.scale, 0.05, 0]}>
                    <cylinderGeometry args={[0.15, 0.18, 0.1, 18]} />
                    <meshStandardMaterial
                      color="#f0be64"
                      metalness={0.92}
                      roughness={0.18}
                      transparent={isFused}
                      opacity={isFused ? 0.78 : 1}
                    />
                  </mesh>

                  {/* 立体香槟金数字主体 */}
                  <group position={[0, 0.62, 0]} scale={[d.scale, d.scale, d.scale]}>
                    {d.spec.strokes.map((stroke, sIdx) => (
                      <group key={sIdx}>
                        <mesh geometry={stroke.geometry}>
                          <meshStandardMaterial
                            color="#ffdca0"
                            emissive="#ff9f78"
                            emissiveIntensity={candlesLit ? (isFused ? 0.42 : 0.32) : 0.1}
                            metalness={0.86}
                            roughness={0.16}
                            envMapIntensity={2.0}
                            transparent={isFused}
                            opacity={isFused ? 0.72 : 1}
                          />
                        </mesh>
                        {stroke.caps.map((cap, cIdx) => (
                          <mesh key={cIdx} position={[cap.x, cap.y, cap.z]}>
                            <sphereGeometry args={[DIGIT_TUBE_RADIUS, 12, 12]} />
                            <meshStandardMaterial
                              color="#ffdca0"
                              emissive="#ff9f78"
                              emissiveIntensity={candlesLit ? (isFused ? 0.42 : 0.32) : 0.1}
                              metalness={0.86}
                              roughness={0.16}
                              envMapIntensity={2.0}
                              transparent={isFused}
                              opacity={isFused ? 0.72 : 1}
                            />
                          </mesh>
                        ))}
                      </group>
                    ))}

                    {/* 融合模式专属：沿数字笔画璀璨凝聚的 520 颗碎钻星光外衣 */}
                    {isFused && (
                      <StarlightDigitAura
                        spec={d.spec}
                        seed={idx}
                        candlesLit={candlesLit}
                        dotTex={softDotTex}
                      />
                    )}

                    {/* 烛芯 */}
                    <mesh position={[d.spec.wickPos.x, d.spec.wickPos.y + 0.04, 0]}>
                      <cylinderGeometry args={[0.015, 0.017, 0.18, 8]} />
                      <meshStandardMaterial color="#2b1e1a" roughness={0.9} />
                    </mesh>

                    {/* 数字顶端饱满 ✦ 四芒钻石星火 */}
                    <StarlightFlame
                      flameRef={(el) => { flameRefs.current[flameIdx] = el; }}
                      position={[d.spec.wickPos.x, d.spec.wickPos.y + 0.14, 0]}
                      isPrimary={true}
                      pureStar={isFused}
                      crossTex={crossTex}
                      haloTex={haloTex}
                    />
                  </group>
                </group>
              );
            })}
          </>
        ) : showPureStarlights ? (
          STARLIGHT_CANDLE_SPECS.map((c, idx) => (
            <group key={`starlight-${idx}`} position={[c.x, CAKE_TOP_Y, c.z]}>
              <StarlightCandleColumn
                height={c.height}
                seed={idx}
                candlesLit={candlesLit}
                dotTex={softDotTex}
              />
              <StarlightFlame
                flameRef={(el) => { flameRefs.current[idx] = el; }}
                position={[0, c.height + 0.14, 0]}
                isPrimary={idx === 0}
                pureStar={true}
                crossTex={crossTex}
                haloTex={haloTex}
              />
            </group>
          ))
        ) : (
          CANDLE_SPECS.map((c, idx) => {
            const baseY = CAKE_TOP_Y;
            const bodyCenterY = baseY + c.height / 2;
            const topY = baseY + c.height;
            return (
              <group key={`classic-${idx}`} position={[c.x, 0, c.z]}>
                {/* 精致香槟金烛托 */}
                <mesh position={[0, baseY + 0.05, 0]}>
                  <cylinderGeometry args={[0.135, 0.165, 0.1, 16]} />
                  <meshStandardMaterial color="#f5cc7a" metalness={0.92} roughness={0.18} />
                </mesh>
                {/* 柔光星纱感细蜡烛柱身 */}
                <mesh position={[0, bodyCenterY, 0]}>
                  <cylinderGeometry args={[0.088, 0.098, c.height, 16]} />
                  <meshStandardMaterial
                    color={c.color}
                    roughness={0.28}
                    metalness={0.16}
                    emissive={c.stripe}
                    emissiveIntensity={candlesLit ? 0.24 : 0.05}
                    transparent
                    opacity={0.92}
                  />
                </mesh>
                {/* 金粉丝带环 */}
                <mesh position={[0, baseY + c.height * 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.098, 0.014, 8, 18]} />
                  <meshStandardMaterial color={c.stripe} metalness={0.85} roughness={0.2} />
                </mesh>
                <mesh position={[0, baseY + c.height * 0.72, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.094, 0.014, 8, 18]} />
                  <meshStandardMaterial color={c.stripe} metalness={0.85} roughness={0.2} />
                </mesh>
                {/* 烛芯 */}
                <mesh position={[0, topY + 0.08, 0]}>
                  <cylinderGeometry args={[0.013, 0.015, 0.16, 8]} />
                  <meshStandardMaterial color="#2b1e1a" roughness={0.9} />
                </mesh>
                {/* 钻石四角星芒烛火 */}
                <StarlightFlame
                  flameRef={(el) => { flameRefs.current[idx] = el; }}
                  position={[0, topY + 0.18, 0]}
                  isPrimary={idx === 0}
                  crossTex={crossTex}
                  haloTex={haloTex}
                />
              </group>
            );
          })
        )}
      </group>

      {/* 吹灭蜡烛后的星光许愿星尘 */}
      <points ref={wishPointsRef} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[wishData.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[wishData.colors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={softDotTex}
          size={0.34}
          vertexColors
          transparent
          opacity={0}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* 三层碎钻星光蛋糕主粒子（GPU Shader） */}
      <points key={count} geometry={cakeGeometry} material={cakeMaterial} frustumCulled={false} />
    </group>
  );
};

export default ParticleCake;
