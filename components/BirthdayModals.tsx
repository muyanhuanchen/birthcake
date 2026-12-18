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
/* 1. 火漆印星光信封 & 生日贺卡弹窗                                     */
/* ------------------------------------------------------------------ */
interface LetterModalProps {
  gift: BirthdayGiftConfig;
  onClose: () => void;
  onProceedToWish: () => void;
}

export const LetterCardModal: React.FC<LetterModalProps> = ({
  gift,
  onClose,
  onProceedToWish,
}) => {
  const [opened, setOpened] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto animate-in fade-in"
      style={{ background: 'rgba(8, 4, 16, 0.72)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl p-6 md:p-8 border transition-all duration-500"
        style={{
          background: opened
            ? 'linear-gradient(155deg, rgba(36, 20, 48, 0.96), rgba(20, 12, 32, 0.96))'
            : 'linear-gradient(155deg, rgba(44, 22, 52, 0.96), rgba(24, 14, 38, 0.96))',
          borderColor: 'rgba(255, 216, 155, 0.45)',
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.75), 0 0 42px rgba(255, 122, 162, 0.25)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          style={{ color: 'rgba(255,255,255,0.5)' }}
          aria-label="关闭"
        >
          <X size={16} />
        </button>

        {!opened ? (
          /* 未拆封：火漆印星光信封 */
          <div className="flex flex-col items-center text-center py-4 gap-5">
            <div className="text-[11px] tracking-[0.35em] uppercase" style={{ color: 'rgba(255,216,155,0.75)' }}>
              A BIRTHDAY LETTER FOR YOU
            </div>

            <div className="text-xl md:text-2xl font-display italic" style={{ color: '#fff3e2' }}>
              {gift.name ? `致 ${gift.name} 的生日信笺` : '一封专属生日信笺'}
            </div>

            {/* 灵蛇衔星火漆印交互按钮 */}
            <button
              type="button"
              onClick={() => setOpened(true)}
              className="group relative my-2 w-28 h-28 rounded-full flex flex-col items-center justify-center transition-all duration-300 hover:scale-108 cursor-pointer"
              style={{
                background: 'radial-gradient(circle at 35% 30%, #ff8fb1, #c93b64 72%, #8a1f42)',
                boxShadow: '0 0 36px rgba(255, 122, 162, 0.58), inset 0 2px 8px rgba(255,255,255,0.35)',
                border: '2px solid rgba(255, 216, 155, 0.72)',
              }}
            >
              <div className="group-hover:scale-110 transition-transform">
                <SnakeStarCrest size={52} color="#fff5e4" />
              </div>
              <span className="text-[10px] tracking-[0.22em] -mt-0.5 font-semibold" style={{ color: '#fff4e4' }}>
                启封
              </span>
            </button>

            <p className="text-xs tracking-[0.18em]" style={{ color: 'rgba(255,230,220,0.68)' }}>
              {gift.from ? `来自 ${gift.from} 的灵蛇衔星信笺 · 点击火漆印启封` : '灵蛇衔星印 · 点击火漆印拆开这份专属祝福'}
            </p>
          </div>
        ) : (
          /* 已拆封：贺卡正文 */
          <div className="space-y-5 animate-in fade-in slide-in-from-top-4">
            <div className="text-center border-b pb-4" style={{ borderColor: 'rgba(255,216,155,0.18)' }}>
              <div className="flex justify-center mb-1.5">
                <SnakeStarCrest size={34} color={GOLD} />
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] tracking-[0.25em] mb-2"
                   style={{ background: 'rgba(255,122,162,0.16)', color: '#ffb8cc', border: '1px solid rgba(255,122,162,0.35)' }}>
                <Heart size={11} />
                <span>{gift.age ? `HAPPY ${formatOrdinalAge(gift.age).toUpperCase()} BIRTHDAY` : 'YEAR OF THE SNAKE · HAPPY BIRTHDAY'}</span>
              </div>
              <h3 className="font-display italic text-2xl" style={{ color: '#fff3e2' }}>
                {gift.name ? `亲爱的 ${gift.name}：` : '祝你生日快乐：'}
              </h3>
            </div>

            <div
              className="text-sm md:text-[15px] leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto custom-scrollbar px-1"
              style={{ color: 'rgba(255, 242, 232, 0.92)' }}
            >
              {gift.letter}
            </div>

            {gift.from && (
              <div className="text-right text-xs tracking-[0.2em] pt-2" style={{ color: GOLD }}>
                —— {gift.from}
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={onProceedToWish}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold tracking-[0.16em] transition-all hover:brightness-110 cursor-pointer"
                style={{
                  background: 'linear-gradient(135deg, rgba(255,122,162,0.32), rgba(255,216,155,0.28))',
                  border: '1px solid rgba(255,216,155,0.6)',
                  color: '#fff5e6',
                }}
              >
                <Sparkles size={14} style={{ color: GOLD }} />
                <span>写下我的生日愿望</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs border transition-colors cursor-pointer"
                style={{ borderColor: 'rgba(255,255,255,0.16)', color: 'rgba(255,255,255,0.7)' }}
              >
                收起
              </button>
            </div>
          </div>
        )}
      </div>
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

        <p className="text-xs leading-relaxed" style={{ color: 'rgba(255,235,225,0.62)' }}>
          填写后可一键生成专属分享链接（纯前端编码，无需注册）。对方打开后将直接看到专属称呼、3D立体数字蜡烛，并在吹灭蜡烛后拆开你写的星光信笺。
        </p>

        {/* 寿星昵称 + 岁数（3D数字蜡烛） */}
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
              岁数（3D立体数字蜡烛，留空为7根经典蜡烛）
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
              专属星光贺卡祝福信（吹灭蜡烛后弹出火漆印信封）
            </label>
            <textarea
              rows={4}
              maxLength={600}
              placeholder="写一段送给TA的蛇年生日祝福，比如：愿你巳巳如意、星光常伴…吹灭蜡烛后TA就能拆开阅读"
              value={letter}
              onChange={(e) => setLetter(e.target.value)}
              className="w-full rounded-xl p-3 border text-xs leading-relaxed outline-none resize-none"
              style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,216,155,0.28)', color: '#fff5e8' }}
            />
          </div>

          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'rgba(255,230,210,0.72)' }}>
              你的署名（选填）
            </label>
            <input
              type="text"
              maxLength={20}
              placeholder="如：一直陪着你的阿明"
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
