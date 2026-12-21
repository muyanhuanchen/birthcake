import React, { useLayoutEffect, useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TIERS, CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import { getStrawberryTextures, getMacaronBumpTexture } from '../lib/patisserieTextures';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  berryCount: number;
  pearlCount: number;
  berryColor1: string;
  berryColor2: string;
  pearlColor: string;
}

/** 5 只小萌蛇在蛋糕上的占位（用于甜点排布智能避让，防止穿模） */
const SNAKE_ZONES: [number, number, number][] = [
  [1.32, CAKE_TOP_Y, 1.48],
  [-2.22, CAKE_TIERS[1].yTop, 2.26],
  [2.42, CAKE_TIERS[1].yTop, -1.96],
  [3.22, CAKE_TIERS[0].yTop, 3.36],
  [-3.42, CAKE_TIERS[0].yTop, -3.02],
];

function isNearSnake(x: number, y: number, z: number): boolean {
  for (const [sx, sy, sz] of SNAKE_ZONES) {
    if (Math.abs(y - sy) < 0.72 && Math.hypot(x - sx, z - sz) < 1.02) {
      return true;
    }
  }
  return false;
}

/** 真实法式马卡龙半壳（光滑圆拱顶 + 突出烘焙酥脆裙边 pied） */
function createMacaronShellGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.48),
    new THREE.Vector2(0.38, 0.47),
    new THREE.Vector2(0.72, 0.41),
    new THREE.Vector2(0.93, 0.29),
    new THREE.Vector2(0.98, 0.20),
    // 裙边（pied）略微外扩的烘焙台阶
    new THREE.Vector2(1.04, 0.16),
    new THREE.Vector2(1.02, 0.08),
    new THREE.Vector2(1.05, 0.03),
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(0.001, 0.0),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/** 饱满圆润的马卡龙奶油甘纳许夹心 */
function createMacaronFillingGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.16),
    new THREE.Vector2(0.90, -0.16),
    new THREE.Vector2(0.96, -0.07),
    new THREE.Vector2(0.98, 0.0),
    new THREE.Vector2(0.96, 0.07),
    new THREE.Vector2(0.90, 0.16),
    new THREE.Vector2(0.001, 0.16),
  ];
  return new THREE.LatheGeometry(pts, 22);
}

/** 真实丰腴水滴草莓轮廓（v=0 在底肩部果蒂处，v=1 在顶部果尖） */
function createStrawberryGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, -0.48),
    new THREE.Vector2(0.42, -0.46),
    new THREE.Vector2(0.76, -0.32),
    new THREE.Vector2(0.88, -0.06),
    new THREE.Vector2(0.82, 0.28),
    new THREE.Vector2(0.62, 0.64),
    new THREE.Vector2(0.34, 0.96),
    new THREE.Vector2(0.12, 1.14),
    new THREE.Vector2(0.001, 1.19),
  ];
  return new THREE.LatheGeometry(pts, 24);
}

