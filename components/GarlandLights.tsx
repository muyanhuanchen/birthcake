import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_BASE_Y, CAKE_TIERS, CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import { getCrossStarTexture, getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  count?: number;
}

const WRAP_TURNS = 3.25;
const WRAP_OFFSET = 0.35;
const GLINT_COUNT = 38;
const COMET_COUNT = 2;

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 沿三层蛋糕外轮廓平滑过渡的丝带半径（台阶处柔和内收，保留优雅流体弧线） */
function ribbonEnvelopeRadius(y: number): number {
  const r0 = CAKE_TIERS[0].radius * 1.075;
  const r1 = CAKE_TIERS[1].radius * 1.085;
  const r2 = CAKE_TIERS[2].radius * 1.10;
  const seam01 = CAKE_TIERS[0].yTop;
  const seam12 = CAKE_TIERS[1].yTop;
  const blend = 0.42;

  const t01 = smoothstep(seam01 - blend, seam01 + blend, y);
  const t12 = smoothstep(seam12 - blend, seam12 + blend, y);
  const rMid = THREE.MathUtils.lerp(r0, r1, t01);
  return THREE.MathUtils.lerp(rMid, r2, t12);
}

/**
 * 3D 螺旋星光丝带 + 游走四角星芒（复刻开场动画标志性流光丝带）
 */
const GarlandLights: React.FC<Props> = ({ mode, audioData, handData }) => {
  const groupRef = useRef<THREE.Group>(null);
  const outerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const midMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const coreMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const glintRefs = useRef<(THREE.Sprite | null)[]>([]);
  const cometRefs = useRef<(THREE.Group | null)[]>([]);
  const visibilityRef = useRef(1);

  const crossTex = useMemo(() => getCrossStarTexture(), []);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  // 构建 3.25 圈盘旋上升的 3D 螺旋曲线与三层嵌套发光丝带几何体
  const { curve, outerGeo, midGeo, coreGeo } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const samples = 240;
    const yStart = CAKE_BASE_Y + 0.14;
    const yEnd = CAKE_TOP_Y + 0.14;

    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const y = THREE.MathUtils.lerp(yStart, yEnd, u);
      const theta = u * Math.PI * 2 * WRAP_TURNS + WRAP_OFFSET;
      const r = ribbonEnvelopeRadius(y);
      pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }

    const ribbonCurve = new THREE.CatmullRomCurve3(pts);
    return {
      curve: ribbonCurve,
      outerGeo: new THREE.TubeGeometry(ribbonCurve, 260, 0.145, 8, false),
      midGeo: new THREE.TubeGeometry(ribbonCurve, 260, 0.052, 8, false),
      coreGeo: new THREE.TubeGeometry(ribbonCurve, 260, 0.019, 6, false),
    };
  }, []);

  useEffect(() => {
    return () => {
      outerGeo.dispose();
      midGeo.dispose();
      coreGeo.dispose();
    };
  }, [outerGeo, midGeo, coreGeo]);

  // 沿丝带分布的 38 颗偶发璀璨四角星芒
  const glints = useMemo(() => {
    return Array.from({ length: GLINT_COUNT }, (_, i) => {
      const u = (i + 0.25 + Math.random() * 0.5) / GLINT_COUNT;
      const pos = curve.getPointAt(THREE.MathUtils.clamp(u, 0.01, 0.99));
      return {
        pos,
        phase: Math.random() * Math.PI * 2,
        freq: 1.15 + Math.random() * 2.1,
        baseSize: 0.42 + Math.random() * 0.62,
        warm: i % 2 === 0,
      };
    });
  }, [curve]);

  const cometPoint = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;

    // 漂浮或手势绽放时丝带柔化淡出，蛋糕形态时优雅显现
    const targetVis = mode === AppMode.CAKE && !isShattering ? 1 : 0;
    visibilityRef.current = THREE.MathUtils.lerp(visibilityRef.current, targetVis, dt * 3.2);
    const vis = visibilityRef.current;

    if (groupRef.current) {
      const scaleExpand = 1 + (1 - vis) * 0.32;
      groupRef.current.scale.setScalar(scaleExpand);
      groupRef.current.visible = vis > 0.015;
    }

    if (vis <= 0.015) return;

    const pulse = 0.92 + 0.08 * Math.sin(t * 2.2) + beat * 0.35;
    if (outerMatRef.current) outerMatRef.current.opacity = 0.11 * vis * pulse;
    if (midMatRef.current) midMatRef.current.opacity = 0.34 * vis * pulse;
    if (coreMatRef.current) coreMatRef.current.opacity = 0.86 * vis * Math.min(1.25, pulse);

    // 更新丝带游走四角星闪
    for (let i = 0; i < GLINT_COUNT; i++) {
      const sprite = glintRefs.current[i];
      if (!sprite) continue;
      const g = glints[i];
      const wave = Math.pow(0.5 + 0.5 * Math.sin(t * g.freq + g.phase), 9);
      const strength = (wave + beat * 0.22 * (0.5 + 0.5 * Math.sin(t * 5 + g.phase))) * vis;
      if (strength < 0.05) {
        sprite.visible = false;
        continue;
      }
      sprite.visible = true;
      const s = g.baseSize * (0.65 + strength * 0.95);
      sprite.scale.set(s, s, 1);
      (sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, strength * 0.95);
    }

    // 更新沿丝带缓缓向上流淌的 2 颗流光彗星头
    for (let c = 0; c < COMET_COUNT; c++) {
      const node = cometRefs.current[c];
      if (!node) continue;
      const u = (t * 0.085 + c * 0.5) % 1;
      curve.getPointAt(u, cometPoint);
      node.position.copy(cometPoint);
      const edgeFade = Math.sin(u * Math.PI);
      const s = (0.75 + beat * 0.45) * edgeFade * vis;
      node.scale.setScalar(Math.max(0.001, s));
    }
  });

  return (
    <group ref={groupRef}>
      {/* 外层玫瑰柔雾光带 */}
      <mesh geometry={outerGeo}>
        <meshBasicMaterial
          ref={outerMatRef}
          color="#ff8eb8"
          transparent
          opacity={0.11}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 中层香槟暖金丝光 */}
      <mesh geometry={midGeo}>
        <meshBasicMaterial
          ref={midMatRef}
          color="#ffd49b"
          transparent
          opacity={0.34}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 内层奶油白高光丝芯 */}
      <mesh geometry={coreGeo}>
        <meshBasicMaterial
          ref={coreMatRef}
          color="#fff9f0"
          transparent
          opacity={0.86}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 沿丝带间歇绽放的四角星芒 */}
      {glints.map((g, i) => (
        <sprite
          key={i}
          ref={(el) => { glintRefs.current[i] = el; }}
          position={[g.pos.x, g.pos.y, g.pos.z]}
        >
          <spriteMaterial
            map={crossTex}
            color={g.warm ? '#fff3dc' : '#ffc8de'}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      ))}

      {/* 沿丝带游走的流光光点 */}
      {Array.from({ length: COMET_COUNT }, (_, c) => (
        <group key={c} ref={(el) => { cometRefs.current[c] = el; }}>
          <sprite scale={[2.0, 2.0, 1]}>
            <spriteMaterial
              map={haloTex}
              color={c === 0 ? '#ffd8a4' : '#ff9ec2'}
              transparent
              opacity={0.55}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          <sprite scale={[1.05, 1.05, 1]}>
            <spriteMaterial
              map={crossTex}
              color="#fffaf2"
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
  );
};

export default GarlandLights;
