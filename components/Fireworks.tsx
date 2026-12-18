import React, { useMemo, useRef, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { playFireworkSound } from '../lib/soundEffects';

interface Props {
  trigger: number;
  lite?: boolean;
}

interface BurstParticle {
  burstIdx: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
  baseColor: THREE.Color;
}

interface BurstSpec {
  delay: number;
  launchDuration: number;
  explodeDuration: number;
  startX: number;
  startY: number;
  startZ: number;
  apexX: number;
  apexY: number;
  apexZ: number;
}

const FIREWORK_PALETTES = [
  ['#ffd89b', '#fff4dc', '#ffb36b'], // 香槟暖金
  ['#ff7aa2', '#ffc2d6', '#ffe4ee'], // 莓果玫瑰粉
  ['#c9a6ff', '#ffb8d6', '#fff2df'], // 梦幻薰衣草粉
  ['#ffd97d', '#ff82a9', '#a6e4ff'], // 庆典星彩
];

/**
 * 夜空 3D 粒子烟花秀 —— 吹灭蜡烛或放飞心愿时绽放多组立体烟花
 */
const Fireworks: React.FC<Props> = ({ trigger, lite = false }) => {
  const burstCount = lite ? 4 : 6;
  const perBurst = lite ? 46 : 72;
  const totalCount = burstCount * perBurst;

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  const lastTriggerRef = useRef(trigger);
  const ageRef = useRef(999);
  const burstsRef = useRef<BurstSpec[]>([]);

  // 初始化时将所有烟花实例缩放归零，避免触发前在原点 (0,0,0) 叠出白色光球
  useLayoutEffect(() => {
    if (!meshRef.current) return;
    dummy.position.set(0, 0, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < totalCount; i++) {
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [totalCount, dummy]);

  // 预分配每组烟花粒子的随机球面速度与颜色
  const particles = useMemo<BurstParticle[]>(() => {
    const arr: BurstParticle[] = [];
    for (let b = 0; b < burstCount; b++) {
      const pal = FIREWORK_PALETTES[b % FIREWORK_PALETTES.length].map((hex) => new THREE.Color(hex));
      for (let i = 0; i < perBurst; i++) {
        // 均匀球面分布 + 轻微速度分层（双层菊花烟花感）
        const u = Math.random();
        const v = Math.random();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const shellSpeed = i % 3 === 0 ? 3.4 + Math.random() * 1.4 : 5.4 + Math.random() * 2.4;
        const vx = Math.sin(phi) * Math.cos(theta) * shellSpeed;
        const vy = Math.cos(phi) * shellSpeed;
        const vz = Math.sin(phi) * Math.sin(theta) * shellSpeed;

        arr.push({
          burstIdx: b,
          vx,
          vy,
          vz,
          size: 0.08 + Math.random() * 0.085,
          phase: Math.random() * Math.PI * 2,
          baseColor: pal[i % pal.length].clone().multiplyScalar(1.65),
        });
      }
    }
    return arr;
  }, [burstCount, perBurst]);

  const spawnShow = () => {
    const specs: BurstSpec[] = [];
    for (let b = 0; b < burstCount; b++) {
      const side = b % 2 === 0 ? -1 : 1;
      const spreadX = side * (4.5 + Math.random() * 8.5) + (Math.random() - 0.5) * 3;
      const apexY = 6.2 + Math.random() * 6.5;
      const apexZ = -13.5 + Math.random() * 6.5;
      const delay = b * 0.58 + Math.random() * 0.18;
      const launchDuration = 0.52;
      specs.push({
        delay,
        launchDuration,
        explodeDuration: 2.35 + Math.random() * 0.55,
        startX: spreadX * 0.45,
        startY: -4.5,
        startZ: apexZ + 1.5,
        apexX: spreadX,
        apexY,
        apexZ,
      });
      playFireworkSound(delay + launchDuration);
    }
    burstsRef.current = specs;
    ageRef.current = 0;
  };

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const dt = Math.min(delta, 0.05);

    if (trigger !== lastTriggerRef.current) {
      lastTriggerRef.current = trigger;
      if (trigger > 0) {
        spawnShow();
      }
    }

    if (ageRef.current > 9.5) return;
    ageRef.current += dt;
    const age = ageRef.current;
    const t = state.clock.getElapsedTime();
    const specs = burstsRef.current;

    if (specs.length === 0) return;

    for (let i = 0; i < totalCount; i++) {
      const p = particles[i];
      const spec = specs[p.burstIdx];
      if (!spec) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const localT = age - spec.delay;
      if (localT < 0) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
        continue;
      }

      if (localT < spec.launchDuration) {
        // 升空拖尾阶段：仅用每组前 8 颗粒子做上升光箭
        const idxInBurst = i % perBurst;
        if (idxInBurst < 8) {
          const frac = Math.max(0, localT / spec.launchDuration - idxInBurst * 0.025);
          const ease = 1 - Math.pow(1 - frac, 2);
          const x = THREE.MathUtils.lerp(spec.startX, spec.apexX, ease);
          const y = THREE.MathUtils.lerp(spec.startY, spec.apexY, ease);
          const z = THREE.MathUtils.lerp(spec.startZ, spec.apexZ, ease);
          dummy.position.set(x, y, z);
          dummy.scale.setScalar(0.11 * (1 - idxInBurst * 0.09));
          dummy.updateMatrix();
          meshRef.current.setMatrixAt(i, dummy.matrix);
          tempColor.setRGB(1.9, 1.5, 1.0);
          meshRef.current.setColorAt(i, tempColor);
        } else {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          meshRef.current.setMatrixAt(i, dummy.matrix);
        }
        continue;
      }

      const expT = localT - spec.launchDuration;
      if (expT >= spec.explodeDuration) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const progress = expT / spec.explodeDuration;
      // 阻尼运动 + 重力自然下坠
      const drag = 1 - Math.exp(-expT * 1.85);
      const x = spec.apexX + p.vx * drag * 0.95;
      const y = spec.apexY + p.vy * drag * 0.95 - 1.75 * expT * expT;
      const z = spec.apexZ + p.vz * drag * 0.95;

      const fade = Math.pow(1 - progress, 1.35);
      const sparkle = progress > 0.45 ? 0.55 + 0.45 * Math.sin(t * 24 + p.phase) : 1;
      const scale = p.size * fade * sparkle;

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(Math.max(0.0001, scale));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);

      tempColor.copy(p.baseColor).multiplyScalar(0.65 + 0.65 * fade);
      meshRef.current.setColorAt(i, tempColor);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, totalCount]} key={totalCount}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial toneMapped={false} transparent opacity={0.95} />
    </instancedMesh>
  );
};

export default Fireworks;
