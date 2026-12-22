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
  onIntroPhaseChange?: (phase: CinematicPhase) => void;
  onIntroFireworks?: () => void;
}

interface IntroRefs {
  timeRef: React.MutableRefObject<number>;
  galaxyRevealRef: React.MutableRefObject<number>;
  cakeAssembleRef: React.MutableRefObject<number>;
  ribbonRevealRef: React.MutableRefObject<number>;
  candlesRevealRef: React.MutableRefObject<number>;
  decorRevealRef: React.MutableRefObject<number>;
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

    // 深邃丝绒暗夜星宇渐变（凸显蓝金星河、鎏金钻闪与耀斑高对比度）
    vec3 bottomCol = vec3(0.020, 0.014, 0.044); // #05040b
    vec3 midCol    = vec3(0.052, 0.028, 0.092); // #0d0717
    vec3 topCol    = vec3(0.072, 0.042, 0.120); // #120b1f

    vec3 col = mix(bottomCol, midCol, smoothstep(0.08, 0.52, h));
    col = mix(col, topCol, smoothstep(0.52, 0.96, h));

    // 地平线微弱玫瑰与星蓝宇宙星雾
    float horizonGlow = exp(-pow((dir.y + 0.05) * 3.4, 2.0));
    col += vec3(0.048, 0.022, 0.055) * horizonGlow;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/** 丝绒暗夜渐变穹顶 + 蛋糕后方星云雾光 */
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
      {/* 丝绒深紫夜空渐变球壳 */}
      <mesh material={skyMat} renderOrder={-10}>
        <sphereGeometry args={[92, 32, 24]} />
      </mesh>

      {/* 蛋糕中心柔和玫瑰星云雾光（衬托碎钻粒子主体） */}
      <sprite position={[0, -0.4, -5]} scale={[28, 24, 1]} renderOrder={-5}>
        <spriteMaterial
          map={haloTex}
          color="#a8487c"
          transparent
          opacity={0.18}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite position={[0, 2.8, -4]} scale={[16, 14, 1]} renderOrder={-4}>
        <spriteMaterial
          map={haloTex}
          color="#e89a78"
          transparent
          opacity={0.13}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
};

/** 包装甜点、小萌蛇、派对布置与相册，使它们在开场蛋糕织成后优雅浮现，不在星环阶段突兀悬空 */
const IntroRevealGroup: React.FC<{
  revealRef: React.MutableRefObject<number>;
  children: React.ReactNode;
}> = ({ revealRef, children }) => {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    const v = THREE.MathUtils.clamp(revealRef.current, 0, 1);
    groupRef.current.visible = v > 0.01;
    if (v <= 0.01) return;
    const ease = 1 - Math.pow(1 - v, 3);
    groupRef.current.scale.setScalar(0.01 + 0.99 * ease);
  });

  return <group ref={groupRef}>{children}</group>;
};

/**
 * 电影级 3D 开场导演器（全程 13.4 秒，零 React 逐帧重绘）
 * 0.0–1.7s  双倾斜星环旋转坍缩
 * 1.7–2.6s  超新星白金耀斑爆发 + 宽银幕双轨光束 + 蓝金双旋星河展开
 * 2.1–6.4s  44,000 颗粒子从星河中心喷泉涌升并逐层螺旋织成生日蛋糕 + 多重丝绸光带向上盘绕
 * 5.2–7.4s  蜡烛、甜点、萌蛇、礼盒与顶端「三环绕星」冠冕次第点亮
 * 7.4–13.4s 镜头全景拉远偏右 + 左右远景礼花绽放 + 左侧电影海报级大标题渐显 → 丝滑交接给自由交互视角
 */
