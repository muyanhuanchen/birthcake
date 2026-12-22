import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Send,
  Gift,
  Copy,
  Check,
  Heart,
  Trash2,
  Eye,
} from 'lucide-react';
import {
  BirthdayGiftConfig,
  WishItem,
  buildShareUrl,
  formatOrdinalAge,
} from '../lib/shareConfig';
import { playWishChime } from '../lib/soundEffects';
import ParticleCalligraphyBanner from './ParticleCalligraphyBanner';

const GOLD = '#ffd89b';
const PINK = '#ff7aa2';

const QUICK_WISHES = [
  '愿巳巳如意，新的一岁灵动闪耀、万事胜意',
  '愿所爱皆可得，所行皆坦途',
  '愿永远保持热爱，奔赴下一场山海',
];

/** 「灵蛇衔星」专属矢量纹章（用于信封火漆印与贺卡抬头） */
export const SnakeStarCrest: React.FC<{ size?: number; color?: string }> = ({
  size = 42,
  color = '#fff4e0',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* 外圈细金星环 */}
    <circle cx="32" cy="32" r="27" stroke={color} strokeWidth="1.2" strokeOpacity="0.45" strokeDasharray="2.5 3.5" />
    {/* 盘绕优雅灵蛇轮廓（柔美 S 形环抱中央星辰） */}
    <path
      d="M44 18C49 23 50 32 46 40C42 48 33 52 24 49C16 46 12 38 14 29C16 20 24 14 33 15C38 15.5 42 18.5 42 22.5C42 26 38.5 27.5 36 26"
      stroke={color}
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    {/* 灵蛇精致蛇首与红宝星眼 */}
    <path
      d="M43 16.5C45.5 15 48.2 15.6 48.8 17.6C49.3 19.4 47.4 21 44.8 20.8C43.2 20.6 42.1 19.2 43 16.5Z"
      fill={color}
    />
    <circle cx="46.2" cy="17.7" r="0.9" fill="#ff5e93" />
    {/* 蛇尾轻巧卷尖 */}
    <path d="M36 26C34 25 32.5 23.2 33.4 21.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    {/* 中央四角星芒（灵蛇衔星） */}
    <path
      d="M31 23L32.8 29.2L39 31L32.8 32.8L31 39L29.2 32.8L23 31L29.2 29.2L31 23Z"
      fill={color}
    />
    {/* 点缀微星 */}
    <circle cx="21" cy="21" r="1.4" fill={color} fillOpacity="0.85" />
    <circle cx="45" cy="43" r="1.2" fill={color} fillOpacity="0.75" />
  </svg>
);

/* ------------------------------------------------------------------ */
/* 1. 火漆印星光信封（真实 3D 翻盖 + 抽信纸展开动画）& 高定生日信笺       */
/* ------------------------------------------------------------------ */
interface LetterModalProps {
  gift: BirthdayGiftConfig;
  onClose: () => void;
  onProceedToWish?: () => void;
  onOpened?: () => void;
}

const SEAL_SPARKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  const dist = 48 + (i % 3) * 18;
  return {
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist),
    size: i % 2 === 0 ? 6 : 4,
    color: i % 3 === 0 ? '#ffe09e' : i % 3 === 1 ? '#ff94bc' : '#fff9f0',
  };
});

