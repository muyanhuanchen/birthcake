import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import { getCrossStarTexture, getEightPointStarTexture, getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  candlesLit: boolean;
  /** 开场演出中顶星点亮进度 ref（0..1，常态交互时恒为 1） */
  revealRef?: React.MutableRefObject<number>;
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

/**
 * 蛋糕顶端「行星轨道环绕主星」冠冕（复刻视频 00:09–00:19 顶部亮星 + 三道交错发光细轨道环）
 */
const CrownStar: React.FC<Props> = ({ mode, audioData, handData, candlesLit, revealRef }) => {
  const rootRef = useRef<THREE.Group>(null);
  const starGroupRef = useRef<THREE.Group>(null);
  const flashRingRef = useRef<THREE.Mesh>(null);
  const orbitRefs = useRef<(THREE.Group | null)[]>([]);
  const satRefs = useRef<(THREE.Sprite | null)[]>([]);
  const visRef = useRef(1);
  const ignitedFlashRef = useRef(0);
  const prevRevealRef = useRef(1);

  const eightTex = useMemo(() => getEightPointStarTexture(), []);
  const crossTex = useMemo(() => getCrossStarTexture(), []);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  const ringGeos = useMemo(
    () => ORBIT_CONFIGS.map((cfg) => createEllipseRingGeometry(cfg.rx, cfg.ry, 0.0145, 96)),
    []
  );

  useEffect(() => {
    return () => {
      ringGeos.forEach((g) => g.dispose());
    };
  }, [ringGeos]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;

    const introReveal = revealRef ? revealRef.current : 1;
    // 检测刚从 0 跃升点亮的瞬间，触发一圈星芒爆发闪光
    if (prevRevealRef.current < 0.08 && introReveal >= 0.08) {
      ignitedFlashRef.current = 1.0;
    }
    prevRevealRef.current = introReveal;
    if (ignitedFlashRef.current > 0) {
      ignitedFlashRef.current = Math.max(0, ignitedFlashRef.current - dt * 1.15);
    }

    const modeTarget = mode === AppMode.CAKE && !isShattering ? 1 : 0.25;
    visRef.current = THREE.MathUtils.lerp(visRef.current, modeTarget, dt * 3.0);
    const vis = visRef.current * introReveal;

    if (rootRef.current) {
      rootRef.current.visible = vis > 0.01;
      if (!rootRef.current.visible) return;
      const hoverY = CAKE_TOP_Y + 4.18 + Math.sin(t * 1.55) * 0.14 + (mode === AppMode.FLOAT ? 1.4 : 0);
      rootRef.current.position.set(0, hoverY, 0);
      const pop = 0.2 + 0.8 * Math.min(1, introReveal * 1.15) + ignitedFlashRef.current * 0.35;
      rootRef.current.scale.setScalar(Math.max(0.001, vis * pop));
    }

    if (starGroupRef.current) {
      const litBoost = candlesLit ? 1.0 : 0.72;
      const pulse = (0.94 + 0.11 * Math.sin(t * 3.1) + beat * 0.28 + ignitedFlashRef.current * 0.55) * litBoost;
      starGroupRef.current.scale.setScalar(pulse);
    }

    // 三道交错椭圆轨道优雅旋转 + 伴生微星沿轨游走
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

    // 点亮瞬间的向外扩散星环闪光
    if (flashRingRef.current) {
      const f = ignitedFlashRef.current;
      flashRingRef.current.visible = f > 0.01;
      if (f > 0.01) {
        const expand = 1 + (1 - f) * 3.6;
        flashRingRef.current.scale.setScalar(expand);
        (flashRingRef.current.material as THREE.MeshBasicMaterial).opacity = f * 0.85;
      }
    }
  });

  return (
    <group ref={rootRef} position={[0, CAKE_TOP_Y + 4.18, 0]}>
      {/* 中心璀璨主星 */}
      <group ref={starGroupRef}>
        {/* 外层暖金星晕 */}
        <sprite scale={[3.4, 3.4, 1]}>
          <spriteMaterial
            map={haloTex}
            color="#ffe4b8"
            transparent
            opacity={0.44}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
        {/* 中层冰白八芒星辉 */}
        <sprite scale={[2.35, 2.35, 1]}>
          <spriteMaterial
            map={eightTex}
            color="#ffffff"
            transparent
            opacity={0.96}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
        {/* 锐利纯白四角钻星核 */}
        <sprite scale={[1.45, 1.45, 1]}>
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
        {/* 微型立体水晶星芯 */}
        <mesh rotation={[0.4, 0.7, 0.2]}>
          <octahedronGeometry args={[0.14, 0]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </group>

      {/* 三道交错倾斜发光行星细轨道环 + 绕行微星 */}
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

      {/* 开场点亮瞬间向外扩散的星环脉冲 */}
      <mesh ref={flashRingRef} visible={false}>
        <torusGeometry args={[1.1, 0.03, 12, 64]} />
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
