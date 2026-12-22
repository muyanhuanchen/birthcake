import React, { useMemo, useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CAKE_BASE_Y, CAKE_TIERS, CAKE_TOP_Y } from '../constants';
import { AppMode, AudioData, Gesture, HandData } from '../types';
import { getCrossStarTexture, getEightPointStarTexture, getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  count?: number;
  /** 开场丝绸光带向上缠绕织出的进度 ref（0..1，常态交互时恒为 1） */
  revealRef?: React.MutableRefObject<number>;
}

export const RIBBON_WRAP_TURNS = 3.25;
export const RIBBON_WRAP_OFFSET = 0.35;
const GLINT_COUNT = 54;
const COMET_COUNT = 3;
const SILK_DUST_COUNT = 1200;

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 沿三层蛋糕外轮廓平滑过渡的丝带半径（台阶处柔和内收，保留优雅流体弧线） */
export function ribbonEnvelopeRadius(y: number, radialScale = 1.0): number {
  const r0 = CAKE_TIERS[0].radius * 1.075 * radialScale;
  const r1 = CAKE_TIERS[1].radius * 1.085 * radialScale;
  const r2 = CAKE_TIERS[2].radius * 1.10 * radialScale;
  const seam01 = CAKE_TIERS[0].yTop;
  const seam12 = CAKE_TIERS[1].yTop;
  const blend = 0.42;

  const t01 = smoothstep(seam01 - blend, seam01 + blend, y);
  const t12 = smoothstep(seam12 - blend, seam12 + blend, y);
  const rMid = THREE.MathUtils.lerp(r0, r1, t01);
  return THREE.MathUtils.lerp(rMid, r2, t12);
}

/** 精确采样主星光丝带在归一化进度 u∈[0,1] 处的 3D 局部坐标（供领航立体星与粒子尾迹严格对齐） */
export function sampleMainRibbonPoint(u: number, out = new THREE.Vector3()): THREE.Vector3 {
  const cu = THREE.MathUtils.clamp(u, 0, 1);
  const yStart = CAKE_BASE_Y + 0.14;
  const yEnd = CAKE_TOP_Y + 0.24;
  const y = THREE.MathUtils.lerp(yStart, yEnd, cu);
  const theta = cu * Math.PI * 2 * RIBBON_WRAP_TURNS + RIBBON_WRAP_OFFSET;
  const r = ribbonEnvelopeRadius(y, 1.0);
  return out.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
}

const SILK_DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aU;
  attribute float aSpread;
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uVis;
  uniform float uReveal;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // 只显示已织出的丝带高度区间
    float revealMask = smoothstep(aU - 0.04, aU + 0.02, uReveal);
    vec3 pos = position;
    pos.y += sin(uTime * 2.2 + aPhase) * 0.06;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float tw = 0.55 + 0.45 * sin(uTime * 3.8 + aPhase);
    float dist = max(4.0, -mvPosition.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (260.0 / dist) * (0.85 + tw * 0.35), 1.0, 15.0);

    vColor = aColor;
    vAlpha = clamp(tw * uVis * revealMask * 0.88, 0.0, 1.0);
  }
`;

const SILK_DUST_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * 24.0) + exp(-d * d * 6.5) * 0.48;
    gl_FragColor = vec4(vColor, core * vAlpha);
  }
`;

// 彩色八芒星辉调色板（复刻视频 00:05–00:18 粉/金/冰蓝/薰衣草/纯白彩色钻闪）
const STARBURST_PALETTE = ['#ffffff', '#ffe4a8', '#ff9ec8', '#9be2ff', '#d8bcff', '#fff4dc'];

/**
 * 3D 鎏金丝绸多重流光丝带 + 54 颗彩色八芒星辉 + 流光彗星
 * 复刻视频 00:05–00:18 缠绕丝绸光流与璀璨彩星爆发质感
 */
