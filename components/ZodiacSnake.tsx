import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TIERS, CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import { getSnakeFaceTexture, getStrawberryTextures } from '../lib/patisserieTextures';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  candlesLit: boolean;
  onCuteSnakeTap?: (blessing: string) => void;
}

type AccessoryType = 'crown' | 'bow' | 'partyHat' | 'starClip' | 'strawberry';

interface CuteSnakeSpec {
  id: string;
  position: [number, number, number];
  scale: number;
  bodyColor: string;
  headColor: string;
  bellyColor: string;
  collarColor: string;
  blushColor: string;
  accentColor: string;
  accessory: AccessoryType;
  phase: number;
  blessing: string;
}

const CUTE_SNAKES: CuteSnakeSpec[] = [
  {
    id: 'princess',
    position: [1.32, CAKE_TOP_Y + 0.04, 1.48], // 顶层右前
    scale: 1.32,
    bodyColor: '#ffc8dd',
    headColor: '#ffd4e5',
    bellyColor: '#fff8fb',
    collarColor: '#ffe7b3',
    blushColor: '#ff6d9c',
    accentColor: '#ff8fb8',
    accessory: 'crown',
    phase: 0.0,
    blessing: '👑 皇冠小萌蛇鞠躬：今日加冕大寿星，祝你底气十足、走到哪都熠熠生辉 ✨',
  },
  {
    id: 'ribbon',
    position: [-2.22, CAKE_TIERS[1].yTop + 0.04, 2.26], // 中层左前阳台
    scale: 1.4,
    bodyColor: '#ffe3c4',
    headColor: '#ffecd6',
    bellyColor: '#fffbf5',
    collarColor: '#ffa3c0',
    blushColor: '#ff7a9c',
    accentColor: '#ff96b6',
    accessory: 'bow',
    phase: 1.4,
    blessing: '🎀 蝴蝶结小萌蛇歪头：系好今天的好心情，愿你每天醒来都有小雀跃 ✨',
  },
  {
    id: 'party',
    position: [2.42, CAKE_TIERS[1].yTop + 0.04, -1.96], // 中层右后阳台
    scale: 1.36,
    bodyColor: '#e4cfff',
    headColor: '#eee0ff',
    bellyColor: '#fbf8ff',
    collarColor: '#ffe4ad',
    blushColor: '#ff82b4',
    accentColor: '#ff9ec4',
    accessory: 'partyHat',
    phase: 2.7,
    blessing: '🎉 派对帽小萌蛇蹦跶：叮咚！今日限定生日派对开场，今天只许大笑不许皱眉 ✨',
  },
  {
    id: 'star',
    position: [3.22, CAKE_TIERS[0].yTop + 0.04, 3.36], // 底层右前阳台
    scale: 1.48,
    bodyColor: '#fff0be',
    headColor: '#fff5d4',
    bellyColor: '#fffef7',
    collarColor: '#ffbad2',
    blushColor: '#ff7fa2',
    accentColor: '#ff9ebb',
    accessory: 'starClip',
    phase: 4.1,
    blessing: '⭐ 星星小萌蛇眨眼：戴上幸运星发卡，出门一路绿灯、办事顺风顺水，所遇皆温柔惊喜 ✨',
  },
  {
    id: 'strawberry',
    position: [-3.42, CAKE_TIERS[0].yTop + 0.04, -3.02], // 底层左后阳台
    scale: 1.44,
    bodyColor: '#ffd2e4',
    headColor: '#ffe0ed',
    bellyColor: '#fff9fc',
    collarColor: '#ace8c2',
    blushColor: '#ff6998',
    accentColor: '#ff87ad',
    accessory: 'strawberry',
    phase: 5.3,
    blessing: '🍓 草莓小萌蛇探头：送你一颗超甜大草莓，祝你把平淡日常嚼出甜味来 ✨',
  },
];

/**
 * 一体无缝 Q 版麻薯包子头几何（下颊圆鼓软糯、正面柔和微平，零拼缝完美承载喷绘脸部贴图）
 */
function createMochiHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 48, 36);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  const rx = 0.285;
  const ry = 0.242;
  const rz = 0.252;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // 软萌包子下腮帮：下半脸横向更圆鼓饱满
    const cheekBulge = Math.exp(-Math.pow((ny + 0.24) / 0.44, 2));
    const x = nx * rx * (1 + 0.14 * cheekBulge);
    const y = ny * ry * (ny < 0 ? 0.96 : 1.02);

    // 正面脸庞轻微柔平，让眼睛、腮红与微笑呈现精致盲盒娃娃感
    const frontFlat = nz > 0.35 ? 1 - 0.06 * Math.pow((nz - 0.35) / 0.65, 1.5) : 1;
    const z = nz * rz * frontFlat;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * 胖嘟嘟坐姿毛绒盘卧蛇身：
 * - 右前方俏皮上翘的细软小尾巴（正面一眼可见，圆润封口）
 * - 饱满圆滚的坐姿甜甜圈盘身
 * - 端正挺立的软萌胸腹与脖颈，精准垂直衔接 `(0, 0.48, 0.015)` 头部中心
 */
function createPlushSnakeBodyGeometry(): { geometry: THREE.BufferGeometry; tailTip: THREE.Vector3 } {
  const ctrlPts = [
    new THREE.Vector3(0.35, 0.175, 0.20),   // 0: 俏皮翘起的小尾尖（右前侧）
    new THREE.Vector3(0.33, 0.115, 0.02),   // 1: 尾段贴盘
    new THREE.Vector3(0.22, 0.125, -0.23),  // 2: 右后弧
    new THREE.Vector3(-0.08, 0.135, -0.29), // 3: 正后饱满圆背
    new THREE.Vector3(-0.28, 0.145, -0.06), // 4: 左侧圆弧
    new THREE.Vector3(-0.18, 0.165, 0.21),  // 5: 左前圆肚
    new THREE.Vector3(0.06, 0.225, 0.20),   // 6: 正前挺起的软萌小胸膛
    new THREE.Vector3(0.04, 0.335, 0.05),   // 7: 柔和收向脖颈
    new THREE.Vector3(0.0, 0.425, 0.015),   // 8: 颈部中心（与围领精准重合）
    new THREE.Vector3(0.0, 0.50, 0.015),    // 9: 垂直托入大头底心
  ];

  const curve = new THREE.CatmullRomCurve3(ctrlPts, false, 'catmullrom', 0.5);
  const tubularSegments = 76;
  const radialSegments = 20;
  const frames = curve.computeFrenetFrames(tubularSegments, false);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);

    // 变径毛绒比例：尖细小尾巴(0.026) -> 胖嘟嘟坐垫身躯(0.148) -> 柔顺小脖颈(0.095)
    let radius: number;
    if (u < 0.20) {
      const k = u / 0.20;
      radius = THREE.MathUtils.lerp(0.026, 0.135, Math.sin(k * Math.PI * 0.5));
    } else if (u < 0.72) {
      const k = (u - 0.20) / 0.52;
      radius = 0.135 + Math.sin(k * Math.PI) * 0.02;
    } else {
      const k = (u - 0.72) / 0.28;
      radius = THREE.MathUtils.lerp(0.135, 0.092, k * k * (3 - 2 * k));
    }

    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      N.x = cos * normal.x + sin * binormal.x;
      N.y = cos * normal.y + sin * binormal.y;
      N.z = cos * normal.z + sin * binormal.z;
      N.normalize();

      vertex.x = P.x + radius * N.x;
      vertex.y = P.y + radius * N.y;
      vertex.z = P.z + radius * N.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(N.x, N.y, N.z);
      uvs.push(u, j / radialSegments);
    }
  }

  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = (radialSegments + 1) * (i - 1) + (j - 1);
      const b = (radialSegments + 1) * i + (j - 1);
      const c = (radialSegments + 1) * i + j;
      const d = (radialSegments + 1) * (i - 1) + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return { geometry: geo, tailTip: ctrlPts[0].clone() };
}

/** 圆润立体五角星几何 */
function createCuteStarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  const outerR = 0.098;
  const innerR = 0.05;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 4,
  });
  geo.center();
  return geo;
}

/** 点击小蛇时头顶蹦出的可爱立体小爱心 */
function createMiniHeartGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.065);
  shape.bezierCurveTo(-0.08, -0.01, -0.095, 0.07, -0.04, 0.085);
  shape.bezierCurveTo(-0.01, 0.092, 0, 0.055, 0, 0.042);
  shape.bezierCurveTo(0, 0.055, 0.01, 0.092, 0.04, 0.085);
  shape.bezierCurveTo(0.095, 0.07, 0.08, -0.01, 0, -0.065);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.01,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

