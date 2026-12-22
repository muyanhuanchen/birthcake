import React from 'react';
import { Volume2 } from 'lucide-react';

export type CinematicPhase = 'opening' | 'poster' | 'done';

interface Props {
  active: boolean;
  phase: CinematicPhase;
  soundBlocked?: boolean;
  recipientName?: string;
  onUnlockSound?: () => void;
  onSkip: () => void;
}

/**
 * 电影海报级左侧衬线排版浮层（复刻视频 00:14–00:19 左侧大标题布局）
 * 配合 3D 镜头右移构图，在全景星空左侧优雅渐显，点击任意处或结束时平滑过渡至交互派对
 */
const CinematicTitleOverlay: React.FC<Props> = ({
  active,
  phase,
  soundBlocked,
  recipientName,
  onUnlockSound,
  onSkip,
}) => {
  if (!active) return null;

  const showPoster = phase === 'poster';

  return (
    <div className="fixed inset-0 z-50 pointer-events-none select-none overflow-hidden">
      {/* 海报展示阶段允许点击画面任意处直接丝滑进入互动模式 */}
      {showPoster && (
        <button
          type="button"
          aria-label="进入璀璨生日蛋糕"
          onClick={onSkip}
          className="absolute inset-0 w-full h-full pointer-events-auto bg-transparent cursor-pointer"
        />
      )}

      {/* 顶部右侧快捷操作：开启音乐 + 跳过开场 */}
      <div className="absolute top-5 right-6 z-20 flex items-center gap-2.5 pointer-events-auto">
        {soundBlocked && onUnlockSound && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnlockSound();
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-amber-200/45 bg-black/55 text-amber-100 text-xs tracking-wider backdrop-blur-md hover:border-amber-200/80 hover:bg-black/70 transition-all cursor-pointer animate-pulse whitespace-nowrap shrink-0"
          >
            <Volume2 size={13} className="text-amber-200" />
            <span>点击开启音乐</span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSkip();
          }}
          className="px-4 py-1.5 rounded-full border border-pink-200/35 bg-black/50 text-amber-100/90 text-xs tracking-[0.2em] backdrop-blur-md hover:border-amber-200/75 hover:text-white transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          {showPoster ? '进入派对 ›' : '跳过开场 ›'}
        </button>
      </div>

      {/* 左侧电影级衬线主标题（桌面端居左中、竖屏居上中，精准避开右侧璀璨蛋糕与星河） */}
      <div
        className={`absolute inset-x-0 top-14 md:inset-y-0 md:top-0 md:left-0 md:right-auto md:w-[44%] flex flex-col justify-start md:justify-center items-center md:items-start px-7 md:pl-14 lg:pl-20 md:pr-6 text-center md:text-left transition-all duration-[1100ms] ease-out ${
          showPoster ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
        }`}
      >
        {/* 顶部英文眉标 */}
        <div
          className="text-[10px] sm:text-xs tracking-[0.38em] uppercase mb-3 md:mb-4"
          style={{
            color: 'rgba(255, 224, 178, 0.78)',
            textShadow: '0 2px 14px rgba(0, 0, 0, 0.75)',
          }}
        >
          STARLIGHT SYMPHONY · ZODIAC SNAKE
        </div>

        {/* 双行大字中文衬线主标题（对应视频「鎏金星河 / 圣夜织梦」美学比例） */}
        <h1
          className="m-0 font-semibold leading-[1.18] tracking-[0.14em]"
          style={{
            fontFamily: "'Noto Serif SC', 'Songti SC', Georgia, serif",
            fontSize: 'clamp(36px, 5.1vw, 72px)',
            background: 'linear-gradient(180deg, #fffdf9 0%, #ffe9c2 52%, #ffd0a4 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            filter: 'drop-shadow(0 4px 24px rgba(255, 210, 150, 0.32)) drop-shadow(0 2px 10px rgba(8, 4, 18, 0.85))',
          }}
        >
          <span className="block">鎏金星河</span>
          <span className="block mt-1">岁岁织梦</span>
        </h1>

        {/* 纤细香槟金分隔线 */}
        <div
          className="my-5 md:my-6 h-px w-28 md:w-36"
          style={{
            background:
              'linear-gradient(90deg, rgba(255, 224, 172, 0.78) 0%, rgba(255, 174, 206, 0.45) 60%, rgba(255, 224, 172, 0) 100%)',
          }}
        />

        {/* 英文祝词副标 */}
        <div
          className="font-display tracking-[0.34em] uppercase"
          style={{
            fontSize: 'clamp(12px, 1.25vw, 17px)',
            color: 'rgba(255, 240, 222, 0.9)',
            textShadow: '0 2px 12px rgba(0, 0, 0, 0.8)',
          }}
        >
          HAPPY BIRTHDAY
        </div>

        {/* 专属署名与属蛇诗意副文 */}
        <p
          className="m-0 mt-3 text-xs sm:text-sm tracking-[0.24em] leading-relaxed"
          style={{
            color: 'rgba(255, 226, 206, 0.78)',
            textShadow: '0 2px 12px rgba(0, 0, 0, 0.85)',
          }}
        >
          {recipientName
            ? `致 ${recipientName} · 灵蛇衔星，万事胜意`
            : '灵蛇衔星 · 愿今夜星辉映照万事胜意'}
        </p>

        {/* 进入互动轻提示 */}
        <div
          className={`mt-7 md:mt-10 text-[11px] tracking-[0.28em] transition-opacity duration-1000 delay-500 ${
            showPoster ? 'opacity-80 shimmer' : 'opacity-0'
          }`}
          style={{ color: 'rgba(255, 218, 168, 0.82)' }}
        >
          点击任意处 · 开启璀璨生日派对
        </div>
      </div>

      {/* 左下角极细电影落款（对应视频底部微小鎏金英文装饰） */}
      <div
        className={`hidden md:block absolute bottom-7 left-14 lg:left-20 text-[10px] tracking-[0.36em] uppercase transition-opacity duration-1000 ${
          showPoster ? 'opacity-55' : 'opacity-0'
        }`}
        style={{ color: '#ffe4ba' }}
      >
        STARLIGHT GOLD · 3D PARTICLE SYMPHONY
      </div>
    </div>
  );
};

export default CinematicTitleOverlay;
