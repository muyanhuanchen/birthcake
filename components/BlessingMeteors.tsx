import React, { useState, useCallback, useRef, useEffect } from 'react';
import { WishItem } from '../lib/shareConfig';

interface Props {
  wishes?: WishItem[];
  recipientName?: string;
  age?: number;
  visible?: boolean;
}

type Tint = 'gold' | 'rose' | 'cream';

interface ActiveMeteor {
  uid: number;
  laneIndex: number;
  tag: string;
  text: string;
  laneTopPct: number;
  durationSec: number;
  initialDelaySec: number;
  tiltDeg: number;
  scale: number;
  opacity: number;
  tint: Tint;
}

// 6 条精选留白轨道（避开左上标题、中间蛋糕主体与底部按钮）
const LANES = [
  { top: 10.2, scale: 0.94, opacity: 0.86, tilt: -2.2 },
  { top: 16.4, scale: 1.0, opacity: 0.94, tilt: -1.6 },
  { top: 22.8, scale: 0.92, opacity: 0.84, tilt: -2.5 },
  { top: 28.6, scale: 0.88, opacity: 0.76, tilt: -1.4 },
  { top: 73.8, scale: 0.88, opacity: 0.72, tilt: -1.8 },
  { top: 79.8, scale: 0.84, opacity: 0.66, tilt: -1.2 },
];

// 诗意签头词库（用于自由随机搭配）
const TAG_POOL = [
  '巳巳如意', '万事胜意', '岁岁欢愉', '被爱环绕', '自由闪耀',
  '甜梦成真', '福运满怀', '所愿皆成', '星辰相伴', '芳华自在',
  '前路生花', '喜乐无忧', '平安顺遂', '光阴似糖', '熠熠生辉',
  '浪漫不渝', '岁岁安澜', '心想事成', '明媚如初', '星河入梦',
];

// 诗意上句词库（任意上句与下句皆可自然意境搭配，组合数超过 400 种）
const FIRST_HALVES = [
  '灵蛇衔星照前路',
  '凡是过往皆序章',
  '愿你眼里总有光',
  '温柔与偏爱如约',
  '把心愿寄给星空',
  '好运悄悄落满肩',
  '吹灭今夜的烛火',
  '山海自有归期在',
  '微风拂过星河岸',
  '今夜星辰皆为你',
  '愿清风常伴左右',
  '岁月漫长且温柔',
  '每阵晚风都捎喜',
  '愿你自在如明月',
  '时光偏爱赤诚人',
  '繁星缀满今宵梦',
  '所有奔赴皆值得',
  '花开四季常相伴',
  '人间烟火皆温柔',
  '愿你热烈且自由',
  '这一岁明朗轻盈',
  '长夜有光为你亮',
];

// 诗意下句词库
const SECOND_HALVES = [
  '岁岁安澜万事顺',
  '所有将来皆可盼',
  '笑里常藏小确幸',
  '浪漫与惊喜常伴',
  '来日必有好回音',
  '人间处处是欢喜',
  '奔赴崭新的浪漫',
  '前路漫漫皆灿烂',
  '所行化坦途生花',
  '一生被温柔以待',
  '不负韶华不负心',
  '万般美好正奔来',
  '岁岁常欢愉胜意',
  '所遇皆良人佳景',
  '心之所向皆星光',
  '平安喜乐常相随',
  '日日有甜梦可栖',
  '自在发光不设限',
  '眼里永远有山海',
  '所念皆如愿以偿',
  '好运与你撞满怀',
  '把日子过成诗行',
];

