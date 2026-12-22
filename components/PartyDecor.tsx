import React, { useMemo, useRef, useEffect, useState, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_BASE_Y } from '../constants';
import { AppMode, AudioData } from '../types';
import { getCrossStarTexture, getHaloGlowTexture, getSoftDotTexture } from '../lib/starTextures';
import { BalloonPatternKind, getBalloonPatternTexture } from '../lib/patisserieTextures';
import { playBalloonPop, playWishChime } from '../lib/soundEffects';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  lite?: boolean;
  onGiftBoxTap?: (surprise: string, triggerFirework?: boolean) => void;
  /** 开场底座礼盒与许愿瓶渐显进度 ref（0..1，常态交互为 1） */
  giftsRevealRef?: React.MutableRefObject<number>;
  /** 开场气球与灯串缓升渐显进度 ref（0..1，常态交互为 1） */
  balloonsRevealRef?: React.MutableRefObject<number>;
}

/** 高精度丝滑氦气球轮廓（64×64 样条曲面，边缘与清漆高光完全圆润无折角） */
function createBalloonGeometry(): THREE.LatheGeometry {
  // 1. 底部扎口小裙边（精细平滑采样）
  const knotCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.001, -1.15),
    new THREE.Vector2(0.072, -1.14),
    new THREE.Vector2(0.056, -1.08),
    new THREE.Vector2(0.036, -1.03),
  ]);

  // 2. 气球主体优雅饱满梨形平滑样条（与扎口自然过渡）
  const bodyCurve = new THREE.SplineCurve([
    new THREE.Vector2(0.036, -1.03),
    new THREE.Vector2(0.14, -0.94),
    new THREE.Vector2(0.42, -0.72),
    new THREE.Vector2(0.72, -0.38),
    new THREE.Vector2(0.91, 0.02),
    new THREE.Vector2(0.95, 0.36),
    new THREE.Vector2(0.84, 0.70),
    new THREE.Vector2(0.58, 0.94),
    new THREE.Vector2(0.28, 1.06),
    new THREE.Vector2(0.001, 1.10),
  ]);

  const pts = [...knotCurve.getPoints(10), ...bodyCurve.getPoints(56).slice(1)];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}

/** 饱满圆润的 3D 充气金属铝膜爱心气球几何（光滑枕形膨胀曲面，无生硬扁平感） */
function createHeartBalloonGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.78);
  shape.bezierCurveTo(-0.98, -0.18, -1.16, 0.64, -0.52, 0.86);
  shape.bezierCurveTo(-0.18, 0.96, 0, 0.64, 0, 0.44);
  shape.bezierCurveTo(0, 0.64, 0.18, 0.96, 0.52, 0.86);
  shape.bezierCurveTo(1.16, 0.64, 0.98, -0.18, 0, -0.78);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    curveSegments: 32,
    bevelEnabled: true,
    bevelThickness: 0.34,
    bevelSize: 0.14,
    bevelSegments: 12,
  });
  geo.center();

  // 给中心区域叠加柔和的充气鼓包感，还原真实铝膜气球饱满轮廓
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x * 0.88, (y - 0.08) * 0.95);
    const puff = Math.max(0, 1 - dist * dist * 0.65);
    pos.setZ(i, z * (1 + puff * 0.48));
  }
  geo.computeVertexNormals();
  return geo;
}

/** 气球下方柔和微卷的香槟金丝带 */
function createRibbonTailGeometry(length: number, curlSeed: number): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const segs = 18;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const swayX = Math.sin(t * Math.PI * 2.1 + curlSeed) * (0.08 + t * 0.16);
    const swayZ = Math.cos(t * Math.PI * 1.7 + curlSeed * 1.3) * (0.06 + t * 0.14);
    pts.push(new THREE.Vector3(swayX, -t * length, swayZ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 24, 0.014, 6, false);
}

/** 许愿玻璃瓶优雅弧肩轮廓（带瓶口卷边） */
function createWishJarGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.37, 0.06),
    new THREE.Vector2(0.39, 0.42),
    new THREE.Vector2(0.36, 0.62), // 圆润瓶肩
    new THREE.Vector2(0.22, 0.76), // 收口瓶颈
    new THREE.Vector2(0.22, 0.88),
    new THREE.Vector2(0.255, 0.91), // 瓶口卷边
    new THREE.Vector2(0.255, 0.95),
    new THREE.Vector2(0.21, 0.95),
    new THREE.Vector2(0.19, 0.86),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

interface BalloonSpec {
  id: string;
  position: [number, number, number];
  scale: number;
  kind: 'bobo' | 'champagne' | 'rose' | 'lilac' | 'heartFoil';
  pattern?: BalloonPatternKind;
  color: string;
  ribbonLen: number;
  phase: number;
  tilt: [number, number, number];
  faceYaw?: number;
}

const BALLOONS: BalloonSpec[] = [
  // 左侧主气球群（透明烫金波波球 + 立体玫瑰金爱心铝膜球 + 印花珠光球）
  { id: 'l-bobo-1', position: [-9.8, 3.6, -2.6], scale: 1.5, kind: 'bobo', pattern: 'boboPrint', color: '#fff4e8', ribbonLen: 4.8, phase: 0.2, tilt: [0.06, 0, -0.09], faceYaw: 0.16 },
  { id: 'l-rose-1', position: [-11.4, 1.5, -1.2], scale: 1.22, kind: 'rose', pattern: 'happyBirthday', color: '#f28fb6', ribbonLen: 4.1, phase: 1.4, tilt: [-0.04, 0, -0.13], faceYaw: 0.24 },
  { id: 'l-heart-1', position: [-8.35, 1.15, -4.1], scale: 0.98, kind: 'heartFoil', color: '#ff8fb8', ribbonLen: 3.9, phase: 2.3, tilt: [0.04, 0.28, -0.08] },
  { id: 'l-bobo-2', position: [-10.9, 5.9, -5.2], scale: 1.24, kind: 'champagne', pattern: 'constellation', color: '#f3cf96', ribbonLen: 5.0, phase: 3.1, tilt: [0.05, 0, -0.1], faceYaw: 0.12 },
  { id: 'l-lilac-1', position: [-7.5, 5.6, -6.2], scale: 1.04, kind: 'lilac', pattern: 'snakeLucky', color: '#caa2eb', ribbonLen: 4.3, phase: 4.0, tilt: [-0.04, 0, -0.05], faceYaw: 0.18 },

  // 右侧主气球群（与左侧高低对称呼应，含香槟金爱心铝膜球与法式波点爱心球）
  { id: 'r-bobo-1', position: [9.9, 4.1, -2.2], scale: 1.54, kind: 'bobo', pattern: 'boboPrint', color: '#fff4ea', ribbonLen: 4.9, phase: 0.9, tilt: [0.05, 0, 0.08], faceYaw: -0.16 },
  { id: 'r-gold-1', position: [11.5, 1.9, -0.9], scale: 1.24, kind: 'champagne', pattern: 'constellation', color: '#f2ca8c', ribbonLen: 4.2, phase: 2.0, tilt: [-0.04, 0, 0.12], faceYaw: -0.22 },
  { id: 'r-heart-1', position: [8.55, 1.2, -4.2], scale: 1.0, kind: 'heartFoil', color: '#f6cf8a', ribbonLen: 3.8, phase: 3.4, tilt: [0.05, -0.26, 0.08] },
  { id: 'r-rose-2', position: [10.6, 6.2, -5.5], scale: 1.2, kind: 'rose', pattern: 'polkaHeart', color: '#f499bc', ribbonLen: 5.1, phase: 4.7, tilt: [-0.03, 0, 0.11], faceYaw: -0.14 },
  { id: 'r-lilac-1', position: [7.7, 5.9, -6.5], scale: 1.02, kind: 'lilac', pattern: 'snakeLucky', color: '#cca4ec', ribbonLen: 4.4, phase: 5.4, tilt: [0.04, 0, 0.05], faceYaw: -0.18 },

  // 远后高空点缀（拉深景深，不遮挡顶层蜡烛）
  { id: 'b-bobo-l', position: [-5.2, 7.7, -9.2], scale: 1.08, kind: 'bobo', pattern: 'boboPrint', color: '#fff5ec', ribbonLen: 4.5, phase: 1.8, tilt: [0.04, 0, -0.04], faceYaw: 0.08 },
  { id: 'b-rose-r', position: [5.4, 8.0, -9.6], scale: 1.06, kind: 'rose', pattern: 'polkaHeart', color: '#f39ec0', ribbonLen: 4.5, phase: 4.2, tilt: [-0.04, 0, 0.04], faceYaw: -0.08 },
];

