import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_BASE_Y, CAKE_BASE_RADIUS } from '../constants';
import { getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  lite?: boolean;
  /** 开场星河展开进度 ref（0..1；互动常态恒为 1） */
  revealRef?: React.MutableRefObject<number>;
}

const GALAXY_VERTEX_SHADER = /* glsl */ `
  attribute float aAngle;
  attribute float aRadius;
  attribute float aHeight;
  attribute float aSize;
  attribute float aPhase;
  attribute float aStrength;
  attribute float aIsRing;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReveal;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsRing;

  void main() {
    // 差速旋转：内圈更快、外圈优雅慢旋，形成真实双旋臂漩涡动势
    float speed = aIsRing > 0.5 ? 0.34 : (0.19 / (0.38 + aRadius * 0.085));
    float angle = aAngle + uTime * speed;

    // 开场星河展开：从紧缩微光核心迅速铺展成宏大双旋星系
    float radialExpand = mix(0.24, 1.0, smoothstep(0.0, 1.0, uReveal));
    float r = aRadius * radialExpand;
    float swirlTwist = (1.0 - radialExpand) * 2.8;
    float finalAngle = angle + swirlTwist;

    // 轻微波浪起伏（让星海有立体星云厚度）
    float wave = aIsRing > 0.5
      ? sin(finalAngle * 4.0 + uTime * 1.4 + aPhase) * 0.05
      : sin(r * 0.45 - uTime * 0.7 + aPhase) * 0.085;

    vec3 pos = vec3(cos(finalAngle) * r, aHeight + wave, sin(finalAngle) * r);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.64 + 0.36 * sin(uTime * (aIsRing > 0.5 ? 3.8 : 2.5) + aPhase);
    float glint = pow(max(0.0, sin(uTime * 1.9 + aPhase * 1.7)), 10.0);
    float edgeFade = aIsRing > 0.5 ? 1.0 : clamp(1.0 - smoothstep(17.5, 27.5, aRadius), 0.14, 1.0);

    // 00:00 开场远景时保留微弱蓝金旋涡隐现，爆发后瞬间提亮
    float revealAlpha = aIsRing > 0.5
      ? smoothstep(0.18, 0.72, uReveal)
      : mix(0.22, 1.0, smoothstep(0.0, 0.85, uReveal));

    float dist = max(4.5, -mvPosition.z);
    float sizeScale = aSize * uPixelRatio * (265.0 / dist) * (0.9 + twinkle * 0.22 + glint * 0.55);
    gl_PointSize = clamp(sizeScale, 1.1, aIsRing > 0.5 ? 18.0 : 15.0);

    vColor = aColor * (1.0 + glint * 0.55 + (aIsRing > 0.5 ? 0.35 : 0.0));
    vAlpha = clamp(aStrength * twinkle * edgeFade * revealAlpha, 0.0, 1.0);
    vIsRing = aIsRing;
  }
`;

const GALAXY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsRing;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 24.0);
    float halo = exp(-d * d * 6.2) * (vIsRing > 0.5 ? 0.68 : 0.48);
    vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), core * (vIsRing > 0.5 ? 0.65 : 0.38));

    gl_FragColor = vec4(col, (core + halo) * vAlpha);
  }
`;

const HALO_RING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r > 1.0) discard;

    // 中央高亮白金能量环（精准托在底层蛋糕外缘，对应视频 00:03 & 00:15–00:19 的刺眼白金光环）
    float ringRadius = 0.52;
    float distToRing = abs(r - ringRadius);
    float sharpCore = exp(-pow(distToRing / 0.055, 2.0));
    float softBloom = exp(-pow(distToRing / 0.16, 2.0)) * 0.52;
    float innerWash = exp(-pow(r / 0.42, 2.0)) * 0.24;

    float angle = atan(p.y, p.x);
    float shimmer = 0.88 + 0.12 * sin(angle * 3.0 - uTime * 1.6) * cos(angle * 2.0 + uTime * 1.1);

    vec3 ringCol = mix(vec3(0.68, 0.88, 1.0), vec3(1.0, 0.96, 0.86), sharpCore * 0.72 + 0.22);
    vec3 centerCol = vec3(1.0, 0.82, 0.58);
    vec3 finalCol = ringCol * (sharpCore * 1.35 + softBloom) + centerCol * innerWash;

    float alpha = (sharpCore * 0.86 + softBloom * 0.55 + innerWash) * shimmer * smoothstep(0.15, 0.75, uReveal);
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.95));
  }
`;

/**
 * 鎏金星河 · 双旋臂星系漩涡底座
 * 复刻视频 00:03 & 00:10–00:19：蓝金双旋星系 + 蛋糕底座中央高亮白金光环 + 柔和星轨弧光
 */
