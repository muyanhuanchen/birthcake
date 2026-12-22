import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import { getCrossStarTexture, getEightPointStarTexture, getHaloGlowTexture } from '../lib/starTextures';
import { sampleMainRibbonPoint } from './GarlandLights';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  candlesLit: boolean;
  /** 开场领航飞星的螺旋绘制进度 ref（0..1，常态交互时恒为 1） */
  weaveProgressRef?: React.MutableRefObject<number>;
  /** 飞星从丝带起点苏醒到升空登顶并点亮三环的总进度 ref：
   *  0.0 = 隐藏，0.0→0.2 = 丝带起点苏醒，0.2→0.8 = 沿丝带盘旋飞升，0.8→1.0 = 优雅归位顶心并绽放三环 */
  starFlightRef?: React.MutableRefObject<number>;
}

const ORBIT_CONFIGS = [
  { rx: 1.62, ry: 0.76, tilt: [0.58, 0.22, 0.36] as [number, number, number], speed: 0.62, color: '#fff4dc', satColor: '#ffe0a3' },
  { rx: 1.48, ry: 0.68, tilt: [-0.66, 0.85, -0.44] as [number, number, number], speed: -0.78, color: '#cfe8ff', satColor: '#ffbcd8' },
  { rx: 1.36, ry: 0.62, tilt: [0.24, -0.78, 0.92] as [number, number, number], speed: 0.94, color: '#ffd4e6', satColor: '#ffffff' },
];

/** 构建精致椭圆形行星轨道曲线几何体 */
function createEllipseRingGeometry(rx: number, ry: number, tubeRadius = 0.014, segments = 96): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * rx, Math.sin(a) * ry, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, segments, tubeRadius, 6, true);
}