/** 破球后新升起气球的随机款式池（每次戳破都会从下方飘来一颗惊喜新款！） */
const RESPAWN_STYLES: Pick<BalloonSpec, 'kind' | 'pattern' | 'color'>[] = [
  { kind: 'bobo', pattern: 'boboPrint', color: '#fff4ea' },
  { kind: 'rose', pattern: 'happyBirthday', color: '#f28fb6' },
  { kind: 'champagne', pattern: 'constellation', color: '#f3cf96' },
  { kind: 'rose', pattern: 'polkaHeart', color: '#f59ec0' },
  { kind: 'lilac', pattern: 'snakeLucky', color: '#cca4ec' },
  { kind: 'heartFoil', color: '#ff8fb8' },
  { kind: 'heartFoil', color: '#f6cf8a' },
];

interface PopBurstEvent {
  id: number;
  position: [number, number, number];
  color: string;
}

/** 气球戳破时的 3D 星光彩纸绽放特效（星尘火花喷射 + 柔光扩散环 + 中心星闪） */
const BalloonPopBurst: React.FC<{
  burst: PopBurstEvent;
  dotTex: THREE.CanvasTexture;
  haloTex: THREE.CanvasTexture;
  crossTex: THREE.CanvasTexture;
  onDone: (id: number) => void;
}> = ({ burst, dotTex, haloTex, crossTex, onDone }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const flashRef = useRef<THREE.Sprite>(null);
  const ageRef = useRef(0);
  const doneRef = useRef(false);
  const count = 64;

  const { positions, velocities, colors } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);

    const baseC = new THREE.Color(burst.color);
    const palette = [
      baseC,
      new THREE.Color('#ffe09e'),
      new THREE.Color('#ff8eb8'),
      new THREE.Color('#fff9f0'),
    ];

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const speed = 2.6 + Math.random() * 5.2;

      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = 0;

      vel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      vel[i * 3 + 1] = Math.cos(phi) * speed + 1.2;
      vel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;

      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, velocities: vel, colors: col };
  }, [burst.color]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    ageRef.current += dt;
    const age = ageRef.current;
    const life = 1.45;

    if (age >= life) {
      if (!doneRef.current) {
        doneRef.current = true;
        onDone(burst.id);
      }
      return;
    }

    const p = age / life;

    if (pointsRef.current) {
      const attr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const drag = Math.max(0, 1 - dt * 2.5);
      for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        velocities[i3] *= drag;
        velocities[i3 + 1] = velocities[i3 + 1] * drag - 3.4 * dt;
        velocities[i3 + 2] *= drag;

        arr[i3] += velocities[i3] * dt;
        arr[i3 + 1] += velocities[i3 + 1] * dt;
        arr[i3 + 2] += velocities[i3 + 2] * dt;
      }
      attr.needsUpdate = true;

      const mat = pointsRef.current.material as THREE.PointsMaterial;
      mat.opacity = Math.pow(1 - p, 1.35);
      mat.size = 0.28 * (1 - p * 0.35);
    }

    // 快速扩散的柔光冲击环
    if (ringRef.current) {
      const rp = Math.min(1, age / 0.42);
      ringRef.current.scale.setScalar(0.5 + rp * 3.2);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - rp) * 0.72;
      ringRef.current.visible = rp < 1;
    }

    // 瞬间绽放的中心四角星芒闪光
    if (flashRef.current) {
      const fp = Math.min(1, age / 0.36);
      const s = 1.8 + Math.sin(fp * Math.PI) * 2.4;
      flashRef.current.scale.set(s, s, 1);
      (flashRef.current.material as THREE.SpriteMaterial).opacity = (1 - fp) * 0.95;
      flashRef.current.visible = fp < 1;
    }
  });

  return (
    <group position={burst.position}>
      {/* 星光彩纸碎片粒子 */}
      <points ref={pointsRef} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={dotTex}
          size={0.28}
          vertexColors
          transparent
          opacity={1}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* 瞬间扩散柔光圆环 */}
      <mesh ref={ringRef}>
        <ringGeometry args={[0.72, 0.92, 32]} />
        <meshBasicMaterial
          color="#ffe0b2"
          transparent
          opacity={0.72}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 中心璀璨星闪 */}
      <sprite ref={flashRef} scale={[2.4, 2.4, 1]}>
        <spriteMaterial
          map={crossTex}
          color="#fffaf0"
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite scale={[2.8, 2.8, 1]}>
        <spriteMaterial
          map={haloTex}
          color={burst.color}
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
};

interface GiftBoxSpec {
  id: string;
  position: [number, number, number];
  size: [number, number, number]; // w, h, d
  rotY: number;
  boxColor: string;
  lidColor: string;
  ribbonColor: string;
  surprise: string;
  triggersFirework?: boolean;
}