/** 真实 6 瓣舒展翠绿草莓萼片（带微翘叶尖与中心小果梗） */
function createStrawberryCalyxGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const leafCount = 6;

  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2;
    const aL = a - 0.28;
    const aR = a + 0.28;
    const rMid = 0.44;
    const rTip = 0.88;

    const p0: [number, number, number] = [0, -0.02, 0];
    const pL: [number, number, number] = [Math.cos(aL) * rMid, 0.06, Math.sin(aL) * rMid];
    const pR: [number, number, number] = [Math.cos(aR) * rMid, 0.06, Math.sin(aR) * rMid];
    const pTip: [number, number, number] = [Math.cos(a) * rTip, 0.19, Math.sin(a) * rTip];

    // 每片萼叶由两片微拱三角形拼成
    positions.push(...p0, ...pL, ...pTip);
    positions.push(...p0, ...pTip, ...pR);
  }

  // 中心微小绿色果梗凸起
  const stemSegs = 6;
  const stemR = 0.09;
  const stemH = -0.22;
  for (let i = 0; i < stemSegs; i++) {
    const a0 = (i / stemSegs) * Math.PI * 2;
    const a1 = ((i + 1) / stemSegs) * Math.PI * 2;
    positions.push(
      Math.cos(a0) * stemR, 0, Math.sin(a0) * stemR,
      Math.cos(a1) * stemR, 0, Math.sin(a1) * stemR,
      0, stemH, 0
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 真实法式 8 齿星嘴旋拧鲜奶油裱花（立体深邃褶皱 + 优雅弯尖） */
function createPipedCreamGeometry(): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.90, 0.02),
      new THREE.Vector2(0.98, 0.14),
      new THREE.Vector2(0.88, 0.30),
      new THREE.Vector2(0.72, 0.46),
      new THREE.Vector2(0.56, 0.64),
      new THREE.Vector2(0.38, 0.84),
      new THREE.Vector2(0.18, 1.04),
      new THREE.Vector2(0.06, 1.18),
      new THREE.Vector2(0.001, 1.25),
    ],
    36
  );

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.015) {
      const a = Math.atan2(z, x);
      // 8 瓣星嘴深邃旋拧折痕
      const ridge = Math.pow(0.5 + 0.5 * Math.sin(a * 8 + y * 5.6), 1.4);
      const flute = 0.86 + 0.28 * ridge * Math.min(1, y * 1.6);
      // 顶部奶油尖自然微微侧弯（手工挤花灵魂）
      const bend = Math.pow(Math.max(0, y - 0.65), 2.0) * 0.42;
      pos.setX(i, x * flute + bend);
      pos.setZ(i, z * flute);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** 可食用轻薄褶皱金箔碎片 */
function createGoldLeafGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.0, 0.72, 3, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // 微妙自然褶皱，呈现真实薄金箔高光
    const z = Math.sin(x * 5.2 + y * 4.1) * 0.14 + Math.cos(y * 6.5) * 0.08;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

interface DessertItem {
  kind: 'macaron' | 'berry' | 'cream';
  cakePos: THREE.Vector3;
  randomPos: THREE.Vector3;
  explosionDir: THREE.Vector3;
  currentPos: THREE.Vector3;
  rotation: THREE.Euler;
  baseScale: number;
  colorVariant: 1 | 2;
}

interface PearlItem {
  kind: 'pearl' | 'goldLeaf';
  cakePos: THREE.Vector3;
  randomPos: THREE.Vector3;
  explosionDir: THREE.Vector3;
  currentPos: THREE.Vector3;
  rotation: THREE.Euler;
  baseScale: number;
  phase: number;
}

/**
 * 真实法式高定甜点与珠光糖珠：
 * - 真实糖釉草莓（带金黄草莓籽凹点微纹理 + 6 瓣舒展鲜绿果蒂）
 * - 真实法式马卡龙（带多孔裙边纹理的蛋壳光双壳 + 饱满奶油甘纳许夹心）
 * - 真实法式 8 齿星嘴奶油裱花（顶部点缀晶亮红醋栗/迷你珍珠）
 * - 真实食用珠光糖珠（clearcoat + iridescence 虹彩珍珠光泽）与轻薄食用金箔
 */
const Ornaments: React.FC<Props> = ({
  mode,
  audioData,
  handData,
  berryCount,
  pearlCount,
  berryColor1,
  berryColor2,
  pearlColor,
}) => {
  // 马卡龙（上壳 / 夹心 / 下壳）
  const macTopRef = useRef<THREE.InstancedMesh>(null);
  const macMidRef = useRef<THREE.InstancedMesh>(null);
  const macBotRef = useRef<THREE.InstancedMesh>(null);
  // 真实草莓（果身 + 6 瓣鲜绿萼叶）
  const berryBodyRef = useRef<THREE.InstancedMesh>(null);
  const berryCalyxRef = useRef<THREE.InstancedMesh>(null);
  // 真实奶油裱花（奶油身 + 顶珠装饰）
  const creamRef = useRef<THREE.InstancedMesh>(null);
  const creamTopperRef = useRef<THREE.InstancedMesh>(null);
  // 真实食用珠光糖珠 + 食用金箔
  const pearlRef = useRef<THREE.InstancedMesh>(null);
  const goldLeafRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const subDummy = useMemo(() => new THREE.Object3D(), []);
  const localQuat = useMemo(() => new THREE.Quaternion(), []);
  const flipQuat = useMemo(() => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), []);
  const upVec = useMemo(() => new THREE.Vector3(), []);

  // PBR 微纹理
  const { map: strawberryMap, bumpMap: strawberryBump } = useMemo(() => getStrawberryTextures(), []);
  const macaronBump = useMemo(() => getMacaronBumpTexture(), []);

  // 共享精细程序化几何体
  const { macShellGeo, macFillGeo, berryGeo, calyxGeo, creamGeo, goldLeafGeo } = useMemo(() => {
    return {
      macShellGeo: createMacaronShellGeometry(),
      macFillGeo: createMacaronFillingGeometry(),
      berryGeo: createStrawberryGeometry(),
      calyxGeo: createStrawberryCalyxGeometry(),
      creamGeo: createPipedCreamGeometry(),
      goldLeafGeo: createGoldLeafGeometry(),
    };
  }, []);

  useEffect(() => {
    return () => {
      macShellGeo.dispose();
      macFillGeo.dispose();
      berryGeo.dispose();
      calyxGeo.dispose();
      creamGeo.dispose();
      goldLeafGeo.dispose();
    };
  }, [macShellGeo, macFillGeo, berryGeo, calyxGeo, creamGeo, goldLeafGeo]);

  // 1. 有序排布的法式甜点（等距花环 + 自适应比例 + 避让小萌蛇）
  const { macarons, berries, creams } = useMemo(() => {
    const all: DessertItem[] = [];
    if (berryCount <= 0) return { macarons: all, berries: all, creams: all };

    const totalR = CAKE_TIERS.reduce((s, t) => s + t.radius, 0);
    const densityScale = THREE.MathUtils.clamp(Math.sqrt(56 / Math.max(berryCount, 28)), 0.56, 1.08);

    let remaining = berryCount;
    CAKE_TIERS.forEach((tier, tierIdx) => {
      const isLast = tierIdx === CAKE_TIERS.length - 1;
      const tierCount = isLast ? remaining : Math.round((tier.radius / totalR) * berryCount);
      remaining -= tierCount;
      if (tierCount <= 0) return;

      const ring1Cap = Math.min(tierCount, Math.round(tier.radius * 4.8));
      const restAfter1 = tierCount - ring1Cap;
      const ring2Cap = Math.min(restAfter1, Math.round(tier.radius * 4.2));
      const ring3Cap = Math.max(0, restAfter1 - ring2Cap);

      const rings = [
        { count: ring1Cap, rFrac: 0.89, y: tier.yTop + 0.08, tilt: 0.34, scaleMul: 1.0, phase: tierIdx * 0.45 },
        { count: ring2Cap, rFrac: 1.03, y: tier.yBottom + 0.14, tilt: 0.44, scaleMul: 0.86, phase: tierIdx * 0.45 + 0.25 },
        { count: ring3Cap, rFrac: 0.72, y: tier.yTop + 0.06, tilt: 0.2, scaleMul: 0.78, phase: tierIdx * 0.45 + 0.55 },
      ];

      let globalSlot = tierIdx * 3;
      for (const ring of rings) {
        if (ring.count <= 0) continue;
        for (let j = 0; j < ring.count; j++) {
          const angle = (j / ring.count) * Math.PI * 2 + ring.phase;
          let r = tier.radius * ring.rFrac;
          let y = ring.y;
          let x = Math.cos(angle) * r;
          let z = Math.sin(angle) * r;

          if (isNearSnake(x, y, z)) {
            r = tier.radius * 1.035;
            y = tier.yBottom + 0.14;
            x = Math.cos(angle) * r;
            z = Math.sin(angle) * r;
          }

          const mod = (globalSlot++) % 3;
          const kind: DessertItem['kind'] = mod === 0 ? 'macaron' : mod === 1 ? 'cream' : 'berry';
          const colorVariant: 1 | 2 = (j + tierIdx) % 2 === 0 ? 1 : 2;

          const yaw = -angle + Math.PI / 2;
          const pitch = kind === 'macaron' ? ring.tilt : kind === 'berry' ? ring.tilt * 0.72 : 0.04;

          const baseScale =
            (kind === 'macaron' ? 0.21 : kind === 'berry' ? 0.185 : 0.18) *
            ring.scaleMul *
            densityScale;

          all.push({
            kind,
            cakePos: new THREE.Vector3(x, y, z),
            randomPos: new THREE.Vector3(
              (Math.random() - 0.5) * 24,
              (Math.random() - 0.5) * 18,
              (Math.random() - 0.5) * 20
            ),
            explosionDir: new THREE.Vector3(
              Math.cos(angle) * 0.85 + (Math.random() - 0.5) * 0.3,
              (Math.random() - 0.35) * 0.9,
              Math.sin(angle) * 0.85 + (Math.random() - 0.5) * 0.3
            ).normalize(),
            currentPos: new THREE.Vector3(x, y, z),
            rotation: new THREE.Euler(pitch, yaw, 0, 'YXZ'),
            baseScale,
            colorVariant,
          });
        }
      }
    });

    return {
      macarons: all.filter((d) => d.kind === 'macaron'),
      berries: all.filter((d) => d.kind === 'berry'),
      creams: all.filter((d) => d.kind === 'cream'),
    };
  }, [berryCount]);

  // 2. 真实食用珠光糖珠（等距珍珠滚边 + 侧壁法式垂坠珠帘 + 轻薄食用金箔）
  const { pearlItems, goldLeafItems } = useMemo(() => {
    const pearls: PearlItem[] = [];
    const leaves: PearlItem[] = [];
    if (pearlCount <= 0) return { pearlItems: pearls, goldLeafItems: leaves };

    const totalR = CAKE_TIERS.reduce((s, t) => s + t.radius, 0);
    const sizeComp = THREE.MathUtils.clamp(Math.sqrt(180 / Math.max(pearlCount, 90)), 0.66, 1.1);

    const borderTotal = Math.round(pearlCount * 0.46);
    const swagTotal = Math.round(pearlCount * 0.40);
    const leafTotal = Math.max(0, pearlCount - borderTotal - swagTotal);

    const pushItem = (
      target: PearlItem[],
      kind: PearlItem['kind'],
      x: number,
      y: number,
      z: number,
      angle: number,
      scale: number,
      phase: number
    ) => {
      target.push({
        kind,
        cakePos: new THREE.Vector3(x, y, z),
        randomPos: new THREE.Vector3(
          (Math.random() - 0.5) * 24,
          (Math.random() - 0.5) * 18,
          (Math.random() - 0.5) * 20
        ),
        explosionDir: new THREE.Vector3(
          Math.cos(angle) * 0.9,
          (Math.random() - 0.4) * 0.85,
          Math.sin(angle) * 0.9
        ).normalize(),
        currentPos: new THREE.Vector3(x, y, z),
        rotation: new THREE.Euler((Math.random() - 0.5) * 0.45, -angle + Math.PI / 2, (Math.random() - 0.5) * 1.2),
        baseScale: scale,
        phase,
      });
    };

    // A. 三层底边严格等距真珠滚边（大小珠交替更有手工珠宝感）
    let bRem = borderTotal;
    CAKE_TIERS.forEach((tier, tierIdx) => {
      const n = tierIdx === CAKE_TIERS.length - 1 ? bRem : Math.round((tier.radius / totalR) * borderTotal);
      bRem -= n;
      const r = tier.radius * 1.036;
      const y = tier.yBottom + 0.085;
      for (let j = 0; j < n; j++) {
        const angle = (j / Math.max(1, n)) * Math.PI * 2;
        const sizePulse = j % 2 === 0 ? 1.0 : 0.76;
        pushItem(
          pearls,
          'pearl',
          Math.cos(angle) * r,
          y,
          Math.sin(angle) * r,
          angle,
          0.072 * sizeComp * sizePulse,
          angle * 2 + tierIdx
        );
      }
    });

    // B. 三层侧壁法式对称垂坠珠帘花边（Scalloped Pearl Swags）
    let sRem = swagTotal;
    CAKE_TIERS.forEach((tier, tierIdx) => {
      const n = tierIdx === CAKE_TIERS.length - 1 ? sRem : Math.round((tier.radius / totalR) * swagTotal);
      sRem -= n;
      const lobes = tierIdx === 0 ? 10 : tierIdx === 1 ? 8 : 6;
      const tierH = tier.yTop - tier.yBottom;
      const swagDepth = tierH * 0.44;
      const topAnchor = tier.yTop - 0.34;
      const r = tier.radius * 1.028;

      for (let j = 0; j < n; j++) {
        const u = j / Math.max(1, n);
        const angle = u * Math.PI * 2;
        const arc = Math.abs(Math.sin(angle * (lobes / 2)));
        const y = topAnchor - Math.pow(arc, 1.25) * swagDepth;
        const scale = (0.045 + 0.036 * arc) * sizeComp;
        pushItem(pearls, 'pearl', Math.cos(angle) * r, y, Math.sin(angle) * r, angle, scale, angle * 3 + tierIdx);
      }
    });

    // C. 轻薄食用金箔碎片（温柔贴附在蛋糕侧壁与淋面边缘）
    let lRem = leafTotal;
    CAKE_TIERS.forEach((tier, tierIdx) => {
      const n = tierIdx === CAKE_TIERS.length - 1 ? lRem : Math.round((tier.radius / totalR) * leafTotal);
      lRem -= n;
      const r = tier.radius * 1.024;
      for (let j = 0; j < n; j++) {
        const angle = (j / Math.max(1, n)) * Math.PI * 2 + 0.18;
        const tierH = tier.yTop - tier.yBottom;
        const y = tier.yBottom + tierH * (0.28 + 0.56 * ((j * 0.618) % 1));
        pushItem(
          leaves,
          'goldLeaf',
          Math.cos(angle) * r,
          y,
          Math.sin(angle) * r,
          angle,
          (0.11 + (j % 3) * 0.035) * sizeComp,
          j * 1.3 + tierIdx
        );
      }
    });

    return { pearlItems: pearls, goldLeafItems: leaves };
  }, [pearlCount]);

  // 真实甜点配色（贴近真实法式烘焙的自然低饱和奶油粉/香草白/珠光珍珠色）
  useLayoutEffect(() => {
    const c1 = new THREE.Color(berryColor1);
    const c2 = new THREE.Color(berryColor2);
    // 真实法式马卡龙色：柔雅树莓粉 & 奶油香草杏仁色
    const macPink = c1.clone().lerp(new THREE.Color('#f2b6c6'), 0.42);
    const macVanilla = c2.clone().lerp(new THREE.Color('#f8e8d4'), 0.45);
    const macGanache = new THREE.Color('#fff9f0');
    // 鲜奶油色：略带暖乳脂调的天然鲜奶油
    const chantilly = c2.clone().lerp(new THREE.Color('#fff9f1'), 0.65);
    const chantillyRose = c1.clone().lerp(new THREE.Color('#ffe8ef'), 0.68);
    // 裱花顶饰：晶透覆盆子红珠
    const topperRed = new THREE.Color('#c81d44');

    if (macTopRef.current && macMidRef.current && macBotRef.current && macarons.length > 0) {
      macarons.forEach((item, i) => {
        const shellCol = item.colorVariant === 1 ? macPink : macVanilla;
        macTopRef.current!.setColorAt(i, shellCol);
        macBotRef.current!.setColorAt(i, shellCol);
        macMidRef.current!.setColorAt(i, macGanache);
      });
      if (macTopRef.current.instanceColor) macTopRef.current.instanceColor.needsUpdate = true;
      if (macBotRef.current.instanceColor) macBotRef.current.instanceColor.needsUpdate = true;
      if (macMidRef.current.instanceColor) macMidRef.current.instanceColor.needsUpdate = true;
    }

    if (creamRef.current && creamTopperRef.current && creams.length > 0) {
      creams.forEach((item, i) => {
        creamRef.current!.setColorAt(i, item.colorVariant === 1 ? chantilly : chantillyRose);
        creamTopperRef.current!.setColorAt(i, topperRed);
      });
      if (creamRef.current.instanceColor) creamRef.current.instanceColor.needsUpdate = true;
      if (creamTopperRef.current.instanceColor) creamTopperRef.current.instanceColor.needsUpdate = true;
    }
  }, [macarons, creams, berryColor1, berryColor2]);

  useLayoutEffect(() => {
    // 真实食用珠光糖珠：奶油珠光白、香槟浅金珠、樱花珠光粉自然混搭
    const ivoryPearl = new THREE.Color('#fbf4eb');
    const champagnePearl = new THREE.Color(pearlColor).lerp(new THREE.Color('#f7e8d4'), 0.48);
    const blushPearl = new THREE.Color('#f5d8e2');
    const goldFoil = new THREE.Color('#f2c86b');

    if (pearlRef.current && pearlItems.length > 0) {
      pearlItems.forEach((_, i) => {
        const mod = i % 6;
        const col = mod < 3 ? ivoryPearl : mod < 5 ? champagnePearl : blushPearl;
        pearlRef.current!.setColorAt(i, col);
      });
      if (pearlRef.current.instanceColor) pearlRef.current.instanceColor.needsUpdate = true;
    }

    if (goldLeafRef.current && goldLeafItems.length > 0) {
      goldLeafItems.forEach((_, i) => {
        goldLeafRef.current!.setColorAt(i, goldFoil);
      });
      if (goldLeafRef.current.instanceColor) goldLeafRef.current.instanceColor.needsUpdate = true;
    }
  }, [pearlItems, goldLeafItems, pearlColor]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;
    const diffusionCoef = 10;
    const speed = isShattering ? 4 * dt : 2.2 * dt;
    const time = state.clock.getElapsedTime();

    const stepPos = (item: { cakePos: THREE.Vector3; randomPos: THREE.Vector3; explosionDir: THREE.Vector3; currentPos: THREE.Vector3 }) => {
      let tx = mode === AppMode.CAKE ? item.cakePos.x : item.randomPos.x;
      let ty = mode === AppMode.CAKE ? item.cakePos.y : item.randomPos.y;
      let tz = mode === AppMode.CAKE ? item.cakePos.z : item.randomPos.z;
      if (isShattering) {
        const exp = diffusionCoef * (1.0 + beat * 0.5);
        tx += item.explosionDir.x * exp;
        ty += item.explosionDir.y * exp;
        tz += item.explosionDir.z * exp;
      }
      item.currentPos.x += (tx - item.currentPos.x) * speed;
      item.currentPos.y += (ty - item.currentPos.y) * speed;
      item.currentPos.z += (tz - item.currentPos.z) * speed;
    };

    // 1. 真实双层法式马卡龙
    if (macTopRef.current && macMidRef.current && macBotRef.current && macarons.length > 0) {
      macarons.forEach((item, i) => {
        stepPos(item);
        const s = item.baseScale * (1 + beat * 0.16);
        localQuat.setFromEuler(item.rotation);
        upVec.set(0, 1, 0).applyQuaternion(localQuat);

        // 奶油甘纳许夹心
        dummy.position.copy(item.currentPos);
        dummy.quaternion.copy(localQuat);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        macMidRef.current!.setMatrixAt(i, dummy.matrix);

        // 上拱壳
        dummy.position.copy(item.currentPos).addScaledVector(upVec, s * 0.13);
        dummy.quaternion.copy(localQuat);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        macTopRef.current!.setMatrixAt(i, dummy.matrix);

        // 下拱壳
        subDummy.position.copy(item.currentPos).addScaledVector(upVec, -s * 0.13);
        subDummy.quaternion.copy(localQuat).multiply(flipQuat);
        subDummy.scale.setScalar(s);
        subDummy.updateMatrix();
        macBotRef.current!.setMatrixAt(i, subDummy.matrix);
      });
      macTopRef.current.instanceMatrix.needsUpdate = true;
      macMidRef.current.instanceMatrix.needsUpdate = true;
      macBotRef.current.instanceMatrix.needsUpdate = true;
    }

    // 2. 真实糖釉草莓 + 6 瓣舒展鲜绿果蒂
    if (berryBodyRef.current && berryCalyxRef.current && berries.length > 0) {
      berries.forEach((item, i) => {
        stepPos(item);
        const s = item.baseScale * (1 + beat * 0.18);
        localQuat.setFromEuler(item.rotation);
        upVec.set(0, 1, 0).applyQuaternion(localQuat);

        dummy.position.copy(item.currentPos);
        dummy.quaternion.copy(localQuat);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        berryBodyRef.current!.setMatrixAt(i, dummy.matrix);

        // 鲜绿星状萼叶贴合草莓底部肩部
        subDummy.position.copy(item.currentPos).addScaledVector(upVec, -s * 0.45);
        subDummy.quaternion.copy(localQuat);
        subDummy.scale.setScalar(s * 0.96);
        subDummy.updateMatrix();
        berryCalyxRef.current!.setMatrixAt(i, subDummy.matrix);
      });
      berryBodyRef.current.instanceMatrix.needsUpdate = true;
      berryCalyxRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. 真实 8 齿星嘴奶油裱花 + 顶部红醋栗点缀
    if (creamRef.current && creamTopperRef.current && creams.length > 0) {
      creams.forEach((item, i) => {
        stepPos(item);
        const s = item.baseScale * (1 + beat * 0.15);
        localQuat.setFromEuler(item.rotation);
        upVec.set(0, 1, 0).applyQuaternion(localQuat);

        dummy.position.copy(item.currentPos);
        dummy.quaternion.copy(localQuat);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        creamRef.current!.setMatrixAt(i, dummy.matrix);

        subDummy.position.copy(item.currentPos).addScaledVector(upVec, s * 1.08);
        subDummy.quaternion.copy(localQuat);
        subDummy.scale.setScalar(s * 0.24);
        subDummy.updateMatrix();
        creamTopperRef.current!.setMatrixAt(i, subDummy.matrix);
      });
      creamRef.current.instanceMatrix.needsUpdate = true;
      creamTopperRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. 真实食用珠光糖珠
    if (pearlRef.current && pearlItems.length > 0) {
      pearlItems.forEach((item, i) => {
        stepPos(item);
        const shimmer = 1 + 0.05 * Math.sin(time * 2.4 + item.phase) + beat * 0.14;
        dummy.position.copy(item.currentPos);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(item.baseScale * shimmer);
        dummy.updateMatrix();
        pearlRef.current!.setMatrixAt(i, dummy.matrix);
      });
      pearlRef.current.instanceMatrix.needsUpdate = true;
    }

    // 5. 轻薄食用金箔碎片
    if (goldLeafRef.current && goldLeafItems.length > 0) {
      goldLeafItems.forEach((item, i) => {
        stepPos(item);
        dummy.position.copy(item.currentPos);
        dummy.rotation.set(
          item.rotation.x,
          item.rotation.y,
          item.rotation.z + Math.sin(time * 1.4 + item.phase) * 0.08
        );
        dummy.scale.setScalar(item.baseScale * (1 + beat * 0.12));
        dummy.updateMatrix();
        goldLeafRef.current!.setMatrixAt(i, dummy.matrix);
      });
      goldLeafRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 真实法式双层马卡龙（烘焙蛋壳柔光 + 裙边凹凸微孔纹理 + 饱满奶油夹心） */}
      {macarons.length > 0 && (
        <>
          <instancedMesh ref={macTopRef} args={[macShellGeo, undefined, macarons.length]} key={`mac-top-${macarons.length}`}>
            <meshPhysicalMaterial
              bumpMap={macaronBump}
              bumpScale={0.025}
              roughness={0.44}
              metalness={0.03}
              clearcoat={0.22}
              clearcoatRoughness={0.36}
              sheen={0.35}
              sheenColor="#fff5ee"
              envMapIntensity={1.1}
            />
          </instancedMesh>
          <instancedMesh ref={macMidRef} args={[macFillGeo, undefined, macarons.length]} key={`mac-mid-${macarons.length}`}>
            <meshPhysicalMaterial
              roughness={0.36}
              metalness={0.02}
              clearcoat={0.18}
              clearcoatRoughness={0.32}
              sheen={0.45}
              sheenColor="#fff9f0"
            />
          </instancedMesh>
          <instancedMesh ref={macBotRef} args={[macShellGeo, undefined, macarons.length]} key={`mac-bot-${macarons.length}`}>
            <meshPhysicalMaterial
              bumpMap={macaronBump}
              bumpScale={0.025}
              roughness={0.44}
              metalness={0.03}
              clearcoat={0.22}
              clearcoatRoughness={0.36}
              sheen={0.35}
              sheenColor="#fff5ee"
              envMapIntensity={1.1}
            />
          </instancedMesh>
        </>
      )}

      {/* 真实糖釉草莓（金黄草莓籽凹坑贴图 + 晶亮果胶清漆 + 6 瓣舒展鲜绿果蒂） */}
      {berries.length > 0 && (
        <>
          <instancedMesh ref={berryBodyRef} args={[berryGeo, undefined, berries.length]} key={`berry-${berries.length}`}>
            <meshPhysicalMaterial
              map={strawberryMap}
              bumpMap={strawberryBump}
              bumpScale={0.042}
              roughness={0.22}
              metalness={0.02}
              clearcoat={1.0}
              clearcoatRoughness={0.08}
              envMapIntensity={1.65}
            />
          </instancedMesh>
          <instancedMesh ref={berryCalyxRef} args={[calyxGeo, undefined, berries.length]} key={`calyx-${berries.length}`}>
            <meshStandardMaterial
              color="#438a3b"
              roughness={0.54}
              metalness={0.04}
              side={THREE.DoubleSide}
              envMapIntensity={0.85}
            />
          </instancedMesh>
        </>
      )}

      {/* 真实 8 齿星嘴鲜奶油裱花 + 顶部晶亮红醋栗 */}
      {creams.length > 0 && (
        <>
          <instancedMesh ref={creamRef} args={[creamGeo, undefined, creams.length]} key={`cream-${creams.length}`}>
            <meshPhysicalMaterial
              roughness={0.28}
              metalness={0.02}
              clearcoat={0.32}
              clearcoatRoughness={0.24}
              sheen={0.55}
              sheenColor="#fffbf4"
              envMapIntensity={1.15}
            />
          </instancedMesh>
          <instancedMesh ref={creamTopperRef} args={[undefined, undefined, creams.length]} key={`cream-top-${creams.length}`}>
            <sphereGeometry args={[1, 12, 12]} />
            <meshPhysicalMaterial
              roughness={0.12}
              metalness={0.04}
              clearcoat={1.0}
              clearcoatRoughness={0.05}
              envMapIntensity={1.8}
            />
          </instancedMesh>
        </>
      )}

      {/* 真实食用珠光糖珠（虹彩贝母光泽 + 清漆高光） */}
      {pearlItems.length > 0 && (
        <instancedMesh ref={pearlRef} args={[undefined, undefined, pearlItems.length]} key={`pearl-${pearlItems.length}`}>
          <sphereGeometry args={[1, 16, 16]} />
          <meshPhysicalMaterial
            roughness={0.14}
            metalness={0.38}
            clearcoat={1.0}
            clearcoatRoughness={0.05}
            iridescence={0.68}
            iridescenceIOR={1.36}
            envMapIntensity={2.0}
          />
        </instancedMesh>
      )}

      {/* 轻薄食用金箔碎片 */}
      {goldLeafItems.length > 0 && (
        <instancedMesh ref={goldLeafRef} args={[goldLeafGeo, undefined, goldLeafItems.length]} key={`leaf-${goldLeafItems.length}`}>
          <meshStandardMaterial
            roughness={0.16}
            metalness={0.96}
            side={THREE.DoubleSide}
            envMapIntensity={2.2}
          />
        </instancedMesh>
      )}
    </group>
  );
};

export default Ornaments;