// 温暖灵动的现代生日短句池
const MODERN_WISHES: { tag: string; text: string }[] = [
  { tag: '生日快乐', text: '今天整片夜空的星光，都为你一个人闪烁' },
  { tag: '许个心愿', text: '吹灭蜡烛的那一秒，宇宙正在悄悄签收你的愿望' },
  { tag: '新的一岁', text: '烦恼全部清零，快乐与好运双向奔赴' },
  { tag: '星光祝福', text: '不必借谁的光亮，你本身就是最耀眼的满天星' },
  { tag: '温柔偏爱', text: '愿你永远拥有被偏爱的底气，和随时出发的自由' },
  { tag: '灵蛇送福', text: '生肖灵蛇守护，愿你新岁事事顺心、步步生花' },
  { tag: '闪耀时刻', text: '愿你走过的每一步，都踩在温柔与惊喜之上' },
  { tag: '岁岁如愿', text: '愿你保持热爱，奔赴下一场更绚烂的山海' },
  { tag: '甜度满分', text: '希望你的每一天，都像今晚的奶油与星光一样甜' },
  { tag: '星河滚烫', text: '愿所有的等待都有回响，所有的努力都被照亮' },
  { tag: '自在如风', text: '按自己的节奏长大，慢慢来，美好都在路上' },
  { tag: '锦鲤附体', text: '接下来一整年，好运会接二连三敲响你的门' },
  { tag: '满怀热望', text: '愿你永远少女/少年心气，眼眸清澈，笑靥如初' },
  { tag: '璀璨今宵', text: '这一刻值得被珍藏，祝你生日快乐、天天快乐' },
];

const TINTS: Tint[] = ['gold', 'rose', 'cream'];

const pickRandom = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/**
 * A + B 结合：动态随机配对的星光「流星衔语」弹幕
 * - 每次划过屏幕后，自动从 400+ 种诗意随机组合、现代祝福、寿星专属句与用户星愿中动态抽取全新一条
 * - 内置防重复队列，持续观看也不会单调循环
 * - 支持鼠标悬停暂停细读
 */
