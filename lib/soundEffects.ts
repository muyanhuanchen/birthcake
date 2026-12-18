/**
 * 轻柔的 Web Audio 生日仪式音效（烟花绽放与星灯许愿晶莹音效）
 * 无需外部音频文件，实时合成且音量克制，不会压过八音盒背景音乐。
 */

let sfxCtx: AudioContext | null = null;

function getSfxContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sfxCtx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      sfxCtx = new AudioCtx();
    }
    if (sfxCtx.state === 'suspended') {
      sfxCtx.resume().catch(() => {});
    }
    return sfxCtx;
  } catch {
    return null;
  }
}

/** 播放轻柔的烟花绽放声（低频暖砰 + 高频星火闪烁） */
export function playFireworkSound(delaySec = 0): void {
  const ctx = getSfxContext();
  if (!ctx) return;

  const t0 = ctx.currentTime + delaySec;

  // 1. 柔和低频绽放冲击
  const osc = ctx.createOscillator();
  const boomGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, t0);
  osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.24);
  boomGain.gain.setValueAtTime(0.0001, t0);
  boomGain.gain.linearRampToValueAtTime(0.14, t0 + 0.015);
  boomGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
  osc.connect(boomGain);
  boomGain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.34);

  // 2. 滤波白噪声模拟星火散落沙沙声
  const duration = 0.75;
  const sampleCount = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const env = Math.pow(1 - i / sampleCount, 1.8);
    // 稀疏闪烁粒子感
    const crackle = Math.random() > 0.72 ? 1 : 0.25;
    data[i] = (Math.random() * 2 - 1) * env * crackle;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(2600, t0);
  bandpass.Q.value = 0.9;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, t0);
  noiseGain.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  noise.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(t0);
  noise.stop(t0 + duration + 0.02);
}

/** 播放许愿星灯放飞时的晶莹上行和弦音效 */
export function playWishChime(): void {
  const ctx = getSfxContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 E5 G5 C6 E6
  const now = ctx.currentTime;
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.085;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.09, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 1.15);
  });
}