/** 草莓小萌蛇头顶的饱满 Q 版立体草莓几何（v=0 果蒂肩部, v=1 草莓尖） */
function createCuteStrawberryHeadGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.055),
    new THREE.Vector2(0.052, -0.052),
    new THREE.Vector2(0.088, -0.032),
    new THREE.Vector2(0.098, 0.0),
    new THREE.Vector2(0.088, 0.042),
    new THREE.Vector2(0.062, 0.082),
    new THREE.Vector2(0.028, 0.114),
    new THREE.Vector2(0.001, 0.125),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

const CuteAccessory: React.FC<{
  type: AccessoryType;
  starGeo: THREE.BufferGeometry;
  strawberryGeo: THREE.BufferGeometry;
  strawberryMap: THREE.CanvasTexture;
  strawberryBump: THREE.CanvasTexture;
}> = ({ type, starGeo, strawberryGeo, strawberryMap, strawberryBump }) => {
  switch (type) {
    case 'crown':
      return (
        <group position={[0, 0.252, 0.01]} rotation={[-0.08, 0, 0.06]}>
          <mesh>
            <cylinderGeometry args={[0.105, 0.084, 0.072, 20]} />
            <meshStandardMaterial color="#ffd77d" metalness={0.92} roughness={0.14} envMapIntensity={2.0} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2 + Math.PI / 2;
            const px = Math.cos(a) * 0.085;
            const pz = Math.sin(a) * 0.085;
            const isFront = k === 0;
            return (
              <group key={k} position={[px, 0.056, pz]}>
                <mesh>
                  <coneGeometry args={[isFront ? 0.03 : 0.024, isFront ? 0.082 : 0.062, 10]} />
                  <meshStandardMaterial color="#ffd77d" metalness={0.92} roughness={0.14} />
                </mesh>
                <mesh position={[0, isFront ? 0.046 : 0.036, 0]}>
                  <sphereGeometry args={[isFront ? 0.02 : 0.015, 10, 10]} />
                  <meshPhysicalMaterial color="#fff8f0" roughness={0.12} clearcoat={1} iridescence={0.6} />
                </mesh>
              </group>
            );
          })}
          <mesh position={[0, 0.015, 0.098]}>
            <octahedronGeometry args={[0.028, 0]} />
            <meshPhysicalMaterial color="#ff6a9c" roughness={0.08} clearcoat={1} emissive="#ff5c94" emissiveIntensity={0.45} />
          </mesh>
        </group>
      );

    case 'bow':
      return (
        <group position={[0.095, 0.23, 0.04]} rotation={[0.1, -0.22, -0.26]}>
          <mesh position={[-0.09, 0.01, 0]} rotation={[0, 0, 0.22]} scale={[0.11, 0.076, 0.054]}>
            <sphereGeometry args={[1, 16, 14]} />
            <meshPhysicalMaterial color="#ff6d9c" roughness={0.28} clearcoat={0.25} sheen={0.55} sheenColor="#ffd6e6" />
          </mesh>
          <mesh position={[0.09, 0.01, 0]} rotation={[0, 0, -0.22]} scale={[0.11, 0.076, 0.054]}>
            <sphereGeometry args={[1, 16, 14]} />
            <meshPhysicalMaterial color="#ff6d9c" roughness={0.28} clearcoat={0.25} sheen={0.55} sheenColor="#ffd6e6" />
          </mesh>
          <mesh position={[-0.045, -0.078, -0.01]} rotation={[0.1, 0, -0.35]} scale={[0.032, 0.078, 0.016]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshPhysicalMaterial color="#ff7ca6" roughness={0.3} />
          </mesh>
          <mesh position={[0.045, -0.078, -0.01]} rotation={[0.1, 0, 0.35]} scale={[0.032, 0.078, 0.016]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshPhysicalMaterial color="#ff7ca6" roughness={0.3} />
          </mesh>
          <mesh scale={[0.048, 0.042, 0.044]}>
            <sphereGeometry args={[1, 12, 12]} />
            <meshPhysicalMaterial color="#ffe4a3" metalness={0.82} roughness={0.16} clearcoat={0.8} />
          </mesh>
        </group>
      );

    case 'partyHat':
      return (
        <group position={[0.02, 0.31, -0.01]} rotation={[-0.1, 0, -0.15]}>
          <mesh>
            <coneGeometry args={[0.115, 0.26, 20]} />
            <meshPhysicalMaterial color="#ff85b5" roughness={0.32} clearcoat={0.2} sheen={0.4} />
          </mesh>
          <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.068, 0.012, 8, 20]} />
            <meshStandardMaterial color="#fff1c4" metalness={0.75} roughness={0.2} />
          </mesh>
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.cos(a) * 0.112, -0.125, Math.sin(a) * 0.112]}>
                <sphereGeometry args={[0.026, 10, 10]} />
                <meshPhysicalMaterial color="#fff7eb" roughness={0.45} sheen={0.6} />
              </mesh>
            );
          })}
          <mesh position={[0, 0.148, 0]}>
            <sphereGeometry args={[0.048, 14, 14]} />
            <meshPhysicalMaterial color="#fff9f0" roughness={0.5} sheen={0.8} emissive="#fff0d8" emissiveIntensity={0.22} />
          </mesh>
        </group>
      );

    case 'starClip':
      return (
        <group position={[-0.12, 0.225, 0.075]} rotation={[0.15, 0.28, 0.34]}>
          <mesh geometry={starGeo}>
            <meshPhysicalMaterial
              color="#ffe08a"
              metalness={0.55}
              roughness={0.18}
              clearcoat={0.9}
              emissive="#ffd275"
              emissiveIntensity={0.35}
            />
          </mesh>
          <mesh position={[0.078, -0.03, 0.015]}>
            <sphereGeometry args={[0.025, 10, 10]} />
            <meshPhysicalMaterial color="#ff9ec2" roughness={0.14} clearcoat={1} />
          </mesh>
        </group>
      );

    case 'strawberry':
      return (
        <group position={[0.01, 0.275, 0.025]} rotation={[0.14, 0.12, -0.14]}>
          {/* 晶透红润带金色小籽的立体大草莓（倒立饱满水滴坐于头顶，绿萼朝上更俏皮） */}
          <mesh geometry={strawberryGeo} rotation={[Math.PI, 0, 0]} position={[0, 0.035, 0]}>
            <meshPhysicalMaterial
              map={strawberryMap}
              bumpMap={strawberryBump}
              bumpScale={0.012}
              roughness={0.18}
              metalness={0.02}
              clearcoat={1.0}
              clearcoatRoughness={0.06}
              envMapIntensity={1.85}
            />
          </mesh>
          {/* 5 片舒展嫩绿草莓萼叶 */}
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2;
            return (
              <mesh
                key={k}
                position={[Math.cos(a) * 0.052, 0.095, Math.sin(a) * 0.052]}
                rotation={[0.35, -a, 0]}
                scale={[0.048, 0.014, 0.028]}
              >
                <sphereGeometry args={[1, 10, 8]} />
                <meshStandardMaterial color="#4da84c" roughness={0.44} />
              </mesh>
            );
          })}
          {/* 顶部弯弯小绿果梗 */}
          <mesh position={[0, 0.125, 0]} rotation={[0.15, 0, -0.18]}>
            <cylinderGeometry args={[0.008, 0.011, 0.055, 8]} />
            <meshStandardMaterial color="#5bc258" roughness={0.45} />
          </mesh>
        </group>
      );
  }
};

