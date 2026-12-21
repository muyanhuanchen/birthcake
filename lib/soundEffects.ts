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

/** 播放轻脆的气球破裂声 + 细碎星尘风铃回响（趣味解压且不刺耳） */
export function playBalloonPop(): void {
  const ctx = getSfxContext();
  if (!ctx) return;

  const t0 = ctx.currentTime;

  // 1. 轻脆的弹性“噗”破音（短促下坠正弦）
  const popOsc = ctx.createOscillator();
  const popGain = ctx.createGain();
  popOsc.type = 'sine';
  popOsc.frequency.setValueAtTime(360, t0);
  popOsc.frequency.exponentialRampToValueAtTime(68, t0 + 0.065);
  popGain.gain.setValueAtTime(0.0001, t0);
  popGain.gain.linearRampToValueAtTime(0.18, t0 + 0.006);
  popGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
  popOsc.connect(popGain);
  popGain.connect(ctx.destination);
  popOsc.start(t0);
  popOsc.stop(t0 + 0.09);

  // 2. 极短气流爆裂声（滤波白噪）
  const noiseDur = 0.065;
  const sampleCount = Math.floor(ctx.sampleRate * noiseDur);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    const env = Math.pow(1 - i / sampleCount, 2.4);
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1450, t0);
  filter.Q.value = 1.1;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, t0);
  noiseGain.gain.linearRampToValueAtTime(0.14, t0 + 0.005);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, t0 + noiseDur);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(t0);
  noise.stop(t0 + noiseDur + 0.01);

  // 3. 星屑彩纸散落的晶莹风铃微音
  const sparkleNotes = [1318.5, 1567.98, 2093.0]; // E6, G6, C7
  sparkleNotes.forEach((freq, idx) => {
    const st = t0 + 0.03 + idx * 0.055;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, st);
    g.gain.setValueAtTime(0.0001, st);
    g.gain.linearRampToValueAtTime(0.048, st + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.42);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(st);
    osc.stop(st + 0.45);
  });
}
