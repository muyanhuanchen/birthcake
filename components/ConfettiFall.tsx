import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSoftDotTexture } from '../lib/starTextures';

interface ConfettiMote {
  speed: number;
  driftPhase: number;
  driftAmp: number;
}

/**
 * 飘落的庆典星尘与碎钻微光 —— 香槟金、莓果粉与奶油白柔光光点轻盈飘落
 */
const ConfettiFall: React.FC<{ count?: number }> = ({ count = 900 }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const softDotTex = useMemo(() => getSoftDotTexture(), []);
  const AREA_RADIUS = 26;
  const TOP = 16;
  const BOTTOM = -8.5;

  const { positions, colors, motes } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const motes: ConfettiMote[] = [];

    const palette = [
      new THREE.Color('#ffd89b'),
      new THREE.Color('#ff8fb3'),
      new THREE.Color('#fff5e6'),
      new THREE.Color('#ffc4d6'),
    ];

    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random()) * AREA_RADIUS;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = BOTTOM + Math.random() * (TOP - BOTTOM);
      positions[i * 3 + 2] = Math.sin(angle) * r;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;

      motes.push({
        speed: 0.42 + Math.random() * 0.95,
        driftPhase: Math.random() * Math.PI * 2,
        driftAmp: 0.18 + Math.random() * 0.52,
      });
    }
    return { positions, colors, motes };
  }, [count]);

  useFrame((state, delta) => {
    if (!pointsRef.current) return;
    const dt = Math.min(delta, 0.05);
    const pos = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const t = state.clock.getElapsedTime();

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      arr[ix + 1] -= motes[i].speed * dt;
      arr[ix] += Math.sin(t * 0.9 + motes[i].driftPhase) * motes[i].driftAmp * dt;
      arr[ix + 2] += Math.cos(t * 0.7 + motes[i].driftPhase) * motes[i].driftAmp * dt;

      if (arr[ix + 1] < BOTTOM) {
        const r = Math.sqrt(Math.random()) * AREA_RADIUS;
        const angle = Math.random() * Math.PI * 2;
        arr[ix] = Math.cos(angle) * r;
        arr[ix + 1] = TOP;
        arr[ix + 2] = Math.sin(angle) * r;
      }
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[colors, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={softDotTex}
        size={0.22}
        vertexColors
        transparent
        opacity={0.76}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
};

export default ConfettiFall;