const GIFT_BOXES: GiftBoxSpec[] = [
  // 左前丝绒礼盒组（各自独立坐落于星尘托盘，每个都可自由掀盖拆盲盒！）
  {
    id: 'g-l1',
    position: [-6.45, CAKE_BASE_Y - 0.12, 3.05],
    size: [1.32, 0.98, 1.32],
    rotY: 0.42,
    boxColor: '#56245e',
    lidColor: '#662c6e',
    ribbonColor: '#f5cf86',
    surprise: '🍜 拆出「全年干饭不胖券」· 奶茶火锅烤肉随便点，热量自动转移给空气 ✨',
  },
  {
    id: 'g-l2',
    position: [-5.45, CAKE_BASE_Y - 0.12, 4.18],
    size: [0.88, 0.68, 0.88],
    rotY: -0.28,
    boxColor: '#c96288',
    lidColor: '#d97298',
    ribbonColor: '#fff2dc',
    surprise: '🏔️ 拆出「环游风景通行证」· 下一站去雪山、海边或游乐场，好天气已提前预约 ✨',
  },
  {
    id: 'g-l3',
    position: [-7.55, CAKE_BASE_Y - 0.12, 2.28],
    size: [0.78, 0.58, 0.78],
    rotY: 0.82,
    boxColor: '#f0dac2',
    lidColor: '#f8e6d2',
    ribbonColor: '#e26a95',
    surprise: '📷 拆出「专属摄影升级券」· 摄影师郑重承诺：以后构图拉满，绝不再把你拍翻车 ✨',
  },

  // 右前丝绒礼盒组
  {
    id: 'g-r1',
    position: [6.4, CAKE_BASE_Y - 0.12, 3.25],
    size: [1.26, 0.92, 1.18],
    rotY: -0.48,
    boxColor: '#b9537b',
    lidColor: '#cb628c',
    ribbonColor: '#f7d58e',
    surprise: '🛌 拆出「周末自然醒特权卡」· 睡到阳光晒进被窝，远离早八与吵闹闹钟 ✨',
  },
  {
    id: 'g-r2',
    position: [5.38, CAKE_BASE_Y - 0.12, 4.35],
    size: [0.86, 0.64, 0.86],
    rotY: 0.34,
    boxColor: '#4c2156',
    lidColor: '#5c2a68',
    ribbonColor: '#f8d898',
    surprise: '🎟️ 拆出「本命灵蛇护身符」· 逢凶化吉、福禄安康，十二生肖灵蛇全天候守护 ✨',
  },

  // 侧后平衡礼盒（其中香槟白盒藏着「隐藏烟花加场」惊喜彩蛋！）
  {
    id: 'g-bl',
    position: [-7.0, CAKE_BASE_Y - 0.12, -2.1],
    size: [1.15, 0.86, 1.15],
    rotY: 0.65,
    boxColor: '#7a4888',
    lidColor: '#8d589c',
    ribbonColor: '#f6d48c',
    surprise: '🌈 拆出「晴天制造机凭证」· 哪怕偶尔遇见雨天，伞下也总有热腾腾的好运等你 ✨',
  },
  {
    id: 'g-br',
    position: [7.15, CAKE_BASE_Y - 0.12, -1.85],
    size: [1.18, 0.88, 1.18],
    rotY: -0.58,
    boxColor: '#eed8c0',
    lidColor: '#f6e4cf',
    ribbonColor: '#d9638e',
    surprise: '🎆 拆出「专属烟花加场券」· 漫天流光星火已为你即刻绽放 ✨',
    triggersFirework: true,
  },
];

interface WishJarSpec {
  id: string;
  position: [number, number, number];
  scale: number;
  phase: number;
  tint: string;
}

const WISH_JARS: WishJarSpec[] = [
  { id: 'jar-fl', position: [-4.45, CAKE_BASE_Y - 0.12, 5.12], scale: 1.08, phase: 0.0, tint: '#ffcf80' },
  { id: 'jar-fr', position: [4.35, CAKE_BASE_Y - 0.12, 5.18], scale: 1.02, phase: 1.7, tint: '#ffb5ce' },
  { id: 'jar-sl', position: [-7.35, CAKE_BASE_Y - 0.12, 0.72], scale: 0.94, phase: 3.2, tint: '#ffd994' },
  { id: 'jar-sr', position: [7.38, CAKE_BASE_Y - 0.12, 0.95], scale: 0.96, phase: 4.8, tint: '#ffd48c' },
];