/** 精准贴合脖颈 `(0, 0.42, 0.015)` 的花边奶油小围领 */
const CuteNeckCollar: React.FC<{ color: string }> = ({ color }) => (
  <group position={[0, 0.42, 0.015]}>
    {Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * Math.PI * 2;
      return (
        <mesh key={k} position={[Math.cos(a) * 0.108, 0, Math.sin(a) * 0.108]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshPhysicalMaterial
            color={k % 2 === 0 ? color : '#fff9f2'}
            roughness={0.32}
            clearcoat={0.35}
            sheen={0.55}
          />
        </mesh>
      );
    })}
    {/* 正中软萌小金铃铛 */}
    <mesh position={[0, -0.025, 0.122]}>
      <sphereGeometry args={[0.028, 12, 12]} />
      <meshPhysicalMaterial color="#ffe09e" metalness={0.88} roughness={0.14} clearcoat={0.85} />
    </mesh>
  </group>
);

/**
 * 属蛇生肖专属 3D 萌蛇盲盒手办小分队：
 * 一体无缝麻薯包子头 + 高清喷绘蜜桃腮红与 `ω` 微笑脸 + 会眨眼的玻璃珠星星大眼
 * + 俏皮吐小粉舌 + 坐姿胖嘟嘟盘身（带奶油条纹小肚皮与右前翘尾）+ 点击冒爱心 Q 弹跳跃。
 */
