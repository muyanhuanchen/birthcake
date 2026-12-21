import React, { useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Image } from '@react-three/drei';
import * as THREE from 'three';
import { Gesture, HandData } from '../types';
import { getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  handData: HandData;
  setHovered: (hovered: boolean) => void;
  images: string[];
}

const CARD_BASE_SCALE = 1.38;
const CARD_ZOOM_SCALE = 2.75;

const PhotoGallery: React.FC<Props> = ({ handData, setHovered, images }) => {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  // 按 URL 缓存位置，增删照片时其余卡片保持稳定；高度采用波浪错落排布更优雅
  const positionsCache = useRef<Map<string, { initialPos: THREE.Vector3; rotation: THREE.Euler }>>(new Map());

  const photoConfig = useMemo(() => {
    return images.map((url, i) => {
      const cached = positionsCache.current.get(url);
      if (cached) return { url, ...cached };
      const angle = (i / Math.max(1, images.length)) * Math.PI * 2 + 0.28;
      const radius = 8.45;
      // 波浪式高低错落（避免随机重叠），朝向蛋糕外侧（正面文字不镜像）
      const waveY = Math.sin(i * 1.75) * 2.25 + (i % 2 === 0 ? 0.35 : -0.45);
      const entry = {
        initialPos: new THREE.Vector3(Math.sin(angle) * radius, waveY, Math.cos(angle) * radius),
        rotation: new THREE.Euler(0, angle, 0),
      };
      positionsCache.current.set(url, entry);
      return { url, ...entry };
    });
  }, [images]);

  const activePhotoIndex = useRef<number>(-1);
  const clickedPhotoIndex = useRef<number>(-1);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const pointer = useMemo(() => new THREE.Vector2(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const parentWorldQuat = useMemo(() => new THREE.Quaternion(), []);
  const forwardVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const dt = Math.min(delta, 0.05);

    pointer.set(handData.x * 2 - 1, -(handData.y * 2) + 1);
    raycaster.setFromCamera(pointer, camera);

    const photos = groupRef.current.children.filter((c) => c.name === 'photo_container');
    const intersects = raycaster.intersectObjects(photos, true);

    if (intersects.length > 0) {
      setHovered(true);
      if (handData.gesture === Gesture.PINCH && activePhotoIndex.current === -1) {
        let obj: THREE.Object3D | null = intersects[0].object;
        while (obj && obj.name !== 'photo_container') {
          obj = obj.parent;
        }
        if (obj) {
          const idx = parseInt(obj.userData.index);
          if (!isNaN(idx)) activePhotoIndex.current = idx;
        }
      }
    } else {
      setHovered(false);
    }

    if (handData.gesture !== Gesture.PINCH) {
      activePhotoIndex.current = -1;
    }

    groupRef.current.children.forEach((child, i) => {
      if (child.name !== 'photo_container') return;
      const config = photoConfig[i];
      if (!config) return;

      const isGrabbed = i === activePhotoIndex.current || i === clickedPhotoIndex.current;

      let targetPos = config.initialPos.clone();
      let targetRot = config.rotation.clone();
      let targetScale = CARD_BASE_SCALE;

      if (isGrabbed && groupRef.current) {
        forwardVec.set(0, 0, -6.2).applyQuaternion(camera.quaternion);
        const worldTargetPos = camera.position.clone().add(forwardVec);
        targetPos = groupRef.current.worldToLocal(worldTargetPos);

        const projectedWorldPos = groupRef.current.localToWorld(targetPos.clone());
        dummy.position.copy(projectedWorldPos);
        dummy.lookAt(camera.position);

        groupRef.current.getWorldQuaternion(parentWorldQuat);
        const relativeQuat = parentWorldQuat.clone().invert().multiply(dummy.quaternion);
        targetRot = new THREE.Euler().setFromQuaternion(relativeQuat);
        targetScale = CARD_ZOOM_SCALE;
      } else {
        // 轻盈悬浮呼吸感
        targetPos.y += Math.sin(state.clock.elapsedTime * 1.15 + i * 1.3) * 0.16;
      }

      child.position.lerp(targetPos, dt * 5.2);

      if (Math.abs(child.rotation.y - targetRot.y) > Math.PI) {
        if (targetRot.y > child.rotation.y) child.rotation.y += Math.PI * 2;
        else child.rotation.y -= Math.PI * 2;
      }

      child.rotation.x = THREE.MathUtils.lerp(child.rotation.x, targetRot.x, dt * 5.2);
      child.rotation.y = THREE.MathUtils.lerp(child.rotation.y, targetRot.y, dt * 5.2);
      child.rotation.z = THREE.MathUtils.lerp(child.rotation.z, targetRot.z, dt * 5.2);

      const newScale = THREE.MathUtils.lerp(child.scale.x, targetScale, dt * 5.2);
      child.scale.setScalar(newScale);
    });
  });

  const frameHalf = 0.525;
  const barThick = 0.034;

  return (
    <group ref={groupRef}>
      {photoConfig.map((config, i) => (
        <group
          key={config.url}
          name="photo_container"
          position={config.initialPos}
          rotation={config.rotation}
          scale={[CARD_BASE_SCALE, CARD_BASE_SCALE, CARD_BASE_SCALE]}
          userData={{ index: i }}
          onClick={(e) => {
            e.stopPropagation();
            clickedPhotoIndex.current = clickedPhotoIndex.current === i ? -1 : i;
          }}
          onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = 'auto'; }}
        >
          {/* 卡片背后淡淡玫瑰香槟星晕 */}
          <sprite position={[0, 0, -0.05]} scale={[1.72, 1.72, 1]}>
            <spriteMaterial
              map={haloTex}
              color={i % 2 === 0 ? '#ffd296' : '#ff9cc0'}
              transparent
              opacity={0.22}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </sprite>

          {/* 照片 / 烫金蛇年幸运签主体 */}
          <Image
            url={config.url}
            transparent
            opacity={0.96}
            side={THREE.DoubleSide}
          />

          {/* 精致纤细香槟金镶边画框 + 四角小金珠 */}
          <group>
            <mesh position={[0, frameHalf, 0]}>
              <boxGeometry args={[frameHalf * 2 + barThick, barThick, 0.028]} />
              <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
            </mesh>
            <mesh position={[0, -frameHalf, 0]}>
              <boxGeometry args={[frameHalf * 2 + barThick, barThick, 0.028]} />
              <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
            </mesh>
            <mesh position={[-frameHalf, 0, 0]}>
              <boxGeometry args={[barThick, frameHalf * 2, 0.028]} />
              <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
            </mesh>
            <mesh position={[frameHalf, 0, 0]}>
              <boxGeometry args={[barThick, frameHalf * 2, 0.028]} />
              <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
            </mesh>

            {/* 四角精致珍珠金饰 */}
            {[
              [-frameHalf, frameHalf],
              [frameHalf, frameHalf],
              [-frameHalf, -frameHalf],
              [frameHalf, -frameHalf],
            ].map(([cx, cy], cIdx) => (
              <mesh key={cIdx} position={[cx, cy, 0.008]}>
                <sphereGeometry args={[0.028, 10, 10]} />
                <meshPhysicalMaterial color="#fff3d6" metalness={0.85} roughness={0.12} clearcoat={0.9} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  );
};

export default PhotoGallery;
