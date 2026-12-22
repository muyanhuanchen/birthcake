import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars, Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import ParticleCake from './ParticleCake';
import PhotoGallery from './PhotoGallery';
import Ornaments from './Ornaments';
import ConfettiFall from './ConfettiFall';
import Ground from './Ground';
import GarlandLights from './GarlandLights';
import Fireworks from './Fireworks';
import WishStars from './WishStars';
import ZodiacSnake from './ZodiacSnake';
import PartyDecor from './PartyDecor';
import CrownStar from './CrownStar';
import CinematicIntroVFX from './CinematicIntro';
import ParticleCalligraphy from './ParticleCalligraphy';
import type { CinematicPhase } from './CinematicTitleOverlay';
import { AppMode, AudioData, HandData, SceneConfig, GalleryPhoto } from '../types';
import { COLOR_PALETTE } from '../constants';
import { WishItem } from '../lib/shareConfig';
import { getHaloGlowTexture } from '../lib/starTextures';
import * as THREE from 'three';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  config: SceneConfig;
  images: GalleryPhoto[];
  age?: number;
  candlesLit: boolean;
  blowStrength: number;
  blowProgress: number;
  wishTrigger: number;
  fireworkTrigger: number;
  wishes: WishItem[];
  onToggleCandles: () => void;
  onSelectWish: (wish: WishItem) => void;
  onCuteSnakeTap?: (blessing: string) => void;
  onGiftBoxTap?: (surprise: string, triggerFirework?: boolean) => void;
  introActive?: boolean;
  introRunId?: number;
  letterModalOpen?: boolean;
  onIntroPhaseChange?: (phase: CinematicPhase) => void;
  onIntroFireworks?: () => void;
}

interface IntroRefs {
  timeRef: React.MutableRefObject<number>;
  galaxyRevealRef: React.MutableRefObject<number>;
  cakeAssembleRef: React.MutableRefObject<number>;
  ribbonRevealRef: React.MutableRefObject<number>;
  candlesRevealRef: React.MutableRefObject<number>;
  ornamentsRevealRef: React.MutableRefObject<number>;
  snakesRevealRef: React.MutableRefObject<number>;
  giftsRevealRef: React.MutableRefObject<number>;
  balloonsRevealRef: React.MutableRefObject<number>;
  photosRevealRef: React.MutableRefObject<number>;
  crownStarRevealRef: React.MutableRefObject<number>;
}

const DEFAULT_CAM_POS = new THREE.Vector3(0, 1.9, 22.5);
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 0, 0);

const smoothstep = (e0: number, e1: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

    // 深邃午夜靛蓝紫星宇（提高电影对比度，让蓝金星河、鎏金钻闪与礼花更立体通透）
    vec3 bottomCol = vec3(0.012, 0.012, 0.032); // #030308
    vec3 midCol    = vec3(0.028, 0.022, 0.062); // #070610
    vec3 topCol    = vec3(0.044, 0.030, 0.088); // #0b0816

    vec3 col = mix(bottomCol, midCol, smoothstep(0.08, 0.52, h));
    col = mix(col, topCol, smoothstep(0.52, 0.96, h));

    // 地平线极柔和星蓝玫瑰微雾
    float horizonGlow = exp(-pow((dir.y + 0.06) * 3.6, 2.0));
    col += vec3(0.028, 0.018, 0.044) * horizonGlow;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/** 深邃午夜星宇穹顶 + 蛋糕后方柔光星雾 */
const VelvetAtmosphere: React.FC = () => {
  const haloTex = useMemo(() => getHaloGlowTexture(), []);
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      skyMat.dispose();
    };
  }, [skyMat]);

  return (
    <group>
      {/* 午夜星宇深邃渐变球壳 */}
      <mesh material={skyMat} renderOrder={-10}>
        <sphereGeometry args={[96, 32, 24]} />
      </mesh>

      {/* 蛋糕背后克制暖粉星云雾光 */}
      <sprite position={[0, -0.4, -5.5]} scale={[26, 22, 1]} renderOrder={-5}>
        <spriteMaterial
          map={haloTex}
          color="#964272"
          transparent
          opacity={0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite position={[0, 2.8, -4.5]} scale={[15, 13, 1]} renderOrder={-4}>
        <spriteMaterial
          map={haloTex}
          color="#dfa074"
          transparent
          opacity={0.11}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
};

/**
 * 零卡顿渐显容器：
 * 始终保持 visible=true（在 0 时缩放至 0.0001），配合启动预编译让所有 PBR 材质与贴图
 * 在开场第 0 帧即已完成 GPU 上传，彻底杜绝中途切换 visible=true 造成的卡顿掉帧！
 */
const SmoothRevealGroup: React.FC<{
  revealRef: React.MutableRefObject<number>;
  liftOffset?: number;
  children: React.ReactNode;
}> = ({ revealRef, liftOffset = 0, children }) => {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    const v = THREE.MathUtils.clamp(revealRef.current, 0, 1);
    const ease = 1 - Math.pow(1 - v, 3);
    groupRef.current.scale.setScalar(Math.max(0.0001, ease));
    if (liftOffset !== 0) {
      groupRef.current.position.y = (1 - ease) * liftOffset;
    }
  });

  return <group ref={groupRef}>{children}</group>;
};

