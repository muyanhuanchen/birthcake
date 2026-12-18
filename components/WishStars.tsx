import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TOP_Y } from '../constants';
import { WishItem } from '../lib/shareConfig';

interface Props {
  wishes: WishItem[];
  onSelectWish: (wish: WishItem) => void;
}

interface StarOrbit {
  wish: WishItem;
  radius: number;
  baseAngle: number;
  targetY: number;
  speed: number;
  bobPhase: number;
  color: string;
}

const STAR_COLORS = ['#ffe0a3', '#ff9ec2', '#fff3dc', '#ffd194', '#ffb8d6'];

/**
 * 3D 许愿星灯 —— 写下的心愿从蛋糕顶升空，化作星光灯笼环绕在夜空中，点击可重温愿望
 */
const WishStars: React.FC<Props> = ({ wishes, onSelectWish }) => {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const spawnTimeMap = useRef<Map<string, number>>(new Map());

  const orbits = useMemo<StarOrbit[]>(() => {
    return wishes.map((wish, idx) => {
      // 基于 id 生成稳定的伪随机轨道参数
      let hash = 0;
      for (let i = 0; i < wish.id.length; i++) {
        hash = (hash * 31 + wish.id.charCodeAt(i)) >>> 0;
      }
      const normA = (hash % 1000) / 1000;
      const normB = ((hash >>> 10) % 1000) / 1000;
      return {
        wish,
        radius: 10.2 + normA * 3.6,
        baseAngle: (idx / Math.max(1, wishes.length)) * Math.PI * 2 + normB * 0.8,
        targetY: 4.4 + normB * 4.8,
        speed: 0.085 + normA * 0.055,
        bobPhase: normA * Math.PI * 2,
        color: STAR_COLORS[idx % STAR_COLORS.length],
      };
    });
  }, [wishes]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();

    orbits.forEach((o, idx) => {
      const grp = groupRefs.current[idx];
      if (!grp) return;

      if (!spawnTimeMap.current.has(o.wish.id)) {
        // 刚创建的愿望从蛋糕顶升空；历史加载的愿望直接出现在轨道上
        const isFresh = Date.now() - o.wish.createdAt < 4000;
        spawnTimeMap.current.set(o.wish.id, isFresh ? t : t - 10);
      }

      const elapsed = Math.max(0, t - (spawnTimeMap.current.get(o.wish.id) ?? 0));
      const riseProgress = Math.min(1, elapsed / 3.2);
      const ease = 1 - Math.pow(1 - riseProgress, 3);

      const angle = o.baseAngle + t * o.speed;
      const r = THREE.MathUtils.lerp(0.5, o.radius, ease);
      const y = THREE.MathUtils.lerp(CAKE_TOP_Y + 2.2, o.targetY, ease) + Math.sin(t * 1.4 + o.bobPhase) * 0.32;

      grp.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      grp.rotation.y = t * 0.8 + o.bobPhase;

      const pulse = 0.92 + 0.14 * Math.sin(t * 3.2 + o.bobPhase);
      grp.scale.setScalar(pulse * (0.35 + 0.65 * ease));
    });
  });

  if (orbits.length === 0) return null;

  return (
    <group>
      {orbits.map((o, idx) => (
        <group
          key={o.wish.id}
          ref={(el) => { groupRefs.current[idx] = el; }}
          onClick={(e) => {
            e.stopPropagation();
            onSelectWish(o.wish);
          }}
          onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = 'auto'; }}
        >
          {/* 星灯发光核心 */}
          <mesh>
            <octahedronGeometry args={[0.28, 0]} />
            <meshBasicMaterial color={o.color} toneMapped={false} />
          </mesh>
          {/* 柔和外光晕 */}
          <mesh>
            <sphereGeometry args={[0.48, 12, 12]} />
            <meshBasicMaterial
              color={o.color}
              transparent
              opacity={0.26}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* 金色赤道光环 */}
          <mesh rotation={[Math.PI / 2.3, 0, 0]}>
            <torusGeometry args={[0.42, 0.022, 8, 24]} />
            <meshBasicMaterial color="#ffe5b4" transparent opacity={0.75} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export default WishStars;