const ZodiacSnake: React.FC<Props> = ({
  mode,
  audioData,
  handData,
  candlesLit,
  onCuteSnakeTap,
}) => {
  const headGeo = useMemo(() => createMochiHeadGeometry(), []);
  const { geometry: bodyGeo, tailTip } = useMemo(() => createPlushSnakeBodyGeometry(), []);
  const starGeo = useMemo(() => createCuteStarGeometry(), []);
  const strawberryGeo = useMemo(() => createCuteStrawberryHeadGeometry(), []);
  const heartGeo = useMemo(() => createMiniHeartGeometry(), []);
  const { map: strawberryMap, bumpMap: strawberryBump } = useMemo(() => getStrawberryTextures(), []);

  // 为每只小萌蛇缓存独立的高清喷绘脸部贴图
  const faceTextures = useMemo(
    () =>
      CUTE_SNAKES.map((s) =>
        getSnakeFaceTexture(s.headColor, s.bellyColor, s.blushColor, s.accentColor)
      ),
    []
  );

  useEffect(() => {
    return () => {
      headGeo.dispose();
      bodyGeo.dispose();
      starGeo.dispose();
      strawberryGeo.dispose();
      heartGeo.dispose();
    };
  }, [headGeo, bodyGeo, starGeo, strawberryGeo, heartGeo]);

  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const headRefs = useRef<(THREE.Group | null)[]>([]);
  const eyeGroupRefs = useRef<(THREE.Group | null)[]>([]);
  const tongueRefs = useRef<(THREE.Mesh | null)[]>([]);
  const heartRefs = useRef<(THREE.Mesh | null)[]>([]);
  const hopRefs = useRef<number[]>(CUTE_SNAKES.map(() => 0));
  const floatBlendRef = useRef(0);
  const shatterBlendRef = useRef(0);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;

    const targetFloat = mode === AppMode.FLOAT ? 1 : 0;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;
    const targetShatter = isShattering ? 1 : 0;

    floatBlendRef.current = THREE.MathUtils.lerp(floatBlendRef.current, targetFloat, dt * 2.6);
    shatterBlendRef.current = THREE.MathUtils.lerp(shatterBlendRef.current, targetShatter, dt * 3.8);

    const fb = floatBlendRef.current;
    const sb = shatterBlendRef.current;

    CUTE_SNAKES.forEach((snake, idx) => {
      const grp = groupRefs.current[idx];
      const head = headRefs.current[idx];
      const eyes = eyeGroupRefs.current[idx];
      const tongue = tongueRefs.current[idx];
      const heart = heartRefs.current[idx];

      if (hopRefs.current[idx] > 0) {
        hopRefs.current[idx] = Math.max(0, hopRefs.current[idx] - dt * 1.65);
      }
      const hopPhase = hopRefs.current[idx]; // 1 -> 0
      const hopJump = hopPhase > 0.35 ? Math.sin(((hopPhase - 0.35) / 0.65) * Math.PI) : 0;
      const hopOffset = hopJump * 0.56;
      const celebrateBounce = !candlesLit ? Math.abs(Math.sin(t * 4.5 + snake.phase)) * 0.2 : 0;

      if (grp) {
        const [bx, by, bz] = snake.position;
        const radialScale = 1 + fb * 0.38 + sb * 0.65;
        const targetX = bx * radialScale;
        const targetZ = bz * radialScale;
        const targetY =
          by +
          hopOffset +
          celebrateBounce +
          fb * (0.9 + Math.sin(t * 1.4 + snake.phase) * 0.45) +
          sb * 1.6;

        grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, dt * 5);
        grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 7.5);
        grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, dt * 5);

        const outwardRotY = Math.atan2(bx, bz);
        grp.rotation.y = outwardRotY + Math.sin(hopJump * Math.PI * 2) * 0.38;

        // 软糯呼吸微弹 + Q 弹跳跃拉伸
        const breathe = Math.sin(t * 2.5 + snake.phase) * 0.024;
        const hopStretch = hopJump * 0.14;
        const sx = snake.scale * (1 - breathe * 0.45 - hopStretch * 0.45);
        const sy = snake.scale * (1 + breathe + hopStretch);
        const sz = snake.scale * (1 - breathe * 0.45 - hopStretch * 0.45);
        grp.scale.set(sx, sy, sz);
      }

      if (head) {
        // 俏皮歪头杀 + 随音乐轻点小脑袋
        head.rotation.z = Math.sin(t * 2.0 + snake.phase) * 0.16;
        head.rotation.x = Math.sin(t * 2.7 + snake.phase) * 0.07 - beat * 0.12;
        head.rotation.y = Math.sin(t * 1.25 + snake.phase * 1.4) * 0.09;
      }

      // 每 ~4 秒自然眨眼一次
      if (eyes) {
        const blinkCycle = (t + snake.phase * 1.7) % 4.0;
        let eyeY = 1;
        if (blinkCycle > 3.82) {
          const p = (blinkCycle - 3.82) / 0.18;
          eyeY = 1 - Math.sin(p * Math.PI) * 0.88;
        }
        eyes.scale.set(1, Math.max(0.11, eyeY), 1);
      }

      // 俏皮小粉舌微动
      if (tongue) {
        const wiggle = 1 + Math.sin(t * 6.2 + snake.phase) * 0.14 + beat * 0.28 + hopJump * 0.35;
        tongue.scale.set(0.024, 0.016, 0.036 * wiggle);
      }

      // 点击后头顶飘出一颗粉嫩小爱心
      if (heart) {
        if (hopPhase > 0.01) {
          const prog = 1 - hopPhase; // 0 -> 1
          heart.visible = true;
          heart.position.set(Math.sin(prog * Math.PI * 2) * 0.06, 0.98 + prog * 0.48, 0.08);
          heart.rotation.y = prog * Math.PI * 2.2;
          const s = Math.sin(prog * Math.PI) * 1.35;
          heart.scale.setScalar(Math.max(0.001, s));
        } else {
          heart.visible = false;
        }
      }
    });
  });

  return (
    <group>
      {CUTE_SNAKES.map((snake, idx) => {
        const outwardRotY = Math.atan2(snake.position[0], snake.position[2]);
        return (
          <group
            key={snake.id}
            ref={(el) => { groupRefs.current[idx] = el; }}
            position={snake.position}
            rotation={[0, outwardRotY, 0]}
            scale={[snake.scale, snake.scale, snake.scale]}
            onClick={(e) => {
              e.stopPropagation();
              hopRefs.current[idx] = 1;
              onCuteSnakeTap?.(snake.blessing);
            }}
            onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { document.body.style.cursor = 'auto'; }}
          >
            {/* 胖嘟嘟坐姿毛绒盘卧蛇身 */}
            <mesh geometry={bodyGeo}>
              <meshPhysicalMaterial
                color={snake.bodyColor}
                roughness={0.38}
                metalness={0.02}
                clearcoat={0.25}
                clearcoatRoughness={0.38}
                sheen={0.7}
                sheenColor="#fff8fb"
                envMapIntensity={1.0}
              />
            </mesh>

            {/* 圆润无缝小尾尖封口球 */}
            <mesh position={[tailTip.x, tailTip.y, tailTip.z]}>
              <sphereGeometry args={[0.028, 12, 12]} />
              <meshPhysicalMaterial color={snake.headColor} roughness={0.36} clearcoat={0.25} sheen={0.7} />
            </mesh>

            {/* 正面软萌奶油小肚皮条纹（经典 Q 版小蛇标志） */}
            {[
              { y: 0.22, z: 0.305, sx: 0.082 },
              { y: 0.285, z: 0.255, sx: 0.072 },
              { y: 0.345, z: 0.165, sx: 0.06 },
            ].map((stripe, sIdx) => (
              <mesh key={sIdx} position={[0.04, stripe.y, stripe.z]} scale={[stripe.sx, 0.024, 0.022]}>
                <sphereGeometry args={[1, 12, 10]} />
                <meshPhysicalMaterial color={snake.bellyColor} roughness={0.42} sheen={0.5} />
              </mesh>
            ))}

            {/* 精准居中贴合脖颈的奶油珍珠围领 */}
            <CuteNeckCollar color={snake.collarColor} />

            {/* 无缝大头麻薯包子脸（精准坐于脖颈上方） */}
            <group ref={(el) => { headRefs.current[idx] = el; }} position={[0, 0.595, 0.02]}>
              {/* 一体雕塑麻薯头 + 512×256 高清手办喷绘脸部贴图 */}
              <mesh geometry={headGeo}>
                <meshPhysicalMaterial
                  map={faceTextures[idx]}
                  roughness={0.36}
                  metalness={0.02}
                  clearcoat={0.28}
                  clearcoatRoughness={0.35}
                  sheen={0.65}
                  sheenColor="#fff8fc"
                  envMapIntensity={1.05}
                />
              </mesh>

              {/* 会眨眼的超大玻璃珠星星眼（紧密贴合正面曲面，零悬空/零穿模） */}
              <group ref={(el) => { eyeGroupRefs.current[idx] = el; }} position={[0, 0.008, 0]}>
                {/* 左眼 */}
                <group position={[-0.104, 0, 0.214]} rotation={[0, -0.24, 0]}>
                  <mesh scale={[0.96, 1.08, 0.56]}>
                    <sphereGeometry args={[0.056, 20, 18]} />
                    <meshPhysicalMaterial color="#1a0b22" roughness={0.03} metalness={0.05} clearcoat={1.0} clearcoatRoughness={0.02} />
                  </mesh>
                  {/* 大圆主星光高光 */}
                  <mesh position={[0.016, 0.022, 0.032]}>
                    <sphereGeometry args={[0.019, 10, 10]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                  {/* 小星点次高光 */}
                  <mesh position={[-0.017, -0.016, 0.032]}>
                    <sphereGeometry args={[0.01, 8, 8]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                  {/* 下眼缘温柔浅紫月牙反光 */}
                  <mesh position={[0, -0.025, 0.028]} scale={[0.024, 0.011, 0.008]}>
                    <sphereGeometry args={[1, 8, 8]} />
                    <meshBasicMaterial color="#d4a6ff" transparent opacity={0.72} />
                  </mesh>
                </group>

                {/* 右眼 */}
                <group position={[0.104, 0, 0.214]} rotation={[0, 0.24, 0]}>
                  <mesh scale={[0.96, 1.08, 0.56]}>
                    <sphereGeometry args={[0.056, 20, 18]} />
                    <meshPhysicalMaterial color="#1a0b22" roughness={0.03} metalness={0.05} clearcoat={1.0} clearcoatRoughness={0.02} />
                  </mesh>
                  {/* 大圆主星光高光 */}
                  <mesh position={[0.014, 0.022, 0.032]}>
                    <sphereGeometry args={[0.019, 10, 10]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                  {/* 小星点次高光 */}
                  <mesh position={[-0.017, -0.016, 0.032]}>
                    <sphereGeometry args={[0.01, 8, 8]} />
                    <meshBasicMaterial color="#ffffff" toneMapped={false} />
                  </mesh>
                  {/* 下眼缘温柔浅紫月牙反光 */}
                  <mesh position={[0, -0.025, 0.028]} scale={[0.024, 0.011, 0.008]}>
                    <sphereGeometry args={[1, 8, 8]} />
                    <meshBasicMaterial color="#d4a6ff" transparent opacity={0.72} />
                  </mesh>
                </group>
              </group>

              {/* 清晰探出在 ω 微笑嘴下方的俏皮小粉舌 */}
              <mesh
                ref={(el) => { tongueRefs.current[idx] = el; }}
                position={[0, -0.084, 0.236]}
                rotation={[0.38, 0, 0]}
                scale={[0.024, 0.016, 0.036]}
              >
                <sphereGeometry args={[1, 12, 10]} />
                <meshPhysicalMaterial color="#ff5f92" roughness={0.18} clearcoat={0.85} />
              </mesh>

              {/* 专属精致可爱头饰 */}
              <CuteAccessory
                type={snake.accessory}
                starGeo={starGeo}
                strawberryGeo={strawberryGeo}
                strawberryMap={strawberryMap}
                strawberryBump={strawberryBump}
              />
            </group>

            {/* 点击小萌蛇时蹦出的立体粉嫩小爱心 */}
            <mesh
              ref={(el) => { heartRefs.current[idx] = el; }}
              geometry={heartGeo}
              visible={false}
            >
              <meshPhysicalMaterial
                color="#ff6e9e"
                emissive="#ff5c94"
                emissiveIntensity={0.65}
                roughness={0.18}
                clearcoat={0.9}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

export default ZodiacSnake;