/** 透明波波球内部闪烁的金色星屑粒子 */
const BoboConfettiCore: React.FC<{ radius: number; phase: number; dotTex: THREE.CanvasTexture }> = ({
  radius,
  phase,
  dotTex,
}) => {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 28;

  const { positions, colors } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      new THREE.Color('#ffe09c'),
      new THREE.Color('#ff9cc2'),
      new THREE.Color('#fff8ec'),
    ];
    for (let i = 0; i < count; i++) {
      // 集中在波波球内壁附近，仿佛贴在透明球壁上的闪粉亮片
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = radius * (0.58 + Math.random() * 0.28);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 1.05 + 0.08;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { positions: pos, colors: col };
  }, [radius]);

  useFrame((state) => {
    if (!pointsRef.current) return;
    const t = state.clock.getElapsedTime();
    pointsRef.current.rotation.y = t * 0.28 + phase;
    pointsRef.current.rotation.z = Math.sin(t * 0.6 + phase) * 0.15;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={dotTex}
        size={0.22}
        vertexColors
        transparent
        opacity={0.95}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
};

/** 精致丝绒可拆盲盒礼盒（点击 Q 弹跳起 + 3D 掀盖 + 喷涌香槟星光粒子 + 弹出惊喜彩蛋券） */
const VelvetGiftBox: React.FC<{
  spec: GiftBoxSpec;
  haloTex: THREE.CanvasTexture;
  dotTex: THREE.CanvasTexture;
  onUnbox?: (surprise: string, triggerFirework?: boolean) => void;
}> = ({ spec, haloTex, dotTex, onUnbox }) => {
  const [w, h, d] = spec.size;
  const lidH = Math.min(0.22, h * 0.26);
  const bodyH = h - lidH * 0.55;
  const ribW = Math.min(w, d) * 0.15;

  const boxGroupRef = useRef<THREE.Group>(null);
  const lidPivotRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const sparkRef = useRef<THREE.Points>(null);

  const openAgeRef = useRef(99); // >= 4.6 表示关闭静止态
  const hoveredRef = useRef(false);
  const sparkCount = 28;

  const { sparkPos, sparkVel, sparkCol } = useMemo(() => {
    const pos = new Float32Array(sparkCount * 3);
    const vel = new Float32Array(sparkCount * 3);
    const col = new Float32Array(sparkCount * 3);
    const palette = [
      new THREE.Color('#ffe09e'),
      new THREE.Color('#ff94bc'),
      new THREE.Color('#fff9f0'),
    ];
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.65 + Math.random() * 1.35;
      pos[i * 3] = 0;
      pos[i * 3 + 1] = bodyH;
      pos[i * 3 + 2] = 0;
      vel[i * 3] = Math.cos(a) * spd;
      vel[i * 3 + 1] = 2.0 + Math.random() * 2.3;
      vel[i * 3 + 2] = Math.sin(a) * spd;
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    return { sparkPos: pos, sparkVel: vel, sparkCol: col };
  }, [bodyH]);

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    openAgeRef.current = 0;
    playWishChime();
    onUnbox?.(spec.surprise, spec.triggersFirework);
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    if (openAgeRef.current < 5.0) {
      openAgeRef.current += dt;
    }
    const age = openAgeRef.current;

    // 1. 盒身 Q 弹跳跃 + 悬停微浮呼吸
    if (boxGroupRef.current) {
      const hop = age < 0.34 ? Math.sin((age / 0.34) * Math.PI) : 0;
      const hoverLift = hoveredRef.current && age >= 4.5 ? 0.06 + Math.sin(t * 5) * 0.025 : 0;
      boxGroupRef.current.position.y = spec.position[1] + hop * 0.22 + hoverLift;
      const stretch = hop * 0.1;
      boxGroupRef.current.scale.set(1 - stretch * 0.4, 1 + stretch, 1 - stretch * 0.4);
    }

    // 2. 盒盖围绕后沿平滑掀开（0.12s -> 0.58s 掀开，保持到 3.6s，4.35s 优雅盖回）
    let lidOpen = 0;
    if (age < 4.4) {
      if (age < 0.12) {
        lidOpen = 0;
      } else if (age < 0.58) {
        const p = (age - 0.12) / 0.46;
        lidOpen = 1 - Math.pow(1 - p, 3);
      } else if (age < 3.55) {
        lidOpen = 1 + Math.sin((age - 0.58) * 3.2) * 0.04;
      } else {
        const p = (age - 3.55) / 0.85;
        lidOpen = Math.max(0, 1 - p * p);
      }
    }

    if (lidPivotRef.current) {
      lidPivotRef.current.rotation.x = -lidOpen * 1.18;
      lidPivotRef.current.position.y = h - lidH * 0.65 + lidOpen * 0.06;
    }

    // 3. 盒内温暖香槟光晕
    if (glowRef.current) {
      const glowOp = lidOpen > 0.05 ? Math.min(0.88, lidOpen * 0.85) : 0;
      glowRef.current.visible = glowOp > 0.01;
      (glowRef.current.material as THREE.SpriteMaterial).opacity = glowOp;
      const gs = Math.max(w, d) * (1.2 + lidOpen * 0.9);
      glowRef.current.scale.set(gs, gs, 1);
    }

    // 4. 盒口喷涌而出的星光惊喜粒子（0.15s -> 2.15s）
    if (sparkRef.current) {
      const spAge = age - 0.15;
      if (spAge > 0 && spAge < 2.0) {
        sparkRef.current.visible = true;
        const p = spAge / 2.0;
        const attr = sparkRef.current.geometry.attributes.position as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < sparkCount; i++) {
          const i3 = i * 3;
          arr[i3] = sparkVel[i3] * spAge * (1 - p * 0.35);
          arr[i3 + 1] = bodyH + sparkVel[i3 + 1] * spAge - 1.55 * spAge * spAge;
          arr[i3 + 2] = sparkVel[i3 + 2] * spAge * (1 - p * 0.35);
        }
        attr.needsUpdate = true;
        (sparkRef.current.material as THREE.PointsMaterial).opacity = Math.sin(p * Math.PI);
      } else {
        sparkRef.current.visible = false;
      }
    }
  });

  return (
    <group
      ref={boxGroupRef}
      position={spec.position}
      rotation={[0, spec.rotY, 0]}
      onClick={handleClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        hoveredRef.current = true;
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        hoveredRef.current = false;
        document.body.style.cursor = 'auto';
      }}
    >
      {/* 礼盒主体（绒面微光泽质感） */}
      <mesh position={[0, bodyH / 2, 0]}>
        <boxGeometry args={[w, bodyH, d]} />
        <meshPhysicalMaterial
          color={spec.boxColor}
          roughness={0.62}
          metalness={0.04}
          sheen={0.85}
          sheenColor="#ffe4ee"
          envMapIntensity={0.85}
        />
      </mesh>

      {/* 盒身十字香槟缎面丝带 */}
      <mesh position={[0, bodyH / 2, 0]}>
        <boxGeometry args={[ribW, bodyH + 0.01, d + 0.03]} />
        <meshPhysicalMaterial
          color={spec.ribbonColor}
          roughness={0.22}
          metalness={0.68}
          clearcoat={0.5}
          envMapIntensity={1.6}
        />
      </mesh>
      <mesh position={[0, bodyH / 2, 0]}>
        <boxGeometry args={[w + 0.03, bodyH + 0.01, ribW]} />
        <meshPhysicalMaterial
          color={spec.ribbonColor}
          roughness={0.22}
          metalness={0.68}
          clearcoat={0.5}
          envMapIntensity={1.6}
        />
      </mesh>

      {/* 盒内暖金光芒（掀盖时亮起） */}
      <sprite ref={glowRef} position={[0, bodyH + 0.08, 0]} visible={false}>
        <spriteMaterial
          map={haloTex}
          color={spec.triggersFirework ? '#ff9cc4' : '#ffd894'}
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* 掀盖喷涌的星光惊喜粒子 */}
      <points ref={sparkRef} visible={false} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[sparkPos, 3]} />
          <bufferAttribute attach="attributes-color" args={[sparkCol, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={dotTex}
          size={0.22}
          vertexColors
          transparent
          opacity={0}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* 可翻转掀开的盒盖组（以后上沿为旋转轴，连同盖顶丝带与四叶蝴蝶结一起自然翻开） */}
      <group ref={lidPivotRef} position={[0, h - lidH * 0.65, -d / 2]}>
        <group position={[0, lidH * 0.15, d / 2]}>
          {/* 略微外扩的精致盒盖 */}
          <mesh>
            <boxGeometry args={[w + 0.06, lidH, d + 0.06]} />
            <meshPhysicalMaterial
              color={spec.lidColor}
              roughness={0.56}
              metalness={0.05}
              sheen={0.9}
              sheenColor="#ffecf2"
              envMapIntensity={0.95}
            />
          </mesh>

          {/* 盒盖十字丝带 */}
          <mesh position={[0, 0.005, 0]}>
            <boxGeometry args={[ribW, lidH + 0.02, d + 0.085]} />
            <meshPhysicalMaterial
              color={spec.ribbonColor}
              roughness={0.22}
              metalness={0.68}
              clearcoat={0.5}
              envMapIntensity={1.6}
            />
          </mesh>
          <mesh position={[0, 0.005, 0]}>
            <boxGeometry args={[w + 0.085, lidH + 0.02, ribW]} />
            <meshPhysicalMaterial
              color={spec.ribbonColor}
              roughness={0.22}
              metalness={0.68}
              clearcoat={0.5}
              envMapIntensity={1.6}
            />
          </mesh>

          {/* 盒顶立体四叶丝带蝴蝶结 */}
          <group position={[0, lidH / 2 + 0.055, 0]}>
            {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((ang, k) => (
              <mesh
                key={k}
                position={[Math.cos(ang) * ribW * 0.85, ribW * 0.32, Math.sin(ang) * ribW * 0.85]}
                rotation={[Math.sin(ang) * 0.35, -ang, -Math.cos(ang) * 0.35]}
                scale={[ribW * 0.95, ribW * 0.56, ribW * 0.44]}
              >
                <torusGeometry args={[0.72, 0.34, 8, 16]} />
                <meshPhysicalMaterial
                  color={spec.ribbonColor}
                  roughness={0.22}
                  metalness={0.72}
                  clearcoat={0.6}
                  envMapIntensity={1.7}
                />
              </mesh>
            ))}
            <mesh position={[0, ribW * 0.25, 0]}>
              <sphereGeometry args={[ribW * 0.48, 12, 12]} />
              <meshPhysicalMaterial color={spec.ribbonColor} roughness={0.18} metalness={0.78} clearcoat={0.7} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
};

