import React, { useState, useRef, useEffect } from 'react';
import {
  Music,
  Hand,
  Settings,
  X,
  Upload,
  Image as ImageIcon,
  Trash2,
  Plus,
  Volume2,
  Sparkles,
  Camera,
  Calendar,
  Flame,
  RotateCcw,
  Mic,
  MicOff,
  Gift,
  MailOpen,
  Star,
} from 'lucide-react';
import { AppMode, Gesture, HandData, SceneConfig, GalleryPhoto } from '../types';
import { BirthdayGiftConfig, formatOrdinalAge } from '../lib/shareConfig';
import { SnakeStarCrest } from './BirthdayModals';

/** 自定义生日日期的实时倒计时 */
const useBirthdayCountdown = (month?: number, day?: number) => {
  const calc = () => {
    if (!month || !day) return null;
    const now = new Date();
    const isToday = now.getMonth() + 1 === month && now.getDate() === day;
    if (isToday) {
      return { isToday: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
    }
    const year = now.getFullYear();
    let target = new Date(year, month - 1, day, 0, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target = new Date(year + 1, month - 1, day, 0, 0, 0);
    }
    const diff = Math.max(0, target.getTime() - now.getTime());
    return {
      isToday: false,
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff % 86400000) / 3600000),
      minutes: Math.floor((diff % 3600000) / 60000),
      seconds: Math.floor((diff % 60000) / 1000),
    };
  };

  const [time, setTime] = useState(calc);
  useEffect(() => {
    setTime(calc());
    if (!month || !day) return;
    const id = setInterval(() => setTime(calc()), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, day]);

  return time;
};

interface Props {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  gesture: Gesture;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  handData: HandData;
  config: SceneConfig;
  setConfig: React.Dispatch<React.SetStateAction<SceneConfig>>;
  onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  galleryImages: GalleryPhoto[];
  onRemoveImage: (id: string) => void;
  onUpdateImageCaption: (id: string, caption: string) => void;
  audioName?: string;
  isCustomAudio: boolean;
  onAudioUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetAudio: () => void;
  handTrackingEnabled: boolean;
  onToggleHandTracking: () => void;
  candlesLit: boolean;
  onToggleCandles: () => void;
  wishBannerVisible: boolean;
  bannerText?: string;
  giftConfig: BirthdayGiftConfig | null;
  isRecipientView?: boolean;
  onUpdateGiftConfig: (next: BirthdayGiftConfig | null) => void;
  micActive: boolean;
  micError: string | null;
  blowStrength: number;
  blowProgress: number;
  onToggleMic: () => void;
  wishCount: number;
  hasOpenedLetter?: boolean;
  onOpenWishModal: () => void;
  onOpenLetterModal: () => void;
  onOpenShareModal: () => void;
  onLaunchFireworks: () => void;
  onReplayIntro?: () => void;
}