/**
 * 电影级 3D 开场导演器（零卡顿预热 + 分层渐次优雅显现）
 * 0.0–1.7s  双倾斜星环旋转坍缩 + 深空蓝金流星雨俯冲星河核心
 * 1.7–2.8s  超新星白金耀斑爆发 + 宽银幕双轨光束 + 蓝金双旋星河展开
 * 2.0–6.0s  44,000 颗粒子从星河中心喷泉涌升并逐层螺旋织成蛋糕 + 三重丝绸光带向上盘绕
 * 5.0–9.9s  分层渐次优雅登场（绝不同帧齐刷刷弹出）：
 *           蜡烛(5.0s) → 甜点糖珠(5.6s) → 顶星三环(6.2s) → 小萌蛇(6.7s) → 礼盒许愿瓶(7.2s) → 气球灯串(7.8s) → 回忆拍立得(8.5s)
 * 7.4–13.8s 全景拉远偏右 + 远景五彩垂柳烟花 + 左侧「鎏金星河·岁岁织梦」海报排版 → 丝滑归中自由交互
 */
const CinematicDirector: React.FC<{
  introActive: boolean;
  introRunId: number;
  refs: IntroRefs;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  onPhaseChange?: (phase: CinematicPhase) => void;
  onFireworks?: () => void;
}> = ({ introActive, introRunId, refs, controlsRef, onPhaseChange, onFireworks }) => {
  const { camera, size, gl, scene } = useThree();
  const posterNotifiedRef = useRef(false);
  const doneNotifiedRef = useRef(false);
  const fw1FiredRef = useRef(false);
  const fw2FiredRef = useRef(false);
  const settlingRef = useRef(false);
  const prevActiveRef = useRef(introActive);
  const warmupFramesRef = useRef(0);
  const compiledOnceRef = useRef(false);

  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);
  const currentTarget = useMemo(() => new THREE.Vector3(), []);

  // 每次开启或重播开场大片时重置时间轴、分步显形进度与相机起幅
  useEffect(() => {
    if (introActive) {
      refs.timeRef.current = 0;
      refs.galaxyRevealRef.current = 0.12;
      refs.cakeAssembleRef.current = 0;
      refs.ribbonRevealRef.current = 0;
      refs.candlesRevealRef.current = 0;
      refs.ornamentsRevealRef.current = 0;
      refs.snakesRevealRef.current = 0;
      refs.giftsRevealRef.current = 0;
      refs.balloonsRevealRef.current = 0;
      refs.photosRevealRef.current = 0;
      refs.crownStarRevealRef.current = 0;

      posterNotifiedRef.current = false;
      doneNotifiedRef.current = false;
      fw1FiredRef.current = false;
      fw2FiredRef.current = false;
      settlingRef.current = false;
      warmupFramesRef.current = 0;

      camera.position.set(0, 3.6, 17.8);
      currentTarget.set(0, 0.5, 0);
      camera.lookAt(currentTarget);
      if (controlsRef.current) {
        controlsRef.current.target.copy(currentTarget);
        controlsRef.current.update();
      }
    }
  }, [introActive, introRunId, refs, camera, controlsRef, currentTarget]);

  // 用户一旦主动拖拽或缩放，立刻交出镜头控制权，不与用户抢视角
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const onStart = () => {
      settlingRef.current = false;
    };
    ctrl.addEventListener('start', onStart);
    return () => {
      ctrl.removeEventListener('start', onStart);
    };
  }, [controlsRef]);

  // 从开场结束或用户跳过切换到自由交互：立刻就位并丝滑回归居中视角
  useEffect(() => {
    if (prevActiveRef.current && !introActive) {
      refs.timeRef.current = 20;
      refs.galaxyRevealRef.current = 1;
      refs.cakeAssembleRef.current = 1;
      refs.ribbonRevealRef.current = 1;
      refs.candlesRevealRef.current = 1;
      refs.ornamentsRevealRef.current = 1;
      refs.snakesRevealRef.current = 1;
      refs.giftsRevealRef.current = 1;
      refs.balloonsRevealRef.current = 1;
      refs.photosRevealRef.current = 1;
      refs.crownStarRevealRef.current = 1;
      settlingRef.current = true;
      if (controlsRef.current) {
        currentTarget.copy(controlsRef.current.target);
      }
    }
    prevActiveRef.current = introActive;
  }, [introActive, refs, controlsRef, currentTarget]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.04);

    // 首次挂载时预先编译全场景着色器并等待 3 帧稳态，防止开场前几帧或中途显现时掉帧卡顿
    if (!compiledOnceRef.current) {
      compiledOnceRef.current = true;
      try {
        gl.compile(scene, camera);
      } catch {
        // 忽略个别驱动预编译告警
      }
      return;
    }

    if (settlingRef.current && !introActive) {
      camera.position.lerp(DEFAULT_CAM_POS, 1 - Math.exp(-dt * 3.8));
      currentTarget.lerp(DEFAULT_CAM_TARGET, 1 - Math.exp(-dt * 4.2));
      if (controlsRef.current) {
        controlsRef.current.target.copy(currentTarget);
        controlsRef.current.update();
      } else {
        camera.lookAt(currentTarget);
      }
      if (
        camera.position.distanceTo(DEFAULT_CAM_POS) < 0.08 &&
        currentTarget.distanceTo(DEFAULT_CAM_TARGET) < 0.05
      ) {
        camera.position.copy(DEFAULT_CAM_POS);
        if (controlsRef.current) {
          controlsRef.current.target.copy(DEFAULT_CAM_TARGET);
          controlsRef.current.update();
        }
        settlingRef.current = false;
      }
      return;
    }

    if (!introActive) return;

    // 前 3 帧用于 WebGL 环境贴图与资源稳定，不推进开场时钟
    if (warmupFramesRef.current < 3) {
      warmupFramesRef.current += 1;
      return;
    }

    refs.timeRef.current += dt;
    const t = refs.timeRef.current;

    // 错落有致的分层渐显曲线（绝不同帧一齐生成）
    refs.galaxyRevealRef.current = 0.12 + 0.88 * smoothstep(1.65, 3.55, t);
    refs.cakeAssembleRef.current = smoothstep(2.0, 6.05, t);
    refs.ribbonRevealRef.current = smoothstep(2.9, 6.2, t);
    refs.candlesRevealRef.current = smoothstep(5.0, 6.25, t);
    refs.ornamentsRevealRef.current = smoothstep(5.6, 6.85, t);
    refs.crownStarRevealRef.current = smoothstep(6.2, 7.35, t);
    refs.snakesRevealRef.current = smoothstep(6.75, 7.95, t);
    refs.giftsRevealRef.current = smoothstep(7.25, 8.55, t);
    refs.balloonsRevealRef.current = smoothstep(7.85, 9.65, t);
    refs.photosRevealRef.current = smoothstep(8.55, 9.95, t);

    // 触发远景双波五彩垂柳烟花
    if (t >= 7.35 && !fw1FiredRef.current) {
      fw1FiredRef.current = true;
      onFireworks?.();
    }
    if (t >= 10.3 && !fw2FiredRef.current) {
      fw2FiredRef.current = true;
      onFireworks?.();
    }

    // 8.2s 渐显左侧电影海报大标题
    if (t >= 8.2 && !posterNotifiedRef.current) {
      posterNotifiedRef.current = true;
      onPhaseChange?.('poster');
    }

    // 13.8s 自动完成开场，丝滑切入交互模式
    if (t >= 13.8 && !doneNotifiedRef.current) {
      doneNotifiedRef.current = true;
      onPhaseChange?.('done');
      return;
    }

    // 多段式电影运镜路径
    const isLandscape = size.width / Math.max(1, size.height) > 1.12;

    if (t < 1.75) {
      // 第一幕：凝视双倾斜星环坍缩与俯冲流星雨
      const p = smoothstep(0, 1.75, t);
      desiredPos.set(Math.sin(t * 0.4) * 0.6, THREE.MathUtils.lerp(3.6, 3.1, p), THREE.MathUtils.lerp(17.8, 16.0, p));
      desiredTarget.set(0, 0.55, 0);
    } else if (t < 3.0) {
      // 第二幕：超新星耀斑爆发 + 镜头微震拉远俯瞰蓝金星河展开
      const p = smoothstep(1.75, 3.0, t);
      const shake = Math.max(0, 1 - (t - 1.75) * 1.9);
      const sx = Math.sin(t * 48) * 0.12 * shake;
      const sy = Math.cos(t * 53) * 0.09 * shake;
      desiredPos.set(sx, THREE.MathUtils.lerp(3.1, 4.6, p) + sy, THREE.MathUtils.lerp(16.0, 21.8, p));
      desiredTarget.set(0, THREE.MathUtils.lerp(0.55, -0.4, p), 0);
    } else if (t < 6.8) {
      // 第三幕：优雅环绕运镜欣赏粒子喷泉织成蛋糕与丝绸光带
      const p = smoothstep(3.0, 6.8, t);
      const angle = THREE.MathUtils.lerp(-0.24, 0.14, p);
      const dist = THREE.MathUtils.lerp(21.8, 20.8, p);
      desiredPos.set(Math.sin(angle) * dist, THREE.MathUtils.lerp(4.6, 2.8, p), Math.cos(angle) * dist);
      desiredTarget.set(0, THREE.MathUtils.lerp(-0.4, 0.65, p), 0);
    } else {
      // 第四/五幕：顶星点亮 → 全景拉远并右移主体，为左侧电影大标题留出深邃星海烟花画幅
      const p = smoothstep(6.8, 9.8, t);
      const drift = Math.sin((t - 6.8) * 0.42) * 0.42;
      if (isLandscape) {
        desiredPos.set(
          THREE.MathUtils.lerp(2.9, -4.3 + drift, p),
          THREE.MathUtils.lerp(2.8, 3.55, p),
          THREE.MathUtils.lerp(20.8, 26.8, p)
        );
        desiredTarget.set(
          THREE.MathUtils.lerp(0, -3.35, p),
          THREE.MathUtils.lerp(0.65, 0.5, p),
          0
        );
      } else {
        desiredPos.set(
          THREE.MathUtils.lerp(2.5, drift * 0.6, p),
          THREE.MathUtils.lerp(2.8, 3.4, p),
          THREE.MathUtils.lerp(20.8, 28.5, p)
        );
        desiredTarget.set(0, THREE.MathUtils.lerp(0.65, 2.2, p), 0);
      }
    }

    const follow = 1 - Math.exp(-dt * 4.5);
    camera.position.lerp(desiredPos, follow);
    currentTarget.lerp(desiredTarget, follow);
    camera.lookAt(currentTarget);
    if (controlsRef.current) {
      controlsRef.current.target.copy(currentTarget);
    }
  });

  return null;
};

