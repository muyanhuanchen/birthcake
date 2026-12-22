import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getAnamorphicFlareTexture, getEightPointStarTexture, getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  /** 开场时间轴秒数 ref（未在开场时为 null 或 >= 16） */
  introTimeRef: React.MutableRefObject<number>;
  active: boolean;
  lite?: boolean;
}

const ASTROLABE_VERTEX_SHADER = /* glsl */ `
  attribute float aAngle;
  attribute float aRadius;
  attribute float aSpread;
  attribute float aSize;
  attribute float aPhase;
  attribute float aRingId;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uImplode;
  uniform float uAlpha;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // 双倾斜交错大星环（复刻视频 00:00–00:01 星轨星环）
    float spin = uTime * (aRingId < 0.5 ? 0.55 : -0.46) + uImplode * uImplode * 3.8 * (aRingId < 0.5 ? 1.0 : -1.0);
    float theta = aAngle + spin;
    float r = mix(aRadius, 0.12, uImplode * uImplode);

    vec3 local = vec3(cos(theta) * r, aSpread * (1.0 - uImplode * 0.85), sin(theta) * r);

    // 为两条星环施加不同 3D 空间倾角
    float tiltX = aRingId < 0.5 ? 0.78 : -0.68;
    float tiltZ = aRingId < 0.5 ? 0.52 : -0.62;

    float cx = cos(tiltX); float sx = sin(tiltX);
    float cz = cos(tiltZ); float sz = sin(tiltZ);

    // 先绕 X 轴倾转，再绕 Z 轴倾转
    vec3 p1 = vec3(local.x, local.y * cx - local.z * sx, local.y * sx + local.z * cx);
    vec3 p2 = vec3(p1.x * cz - p1.y * sz, p1.x * sz + p1.y * cz, p1.z);

    vec3 worldPos = p2 + vec3(0.0, 0.6, 0.0);
    vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.62 + 0.38 * sin(uTime * 4.2 + aPhase);
    float dist = max(3.5, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (270.0 / dist) * (1.0 + uImplode * 0.65), 1.2, 18.0);

    vColor = mix(aColor, vec3(1.0, 0.98, 0.92), uImplode * 0.65);
    vAlpha = clamp(twinkle * uAlpha, 0.0, 1.0);
  }
`;

const ASTROLABE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 26.0);
    float halo = exp(-d * d * 7.0) * 0.52;
    gl_FragColor = vec4(vColor, (core + halo) * vAlpha);
  }
`;

const BURST_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aDir;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uBurstTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float t = max(0.0, uBurstTime);
    // 爆发后高速向外扩散再柔和减速漂浮
    float drag = 1.0 - exp(-t * 2.2);
    vec3 pos = vec3(0.0, 0.6, 0.0) + aDir * (aSpeed * drag * 1.45);
    pos.y += sin(t * 2.4 + aPhase) * 0.12 * drag;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float fadeIn = smoothstep(0.0, 0.14, t);
    float fadeOut = 1.0 - smoothstep(0.65, 2.55, t);
    float sparkle = 0.65 + 0.35 * sin(t * 14.0 + aPhase);

    float dist = max(3.0, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (260.0 / dist) * (0.7 + 0.5 * fadeOut), 1.0, 16.0);

    vColor = aColor;
    vAlpha = clamp(fadeIn * fadeOut * sparkle, 0.0, 1.0);
  }
`;

const BURST_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0) + exp(-d * d * 6.5) * 0.45;
    gl_FragColor = vec4(vColor, core * vAlpha);
  }
