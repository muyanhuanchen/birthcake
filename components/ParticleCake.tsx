import React, { useMemo, useRef, useLayoutEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import {
  CAKE_TIERS,
  CAKE_TOP_Y,
  CANDLE_SPECS,
  PARTICLE_SIZE,
  COLOR_PALETTE,
} from '../constants';
import { getDigitCandleSpec, DIGIT_TUBE_RADIUS } from '../lib/digitGeometry';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData?: HandData;
  count: number;
  color1: string;
  color2: string;
  age?: number;
  candlesLit: boolean;
  blowStrength: number; // 0..1 麦克风实时气流强度
  blowProgress: number; // 0..1 累计吹灭进度（用于渐次熄灭）
  wishTrigger: number;
  onToggleCandles: () => void;
}

const WISH_SPARK_COUNT = 150;

const ParticleCake: React.FC<Props> = ({
  mode,
  audioData,
  handData,
  count,
  color1,
  color2,
  age,
  candlesLit,
  blowStrength,
  blowProgress,
  wishTrigger,
  onToggleCandles,
}) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const candleGroupRef = useRef<THREE.Group>(null);
  const flameRefs = useRef<(THREE.Group | null)[]>([]);
  const lightRef = useRef<THREE.PointLight>(null);
  const wishMeshRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  // 3D 数字蜡烛布局（当设置了岁数 1-999 时自动启用）
  const digitCandles = useMemo(() => {
    if (!age || age < 1 || age > 999) return null;
    const chars = String(Math.round(age)).split('');
    const scale = chars.length >= 3 ? 0.84 : 1.05;
    const gap = 0.22;
    const specs = chars.map((ch) => ({ ch, spec: getDigitCandleSpec(ch) }));
    const totalW =
      specs.reduce((sum, item) => sum + item.spec.width * scale, 0) +
      gap * (specs.length - 1);

    let cursorX = -totalW / 2;
    return specs.map((item) => {
      const w = item.spec.width * scale;
      const centerX = cursorX + w / 2;
      cursorX += w + gap;
      return {
        ch: item.ch,
        spec: item.spec,
        offsetX: centerX,
        scale,
      };
    });
  }, [age]);

  // 统一提取当前顶部所有蜡烛的烛芯世界局部坐标（供许愿星光与吹气计算共享）
  const activeWicks = useMemo(() => {
    if (digitCandles) {
      return digitCandles.map((d) => ({
        x: d.offsetX + d.spec.wickPos.x * d.scale,
        y: CAKE_TOP_Y + 0.64 + d.spec.wickPos.y * d.scale,
        z: 0,
      }));
    }
    return CANDLE_SPECS.map((c) => ({
      x: c.x,
      y: CAKE_TOP_Y + c.height + 0.25,
      z: c.z,
    }));
  }, [digitCandles]);

  // 三层生日蛋糕粒子坐标（蛋糕形态 / 漂浮形态 / 扩散向量 / 颜色与闪烁参数）
  const positions = useMemo(() => {
    const cake = new Float32Array(count * 3);
    const random = new Float32Array(count * 3);
    const explosion = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const twinklePhase = new Float32Array(count);
    const twinkleSpeed = new Float32Array(count);

    const primaryColor = new THREE.Color(color1);
    const secondaryColor = new THREE.Color(color2);
    const creamColor = new THREE.Color(COLOR_PALETTE.accent);
    const roseColor = new THREE.Color(COLOR_PALETTE.rose);

    const tierCuts: number[] = [];
    let acc = 0;
    for (const tier of CAKE_TIERS) {
      acc += tier.weight;
      tierCuts.push(acc);
    }

    for (let i = 0; i < count; i++) {
      const tierPick = Math.random();
      let tierIdx = CAKE_TIERS.length - 1;
      for (let t = 0; t < tierCuts.length; t++) {
        if (tierPick <= tierCuts[t]) {
          tierIdx = t;
          break;
        }
      }
      const tier = CAKE_TIERS[tierIdx];
      const tierHeight = tier.yTop - tier.yBottom;
      const angle = Math.random() * Math.PI * 2;
      const feature = Math.random();

      let x = 0;
      let y = 0;
      let z = 0;
      let isFrosting = false;

      if (feature < 0.46) {
        const r = tier.radius * (0.94 + Math.random() * 0.08);
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = tier.yBottom + Math.random() * tierHeight;
      } else if (feature < 0.70) {
        const r = tier.radius * Math.sqrt(Math.random());
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = tier.yTop + (Math.random() - 0.5) * 0.14;
        isFrosting = true;
      } else if (feature < 0.87) {
        const lobes = tierIdx === 0 ? 14 : tierIdx === 1 ? 10 : 7;
        const dripDepth = 0.28 + 0.52 * Math.pow(0.5 + 0.5 * Math.sin(angle * lobes + tierIdx), 1.8);
        const r = tier.radius * (1.01 + Math.random() * 0.045);
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = tier.yTop - Math.random() * dripDepth;
        isFrosting = true;
      } else {
        const r = tier.radius * Math.sqrt(Math.random()) * 0.88;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = tier.yBottom + Math.random() * tierHeight;
      }

      cake[i * 3] = x;
      cake[i * 3 + 1] = y;
      cake[i * 3 + 2] = z;

      random[i * 3] = (Math.random() - 0.5) * 24;
      random[i * 3 + 1] = (Math.random() - 0.5) * 18;
      random[i * 3 + 2] = (Math.random() - 0.5) * 20;

      const ex = (Math.random() - 0.5) * 2;
      const ey = (Math.random() - 0.5) * 2;
      const ez = (Math.random() - 0.5) * 2;
      const len = Math.hypot(ex, ey, ez) || 1;
      explosion[i * 3] = ex / len;
      explosion[i * 3 + 1] = ey / len;
      explosion[i * 3 + 2] = ez / len;

      const pick = Math.random();
      let chosen: THREE.Color;
      if (isFrosting) {
        chosen =
          pick < 0.55 ? creamColor :
          pick < 0.80 ? roseColor :
          pick < 0.93 ? primaryColor :
          secondaryColor;
      } else {
        chosen =
          pick < 0.52 ? primaryColor :
          pick < 0.78 ? secondaryColor :
          pick < 0.91 ? creamColor :
          roseColor;
      }

      const boost = isFrosting ? 1.06 : 1.15;
      colors[i * 3] = chosen.r * boost;
      colors[i * 3 + 1] = chosen.g * boost;
      colors[i * 3 + 2] = chosen.b * boost;

      twinklePhase[i] = Math.random() * Math.PI * 2;
      twinkleSpeed[i] = 0.7 + Math.random() * 2.2;
    }

    return { cake, random, explosion, colors, twinklePhase, twinkleSpeed };
  }, [count, color1, color2]);

  // 吹灭蜡烛后的许愿星光与袅袅星尘粒子数据（绑定到当前蜡烛的烛芯位置）
  const wishParticles = useMemo(() => {
    return Array.from({ length: WISH_SPARK_COUNT }, (_, i) => {
      const wick = activeWicks[i % activeWicks.length];
      const angle = Math.random() * Math.PI * 2;
      const isSmoke = i % 5 === 0;
      return {
        originX: wick.x + (Math.random() - 0.5) * 0.14,
        originY: wick.y,
        originZ: wick.z + (Math.random() - 0.5) * 0.14,
        speedY: isSmoke ? 1.4 + Math.random() * 1.1 : 2.1 + Math.random() * 2.8,
        swirlRadius: isSmoke ? 0.25 + Math.random() * 0.6 : 0.6 + Math.random() * 2.4,
        swirlSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 2.0),
        angle,
        delay: Math.random() * 0.55,
        life: 2.6 + Math.random() * 2.0,
        size: isSmoke ? 0.11 + Math.random() * 0.08 : 0.055 + Math.random() * 0.075,
        isSmoke,
      };
    });
  }, [activeWicks]);

  const wishAgeRef = useRef(999);
  const lastWishTriggerRef = useRef(wishTrigger);
  const flameLevelsRef = useRef<number[]>([]);

  useLayoutEffect(() => {
    if (!wishMeshRef.current) return;
    const gold = new THREE.Color('#ffe0a3').multiplyScalar(1.6);
    const pink = new THREE.Color('#ff8fb8').multiplyScalar(1.5);
    const cream = new THREE.Color('#fff7ee').multiplyScalar(1.3);
    const smoke = new THREE.Color('#d6c6e8').multiplyScalar(0.85);
    wishParticles.forEach((p, i) => {
      const c = p.isSmoke ? smoke : i % 3 === 0 ? pink : i % 3 === 1 ? gold : cream;
      wishMeshRef.current!.setColorAt(i, c);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      wishMeshRef.current!.setMatrixAt(i, dummy.matrix);
    });
    if (wishMeshRef.current.instanceColor) wishMeshRef.current.instanceColor.needsUpdate = true;
    wishMeshRef.current.instanceMatrix.needsUpdate = true;
  }, [wishParticles, dummy]);

  const currentPositions = useRef(new Float32Array(positions.cake));

  useLayoutEffect(() => {
    currentPositions.current = new Float32Array(positions.cake);
  }, [count, positions]);

  useLayoutEffect(() => {
    if (meshRef.current) {
      const col = new THREE.Color();
      for (let i = 0; i < count; i++) {
        col.setRGB(positions.colors[i * 3], positions.colors[i * 3 + 1], positions.colors[i * 3 + 2]);
        meshRef.current.setColorAt(i, col);
      }
      meshRef.current.instanceColor!.needsUpdate = true;
    }
  }, [positions, count]);

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;

    if (wishTrigger !== lastWishTriggerRef.current) {
      lastWishTriggerRef.current = wishTrigger;
      wishAgeRef.current = 0;
    }
    if (wishAgeRef.current < 10) {
      wishAgeRef.current += dt;
    }

    const totalCandles = activeWicks.length;
    let avgFlame = 0;

    // 逐根更新火焰：支持麦克风吹气时的风力弯曲、剧烈闪烁与渐次熄灭
    for (let idx = 0; idx < totalCandles; idx++) {
      const flame = flameRefs.current[idx];
      if (!flame) continue;

      const prevLevel = flameLevelsRef.current[idx] ?? (candlesLit ? 1 : 0);
      // 渐次吹灭阈值：靠近外侧的蜡烛先灭，最后 1 根在 progress 接近 1 时灭
      const snuffThreshold = ((idx + 1) / totalCandles) * 0.92;
      const isThisLit = candlesLit && blowProgress < snuffThreshold;
      const target = isThisLit ? 1 : 0;
      const level = THREE.MathUtils.lerp(prevLevel, target, dt * (isThisLit ? 7 : 12));
      flameLevelsRef.current[idx] = level;
      avgFlame += level;

      if (level < 0.01) {
        flame.scale.setScalar(0.0001);
        continue;
      }

      const wind = blowStrength;
      const flutterFreq = 6.5 + wind * 26;
      const swayX = Math.sin(t * flutterFreq + idx * 1.7) * (0.14 + wind * 0.42) + wind * 0.62;
      const swayZ = Math.cos(t * (5.2 + wind * 20) + idx * 2.1) * (0.12 + wind * 0.35) - wind * 0.32;
      const stretchY = (1 + Math.sin(t * (11 + wind * 24) + idx * 1.3) * (0.12 + wind * 0.25) + beat * 0.35) * (1 - wind * 0.22);
      const widthS = (1 + Math.cos(t * 8 + idx) * 0.06 + beat * 0.12) * (1 + wind * 0.18);

      flame.rotation.set(swayZ, 0, swayX);
      flame.scale.set(widthS * level, stretchY * level, widthS * level);
    }

    avgFlame = totalCandles > 0 ? avgFlame / totalCandles : 0;

    if (lightRef.current) {
      const flicker = Math.sin(t * (9.5 + blowStrength * 20)) * (0.5 + blowStrength * 1.4) + Math.cos(t * 15.2) * 0.35;
      const wishFlash = wishAgeRef.current < 1.8 ? Math.sin((wishAgeRef.current / 1.8) * Math.PI) * 9 : 0;
      lightRef.current.intensity = (6.5 + beat * 9 + flicker) * avgFlame + 0.9 + wishFlash;
    }

    const isShattering = handData?.gesture === Gesture.OPEN || handData?.gesture === Gesture.PINCH;
    if (candleGroupRef.current) {
      const targetCandleY = isShattering ? 2.4 : mode === AppMode.FLOAT ? 1.5 + Math.sin(t * 1.4) * 0.35 : 0;
      candleGroupRef.current.position.y = THREE.MathUtils.lerp(candleGroupRef.current.position.y, targetCandleY, dt * 3);
    }

    if (wishMeshRef.current && wishAgeRef.current < 6) {
      const age = wishAgeRef.current;
      for (let i = 0; i < WISH_SPARK_COUNT; i++) {
        const p = wishParticles[i];
        const localT = age - p.delay;
        if (localT <= 0 || localT >= p.life) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          wishMeshRef.current.setMatrixAt(i, dummy.matrix);
          continue;
        }
        const progress = localT / p.life;
        const spread = Math.sin(progress * Math.PI * 0.75);
        const theta = p.angle + localT * p.swirlSpeed;
        const r = p.swirlRadius * spread;
        const x = p.originX + Math.cos(theta) * r;
        const y = p.originY + localT * p.speedY;
        const z = p.originZ + Math.sin(theta) * r;
        const fade = Math.sin(progress * Math.PI);
        const twinkle = p.isSmoke ? 1 : 0.65 + 0.35 * Math.sin(t * 14 + i);
        dummy.position.set(x, y, z);
        dummy.scale.setScalar(p.size * fade * twinkle * (1 + progress * 0.5));
        dummy.updateMatrix();
        wishMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      wishMeshRef.current.instanceMatrix.needsUpdate = true;
    }

    const diffusionCoef = 10;
    const speed = isShattering ? 4 * dt : 2.2 * dt;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      const iy = i * 3 + 1;
      const iz = i * 3 + 2;

      let targetX = mode === AppMode.CAKE ? positions.cake[ix] : positions.random[ix];
      let targetY = mode === AppMode.CAKE ? positions.cake[iy] : positions.random[iy];
      let targetZ = mode === AppMode.CAKE ? positions.cake[iz] : positions.random[iz];

      if (isShattering) {
        const explosionScale = 1.0 + beat * 0.5;
        targetX += positions.explosion[ix] * diffusionCoef * explosionScale;
        targetY += positions.explosion[iy] * diffusionCoef * explosionScale;
        targetZ += positions.explosion[iz] * diffusionCoef * explosionScale;
      }

      currentPositions.current[ix] += (targetX - currentPositions.current[ix]) * speed;
      currentPositions.current[iy] += (targetY - currentPositions.current[iy]) * speed;
      currentPositions.current[iz] += (targetZ - currentPositions.current[iz]) * speed;

      dummy.position.set(
        currentPositions.current[ix],
        currentPositions.current[iy],
        currentPositions.current[iz]
      );

      if (mode === AppMode.FLOAT && !isShattering) {
        dummy.position.y += Math.sin(t + i) * 0.025;
        dummy.position.x += Math.cos(t * 0.5 + i) * 0.025;
      }

      const tw = 0.74 + 0.26 * Math.sin(t * positions.twinkleSpeed[i] + positions.twinklePhase[i]);
      const beatBoost = mode === AppMode.CAKE && i % 10 === 0 ? 1 + beat * 2.1 : 1 + beat * 0.55;
      const particleScale = PARTICLE_SIZE * tw * beatBoost;
      dummy.scale.setScalar(particleScale);

      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  // 切换经典蜡烛 / 数字蜡烛时清空旧 ref 引用，防止残留索引
  flameRefs.current.length = activeWicks.length;

  return (
    <group>
      {/* 顶部烛光暖色点光源 */}
      <pointLight
        ref={lightRef}
        position={[0, CAKE_TOP_Y + 3.2, 0]}
        distance={26}
        decay={2}
        color="#ffcf8c"
      />

      {/* 顶部蜡烛组：填了岁数则显示 3D 香槟金数字蜡烛，否则显示 7 根经典生日蜡烛 */}
      <group
        ref={candleGroupRef}
        onClick={(e) => {
          e.stopPropagation();
          onToggleCandles();
        }}
        onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { document.body.style.cursor = 'auto'; }}
      >
        {digitCandles ? (
          digitCandles.map((d, idx) => (
            <group key={`digit-${idx}-${d.ch}`} position={[d.offsetX, CAKE_TOP_Y, 0]}>
              {/* 金色底座插针（抬高至顶层奶油装饰之上，让数字完整醒目） */}
              <mesh position={[d.spec.pinX * d.scale, 0.38, 0]}>
                <cylinderGeometry args={[0.045, 0.035, 0.78, 12]} />
                <meshStandardMaterial color="#f5d18c" metalness={0.95} roughness={0.16} />
              </mesh>
              <mesh position={[d.spec.pinX * d.scale, 0.05, 0]}>
                <cylinderGeometry args={[0.16, 0.19, 0.1, 18]} />
                <meshStandardMaterial color="#f0be64" metalness={0.92} roughness={0.2} />
              </mesh>

              {/* 立体香槟金数字主体 */}
              <group position={[0, 0.62, 0]} scale={[d.scale, d.scale, d.scale]}>
                {d.spec.strokes.map((stroke, sIdx) => (
                  <group key={sIdx}>
                    <mesh geometry={stroke.geometry}>
                      <meshStandardMaterial
                        color="#ffd791"
                        emissive="#ff9c6e"
                        emissiveIntensity={candlesLit ? 0.22 : 0.08}
                        metalness={0.88}
                        roughness={0.16}
                        envMapIntensity={1.9}
                      />
                    </mesh>
                    {stroke.caps.map((cap, cIdx) => (
                      <mesh key={cIdx} position={[cap.x, cap.y, cap.z]}>
                        <sphereGeometry args={[DIGIT_TUBE_RADIUS, 12, 12]} />
                        <meshStandardMaterial
                          color="#ffd791"
                          emissive="#ff9c6e"
                          emissiveIntensity={candlesLit ? 0.22 : 0.08}
                          metalness={0.88}
                          roughness={0.16}
                          envMapIntensity={1.9}
                        />
                      </mesh>
                    ))}
                  </group>
                ))}

                {/* 烛芯 */}
                <mesh position={[d.spec.wickPos.x, d.spec.wickPos.y + 0.04, 0]}>
                  <cylinderGeometry args={[0.016, 0.018, 0.18, 8]} />
                  <meshStandardMaterial color="#2b1e1a" roughness={0.9} />
                </mesh>

                {/* 数字顶端火焰 */}
                <group
                  ref={(el) => { flameRefs.current[idx] = el; }}
                  position={[d.spec.wickPos.x, d.spec.wickPos.y + 0.16, 0]}
                >
                  <mesh position={[0, 0.16, 0]} scale={[0.145, 0.31, 0.145]}>
                    <sphereGeometry args={[1, 12, 12]} />
                    <meshBasicMaterial color="#ff9d42" transparent opacity={0.88} toneMapped={false} />
                  </mesh>
                  <mesh position={[0, 0.11, 0]} scale={[0.075, 0.18, 0.075]}>
                    <sphereGeometry args={[1, 10, 10]} />
                    <meshBasicMaterial color="#fff9e6" toneMapped={false} />
                  </mesh>
                </group>
              </group>
            </group>
          ))
        ) : (
          CANDLE_SPECS.map((c, idx) => {
            const baseY = CAKE_TOP_Y;
            const bodyCenterY = baseY + c.height / 2;
            const topY = baseY + c.height;
            return (
              <group key={`classic-${idx}`} position={[c.x, 0, c.z]}>
                <mesh position={[0, baseY + 0.06, 0]}>
                  <cylinderGeometry args={[0.16, 0.19, 0.12, 16]} />
                  <meshStandardMaterial color="#f2c46d" metalness={0.9} roughness={0.2} />
                </mesh>
                <mesh position={[0, bodyCenterY, 0]}>
                  <cylinderGeometry args={[0.105, 0.115, c.height, 16]} />
                  <meshStandardMaterial
                    color={c.color}
                    roughness={0.35}
                    metalness={0.08}
                    emissive={c.stripe}
                    emissiveIntensity={candlesLit ? 0.12 : 0.03}
                  />
                </mesh>
                <mesh position={[0, baseY + c.height * 0.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.115, 0.018, 8, 18]} />
                  <meshStandardMaterial color={c.stripe} metalness={0.75} roughness={0.25} />
                </mesh>
                <mesh position={[0, baseY + c.height * 0.7, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.11, 0.018, 8, 18]} />
                  <meshStandardMaterial color={c.stripe} metalness={0.75} roughness={0.25} />
                </mesh>
                <mesh position={[0, topY + 0.09, 0]}>
                  <cylinderGeometry args={[0.014, 0.016, 0.18, 8]} />
                  <meshStandardMaterial color="#2b1e1a" roughness={0.9} />
                </mesh>
                <group
                  ref={(el) => { flameRefs.current[idx] = el; }}
                  position={[0, topY + 0.22, 0]}
                >
                  <mesh position={[0, 0.14, 0]} scale={[0.13, 0.28, 0.13]}>
                    <sphereGeometry args={[1, 12, 12]} />
                    <meshBasicMaterial color="#ff9d42" transparent opacity={0.85} toneMapped={false} />
                  </mesh>
                  <mesh position={[0, 0.1, 0]} scale={[0.07, 0.17, 0.07]}>
                    <sphereGeometry args={[1, 10, 10]} />
                    <meshBasicMaterial color="#fff9e6" toneMapped={false} />
                  </mesh>
                </group>
              </group>
            );
          })
        )}
      </group>

      {/* 吹灭蜡烛后的许愿星光与星尘粒子 */}
      <instancedMesh ref={wishMeshRef} args={[undefined, undefined, WISH_SPARK_COUNT]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.9} />
      </instancedMesh>

      {/* 三层蛋糕主星光粒子 */}
      <instancedMesh key={count} ref={meshRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial toneMapped={false} transparent opacity={0.92} />
      </instancedMesh>
    </group>
  );
};

export default ParticleCake;