const BlessingMeteors: React.FC<Props> = ({ wishes = [], recipientName, age, visible = true }) => {
  const uidRef = useRef(1);
  const recentTextsRef = useRef<string[]>([]);
  const wishesRef = useRef(wishes);
  const nameRef = useRef(recipientName);
  const ageRef = useRef(age);

  useEffect(() => { wishesRef.current = wishes; }, [wishes]);
  useEffect(() => { nameRef.current = recipientName; }, [recipientName]);
  useEffect(() => { ageRef.current = age; }, [age]);

  /** 随机生成一条不与近期重复的星光祝福 */
  const generateRandomContent = useCallback((): { tag: string; text: string; preferredTint?: Tint } => {
    const recent = recentTextsRef.current;
    const currentWishes = wishesRef.current;
    const name = nameRef.current?.trim();
    const curAge = ageRef.current;

    for (let attempt = 0; attempt < 10; attempt++) {
      const roll = Math.random();
      let candidate: { tag: string; text: string; preferredTint?: Tint };

      if (currentWishes.length > 0 && roll < 0.22) {
        // 22% 概率把用户自己写下的星愿化作金色流星
        const w = pickRandom(currentWishes);
        candidate = { tag: '★ 星愿', text: w.text, preferredTint: 'gold' };
      } else if (name && roll < 0.36) {
        // 寿星专属动态定制句
        const templates = [
          { tag: `致 ${name}`, text: curAge ? `祝你 ${curAge} 岁生日快乐，永远被星光与温柔偏爱` : '祝你生日快乐，新的一岁被温柔与星光紧紧环绕' },
          { tag: `${name} 生日快乐`, text: '愿你眼中有星河，心中有山海，所行皆坦途' },
          { tag: `致 ${name}`, text: curAge ? `${curAge} 岁的新篇章，愿美好与惊喜岁岁相逢` : '愿你自在闪耀，所有心愿都在星光里开花' },
          { tag: `${name} 巳巳如意`, text: '今夜所有烛火与流星，都为你点亮崭新的一年' },
        ];
        candidate = { ...pickRandom(templates), preferredTint: 'gold' };
      } else if (roll < 0.72) {
        // 诗意上句 × 下句 × 签头 自由随机组合（400+ 种组合）
        const tag = pickRandom(TAG_POOL);
        const first = pickRandom(FIRST_HALVES);
        const second = pickRandom(SECOND_HALVES);
        candidate = { tag, text: `${first}，${second}` };
      } else {
        // 温暖现代短句池
        candidate = pickRandom(MODERN_WISHES);
      }

      if (!recent.includes(candidate.text) || attempt === 9) {
        recent.push(candidate.text);
        if (recent.length > 14) recent.shift();
        return candidate;
      }
    }

    return { tag: pickRandom(TAG_POOL), text: `${pickRandom(FIRST_HALVES)}，${pickRandom(SECOND_HALVES)}` };
  }, []);

  /** 为指定轨道构造一颗全新流星弹幕 */
  const createMeteorForLane = useCallback(
    (laneIndex: number, initialStagger = false): ActiveMeteor => {
      const lane = LANES[laneIndex];
      const { tag, text, preferredTint } = generateRandomContent();
      const durationSec = 21 + Math.random() * 9.5;
      // 首次挂载时错开出场：部分直接已在途中，部分稍后缓缓飞入
      const initialDelaySec = initialStagger
        ? (laneIndex % 2 === 0 ? -(Math.random() * durationSec * 0.55) : 1.5 + laneIndex * 2.1 + Math.random() * 2.5)
        : 0.6 + Math.random() * 3.8;

      const jitterY = (Math.random() - 0.5) * 2.2;
      const tint = preferredTint ?? pickRandom(TINTS);

      return {
        uid: uidRef.current++,
        laneIndex,
        tag,
        text,
        laneTopPct: lane.top + jitterY,
        durationSec,
        initialDelaySec,
        tiltDeg: lane.tilt + (Math.random() - 0.5) * 0.8,
        scale: preferredTint === 'gold' ? Math.max(lane.scale, 1.0) : lane.scale,
        opacity: preferredTint === 'gold' ? Math.max(lane.opacity, 0.92) : lane.opacity,
        tint,
      };
    },
    [generateRandomContent]
  );

  const [meteors, setMeteors] = useState<ActiveMeteor[]>(() =>
    LANES.map((_, idx) => createMeteorForLane(idx, true))
  );

  // 每当某一条流星划出左侧屏幕，立即随机生成一条全新的祝福接力出场
  const handleMeteorEnd = useCallback(
    (laneIndex: number) => {
      setMeteors((prev) =>
        prev.map((m) => (m.laneIndex === laneIndex ? createMeteorForLane(laneIndex, false) : m))
      );
    },
    [createMeteorForLane]
  );

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-10 overflow-hidden pointer-events-none select-none"
      style={{
        WebkitMaskImage:
          'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.92) 9%, black 18%, black 82%, rgba(0,0,0,0.92) 91%, transparent 100%)',
        maskImage:
          'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.92) 9%, black 18%, black 82%, rgba(0,0,0,0.92) 91%, transparent 100%)',
      }}
    >
      <style>{`
        @keyframes starlight-meteor-once {
          0% {
            transform: translate3d(106vw, -24px, 0) rotate(var(--tilt));
            opacity: 0;
          }
          7% {
            opacity: var(--base-op);
          }
          92% {
            opacity: var(--base-op);
          }
          100% {
            transform: translate3d(-120%, 36px, 0) rotate(var(--tilt));
            opacity: 0;
          }
        }
        @keyframes starlight-head-twinkle {
          0%, 100% { transform: scale(0.92) rotate(0deg); opacity: 0.88; }
          50% { transform: scale(1.16) rotate(12deg); opacity: 1; }
        }
        .blessing-meteor-track {
          position: absolute;
          left: 0;
          white-space: nowrap;
          will-change: transform, opacity;
          animation: starlight-meteor-once var(--dur) linear 1 forwards;
          animation-delay: var(--delay);
        }
        .blessing-meteor-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      {meteors.map((item) => {
        const starColor =
          item.tint === 'gold' ? '#ffe29e' : item.tint === 'rose' ? '#ff9ec4' : '#fff7eb';
        const trailGradient =
          item.tint === 'gold'
            ? 'linear-gradient(90deg, rgba(255,226,158,0.65) 0%, rgba(255,180,140,0.26) 45%, rgba(255,148,186,0) 100%)'
            : item.tint === 'rose'
              ? 'linear-gradient(90deg, rgba(255,164,200,0.62) 0%, rgba(255,216,155,0.24) 48%, rgba(255,164,200,0) 100%)'
              : 'linear-gradient(90deg, rgba(255,248,236,0.58) 0%, rgba(255,214,162,0.22) 48%, rgba(255,248,236,0) 100%)';

        return (
          <div
            key={item.uid}
            className="blessing-meteor-track pointer-events-auto cursor-default group"
            onAnimationEnd={() => handleMeteorEnd(item.laneIndex)}
            style={
              {
                top: `${item.laneTopPct}%`,
                '--dur': `${item.durationSec}s`,
                '--delay': `${item.initialDelaySec}s`,
                '--tilt': `${item.tiltDeg}deg`,
                '--base-op': item.opacity,
              } as React.CSSProperties
            }
          >
            <div
              className="inline-flex items-center gap-2 transition-transform duration-300 group-hover:scale-105"
              style={{ transform: `scale(${item.scale})` }}
            >
              {/* 领头璀璨四角星芒 + 柔光星晕 */}
              <span className="relative inline-flex items-center justify-center w-5 h-5 shrink-0">
                <span
                  className="absolute inset-0 rounded-full blur-[5px]"
                  style={{ background: starColor, opacity: 0.65 }}
                />
                <svg
                  viewBox="0 0 24 24"
                  className="relative w-4 h-4"
                  style={{ animation: 'starlight-head-twinkle 2.6s ease-in-out infinite' }}
                >
                  <path
                    d="M12 1 Q13.4 10.6 23 12 Q13.4 13.4 12 23 Q10.6 13.4 1 12 Q10.6 10.6 12 1 Z"
                    fill="#ffffff"
                  />
                </svg>
              </span>

              {/* 烫金星光衬线体祝福语 */}
              <span
                className="inline-flex items-baseline gap-1.5 tracking-[0.14em] font-serif"
                style={{
                  textShadow:
                    item.tint === 'gold'
                      ? '0 0 12px rgba(255, 210, 138, 0.55), 0 1px 4px rgba(10, 4, 18, 0.85)'
                      : '0 0 12px rgba(255, 146, 188, 0.52), 0 1px 4px rgba(10, 4, 18, 0.85)',
                }}
              >
                <span className="text-xs md:text-[13px] font-semibold" style={{ color: starColor }}>
                  {item.tag}
                </span>
                <span className="text-[11px] opacity-55" style={{ color: starColor }}>
                  ·
                </span>
                <span className="text-xs md:text-[13.5px] font-normal" style={{ color: 'rgba(255, 246, 238, 0.92)' }}>
                  {item.text}
                </span>
              </span>

              {/* 后拖流星渐隐光尾 + 微闪星尘点 */}
              <span className="relative inline-flex items-center ml-1 shrink-0">
                <span
                  className="block h-[1.5px] w-24 md:w-36 rounded-full"
                  style={{ background: trailGradient }}
                />
                <span
                  className="absolute left-5 -top-1.5 w-1 h-1 rounded-full"
                  style={{ background: starColor, opacity: 0.65, boxShadow: `0 0 6px ${starColor}` }}
                />
                <span
                  className="absolute left-14 top-1 w-[3px] h-[3px] rounded-full"
                  style={{ background: '#fff6ea', opacity: 0.48 }}
                />
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default BlessingMeteors;