/** 立体棱面五角水晶星几何体（复刻视频 00:00–00:09 领航飞星的晶莹立体星芒造型） */
function createCrystalStarGeometry(outerR = 0.56, innerR = 0.23, depth = 0.16): THREE.BufferGeometry {
  const vertices: number[] = [];
  const points = 5;
  const frontTip = [0, 0, depth];
  const backTip = [0, 0, -depth];
  const ringPts: [number, number, number][] = [];

  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    ringPts.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
  }

  for (let i = 0; i < ringPts.length; i++) {
    const curr = ringPts[i];
    const next = ringPts[(i + 1) % ringPts.length];
    // 正面棱面三角
    vertices.push(...frontTip, ...curr, ...next);
    // 背面棱面三角
    vertices.push(...backTip, ...next, ...curr);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * 领航水晶星 & 蛋糕顶端「三环绕星」冠冕（融合两段视频精髓）：
 * - 开场期间：化作一颗晶莹闪烁的 3D 立体水晶星，沿主丝带轨迹盘旋飞升，亲手勾勒出星光光带与粒子蛋糕；
 * - 登顶瞬间：从丝带顶端优雅滑入蛋糕正中顶心，伴随星环爆闪绽放出三道交错行星轨道环，成为常驻冠冕！
 */
const CrownStar: React.FC<Props> = ({
  mode,
  audioData,
  handData,
  candlesLit,
  weaveProgressRef,
  starFlightRef,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const starGroupRef = useRef<THREE.Group>(null);
  const crystalMeshRef = useRef<THREE.Mesh>(null);
  const orbitsContainerRef = useRef<THREE.Group>(null);
  const flashRingRef = useRef<THREE.Mesh>(null);
  const orbitRefs = useRef<(THREE.Group | null)[]>([]);
  const satRefs = useRef<(THREE.Sprite | null)[]>([]);
  const visRef = useRef(1);
  const ignitedFlashRef = useRef(0);
  const prevCrownedRef = useRef(true);

  const eightTex = useMemo(() => getEightPointStarTexture(), []);
  const crossTex = useMemo(() => getCrossStarTexture(), []);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  const ringGeos = useMemo(
    () => ORBIT_CONFIGS.map((cfg) => createEllipseRingGeometry(cfg.rx, cfg.ry, 0.0145, 96)),
    []
  );
  const crystalStarGeo = useMemo(() => createCrystalStarGeometry(0.58, 0.24, 0.17), []);

  const ribbonStartPt = useMemo(() => sampleMainRibbonPoint(0, new THREE.Vector3()), []);
  const ribbonEndPt = useMemo(() => sampleMainRibbonPoint(1, new THREE.Vector3()), []);
  const tempPos = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    return () => {
      ringGeos.forEach((g) => g.dispose());
      crystalStarGeo.dispose();
    };
  }, [ringGeos, crystalStarGeo]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;

    const flight = starFlightRef ? THREE.MathUtils.clamp(starFlightRef.current, 0, 1) : 1;
    const weave = weaveProgressRef ? THREE.MathUtils.clamp(weaveProgressRef.current, 0, 1) : 1;

    // 登顶三环点亮判定（flight 越过 0.92 时触发爆发星环脉冲）
    const isCrowned = flight >= 0.92;
    if (!prevCrownedRef.current && isCrowned) {
      ignitedFlashRef.current = 1.0;
    }
    prevCrownedRef.current = isCrowned;
    if (ignitedFlashRef.current > 0) {
      ignitedFlashRef.current = Math.max(0, ignitedFlashRef.current - dt * 1.1);
    }

    const modeTarget = mode === AppMode.CAKE && !isShattering ? 1 : 0.25;
    visRef.current = THREE.MathUtils.lerp(visRef.current, modeTarget, dt * 3.0);

    // 计算当前位置：苏醒悬停 → 沿丝带螺旋飞升 → 弧线滑入顶心常驻
    const hoverApexY = CAKE_TOP_Y + 4.18 + Math.sin(t * 1.55) * 0.14 + (mode === AppMode.FLOAT ? 1.4 : 0);
    let starScaleVis = 1;
    let orbitsReveal = 1;

    if (flight < 0.005) {
      starScaleVis = 0;
      orbitsReveal = 0;
      tempPos.copy(ribbonStartPt);
    } else if (flight < 0.16) {
      // 苏醒停顿阶段（00:01–00:04 领航水晶星在起点闪耀苏醒，蓄势起飞）
      const wake = smoothstep(0.0, 0.16, flight);
      starScaleVis = wake * 1.12;
      orbitsReveal = 0;
      tempPos.copy(ribbonStartPt);
      tempPos.y += Math.sin(t * 3.5) * 0.12;
    } else if (flight < 0.84) {
      // 沿 3D 主丝带螺旋盘旋飞升（紧贴丝带最前端领航绘制！）
      sampleMainRibbonPoint(weave, tempPos);
      starScaleVis = 1.08;
      orbitsReveal = 0;
    } else if (flight < 1.0) {
      // 从丝带顶端优雅弧线跃升归位至蛋糕正中顶心，同时展开三道行星轨道环
      const glide = smoothstep(0.84, 0.97, flight);
      tempPos.set(
        THREE.MathUtils.lerp(ribbonEndPt.x, 0, glide),
        THREE.MathUtils.lerp(ribbonEndPt.y, hoverApexY, glide) + Math.sin(glide * Math.PI) * 0.95,
        THREE.MathUtils.lerp(ribbonEndPt.z, 0, glide)
      );
      starScaleVis = 1.0 + ignitedFlashRef.current * 0.32;
      orbitsReveal = smoothstep(0.9, 1.0, flight);
    } else {
      tempPos.set(0, hoverApexY, 0);
      starScaleVis = 1.0 + ignitedFlashRef.current * 0.32;
      orbitsReveal = 1.0;
    }

    const totalScale = visRef.current * starScaleVis;

    if (rootRef.current) {
      rootRef.current.position.copy(tempPos);
      rootRef.current.scale.setScalar(Math.max(0.0001, totalScale));
    }

    if (totalScale <= 0.005) return;

    if (starGroupRef.current) {
      const litBoost = candlesLit || flight < 0.98 ? 1.0 : 0.72;
      const pulse = (0.94 + 0.11 * Math.sin(t * 3.2) + beat * 0.26 + ignitedFlashRef.current * 0.45) * litBoost;
      starGroupRef.current.scale.setScalar(pulse);
    }

    // 3D 棱面水晶星：飞行期间灵动自转且更具存在感，登顶后缩小化作璀璨星芯
    if (crystalMeshRef.current) {
      const isFlying = flight > 0.01 && flight < 0.94;
      crystalMeshRef.current.rotation.y = t * (isFlying ? 2.6 : 0.95);
      crystalMeshRef.current.rotation.z = isFlying ? Math.sin(t * 4.5) * 0.22 : Math.sin(t * 1.4) * 0.08;
      const cs = isFlying ? 1.0 : 0.56;
      crystalMeshRef.current.scale.setScalar(cs);
    }

    // 三道行星细轨道环：仅在登顶后优雅绽放（飞行期间缩至 0.0001 保持零卡顿预热）
    if (orbitsContainerRef.current) {
      const easeOrbits = 1 - Math.pow(1 - orbitsReveal, 3);
      orbitsContainerRef.current.scale.setScalar(Math.max(0.0001, easeOrbits));
    }

    if (orbitsReveal > 0.01) {
      for (let i = 0; i < ORBIT_CONFIGS.length; i++) {
        const cfg = ORBIT_CONFIGS[i];
        const grp = orbitRefs.current[i];
        if (grp) {
          grp.rotation.x = cfg.tilt[0] + Math.sin(t * 0.45 + i * 2.1) * 0.12;
          grp.rotation.y = cfg.tilt[1] + t * cfg.speed * 0.35;
          grp.rotation.z = cfg.tilt[2] + t * cfg.speed * 0.22;
        }
        const sat = satRefs.current[i];
        if (sat) {
          const theta = t * (1.25 + i * 0.38) * (i % 2 === 0 ? 1 : -1) + i * 2.1;
          sat.position.set(Math.cos(theta) * cfg.rx, Math.sin(theta) * cfg.ry, 0);
          const s = 0.34 + 0.14 * Math.sin(t * 5.2 + i * 1.7);
          sat.scale.set(s, s, 1);
        }
      }
    }

    // 登顶点亮瞬间的向外扩散星环脉冲
    if (flashRingRef.current) {
      const f = ignitedFlashRef.current;
      flashRingRef.current.scale.setScalar(f > 0.01 ? 1 + (1 - f) * 3.8 : 0.0001);
      (flashRingRef.current.material as THREE.MeshBasicMaterial).opacity = f > 0.01 ? f * 0.88 : 0;
    }
  });

  return (
    <group ref={rootRef} position={[0, CAKE_TOP_Y + 4.18, 0]}>
      {/* 中心璀璨主星（飞行领航水晶星 + 登顶星核） */}
      <group ref={starGroupRef}>
        {/* 外层冰金星晕 */}
        <sprite scale={[3.4, 3.4, 1]}>
          <spriteMaterial
            map={haloTex}
            color="#ffe6be"
            transparent
            opacity={0.48}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
        {/* 中层纯白八芒星辉 */}
        <sprite scale={[2.45, 2.45, 1]}>
          <spriteMaterial
            map={eightTex}
            color="#ffffff"
            transparent
            opacity={0.98}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
        {/* 锐利钻石四角星核 */}
        <sprite scale={[1.5, 1.5, 1]}>
          <spriteMaterial
            map={crossTex}
            color="#fffdf8"
            transparent
            opacity={1.0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
        {/* 立体棱面水晶五角星实体（开场飞升时极有质感，呼应视频 00:00–00:09 飞星） */}
        <mesh ref={crystalMeshRef} geometry={crystalStarGeo}>
          <meshStandardMaterial
            color="#ffffff"
            emissive="#dff0ff"
            emissiveIntensity={1.65}
            metalness={0.55}
            roughness={0.12}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* 三道交错倾斜发光行星细轨道环 + 绕行微星（登顶后绽放） */}
      <group ref={orbitsContainerRef}>
        {ORBIT_CONFIGS.map((cfg, idx) => (
          <group key={idx} ref={(el) => { orbitRefs.current[idx] = el; }} rotation={cfg.tilt}>
            <mesh geometry={ringGeos[idx]}>
              <meshBasicMaterial
                color={cfg.color}
                transparent
                opacity={0.78}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <sprite ref={(el) => { satRefs.current[idx] = el; }} scale={[0.38, 0.38, 1]}>
              <spriteMaterial
                map={crossTex}
                color={cfg.satColor}
                transparent
                opacity={0.95}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
              />
            </sprite>
          </group>
        ))}
      </group>

      {/* 登顶点亮瞬间向外扩散的星环脉冲 */}
      <mesh ref={flashRingRef} scale={[0.0001, 0.0001, 0.0001]}>
        <torusGeometry args={[1.1, 0.032, 12, 64]} />
        <meshBasicMaterial
          color="#fff6e2"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

export default CrownStar;