export const LetterCardModal: React.FC<LetterModalProps> = ({
  gift,
  onClose,
  onOpened,
}) => {
  const [stage, setStage] = useState<'sealed' | 'opening' | 'opened'>('sealed');
  const openedAtRef = React.useRef<number>(0);

  useEffect(() => {
    if (stage !== 'opening') return;
    const timer = window.setTimeout(() => {
      openedAtRef.current = Date.now();
      setStage('opened');
    }, 1180);
    return () => window.clearTimeout(timer);
  }, [stage]);

  const handleUnseal = () => {
    if (stage !== 'sealed') return;
    playWishChime();
    onOpened?.();
    setStage('opening');
  };

  // 未启封或正在翻盖抽信纸时，点击外部空白处不会误关闭信封；拆封后也防 450ms 连点误关
  const handleBackdropClick = () => {
    if (stage !== 'opened') return;
    if (Date.now() - openedAtRef.current < 450) return;
    onClose();
  };

  const isOpening = stage === 'opening';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto animate-in fade-in transition-all duration-700"
      style={{
        background: stage === 'opened' ? 'rgba(8, 4, 16, 0.78)' : 'rgba(8, 4, 16, 0.54)',
        backdropFilter: stage === 'opened' ? 'blur(9px)' : 'blur(4px)',
      }}
      onClick={handleBackdropClick}
    >
      <style>{`
        @keyframes seal-spark-burst {
          0% { transform: translate(-50%, -50%) scale(0.3); opacity: 1; }
          65% { opacity: 0.95; }
          100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(0); opacity: 0; }
        }
        @keyframes letter-unfold-in {
          0% { transform: translateY(26px) scale(0.92); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        .letter-unfold-anim {
          animation: letter-unfold-in 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
      `}</style>

      {/* 同图层前景鎏金粒子「Happy Birthday · 生日快乐」：未启封时悬于信封上方持续闪烁，拆封展开后随操作缓缓退入背景 */}
      <ParticleCalligraphyBanner receded={stage !== 'sealed'} />

      {stage !== 'opened' ? (
        /* 未拆封 & 正在翻盖抽信纸：真实 3D 丝绒星光信封（大气放大版） */
        <div
          className="relative z-10 w-full max-w-xl flex flex-col items-center gap-5 select-none mt-24 sm:mt-32 md:mt-36 transition-transform duration-700"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 顶部轻柔抬头与关闭按钮 */}
          <div className="w-full flex items-center justify-between px-1">
            <span className="text-xs tracking-[0.34em] uppercase" style={{ color: 'rgba(255,216,155,0.82)' }}>
              A BIRTHDAY LETTER FOR YOU
            </span>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'rgba(255,255,255,0.58)' }}
              aria-label="关闭"
            >
              <X size={18} />
            </button>
          </div>

          <div
            className="text-2xl md:text-3xl font-display italic text-center transition-opacity duration-300"
            style={{ color: '#fff3e2', opacity: isOpening ? 0.45 : 1 }}
          >
            {gift.name ? `致 ${gift.name} 的生日信笺` : '一封专属生日信笺'}
          </div>

          {/* 真实 3D 翻盖信封容器 */}
          <div
            className="relative w-full max-w-[500px] aspect-[16/10.6] mt-4 mb-2"
            style={{ perspective: '1200px' }}
          >
            {/* 1. 信封背板与暗红紫绒面内衬 */}
            <div
              className="absolute inset-0 rounded-2xl border overflow-hidden"
              style={{
                background: 'linear-gradient(160deg, #2b153b 0%, #190d26 100%)',
                borderColor: 'rgba(255, 216, 155, 0.42)',
                boxShadow: '0 26px 68px rgba(0, 0, 0, 0.78), 0 0 46px rgba(255, 122, 162, 0.24)',
              }}
            >
              {/* 信封内衬细密星光斜纹 */}
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 20% 30%, rgba(255,216,155,0.35) 0, transparent 45%), radial-gradient(circle at 80% 70%, rgba(255,122,162,0.32) 0, transparent 50%)',
                }}
              />
            </div>

            {/* 2. 藏在信封里的烫金信纸（翻盖后优雅向上抽出！） */}
            <div
              className="absolute left-[6%] right-[6%] top-[10%] bottom-[10%] rounded-xl border p-4 flex flex-col items-center text-center transition-all"
              style={{
                zIndex: isOpening ? 15 : 5,
                background: 'linear-gradient(165deg, rgba(48, 28, 62, 0.98), rgba(26, 14, 38, 0.99))',
                borderColor: 'rgba(255, 216, 155, 0.58)',
                boxShadow: isOpening
                  ? '0 -12px 42px rgba(255, 216, 155, 0.26), 0 12px 34px rgba(0,0,0,0.65)'
                  : '0 4px 16px rgba(0,0,0,0.45)',
                transform: isOpening ? 'translateY(-64%) scale(1.03)' : 'translateY(6%) scale(0.96)',
                transitionDuration: '720ms',
                transitionDelay: isOpening ? '340ms' : '0ms',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* 信纸内烫金细框 */}
              <div
                className="w-full h-full rounded-lg border border-dashed px-3 py-2 flex flex-col items-center justify-center gap-1.5"
                style={{ borderColor: 'rgba(255, 216, 155, 0.32)' }}
              >
                <SnakeStarCrest size={26} color={GOLD} />
                <div className="font-display italic text-sm" style={{ color: '#fff4e2' }}>
                  {gift.name ? `致 ${gift.name}：` : '祝你生日快乐：'}
                </div>
                <p
                  className="text-[11px] leading-relaxed line-clamp-3 opacity-80"
                  style={{ color: 'rgba(255, 238, 228, 0.85)' }}
                >
                  {gift.letter}
                </p>
              </div>
            </div>

            {/* 3. 信封前兜（左右折耳 + 底部三角折袋，盖住信纸下半截营造真实抽纸深度） */}
            <svg
              viewBox="0 0 400 265"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full rounded-2xl pointer-events-none"
              style={{ zIndex: 20 }}
            >
              <defs>
                <linearGradient id="envLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#3b1d4e" />
                  <stop offset="100%" stopColor="#261135" />
                </linearGradient>
                <linearGradient id="envRight" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#371b4a" />
                  <stop offset="100%" stopColor="#241033" />
                </linearGradient>
                <linearGradient id="envBottom" x1="50%" y1="0%" x2="50%" y2="100%">
                  <stop offset="0%" stopColor="#462259" />
                  <stop offset="100%" stopColor="#281238" />
                </linearGradient>
              </defs>
              {/* 左折耳 */}
              <polygon points="0,0 202,138 0,265" fill="url(#envLeft)" stroke="rgba(255,216,155,0.22)" strokeWidth="1" />
              {/* 右折耳 */}
              <polygon points="400,0 198,138 400,265" fill="url(#envRight)" stroke="rgba(255,216,155,0.22)" strokeWidth="1" />
              {/* 底部前袋 */}
              <polygon points="0,265 200,122 400,265" fill="url(#envBottom)" stroke="rgba(255,216,155,0.34)" strokeWidth="1.2" />
            </svg>

            {/* 4. 顶部 3D 可翻转三角封口盖 */}
            <div
              className="absolute top-0 left-0 right-0 h-[60%] origin-top transition-transform pointer-events-none"
              style={{
                zIndex: isOpening ? 10 : 30,
                transformStyle: 'preserve-3d',
                transform: isOpening ? 'rotateX(176deg)' : 'rotateX(0deg)',
                transitionDuration: '620ms',
                transitionTimingFunction: 'cubic-bezier(0.4, 0, 0.2, 1)',
              }}
            >
              {/* 封盖正面（合上时朝外） */}
              <svg
                viewBox="0 0 400 160"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full"
                style={{ backfaceVisibility: 'hidden', filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))' }}
              >
                <defs>
                  <linearGradient id="flapFront" x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="#4f2764" />
                    <stop offset="100%" stopColor="#351948" />
                  </linearGradient>
                </defs>
                <path
                  d="M 4 0 L 396 0 L 210 144 Q 200 152 190 144 Z"
                  fill="url(#flapFront)"
                  stroke="rgba(255,216,155,0.52)"
                  strokeWidth="1.4"
                />
              </svg>

              {/* 封盖内衬（翻开后露出温暖香槟玫瑰内面） */}
              <svg
                viewBox="0 0 400 160"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full"
                style={{ backfaceVisibility: 'hidden', transform: 'rotateX(180deg)' }}
              >
                <defs>
                  <linearGradient id="flapInner" x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="#3a1c4d" />
                    <stop offset="100%" stopColor="#5b2d68" />
                  </linearGradient>
                </defs>
                <path
                  d="M 4 0 L 396 0 L 210 144 Q 200 152 190 144 Z"
                  fill="url(#flapInner)"
                  stroke="rgba(255,216,155,0.4)"
                  strokeWidth="1.2"
                />
              </svg>
            </div>

            {/* 5. 灵蛇衔星火漆印交互按钮（钉在封口尖端） */}
            <div
              className="absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2"
              style={{ zIndex: 40 }}
            >
              {/* 启封瞬间从火漆印散开的 12 颗星尘微光 */}
              {isOpening &&
                SEAL_SPARKS.map((sp, i) => (
                  <span
                    key={i}
                    className="absolute left-1/2 top-1/2 rounded-full pointer-events-none"
                    style={
                      {
                        width: `${sp.size}px`,
                        height: `${sp.size}px`,
                        background: sp.color,
                        boxShadow: `0 0 10px ${sp.color}`,
                        '--dx': `${sp.dx}px`,
                        '--dy': `${sp.dy}px`,
                        animation: 'seal-spark-burst 0.65s ease-out forwards',
                      } as React.CSSProperties
                    }
                  />
                ))}

              <button
                type="button"
                onClick={handleUnseal}
                className="group relative w-28 h-28 rounded-full flex flex-col items-center justify-center transition-all duration-300 hover:scale-108 cursor-pointer"
                style={{
                  background: 'radial-gradient(circle at 35% 30%, #ff8fb1, #c93b64 72%, #8a1f42)',
                  boxShadow: '0 0 38px rgba(255, 122, 162, 0.65), inset 0 2px 8px rgba(255,255,255,0.38)',
                  border: '2px solid rgba(255, 216, 155, 0.8)',
                  transform: isOpening ? 'scale(1.35)' : undefined,
                  opacity: isOpening ? 0 : 1,
                  pointerEvents: isOpening ? 'none' : 'auto',
                }}
              >
                <div className="group-hover:scale-110 transition-transform">
                  <SnakeStarCrest size={54} color="#fff5e4" />
                </div>
                <span className="text-xs tracking-[0.24em] -mt-0.5 font-semibold" style={{ color: '#fff4e4' }}>
                  启封
                </span>
              </button>
            </div>
          </div>

          <p
            className="text-sm tracking-[0.2em] text-center transition-opacity duration-300"
            style={{ color: 'rgba(255,230,220,0.78)', opacity: isOpening ? 0 : 1 }}
          >
            {gift.from ? `来自 ${gift.from} 的灵蛇衔星信笺 · 点击火漆印启封` : '点击火漆印 · 拆开这份专属星光祝福'}
          </p>
        </div>
      ) : (
        /* 已拆封展开：大气宽幅高定双层烫金星光信笺 */
        <div
          className="letter-unfold-anim relative z-10 w-full max-w-xl rounded-3xl p-3.5 md:p-4 border"
          style={{
            background: 'linear-gradient(155deg, rgba(38, 20, 52, 0.97), rgba(18, 10, 30, 0.98))',
            borderColor: 'rgba(255, 216, 155, 0.56)',
            boxShadow: '0 28px 80px rgba(0, 0, 0, 0.82), 0 0 54px rgba(255, 122, 162, 0.25)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* 内层精致烫金细线信纸边框 */}
          <div
            className="relative rounded-2xl p-6 sm:p-8 md:p-10 border space-y-6"
            style={{
              borderColor: 'rgba(255, 216, 155, 0.28)',
              background:
                'radial-gradient(circle at 50% 0%, rgba(255, 198, 138, 0.1), transparent 55%), radial-gradient(circle at 50% 100%, rgba(255, 122, 162, 0.08), transparent 50%)',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'rgba(255,255,255,0.55)' }}
              aria-label="关闭"
            >
              <X size={18} />
            </button>

            <div className="text-center border-b pb-5" style={{ borderColor: 'rgba(255,216,155,0.2)' }}>
              <div className="flex justify-center mb-2">
                <SnakeStarCrest size={42} color={GOLD} />
              </div>
              <div
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs tracking-[0.26em] mb-3"
                style={{ background: 'rgba(255,122,162,0.16)', color: '#ffb8cc', border: '1px solid rgba(255,122,162,0.38)' }}
              >
                <Heart size={12} />
                <span>{gift.age ? `HAPPY ${formatOrdinalAge(gift.age).toUpperCase()} BIRTHDAY` : 'ZODIAC SNAKE · HAPPY BIRTHDAY'}</span>
              </div>
              <h3 className="font-display italic text-2xl sm:text-3xl md:text-[32px]" style={{ color: '#fff3e2' }}>
                {gift.name ? `致 ${gift.name}：` : '祝你生日快乐：'}
              </h3>
            </div>

            <div
              className="text-base sm:text-[17px] md:text-lg leading-[2.05] whitespace-pre-wrap max-h-80 overflow-y-auto custom-scrollbar px-1.5 tracking-wide"
              style={{ color: 'rgba(255, 244, 236, 0.96)' }}
            >
              {gift.letter}
            </div>

            {gift.from && (
              <div className="text-right text-sm sm:text-base tracking-[0.22em] pt-2" style={{ color: GOLD }}>
                —— {gift.from}
              </div>
            )}

            <div className="flex justify-center pt-3">
              <button
                type="button"
                onClick={onClose}
                className="px-12 py-2.5 rounded-xl text-sm tracking-[0.22em] border transition-all hover:bg-white/10 cursor-pointer"
                style={{ borderColor: 'rgba(255,216,155,0.42)', color: 'rgba(255,242,228,0.9)' }}
              >
                收起
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 2. 星光许愿卡弹窗（写心愿 -> 放飞3D星灯 + 绽放烟花）                 */
/* ------------------------------------------------------------------ */
interface WishComposerProps {
  onSubmit: (text: string) => void;
  onClose: () => void;
}

export const WishComposerModal: React.FC<WishComposerProps> = ({ onSubmit, onClose }) => {
  const [text, setText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto animate-in fade-in"
      style={{ background: 'rgba(8, 4, 16, 0.65)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl p-6 border space-y-4"
        style={{
          background: 'linear-gradient(155deg, rgba(30, 16, 44, 0.95), rgba(18, 10, 30, 0.96))',
          borderColor: 'rgba(255, 216, 155, 0.42)',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.72), 0 0 36px rgba(255, 216, 155, 0.18)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles size={16} style={{ color: GOLD }} />
            <h3 className="font-display italic text-lg" style={{ color: GOLD }}>
              许下你的生日愿望
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            style={{ color: 'rgba(255,255,255,0.45)' }}
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs tracking-wider" style={{ color: 'rgba(255,235,225,0.65)' }}>
          写下的愿望会化作一颗3D星灯升入夜空，并为你绽放专属烟花。
        </p>

        <textarea
          rows={3}
          maxLength={120}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="闭上眼睛，写下今年最想实现的心愿…"
          autoFocus
          className="w-full rounded-xl p-3 text-sm outline-none resize-none border"
          style={{
            background: 'rgba(255,255,255,0.06)',
            borderColor: 'rgba(255,216,155,0.3)',
            color: '#fff6ea',
          }}
        />

        {/* 快捷灵感 */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_WISHES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setText(sample)}
              className="text-[11px] px-2.5 py-1 rounded-full border transition-colors hover:brightness-125 cursor-pointer"
              style={{
                borderColor: 'rgba(255,216,155,0.22)',
                background: 'rgba(255,216,155,0.06)',
                color: 'rgba(255,232,210,0.78)',
              }}
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="submit"
            disabled={!text.trim()}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold tracking-[0.18em] transition-all disabled:opacity-40 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, rgba(255,122,162,0.35), rgba(255,216,155,0.3))',
              border: '1px solid rgba(255,216,155,0.6)',
              color: '#fff5e6',
            }}
          >
            <Send size={13} />
            <span>放飞星愿 · 绽放烟花</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs border cursor-pointer"
            style={{ borderColor: 'rgba(255,255,255,0.16)', color: 'rgba(255,255,255,0.6)' }}
          >
            稍后
          </button>
        </div>
      </form>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 3. 点击空中3D星灯重温愿望浮层                                       */
/* ------------------------------------------------------------------ */
interface WishDetailProps {
  wish: WishItem;
  onClose: () => void;
  onDelete: (id: string) => void;
}

export const WishDetailToast: React.FC<WishDetailProps> = ({ wish, onClose, onDelete }) => {
  const dateStr = new Date(wish.createdAt).toLocaleDateString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="fixed top-24 left-1/2 -translate-x-1/2 z-40 pointer-events-auto w-[90vw] max-w-sm animate-in fade-in slide-in-from-top-4">
      <div
        className="rounded-2xl p-4 backdrop-blur-xl border shadow-2xl"
        style={{
          background: 'rgba(26, 14, 38, 0.92)',
          borderColor: 'rgba(255, 216, 155, 0.45)',
          boxShadow: '0 12px 36px rgba(0, 0, 0, 0.65), 0 0 24px rgba(255, 216, 155, 0.2)',
        }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] tracking-widest" style={{ color: GOLD }}>
            <Sparkles size={12} />
            <span>星空心愿 · {dateStr}</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDelete(wish.id)}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'rgba(255,140,164,0.75)' }}
              title="删除此心愿"
            >
              <Trash2 size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'rgba(255,255,255,0.5)' }}
            >
              <X size={13} />
            </button>
          </div>
        </div>
        <p className="text-sm leading-relaxed" style={{ color: '#fff5e8' }}>
          “{wish.text}”
        </p>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 4. 一键定制送给TA · 生成专属分享链接弹窗                            */
/* ------------------------------------------------------------------ */
interface ShareGiftModalProps {
  currentGift: BirthdayGiftConfig | null;
  onApplyGift: (gift: BirthdayGiftConfig | null) => void;
  onPreviewLetter: (gift: BirthdayGiftConfig) => void;
  onClose: () => void;
}

export const ShareGiftModal: React.FC<ShareGiftModalProps> = ({
  currentGift,
  onApplyGift,
  onPreviewLetter,
  onClose,
}) => {
  const [name, setName] = useState(currentGift?.name ?? '');
  const [ageStr, setAgeStr] = useState(currentGift?.age ? String(currentGift.age) : '');
  const [enableDate, setEnableDate] = useState(Boolean(currentGift?.month && currentGift?.day));
  const now = new Date();
  const [month, setMonth] = useState(currentGift?.month ?? now.getMonth() + 1);
  const [day, setDay] = useState(currentGift?.day ?? now.getDate());
  const [letter, setLetter] = useState(currentGift?.letter ?? '');
  const [from, setFrom] = useState(currentGift?.from ?? '');
  const [copied, setCopied] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState('');

  const daysInMonth = new Date(2024, month, 0).getDate();

  const buildDraft = (): BirthdayGiftConfig => {
    const parsedAge = parseInt(ageStr, 10);
    const validAge = Number.isFinite(parsedAge) && parsedAge >= 1 && parsedAge <= 999 ? parsedAge : undefined;
    return {
      name: name.trim(),
      age: validAge,
      month: enableDate ? month : undefined,
      day: enableDate ? Math.min(day, daysInMonth) : undefined,
      letter: letter.trim() || undefined,
      from: from.trim() || undefined,
    };
  };

  useEffect(() => {
    setCopied(false);
  }, [name, ageStr, enableDate, month, day, letter, from]);

  const handleApply = () => {
    const draft = buildDraft();
    const hasContent = Boolean(draft.name || draft.age || draft.month || draft.letter || draft.from);
    onApplyGift(hasContent ? draft : null);
  };

  const handleCopyShareLink = async () => {
    const draft = buildDraft();
    const hasContent = Boolean(draft.name || draft.age || draft.month || draft.letter || draft.from);
    onApplyGift(hasContent ? draft : null);
    const url = buildShareUrl(draft);
    setGeneratedUrl(url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // 兼容非 HTTPS 剪贴板回退
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
      } finally {
        document.body.removeChild(ta);
      }
    }
  };

  const handlePreviewCard = () => {
    const draft = buildDraft();
    if (!draft.letter) return;
    onApplyGift(draft);
    onPreviewLetter(draft);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto animate-in fade-in"
      style={{ background: 'rgba(8, 4, 16, 0.7)', backdropFilter: 'blur(7px)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl p-6 border max-h-[86vh] overflow-y-auto custom-scrollbar space-y-4"
        style={{
          background: 'linear-gradient(155deg, rgba(28, 15, 42, 0.96), rgba(16, 10, 28, 0.97))',
          borderColor: 'rgba(255, 216, 155, 0.38)',
          boxShadow: '0 22px 64px rgba(0, 0, 0, 0.75)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
          <div className="flex items-center gap-2">
            <Gift size={17} style={{ color: PINK }} />
            <h3 className="font-display italic text-lg" style={{ color: GOLD }}>
              定制专属生日蛋糕 · 送给TA
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
            style={{ color: 'rgba(255,255,255,0.5)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 寿星昵称 + 岁数 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'rgba(255,230,210,0.72)' }}>
              寿星昵称
            </label>
            <input
              type="text"
              maxLength={20}
              placeholder="如：小星"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl px-3 py-2 border text-xs outline-none"
              style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.28)', color: '#fff5e8' }}
            />
          </div>

          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'rgba(255,230,210,0.72)' }}>
              岁数
            </label>
            <input
              type="number"
              min={1}
              max={999}
              placeholder="如：24"
              value={ageStr}
              onChange={(e) => setAgeStr(e.target.value)}
              className="w-full rounded-xl px-3 py-2 border text-xs outline-none"
              style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.28)', color: '#fff5e8' }}
            />
          </div>
        </div>

        {/* 生日日期倒计时 */}
        <div className="rounded-xl p-3 border space-y-2.5 text-xs" style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.08)' }}>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enableDate}
              onChange={(e) => setEnableDate(e.target.checked)}
              className="accent-pink-400"
            />
            <span style={{ color: 'rgba(255,235,220,0.82)' }}>附带生日倒计时日期</span>
          </label>

          {enableDate && (
            <div className="flex gap-2">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="flex-1 rounded-lg px-2.5 py-1.5 border text-xs outline-none"
                style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.25)', color: '#fff5e8' }}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m} style={{ background: '#180f26', color: '#fff5e8' }}>
                    {m} 月
                  </option>
                ))}
              </select>
              <select
                value={Math.min(day, daysInMonth)}
                onChange={(e) => setDay(Number(e.target.value))}
                className="flex-1 rounded-lg px-2.5 py-1.5 border text-xs outline-none"
                style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.25)', color: '#fff5e8' }}
              >
                {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d} style={{ background: '#180f26', color: '#fff5e8' }}>
                    {d} 日
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 专属生日贺卡正文 + 署名 */}
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'rgba(255,230,210,0.72)' }}>
              专属星光贺卡祝福信
            </label>
            <textarea
              rows={4}
              maxLength={600}
              value={letter}
              onChange={(e) => setLetter(e.target.value)}
              className="w-full rounded-xl p-3 border text-xs leading-relaxed outline-none resize-none"
              style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.28)', color: '#fff5e8' }}
            />
          </div>

          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'rgba(255,230,210,0.72)' }}>
              你的署名
            </label>
            <input
              type="text"
              maxLength={20}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-xl px-3 py-2 border text-xs outline-none"
              style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.28)', color: '#fff5e8' }}
            />
          </div>
        </div>

        {/* 操作按钮组 */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="flex-1 min-w-[180px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold tracking-[0.14em] transition-all hover:brightness-110 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, rgba(255,122,162,0.36), rgba(255,216,155,0.32))',
              border: '1px solid rgba(255,216,155,0.65)',
              color: '#fff6ea',
            }}
          >
            {copied ? <Check size={14} style={{ color: '#8ef0b5' }} /> : <Copy size={14} />}
            <span>{copied ? '已复制专属链接！' : '一键生成并复制专属链接'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleApply();
              onClose();
            }}
            className="px-4 py-2.5 rounded-xl text-xs border transition-colors hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'rgba(255,216,155,0.35)', color: GOLD }}
          >
            应用到当前
          </button>

          {letter.trim() && (
            <button
              type="button"
              onClick={handlePreviewCard}
              className="px-3.5 py-2.5 rounded-xl text-xs border flex items-center gap-1.5 transition-colors hover:bg-white/10 cursor-pointer"
              style={{ borderColor: 'rgba(255,122,162,0.45)', color: '#ffb8cc' }}
            >
              <Eye size={13} />
              <span>预览贺卡</span>
            </button>
          )}
        </div>

        {generatedUrl && (
          <div className="rounded-xl p-2.5 border text-[10px] break-all select-all"
               style={{ background: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,216,155,0.2)', color: 'rgba(255,235,210,0.75)' }}>
            {generatedUrl}
          </div>
        )}
      </div>
    </div>
  );
};
