import React, { useState, Suspense, useEffect, useMemo, useRef, useCallback } from 'react';
import { AppMode, Gesture, HandData, AudioData, SceneConfig, GalleryPhoto } from './types';
import Experience from './components/Experience';
import UIOverlay from './components/UIOverlay';
import HandController from './components/HandController';
import AudioHandler, { BUILTIN_MUSICBOX_URL } from './components/AudioHandler';
import CinematicTitleOverlay, { CinematicPhase } from './components/CinematicTitleOverlay';
import BlessingMeteors from './components/BlessingMeteors';
import {
  LetterCardModal,
  WishComposerModal,
  WishDetailToast,
  ShareGiftModal,
} from './components/BirthdayModals';
import { PARTICLE_COUNT, COLOR_PALETTE } from './constants';
import { saveImage, deleteImage, loadImages, updateImageCaption } from './lib/imageStore';
import {
  BirthdayGiftConfig,
  WishItem,
  parseGiftFromUrl,
  loadLocalGiftConfig,
  saveLocalGiftConfig,
  loadWishes,
  saveWishes,
} from './lib/shareConfig';
import { MicBlowDetector } from './lib/micBlowDetector';
import { playWishChime } from './lib/soundEffects';
import { parseVaultKeyFromUrl, loadEncryptedVaultPhotos } from './lib/photoVault';

const DEFAULT_AUDIO_NAME = '八音盒 · 祝你生日快乐';
const REMOVED_DEFAULTS_KEY = 'bc_removed_defaults';
const LOCAL_CAPTIONS_KEY = 'bc_local_photo_captions';