/** 发光萤火许愿玻璃瓶（透明玻璃瓶身 + 软木塞 + 瓶颈金绳 + 瓶内灵动闪烁萤火微光） */
const FireflyWishJar: React.FC<{
  spec: WishJarSpec;
  jarGeo: THREE.BufferGeometry;
  haloTex: THREE.CanvasTexture;
  dotTex: THREE.CanvasTexture;
}> = ({ spec, jarGeo, haloTex, dotTex }) => {
  const fireflyRef = useRef<THREE.Points>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const count = 16;

  const { basePos, positions, phases } = useMemo(() => {
    const base = new Float32Array(count * 3);
    const pos = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.05 + Math.random() * 0.22;
      const y = 0.12 + Math.random() * 0.48;
      base[i * 3] = Math.cos(a) * r;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = Math.sin(a) * r;
      pos[i * 3] = base[i * 3];
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = base[i * 3 + 2];
      ph[i] = Math.random() * Math.PI * 2;
    }
    return { basePos: base, positions: pos, phases: ph };
  }, []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (fireflyRef.current) {
      const attr = fireflyRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const p = phases[i] + spec.phase;
        arr[i * 3] = basePos[i * 3] + Math.sin(t * 1.4 + p) * 0.045;
        arr[i * 3 + 1] = basePos[i * 3 + 1] + Math.sin(t * 1.8 + p * 1.3) * 0.06;
        arr[i * 3 + 2] = basePos[i * 3 + 2] + Math.cos(t * 1.3 + p) * 0.045;
      }
      attr.needsUpdate = true;
    }
    if (glowRef.current) {
      const pulse = 0.62 + 0.16 * Math.sin(t * 2.4 + spec.phase);
      (glowRef.current.material as THREE.SpriteMaterial).opacity = pulse;
    }
  });

  return (
    <group position={spec.position} scale={[spec.scale, spec.scale, spec.scale]}>
      {/* 瓶内柔和暖金光晕核心 */}
      <sprite ref={glowRef} position={[0, 0.38, 0]} scale={[1.55, 1.55, 1]}>
        <spriteMaterial
          map={haloTex}
          color={spec.tint}
          transparent
          opacity={0.65}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* 瓶内飘浮闪烁的萤火星尘 */}
      <points ref={fireflyRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          map={dotTex}
          color="#fff4d2"
          size={0.14}
          transparent
          opacity={0.96}
          sizeAttenuation
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* 晶透玻璃许愿瓶身 */}
      <mesh geometry={jarGeo}>
        <meshPhysicalMaterial
          color="#fff7fb"
          transparent
          opacity={0.32}
          roughness={0.06}
          metalness={0.05}
          clearcoat={1.0}
          clearcoatRoughness={0.03}
          iridescence={0.45}
          depthWrite={false}
          side={THREE.DoubleSide}
          envMapIntensity={1.8}
        />
      </mesh>

      {/* 软木瓶塞 */}
      <mesh position={[0, 0.94, 0]}>
        <cylinderGeometry args={[0.205, 0.175, 0.22, 16]} />
        <meshStandardMaterial color="#b98a5f" roughness={0.86} metalness={0.02} />
      </mesh>

      {/* 瓶颈香槟金细麻绳环 */}
      <mesh position={[0, 0.81, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.228, 0.018, 8, 22]} />
        <meshStandardMaterial color="#f5d18c" metalness={0.85} roughness={0.24} />
      </mesh>
    </group>
  );
};

/** 优雅的星光蝴蝶单侧双翼轮廓（上大前翅 + 下小圆后翅） */
function createButterflyWingGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  // 上前翅
  shape.bezierCurveTo(0.14, 0.24, 0.42, 0.36, 0.48, 0.16);
  shape.bezierCurveTo(0.52, 0.02, 0.34, -0.05, 0.14, -0.04);
  // 下后翅
  shape.bezierCurveTo(0.32, -0.08, 0.36, -0.26, 0.20, -0.32);
  shape.bezierCurveTo(0.08, -0.36, 0.02, -0.18, 0, -0.06);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 14);
}

/** 方案 2：后景微垂暖光灯串弧线 + 电影感柔焦大光斑 (Bokeh) */
const FairyLightsAndBokeh: React.FC<{
  audioData: AudioData;
  haloTex: THREE.CanvasTexture;
  dotTex: THREE.CanvasTexture;
  lite?: boolean;
}> = ({ audioData, haloTex, dotTex, lite = false }) => {
  const bulbRefs = useRef<(THREE.Sprite | null)[]>([]);
  const bokehRefs = useRef<(THREE.Sprite | null)[]>([]);

  // 3 道微垂的暖光灯串曲线与灯珠
  const { wireGeos, bulbs } = useMemo(() => {
    const arcs = [
      { x0: -22, x1: 22, yEnds: 10.6, sag: 3.1, z: -13.5, count: 22 },
      { x0: -20, x1: 6, yEnds: 8.6, sag: 2.5, z: -11.5, count: 15 },
      { x0: -6, x1: 20, yEnds: 8.4, sag: 2.4, z: -12.2, count: 15 },
    ];

    const geos: THREE.TubeGeometry[] = [];
    const bulbList: { pos: THREE.Vector3; phase: number; color: string; size: number }[] = [];

    arcs.forEach((arc, aIdx) => {
      const pts: THREE.Vector3[] = [];
      const segs = 28;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const x = THREE.MathUtils.lerp(arc.x0, arc.x1, u);
        // 悬链线自然垂坠感
        const sagAmt = Math.sin(u * Math.PI);
        const y = arc.yEnds - sagAmt * arc.sag;
        const z = arc.z + sagAmt * 1.4;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      geos.push(new THREE.TubeGeometry(curve, 36, 0.014, 5, false));

      for (let b = 1; b < arc.count; b++) {
        const u = b / arc.count;
        const p = curve.getPointAt(u);
        p.y -= 0.08;
        bulbList.push({
          pos: p,
          phase: b * 0.65 + aIdx * 2.1,
          color: b % 4 === 0 ? '#ff9ec2' : b % 3 === 0 ? '#fff4dc' : '#ffd28e',
          size: b % 3 === 0 ? 1.15 : 0.9,
        });
      }
    });

    return { wireGeos: geos, bulbs: bulbList };
  }, []);

  useEffect(() => {
    return () => {
      wireGeos.forEach((g) => g.dispose());
    };
  }, [wireGeos]);

  // 远景电影感柔焦光斑 Bokeh
  const bokehs = useMemo(() => {
    const count = lite ? 14 : 26;
    const colors = ['#ffcf8c', '#ff8eb8', '#c698ff', '#ffe6c4'];
    return Array.from({ length: count }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (5.5 + Math.random() * 19);
      const y = -4.5 + Math.random() * 17;
      const z = -15.5 - Math.random() * 11;
      return {
        basePos: new THREE.Vector3(x, y, z),
        size: 2.8 + Math.random() * 4.4,
        color: colors[i % colors.length],
        baseOpacity: 0.065 + Math.random() * 0.095,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.45,
      };
    });
  }, [lite]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;

    for (let i = 0; i < bulbs.length; i++) {
      const sp = bulbRefs.current[i];
      if (!sp) continue;
      const b = bulbs[i];
      const tw = 0.68 + 0.32 * Math.sin(t * 2.3 + b.phase) + beat * 0.25;
      const s = b.size * (0.9 + tw * 0.25);
      sp.scale.set(s, s, 1);
      (sp.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.72 * tw);
    }

    for (let i = 0; i < bokehs.length; i++) {
      const sp = bokehRefs.current[i];
      if (!sp) continue;
      const bk = bokehs[i];
      sp.position.y = bk.basePos.y + Math.sin(t * bk.speed + bk.phase) * 0.75;
      sp.position.x = bk.basePos.x + Math.cos(t * bk.speed * 0.7 + bk.phase) * 0.55;
      const pulse = 0.78 + 0.22 * Math.sin(t * 1.1 + bk.phase);
      (sp.material as THREE.SpriteMaterial).opacity = bk.baseOpacity * pulse;
    }
  });

  return (
    <group>
      {/* 微垂细金灯线 */}
      {wireGeos.map((geo, i) => (
        <mesh key={`wire-${i}`} geometry={geo}>
          <meshBasicMaterial color="#ffd99a" transparent opacity={0.22} depthWrite={false} />
        </mesh>
      ))}

      {/* 暖金与柔粉星光灯珠 */}
      {bulbs.map((b, i) => (
        <group key={`bulb-${i}`} position={b.pos}>
          <sprite ref={(el) => { bulbRefs.current[i] = el; }} scale={[b.size, b.size, 1]}>
            <spriteMaterial
              map={haloTex}
              color={b.color}
              transparent
              opacity={0.75}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          <sprite scale={[0.24, 0.24, 1]}>
            <spriteMaterial
              map={dotTex}
              color="#fffdf8"
              transparent
              opacity={0.95}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        </group>
      ))}

      {/* 远景电影感柔焦大光斑 Bokeh */}
      {bokehs.map((bk, i) => (
        <sprite
          key={`bokeh-${i}`}
          ref={(el) => { bokehRefs.current[i] = el; }}
          position={bk.basePos}
          scale={[bk.size, bk.size, 1]}
        >
          <spriteMaterial
            map={haloTex}
            color={bk.color}
            transparent
            opacity={bk.baseOpacity}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      ))}
    </group>
  );
};

