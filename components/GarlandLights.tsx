import React, { useMemo, useRef, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TIERS } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  count?: number;
}

/**
 * 蛋糕花边星光灯带 —— 沿三层蛋糕奶油波浪与底边环绕，随音乐律动闪烁
 */
const GarlandLights: React.FC<Props> = ({ mode, audioData, handData, count = 240 }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  const { cakePositions, floatPositions, explosionDirs, phases, colors } = useMemo(() => {
    const cakePositions = new Float32Array(count * 3);
    const floatPositions = new Float32Array(count * 3);
    const explosionDirs = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const champagne = new THREE.Color('#ffd89b');
    const berry = new THREE.Color('#ff7aa2');
    const cream = new THREE.Color('#fff5e4');

    // 按三层半径比例分配灯珠，形成每层的波浪花边环与底环
    const totalR = CAKE_TIERS.reduce((sum, t) => sum + t.radius, 0);
    let cursor = 0;

    CAKE_TIERS.forEach((tier, tierIdx) => {
      const isLast = tierIdx === CAKE_TIERS.length - 1;
      const tierCount = isLast ? count - cursor : Math.round((tier.radius / totalR) * count);
      const scallops = tierIdx === 0 ? 12 : tierIdx === 1 ? 9 : 6;
      const midY = (tier.yBottom + tier.yTop) * 0.5 + 0.15;

      for (let j = 0; j < tierCount && cursor < count; j++, cursor++) {
        const angle = (j / tierCount) * Math.PI * 2;
        const r = tier.radius * 1.07 + 0.08;
        // 优雅的垂坠花边弧线
        const drape = Math.abs(Math.sin(angle * scallops)) * (tier.yTop - tier.yBottom) * 0.34;
        const y = j % 3 === 0 ? tier.yBottom + 0.1 : midY + drape;

        cakePositions[cursor * 3] = Math.cos(angle) * r;
        cakePositions[cursor * 3 + 1] = y;
        cakePositions[cursor * 3 + 2] = Math.sin(angle) * r;

        floatPositions[cursor * 3] = (Math.random() - 0.5) * 22;
        floatPositions[cursor * 3 + 1] = (Math.random() - 0.5) * 16;
        floatPositions[cursor * 3 + 2] = (Math.random() - 0.5) * 18;

        const ex = Math.cos(angle);
        const ey = (Math.random() - 0.4) * 0.8;
        const ez = Math.sin(angle);
        const len = Math.hypot(ex, ey, ez) || 1;
        explosionDirs[cursor * 3] = ex / len;
        explosionDirs[cursor * 3 + 1] = ey / len;
        explosionDirs[cursor * 3 + 2] = ez / len;

        phases[cursor] = (j / tierCount) * Math.PI * 4 + tierIdx;

        const pick = j % 5;
        const c = pick < 3 ? champagne : pick === 3 ? berry : cream;
        colors[cursor * 3] = c.r;
        colors[cursor * 3 + 1] = c.g;
        colors[cursor * 3 + 2] = c.b;
      }
    });

    return { cakePositions, floatPositions, explosionDirs, phases, colors };
  }, [count]);

  const currentPos = useRef(new Float32Array(cakePositions));

  useLayoutEffect(() => {
    currentPos.current = new Float32Array(cakePositions);
    if (!meshRef.current) return;
    for (let i = 0; i < count; i++) {
      dummy.position.set(cakePositions[i * 3], cakePositions[i * 3 + 1], cakePositions[i * 3 + 2]);
      dummy.scale.setScalar(0.1);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
      tempColor.setRGB(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
      meshRef.current.setColorAt(i, tempColor);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
  }, [cakePositions, colors, count, dummy, tempColor]);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;
    const speed = isShattering ? 4 * dt : 2.2 * dt;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      let tx = mode === AppMode.CAKE ? cakePositions[ix] : floatPositions[ix];
      let ty = mode === AppMode.CAKE ? cakePositions[ix + 1] : floatPositions[ix + 1];
      let tz = mode === AppMode.CAKE ? cakePositions[ix + 2] : floatPositions[ix + 2];

      if (isShattering) {
        const exp = 8.5 * (1 + beat * 0.4);
        tx += explosionDirs[ix] * exp;
        ty += explosionDirs[ix + 1] * exp;
        tz += explosionDirs[ix + 2] * exp;
      }

      currentPos.current[ix] += (tx - currentPos.current[ix]) * speed;
      currentPos.current[ix + 1] += (ty - currentPos.current[ix + 1]) * speed;
      currentPos.current[ix + 2] += (tz - currentPos.current[ix + 2]) * speed;

      const twinkle = 0.55 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4 + phases[i]));
      const boost = 1 + beat * 1.5 * (0.5 + 0.5 * Math.sin(t * 5.5 + phases[i] * 2));
      const intensity = twinkle * boost;

      tempColor.setRGB(colors[ix] * intensity, colors[ix + 1] * intensity, colors[ix + 2] * intensity);
      meshRef.current.setColorAt(i, tempColor);

      const s = 0.095 * (1 + beat * 0.55 * (0.5 + 0.5 * Math.sin(t * 5 + phases[i])));
      dummy.position.set(currentPos.current[ix], currentPos.current[ix + 1], currentPos.current[ix + 2]);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} key={count}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
};

export default GarlandLights;
