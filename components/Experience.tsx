import React, { useState, useRef, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars, Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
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
}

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

    // 深邃丝绒暗夜紫渐变（更贴近开场暗夜丝绒质感，凸显高密碎钻星光对比度）
    vec3 bottomCol = vec3(0.032, 0.016, 0.062); // #080410
    vec3 midCol    = vec3(0.072, 0.034, 0.112); // #12091d
    vec3 topCol    = vec3(0.098, 0.048, 0.138); // #190c23

    vec3 col = mix(bottomCol, midCol, smoothstep(0.08, 0.52, h));
    col = mix(col, topCol, smoothstep(0.52, 0.96, h));

    // 地平线微弱玫瑰暖雾
    float horizonGlow = exp(-pow((dir.y + 0.04) * 3.4, 2.0));
    col += vec3(0.065, 0.020, 0.045) * horizonGlow;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/** 丝绒暗夜渐变穹顶 + 蛋糕后方暖粉星雾光晕 */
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
        <sphereGeometry args={[85, 32, 24]} />
      </mesh>

      {/* 蛋糕中心柔和玫瑰星云雾光（衬托碎钻粒子主体） */}
      <sprite position={[0, -0.4, -4]} scale={[26, 22, 1]} renderOrder={-5}>
        <spriteMaterial
          map={haloTex}
          color="#a8487c"
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      <sprite position={[0, 2.8, -3]} scale={[15, 13, 1]} renderOrder={-4}>
        <spriteMaterial
          map={haloTex}
          color="#e89a78"
          transparent
          opacity={0.14}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
};

const SceneContent: React.FC<Props & { setHovered: (h: boolean) => void }> = ({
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
      />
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
      <GarlandLights mode={mode} audioData={audioData} handData={handData} />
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
    </group>
  );
};

const Experience: React.FC<Props> = (props) => {
  const { fireworkTrigger, wishes, onSelectWish, age } = props;
  const [, setHovered] = useState(false);

  const lite = new URLSearchParams(window.location.search).has('lite');

  return (
    <div className="w-full h-screen relative" style={{ background: COLOR_PALETTE.bg }}>
      <Canvas
        camera={{ position: [0, 1.9, 22.5], fov: 45 }}
        gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
        dpr={[1, 2]}
      >
        <color attach="background" args={['#0d0618']} />
        <fog attach="fog" args={['#0d0618', 24, 68]} />

        <VelvetAtmosphere />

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
          <SceneContent {...props} setHovered={setHovered} />
        </group>

        <Ground lite={lite} />
        <PartyDecor
          mode={props.mode}
          audioData={props.audioData}
          lite={lite}
          onGiftBoxTap={props.onGiftBoxTap}
        />
        <ConfettiFall count={lite ? 320 : 900} />
        <Fireworks trigger={fireworkTrigger} lite={lite} />
        <WishStars wishes={wishes} onSelectWish={onSelectWish} />

        <Stars radius={105} depth={45} count={lite ? 1200 : 2800} factor={3.2} saturation={0.25} fade speed={0.45} />

        {!lite && (
          <EffectComposer enableNormalPass={false}>
            <Bloom luminanceThreshold={0.26} mipmapBlur intensity={0.92} radius={0.72} />
            <Vignette eskil={false} offset={0.2} darkness={0.72} />
          </EffectComposer>
        )}

        <OrbitControls
          enableZoom={true}
          enablePan={false}
          enableRotate={true}
          maxDistance={45}
          minDistance={8}
          maxPolarAngle={Math.PI * 0.56}
          autoRotate={false}
        />
      </Canvas>
    </div>
  );
};

export default Experience;
