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
  attribute float aBand;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReveal;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vBand;

  void main() {
    // 差速旋转：内环轻快流转、外圈星海宏大缓旋
    float speed = aBand > 1.5 ? 0.28 : (0.22 / (0.35 + aRadius * 0.08));
    float angle = aAngle + uTime * speed;

    // 开场星河由内向外优雅舒展
    float radialExpand = mix(0.28, 1.0, smoothstep(0.0, 1.0, uReveal));
    float r = aRadius * radialExpand;
    float swirlTwist = (1.0 - radialExpand) * 2.4;
    float finalAngle = angle + swirlTwist;

    // 轻微波浪起伏营造真实星云盘厚度
    float wave = sin(r * 0.48 - uTime * 0.65 + aPhase) * (aBand > 1.5 ? 0.035 : 0.075);

    vec3 pos = vec3(cos(finalAngle) * r, aHeight + wave, sin(finalAngle) * r);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.66 + 0.34 * sin(uTime * (aBand > 1.5 ? 3.2 : 2.3) + aPhase);
    float glint = pow(max(0.0, sin(uTime * 1.8 + aPhase * 1.7)), 10.0);
    float edgeFade = clamp(1.0 - smoothstep(19.5, 29.0, aRadius), 0.16, 1.0);

    // 00:00 开场时保留清晰而深邃的蓝金旋涡铺底，耀斑后瞬间明亮展开
    float revealAlpha = aBand > 1.5
      ? smoothstep(0.12, 0.78, uReveal)
      : mix(0.32, 1.0, smoothstep(0.0, 0.82, uReveal));

    float dist = max(4.5, -mvPosition.z);
    float sizeScale = aSize * uPixelRatio * (275.0 / dist) * (0.9 + twinkle * 0.22 + glint * 0.52);
    gl_PointSize = clamp(sizeScale, 1.2, 14.5);

    vColor = aColor * (1.08 + glint * 0.52);
    vAlpha = clamp(aStrength * twinkle * edgeFade * revealAlpha, 0.0, 0.92);
    vBand = aBand;
  }
`;

const GALAXY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vBand;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float halo = exp(-d * d * 7.2) * 0.42;
    vec3 col = mix(vColor, vec3(1.0, 0.985, 0.94), core * 0.45);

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

    // 精致克制的双层流金细光环（避免过曝糊白，凸显清晰颗粒感与蓝金星河对比）
    float angle = atan(p.y, p.x);
    float ring1 = exp(-pow((r - 0.48) / 0.022, 2.0));
    float ring2 = exp(-pow((r - 0.64) / 0.032, 2.0)) * 0.45;
    float softGlow = exp(-pow((r - 0.48) / 0.11, 2.0)) * 0.24;
    float innerWash = exp(-pow(r / 0.38, 2.0)) * 0.14;

    float shimmer = 0.84 + 0.16 * sin(angle * 3.0 - uTime * 1.45) * cos(angle * 2.0 + uTime * 0.95);

    vec3 goldCol = vec3(1.0, 0.86, 0.58);
    vec3 blueCol = vec3(0.55, 0.82, 1.0);
    vec3 finalCol = goldCol * (ring1 * 0.72 + softGlow + innerWash) + blueCol * (ring2 * 0.65);

    float alpha = (ring1 * 0.54 + ring2 * 0.36 + softGlow * 0.38 + innerWash) * shimmer * smoothstep(0.12, 0.75, uReveal);
    gl_FragColor = vec4(finalCol, clamp(alpha, 0.0, 0.62));
  }
`;

/**
 * 鎏金星河 · 蓝金双旋 + 同心星环星系漩涡底座
 * 融合两段视频精华：清晰璀璨的鎏金/冰蓝双旋臂星海 + 多重同心星轨颗粒环，克制而不刺眼
 */