/** 方案 4：偶发许愿流星 + 绕蛋糕轻盈飞舞的星光小蝴蝶 */
const MeteorsAndButterflies: React.FC<{
  haloTex: THREE.CanvasTexture;
  crossTex: THREE.CanvasTexture;
}> = ({ haloTex, crossTex }) => {
  const wingGeo = useMemo(() => createButterflyWingGeometry(), []);
  useEffect(() => () => { wingGeo.dispose(); }, [wingGeo]);

  // 2 条错开的斜划夜空许愿流星轨迹
  const meteors = useMemo(
    () => [
      {
        start: new THREE.Vector3(-18, 12.5, -16),
        end: new THREE.Vector3(14, 3.8, -15),
        period: 7.2,
        offset: 1.5,
        duration: 1.25,
      },
      {
        start: new THREE.Vector3(19, 13.0, -18),
        end: new THREE.Vector3(-12, 5.0, -16),
        period: 9.8,
        offset: 5.4,
        duration: 1.35,
      },
    ],
    []
  );

  // 3 只绕蛋糕轻盈飞舞的半透明发光星光小蝴蝶
  const butterflies = useMemo(
    () => [
      { radius: 6.6, yBase: 1.8, yAmp: 1.55, speed: 0.42, phase: 0.2, color: '#ffe0a3', scale: 0.72 },
      { radius: 7.4, yBase: -0.6, yAmp: 1.85, speed: -0.36, phase: 2.4, color: '#ff9ec4', scale: 0.66 },
      { radius: 5.8, yBase: 3.6, yAmp: 1.25, speed: 0.5, phase: 4.5, color: '#fff2d8', scale: 0.58 },
    ],
    []
  );

  const meteorGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const meteorTailRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bfGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const bfLeftWingRefs = useRef<(THREE.Mesh | null)[]>([]);
  const bfRightWingRefs = useRef<(THREE.Mesh | null)[]>([]);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();

    // 更新偶发许愿流星
    meteors.forEach((m, idx) => {
      const grp = meteorGroupRefs.current[idx];
      const tail = meteorTailRefs.current[idx];
      if (!grp || !tail) return;

      const cycle = (t + m.offset) % m.period;
      if (cycle > m.duration) {
        grp.visible = false;
        return;
      }

      grp.visible = true;
      const p = cycle / m.duration; // 0..1
      const fade = Math.sin(p * Math.PI);
      grp.position.lerpVectors(m.start, m.end, p);

      tmpDir.subVectors(m.end, m.start).normalize();
      const angle = Math.atan2(tmpDir.y, tmpDir.x);
      grp.rotation.z = angle;

      const tailLen = 3.6 * fade;
      tail.scale.set(Math.max(0.01, tailLen), 0.055 * fade, 1);
      tail.position.x = -tailLen * 0.5;
      (tail.material as THREE.MeshBasicMaterial).opacity = 0.78 * fade;
    });

    // 更新星光蝴蝶飞舞轨迹与扇翅动作
    butterflies.forEach((bf, idx) => {
      const grp = bfGroupRefs.current[idx];
      const lw = bfLeftWingRefs.current[idx];
      const rw = bfRightWingRefs.current[idx];
      if (!grp || !lw || !rw) return;

      const a = t * bf.speed + bf.phase;
      const r = bf.radius + Math.sin(t * 0.9 + bf.phase) * 0.75;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = bf.yBase + Math.sin(t * 1.35 + bf.phase) * bf.yAmp;

      // 计算切线朝向，让蝴蝶自然迎风飞行
      const nextA = a + bf.speed * 0.05;
      const nx = Math.cos(nextA) * r;
      const nz = Math.sin(nextA) * r;
      const ny = bf.yBase + Math.sin((t + 0.05) * 1.35 + bf.phase) * bf.yAmp;

      grp.position.set(x, y, z);
      grp.lookAt(nx, ny, nz);

      // 灵动扇动双翅
      const flap = 0.25 + 0.82 * Math.sin(t * 10.5 + bf.phase * 2.0);
      lw.rotation.y = -flap;
      rw.rotation.y = flap;
    });
  });

  return (
    <group>
      {/* 偶发许愿流星 */}
      {meteors.map((_, idx) => (
        <group key={`meteor-${idx}`} ref={(el) => { meteorGroupRefs.current[idx] = el; }} visible={false}>
          <mesh ref={(el) => { meteorTailRefs.current[idx] = el; }}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial
              color="#ffe2b8"
              transparent
              opacity={0.75}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <sprite scale={[1.35, 1.35, 1]}>
            <spriteMaterial
              map={haloTex}
              color="#ff9ec4"
              transparent
              opacity={0.6}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          <sprite scale={[0.78, 0.78, 1]}>
            <spriteMaterial
              map={crossTex}
              color="#fffdf8"
              transparent
              opacity={0.98}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        </group>
      ))}

      {/* 绕蛋糕飞舞的星光小蝴蝶 */}
      {butterflies.map((bf, idx) => (
        <group key={`bf-${idx}`} ref={(el) => { bfGroupRefs.current[idx] = el; }} scale={[bf.scale, bf.scale, bf.scale]}>
          {/* 蝴蝶周围淡淡星光光晕 */}
          <sprite scale={[1.25, 1.25, 1]}>
            <spriteMaterial
              map={haloTex}
              color={bf.color}
              transparent
              opacity={0.36}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          {/* 左侧发光羽翼 */}
          <mesh ref={(el) => { bfLeftWingRefs.current[idx] = el; }} geometry={wingGeo} rotation={[Math.PI / 2, 0, 0]} scale={[-1, 1, 1]}>
            <meshBasicMaterial
              color={bf.color}
              transparent
              opacity={0.72}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* 右侧发光羽翼 */}
          <mesh ref={(el) => { bfRightWingRefs.current[idx] = el; }} geometry={wingGeo} rotation={[Math.PI / 2, 0, 0]}>
            <meshBasicMaterial
              color={bf.color}
              transparent
              opacity={0.72}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/**
 * 派对全套空间氛围布景：
 * - 1. 梦幻印花波波球 + 立体爱心铝膜气球群（点击戳破绽放星尘 + 下方缓缓升起全新随机气球）
 * - 2. 后景微垂暖光灯串弧线 + 电影感柔焦光斑 Bokeh
 * - 3. 底座星尘托盘周边的精致丝绒礼盒群 + 萤火许愿玻璃瓶
 * - 4. 偶发许愿流星 + 绕蛋糕飞舞的星光小蝴蝶
 */
const PartyDecor: React.FC<Props> = ({
  mode,
  audioData,
  lite = false,
  onGiftBoxTap,
  giftsRevealRef,
  balloonsRevealRef,
}) => {
  const balloonRefs = useRef<(THREE.Group | null)[]>([]);
  const balloonClusterRef = useRef<THREE.Group>(null);
  const platterGroupRef = useRef<THREE.Group>(null);
  const burstIdRef = useRef(1);

  // 每颗气球支持戳破后随机换新款，从下方缓缓升起归位
  const [balloonSpecs, setBalloonSpecs] = useState<BalloonSpec[]>(() => BALLOONS);
  const [bursts, setBursts] = useState<PopBurstEvent[]>([]);

  // 每颗气球的实时动画状态机：idle -> popping -> waiting -> rising -> idle
  const lifeRef = useRef<
    { phase: 'idle' | 'popping' | 'waiting' | 'rising'; timer: number; startY: number }[]
  >(BALLOONS.map(() => ({ phase: 'idle', timer: 0, startY: -12 })));

  const haloTex = useMemo(() => getHaloGlowTexture(), []);
  const crossTex = useMemo(() => getCrossStarTexture(), []);
  const dotTex = useMemo(() => getSoftDotTexture(), []);

  const balloonGeo = useMemo(() => createBalloonGeometry(), []);
  const heartBalloonGeo = useMemo(() => createHeartBalloonGeometry(), []);
  const jarGeo = useMemo(() => createWishJarGeometry(), []);
  const ribbonGeos = useMemo(
    () => BALLOONS.map((b, i) => createRibbonTailGeometry(b.ribbonLen, i * 1.7 + 0.4)),
    []
  );

  // 根据当前气球款式实时读取（带缓存）印花贴图
  const balloonTextures = useMemo(
    () =>
      balloonSpecs.map((b) =>
        b.pattern ? getBalloonPatternTexture(b.pattern, b.color) : null
      ),
    [balloonSpecs]
  );

  useEffect(() => {
    return () => {
      balloonGeo.dispose();
      heartBalloonGeo.dispose();
      jarGeo.dispose();
      ribbonGeos.forEach((g) => g.dispose());
    };
  }, [balloonGeo, heartBalloonGeo, jarGeo, ribbonGeos]);

  const activeBalloons = lite ? balloonSpecs.slice(0, 8) : balloonSpecs;

  const handlePopBalloon = useCallback((idx: number) => {
    const st = lifeRef.current[idx];
    if (!st || st.phase !== 'idle') return;
    st.phase = 'popping';
    st.timer = 0;
  }, []);

  const handleBurstDone = useCallback((id: number) => {
    setBursts((prev) => prev.filter((b) => b.id !== id));
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;
    const isFloat = mode === AppMode.FLOAT;

    activeBalloons.forEach((b, idx) => {
      const grp = balloonRefs.current[idx];
      const st = lifeRef.current[idx];
      if (!grp || !st) return;

      const floatSpread = isFloat ? 1.15 : 1.0;
      const targetRestX = b.position[0] * floatSpread + Math.cos(t * 0.55 + b.phase * 1.2) * 0.26;
      const targetRestY = b.position[1] + Math.sin(t * 0.85 + b.phase) * 0.42 + beat * 0.18 + (isFloat ? 1.2 : 0);
      const targetRestZ = b.position[2] * floatSpread;

      if (st.phase === 'popping') {
        st.timer += dt;
        const p = Math.min(1, st.timer / 0.075);
        // 戳破前一瞬间微膨爆裂感
        grp.scale.setScalar(1 + p * 0.28);
        if (st.timer >= 0.075) {
          // 正式炸开：播放清脆音效 + 原地生成 3D 星光爆炸粒子
          playBalloonPop();
          const burstPos: [number, number, number] = [grp.position.x, grp.position.y, grp.position.z];
          const burstColor = b.kind === 'bobo' ? '#ffd996' : b.color;
          setBursts((prev) => [...prev.slice(-7), { id: burstIdRef.current++, position: burstPos, color: burstColor }]);

          grp.visible = false;
          st.phase = 'waiting';
          st.timer = 0;
        }
        return;
      }

      if (st.phase === 'waiting') {
        st.timer += dt;
        grp.visible = false;
        if (st.timer >= 0.68) {
          // 准备一颗全新随机款式的气球，放到画面下方缓缓升起
          const nextStyle = RESPAWN_STYLES[Math.floor(Math.random() * RESPAWN_STYLES.length)];
          setBalloonSpecs((prev) =>
            prev.map((item, i) =>
              i === idx
                ? {
                    ...item,
                    kind: nextStyle.kind,
                    pattern: nextStyle.pattern,
                    color: nextStyle.color,
                    scale: nextStyle.kind === 'heartFoil' ? 1.02 : BALLOONS[idx].scale,
                  }
                : item
            )
          );
          st.startY = CAKE_BASE_Y - 7.5 - Math.random() * 2.5;
          grp.position.set(targetRestX, st.startY, targetRestZ);
          grp.scale.setScalar(0.82);
          grp.visible = true;
          st.phase = 'rising';
          st.timer = 0;
        }
        return;
      }

      if (st.phase === 'rising') {
        st.timer += dt;
        const riseDuration = 2.85;
        const p = Math.min(1, st.timer / riseDuration);
        // 丝滑缓出曲线：从下方轻盈漂浮上升，自然伴随左右氦气摇摆
        const easeOut = 1 - Math.pow(1 - p, 3);
        const riseSwayX = Math.sin(p * Math.PI * 2.4 + b.phase) * 0.72 * (1 - p);

        grp.visible = true;
        grp.position.x = targetRestX + riseSwayX;
        grp.position.y = THREE.MathUtils.lerp(st.startY, targetRestY, easeOut);
        grp.position.z = targetRestZ;
        grp.scale.setScalar(THREE.MathUtils.lerp(0.82, 1.0, easeOut));
        grp.rotation.z = b.tilt[2] - riseSwayX * 0.24;
        grp.rotation.x = b.tilt[0] + Math.cos(t * 0.9 + b.phase) * 0.05;

        if (p >= 1) {
          st.phase = 'idle';
          st.timer = 0;
        }
        return;
      }

      // idle 正常轻柔悬浮状态
      grp.visible = true;
      grp.scale.setScalar(THREE.MathUtils.lerp(grp.scale.x, 1, dt * 6));
      grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetRestX, dt * 2.5);
      grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetRestY, dt * 2.5);
      grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetRestZ, dt * 2.5);

      grp.rotation.z = b.tilt[2] + Math.sin(t * 0.7 + b.phase) * 0.065;
      grp.rotation.x = b.tilt[0] + Math.cos(t * 0.62 + b.phase) * 0.045;
    });

    if (platterGroupRef.current) {
      const gRev = giftsRevealRef ? THREE.MathUtils.clamp(giftsRevealRef.current, 0, 1) : 1;
      const gEase = 1 - Math.pow(1 - gRev, 3);
      const targetY = isFloat ? -1.4 : 0;
      platterGroupRef.current.position.y = THREE.MathUtils.lerp(platterGroupRef.current.position.y, targetY, dt * 2.4);
      // 保持 visible 恒为 true，仅用极小缩放隐藏以彻底消除首次显现时的 GPU 着色器编译卡顿
      platterGroupRef.current.scale.setScalar(Math.max(0.0001, gEase));
    }

    if (balloonClusterRef.current) {
      const bRev = balloonsRevealRef ? THREE.MathUtils.clamp(balloonsRevealRef.current, 0, 1) : 1;
      const bEase = 1 - Math.pow(1 - bRev, 3);
      balloonClusterRef.current.scale.setScalar(Math.max(0.0001, bEase));
      balloonClusterRef.current.position.y = (1 - bEase) * -4.8;
    }
  });

  return (
    <group>
      {/* 1 & 2 & 4. 气球、后景暖光灯串与星光蝴蝶：开场后期由下方轻盈升起 */}
      <group ref={balloonClusterRef}>
      {/* 1. 梦幻印花波波球与立体爱心铝膜气球群（点击戳破绽放星尘 + 新气球从下方缓缓升起） */}
      <group>
        {activeBalloons.map((b, idx) => (
          <group
            key={b.id}
            ref={(el) => { balloonRefs.current[idx] = el; }}
            position={b.position}
            rotation={b.tilt}
            onClick={(e) => {
              e.stopPropagation();
              handlePopBalloon(idx);
            }}
            onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { document.body.style.cursor = 'auto'; }}
          >
            <group scale={[b.scale, b.scale, b.scale]}>
              {b.kind === 'bobo' ? (
                <>
                  {/* 透明玻璃质感波波球外壳 */}
                  <mesh geometry={balloonGeo}>
                    <meshPhysicalMaterial
                      color={b.color}
                      transparent
                      opacity={0.22}
                      roughness={0.04}
                      metalness={0.04}
                      clearcoat={1.0}
                      clearcoatRoughness={0.02}
                      iridescence={0.85}
                      iridescenceIOR={1.32}
                      depthWrite={false}
                      envMapIntensity={2.1}
                    />
                  </mesh>
                  {/* 波波球表面定制烫金艺术字印花层（旋转 -π/2 让 u=0.25 正对镜头） */}
                  {balloonTextures[idx] && (
                    <mesh
                      geometry={balloonGeo}
                      scale={[0.994, 0.994, 0.994]}
                      rotation={[0, -Math.PI / 2 + (b.faceYaw ?? 0), 0]}
                    >
                      <meshBasicMaterial
                        map={balloonTextures[idx]}
                        transparent
                        opacity={0.94}
                        depthWrite={false}
                        toneMapped={false}
                      />
                    </mesh>
                  )}
                  {/* 球内闪烁金色与樱花粉星屑 */}
                  <BoboConfettiCore radius={0.88} phase={b.phase} dotTex={dotTex} />
                  {/* 极柔和的球心玫瑰微光 */}
                  <sprite position={[0, 0.1, 0]} scale={[2.3, 2.3, 1]}>
                    <spriteMaterial
                      map={haloTex}
                      color="#ffd4e4"
                      transparent
                      opacity={0.16}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      toneMapped={false}
                    />
                  </sprite>
                </>
              ) : b.kind === 'heartFoil' ? (
                <>
                  {/* 饱满立体的金属铝膜爱心气球 */}
                  <mesh geometry={heartBalloonGeo} position={[0, 0.05, 0]}>
                    <meshPhysicalMaterial
                      color={b.color}
                      roughness={0.14}
                      metalness={0.78}
                      clearcoat={1.0}
                      clearcoatRoughness={0.05}
                      iridescence={0.65}
                      iridescenceIOR={1.4}
                      envMapIntensity={2.2}
                    />
                  </mesh>
                  {/* 爱心球心一点柔光高光星芒 */}
                  <sprite position={[0.24, 0.34, 0.42]} scale={[0.55, 0.55, 1]}>
                    <spriteMaterial
                      map={crossTex}
                      color="#fffaf2"
                      transparent
                      opacity={0.78}
                      blending={THREE.AdditiveBlending}
                      depthWrite={false}
                      toneMapped={false}
                    />
                  </sprite>
                </>
              ) : (
                /* 定制印花珠光气球（Happy Birthday / 星月星轨 / 属蛇吉纹 / 波点爱心） */
                <mesh
                  geometry={balloonGeo}
                  rotation={[0, -Math.PI / 2 + (b.faceYaw ?? 0), 0]}
                >
                  <meshPhysicalMaterial
                    map={balloonTextures[idx] ?? undefined}
                    color="#ffffff"
                    roughness={0.16}
                    metalness={b.kind === 'champagne' ? 0.38 : 0.22}
                    clearcoat={1.0}
                    clearcoatRoughness={0.06}
                    iridescence={0.55}
                    iridescenceIOR={1.36}
                    envMapIntensity={1.85}
                  />
                </mesh>
              )}

              {/* 气球底部扎口香槟金双耳蝴蝶结 */}
              <group position={[0, b.kind === 'heartFoil' ? -0.92 : -1.07, 0]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.055, 0.015, 8, 16]} />
                  <meshStandardMaterial color="#f5d18c" metalness={0.9} roughness={0.18} />
                </mesh>
                <mesh position={[-0.085, -0.01, 0.02]} rotation={[0, 0, 0.35]} scale={[0.09, 0.052, 0.032]}>
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshPhysicalMaterial color="#f6d28e" metalness={0.78} roughness={0.22} clearcoat={0.5} />
                </mesh>
                <mesh position={[0.085, -0.01, 0.02]} rotation={[0, 0, -0.35]} scale={[0.09, 0.052, 0.032]}>
                  <sphereGeometry args={[1, 10, 8]} />
                  <meshPhysicalMaterial color="#f6d28e" metalness={0.78} roughness={0.22} clearcoat={0.5} />
                </mesh>
              </group>
            </group>

            {/* 气球下方垂坠微摆的细长香槟金丝带 */}
            <mesh
              geometry={ribbonGeos[idx]}
              position={[0, (b.kind === 'heartFoil' ? -0.94 : -1.08) * b.scale, 0]}
            >
              <meshStandardMaterial color="#f2cc84" metalness={0.85} roughness={0.22} envMapIntensity={1.5} />
            </mesh>
          </group>
        ))}

        {/* 气球戳破时绽放的 3D 星光彩纸爆炸特效 */}
        {bursts.map((burst) => (
          <BalloonPopBurst
            key={burst.id}
            burst={burst}
            dotTex={dotTex}
            haloTex={haloTex}
            crossTex={crossTex}
            onDone={handleBurstDone}
          />
        ))}
      </group>

      {/* 2. 后景微垂暖光灯串弧线 + 电影感柔焦光斑 Bokeh */}
      <FairyLightsAndBokeh audioData={audioData} haloTex={haloTex} dotTex={dotTex} lite={lite} />

      {/* 4. 偶发许愿流星 + 绕蛋糕飞舞的星光小蝴蝶 */}
      <MeteorsAndButterflies haloTex={haloTex} crossTex={crossTex} />
      </group>

      {/* 3. 底座星尘托盘周边：可拆盲盒丝绒礼盒 + 萤火许愿玻璃瓶（独立分步显现） */}
      <group ref={platterGroupRef}>
        {GIFT_BOXES.map((box) => (
          <VelvetGiftBox
            key={box.id}
            spec={box}
            haloTex={haloTex}
            dotTex={dotTex}
            onUnbox={onGiftBoxTap}
          />
        ))}
        {WISH_JARS.map((jar) => (
          <FireflyWishJar key={jar.id} spec={jar} jarGeo={jarGeo} haloTex={haloTex} dotTex={dotTex} />
        ))}
      </group>
    </group>
  );
};

export default PartyDecor;
