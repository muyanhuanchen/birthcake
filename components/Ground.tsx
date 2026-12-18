import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_BASE_Y, CAKE_BASE_RADIUS } from '../constants';

/**
 * 香槟金瓷质蛋糕托盘 + 丝绒夜色桌面与暖粉光环
 */
const Ground: React.FC = () => {
  const glowRef = useRef<THREE.Mesh>(null);
  const tableY = CAKE_BASE_Y - 1.85;

  useFrame((state) => {
    if (glowRef.current) {
      const mat = glowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.32 + Math.sin(state.clock.getElapsedTime() * 1.3) * 0.08;
    }
  });

  return (
    <group>
      {/* 蛋糕顶盘（承托底层蛋糕：缎面深紫瓷盘 + 香槟金镶边，衬托星光粒子层次） */}
      <group position={[0, CAKE_BASE_Y - 0.16, 0]}>
        <mesh>
          <cylinderGeometry args={[CAKE_BASE_RADIUS + 0.85, CAKE_BASE_RADIUS + 0.55, 0.28, 64]} />
          <meshStandardMaterial
            color="#2b1b30"
            roughness={0.32}
            metalness={0.45}
            envMapIntensity={1.1}
          />
        </mesh>
        {/* 盘缘香槟金镶边 */}
        <mesh position={[0, 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[CAKE_BASE_RADIUS + 0.83, 0.085, 12, 64]} />
          <meshStandardMaterial color="#f4c76e" metalness={0.95} roughness={0.14} envMapIntensity={1.8} />
        </mesh>
      </group>

      {/* 托盘高脚底座 */}
      <mesh position={[0, CAKE_BASE_Y - 0.95, 0]}>
        <cylinderGeometry args={[1.1, 1.55, 1.35, 32]} />
        <meshStandardMaterial color="#f1c575" metalness={0.85} roughness={0.22} envMapIntensity={1.5} />
      </mesh>
      <mesh position={[0, tableY + 0.14, 0]}>
        <cylinderGeometry args={[2.5, 3.05, 0.28, 48]} />
        <meshStandardMaterial color="#f5d08a" metalness={0.9} roughness={0.18} envMapIntensity={1.6} />
      </mesh>

      {/* 桌面与蛋糕底部星光光环 */}
      <group position={[0, tableY, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[44, 64]} />
          <meshStandardMaterial
            color="#1c1228"
            roughness={0.78}
            metalness={0.15}
            emissive="#1a0d24"
            emissiveIntensity={0.35}
            envMapIntensity={0.45}
          />
        </mesh>

        {/* 香槟暖粉星光环 */}
        <mesh ref={glowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[CAKE_BASE_RADIUS * 0.55, CAKE_BASE_RADIUS * 2.0, 64]} />
          <meshBasicMaterial
            color="#ffb5c8"
            transparent
            opacity={0.32}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
};

export default Ground;
