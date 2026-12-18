import React, { useState, useRef } from 'react';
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
import { AppMode, AudioData, HandData, Gesture, SceneConfig } from '../types';
import { COLOR_PALETTE } from '../constants';
import { WishItem } from '../lib/shareConfig';
import * as THREE from 'three';

interface Props {
  mode: AppMode;
  audioData: AudioData;
  handData: HandData;
  config: SceneConfig;
  images: string[];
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
}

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
      <PhotoGallery handData={handData} setHovered={setHovered} images={images} />
    </group>
  );
};

const Experience: React.FC<Props> = (props) => {
  const { handData, fireworkTrigger, wishes, onSelectWish, age } = props;
  const [, setHovered] = useState(false);

  const lite = new URLSearchParams(window.location.search).has('lite');

  const cursorX = (handData.x * 2) - 1;
  const cursorY = -(handData.y * 2) + 1;

  return (
    <div className="w-full h-screen relative" style={{ background: COLOR_PALETTE.bg }}>
      <Canvas
        camera={{ position: [0, 2.2, 22], fov: 45 }}
        gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
        dpr={[1, 2]}
      >
        <color attach="background" args={[COLOR_PALETTE.bg]} />
        <fog attach="fog" args={[COLOR_PALETTE.bg, 16, 58]} />

        <ambientLight intensity={0.45} />
        <directionalLight position={[-12, 14, -8]} intensity={0.55} color="#d6b8ff" />
        <pointLight position={[10, 5, 11]} intensity={14} distance={42} decay={2} color="#ffb899" />

        <Environment resolution={256}>
          <group>
            <Lightformer intensity={3.0} position={[0, 5, 9]} scale={[10, 6, 1]} color="#ffe0b2" />
            <Lightformer intensity={1.6} position={[-8, 3, -6]} rotation-y={Math.PI / 3} scale={[7, 4, 1]} color="#ffb3ce" />
            <Lightformer intensity={0.9} position={[0, 9, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} color="#fff6e8" />
            <Lightformer intensity={0.55} position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[10, 10, 1]} color="#4d2c59" />
          </group>
        </Environment>

        {/* 有数字蜡烛时初始朝向正面，确保一眼看清岁数 */}
        <group rotation={[0, age ? 0 : -Math.PI / 6, 0]}>
          <SceneContent {...props} setHovered={setHovered} />
        </group>

        <Ground />
        <ConfettiFall count={lite ? 380 : 1200} />
        <Fireworks trigger={fireworkTrigger} lite={lite} />
        <WishStars wishes={wishes} onSelectWish={onSelectWish} />

        <Stars radius={110} depth={50} count={lite ? 1500 : 3800} factor={3.5} saturation={0.2} fade speed={0.5} />

        {!lite && (
          <EffectComposer enableNormalPass={false}>
            <Bloom luminanceThreshold={0.32} mipmapBlur intensity={0.85} radius={0.65} />
            <Vignette eskil={false} offset={0.18} darkness={0.82} />
          </EffectComposer>
        )}

        <OrbitControls
          enableZoom={true}
          enablePan={false}
          enableRotate={true}
          maxDistance={45}
          minDistance={8}
          maxPolarAngle={Math.PI * 0.54}
          autoRotate={false}
        />

        {handData.isPresent && (
          <mesh position={[cursorX * 10, cursorY * 10, 5]}>
            <ringGeometry args={[0.1, 0.125, 32]} />
            <meshBasicMaterial color={handData.gesture === Gesture.PINCH ? '#ff7aa2' : '#ffd89b'} />
          </mesh>
        )}
      </Canvas>
    </div>
  );
};

export default Experience;
