import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_TIERS, CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  candlesLit: boolean;
  onCuteSnakeTap?: (blessing: string) => void;
}

type AccessoryType = 'crown' | 'bow' | 'partyHat' | 'starClip' | 'cherry';

interface CuteSnakeSpec {
  id: string;
  position: [number, number, number];
  scale: number;
  bodyColor: string;
  headColor: string;
  blushColor: string;
  dotColor: string;
  accessory: AccessoryType;
  phase: number;
  blessing: string;
}

const CUTE_SNAKES: CuteSnakeSpec[] = [
  {
    id: 'princess',
    position: [1.32, CAKE_TOP_Y + 0.08, 1.48], // 顶层右前
    scale: 1.25,
    bodyColor: '#ffb3ce',
    headColor: '#ffc2da',
    blushColor: '#ff6699',
    dotColor: '#ffe3a8',
    accessory: 'crown',
    phase: 0.0,
    blessing: '👑 皇冠小萌蛇送祝福：愿你新的一岁被偏爱、被温柔围绕 ✨',
  },
  {
    id: 'ribbon',
    position: [-2.22, CAKE_TIERS[1].yTop + 0.06, 2.26], // 中层左前阳台
    scale: 1.32,
    bodyColor: '#ffdfb8',
    headColor: '#ffead0',
    blushColor: '#ff7b9c',
    dotColor: '#ff9ebb',
    accessory: 'bow',
    phase: 1.4,
    blessing: '🎀 蝴蝶结小萌蛇送祝福：愿你巳巳如意、每天都甜甜蜜蜜 ✨',
  },
  {
    id: 'party',
    position: [2.42, CAKE_TIERS[1].yTop + 0.06, -1.96], // 中层右后阳台
    scale: 1.28,
    bodyColor: '#dec6ff',
    headColor: '#ead9ff',
    blushColor: '#ff7fb0',
    dotColor: '#ffe4a8',
    accessory: 'partyHat',
    phase: 2.7,
    blessing: '🎉 派对帽小萌蛇送祝福：愿欢笑与惊喜常伴你左右 ✨',
  },
  {
    id: 'star',
    position: [3.22, CAKE_TIERS[0].yTop + 0.06, 3.36], // 底层右前阳台
    scale: 1.42,
    bodyColor: '#fff0b8',
    headColor: '#fff5d0',
    blushColor: '#ff7f9e',
    dotColor: '#ffb3cc',
    accessory: 'starClip',
    phase: 4.1,
    blessing: '⭐ 星星小萌蛇送祝福：愿你永远自由闪耀、心想事成 ✨',
  },
  {
    id: 'cherry',
    position: [-3.42, CAKE_TIERS[0].yTop + 0.06, -3.02], // 底层左后阳台
    scale: 1.38,
    bodyColor: '#ffc8de',
    headColor: '#ffd9e9',
    blushColor: '#ff6493',
    dotColor: '#fff3d6',
    accessory: 'cherry',
    phase: 5.3,
    blessing: '🍒 樱桃小萌蛇送祝福：愿你岁岁常欢愉、年年皆胜意 ✨',
  },
];

/** 共享的圆润盘卧小蛇身几何体 */
function createCuteCoilGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 = 尾巴尖, 1 = 抬起的小脖颈
    const angle = t * Math.PI * 2.35 - Math.PI * 0.4;
    const r = THREE.MathUtils.lerp(0.36, 0.13, t);
    const y = t < 0.72 ? 0.11 + t * 0.12 : 0.2 + Math.pow((t - 0.72) / 0.28, 1.3) * 0.34;
    pts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 48, 0.112, 14, false);
}

