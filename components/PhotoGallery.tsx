import React, { useRef, useMemo, useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Image } from '@react-three/drei';
import * as THREE from 'three';
import { GalleryPhoto, Gesture, HandData } from '../types';
import { getHaloGlowTexture } from '../lib/starTextures';

interface Props {
  handData: HandData;
  setHovered: (hovered: boolean) => void;
  images: GalleryPhoto[];
}

const CARD_BASE_SCALE = 1.48;
const CARD_ZOOM_SCALE = 2.9;
const STRIP_HEIGHT = 0.27;

/** 按画布宽度智能换行（最多 2 行，超出以省略号收尾），支持中英文混排 */
function wrapCaptionLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let current = '';

  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      if (lines.length >= 2) break;
      continue;
    }
    const next = current + ch;
    if (ctx.measureText(next).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (lines.length >= 2) break;
    } else {
      current = next;
    }
  }
  if (current && lines.length < 2) {
    lines.push(current);
  } else if (lines.length === 2 && current) {
    let second = lines[1];
    while (second.length > 1 && ctx.measureText(second + '…').width > maxWidth) {
      second = second.slice(0, -1);
    }
    lines[1] = second + '…';
  }
  return lines;
}

/** 3D 拍立得相纸底部字幕条（动态适配照片宽度，自动换行且释放贴图无内存泄漏） */
const PolaroidCaptionStrip: React.FC<{ caption: string; width: number; y: number }> = ({
  caption,
  width,
  y,
}) => {
  const texture = useMemo(() => {
    const w = Math.max(360, Math.round(512 * width));
    const h = 140;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // 丝绒深紫渐变拍立得底纸
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0.0, '#211131');
    bg.addColorStop(1.0, '#13091f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 顶部细香槟金分隔微线
    const lineGrad = ctx.createLinearGradient(20, 0, w - 20, 0);
    lineGrad.addColorStop(0.0, 'rgba(255, 216, 155, 0)');
    lineGrad.addColorStop(0.5, 'rgba(255, 216, 155, 0.5)');
    lineGrad.addColorStop(1.0, 'rgba(255, 216, 155, 0)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(20, 2, w - 40, 2);

    // 柔和暖白衬线体配文
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const trimmed = caption.trim();
    const charLen = Array.from(trimmed).length;
    const fontSize = charLen <= 6 ? 40 : charLen <= 12 ? 32 : 26;
    ctx.font = `600 ${fontSize}px "Noto Serif SC", "Songti SC", "Microsoft YaHei", Georgia, serif`;

    const lines = wrapCaptionLines(ctx, trimmed, w - 60);

    ctx.fillStyle = '#fff5e6';
    ctx.shadowColor = 'rgba(255, 198, 138, 0.52)';
    ctx.shadowBlur = 9;

    if (lines.length === 1) {
      ctx.fillText(lines[0], w / 2, h / 2 + 2);
    } else if (lines.length >= 2) {
      ctx.fillText(lines[0], w / 2, h * 0.36 + 2);
      ctx.fillText(lines[1], w / 2, h * 0.69 + 2);
    }

    // 两侧点缀极细香槟小星点
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 216, 155, 0.62)';
    ctx.font = '16px serif';
    ctx.fillText('✦', 20, h / 2 + 2);
    ctx.fillText('✦', w - 20, h / 2 + 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [caption, width]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <mesh position={[0, y, 0.002]}>
      <planeGeometry args={[width, STRIP_HEIGHT]} />
      <meshBasicMaterial map={texture} side={THREE.DoubleSide} />
    </mesh>
  );
};

const PhotoGallery: React.FC<Props> = ({ handData, setHovered, images }) => {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const haloTex = useMemo(() => getHaloGlowTexture(), []);

  // 自动探测每张照片的自然宽高比，确保竖图/横图都不变形、不裁切
  const [aspectMap, setAspectMap] = useState<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    images.forEach((photo) => {
      if (aspectMap[photo.id]) return;
      const img = new window.Image();
      img.onload = () => {
        if (!alive || !img.naturalWidth || !img.naturalHeight) return;
        const ratio = THREE.MathUtils.clamp(img.naturalWidth / img.naturalHeight, 0.55, 1.8);
        setAspectMap((prev) => (prev[photo.id] ? prev : { ...prev, [photo.id]: ratio }));
      };
      img.src = photo.url;
    });
    return () => { alive = false; };
  }, [images, aspectMap]);

  // 按照片 ID 缓存空间位置，修改文字或增删照片时其余卡片保持稳定
  const positionsCache = useRef<Map<string, { initialPos: THREE.Vector3; rotation: THREE.Euler }>>(new Map());

  const photoConfig = useMemo(() => {
    return images.map((photo, i) => {
      const cached = positionsCache.current.get(photo.id);
      if (cached) return { photo, ...cached };
      const angle = (i / Math.max(1, images.length)) * Math.PI * 2 + 0.28;
      const radius = 8.45;
      const waveY = Math.sin(i * 1.75) * 1.95 + (i % 2 === 0 ? 0.35 : -0.4);
      const entry = {
        initialPos: new THREE.Vector3(Math.sin(angle) * radius, waveY, Math.cos(angle) * radius),
        rotation: new THREE.Euler(0, angle, 0),
      };
      positionsCache.current.set(photo.id, entry);
      return { photo, ...entry };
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
        forwardVec.set(0, 0, -6.5).applyQuaternion(camera.quaternion);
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

  const barThick = 0.034;

  return (
    <group ref={groupRef}>
      {photoConfig.map(({ photo, initialPos, rotation }, i) => {
        const caption = photo.caption?.trim() || '';
        const hasCaption = caption.length > 0;

        // 按真实比例计算照片尺寸（保持面积视觉均衡，竖图挺拔、横图舒展）
        const aspect = aspectMap[photo.id] ?? 1;
        const photoW = Math.sqrt(aspect) * 1.02;
        const photoH = (1 / Math.sqrt(aspect)) * 1.02;

        const photoOffsetY = hasCaption ? STRIP_HEIGHT / 2 : 0;
        const halfW = photoW / 2 + 0.02;
        const topY = photoOffsetY + photoH / 2 + 0.02;
        const bottomY = hasCaption
          ? photoOffsetY - photoH / 2 - STRIP_HEIGHT - 0.02
          : -(photoH / 2 + 0.02);
        const totalH = topY - bottomY;
        const midY = (topY + bottomY) / 2;

        return (
          <group
            key={photo.id}
            name="photo_container"
            position={initialPos}
            rotation={rotation}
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
            <sprite position={[0, midY, -0.05]} scale={[photoW * 1.72, totalH * 1.65, 1]}>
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

            {/* 按真实比例展示的照片主体 */}
            <Image
              url={photo.url}
              position={[0, photoOffsetY, 0]}
              scale={[photoW, photoH]}
              transparent
              opacity={0.98}
              side={THREE.DoubleSide}
            />

            {/* 照片下方拍立得配文条 */}
            {hasCaption && (
              <PolaroidCaptionStrip
                caption={caption}
                width={photoW}
                y={photoOffsetY - photoH / 2 - STRIP_HEIGHT / 2}
              />
            )}

            {/* 精致纤细香槟金镶边画框 + 四角小金珠 */}
            <group>
              <mesh position={[0, topY, 0]}>
                <boxGeometry args={[halfW * 2 + barThick, barThick, 0.028]} />
                <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
              </mesh>
              <mesh position={[0, bottomY, 0]}>
                <boxGeometry args={[halfW * 2 + barThick, barThick, 0.028]} />
                <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
              </mesh>
              <mesh position={[-halfW, midY, 0]}>
                <boxGeometry args={[barThick, totalH, 0.028]} />
                <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
              </mesh>
              <mesh position={[halfW, midY, 0]}>
                <boxGeometry args={[barThick, totalH, 0.028]} />
                <meshStandardMaterial color="#f6d288" metalness={0.94} roughness={0.18} envMapIntensity={2.0} />
              </mesh>

              {/* 四角精致珍珠金饰 */}
              {[
                [-halfW, topY],
                [halfW, topY],
                [-halfW, bottomY],
                [halfW, bottomY],
              ].map(([cx, cy], cIdx) => (
                <mesh key={cIdx} position={[cx, cy, 0.008]}>
                  <sphereGeometry args={[0.028, 10, 10]} />
                  <meshPhysicalMaterial color="#fff3d6" metalness={0.85} roughness={0.12} clearcoat={0.9} />
                </mesh>
              ))}
            </group>
          </group>
        );
      })}
    </group>
  );
};

export default PhotoGallery;