const Ground: React.FC<Props> = ({ lite = false, revealRef }) => {
  const { gl } = useThree();
  const arcRefs = useRef<(THREE.Mesh | null)[]>([]);
  const warmPoolRef = useRef<THREE.Mesh>(null);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  const galaxyCount = lite ? 3400 : 11500;
  const ringHaloRadius = CAKE_BASE_RADIUS + 0.65;

  const galaxyGeo = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(galaxyCount * 3);
    const angles = new Float32Array(galaxyCount);
    const radii = new Float32Array(galaxyCount);
    const heights = new Float32Array(galaxyCount);
    const sizes = new Float32Array(galaxyCount);
    const phases = new Float32Array(galaxyCount);
    const strengths = new Float32Array(galaxyCount);
    const isRingArr = new Float32Array(galaxyCount);
    const colors = new Float32Array(galaxyCount * 3);

    // 蓝金双旋调色板（精确呼应视频蓝金星河，同时融入微暖香槟玫瑰过渡）
    const blueDeep = new THREE.Color('#4ca8ff');
    const blueCyan = new THREE.Color('#84daff');
    const iceWhite = new THREE.Color('#e6f6ff');
    const goldRich = new THREE.Color('#ffd076');
    const goldCream = new THREE.Color('#ffe8b6');
    const warmWhite = new THREE.Color('#fffaf0');
    const roseAccent = new THREE.Color('#ffaccb');

    const ringParticleCount = Math.floor(galaxyCount * 0.24);
    const armParticleCount = Math.floor(galaxyCount * 0.62);

    const tmp = new THREE.Color();

    for (let i = 0; i < galaxyCount; i++) {
      let r = 0;
      let a = 0;
      let h = 0;
      let size = 0.1;
      let strength = 0.7;
      let isRing = 0;

      if (i < ringParticleCount) {
        // 1. 中央高亮白金光环粒子带（紧贴蛋糕底座外沿）
        isRing = 1;
        const gaussian = (Math.random() + Math.random() + Math.random() - 1.5) * 0.75;
        r = ringHaloRadius + gaussian * 0.95;
        a = Math.random() * Math.PI * 2;
        h = (Math.random() - 0.5) * 0.26;
        size = 0.085 + Math.pow(Math.random(), 2.2) * 0.2;
        strength = 0.55 + Math.random() * 0.45;

        const pick = Math.random();
        if (pick < 0.52) tmp.copy(warmWhite);
        else if (pick < 0.78) tmp.copy(goldCream);
        else if (pick < 0.94) tmp.copy(iceWhite);
        else tmp.copy(roseAccent);
      } else if (i < ringParticleCount + armParticleCount) {
        // 2. 蓝金双旋臂星系主涡流（2 条主旋臂 + 柔和太极式内旋交织）
        const armIdx = i % 2; // 0 = 鎏金主旋臂, 1 = 星河冰蓝主旋臂
        const t = Math.pow(Math.random(), 0.86);
        r = 1.15 + t * 23.8;
        // 对数感螺旋缠绕角
        const spiralAngle = armIdx * Math.PI + Math.pow(r, 0.74) * 0.54;
        // 越往外旋臂越宽阔舒展
        const armSpread = (Math.random() + Math.random() - 1.0) * (0.48 + t * 0.78);
        a = spiralAngle + armSpread;
        h = -0.34 + (Math.random() - 0.5) * (0.34 + (1 - t) * 0.36);
        size = 0.068 + Math.pow(Math.random(), 2.4) * 0.19;
        strength = (0.36 + 0.62 * Math.random()) * (1.0 - Math.abs(armSpread) * 0.35);

        if (armIdx === 0) {
          // 鎏金旋臂（内暖白金 → 外琥珀金，点缀少量粉金）
          const mixFactor = Math.random();
          if (mixFactor < 0.12 && r < 11) {
            tmp.copy(roseAccent).lerp(goldCream, 0.35);
          } else {
            tmp.copy(goldCream).lerp(goldRich, t * 0.75 + mixFactor * 0.25);
          }
          if (Math.random() < 0.14) tmp.lerp(warmWhite, 0.65);
        } else {
          // 星河蓝旋臂（内冰白青 → 外深星蓝）
          tmp.copy(blueCyan).lerp(blueDeep, t * 0.7 + Math.random() * 0.3);
          if (Math.random() < 0.18) tmp.lerp(iceWhite, 0.65);
        }
      } else {
        // 3. 外围广阔星海弥散尘埃（把星河铺满整个全景地平线）
        const t = Math.pow(Math.random(), 0.72);
        r = 2.4 + t * 25.0;
        a = Math.random() * Math.PI * 2;
        h = -0.52 + (Math.random() - 0.5) * 0.95;
        size = 0.055 + Math.pow(Math.random(), 2.6) * 0.15;
        strength = 0.22 + 0.44 * Math.random();

        const pick = Math.random();
        if (pick < 0.44) tmp.copy(goldRich).lerp(goldCream, Math.random());
        else if (pick < 0.84) tmp.copy(blueDeep).lerp(blueCyan, Math.random());
        else if (pick < 0.94) tmp.copy(warmWhite);
        else tmp.copy(roseAccent);
      }

      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = h;
      pos[i * 3 + 2] = Math.sin(a) * r;

      angles[i] = a;
      radii[i] = r;
      heights[i] = h;
      sizes[i] = size;
      phases[i] = Math.random() * Math.PI * 2;
      strengths[i] = strength;
      isRingArr[i] = isRing;

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geom.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geom.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aStrength', new THREE.BufferAttribute(strengths, 1));
    geom.setAttribute('aIsRing', new THREE.BufferAttribute(isRingArr, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [galaxyCount, ringHaloRadius]);

  const galaxyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GALAXY_VERTEX_SHADER,
        fragmentShader: GALAXY_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uReveal: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    []
  );

  const haloRingMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HALO_RING_VERTEX_SHADER,
        fragmentShader: HALO_RING_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    []
  );

  useEffect(() => {
    return () => {
      galaxyGeo.dispose();
      galaxyMat.dispose();
      haloRingMat.dispose();
    };
  }, [galaxyGeo, galaxyMat, haloRingMat]);

  // 7 道旋转星轨流光弧（香槟金 + 星河蓝 + 玫瑰粉交错）
  const orbitalArcs = useMemo(() => {
    const arcColors = ['#ffe0a3', '#8ed8ff', '#ff9ec2'];
    return Array.from({ length: 7 }, (_, i) => {
      const innerR = CAKE_BASE_RADIUS * 0.86 + i * 1.18;
      const thickness = Math.max(0.018, 0.038 - i * 0.0025);
      const arcLen = 1.15 + i * 0.16;
      const color = arcColors[i % arcColors.length];
      const opacity = (i % 2 === 0 ? 0.3 : 0.24) / (1 + i * 0.24);
      const speed = 0.2 * (1.7 - i * 0.14);
      const initialRot = i * 1.68;
      const yOffset = -i * 0.035;
      return { innerR, outerR: innerR + thickness, arcLen, color, opacity, speed, initialRot, yOffset };
    });
  }, []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const reveal = revealRef ? revealRef.current : 1;

    galaxyMat.uniforms.uTime.value = t;
    galaxyMat.uniforms.uPixelRatio.value = gl.getPixelRatio();
    galaxyMat.uniforms.uReveal.value = reveal;

    haloRingMat.uniforms.uTime.value = t;
    haloRingMat.uniforms.uReveal.value = reveal;

    for (let i = 0; i < orbitalArcs.length; i++) {
      const mesh = arcRefs.current[i];
      if (!mesh) continue;
      mesh.rotation.z = orbitalArcs[i].initialRot + t * orbitalArcs[i].speed;
      (mesh.material as THREE.MeshBasicMaterial).opacity = orbitalArcs[i].opacity * reveal;
    }

    if (warmPoolRef.current) {
      const mat = warmPoolRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (0.36 + Math.sin(t * 1.25) * 0.05) * reveal;
    }
  });

  const haloPlaneSize = ringHaloRadius * 3.85;

  return (
    <group position={[0, CAKE_BASE_Y - 0.14, 0]}>
      {/* 中央高亮白金光环（Shader 实现平滑刺眼白金辉光，对应视频底座光环） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={haloRingMat}>
        <planeGeometry args={[haloPlaneSize, haloPlaneSize]} />
      </mesh>

      {/* 蛋糕正下方温暖香槟琥珀余晖 */}
      <mesh ref={warmPoolRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[CAKE_BASE_RADIUS * 3.4, CAKE_BASE_RADIUS * 3.4]} />
        <meshBasicMaterial
          map={haloTex}
          color="#ffc27a"
          transparent
          opacity={0.36}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 外圈星河冰蓝底雾，呼应双旋臂星海氛围 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
        <planeGeometry args={[CAKE_BASE_RADIUS * 7.2, CAKE_BASE_RADIUS * 7.2]} />
        <meshBasicMaterial
          map={haloTex}
          color="#4f8ed8"
          transparent
          opacity={0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 7 道旋转的香槟金 / 星河蓝 / 玫瑰粉星轨弧光 */}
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

      {/* 11,500 颗鎏金蓝金双旋星系粒子 */}
      <points geometry={galaxyGeo} material={galaxyMat} frustumCulled={false} />
    </group>
  );
};

export default Ground;