const SceneContent: React.FC<Props & { setHovered: (h: boolean) => void; introRefs: IntroRefs }> = ({
  mode,
  audioData,
  handData,
  setHovered,
  config,
  images,
  age,
  candlesLit,
  blowStrength,
  blowProgress,
  wishTrigger,
  onToggleCandles,
  onCuteSnakeTap,
  introRefs,
}) => {
  const rotationGroup = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (rotationGroup.current && mode === AppMode.CAKE) {
      const speed = age ? 0.08 : 0.12;
      rotationGroup.current.rotation.y += delta * speed;
    }
  });

  return (
    <group ref={rotationGroup}>
      <ParticleCake
        mode={mode}
        audioData={audioData}
        handData={handData}
        count={config.particleCount}
        color1={config.particleColor1}
        color2={config.particleColor2}
        age={age}
        candlesLit={candlesLit}
        blowStrength={blowStrength}
        blowProgress={blowProgress}
        wishTrigger={wishTrigger}
        candleMode="fused"
        onToggleCandles={onToggleCandles}
        introAssembleRef={introRefs.cakeAssembleRef}
        introCandlesRevealRef={introRefs.candlesRevealRef}
      />
      <GarlandLights
        mode={mode}
        audioData={audioData}
        handData={handData}
        revealRef={introRefs.ribbonRevealRef}
      />
      <CrownStar
        mode={mode}
        audioData={audioData}
        handData={handData}
        candlesLit={candlesLit}
        revealRef={introRefs.crownStarRevealRef}
      />

      {/* 分层错峰显现：甜点糖珠 → 五只小萌蛇 → 拍立得相册 */}
      <SmoothRevealGroup revealRef={introRefs.ornamentsRevealRef}>
        <Ornaments
          mode={mode}
          audioData={audioData}
          handData={handData}
          berryCount={config.berryCount}
          pearlCount={config.pearlCount}
          berryColor1={config.berryColor1}
          berryColor2={config.berryColor2}
          pearlColor={config.pearlColor}
        />
      </SmoothRevealGroup>

      <SmoothRevealGroup revealRef={introRefs.snakesRevealRef} liftOffset={-0.65}>
        <ZodiacSnake
          mode={mode}
          audioData={audioData}
          handData={handData}
          candlesLit={candlesLit}
          onCuteSnakeTap={onCuteSnakeTap}
        />
      </SmoothRevealGroup>

      {images.length > 0 && (
        <SmoothRevealGroup revealRef={introRefs.photosRevealRef}>
          <PhotoGallery handData={handData} setHovered={setHovered} images={images} />
        </SmoothRevealGroup>
      )}
    </group>
  );
};