/** 轻量模式：?lite=1 时降低粒子与后处理开销，适配低性能设备 */
const LITE_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('lite');

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>(AppMode.CAKE);
  const [isPlaying, setIsPlaying] = useState(true);
  const [candlesLit, setCandlesLit] = useState(true);
  const [wishTrigger, setWishTrigger] = useState(0);
  const [fireworkTrigger, setFireworkTrigger] = useState(0);
  const [wishBannerVisible, setWishBannerVisible] = useState(false);
  const [bannerText, setBannerText] = useState('');

  // 专属生日定制配置（优先读取 URL 分享参数，其次本地存储）
  const [giftConfig, setGiftConfig] = useState<BirthdayGiftConfig | null>(
    () => parseGiftFromUrl() ?? loadLocalGiftConfig()
  );
  // 通过 #gift=... 分享链接打开时视为收礼人视角，隐藏「定制送给TA」入口
  const [isRecipientView, setIsRecipientView] = useState<boolean>(
    () => Boolean(parseGiftFromUrl())
  );
  // 加密相册密钥（来自 URL hash 中的 &k=...）
  const [vaultKey, setVaultKey] = useState<string | null>(
    () => parseVaultKeyFromUrl()
  );

  // 星空心愿列表
  const [wishes, setWishes] = useState<WishItem[]>(() => loadWishes());
  const [selectedWish, setSelectedWish] = useState<WishItem | null>(null);

  // 弹窗状态
  const [showWishModal, setShowWishModal] = useState(false);
  const [showLetterModal, setShowLetterModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [hasOpenedLetter, setHasOpenedLetter] = useState(false);

  // 麦克风真实吹气状态
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [blowStrength, setBlowStrength] = useState(0);
  const [blowProgress, setBlowProgress] = useState(0);

  const micDetectorRef = useRef<MicBlowDetector | null>(null);
  const wishTimerRef = useRef<number | null>(null);
  const postBlowModalTimerRef = useRef<number | null>(null);
  const lastExtinguishAtRef = useRef<number>(0);
  const lastGestureWishRef = useRef<number>(0);
  const giftConfigRef = useRef(giftConfig);
  useEffect(() => { giftConfigRef.current = giftConfig; }, [giftConfig]);

  // 监听 URL hash 变化（直接粘贴分享链接时实时生效）
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseGiftFromUrl();
      setIsRecipientView(Boolean(parsed));
      if (parsed) setGiftConfig(parsed);
      setVaultKey(parseVaultKeyFromUrl());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleUpdateGiftConfig = useCallback((next: BirthdayGiftConfig | null) => {
    setGiftConfig(next);
    saveLocalGiftConfig(next);
  }, []);

  // 停止麦克风检测并清零风力
  const stopMicBlow = useCallback(() => {
    micDetectorRef.current?.stop();
    micDetectorRef.current = null;
    setMicActive(false);
    setBlowStrength(0);
    setBlowProgress(0);
  }, []);

  // 吹灭蜡烛核心仪式：熄灭火焰 → 触发星光烟雾与3D烟花 → 延迟弹出星光贺卡或许愿卡
  const extinguishCandles = useCallback(() => {
    stopMicBlow();
    lastExtinguishAtRef.current = Date.now();
    setCandlesLit(false);
    setWishTrigger((t) => t + 1);
    setFireworkTrigger((t) => t + 1);
    setBannerText('✨ 烛光已熄，烟花为你绽放 · 愿你巳巳如意、万事胜意 ✨');
    setWishBannerVisible(true);

    if (wishTimerRef.current) window.clearTimeout(wishTimerRef.current);
    wishTimerRef.current = window.setTimeout(() => setWishBannerVisible(false), 4800);

    if (postBlowModalTimerRef.current) window.clearTimeout(postBlowModalTimerRef.current);
    // 先留出 4.6 秒完整欣赏两波鎏金菊花与五彩垂柳烟花，再优雅浮现火漆印生日信笺
    postBlowModalTimerRef.current = window.setTimeout(() => {
      if (giftConfigRef.current?.letter) {
        setShowLetterModal(true);
      } else {
        setShowWishModal(true);
      }
    }, 4600);
  }, [stopMicBlow]);

  const relightCandles = useCallback(() => {
    // 防止吹灭瞬间手快连点立刻重燃而取消生日信笺弹出
    if (Date.now() - lastExtinguishAtRef.current < 900) return;
    if (wishTimerRef.current) window.clearTimeout(wishTimerRef.current);
    if (postBlowModalTimerRef.current) window.clearTimeout(postBlowModalTimerRef.current);
    setWishBannerVisible(false);
    setCandlesLit(true);
    setBlowStrength(0);
    setBlowProgress(0);
  }, []);

  const handleToggleCandles = useCallback(() => {
    if (candlesLit) {
      extinguishCandles();
    } else {
      relightCandles();
    }
  }, [candlesLit, extinguishCandles, relightCandles]);

  // 开启 / 关闭麦克风吹气灭蜡烛
  const handleToggleMic = useCallback(async () => {
    if (micActive) {
      stopMicBlow();
      return;
    }
    setMicError(null);
    const detector = new MicBlowDetector(
      ({ strength, progress }) => {
        setBlowStrength(strength);
        setBlowProgress(progress);
      },
      () => {
        extinguishCandles();
      }
    );
    micDetectorRef.current = detector;
    try {
      await detector.start();
      setMicActive(true);
    } catch (err: any) {
      micDetectorRef.current = null;
      setMicActive(false);
      const msg =
        err?.name === 'NotAllowedError'
          ? '未获得麦克风权限，可点击“吹灭蜡烛”按钮代替'
          : '当前设备无法开启麦克风，可点击按钮或蜡烛吹灭';
      setMicError(msg);
      window.setTimeout(() => setMicError(null), 4200);
    }
  }, [micActive, stopMicBlow, extinguishCandles]);

  useEffect(() => {
    return () => {
      micDetectorRef.current?.stop();
      if (wishTimerRef.current) window.clearTimeout(wishTimerRef.current);
      if (postBlowModalTimerRef.current) window.clearTimeout(postBlowModalTimerRef.current);
    };
  }, []);

  // 提交心愿：保存到本地 + 升空3D星灯 + 绽放烟花 + 晶莹音效
  const handleSubmitWish = useCallback((text: string) => {
    const newWish: WishItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text,
      createdAt: Date.now(),
    };
    setWishes((prev) => {
      const next = [...prev, newWish].slice(-24);
      saveWishes(next);
      return next;
    });
    setShowWishModal(false);
    playWishChime();
    setFireworkTrigger((t) => t + 1);
  }, []);

  // 点击蛋糕上的任意一只小萌蛇：播放晶莹音效并弹出该小萌蛇的专属祝福
  const handleCuteSnakeTap = useCallback((blessing: string) => {
    playWishChime();
    setBannerText(blessing);
    setWishBannerVisible(true);
    if (wishTimerRef.current) window.clearTimeout(wishTimerRef.current);
    wishTimerRef.current = window.setTimeout(() => setWishBannerVisible(false), 3600);
  }, []);

  // 点击底座任意一只丝绒礼盒：掀盖拆盲盒惊喜（隐藏款礼盒同步加放一场 3D 烟花）
  const handleGiftBoxTap = useCallback((surprise: string, triggerFirework?: boolean) => {
    setBannerText(surprise);
    setWishBannerVisible(true);
    if (triggerFirework) {
      setFireworkTrigger((t) => t + 1);
    }
    if (wishTimerRef.current) window.clearTimeout(wishTimerRef.current);
    wishTimerRef.current = window.setTimeout(() => setWishBannerVisible(false), 4400);
  }, []);

  const handleDeleteWish = useCallback((id: string) => {
    setWishes((prev) => {
      const next = prev.filter((w) => w.id !== id);
      saveWishes(next);
      return next;
    });
    setSelectedWish(null);
  }, []);

  // 用户上传的照片与拍立得配文（持久化到 IndexedDB）+ 本地 `图/` 文件夹自动读取的私密照片
  const [userImages, setUserImages] = useState<GalleryPhoto[]>([]);
  const [localPhotos, setLocalPhotos] = useState<GalleryPhoto[]>([]);
  const [localCaptions, setLocalCaptions] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(LOCAL_CAPTIONS_KEY) || '{}'); }
    catch { return {}; }
  });
  const [removedDefaults, setRemovedDefaults] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(REMOVED_DEFAULTS_KEY) || '[]'); }
    catch { return []; }
  });

  useEffect(() => {
    let alive = true;
    loadImages()
      .then(imgs => {
        if (!alive || imgs.length === 0) return;
        setUserImages(
          imgs.map(i => ({
            id: i.id,
            url: URL.createObjectURL(i.blob),
            caption: i.caption || '',
          }))
        );
      })
      .catch(() => {});

    return () => { alive = false; };
  }, []);

  // 加载预设相册：若链接带加密密钥 `&k=...` 则解密 `./vault/`，否则回退读取本地 `图/` 目录
  useEffect(() => {
    let alive = true;
    const createdBlobUrls: string[] = [];

    if (vaultKey) {
      loadEncryptedVaultPhotos(vaultKey)
        .then((items) => {
          if (!alive) {
            items.forEach((p) => URL.revokeObjectURL(p.url));
            return;
          }
          items.forEach((p) => createdBlobUrls.push(p.url));
          setLocalPhotos(items);
        })
        .catch(() => {});
    } else {
      fetch('./local-photos/manifest.json')
        .then((res) => (res.ok ? res.json() : []))
        .then((items: GalleryPhoto[]) => {
          if (!alive || !Array.isArray(items)) return;
          setLocalPhotos(items);
        })
        .catch(() => {});
    }

    return () => {
      alive = false;
      createdBlobUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [vaultKey]);

  // 合并本地 `图/` 照片（未被手动隐藏的）与通过面板上传的照片
  const galleryImages = useMemo<GalleryPhoto[]>(() => {
    const visibleLocals = localPhotos
      .filter((p) => !removedDefaults.includes(p.id))
      .map((p) => ({
        ...p,
        caption: p.id in localCaptions ? localCaptions[p.id] : (p.caption || ''),
      }));
    return [...visibleLocals, ...userImages];
  }, [localPhotos, removedDefaults, localCaptions, userImages]);

  const [handTrackingEnabled, setHandTrackingEnabled] = useState(false);
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [introPhase, setIntroPhase] = useState<CinematicPhase>('opening');
  const [introRunId, setIntroRunId] = useState(0);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const [experienceKey, setExperienceKey] = useState(0);

  const handleSkipIntro = useCallback(() => {
    setIntroPhase('done');
    setShowIntro(false);
    setSoundBlocked(false);
  }, []);

  const handleIntroPhaseChange = useCallback((phase: CinematicPhase) => {
    setIntroPhase(phase);
    if (phase === 'done') {
      setShowIntro(false);
    }
  }, []);

  const handleReplayIntro = useCallback(() => {
    setMode(AppMode.CAKE);
    setCandlesLit(true);
    setShowLetterModal(false);
    setShowWishModal(false);
    setShowShareModal(false);
    setIntroPhase('opening');
    setIntroRunId((n) => n + 1);
    setShowIntro(true);
  }, []);

  // 音频状态：优先自动加载本地 `音乐/` 文件夹中的曲目，不存在时回退至内置八音盒
  const [defaultAudio, setDefaultAudio] = useState<{ url: string; name: string }>({
    url: BUILTIN_MUSICBOX_URL,
    name: DEFAULT_AUDIO_NAME,
  });
  const [audioUrl, setAudioUrl] = useState<string>('');
  const [audioName, setAudioName] = useState<string>(DEFAULT_AUDIO_NAME);

  useEffect(() => {
    let alive = true;
    fetch('./local-audio/manifest.json')
      .then((res) => (res.ok ? res.json() : []))
      .then((list: { name: string; url: string }[]) => {
        if (!alive) return;
        if (Array.isArray(list) && list.length > 0 && list[0]?.url) {
          const track = { url: list[0].url, name: list[0].name || DEFAULT_AUDIO_NAME };
          setDefaultAudio(track);
          setAudioUrl((prev) => prev || track.url);
          setAudioName((prev) => (prev === DEFAULT_AUDIO_NAME ? track.name : prev));
        } else {
          setAudioUrl((prev) => prev || BUILTIN_MUSICBOX_URL);
        }
      })
      .catch(() => {
        if (!alive) return;
        setAudioUrl((prev) => prev || BUILTIN_MUSICBOX_URL);
      });
    return () => { alive = false; };
  }, []);

  // 场景配置（超高密 GPU 碎钻星光粒子 + 法式高定甜点与珍珠链）
  const [config, setConfig] = useState<SceneConfig>({
    particleCount: LITE_MODE ? 10000 : PARTICLE_COUNT,
    berryCount: LITE_MODE ? 24 : 54,
    pearlCount: LITE_MODE ? 72 : 180,
    particleColor1: COLOR_PALETTE.primary,
    particleColor2: COLOR_PALETTE.secondary,
    berryColor1: '#ff7aa8',
    berryColor2: '#fff3e6',
    pearlColor: '#fae4bc',
  });

  const [handData, setHandData] = useState<HandData>({
    x: 0.5,
    y: 0.5,
    gesture: Gesture.IDLE,
    isPresent: false,
  });

  const [audioData, setAudioData] = useState<AudioData>({
    averageFrequency: 0,
    frequencyData: new Uint8Array(0),
  });

  // 比耶手势触发吹灭/重燃蜡烛（带 2.2 秒防抖冷却）
  useEffect(() => {
    if (!handTrackingEnabled || handData.gesture !== Gesture.VICTORY) return;
    const now = Date.now();
    if (now - lastGestureWishRef.current > 2200) {
      lastGestureWishRef.current = now;
      handleToggleCandles();
    }
  }, [handTrackingEnabled, handData.gesture, handleToggleCandles]);

  // 兜底：嵌入环境以 0 尺寸加载时重挂 3D 画布
  useEffect(() => {
    let tries = 0;
    let badStreak = 0;
    let remounts = 0;
    const id = setInterval(() => {
      tries++;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const c = document.querySelector('#root canvas') as HTMLCanvasElement | null;
      if (!c || vw === 0 || vh === 0) {
        if (tries > 240) clearInterval(id);
        return;
      }
      const styleW = parseFloat(getComputedStyle(c).width) || 0;
      const styleH = parseFloat(getComputedStyle(c).height) || 0;
      const sized = styleW > 301 && styleH > vh * 0.5;
      if (sized) {
        clearInterval(id);
        return;
      }
      badStreak++;
      window.dispatchEvent(new Event('resize'));
      if (badStreak >= 3) {
        badStreak = 0;
        if (remounts < 5) {
          remounts++;
          setExperienceKey(k => k + 1);
        }
      }
      if (tries > 240) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const anyModalOpen = showWishModal || showLetterModal || showShareModal;

  const handleMouseMove = (e: React.MouseEvent) => {
    if (handData.isPresent && handTrackingEnabled) return;
    const x = e.clientX / window.innerWidth;
    const y = e.clientY / window.innerHeight;
    // 左键点击/拖动仅用于自由旋转与交互，不触发粒子爆炸
    setHandData(prev => ({
      ...prev,
      x,
      y,
      gesture: Gesture.HOVER,
      isPresent: !anyModalOpen,
    }));
  };

  const handleMouseLeave = () => {
    if (handTrackingEnabled && handData.isPresent) return;
    setHandData(prev => ({ ...prev, isPresent: false, gesture: Gesture.IDLE }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files).filter(f => f.type.startsWith('image/'));
      const newItems = await Promise.all(files.map(async (f) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await saveImage({ id, name: f.name, blob: f, caption: '' }).catch(() => {});
        return { id, url: URL.createObjectURL(f), caption: '' };
      }));
      setUserImages(prev => [...prev, ...newItems]);
    }
    e.target.value = '';
  };

  const handleUpdateImageCaption = useCallback((id: string, caption: string) => {
    if (id.startsWith('local:')) {
      setLocalCaptions((prev) => {
        const next = { ...prev, [id]: caption };
        try { localStorage.setItem(LOCAL_CAPTIONS_KEY, JSON.stringify(next)); } catch {}
        return next;
      });
      return;
    }
    setUserImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, caption } : item))
    );
    updateImageCaption(id, caption).catch(() => {});
  }, []);

  const handleRemoveImage = (idOrUrl: string) => {
    const item = userImages.find(u => u.id === idOrUrl || u.url === idOrUrl);
    if (item) {
      deleteImage(item.id).catch(() => {});
      URL.revokeObjectURL(item.url);
      setUserImages(prev => prev.filter(u => u.id !== item.id));
    } else {
      setRemovedDefaults(prev => {
        const next = [...prev, idOrUrl];
        try { localStorage.setItem(REMOVED_DEFAULTS_KEY, JSON.stringify(next)); } catch {}
        return next;
      });
    }
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      const newUrl = URL.createObjectURL(file);
      setAudioUrl(newUrl);
      setAudioName(file.name);
      setIsPlaying(true);
    }
    e.target.value = '';
  };

  const handleResetAudio = () => {
    setAudioUrl(defaultAudio.url);
    setAudioName(defaultAudio.name);
    setIsPlaying(true);
  };

  return (
    <div
      className="w-full h-screen text-white overflow-hidden relative"
      style={{ background: COLOR_PALETTE.bg }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div
        className={`absolute inset-0 z-20 pointer-events-none transition-opacity duration-700 ${
          showIntro ? 'opacity-0 invisible' : 'opacity-100 visible'
        }`}
      >
        <UIOverlay
          mode={mode}
          setMode={setMode}
          gesture={handData.gesture}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          handData={handData}
          config={config}
          setConfig={setConfig}
          onImageUpload={handleImageUpload}
          galleryImages={galleryImages}
          onRemoveImage={handleRemoveImage}
          onUpdateImageCaption={handleUpdateImageCaption}
          audioName={audioName}
          isCustomAudio={Boolean(audioUrl) && audioUrl !== defaultAudio.url}
          onAudioUpload={handleAudioUpload}
          onResetAudio={handleResetAudio}
          handTrackingEnabled={handTrackingEnabled}
          onToggleHandTracking={() => {
            const next = !handTrackingEnabled;
            setHandTrackingEnabled(next);
            if (!next) {
              setHandData({ x: 0.5, y: 0.5, gesture: Gesture.IDLE, isPresent: false });
            }
          }}
          candlesLit={candlesLit}
          onToggleCandles={handleToggleCandles}
          wishBannerVisible={wishBannerVisible}
          bannerText={bannerText}
          giftConfig={giftConfig}
          isRecipientView={isRecipientView}
          onUpdateGiftConfig={handleUpdateGiftConfig}
          micActive={micActive}
          micError={micError}
          blowStrength={blowStrength}
          blowProgress={blowProgress}
          onToggleMic={handleToggleMic}
          wishCount={wishes.length}
          hasOpenedLetter={hasOpenedLetter}
          onOpenWishModal={() => {
            if (postBlowModalTimerRef.current) window.clearTimeout(postBlowModalTimerRef.current);
            setShowWishModal(true);
          }}
          onOpenLetterModal={() => {
            if (postBlowModalTimerRef.current) window.clearTimeout(postBlowModalTimerRef.current);
            setShowLetterModal(true);
          }}
          onOpenShareModal={() => setShowShareModal(true)}
          onLaunchFireworks={() => setFireworkTrigger((t) => t + 1)}
          onReplayIntro={handleReplayIntro}
        />
      </div>

      {/* A+B 结合：动态随机配对的星光「流星衔语」祝福弹幕 */}
      <BlessingMeteors
        wishes={wishes}
        recipientName={giftConfig?.name}
        age={giftConfig?.age}
        visible={!showIntro}
      />

      {/* 许愿卡 / 火漆印星光贺卡 / 一键定制分享弹窗 / 星空心愿重温 */}
      {showLetterModal && giftConfig?.letter && (
        <LetterCardModal
          gift={giftConfig}
          onClose={() => setShowLetterModal(false)}
          onOpened={() => setHasOpenedLetter(true)}
          onProceedToWish={() => {
            setShowLetterModal(false);
            setShowWishModal(true);
          }}
        />
      )}

      {showWishModal && (
        <WishComposerModal
          onSubmit={handleSubmitWish}
          onClose={() => setShowWishModal(false)}
        />
      )}

      {selectedWish && (
        <WishDetailToast
          wish={selectedWish}
          onClose={() => setSelectedWish(null)}
          onDelete={handleDeleteWish}
        />
      )}

      {showShareModal && (
        <ShareGiftModal
          currentGift={giftConfig}
          onApplyGift={handleUpdateGiftConfig}
          onPreviewLetter={(draft) => {
            setShowShareModal(false);
            setGiftConfig(draft);
            setShowLetterModal(true);
          }}
          onClose={() => setShowShareModal(false)}
        />
      )}

      <AudioHandler
        isPlaying={isPlaying}
        audioUrl={audioUrl}
        onAudioUpdate={setAudioData}
        onAutoplayBlocked={() => setSoundBlocked(true)}
      />

      {handTrackingEnabled && (
        <HandController
          onHandUpdate={setHandData}
          showCamera={true}
        />
      )}

      <Suspense
        fallback={
          <div
            className="absolute inset-0 flex items-center justify-center font-display italic text-lg tracking-widest animate-pulse"
            style={{ color: COLOR_PALETTE.primary }}
          >
            Lighting up the Birthday Cake...
          </div>
        }
      >
        <Experience
          key={experienceKey}
          mode={mode}
          audioData={audioData}
          handData={handData}
          config={config}
          images={galleryImages}
          age={giftConfig?.age}
          candlesLit={candlesLit}
          blowStrength={blowStrength}
          blowProgress={blowProgress}
          wishTrigger={wishTrigger}
          fireworkTrigger={fireworkTrigger}
          wishes={wishes}
          onToggleCandles={handleToggleCandles}
          onSelectWish={setSelectedWish}
          onCuteSnakeTap={handleCuteSnakeTap}
          onGiftBoxTap={handleGiftBoxTap}
          introActive={showIntro}
          introRunId={introRunId}
          letterModalOpen={showLetterModal}
          onIntroPhaseChange={handleIntroPhaseChange}
          onIntroFireworks={() => setFireworkTrigger((t) => t + 1)}
        />
      </Suspense>

      <CinematicTitleOverlay
        active={showIntro}
        phase={introPhase}
        soundBlocked={soundBlocked}
        recipientName={giftConfig?.name}
        onUnlockSound={() => {
          setSoundBlocked(false);
          setIsPlaying(true);
        }}
        onSkip={handleSkipIntro}
      />
    </div>
  );
};

export default App;
