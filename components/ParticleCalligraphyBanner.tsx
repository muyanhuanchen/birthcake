import React, { useEffect, useRef } from 'react';

interface Props {
  /** 用户开始拆封或展开信纸后为 true：星尘文字平滑上移、轻柔淡化并退入背景层 */
  receded?: boolean;
}

interface CalligraphyParticle {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  rx: number;
  ry: number;
  size: number;
  phase: number;
  speed: number;
  order: number;
  color: string;
  sparkle: boolean;
}

const PALETTE = ['#ffe7a8', '#ffc466', '#fffaf0', '#ffb8d6', '#b8e6ff'];

/**
 * 2D 鎏金星尘粒子手写祝福（用于生日信笺前景图层）：
 * - 信封未拆封时：在信封正上方由左至右凝聚出璀璨的「Happy Birthday · 生日快乐」并持续闪烁
 * - 点击启封 / 展开信纸时：随用户操作平滑上移、柔焦淡化并缓缓退到信纸背后作为星辉背景
 */
const ParticleCalligraphyBanner: React.FC<Props> = ({ receded = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recededRef = useRef(receded);
  useEffect(() => {
    recededRef.current = receded;
  }, [receded]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const logicalW = 860;
    const logicalH = 230;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = logicalW * dpr;
    canvas.height = logicalH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 离屏采样「Happy Birthday」花体英文 +「生 日 快 乐」衬线中文
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = logicalW;
    sampleCanvas.height = logicalH;
    const sctx = sampleCanvas.getContext('2d')!;
    sctx.clearRect(0, 0, logicalW, logicalH);
    sctx.fillStyle = '#ffffff';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';

    sctx.font = "italic 600 84px 'Playfair Display', 'Cormorant Garamond', Georgia, serif";
    sctx.fillText('Happy Birthday', logicalW / 2, 76);

    // 中间细金分隔线
    sctx.fillRect(logicalW / 2 - 160, 134, 118, 2);
    sctx.fillRect(logicalW / 2 + 42, 134, 118, 2);

    sctx.font = "600 42px 'Noto Serif SC', 'Songti SC', 'SimSun', serif";
    sctx.fillText('生 日 快 乐', logicalW / 2, 178);

    const img = sctx.getImageData(0, 0, logicalW, logicalH).data;
    const rawPts: { x: number; y: number }[] = [];
    const step = 3;
    for (let y = 0; y < logicalH; y += step) {
      for (let x = 0; x < logicalW; x += step) {
        if (img[(y * logicalW + x) * 4 + 3] > 110) {
          rawPts.push({ x, y });
        }
      }
    }

    // Fisher-Yates 洗牌均匀抽样至 2100 颗粒子，丝滑 60fps
    for (let i = rawPts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = rawPts[i];
      rawPts[i] = rawPts[j];
      rawPts[j] = tmp;
    }

    const maxParticles = Math.min(2100, rawPts.length);
    const particles: CalligraphyParticle[] = [];
    for (let i = 0; i < maxParticles; i++) {
      const pt = rawPts[i];
      const angle = Math.random() * Math.PI * 2;
      const dist = 60 + Math.random() * 190;
      const pick = Math.random();
      const color =
        pick < 0.46 ? PALETTE[0] :
        pick < 0.72 ? PALETTE[1] :
        pick < 0.87 ? PALETTE[2] :
        pick < 0.94 ? PALETTE[3] :
        PALETTE[4];
      particles.push({
        tx: pt.x + (Math.random() - 0.5) * 1.4,
        ty: pt.y + (Math.random() - 0.5) * 1.4,
        sx: pt.x + Math.cos(angle) * dist,
        sy: pt.y + Math.sin(angle) * dist * 0.55 - 24,
        rx: (Math.random() - 0.5) * 28,
        ry: (Math.random() - 0.5) * 16 - 10,
        size: 1.05 + Math.pow(Math.random(), 2.2) * 2.15,
        phase: Math.random() * Math.PI * 2,
        speed: 1.6 + Math.random() * 2.6,
        order: Math.max(0, Math.min(1, (pt.x - 110) / (logicalW - 220))),
        color,
        sparkle: i % 16 === 0,
      });
    }

    let rafId = 0;
    const startTs = performance.now();
    let lastTs = startTs;
    let recedeBlend = recededRef.current ? 1 : 0;

    const drawCross = (x: number, y: number, r: number, alpha: number, col: string) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x - 0.7, y - 0.7, x, y - r);
      ctx.quadraticCurveTo(x + 0.7, y - 0.7, x + r, y);
      ctx.quadraticCurveTo(x + 0.7, y + 0.7, x, y + r);
      ctx.quadraticCurveTo(x - 0.7, y + 0.7, x - r, y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      const elapsed = (now - startTs) / 1000;

      const targetRecede = recededRef.current ? 1 : 0;
      recedeBlend += (targetRecede - recedeBlend) * (1 - Math.exp(-dt * 2.6));

      ctx.clearRect(0, 0, logicalW, logicalH);

      // 柔和的鎏金背后星晕，让文字在深紫夜空上更有层次
      const haloGrad = ctx.createRadialGradient(
        logicalW / 2,
        logicalH * 0.48,
        12,
        logicalW / 2,
        logicalH * 0.48,
        logicalW * 0.42
      );
      const haloAlpha = (0.16 * (1 - recedeBlend * 0.55)) * Math.min(1, elapsed / 0.8);
      haloGrad.addColorStop(0, `rgba(255, 214, 148, ${haloAlpha.toFixed(3)})`);
      haloGrad.addColorStop(0.55, `rgba(255, 148, 192, ${(haloAlpha * 0.35).toFixed(3)})`);
      haloGrad.addColorStop(1, 'rgba(255, 148, 192, 0)');
      ctx.fillStyle = haloGrad;
      ctx.fillRect(0, 0, logicalW, logicalH);

      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        // 由左至右在 1.55 秒内优雅汇聚成型
        const delay = p.order * 0.58;
        const rawP = Math.max(0, Math.min(1, (elapsed - delay) / 1.05));
        const ease = rawP * rawP * (3 - 2 * rawP);
        if (ease <= 0.01) continue;

        const driftX = Math.cos(elapsed * 1.1 + p.phase) * (1.2 + recedeBlend * 2.4);
        const driftY = Math.sin(elapsed * 1.55 + p.phase) * (1.6 + recedeBlend * 2.8);

        const baseX = p.sx + (p.tx - p.sx) * ease + p.rx * recedeBlend + driftX;
        const baseY = p.sy + (p.ty - p.sy) * ease + p.ry * recedeBlend + driftY;

        const twinkle = 0.58 + 0.42 * Math.sin(elapsed * p.speed + p.phase);
        const alpha = ease * twinkle * (1 - recedeBlend * 0.38);

        if (p.sparkle && twinkle > 0.84) {
          drawCross(baseX, baseY, p.size * 3.1, Math.min(1, alpha * 0.95), p.color);
        } else {
          ctx.globalAlpha = Math.min(1, alpha * 0.92);
          ctx.fillStyle = p.color;
          const r = p.size * (0.85 + 0.25 * twinkle);
          ctx.beginPath();
          ctx.arc(baseX, baseY, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      className={`pointer-events-none fixed left-1/2 -translate-x-1/2 top-2 sm:top-4 md:top-5 w-[min(94vw,760px)] transition-all duration-[1150ms] ease-out ${
        receded
          ? 'z-0 opacity-35 scale-[0.82] -translate-y-4 blur-[1.4px]'
          : 'z-10 opacity-100 scale-100 translate-y-0 blur-0'
      }`}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="w-full h-auto block"
        style={{ aspectRatio: '860 / 230' }}
      />
    </div>
  );
};

export default ParticleCalligraphyBanner;