const UIOverlay: React.FC<Props> = ({
  mode,
  setMode,
  gesture,
  isPlaying,
  setIsPlaying,
  handData,
  config,
  setConfig,
  onImageUpload,
  galleryImages,
  onRemoveImage,
  onUpdateImageCaption,
  audioName,
  isCustomAudio,
  onAudioUpload,
  onResetAudio,
  handTrackingEnabled,
  onToggleHandTracking,
  candlesLit,
  onToggleCandles,
  wishBannerVisible,
  bannerText,
  giftConfig,
  isRecipientView = false,
  onUpdateGiftConfig,
  micActive,
  micError,
  blowStrength,
  blowProgress,
  onToggleMic,
  wishCount,
  hasOpenedLetter = false,
  onOpenWishModal,
  onOpenLetterModal,
  onOpenShareModal,
  onLaunchFireworks,
  onReplayIntro,
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const now = new Date();
  const [draftMonth, setDraftMonth] = useState<number>(giftConfig?.month ?? now.getMonth() + 1);
  const [draftDay, setDraftDay] = useState<number>(giftConfig?.day ?? now.getDate());
  const [draftName, setDraftName] = useState<string>(giftConfig?.name ?? '');
  const [draftAge, setDraftAge] = useState<string>(giftConfig?.age ? String(giftConfig.age) : '');

  useEffect(() => {
    if (showDatePicker) {
      setDraftMonth(giftConfig?.month ?? new Date().getMonth() + 1);
      setDraftDay(giftConfig?.day ?? new Date().getDate());
      setDraftName(giftConfig?.name ?? '');
      setDraftAge(giftConfig?.age ? String(giftConfig.age) : '');
    }
  }, [showDatePicker, giftConfig]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const countdown = useBirthdayCountdown(giftConfig?.month, giftConfig?.day);

  const handleConfigChange = (key: keyof SceneConfig, value: string | number) => {
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  const handleSaveBirthday = () => {
    const maxDay = new Date(2024, draftMonth, 0).getDate();
    const clampedDay = Math.min(maxDay, Math.max(1, draftDay));
    const parsedAge = parseInt(draftAge, 10);
    const validAge = Number.isFinite(parsedAge) && parsedAge >= 1 && parsedAge <= 999 ? parsedAge : undefined;
    const next: BirthdayGiftConfig = {
      ...(giftConfig ?? { name: '' }),
      month: draftMonth,
      day: clampedDay,
      name: draftName.trim(),
      age: validAge,
    };
    onUpdateGiftConfig(next);
    setDraftDay(clampedDay);
    setShowDatePicker(false);
  };

  const handleClearDate = () => {
    if (!giftConfig) {
      setShowDatePicker(false);
      return;
    }
    const next: BirthdayGiftConfig = {
      ...giftConfig,
      month: undefined,
      day: undefined,
    };
    const hasRemaining = Boolean(next.name || next.age || next.letter || next.from);
    onUpdateGiftConfig(hasRemaining ? next : null);
    setShowDatePicker(false);
  };

  const gold = '#ffd89b';
  const pink = '#ff7aa2';
  const daysInDraftMonth = new Date(2024, draftMonth, 0).getDate();

  return (
    <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-5 md:p-8">

      {/* 吹灭蜡烛 / 逗小萌蛇 / 拆礼盒的醒目星光祝福横幅 */}
      {wishBannerVisible && (
        <div className="fixed top-9 left-1/2 -translate-x-1/2 z-40 pointer-events-none max-w-[92vw] animate-in fade-in slide-in-from-top-4">
          <div
            className="px-7 sm:px-9 py-3.5 sm:py-4 rounded-2xl backdrop-blur-xl border text-center"
            style={{
              background: 'linear-gradient(135deg, rgba(46, 20, 62, 0.94), rgba(24, 12, 38, 0.95))',
              borderColor: 'rgba(255, 216, 155, 0.78)',
              boxShadow: '0 14px 48px rgba(0, 0, 0, 0.68), 0 0 42px rgba(255, 142, 184, 0.48), inset 0 1px 0 rgba(255, 244, 224, 0.25)',
            }}
          >
            <div
              className="text-sm sm:text-base md:text-lg font-semibold tracking-[0.14em] leading-relaxed"
              style={{
                color: '#fff8ec',
                textShadow: '0 0 14px rgba(255, 210, 148, 0.45)',
              }}
            >
              {bannerText || '✨ 烛光已熄，烟花为你绽放 · 愿所有美好如期而至 ✨'}
            </div>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="flex justify-between items-start pointer-events-auto gap-4">
        {/* Title + Custom Birthday Countdown + Quick Actions */}
        <div className="flex flex-col items-start gap-3.5">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <SnakeStarCrest size={22} color={gold} />
              <span className="text-[11px] tracking-[0.34em] font-semibold" style={{ color: 'rgba(255,216,155,0.8)' }}>
                ZODIAC SNAKE · MAKE A WISH
              </span>
            </div>
            <h1 className="font-display italic text-3xl sm:text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-pink-200 to-rose-300 tracking-tight drop-shadow-lg">
              {giftConfig?.age ? `Happy ${formatOrdinalAge(giftConfig.age)} Birthday` : 'Happy Birthday'}
            </h1>
            <p className="text-xs md:text-sm mt-2 tracking-[0.24em]" style={{ color: 'rgba(255,235,225,0.68)' }}>
              {giftConfig?.name
                ? `给 ${giftConfig.name} 的专属生日蛋糕 · 灵蛇衔星，巳巳如意`
                : '灵蛇衔星 · 璀璨生日蛋糕 · 愿你巳巳如意'}
            </p>

            {/* 自定义生日倒计时 */}
            {(countdown || !isRecipientView) && (
            <div className="relative mt-3.5">
              <div className="flex items-center gap-2 flex-wrap">
                {countdown ? (
                  countdown.isToday ? (
                    isRecipientView ? (
                      <div
                        className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-md text-xs font-semibold tracking-wider select-none"
                        style={{
                          borderColor: 'rgba(255,122,162,0.55)',
                          background: 'rgba(255,122,162,0.16)',
                          color: '#ffe8ee',
                          boxShadow: '0 0 20px rgba(255,122,162,0.28)',
                        }}
                      >
                        <span>🎂 就是今天 · 祝你生日快乐！</span>
                        <Calendar size={12} style={{ color: gold }} />
                      </div>
                    ) : (
                      <button
                        onClick={() => setShowDatePicker(!showDatePicker)}
                        className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-md text-xs font-semibold tracking-wider transition-all hover:brightness-110 cursor-pointer"
                        style={{
                          borderColor: 'rgba(255,122,162,0.55)',
                          background: 'rgba(255,122,162,0.16)',
                          color: '#ffe8ee',
                          boxShadow: '0 0 20px rgba(255,122,162,0.28)',
                        }}
                        title="点击修改生日日期"
                      >
                        <span>🎂 就是今天 · 祝你生日快乐！</span>
                        <Calendar size={12} style={{ color: gold }} />
                      </button>
                    )
                  ) : (
                    <>
                      {isRecipientView ? (
                        <div
                          className="flex items-center gap-1.5 px-2 py-1 rounded-md border backdrop-blur-md text-[11px] select-none"
                          style={{
                            borderColor: 'rgba(255,216,155,0.32)',
                            background: 'rgba(255,216,155,0.08)',
                            color: gold,
                          }}
                        >
                          <Calendar size={12} />
                          <span>{giftConfig?.month}月{giftConfig?.day}日</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => setShowDatePicker(!showDatePicker)}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-md border backdrop-blur-md text-[11px] transition-colors cursor-pointer"
                          style={{
                            borderColor: 'rgba(255,216,155,0.32)',
                            background: 'rgba(255,216,155,0.08)',
                            color: gold,
                          }}
                          title="点击修改生日日期"
                        >
                          <Calendar size={12} />
                          <span>{giftConfig?.month}月{giftConfig?.day}日</span>
                        </button>
                      )}
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className="px-2 py-1 rounded-md border backdrop-blur-md" style={{ borderColor: 'rgba(255,216,155,0.3)', background: 'rgba(255,216,155,0.08)', color: gold }}>
                          {countdown.days} 天
                        </span>
                        <span className="px-2 py-1 rounded-md border backdrop-blur-md" style={{ borderColor: 'rgba(255,216,155,0.3)', background: 'rgba(255,216,155,0.08)', color: gold }}>
                          {String(countdown.hours).padStart(2, '0')} 时
                        </span>
                        <span className="px-2 py-1 rounded-md border backdrop-blur-md" style={{ borderColor: 'rgba(255,216,155,0.3)', background: 'rgba(255,216,155,0.08)', color: gold }}>
                          {String(countdown.minutes).padStart(2, '0')} 分
                        </span>
                        <span className="px-2 py-1 rounded-md border backdrop-blur-md" style={{ borderColor: 'rgba(255,216,155,0.3)', background: 'rgba(255,216,155,0.08)', color: gold }}>
                          {String(countdown.seconds).padStart(2, '0')} 秒
                        </span>
                      </div>
                    </>
                  )
                ) : (
                  <button
                    onClick={() => setShowDatePicker(!showDatePicker)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-full border backdrop-blur-md text-xs tracking-wider transition-all hover:brightness-110 cursor-pointer"
                    style={{
                      borderColor: 'rgba(255,216,155,0.35)',
                      background: 'rgba(255,216,155,0.09)',
                      color: gold,
                    }}
                  >
                    <Calendar size={13} />
                    <span>设置生日倒计时</span>
                  </button>
                )}
              </div>

              {/* 生日日期、昵称与岁数快捷设置弹窗 */}
              {!isRecipientView && showDatePicker && (
                <div
                  data-ui-modal="true"
                  className="absolute top-10 left-0 w-72 rounded-xl p-4 backdrop-blur-xl z-50 animate-in fade-in slide-in-from-top-4"
                  style={{
                    background: 'rgba(20, 12, 32, 0.95)',
                    border: '1px solid rgba(255, 216, 155, 0.32)',
                    boxShadow: '0 14px 40px rgba(0, 0, 0, 0.7)',
                  }}
                >
                  <div className="flex justify-between items-center mb-3 border-b pb-2" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                    <h3 className="text-xs tracking-widest font-semibold" style={{ color: gold }}>设置生日与数字蜡烛</h3>
                    <button onClick={() => setShowDatePicker(false)} style={{ color: 'rgba(255,255,255,0.45)' }} className="hover:text-white cursor-pointer">
                      <X size={14} />
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>月份</label>
                        <select
                          value={draftMonth}
                          onChange={(e) => setDraftMonth(Number(e.target.value))}
                          className="w-full rounded-lg px-2 py-1.5 border text-xs outline-none"
                          style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.25)', color: '#fff3e4' }}
                        >
                          {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                            <option key={m} value={m} style={{ background: '#180f26', color: '#fff3e4' }}>
                              {m} 月
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex-1">
                        <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>日期</label>
                        <select
                          value={Math.min(draftDay, daysInDraftMonth)}
                          onChange={(e) => setDraftDay(Number(e.target.value))}
                          className="w-full rounded-lg px-2 py-1.5 border text-xs outline-none"
                          style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.25)', color: '#fff3e4' }}
                        >
                          {Array.from({ length: daysInDraftMonth }, (_, i) => i + 1).map(d => (
                            <option key={d} value={d} style={{ background: '#180f26', color: '#fff3e4' }}>
                              {d} 日
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>寿星昵称</label>
                        <input
                          type="text"
                          maxLength={16}
                          placeholder="如：小星"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          className="w-full rounded-lg px-2.5 py-1.5 border text-xs outline-none"
                          style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.25)', color: '#fff3e4' }}
                        />
                      </div>
                      <div className="w-20">
                        <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.5)' }}>岁数蜡烛</label>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          placeholder="24"
                          value={draftAge}
                          onChange={(e) => setDraftAge(e.target.value)}
                          className="w-full rounded-lg px-2 py-1.5 border text-xs outline-none"
                          style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.25)', color: '#fff3e4' }}
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={handleSaveBirthday}
                        className="flex-1 py-1.5 rounded-lg font-semibold transition-all cursor-pointer"
                        style={{ background: 'rgba(255,216,155,0.2)', border: '1px solid rgba(255,216,155,0.6)', color: gold }}
                      >
                        保存设置
                      </button>
                      {giftConfig?.month && (
                        <button
                          onClick={handleClearDate}
                          className="px-3 py-1.5 rounded-lg border transition-colors cursor-pointer"
                          style={{ borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.55)' }}
                        >
                          清除日期
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            )}
          </div>

          {/* 快捷工具胶囊行：回忆相册 + 定制送给TA + 星愿数量 + 拆开信笺 */}
          <div className="flex flex-wrap items-center gap-2 relative">
            <div className="relative">
              <button
                onClick={() => setShowGallery(!showGallery)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs tracking-wider transition-all duration-300 backdrop-blur-md cursor-pointer"
                style={showGallery
                  ? { background: 'rgba(255,216,155,0.16)', borderColor: 'rgba(255,216,155,0.6)', color: gold, boxShadow: '0 0 18px rgba(255,216,155,0.25)' }
                  : { background: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.16)', color: 'rgba(255,255,255,0.7)' }}
              >
                <ImageIcon size={13} />
                <span>回忆相册</span>
              </button>

              {showGallery && (
                <div
                  data-ui-modal="true"
                  className="absolute top-10 left-0 w-80 rounded-xl p-4 backdrop-blur-xl z-50 animate-in fade-in slide-in-from-top-4"
                  style={{ background: 'rgba(20,12,32,0.94)', border: '1px solid rgba(255,216,155,0.28)', boxShadow: '0 12px 40px rgba(0,0,0,0.68)' }}
                >
                  <div className="flex justify-between items-center mb-3 border-b pb-2" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
                    <h3 className="text-xs tracking-widest font-semibold" style={{ color: gold }}>回忆相册</h3>
                    <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.45)' }}>{galleryImages.length} 张</span>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={onImageUpload}
                    className="hidden"
                    multiple
                    accept="image/*"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2 mb-3 flex items-center justify-center gap-1.5 border border-dashed rounded-lg text-xs transition-colors hover:bg-white/5 cursor-pointer"
                    style={{ borderColor: 'rgba(255,216,155,0.35)', color: gold }}
                  >
                    <Plus size={14} />
                    <span>添加回忆照片</span>
                  </button>

                  {galleryImages.length > 0 ? (
                    <div className="space-y-2.5 max-h-[320px] overflow-y-auto custom-scrollbar pr-0.5 mb-2.5">
                      {galleryImages.map((photo, idx) => (
                        <div
                          key={photo.id}
                          className="flex items-start gap-2.5 p-2 rounded-lg border"
                          style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,216,155,0.16)' }}
                        >
                          <div
                            className="relative w-14 h-14 rounded-md overflow-hidden border shrink-0"
                            style={{ borderColor: 'rgba(255,216,155,0.25)' }}
                          >
                            <img
                              src={photo.url}
                              alt={`photo-${idx}`}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <div className="flex-1 min-w-0 flex flex-col gap-1">
                            <input
                              type="text"
                              maxLength={40}
                              value={photo.caption || ''}
                              onChange={(e) => onUpdateImageCaption(photo.id, e.target.value)}
                              placeholder="在照片下方写一句话…"
                              className="w-full rounded-md px-2 py-1.5 text-[11px] border outline-none"
                              style={{
                                background: 'rgba(12,6,22,0.65)',
                                borderColor: 'rgba(255,216,155,0.25)',
                                color: '#fff5e8',
                              }}
                            />
                            <div className="flex items-center justify-between text-[10px]" style={{ color: 'rgba(255,255,255,0.38)' }}>
                              <span>{(photo.caption || '').length}/40</span>
                              <button
                                type="button"
                                onClick={() => onRemoveImage(photo.id)}
                                className="inline-flex items-center gap-0.5 hover:text-rose-300 transition-colors cursor-pointer"
                                style={{ color: '#ff8ea8' }}
                              >
                                <Trash2 size={11} />
                                <span>删除</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="py-5 text-center text-[11px] rounded-lg border border-dashed mb-2.5"
                      style={{ borderColor: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.42)' }}
                    >
                      上传照片后可为每张写下专属配文
                    </div>
                  )}

                  <div className="text-[10px] text-center" style={{ color: 'rgba(255,255,255,0.38)' }}>
                    配文将实时显示在 3D 拍立得照片下方，点击照片可放大细看
                  </div>
                </div>
              )}
            </div>

            {!isRecipientView && (
              <button
                onClick={onOpenShareModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs tracking-wider transition-all duration-300 backdrop-blur-md hover:brightness-115 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, rgba(255,122,162,0.18), rgba(255,216,155,0.15))',
                  borderColor: 'rgba(255,168,192,0.48)',
                  color: '#ffe8ee',
                }}
              >
                <Gift size={13} style={{ color: pink }} />
                <span>定制送给TA</span>
              </button>
            )}

            {giftConfig?.letter && (
              <button
                onClick={onOpenLetterModal}
                className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs tracking-wider transition-all duration-300 backdrop-blur-md hover:brightness-115 cursor-pointer"
                style={{
                  background: !candlesLit && !hasOpenedLetter ? 'rgba(255,122,162,0.22)' : 'rgba(255,216,155,0.14)',
                  borderColor: !candlesLit && !hasOpenedLetter ? 'rgba(255,156,192,0.75)' : 'rgba(255,216,155,0.52)',
                  color: gold,
                  boxShadow: !candlesLit && !hasOpenedLetter ? '0 0 16px rgba(255,122,162,0.38)' : undefined,
                }}
              >
                <MailOpen size={13} />
                <span>生日信笺</span>
                {!candlesLit && !hasOpenedLetter && (
                  <span className="relative flex h-2 w-2 ml-0.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-pink-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-pink-400" />
                  </span>
                )}
              </button>
            )}

            {wishCount > 0 && (
              <button
                onClick={onOpenWishModal}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs tracking-wider transition-all duration-300 backdrop-blur-md hover:brightness-115 cursor-pointer"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  borderColor: 'rgba(255,216,155,0.3)',
                  color: 'rgba(255,232,200,0.88)',
                }}
                title="点击继续许愿，或直接点击夜空中的星灯重温愿望"
              >
                <Star size={12} style={{ color: gold }} />
                <span>{wishCount} 颗星愿</span>
              </button>
            )}
          </div>
        </div>

        {/* Right controls */}
        <div className="flex flex-col items-end gap-2">
          <div
            className="backdrop-blur-md border px-3 py-2 rounded-xl flex items-center gap-4 text-xs"
            style={{ background: 'rgba(20,12,32,0.62)', borderColor: 'rgba(255,216,155,0.26)', color: 'rgba(255,216,155,0.92)' }}
          >
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-pink-400 animate-pulse inline-block"></span>
              <span>{mode === AppMode.CAKE ? '生日蛋糕模式' : '星光漂浮模式'}</span>
            </div>
            {handTrackingEnabled && (
              <>
                <div className="w-px h-3" style={{ background: 'rgba(255,216,155,0.3)' }}></div>
                <div className="flex items-center gap-2">
                  <Hand size={13} style={{ color: gesture === Gesture.HOVER || gesture === Gesture.IDLE ? undefined : pink }} />
                  <span style={{ color: gesture === Gesture.HOVER || gesture === Gesture.IDLE ? undefined : pink }}>
                    {gesture === Gesture.VICTORY
                      ? '许愿'
                      : gesture === Gesture.PINCH || gesture === Gesture.OPEN
                        ? '绽放'
                        : '悬停'}
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={onToggleHandTracking}
              className="p-2 rounded-xl border backdrop-blur-md transition-all flex items-center gap-2 cursor-pointer"
              style={handTrackingEnabled
                ? { background: 'rgba(255,216,155,0.16)', borderColor: 'rgba(255,216,155,0.6)', color: gold }
                : { background: 'rgba(20,12,32,0.62)', borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' }}
              title="手势控制（需要摄像头，比耶手势可吹灭/点亮蜡烛）"
            >
              <Camera size={16} />
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="p-2 rounded-xl border backdrop-blur-md transition-all cursor-pointer"
              style={showSettings
                ? { background: 'rgba(255,216,155,0.16)', borderColor: 'rgba(255,216,155,0.6)', color: gold }
                : { background: 'rgba(20,12,32,0.62)', borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.6)' }}
              title="生日布置"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div
          data-ui-modal="true"
          className="absolute top-28 right-6 w-80 rounded-2xl p-5 pointer-events-auto backdrop-blur-xl transition-all animate-in fade-in slide-in-from-right-10 overflow-y-auto max-h-[70vh] custom-scrollbar"
          style={{ background: 'rgba(20,12,32,0.92)', border: '1px solid rgba(255,216,155,0.3)', boxShadow: '0 12px 40px rgba(0,0,0,0.65)' }}
        >
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-display italic text-base font-semibold" style={{ color: gold }}>生日布置</h3>
            <button onClick={() => setShowSettings(false)} style={{ color: 'rgba(255,255,255,0.45)' }} className="hover:text-white transition-colors cursor-pointer">
              <X size={16} />
            </button>
          </div>

          <div className="space-y-6">
            {/* Music */}
            <div className="space-y-3">
              <div className="text-xs tracking-widest font-semibold pb-1 border-b" style={{ color: 'rgba(255,255,255,0.52)', borderColor: 'rgba(255,255,255,0.08)' }}>生日音乐</div>
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs border transition-all cursor-pointer"
                style={isPlaying
                  ? { background: 'rgba(255,122,162,0.16)', borderColor: 'rgba(255,122,162,0.6)', color: '#ffa6c0' }
                  : { borderColor: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.72)' }}
              >
                <Music size={14} className={isPlaying ? 'animate-bounce' : ''} />
                {isPlaying ? '暂停音乐' : '播放音乐'}
              </button>

              <div className="rounded-xl p-2.5 border" style={{ background: 'rgba(255,255,255,0.04)', borderColor: 'rgba(255,255,255,0.08)' }}>
                <div className="flex items-center gap-2 mb-2">
                  <Volume2 size={12} style={{ color: gold }} />
                  <div className="text-[10px] truncate max-w-[210px]" style={{ color: 'rgba(255,216,155,0.85)' }}>
                    {audioName || '八音盒 · 祝你生日快乐'}
                  </div>
                </div>
                <input
                  type="file"
                  ref={audioInputRef}
                  onChange={onAudioUpload}
                  className="hidden"
                  accept="audio/*"
                />
                <div className="flex gap-1.5">
                  <button
                    onClick={() => audioInputRef.current?.click()}
                    className="flex-1 text-[10px] py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                    style={{ background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.68)' }}
                  >
                    <Upload size={10} /> 上传本地音乐
                  </button>
                  {isCustomAudio && (
                    <button
                      onClick={onResetAudio}
                      className="px-2.5 text-[10px] py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      style={{ background: 'rgba(255,216,155,0.12)', color: gold }}
                      title="切换回内置八音盒版《祝你生日快乐》"
                    >
                      <RotateCcw size={10} /> 八音盒
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Mode */}
            <div className="space-y-3">
              <div className="text-xs tracking-widest font-semibold pb-1 border-b" style={{ color: 'rgba(255,255,255,0.52)', borderColor: 'rgba(255,255,255,0.08)' }}>展示模式</div>
              <div className="flex gap-2">
                <button
                  onClick={() => setMode(AppMode.CAKE)}
                  className="flex-1 py-2 rounded-xl text-xs border transition-all cursor-pointer"
                  style={mode === AppMode.CAKE
                    ? { background: 'rgba(255,216,155,0.16)', borderColor: 'rgba(255,216,155,0.6)', color: gold }
                    : { borderColor: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.55)' }}
                >
                  生日蛋糕
                </button>
                <button
                  onClick={() => setMode(AppMode.FLOAT)}
                  className="flex-1 py-2 rounded-xl text-xs border transition-all cursor-pointer"
                  style={mode === AppMode.FLOAT
                    ? { background: 'rgba(255,216,155,0.16)', borderColor: 'rgba(255,216,155,0.6)', color: gold }
                    : { borderColor: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.55)' }}
                >
                  星光漂浮
                </button>
              </div>
              {onReplayIntro && (
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(false);
                    onReplayIntro();
                  }}
                  className="w-full py-2 rounded-xl text-xs border transition-all flex items-center justify-center gap-1.5 hover:brightness-115 cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, rgba(132, 212, 255, 0.14), rgba(255, 216, 155, 0.16))',
                    borderColor: 'rgba(255, 216, 155, 0.45)',
                    color: '#fff2dc',
                  }}
                >
                  <Sparkles size={13} style={{ color: gold }} />
                  <span>重播「鎏金星河」开场大片</span>
                </button>
              )}
            </div>

            {/* Particles */}
            <div className="space-y-3">
              <div className="text-xs tracking-widest font-semibold pb-1 border-b" style={{ color: 'rgba(255,255,255,0.52)', borderColor: 'rgba(255,255,255,0.08)' }}>星光粒子</div>
              <div className="space-y-2">
                <label className="flex justify-between text-xs" style={{ color: 'rgba(255,255,255,0.72)' }}>
                  <span>数量：{config.particleCount}</span>
                </label>
                <input
                  type="range" min="10000" max="80000" step="4000"
                  value={config.particleCount}
                  onChange={(e) => handleConfigChange('particleCount', parseInt(e.target.value))}
                  className="w-full h-1 rounded-lg appearance-none cursor-pointer"
                  style={{ accentColor: gold, background: 'rgba(255,255,255,0.1)' }}
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.45)' }}>香槟主色</label>
                  <input
                    type="color"
                    value={config.particleColor1}
                    onChange={(e) => handleConfigChange('particleColor1', e.target.value)}
                    className="w-full h-8 rounded-lg border cursor-pointer bg-transparent"
                    style={{ borderColor: 'rgba(255,255,255,0.15)' }}
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.45)' }}>莓果点缀</label>
                  <input
                    type="color"
                    value={config.particleColor2}
                    onChange={(e) => handleConfigChange('particleColor2', e.target.value)}
                    className="w-full h-8 rounded-lg border cursor-pointer bg-transparent"
                    style={{ borderColor: 'rgba(255,255,255,0.15)' }}
                  />
                </div>
              </div>
            </div>

            {/* Cake Toppings */}
            <div className="space-y-3">
              <div className="text-xs tracking-widest font-semibold pb-1 border-b" style={{ color: 'rgba(255,255,255,0.52)', borderColor: 'rgba(255,255,255,0.08)' }}>甜点与糖珠</div>
              <div className="space-y-2">
                <label className="flex justify-between text-xs" style={{ color: 'rgba(255,255,255,0.72)' }}>
                  <span>莓果马卡龙：{config.berryCount}</span>
                </label>
                <input
                  type="range" min="0" max="400" step="10"
                  value={config.berryCount}
                  onChange={(e) => handleConfigChange('berryCount', parseInt(e.target.value))}
                  className="w-full h-1 rounded-lg appearance-none cursor-pointer"
                  style={{ accentColor: pink, background: 'rgba(255,255,255,0.1)' }}
                />
              </div>
              <div className="space-y-2">
                <label className="flex justify-between text-xs" style={{ color: 'rgba(255,255,255,0.72)' }}>
                  <span>香槟糖珠：{config.pearlCount}</span>
                </label>
                <input
                  type="range" min="0" max="500" step="10"
                  value={config.pearlCount}
                  onChange={(e) => handleConfigChange('pearlCount', parseInt(e.target.value))}
                  className="w-full h-1 rounded-lg appearance-none cursor-pointer"
                  style={{ accentColor: '#f5cb75', background: 'rgba(255,255,255,0.1)' }}
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.45)' }}>莓果</label>
                  <input
                    type="color"
                    value={config.berryColor1}
                    onChange={(e) => handleConfigChange('berryColor1', e.target.value)}
                    className="w-full h-8 rounded-lg border cursor-pointer bg-transparent"
                    style={{ borderColor: 'rgba(255,255,255,0.15)' }}
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.45)' }}>奶油</label>
                  <input
                    type="color"
                    value={config.berryColor2}
                    onChange={(e) => handleConfigChange('berryColor2', e.target.value)}
                    className="w-full h-8 rounded-lg border cursor-pointer bg-transparent"
                    style={{ borderColor: 'rgba(255,255,255,0.15)' }}
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] mb-1" style={{ color: 'rgba(255,255,255,0.45)' }}>糖珠</label>
                  <input
                    type="color"
                    value={config.pearlColor}
                    onChange={(e) => handleConfigChange('pearlColor', e.target.value)}
                    className="w-full h-8 rounded-lg border cursor-pointer bg-transparent"
                    style={{ borderColor: 'rgba(255,255,255,0.15)' }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Center Reticle (Custom Cursor) */}
      {handData.isPresent && (
        <div
          className="absolute pointer-events-none transition-all duration-75 ease-out"
          style={{
            left: `${handData.x * 100}%`,
            top: `${handData.y * 100}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className={`
            relative flex items-center justify-center
            ${gesture === Gesture.PINCH ? 'w-12 h-12' : gesture === Gesture.OPEN ? 'w-16 h-16' : 'w-8 h-8'}
            transition-all duration-200
          `}>
            <div
              className={`absolute inset-0 border-2 rounded-full opacity-70
                ${gesture === Gesture.PINCH ? 'scale-110' : gesture === Gesture.OPEN ? 'border-dashed animate-spin-slow' : ''}
              `}
              style={{ borderColor: gesture === Gesture.PINCH || gesture === Gesture.VICTORY ? pink : gold }}
            ></div>
            <div className="w-1 h-1 bg-white rounded-full"></div>

            {(gesture === Gesture.PINCH || gesture === Gesture.OPEN) && (
              <div className="absolute -top-6 text-[10px] font-bold tracking-widest animate-pulse" style={{ color: gesture === Gesture.PINCH ? pink : gold }}>
                绽放
              </div>
            )}
            {gesture === Gesture.VICTORY && (
              <div className="absolute -top-6 text-[10px] font-bold tracking-widest animate-pulse" style={{ color: pink }}>
                许愿
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Wish Actions + Mic Breath Meter + Hint Bar */}
      <div className="flex flex-col items-center gap-2.5 w-full">
        {/* 麦克风实时吹气进度条 */}
        {micActive && candlesLit && (
          <div
            className="pointer-events-none flex flex-col items-center gap-1.5 px-4 py-2 rounded-2xl border backdrop-blur-xl animate-in fade-in"
            style={{
              background: 'rgba(24, 12, 36, 0.82)',
              borderColor: 'rgba(255, 140, 178, 0.5)',
              boxShadow: `0 0 ${16 + Math.round(blowStrength * 24)}px rgba(255, 122, 162, 0.35)`,
            }}
          >
            <div className="text-[11px] tracking-[0.2em]" style={{ color: '#ffe8ef' }}>
              💨 对着麦克风吹一口气，把蜡烛吹灭吧…
            </div>
            <div className="w-48 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.12)' }}>
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.max(4, Math.round(blowProgress * 100))}%`,
                  background: 'linear-gradient(90deg, #ffd89b, #ff7aa2)',
                }}
              />
            </div>
          </div>
        )}

        {micError && (
          <div className="pointer-events-none text-[11px] px-3 py-1 rounded-full bg-black/65 border border-rose-400/40 text-rose-200">
            {micError}
          </div>
        )}

        {/* 主仪式按钮行 */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pointer-events-auto">
          {candlesLit ? (
            <>
              <button
                type="button"
                onClick={onToggleCandles}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full border backdrop-blur-xl text-xs md:text-sm font-medium tracking-[0.18em] transition-all duration-300 hover:scale-105 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, rgba(255,122,162,0.24), rgba(255,216,155,0.22))',
                  borderColor: 'rgba(255,216,155,0.6)',
                  color: '#fff4e4',
                  boxShadow: '0 0 24px rgba(255,156,178,0.28)',
                }}
              >
                <Flame size={15} style={{ color: '#ffb86c' }} className="animate-pulse" />
                <span>吹灭蜡烛 · 许下心愿</span>
              </button>

              <button
                type="button"
                onClick={onToggleMic}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-full border backdrop-blur-xl text-xs font-medium tracking-[0.14em] transition-all duration-300 hover:scale-105 cursor-pointer"
                style={micActive
                  ? {
                      background: 'rgba(255,122,162,0.28)',
                      borderColor: 'rgba(255,122,162,0.75)',
                      color: '#fff2f6',
                      boxShadow: '0 0 20px rgba(255,122,162,0.4)',
                    }
                  : {
                      background: 'rgba(20,12,32,0.72)',
                      borderColor: 'rgba(255,216,155,0.4)',
                      color: gold,
                    }}
                title="开启麦克风，对着屏幕吹气熄灭蜡烛"
              >
                {micActive ? <MicOff size={14} /> : <Mic size={14} />}
                <span>{micActive ? '关闭吹气' : '吹气灭蜡烛'}</span>
              </button>
            </>
          ) : (
            <>
              {giftConfig?.letter && (
                <button
                  type="button"
                  onClick={onOpenLetterModal}
                  className="relative flex items-center gap-2 px-5 py-2.5 rounded-full border backdrop-blur-xl text-xs md:text-sm font-medium tracking-[0.16em] transition-all duration-300 hover:scale-105 cursor-pointer"
                  style={
                    !hasOpenedLetter
                      ? {
                          background: 'linear-gradient(135deg, rgba(255,122,162,0.36), rgba(255,216,155,0.32))',
                          borderColor: 'rgba(255,216,155,0.78)',
                          color: '#fff8ee',
                          boxShadow: '0 0 26px rgba(255,146,188,0.45)',
                        }
                      : {
                          background: 'rgba(255,216,155,0.14)',
                          borderColor: 'rgba(255,216,155,0.52)',
                          color: '#fff4e4',
                        }
                  }
                >
                  <MailOpen size={15} style={{ color: gold }} />
                  <span>{hasOpenedLetter ? '重温生日信笺' : '拆开生日信笺'}</span>
                  {!hasOpenedLetter && (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-200" />
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onToggleCandles}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full border backdrop-blur-xl text-xs md:text-sm font-medium tracking-[0.16em] transition-all duration-300 hover:scale-105 cursor-pointer"
                style={{
                  background: 'rgba(20,12,32,0.75)',
                  borderColor: 'rgba(255,216,155,0.48)',
                  color: gold,
                }}
              >
                <Sparkles size={15} style={{ color: gold }} />
                <span>重新点亮蜡烛</span>
              </button>

              <button
                type="button"
                onClick={onOpenWishModal}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full border backdrop-blur-xl text-xs md:text-sm font-medium tracking-[0.16em] transition-all duration-300 hover:scale-105 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, rgba(255,122,162,0.26), rgba(255,216,155,0.24))',
                  borderColor: 'rgba(255,216,155,0.62)',
                  color: '#fff5e6',
                }}
              >
                <Star size={14} style={{ color: gold }} />
                <span>写心愿放烟花</span>
              </button>

              <button
                type="button"
                onClick={onLaunchFireworks}
                className="px-3.5 py-2.5 rounded-full border backdrop-blur-xl text-xs tracking-wider transition-all hover:scale-105 cursor-pointer"
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  borderColor: 'rgba(255,168,192,0.4)',
                  color: '#ffdce6',
                }}
              >
                🎆 再放烟花
              </button>
            </>
          )}
        </div>

        <div
          className="px-5 py-1.5 rounded-full backdrop-blur-md text-[11px] tracking-[0.2em] border pointer-events-none text-center"
          style={{ background: 'rgba(20,12,32,0.52)', borderColor: 'rgba(255,255,255,0.1)', color: 'rgba(255,240,232,0.48)' }}
        >
          拖动旋转 · 滚轮缩放 · 吹气/点击蜡烛许愿 · 逗一逗小萌蛇 · 戳气球 / 拆礼盒{handTrackingEnabled ? ' · 比耶手势吹蜡烛' : ''}
        </div>
      </div>
    </div>
  );
};

export default UIOverlay;