const CinematicDirector: React.FC<{
  introActive: boolean;
  introRunId: number;
  refs: IntroRefs;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  onPhaseChange?: (phase: CinematicPhase) => void;
  onFireworks?: () => void;
}> = ({ introActive, introRunId, refs, controlsRef, onPhaseChange, onFireworks }) => {
  const { camera, size } = useThree();
  const posterNotifiedRef = useRef(false);
  const doneNotifiedRef = useRef(false);
  const fw1FiredRef = useRef(false);
  const fw2FiredRef = useRef(false);
  const settlingRef = useRef(false);
  const prevActiveRef = useRef(introActive);

  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);
  const currentTarget = useMemo(() => new THREE.Vector3(), []);

  // 每次开启或重播开场大片时重置时间轴与相机起幅
  useEffect(() => {
    if (introActive) {
      refs.timeRef.current = 0;
      refs.galaxyRevealRef.current = 0.08;
      refs.cakeAssembleRef.current = 0;
      refs.ribbonRevealRef.current = 0;
      refs.candlesRevealRef.current = 0;
      refs.decorRevealRef.current = 0;
      refs.crownStarRevealRef.current = 0;

      posterNotifiedRef.current = false;
      doneNotifiedRef.current = false;
      fw1FiredRef.current = false;
      fw2FiredRef.current = false;
      settlingRef.current = false;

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

  // 检测从开场结束或用户跳过切换到自由交互：立刻让所有元素就位并丝滑回归居中视角
  useEffect(() => {
    if (prevActiveRef.current && !introActive) {
      refs.timeRef.current = 20;
      refs.galaxyRevealRef.current = 1;
      refs.cakeAssembleRef.current = 1;
      refs.ribbonRevealRef.current = 1;
      refs.candlesRevealRef.current = 1;
      refs.decorRevealRef.current = 1;
      refs.crownStarRevealRef.current = 1;
      settlingRef.current = true;
      if (controlsRef.current) {
        currentTarget.copy(controlsRef.current.target);
      }
    }
    prevActiveRef.current = introActive;
  }, [introActive, refs, controlsRef, currentTarget]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    // 若用户提前拖动鼠标/滚轮接管镜头，立刻停止平滑回归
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

    refs.timeRef.current += dt;
    const t = refs.timeRef.current;

    // 同步推进各 3D 子系统显形进度
    refs.galaxyRevealRef.current = 0.08 + 0.92 * smoothstep(1.75, 3.6, t);
    refs.cakeAssembleRef.current = smoothstep(2.1, 6.45, t);
    refs.ribbonRevealRef.current = smoothstep(3.05, 6.35, t);
    refs.candlesRevealRef.current = smoothstep(5.15, 6.55, t);
    refs.decorRevealRef.current = smoothstep(5.45, 7.25, t);
    refs.crownStarRevealRef.current = smoothstep(6.2, 7.45, t);

    // 触发远景双波庆典烟花
    if (t >= 7.35 && !fw1FiredRef.current) {
      fw1FiredRef.current = true;
      onFireworks?.();
    }
    if (t >= 10.1 && !fw2FiredRef.current) {
      fw2FiredRef.current = true;
      onFireworks?.();
    }

    // 8.1s 渐显左侧电影海报大标题
    if (t >= 8.1 && !posterNotifiedRef.current) {
      posterNotifiedRef.current = true;
      onPhaseChange?.('poster');
    }

    // 13.4s 自动完成开场，丝滑切入交互模式
    if (t >= 13.4 && !doneNotifiedRef.current) {
      doneNotifiedRef.current = true;
      onPhaseChange?.('done');
      return;
    }

    // 多段式电影运镜路径
    const isLandscape = size.width / Math.max(1, size.height) > 1.12;

    if (t < 1.75) {
      // 第一幕：凝视双倾斜星环旋转内收
      const p = smoothstep(0, 1.75, t);
      desiredPos.set(Math.sin(t * 0.4) * 0.6, THREE.MathUtils.lerp(3.6, 3.1, p), THREE.MathUtils.lerp(17.8, 16.0, p));
      desiredTarget.set(0, 0.55, 0);
    } else if (t < 3.0) {
      // 第二幕：超新星耀斑爆发 + 镜头微震拉远俯瞰蓝金星河展开
      const p = smoothstep(1.75, 3.0, t);
      const shake = Math.max(0, 1 - (t - 1.75) * 1.9);
      const sx = Math.sin(t * 48) * 0.14 * shake;
      const sy = Math.cos(t * 53) * 0.11 * shake;
      desiredPos.set(sx, THREE.MathUtils.lerp(3.1, 4.6, p) + sy, THREE.MathUtils.lerp(16.0, 21.8, p));
      desiredTarget.set(0, THREE.MathUtils.lerp(0.55, -0.4, p), 0);
    } else if (t < 6.8) {
      // 第三幕：环绕优雅运镜欣赏粒子喷泉盘旋织成蛋糕与丝绸光带
      const p = smoothstep(3.0, 6.8, t);
      const angle = THREE.MathUtils.lerp(-0.24, 0.14, p);
      const dist = THREE.MathUtils.lerp(21.8, 20.8, p);
      desiredPos.set(Math.sin(angle) * dist, THREE.MathUtils.lerp(4.6, 2.8, p), Math.cos(angle) * dist);
      desiredTarget.set(0, THREE.MathUtils.lerp(-0.4, 0.65, p), 0);
    } else {
      // 第四/五幕：顶星点亮 → 全景拉远并右移主体，为左侧电影大标题留出深邃星海烟花画幅
      const p = smoothstep(6.8, 9.6, t);
      const drift = Math.sin((t - 6.8) * 0.45) * 0.45;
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
        // 竖屏手机构图：蛋糕居中偏下，标题置于上方深空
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
      // 展示数字蜡烛时旋转略放缓，方便正面欣赏数字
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
      <IntroRevealGroup revealRef={introRefs.decorRevealRef}>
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
        <ZodiacSnake
          mode={mode}
          audioData={audioData}
          handData={handData}
          candlesLit={candlesLit}
          onCuteSnakeTap={onCuteSnakeTap}
        />
        {images.length > 0 && (
          <PhotoGallery handData={handData} setHovered={setHovered} images={images} />
        )}
      </IntroRevealGroup>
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

  // 开场演出 60fps 共享进度 ref（避免触发 React 重渲染）
  const timeRef = useRef(introActive ? 0 : 20);
  const galaxyRevealRef = useRef(introActive ? 0.08 : 1);
  const cakeAssembleRef = useRef(introActive ? 0 : 1);
  const ribbonRevealRef = useRef(introActive ? 0 : 1);
  const candlesRevealRef = useRef(introActive ? 0 : 1);
  const decorRevealRef = useRef(introActive ? 0 : 1);
  const crownStarRevealRef = useRef(introActive ? 0 : 1);

  const introRefs = useMemo<IntroRefs>(
    () => ({
      timeRef,
      galaxyRevealRef,
      cakeAssembleRef,
      ribbonRevealRef,
      candlesRevealRef,
      decorRevealRef,
      crownStarRevealRef,
    }),
    []
  );

  return (
    <div className="w-full h-screen relative" style={{ background: COLOR_PALETTE.bg }}>
      <Canvas
        camera={{ position: [0, 1.9, 22.5], fov: 45 }}
        gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.1 }}
        dpr={[1, 2]}
      >
        <color attach="background" args={['#080512']} />
        <fog attach="fog" args={['#080512', 28, 82]} />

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

        <ambientLight intensity={0.48} />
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

        <IntroRevealGroup revealRef={decorRevealRef}>
          <PartyDecor
            mode={props.mode}
            audioData={props.audioData}
            lite={lite}
            onGiftBoxTap={props.onGiftBoxTap}
          />
          <ConfettiFall count={lite ? 320 : 900} />
        </IntroRevealGroup>

        <Fireworks trigger={fireworkTrigger} lite={lite} />
        <WishStars wishes={wishes} onSelectWish={onSelectWish} />

        <Stars radius={115} depth={52} count={lite ? 1400 : 3800} factor={3.5} saturation={0.32} fade speed={0.45} />

        {!lite && (
          <EffectComposer enableNormalPass={false}>
            <Bloom luminanceThreshold={0.22} mipmapBlur intensity={1.04} radius={0.76} />
            <Vignette eskil={false} offset={0.18} darkness={0.74} />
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
