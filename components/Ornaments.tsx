import React, { useLayoutEffect, useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TIERS } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';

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

/**
 * 蛋糕甜点装饰：莓果/马卡龙 + 香槟金糖珠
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
  const berryMeshRef = useRef<THREE.InstancedMesh>(null);
  const pearlMeshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // 莓果与马卡龙装饰（优先点缀在三层蛋糕顶部边沿与侧壁）
  const berries = useMemo(() => {
    return Array.from({ length: berryCount }).map((_, idx) => {
      const tier = CAKE_TIERS[idx % CAKE_TIERS.length];
      const onRim = Math.random() < 0.65;
      const angle = Math.random() * Math.PI * 2;

      let cakePos: THREE.Vector3;
      if (onRim) {
        const r = tier.radius * (0.76 + Math.random() * 0.22);
        cakePos = new THREE.Vector3(Math.cos(angle) * r, tier.yTop + 0.18, Math.sin(angle) * r);
      } else {
        const r = tier.radius * 1.03;
        const h = tier.yBottom + 0.25 + Math.random() * (tier.yTop - tier.yBottom - 0.5);
        cakePos = new THREE.Vector3(Math.cos(angle) * r, h, Math.sin(angle) * r);
      }

      const randomPos = new THREE.Vector3(
        (Math.random() - 0.5) * 24,
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 20
      );

      const explosionDir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).normalize();

      const type = Math.random() > 0.45 ? 1 : 2;
      const scale = 0.13 + Math.random() * 0.11;

      return {
        cakePos,
        randomPos,
        explosionDir,
        currentPos: cakePos.clone(),
        type,
        baseScale: scale,
        rotation: new THREE.Euler(Math.random() * 0.5, Math.random() * Math.PI * 2, Math.random() * 0.5),
      };
    });
  }, [berryCount]);

  // 香槟金糖珠装饰（环绕每层裱花底边与侧壁）
  const pearls = useMemo(() => {
    return Array.from({ length: pearlCount }).map((_, idx) => {
      const tier = CAKE_TIERS[idx % CAKE_TIERS.length];
      const angle = Math.random() * Math.PI * 2;
      const bandPick = Math.random();

      let cakePos: THREE.Vector3;
      if (bandPick < 0.45) {
        // 底层滚珠裱花边
        const r = tier.radius * 1.04;
        cakePos = new THREE.Vector3(Math.cos(angle) * r, tier.yBottom + 0.12, Math.sin(angle) * r);
      } else if (bandPick < 0.8) {
        // 顶层边沿珍珠点缀
        const r = tier.radius * 1.02;
        cakePos = new THREE.Vector3(Math.cos(angle) * r, tier.yTop + 0.06, Math.sin(angle) * r);
      } else {
        // 蛋糕侧面散落星珠
        const r = tier.radius * 1.04;
        const h = tier.yBottom + Math.random() * (tier.yTop - tier.yBottom);
        cakePos = new THREE.Vector3(Math.cos(angle) * r, h, Math.sin(angle) * r);
      }

      const randomPos = new THREE.Vector3(
        (Math.random() - 0.5) * 24,
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 20
      );

      const explosionDir = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      ).normalize();

      const scale = 0.14 + Math.random() * 0.14;

      return {
        cakePos,
        randomPos,
        explosionDir,
        currentPos: cakePos.clone(),
        baseScale: scale,
        rotation: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
      };
    });
  }, [pearlCount]);

  useLayoutEffect(() => {
    if (berryMeshRef.current) {
      const c1 = new THREE.Color(berryColor1);
      const c2 = new THREE.Color(berryColor2);
      berries.forEach((data, i) => {
        berryMeshRef.current!.setColorAt(i, data.type === 1 ? c1 : c2);
      });
      if (berryMeshRef.current.instanceColor) berryMeshRef.current.instanceColor.needsUpdate = true;
    }
  }, [berries, berryColor1, berryColor2]);

  useLayoutEffect(() => {
    if (pearlMeshRef.current) {
      const c = new THREE.Color(pearlColor);
      pearls.forEach((_, i) => {
        pearlMeshRef.current!.setColorAt(i, c);
      });
      if (pearlMeshRef.current.instanceColor) pearlMeshRef.current.instanceColor.needsUpdate = true;
    }
  }, [pearls, pearlColor]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;
    const diffusionCoef = 10;
    const speed = isShattering ? 4 * dt : 2.2 * dt;
    const time = state.clock.getElapsedTime();

    if (berryMeshRef.current) {
      berries.forEach((data, i) => {
        let targetX = mode === AppMode.CAKE ? data.cakePos.x : data.randomPos.x;
        let targetY = mode === AppMode.CAKE ? data.cakePos.y : data.randomPos.y;
        let targetZ = mode === AppMode.CAKE ? data.cakePos.z : data.randomPos.z;

        if (isShattering) {
          const explosionScale = 1.0 + beat * 0.5;
          targetX += data.explosionDir.x * diffusionCoef * explosionScale;
          targetY += data.explosionDir.y * diffusionCoef * explosionScale;
          targetZ += data.explosionDir.z * diffusionCoef * explosionScale;
        }

        data.currentPos.x += (targetX - data.currentPos.x) * speed;
        data.currentPos.y += (targetY - data.currentPos.y) * speed;
        data.currentPos.z += (targetZ - data.currentPos.z) * speed;

        dummy.position.copy(data.currentPos);
        dummy.rotation.set(
          data.rotation.x,
          data.rotation.y + time * 0.25,
          data.rotation.z
        );

        const s = data.baseScale * (1 + beat * 0.45);
        // 略扁圆润的马卡龙/莓果造型
        dummy.scale.set(s * 1.15, s * 0.78, s * 1.15);

        dummy.updateMatrix();
        berryMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      berryMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    if (pearlMeshRef.current) {
      pearls.forEach((data, i) => {
        let targetX = mode === AppMode.CAKE ? data.cakePos.x : data.randomPos.x;
        let targetY = mode === AppMode.CAKE ? data.cakePos.y : data.randomPos.y;
        let targetZ = mode === AppMode.CAKE ? data.cakePos.z : data.randomPos.z;

        if (isShattering) {
          const explosionScale = 1.0 + beat * 0.5;
          targetX += data.explosionDir.x * diffusionCoef * explosionScale;
          targetY += data.explosionDir.y * diffusionCoef * explosionScale;
          targetZ += data.explosionDir.z * diffusionCoef * explosionScale;
        }

        data.currentPos.x += (targetX - data.currentPos.x) * speed;
        data.currentPos.y += (targetY - data.currentPos.y) * speed;
        data.currentPos.z += (targetZ - data.currentPos.z) * speed;

        dummy.position.copy(data.currentPos);
        dummy.rotation.set(data.rotation.x, data.rotation.y + time * 0.4, data.rotation.z);

        const s = data.baseScale * (1 + beat * 0.5);
        dummy.scale.set(s, s, s);

        dummy.updateMatrix();
        pearlMeshRef.current!.setMatrixAt(i, dummy.matrix);
      });
      pearlMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* 莓果与马卡龙装饰 */}
      <instancedMesh key={`berries-${berryCount}`} ref={berryMeshRef} args={[undefined, undefined, berryCount]}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial
          metalness={0.3}
          roughness={0.2}
          envMapIntensity={1.4}
        />
      </instancedMesh>

      {/* 香槟金糖珠 */}
      <instancedMesh key={`pearls-${pearlCount}`} ref={pearlMeshRef} args={[undefined, undefined, pearlCount]}>
        <sphereGeometry args={[0.65, 14, 14]} />
        <meshStandardMaterial
          color={pearlColor}
          metalness={0.95}
          roughness={0.12}
          envMapIntensity={2}
        />
      </instancedMesh>
    </group>
  );
};

export default Ornaments;