`;

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * 电影级开场前导特效（00:00 – 00:09.2）：
 * 1. 双倾斜交错大星环旋转并向中心极速坍缩（0.0s – 1.75s）
 * 2. 流星雨划破深空俯冲坠入星河核心（0.75s – 2.15s，复刻第二段视频 00:03 流星坠入）
 * 3. 超新星白金耀斑爆发 + 宽银幕双轨横向镜头拉丝光束 + 星尘冲击波（1.6s – 4.2s）
 * 4. 远景零星高空划过流星点缀蛋糕织成过程（3.0s – 8.8s）
 */
interface MeteorSpec {
  start: THREE.Vector3;
  end: THREE.Vector3;
  startTime: number;
  duration: number;
  color: string;
  tailLen: number;
}

const METEOR_SPECS: MeteorSpec[] = [
  // 第一波：俯冲星河中心的 8 颗蓝金彗星流星
  { start: new THREE.Vector3(-15, 13.5, -5), end: new THREE.Vector3(-0.3, -1.2, 0.2), startTime: 0.78, duration: 1.02, color: '#84dcff', tailLen: 4.8 },
  { start: new THREE.Vector3(14.5, 14.2, -4), end: new THREE.Vector3(0.4, -1.0, -0.3), startTime: 0.88, duration: 0.96, color: '#ffd88a', tailLen: 5.2 },
  { start: new THREE.Vector3(-9.5, 15.8, -8), end: new THREE.Vector3(0.1, -0.8, 0.4), startTime: 0.96, duration: 0.88, color: '#ffe8b6', tailLen: 4.4 },
  { start: new THREE.Vector3(10.8, 15.0, -7), end: new THREE.Vector3(-0.2, -0.6, -0.2), startTime: 1.04, duration: 0.84, color: '#9ee4ff', tailLen: 4.6 },
  { start: new THREE.Vector3(-18.0, 9.8, -9), end: new THREE.Vector3(-0.4, -1.1, 0.1), startTime: 1.12, duration: 0.78, color: '#ffd480', tailLen: 5.0 },
  { start: new THREE.Vector3(17.5, 10.2, -8), end: new THREE.Vector3(0.2, -1.3, 0.2), startTime: 1.18, duration: 0.76, color: '#ffbcd8', tailLen: 4.5 },
  { start: new THREE.Vector3(-4.2, 16.5, -6), end: new THREE.Vector3(0.0, -0.5, 0.0), startTime: 1.24, duration: 0.66, color: '#ffffff', tailLen: 5.4 },
  { start: new THREE.Vector3(5.6, 16.2, -5), end: new THREE.Vector3(0.0, -0.7, 0.1), startTime: 1.30, duration: 0.62, color: '#ffe09e', tailLen: 4.8 },
  // 第二波：蛋糕成型期间划过夜空的 5 颗轻盈背景流星
  { start: new THREE.Vector3(-18, 13.5, -16), end: new THREE.Vector3(-7, 6.2, -14), startTime: 3.1, duration: 1.25, color: '#ffdca0', tailLen: 4.0 },
  { start: new THREE.Vector3(17, 14.5, -18), end: new THREE.Vector3(6.5, 7.0, -15), startTime: 4.3, duration: 1.2, color: '#9ee4ff', tailLen: 4.2 },
  { start: new THREE.Vector3(-14, 15.0, -19), end: new THREE.Vector3(-2, 8.8, -16), startTime: 5.6, duration: 1.3, color: '#ffc2dc', tailLen: 3.8 },
  { start: new THREE.Vector3(19, 12.2, -17), end: new THREE.Vector3(8.5, 5.8, -15), startTime: 6.9, duration: 1.15, color: '#ffe5ad', tailLen: 4.0 },
  { start: new THREE.Vector3(-16, 14.0, -18), end: new THREE.Vector3(-4.5, 8.2, -15), startTime: 8.2, duration: 1.25, color: '#a8e4ff', tailLen: 4.2 },
];

const UP_VEC = new THREE.Vector3(0, 1, 0);

const CinematicIntroVFX: React.FC<Props> = ({ introTimeRef, active, lite = false }) => {
  const { gl } = useThree();
  const rootRef = useRef<THREE.Group>(null);
  const ringThread1Ref = useRef<THREE.Mesh>(null);
  const ringThread2Ref = useRef<THREE.Mesh>(null);
  const flareAnamorphicRef = useRef<THREE.Sprite>(null);
  const flareCoreRef = useRef<THREE.Sprite>(null);
  const flareStarRef = useRef<THREE.Sprite>(null);
  const shockwaveRef = useRef<THREE.Mesh>(null);
  const meteorRefs = useRef<(THREE.Group | null)[]>([]);
  const meteorPos = useMemo(() => new THREE.Vector3(), []);
  const meteorDir = useMemo(() => new THREE.Vector3(), []);
  const meteorQuat = useMemo(() => new THREE.Quaternion(), []);

  const anamorphicTex = useMemo(() => getAnamorphicFlareTexture(), []);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);
  const eightTex = useMemo(() => getEightPointStarTexture(), []);

  const ringCount = lite ? 1200 : 3200;
  const burstCount = lite ? 700 : 1800;

  // 双倾斜粒子星环几何体
  const ringGeo = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(ringCount * 3);
    const angles = new Float32Array(ringCount);
    const radii = new Float32Array(ringCount);
    const spreads = new Float32Array(ringCount);
    const sizes = new Float32Array(ringCount);
    const phases = new Float32Array(ringCount);
    const ringIds = new Float32Array(ringCount);
    const colors = new Float32Array(ringCount * 3);

    const pal = [
      new THREE.Color('#ffe4b2'), // 鎏金
      new THREE.Color('#c8e8ff'), // 星河冰蓝
      new THREE.Color('#fff9f0'), // 纯白钻光
      new THREE.Color('#ffd0e2'), // 柔粉星尘
    ];

    for (let i = 0; i < ringCount; i++) {
      const ringId = i % 2;
      const baseR = ringId === 0 ? 7.6 : 5.5;
      const isNode = i % 26 === 0;
      const angle = Math.random() * Math.PI * 2;
      const radialJitter = (Math.random() - 0.5) * (isNode ? 0.14 : 0.72);
      const spread = (Math.random() - 0.5) * (isNode ? 0.12 : 0.44);

      pos[i * 3] = 0;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = 0;

      angles[i] = angle;
      radii[i] = baseR + radialJitter;
      spreads[i] = spread;
      sizes[i] = isNode ? 0.24 + Math.random() * 0.12 : 0.065 + Math.pow(Math.random(), 2.2) * 0.14;
      phases[i] = Math.random() * Math.PI * 2;
      ringIds[i] = ringId;

      const c = isNode ? pal[2] : pal[Math.floor(Math.random() * pal.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    geom.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
    geom.setAttribute('aSpread', new THREE.BufferAttribute(spreads, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aRingId', new THREE.BufferAttribute(ringIds, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [ringCount]);

  // 超新星爆发星尘冲击波几何体
  const burstGeo = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(burstCount * 3);
    const dirs = new Float32Array(burstCount * 3);
    const speeds = new Float32Array(burstCount);
    const sizes = new Float32Array(burstCount);
    const phases = new Float32Array(burstCount);
    const colors = new Float32Array(burstCount * 3);

    const pal = [
      new THREE.Color('#fff8eb'),
      new THREE.Color('#ffd896'),
      new THREE.Color('#a4dcff'),
      new THREE.Color('#ffb8d4'),
    ];

    for (let i = 0; i < burstCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      // 偏向盘状水平飞散（呼应 00:02 扁平星云爆发感），同时保留球面层次
      const phi = Math.acos(2 * v - 1);
      const flatten = i % 3 === 0 ? 0.34 : 0.82;
      const dx = Math.sin(phi) * Math.cos(theta);
      const dy = Math.cos(phi) * flatten;
      const dz = Math.sin(phi) * Math.sin(theta);

      dirs[i * 3] = dx;
      dirs[i * 3 + 1] = dy;
      dirs[i * 3 + 2] = dz;

      speeds[i] = 2.6 + Math.pow(Math.random(), 0.75) * 9.5;
      sizes[i] = 0.065 + Math.pow(Math.random(), 2.2) * 0.18;
      phases[i] = Math.random() * Math.PI * 2;

      const c = pal[Math.floor(Math.random() * pal.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aDir', new THREE.BufferAttribute(dirs, 3));
    geom.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    return geom;
  }, [burstCount]);

  const ringMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ASTROLABE_VERTEX_SHADER,
        fragmentShader: ASTROLABE_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uImplode: { value: 0 },
          uAlpha: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    []
  );

  const burstMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BURST_VERTEX_SHADER,
        fragmentShader: BURST_FRAGMENT_SHADER,
        uniforms: {
          uBurstTime: { value: -1 },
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
      ringGeo.dispose();
      burstGeo.dispose();
      ringMat.dispose();
      burstMat.dispose();
    };
  }, [ringGeo, burstGeo, ringMat, burstMat]);

  useFrame(() => {
    const t = introTimeRef.current;
    const isVisible = active && t >= 0 && t < 9.8;
    if (rootRef.current) {
      rootRef.current.visible = isVisible;
    }
    if (!isVisible) return;

    const pr = gl.getPixelRatio();
    ringMat.uniforms.uPixelRatio.value = pr;
    burstMat.uniforms.uPixelRatio.value = pr;

    // 0. 更新俯冲流星雨与远景划空流星
    for (let i = 0; i < METEOR_SPECS.length; i++) {
      const mGroup = meteorRefs.current[i];
      if (!mGroup) continue;
      const spec = METEOR_SPECS[i];
      const localT = (t - spec.startTime) / spec.duration;
      if (localT <= 0 || localT >= 1) {
        mGroup.visible = false;
        continue;
      }
      mGroup.visible = true;
      const ease = 1 - Math.pow(1 - localT, 1.6);
      meteorPos.lerpVectors(spec.start, spec.end, ease);
      meteorDir.subVectors(spec.end, spec.start).normalize();
      meteorQuat.setFromUnitVectors(UP_VEC, meteorDir);

      mGroup.position.copy(meteorPos);
      mGroup.quaternion.copy(meteorQuat);
      const fade = Math.sin(localT * Math.PI);
      const scaleLen = 0.45 + fade * 0.85;
      mGroup.scale.set(0.65 + fade * 0.45, scaleLen, 0.65 + fade * 0.45);
    }

    // 1. 星环淡入（0–0.45s）、旋转巡航（0.45–1.15s）、极速内收坍缩（1.15–1.72s）
    const ringFadeIn = smoothstep(0.0, 0.45, t);
    const implode = smoothstep(1.1, 1.72, t);
    const ringFadeOut = 1.0 - smoothstep(1.62, 1.88, t);

    ringMat.uniforms.uTime.value = t;
    ringMat.uniforms.uImplode.value = implode;
    ringMat.uniforms.uAlpha.value = ringFadeIn * ringFadeOut * 0.96;

    // 两条极细金属流光环骨架同步坍缩
    const threadScale = Math.max(0.001, 1.0 - implode * implode * 0.98);
    if (ringThread1Ref.current) {
      ringThread1Ref.current.scale.setScalar(threadScale);
      ringThread1Ref.current.rotation.set(0.78, t * 0.35, 0.52);
      (ringThread1Ref.current.material as THREE.MeshBasicMaterial).opacity = ringFadeIn * ringFadeOut * 0.36;
    }
    if (ringThread2Ref.current) {
      ringThread2Ref.current.scale.setScalar(threadScale);
      ringThread2Ref.current.rotation.set(-0.68, -t * 0.42, -0.62);
      (ringThread2Ref.current.material as THREE.MeshBasicMaterial).opacity = ringFadeIn * ringFadeOut * 0.32;
    }

    // 2. 中心超新星耀斑爆发（1.55s – 2.9s，峰值在 1.75s）
    const flareRise = smoothstep(1.52, 1.74, t);
    const flareFall = 1.0 - smoothstep(1.78, 2.85, t);
    const flarePower = flareRise * flareFall;

    if (flareAnamorphicRef.current) {
      flareAnamorphicRef.current.visible = flarePower > 0.005;
      const sx = 8.0 + flarePower * 22.0;
      const sy = 3.2 + flarePower * 7.8;
      flareAnamorphicRef.current.scale.set(sx, sy, 1);
      (flareAnamorphicRef.current.material as THREE.SpriteMaterial).opacity = Math.min(1, flarePower * 1.15);
    }
    if (flareCoreRef.current) {
      flareCoreRef.current.visible = flarePower > 0.005;
      const s = 3.0 + flarePower * 13.5;
      flareCoreRef.current.scale.set(s, s, 1);
      (flareCoreRef.current.material as THREE.SpriteMaterial).opacity = Math.min(1, flarePower * 1.05);
    }
    if (flareStarRef.current) {
      flareStarRef.current.visible = flarePower > 0.005;
      const s = 2.5 + flarePower * 10.5;
      flareStarRef.current.scale.set(s, s, 1);
      (flareStarRef.current.material as THREE.SpriteMaterial).opacity = Math.min(1, flarePower * 0.95);
    }

    // 3. 向外扩张的水平白金冲击波光环
    if (shockwaveRef.current) {
      const waveT = t - 1.68;
      const waveVis = waveT > 0 && waveT < 1.6;
      shockwaveRef.current.visible = waveVis;
      if (waveVis) {
        const p = waveT / 1.6;
        const r = 0.6 + Math.pow(p, 0.58) * 18.0;
        shockwaveRef.current.scale.setScalar(r);
        (shockwaveRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * (1 - p) * 0.88;
      }
    }

    // 4. 爆发星尘粒子
    burstMat.uniforms.uBurstTime.value = t - 1.66;
  });

  return (
    <group ref={rootRef} visible={false}>
      {/* 双倾斜星轨粒子环 */}
      <points geometry={ringGeo} material={ringMat} frustumCulled={false} />

      {/* 极细星轨光丝骨架 */}
      <mesh ref={ringThread1Ref} position={[0, 0.6, 0]}>
        <torusGeometry args={[7.6, 0.022, 8, 128]} />
        <meshBasicMaterial
          color="#ffe6ba"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ringThread2Ref} position={[0, 0.6, 0]}>
        <torusGeometry args={[5.5, 0.018, 8, 128]} />
        <meshBasicMaterial
          color="#b8e2ff"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 超新星白金核心耀斑 + 宽银幕双轨拉丝 */}
      <sprite ref={flareCoreRef} position={[0, 0.6, 0]} visible={false}>
        <spriteMaterial
          map={haloTex}
          color="#fff4e0"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite ref={flareAnamorphicRef} position={[0, 0.6, 0]} visible={false}>
        <spriteMaterial
          map={anamorphicTex}
          color="#ffffff"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite ref={flareStarRef} position={[0, 0.6, 0]} visible={false}>
        <spriteMaterial
          map={eightTex}
          color="#fffaf0"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* 水平扩散的白金光环冲击波 */}
      <mesh ref={shockwaveRef} position={[0, 0.6, 0]} rotation={[Math.PI / 2, 0, 0]} visible={false}>
        <torusGeometry args={[1, 0.035, 10, 96]} />
        <meshBasicMaterial
          color="#fff4db"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 爆发星尘粒子云 */}
      <points geometry={burstGeo} material={burstMat} frustumCulled={false} />

      {/* 俯冲星河流星雨 + 远景划空流星 */}
      {METEOR_SPECS.map((m, idx) => (
        <group key={idx} ref={(el) => { meteorRefs.current[idx] = el; }} visible={false}>
          {/* 细长锥形流星光尾（沿 -Y 拖曳） */}
          <mesh position={[0, -m.tailLen * 0.5, 0]}>
            <coneGeometry args={[0.085, m.tailLen, 6, 1, true]} />
            <meshBasicMaterial
              color={m.color}
              transparent
              opacity={0.72}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          {/* 流星高亮星核 */}
          <sprite scale={[1.1, 1.1, 1]}>
            <spriteMaterial
              map={haloTex}
              color={m.color}
              transparent
              opacity={0.92}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          <sprite scale={[0.62, 0.62, 1]}>
            <spriteMaterial
              map={eightTex}
              color="#ffffff"
              transparent
              opacity={1.0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
        </group>
      ))}
    </group>
  );
};

export default CinematicIntroVFX;