const Ground: React.FC<Props> = ({ lite = false, revealRef }) => {
  const { gl } = useThree();
  const arcRefs = useRef<(THREE.Mesh | null)[]>([]);
  const warmPoolRef = useRef<THREE.Mesh>(null);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  const galaxyCount = lite ? 4200 : 14500;
  const ringHaloRadius = CAKE_BASE_RADIUS + 0.75;

  const galaxyGeo = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(galaxyCount * 3);
    const angles = new Float32Array(galaxyCount);
    const radii = new Float32Array(galaxyCount);
    const heights = new Float32Array(galaxyCount);
    const sizes = new Float32Array(galaxyCount);
    const phases = new Float32Array(galaxyCount);
    const strengths = new Float32Array(galaxyCount);
    const bands = new Float32Array(galaxyCount);
    const colors = new Float32Array(galaxyCount * 3);

    const blueDeep = new THREE.Color('#3b9bff');
    const blueCyan = new THREE.Color('#7cd6ff');
    const iceWhite = new THREE.Color('#dff4ff');
    const goldRich = new THREE.Color('#ffbe55');
    const goldWarm = new THREE.Color('#ffdf94');
    const warmWhite = new THREE.Color('#fff6e2');
    const roseAccent = new THREE.Color('#ffa2c6');

    const concentricCount = Math.floor(galaxyCount * 0.32); // 同心璀璨星尘环带（呼应第二段视频）
    const armCount = Math.floor(galaxyCount * 0.52);        // 蓝金双旋臂漩涡（呼应第一段视频）
    const tmp = new THREE.Color();

    // 4 道清晰错落的同心璀璨星海环半径
    const ringRadii = [
      CAKE_BASE_RADIUS + 0.72,
      CAKE_BASE_RADIUS + 2.95,
      CAKE_BASE_RADIUS + 5.9,
      CAKE_BASE_RADIUS + 9.8,
    ];

    for (let i = 0; i < galaxyCount; i++) {
      let r = 0;
      let a = 0;
      let h = 0;
      let size = 0.1;
      let strength = 0.65;
      let band = 0;

      if (i < concentricCount) {
        // 1. 4 道清晰闪烁的同心蓝金星尘环（颗粒感鲜明、不过曝）
        band = 2;
        const ringIdx = i % ringRadii.length;
        const baseR = ringRadii[ringIdx];
        const spread = (Math.random() + Math.random() + Math.random() - 1.5) * (0.48 + ringIdx * 0.36);
        r = baseR + spread;
        a = Math.random() * Math.PI * 2;
        h = -0.15 + (Math.random() - 0.5) * 0.24;
        size = 0.068 + Math.pow(Math.random(), 2.3) * 0.16;
        strength = (ringIdx === 0 ? 0.56 : 0.68) * (0.52 + 0.48 * Math.random());

        const isGoldRing = ringIdx % 2 === 0;
        const pick = Math.random();
        if (isGoldRing) {
          if (pick < 0.55) tmp.copy(goldWarm).lerp(goldRich, Math.random() * 0.7);
          else if (pick < 0.82) tmp.copy(warmWhite);
          else tmp.copy(blueCyan);
        } else {
          if (pick < 0.56) tmp.copy(blueCyan).lerp(blueDeep, Math.random() * 0.65);
          else if (pick < 0.82) tmp.copy(iceWhite);
          else tmp.copy(goldWarm);
        }
      } else if (i < concentricCount + armCount) {
        // 2. 蓝金双旋臂星系主涡流
        band = 1;
        const armIdx = i % 2;
        const t = Math.pow(Math.random(), 0.84);
        r = 1.6 + t * 25.2;
        const spiralAngle = armIdx * Math.PI + Math.pow(r, 0.72) * 0.56;
        const armSpread = (Math.random() + Math.random() - 1.0) * (0.42 + t * 0.74);
        a = spiralAngle + armSpread;
        h = -0.32 + (Math.random() - 0.5) * (0.32 + (1 - t) * 0.34);
        size = 0.072 + Math.pow(Math.random(), 2.3) * 0.19;
        strength = (0.46 + 0.54 * Math.random()) * (1.0 - Math.abs(armSpread) * 0.32);

        if (armIdx === 0) {
          const mixFactor = Math.random();
          if (mixFactor < 0.1 && r < 11) {
            tmp.copy(roseAccent).lerp(goldWarm, 0.4);
          } else {
            tmp.copy(goldWarm).lerp(goldRich, t * 0.72 + mixFactor * 0.28);
          }
          if (Math.random() < 0.14) tmp.lerp(warmWhite, 0.55);
        } else {
          tmp.copy(blueCyan).lerp(blueDeep, t * 0.68 + Math.random() * 0.32);
          if (Math.random() < 0.18) tmp.lerp(iceWhite, 0.6);
        }
      } else {
        // 3. 外围广阔星海弥散尘埃
        band = 0;
        const t = Math.pow(Math.random(), 0.72);
        r = 2.8 + t * 26.2;
        a = Math.random() * Math.PI * 2;
        h = -0.48 + (Math.random() - 0.5) * 0.88;
        size = 0.055 + Math.pow(Math.random(), 2.6) * 0.15;
        strength = 0.26 + 0.44 * Math.random();

        const pick = Math.random();
        if (pick < 0.46) tmp.copy(goldRich).lerp(goldWarm, Math.random());
        else if (pick < 0.86) tmp.copy(blueDeep).lerp(blueCyan, Math.random());
        else if (pick < 0.95) tmp.copy(warmWhite);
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
      bands[i] = band;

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
    geom.setAttribute('aBand', new THREE.BufferAttribute(bands, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [galaxyCount]);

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

  // 7 道纤细旋转星轨流光弧（鎏金 + 星蓝 + 柔粉交错）
  const orbitalArcs = useMemo(() => {
    const arcColors = ['#ffd98e', '#74ceff', '#ff9ec2'];
    return Array.from({ length: 7 }, (_, i) => {
      const innerR = CAKE_BASE_RADIUS * 0.92 + i * 1.45;
      const thickness = Math.max(0.016, 0.032 - i * 0.002);
      const arcLen = 1.2 + i * 0.18;
      const color = arcColors[i % arcColors.length];
      const opacity = (i % 2 === 0 ? 0.34 : 0.28) / (1 + i * 0.22);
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
      mat.opacity = (0.24 + Math.sin(t * 1.25) * 0.04) * reveal;
    }
  });

  const haloPlaneSize = ringHaloRadius * 4.1;

  return (
    <group position={[0, CAKE_BASE_Y - 0.14, 0]}>
      {/* 精致克制的双层流金冰蓝星环底辉 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={haloRingMat}>
        <planeGeometry args={[haloPlaneSize, haloPlaneSize]} />
      </mesh>

      {/* 蛋糕正下方柔和香槟暖底光 */}
      <mesh ref={warmPoolRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[CAKE_BASE_RADIUS * 3.1, CAKE_BASE_RADIUS * 3.1]} />
        <meshBasicMaterial
          map={haloTex}
          color="#ffb966"
          transparent
          opacity={0.24}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 外圈星河蓝底雾 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
        <planeGeometry args={[CAKE_BASE_RADIUS * 7.8, CAKE_BASE_RADIUS * 7.8]} />
        <meshBasicMaterial
          map={haloTex}
          color="#3575cc"
          transparent
          opacity={0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 7 道旋转星轨流光弧 */}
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

      {/* 14,500 颗鎏金蓝金双旋与同心星环粒子 */}
      <points geometry={galaxyGeo} material={galaxyMat} frustumCulled={false} />
    </group>
  );
};

export default Ground;