const CuteAccessory: React.FC<{ type: AccessoryType }> = ({ type }) => {
  switch (type) {
    case 'crown':
      return (
        <group position={[0, 0.21, 0]} rotation={[-0.08, 0, 0.06]}>
          <mesh>
            <cylinderGeometry args={[0.095, 0.08, 0.075, 16]} />
            <meshStandardMaterial color="#ffd57a" metalness={0.92} roughness={0.16} envMapIntensity={1.8} />
          </mesh>
          <mesh position={[0, 0.065, 0.06]}>
            <coneGeometry args={[0.032, 0.075, 8]} />
            <meshStandardMaterial color="#ffd57a" metalness={0.92} roughness={0.16} />
          </mesh>
          <mesh position={[-0.065, 0.055, 0.01]}>
            <coneGeometry args={[0.026, 0.06, 8]} />
            <meshStandardMaterial color="#ffd57a" metalness={0.92} roughness={0.16} />
          </mesh>
          <mesh position={[0.065, 0.055, 0.01]}>
            <coneGeometry args={[0.026, 0.06, 8]} />
            <meshStandardMaterial color="#ffd57a" metalness={0.92} roughness={0.16} />
          </mesh>
          <mesh position={[0, 0.04, 0.092]}>
            <octahedronGeometry args={[0.028, 0]} />
            <meshBasicMaterial color="#ff7aa2" toneMapped={false} />
          </mesh>
        </group>
      );

    case 'bow':
      return (
        <group position={[0.06, 0.2, 0.05]} rotation={[0.1, -0.2, -0.22]}>
          {/* 蝴蝶结左翼 */}
          <mesh position={[-0.075, 0, 0]} rotation={[0, 0, 0.25]} scale={[0.09, 0.062, 0.045]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#ff6f9c" roughness={0.28} metalness={0.12} />
          </mesh>
          {/* 蝴蝶结右翼 */}
          <mesh position={[0.075, 0, 0]} rotation={[0, 0, -0.25]} scale={[0.09, 0.062, 0.045]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#ff6f9c" roughness={0.28} metalness={0.12} />
          </mesh>
          {/* 中间小金结 */}
          <mesh>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color="#ffe19e" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      );

    case 'partyHat':
      return (
        <group position={[0, 0.27, -0.01]} rotation={[-0.12, 0, -0.14]}>
          <mesh>
            <coneGeometry args={[0.105, 0.24, 16]} />
            <meshStandardMaterial color="#ff85b3" roughness={0.3} metalness={0.18} />
          </mesh>
          {/* 帽檐金环 */}
          <mesh position={[0, -0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.102, 0.018, 8, 18]} />
            <meshStandardMaterial color="#ffe09e" metalness={0.88} roughness={0.18} />
          </mesh>
          {/* 顶部毛绒球 */}
          <mesh position={[0, 0.135, 0]}>
            <sphereGeometry args={[0.042, 12, 12]} />
            <meshBasicMaterial color="#fff6e6" toneMapped={false} />
          </mesh>
        </group>
      );

    case 'starClip':
      return (
        <group position={[-0.1, 0.19, 0.08]} rotation={[0.18, 0.25, 0.3]}>
          <mesh scale={[0.08, 0.08, 0.04]}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color="#ffe299" toneMapped={false} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 4]} scale={[0.065, 0.065, 0.04]}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color="#fff8e8" toneMapped={false} />
          </mesh>
        </group>
      );

    case 'cherry':
      return (
        <group position={[0, 0.22, 0.02]}>
          {/* 小樱桃果 */}
          <mesh position={[-0.042, 0, 0.02]}>
            <sphereGeometry args={[0.056, 12, 12]} />
            <meshStandardMaterial color="#ff4d79" roughness={0.18} metalness={0.2} />
          </mesh>
          <mesh position={[0.045, -0.008, -0.01]}>
            <sphereGeometry args={[0.052, 12, 12]} />
            <meshStandardMaterial color="#ff6289" roughness={0.18} metalness={0.2} />
          </mesh>
          {/* 嫩绿小果梗与小叶子 */}
          <mesh position={[0, 0.075, 0]} rotation={[0, 0, 0.18]}>
            <cylinderGeometry args={[0.009, 0.009, 0.11, 8]} />
            <meshStandardMaterial color="#6dd492" roughness={0.45} />
          </mesh>
          <mesh position={[0.045, 0.105, 0]} rotation={[0, 0, -0.55]} scale={[0.055, 0.024, 0.02]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#7ce09f" roughness={0.4} />
          </mesh>
        </group>
      );
  }
};

/**
 * 蛇年生日专属 3D 萌蛇小分队：
 * 5 只不同马卡龙配色与可爱配饰的 Q 版小萌蛇分布在三层蛋糕上，
 * 面向外侧微笑，随音乐俏皮摇头，点击任意一只都会开心跳跃并送出专属祝福。
 */
const ZodiacSnake: React.FC<Props> = ({
  mode,
  audioData,
  handData,
  candlesLit,
  onCuteSnakeTap,
}) => {
  const coilGeo = useMemo(() => createCuteCoilGeometry(), []);
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const headRefs = useRef<(THREE.Group | null)[]>([]);
  const hopRefs = useRef<number[]>(CUTE_SNAKES.map(() => 0));
  const floatBlendRef = useRef(0);
  const shatterBlendRef = useRef(0);

  const bellyDots = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const a = i * 0.95;
        const r = 0.32 - i * 0.025;
        return { x: Math.cos(a) * r, y: 0.13 + i * 0.018, z: Math.sin(a) * r };
      }),
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;

    const targetFloat = mode === AppMode.FLOAT ? 1 : 0;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;
    const targetShatter = isShattering ? 1 : 0;

    floatBlendRef.current = THREE.MathUtils.lerp(floatBlendRef.current, targetFloat, dt * 2.6);
    shatterBlendRef.current = THREE.MathUtils.lerp(shatterBlendRef.current, targetShatter, dt * 3.8);

    const fb = floatBlendRef.current;
    const sb = shatterBlendRef.current;

    CUTE_SNAKES.forEach((snake, idx) => {
      const grp = groupRefs.current[idx];
      const head = headRefs.current[idx];

      if (hopRefs.current[idx] > 0) {
        hopRefs.current[idx] = Math.max(0, hopRefs.current[idx] - dt * 2.2);
      }
      const hopOffset = Math.sin(hopRefs.current[idx] * Math.PI) * 0.52;
      const celebrateBounce = !candlesLit ? Math.abs(Math.sin(t * 4.4 + snake.phase)) * 0.18 : 0;

      if (grp) {
        const [bx, by, bz] = snake.position;
        const radialScale = 1 + fb * 0.38 + sb * 0.65;
        const targetX = bx * radialScale;
        const targetZ = bz * radialScale;
        const targetY =
          by +
          hopOffset +
          celebrateBounce +
          fb * (0.9 + Math.sin(t * 1.4 + snake.phase) * 0.45) +
          sb * 1.6;

        grp.position.x = THREE.MathUtils.lerp(grp.position.x, targetX, dt * 5);
        grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 7);
        grp.position.z = THREE.MathUtils.lerp(grp.position.z, targetZ, dt * 5);

        // 面向蛋糕外侧并随跳跃轻快扭动
        const outwardRotY = Math.atan2(bx, bz);
        grp.rotation.y = outwardRotY + Math.sin(hopRefs.current[idx] * Math.PI * 2) * 0.35;
      }

      if (head) {
        // 俏皮歪头 + 随音乐节拍点头
        head.rotation.z = Math.sin(t * 2.3 + snake.phase) * 0.15;
        head.rotation.x = Math.sin(t * 3.0 + snake.phase) * 0.08 - beat * 0.14;
      }
    });
  });

  return (
    <group>
      {CUTE_SNAKES.map((snake, idx) => {
        const outwardRotY = Math.atan2(snake.position[0], snake.position[2]);
        return (
          <group
            key={snake.id}
            ref={(el) => { groupRefs.current[idx] = el; }}
            position={snake.position}
            rotation={[0, outwardRotY, 0]}
            scale={[snake.scale, snake.scale, snake.scale]}
            onClick={(e) => {
              e.stopPropagation();
              hopRefs.current[idx] = 1;
              onCuteSnakeTap?.(snake.blessing);
            }}
            onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { document.body.style.cursor = 'auto'; }}
          >
            {/* 奶油盘卧圆滚滚小身子 */}
            <mesh geometry={coilGeo}>
              <meshStandardMaterial
                color={snake.bodyColor}
                roughness={0.32}
                metalness={0.08}
                emissive={snake.bodyColor}
                emissiveIntensity={0.08}
                envMapIntensity={1.0}
              />
            </mesh>

            {/* 身上的糖珠花纹 */}
            {bellyDots.map((pos, dIdx) => (
              <mesh key={dIdx} position={[pos.x, pos.y + 0.085, pos.z]}>
                <sphereGeometry args={[0.032, 10, 10]} />
                <meshStandardMaterial color={snake.dotColor} metalness={0.45} roughness={0.25} />
              </mesh>
            ))}

            {/* 软萌圆球小尾尖 */}
            <mesh position={[0.14, 0.11, -0.34]}>
              <sphereGeometry args={[0.08, 12, 12]} />
              <meshStandardMaterial color={snake.headColor} roughness={0.3} />
            </mesh>

            {/* Q 版圆润小脑袋 + 星星大眼 + 腮红 + 吐小粉舌 + 专属可爱配饰 */}
            <group ref={(el) => { headRefs.current[idx] = el; }} position={[0.02, 0.62, 0.11]}>
              {/* 圆鼓鼓小脑袋 */}
              <mesh scale={[0.25, 0.21, 0.23]}>
                <sphereGeometry args={[1, 20, 18]} />
                <meshStandardMaterial
                  color={snake.headColor}
                  roughness={0.28}
                  metalness={0.06}
                  emissive={snake.headColor}
                  emissiveIntensity={0.08}
                />
              </mesh>

              {/* 奶白软乎乎小脸蛋 */}
              <mesh position={[0, -0.055, 0.125]} scale={[0.165, 0.105, 0.12]}>
                <sphereGeometry args={[1, 14, 14]} />
                <meshStandardMaterial color="#fff7f0" roughness={0.36} />
              </mesh>

              {/* 亮晶晶双高光大眼睛（左眼） */}
              <mesh position={[-0.098, 0.038, 0.18]}>
                <sphereGeometry args={[0.052, 14, 14]} />
                <meshStandardMaterial color="#1b0e22" roughness={0.08} metalness={0.18} />
              </mesh>
              <mesh position={[-0.084, 0.058, 0.223]}>
                <sphereGeometry args={[0.019, 10, 10]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>
              <mesh position={[-0.11, 0.022, 0.221]}>
                <sphereGeometry args={[0.009, 8, 8]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>

              {/* 亮晶晶双高光大眼睛（右眼） */}
              <mesh position={[0.098, 0.038, 0.18]}>
                <sphereGeometry args={[0.052, 14, 14]} />
                <meshStandardMaterial color="#1b0e22" roughness={0.08} metalness={0.18} />
              </mesh>
              <mesh position={[0.112, 0.058, 0.223]}>
                <sphereGeometry args={[0.019, 10, 10]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>
              <mesh position={[0.086, 0.022, 0.221]}>
                <sphereGeometry args={[0.009, 8, 8]} />
                <meshBasicMaterial color="#ffffff" toneMapped={false} />
              </mesh>

              {/* 粉扑扑软萌腮红 */}
              <mesh position={[-0.162, -0.025, 0.138]} scale={[0.056, 0.034, 0.02]}>
                <sphereGeometry args={[1, 10, 10]} />
                <meshBasicMaterial color={snake.blushColor} transparent opacity={0.82} />
              </mesh>
              <mesh position={[0.162, -0.025, 0.138]} scale={[0.056, 0.034, 0.02]}>
                <sphereGeometry args={[1, 10, 10]} />
                <meshBasicMaterial color={snake.blushColor} transparent opacity={0.82} />
              </mesh>

              {/* 俏皮小粉舌尖（微笑表情感） */}
              <mesh position={[0, -0.082, 0.228]} rotation={[0.45, 0, 0]} scale={[0.028, 0.016, 0.042]}>
                <sphereGeometry args={[1, 10, 8]} />
                <meshBasicMaterial color="#ff5e8c" />
              </mesh>

              {/* 每只小萌蛇的专属可爱头饰 */}
              <CuteAccessory type={snake.accessory} />
            </group>
          </group>
        );
      })}
    </group>
  );
};

export default ZodiacSnake;