const GarlandLights: React.FC<Props> = ({ mode, audioData, handData, revealRef }) => {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const outerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const midMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const coreMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const silk2MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const silk3MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const glintRefs = useRef<(THREE.Sprite | null)[]>([]);
  const cometRefs = useRef<(THREE.Group | null)[]>([]);
  const visibilityRef = useRef(1);

  const crossTex = useMemo(() => getCrossStarTexture(), []);
  const eightTex = useMemo(() => getEightPointStarTexture(), []);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  // 构建主丝带 + 2 条错落盘旋的细丝绸伴生光带几何体
  const { curve, curve2, curve3, outerGeo, midGeo, coreGeo, silk2Geo, silk3Geo, maxIndexCount, maxSilkIndexCount } =
    useMemo(() => {
      const yStart = CAKE_BASE_Y + 0.14;
      const yEnd = CAKE_TOP_Y + 0.24;
      const samples = 240;

      const buildCurve = (turns: number, offset: number, radialScale: number, waveAmp: number) => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= samples; i++) {
          const u = i / samples;
          const y = THREE.MathUtils.lerp(yStart, yEnd, u) + Math.sin(u * Math.PI * 6 + offset) * waveAmp;
          const theta = u * Math.PI * 2 * turns + offset;
          const r = ribbonEnvelopeRadius(y, radialScale) + Math.cos(u * Math.PI * 5 + offset) * waveAmp * 0.6;
          pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
        }
        return new THREE.CatmullRomCurve3(pts);
      };

      const mainCurve = buildCurve(RIBBON_WRAP_TURNS, RIBBON_WRAP_OFFSET, 1.0, 0);
      const secCurve = buildCurve(RIBBON_WRAP_TURNS + 0.45, RIBBON_WRAP_OFFSET + Math.PI * 0.72, 1.05, 0.14);
      const thirdCurve = buildCurve(RIBBON_WRAP_TURNS - 0.35, RIBBON_WRAP_OFFSET + Math.PI * 1.38, 1.03, 0.11);

      const oGeo = new THREE.TubeGeometry(mainCurve, 260, 0.16, 8, false);
      const mGeo = new THREE.TubeGeometry(mainCurve, 260, 0.058, 8, false);
      const cGeo = new THREE.TubeGeometry(mainCurve, 260, 0.022, 6, false);
      const s2Geo = new THREE.TubeGeometry(secCurve, 220, 0.026, 6, false);
      const s3Geo = new THREE.TubeGeometry(thirdCurve, 220, 0.022, 6, false);

      return {
        curve: mainCurve,
        curve2: secCurve,
        curve3: thirdCurve,
        outerGeo: oGeo,
        midGeo: mGeo,
        coreGeo: cGeo,
        silk2Geo: s2Geo,
        silk3Geo: s3Geo,
        maxIndexCount: oGeo.index ? oGeo.index.count : 0,
        maxSilkIndexCount: s2Geo.index ? s2Geo.index.count : 0,
      };
    }, []);

  // 沿三条丝绸光带飘散的 1200 颗银白鎏金丝尘
  const silkDustGeo = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const pos = new Float32Array(SILK_DUST_COUNT * 3);
    const uArr = new Float32Array(SILK_DUST_COUNT);
    const spreadArr = new Float32Array(SILK_DUST_COUNT);
    const sizeArr = new Float32Array(SILK_DUST_COUNT);
    const phaseArr = new Float32Array(SILK_DUST_COUNT);
    const colorArr = new Float32Array(SILK_DUST_COUNT * 3);

    const curves = [curve, curve2, curve3];
    const pal = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#ffe8ba'),
      new THREE.Color('#ffb8d6'),
      new THREE.Color('#bce8ff'),
    ];
    const pt = new THREE.Vector3();

    for (let i = 0; i < SILK_DUST_COUNT; i++) {
      const u = Math.random();
      const targetCurve = curves[i % curves.length];
      targetCurve.getPointAt(u, pt);
      const spread = (Math.random() - 0.5) * 0.42;
      const a = Math.random() * Math.PI * 2;
      const rJitter = Math.abs(spread);

      pos[i * 3] = pt.x + Math.cos(a) * rJitter;
      pos[i * 3 + 1] = pt.y + (Math.random() - 0.5) * 0.24;
      pos[i * 3 + 2] = pt.z + Math.sin(a) * rJitter;

      uArr[i] = u;
      spreadArr[i] = spread;
      sizeArr[i] = 0.065 + Math.pow(Math.random(), 2.3) * 0.16;
      phaseArr[i] = Math.random() * Math.PI * 2;

      const c = pal[Math.floor(Math.random() * pal.length)];
      colorArr[i * 3] = c.r;
      colorArr[i * 3 + 1] = c.g;
      colorArr[i * 3 + 2] = c.b;
    }

    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('aU', new THREE.BufferAttribute(uArr, 1));
    geom.setAttribute('aSpread', new THREE.BufferAttribute(spreadArr, 1));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    geom.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    geom.setAttribute('aColor', new THREE.BufferAttribute(colorArr, 3));
    return geom;
  }, [curve, curve2, curve3]);

  const silkDustMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SILK_DUST_VERTEX_SHADER,
        fragmentShader: SILK_DUST_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
          uVis: { value: 1 },
          uReveal: { value: 1 },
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
      outerGeo.dispose();
      midGeo.dispose();
      coreGeo.dispose();
      silk2Geo.dispose();
      silk3Geo.dispose();
      silkDustGeo.dispose();
      silkDustMat.dispose();
    };
  }, [outerGeo, midGeo, coreGeo, silk2Geo, silk3Geo, silkDustGeo, silkDustMat]);

  // 沿三条丝绸光带分布的 54 颗彩色八芒/四芒璀璨星辉
  const glints = useMemo(() => {
    const curves = [curve, curve2, curve3];
    return Array.from({ length: GLINT_COUNT }, (_, i) => {
      const u = THREE.MathUtils.clamp((i + 0.2 + Math.random() * 0.6) / GLINT_COUNT, 0.02, 0.98);
      const basePos = curves[i % curves.length].getPointAt(u);
      const jitter = new THREE.Vector3(
        (Math.random() - 0.5) * 0.28,
        (Math.random() - 0.5) * 0.2,
        (Math.random() - 0.5) * 0.28
      );
      return {
        u,
        pos: basePos.clone().add(jitter),
        phase: Math.random() * Math.PI * 2,
        freq: 1.05 + Math.random() * 2.15,
        baseSize: 0.48 + Math.random() * 0.85,
        color: STARBURST_PALETTE[i % STARBURST_PALETTE.length],
        isEightPoint: i % 3 !== 2,
      };
    });
  }, [curve, curve2, curve3]);

  const cometPoint = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const beat = audioData.averageFrequency / 255;
    const isShattering = handData.gesture === Gesture.OPEN || handData.gesture === Gesture.PINCH;

    const introReveal = revealRef ? THREE.MathUtils.clamp(revealRef.current, 0, 1) : 1;
    const targetVis = mode === AppMode.CAKE && !isShattering ? 1 : 0;
    visibilityRef.current = THREE.MathUtils.lerp(visibilityRef.current, targetVis, dt * 3.2);
    const vis = visibilityRef.current;

    if (groupRef.current) {
      const scaleExpand = 1 + (1 - vis) * 0.32;
      groupRef.current.scale.setScalar(scaleExpand);
      groupRef.current.visible = vis > 0.015 && introReveal > 0.01;
    }

    if (vis <= 0.015 || introReveal <= 0.01) return;

    // 随 introReveal 动态向上绘制丝带几何体（领航主丝带贴紧飞星笔尖绘出，伴生细丝略滞后跟进）
    if (maxIndexCount > 0) {
      const drawMain = Math.floor(maxIndexCount * introReveal);
      outerGeo.setDrawRange(0, drawMain);
      midGeo.setDrawRange(0, drawMain);
      coreGeo.setDrawRange(0, drawMain);
    }
    if (maxSilkIndexCount > 0) {
      const drawSilk2 = Math.floor(maxSilkIndexCount * smoothstep(0.12, 1.0, introReveal));
      const drawSilk3 = Math.floor(maxSilkIndexCount * smoothstep(0.22, 1.0, introReveal));
      silk2Geo.setDrawRange(0, drawSilk2);
      silk3Geo.setDrawRange(0, drawSilk3);
    }

    silkDustMat.uniforms.uTime.value = t;
    silkDustMat.uniforms.uPixelRatio.value = gl.getPixelRatio();
    silkDustMat.uniforms.uVis.value = vis;
    silkDustMat.uniforms.uReveal.value = introReveal;

    const pulse = 0.92 + 0.08 * Math.sin(t * 2.2) + beat * 0.35;
    if (outerMatRef.current) outerMatRef.current.opacity = 0.13 * vis * pulse;
    if (midMatRef.current) midMatRef.current.opacity = 0.38 * vis * pulse;
    if (coreMatRef.current) coreMatRef.current.opacity = 0.92 * vis * Math.min(1.25, pulse);
    if (silk2MatRef.current) silk2MatRef.current.opacity = 0.48 * vis * pulse;
    if (silk3MatRef.current) silk3MatRef.current.opacity = 0.42 * vis * pulse;

    // 更新 54 颗彩色八芒/四芒星辉闪烁
    for (let i = 0; i < GLINT_COUNT; i++) {
      const sprite = glintRefs.current[i];
      if (!sprite) continue;
      const g = glints[i];
      if (g.u > introReveal) {
        sprite.visible = false;
        continue;
      }
      const wave = Math.pow(0.5 + 0.5 * Math.sin(t * g.freq + g.phase), 7);
      const strength = (wave + beat * 0.24 * (0.5 + 0.5 * Math.sin(t * 5 + g.phase))) * vis;
      if (strength < 0.06) {
        sprite.visible = false;
        continue;
      }
      sprite.visible = true;
      const s = g.baseSize * (0.62 + strength * 1.12);
      sprite.scale.set(s, s, 1);
      (sprite.material as THREE.SpriteMaterial).opacity = Math.min(1, strength * 0.98);
    }

    // 更新沿丝带缓缓向上流淌的 3 颗流光彗星（开场织带期间第一颗领航在丝带最前端！）
    const curves = [curve, curve2, curve3];
    for (let c = 0; c < COMET_COUNT; c++) {
      const node = cometRefs.current[c];
      if (!node) continue;
      const isDrawing = introReveal < 0.99;
      const u = isDrawing && c === 0
        ? THREE.MathUtils.clamp(introReveal, 0.01, 0.99)
        : (t * (0.085 + c * 0.018) + c * 0.33) % 1;
      if (u > introReveal) {
        node.visible = false;
        continue;
      }
      node.visible = true;
      curves[c].getPointAt(u, cometPoint);
      node.position.copy(cometPoint);
      const edgeFade = isDrawing && c === 0 ? 1.18 : Math.sin(u * Math.PI);
      const s = (0.78 + beat * 0.45) * edgeFade * vis;
      node.scale.setScalar(Math.max(0.001, s));
    }
  });

  return (
    <group ref={groupRef}>
      {/* 外层玫瑰柔雾光带 */}
      <mesh geometry={outerGeo}>
        <meshBasicMaterial
          ref={outerMatRef}
          color="#ff94be"
          transparent
          opacity={0.13}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 中层香槟暖金丝光 */}
      <mesh geometry={midGeo}>
        <meshBasicMaterial
          ref={midMatRef}
          color="#ffda9e"
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 内层银白高光丝芯 */}
      <mesh geometry={coreGeo}>
        <meshBasicMaterial
          ref={coreMatRef}
          color="#fffdf8"
          transparent
          opacity={0.92}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 第二条丝绸伴生光带：冰白星银 */}
      <mesh geometry={silk2Geo}>
        <meshBasicMaterial
          ref={silk2MatRef}
          color="#e4f2ff"
          transparent
          opacity={0.48}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 第三条丝绸伴生光带：樱粉浅金 */}
      <mesh geometry={silk3Geo}>
        <meshBasicMaterial
          ref={silk3MatRef}
          color="#ffd2e6"
          transparent
          opacity={0.42}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* 沿丝绸光带飘浮的 1200 颗细碎银金星尘 */}
      <points geometry={silkDustGeo} material={silkDustMat} frustumCulled={false} />

      {/* 54 颗彩色八芒/四芒钻石星辉 */}
      {glints.map((g, i) => (
        <sprite
          key={i}
          ref={(el) => { glintRefs.current[i] = el; }}
          position={[g.pos.x, g.pos.y, g.pos.z]}
        >
          <spriteMaterial
            map={g.isEightPoint ? eightTex : crossTex}
            color={g.color}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      ))}

      {/* 沿三条丝绸光带游走的 3 颗流光彗星 */}
      {Array.from({ length: COMET_COUNT }, (_, c) => (
        <group key={c} ref={(el) => { cometRefs.current[c] = el; }}>
          <sprite scale={[2.2, 2.2, 1]}>
            <spriteMaterial
              map={haloTex}
              color={c === 0 ? '#ffe0a8' : c === 1 ? '#b2e4ff' : '#ff9ec8'}
              transparent
              opacity={0.58}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>
          <sprite scale={[1.22, 1.22, 1]}>
            <spriteMaterial
              map={eightTex}
              color="#ffffff"
              transparent
              opacity={0.98}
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

export default GarlandLights;