const Experience: React.FC<Props> = (props) => {
  const {
    fireworkTrigger,
    wishes,
    onSelectWish,
    age,
    introActive = false,
    introRunId = 0,
    onIntroPhaseChange,
    onIntroFireworks,
  } = props;
  const [, setHovered] = useState(false);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const lite = new URLSearchParams(window.location.search).has('lite');

  const timeRef = useRef(introActive ? 0 : 20);
  const galaxyRevealRef = useRef(introActive ? 0.12 : 1);
  const cakeAssembleRef = useRef(introActive ? 0 : 1);
  const ribbonRevealRef = useRef(introActive ? 0 : 1);
  const candlesRevealRef = useRef(introActive ? 0 : 1);
  const ornamentsRevealRef = useRef(introActive ? 0 : 1);
  const snakesRevealRef = useRef(introActive ? 0 : 1);
  const giftsRevealRef = useRef(introActive ? 0 : 1);
  const balloonsRevealRef = useRef(introActive ? 0 : 1);
  const photosRevealRef = useRef(introActive ? 0 : 1);
  const crownStarRevealRef = useRef(introActive ? 0 : 1);

  const introRefs = useMemo<IntroRefs>(
    () => ({
      timeRef,
      galaxyRevealRef,
      cakeAssembleRef,
      ribbonRevealRef,
      candlesRevealRef,
      ornamentsRevealRef,
      snakesRevealRef,
      giftsRevealRef,
      balloonsRevealRef,
      photosRevealRef,
      crownStarRevealRef,
    }),
    []
  );

  return (
    <div className="w-full h-screen relative" style={{ background: COLOR_PALETTE.bg }}>
      <Canvas
        camera={{ position: [0, 1.9, 22.5], fov: 45 }}
        gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.06 }}
        dpr={[1, 2]}
      >
        <color attach="background" args={['#05040d']} />
        <fog attach="fog" args={['#05040d', 30, 88]} />

        <VelvetAtmosphere />

        <CinematicDirector
          introActive={introActive}
          introRunId={introRunId}
          refs={introRefs}
          controlsRef={controlsRef}
          onPhaseChange={onIntroPhaseChange}
          onFireworks={onIntroFireworks}
        />

        <CinematicIntroVFX introTimeRef={timeRef} active={introActive} lite={lite} />

        <ambientLight intensity={0.46} />
        <directionalLight position={[-12, 14, -8]} intensity={0.62} color="#e2c4ff" />
        <pointLight position={[10, 5, 11]} intensity={14} distance={42} decay={2} color="#ffbfa3" />

        <Environment resolution={256}>
          <group>
            <Lightformer intensity={3.0} position={[0, 5, 9]} scale={[10, 6, 1]} color="#ffe0b2" />
            <Lightformer intensity={1.7} position={[-8, 3, -6]} rotation-y={Math.PI / 3} scale={[7, 4, 1]} color="#ffb3ce" />
            <Lightformer intensity={0.95} position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} color="#fff6e8" />
            <Lightformer intensity={0.6} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} color="#5a2c63" />
          </group>
        </Environment>

        {/* 有数字蜡烛时初始朝向正面，确保一眼看清岁数 */}
        <group rotation={[0, age ? 0 : -Math.PI / 6, 0]}>
          <SceneContent {...props} setHovered={setHovered} introRefs={introRefs} />
        </group>

        <Ground lite={lite} revealRef={galaxyRevealRef} />

        {/* 派对氛围布景：礼盒与许愿瓶先显，气球与暖光灯串随后轻盈升起 */}
        <PartyDecor
          mode={props.mode}
          audioData={props.audioData}
          lite={lite}
          onGiftBoxTap={props.onGiftBoxTap}
          giftsRevealRef={giftsRevealRef}
          balloonsRevealRef={balloonsRevealRef}
        />

        <SmoothRevealGroup revealRef={balloonsRevealRef}>
          <ConfettiFall count={lite ? 320 : 900} />
        </SmoothRevealGroup>

        {/* 3D 鎏金星尘手写祝福（吹灭蜡烛后常驻夜空并随操作退入背景 / 星光漂浮模式居中悬停） */}
        <ParticleCalligraphy
          mode={props.mode}
          candlesLit={props.candlesLit}
          wishTrigger={props.wishTrigger}
          letterModalOpen={props.letterModalOpen}
          audioData={props.audioData}
          lite={lite}
        />

        <Fireworks trigger={fireworkTrigger} lite={lite} />
        <WishStars wishes={wishes} onSelectWish={onSelectWish} />

        <Stars radius={118} depth={56} count={lite ? 1400 : 4000} factor={3.6} saturation={0.35} fade speed={0.45} />

        {!lite && (
          <EffectComposer enableNormalPass={false}>
            <Bloom luminanceThreshold={0.28} mipmapBlur intensity={0.94} radius={0.72} />
            <Vignette eskil={false} offset={0.2} darkness={0.76} />
          </EffectComposer>
        )}

        <OrbitControls
          ref={controlsRef}
          enabled={!introActive}
          enableZoom={true}
          enablePan={false}
          enableRotate={true}
          maxDistance={46}
          minDistance={8}
          maxPolarAngle={Math.PI * 0.56}
          autoRotate={false}
        />
      </Canvas>
    </div>
  );
};

export default Experience;
