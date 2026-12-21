import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_BASE_Y, CAKE_BASE_RADIUS } from '../constants';
import { getHaloGlowTexture } from '../lib/starTextures';

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aAngle;
  attribute float aRadius;
  attribute float aHeight;
  attribute float aSize;
  attribute float aPhase;
  attribute float aStrength;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float orbit = uTime * 0.14;
    float angle = aAngle + orbit * (1.75 - aRadius * 0.055) + aRadius * 0.09;
    float r = aRadius + 0.24 * sin(angle * 2.0 + aPhase);
    vec3 pos = vec3(cos(angle) * r, aHeight, sin(angle) * r);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = (0.64 + 0.36 * sin(uTime * 2.4 + aPhase)) * aStrength;
    float rings = 0.48 + 0.52 * pow(0.5 + 0.5 * cos(r * 1.15 - angle * 1.5), 2.0);
    float fade = clamp(1.0 - aRadius / 19.5, 0.12, 1.0);

    float dist = max(4.0, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (240.0 / dist), 1.0, 14.0);

    vColor = aColor;
    vAlpha = clamp(twinkle * rings * fade, 0.0, 0.92);
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float intensity = exp(-d * d * 18.0) + exp(-d * d * 6.0) * 0.45;
    gl_FragColor = vec4(vColor, intensity * vAlpha);
  }
`;

/**
 * 星尘托盘底座（复刻开场动画的 2200 颗旋转星尘、7 道香槟玫瑰光弧与暖金底光）
 */
const Ground: React.FC<{ lite?: boolean }> = ({ lite = false }) => {
  const { gl } = useThree();
  const arcRefs = useRef<(THREE.Mesh | null)[]>([]);
  const warmPoolRef = useRef<THREE.Mesh>(null);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  const dustCount = lite ? 700 : 2200;

  // 旋转星尘托盘几何体
  const dustGeo = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(dustCount * 3);
    const angles = new Float32Array(dustCount);
    const radii = new Float32Array(dustCount);
    const heights = new Float32Array(dustCount);
    const sizes = new Float32Array(dustCount);
    const phases = new Float32Array(dustCount);
    const strengths = new Float32Array(dustCount);
    const colors = new Float32Array(dustCount * 3);

    const palette = [
      new THREE.Color('#ffd08a'),
      new THREE.Color('#ff88b2'),
      new THREE.Color('#ffb8d0'),
      new THREE.Color('#ffe5ba'),
      new THREE.Color('#fff8ee'),
    ];

    for (let i = 0; i < dustCount; i++) {
      const r = 0.8 + 16.5 * Math.pow(Math.random(), 1.15);
      const a = Math.random() * Math.PI * 2;
      const h = -0.42 + Math.random() * 0.52 + Math.pow(Math.random(), 5) * 0.35;

      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = h;
      pos[i * 3 + 2] = Math.sin(a) * r;

      angles[i] = a;
      radii[i] = r;
      heights[i] = h;
      sizes[i] = 0.055 + Math.pow(Math.random(), 2.8) * 0.16;
      phases[i] = Math.random() * Math.PI * 2;
      strengths[i] = 0.16 + 0.56 * Math.random();

      const pick = Math.random();
      const c =
        pick < 0.36 ? palette[0] :
        pick < 0.60 ? palette[1] :
        pick < 0.80 ? palette[2] :
        pick < 0.94 ? palette[3] :
        palette[4];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geom.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geom.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aStrength', new THREE.BufferAttribute(strengths, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [dustCount]);

  useEffect(() => {
    return () => {
      dustGeo.dispose();
    };
  }, [dustGeo]);

  const dustMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERTEX_SHADER,
        fragmentShader: DUST_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      dustMat.dispose();
    };
  }, [dustMat]);

  // 7 道同心香槟金与玫瑰粉流光弧环
  const orbitalArcs = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const innerR = CAKE_BASE_RADIUS * 0.78 + i * 0.92;
      const thickness = Math.max(0.018, 0.036 - i * 0.0025);
      const arcLen = 1.05 + i * 0.14;
      const color = i % 2 === 0 ? '#ffd699' : '#ff94ba';
      const opacity = (i % 2 === 0 ? 0.34 : 0.28) / (1 + i * 0.25);
      const speed = 0.22 * (1.7 - i * 0.14);
      const initialRot = i * 1.68;
      const yOffset = -i * 0.04;
      return { innerR, outerR: innerR + thickness, arcLen, color, opacity, speed, initialRot, yOffset };
    });
  }, []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uPixelRatio.value = gl.getPixelRatio();

    for (let i = 0; i < orbitalArcs.length; i++) {
      const mesh = arcRefs.current[i];
      if (!mesh) continue;
      mesh.rotation.z = orbitalArcs[i].initialRot + t * orbitalArcs[i].speed;
    }

    if (warmPoolRef.current) {
      const mat = warmPoolRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.44 + Math.sin(t * 1.25) * 0.06;
    }
  });

  return (
    <group position={[0, CAKE_BASE_Y - 0.12, 0]}>
      {/* 蛋糕正下方温暖香槟琥珀光晕（复刻开场底座暖金余晖） */}
      <mesh ref={warmPoolRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[CAKE_BASE_RADIUS * 3.1, CAKE_BASE_RADIUS * 3.1]} />
        <meshBasicMaterial
          map={haloTex}
          color="#ffb970"
          transparent
          opacity={0.44}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 外圈淡淡玫瑰紫星云铺底 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]}>
        <planeGeometry args={[CAKE_BASE_RADIUS * 5.2, CAKE_BASE_RADIUS * 5.2]} />
        <meshBasicMaterial
          map={haloTex}
          color="#c86b9e"
          transparent
          opacity={0.18}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 极细香槟金星环微光托边（轻盈托住底层蛋糕） */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <torusGeometry args={[CAKE_BASE_RADIUS + 0.32, 0.024, 10, 96]} />
        <meshBasicMaterial
          color="#ffe0ad"
          transparent
          opacity={0.42}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 7 道旋转的香槟金与玫瑰粉星轨光弧 */}
      {orbitalArcs.map((arc, i) => (
        <mesh
          key={i}
          ref={(el) => { arcRefs.current[i] = el; }}
          rotation={[-Math.PI / 2, 0, arc.initialRot]}
          position={[0, arc.yOffset, 0]}
        >
          <ringGeometry args={[arc.innerR, arc.outerR, 64, 1, 0, arc.arcLen]} />
          <meshBasicMaterial
            color={arc.color}
            transparent
            opacity={arc.opacity}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* 旋转星尘托盘 */}
      <points geometry={dustGeo} material={dustMat} frustumCulled={false} />
    </group>
  );
};

export default Ground;
