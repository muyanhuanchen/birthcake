/**
 * 内置 Web Audio 八音盒《祝你生日快乐》合成器
 * 输出直接接入共享 AnalyserNode，使 3D 蛋糕粒子与灯带随旋律实时律动。
 */

const NOTE_FREQ: Record<string, number> = {
  F2: 87.31, G2: 98.00, A2: 110.00, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99,
};

interface ScheduledEvent {
  beat: number;
  note: string;
  duration: number;
  velocity: number;
  isHarmony?: boolean;
}

const BPM = 104;
const BEAT_SEC = 60 / BPM;
const LOOP_BEATS = 26;

// 主旋律（C 大调，经典 3/4 拍《祝你生日快乐》）
const MELODY: ScheduledEvent[] = [
  // Happy birth-day to you
  { beat: 0.0, note: 'G4', duration: 0.72, velocity: 0.55 },
  { beat: 0.75, note: 'G4', duration: 0.25, velocity: 0.45 },
  { beat: 1.0, note: 'A4', duration: 1.0, velocity: 0.68 },
  { beat: 2.0, note: 'G4', duration: 1.0, velocity: 0.62 },
  { beat: 3.0, note: 'C5', duration: 1.0, velocity: 0.72 },
  { beat: 4.0, note: 'B4', duration: 2.0, velocity: 0.65 },

  // Happy birth-day to you
  { beat: 6.0, note: 'G4', duration: 0.72, velocity: 0.55 },
  { beat: 6.75, note: 'G4', duration: 0.25, velocity: 0.45 },
  { beat: 7.0, note: 'A4', duration: 1.0, velocity: 0.68 },
  { beat: 8.0, note: 'G4', duration: 1.0, velocity: 0.62 },
  { beat: 9.0, note: 'D5', duration: 1.0, velocity: 0.75 },
  { beat: 10.0, note: 'C5', duration: 2.0, velocity: 0.68 },

  // Happy birth-day dear friend
  { beat: 12.0, note: 'G4', duration: 0.72, velocity: 0.58 },
  { beat: 12.75, note: 'G4', duration: 0.25, velocity: 0.48 },
  { beat: 13.0, note: 'G5', duration: 1.0, velocity: 0.80 },
  { beat: 14.0, note: 'E5', duration: 1.0, velocity: 0.72 },
  { beat: 15.0, note: 'C5', duration: 1.0, velocity: 0.70 },
  { beat: 16.0, note: 'B4', duration: 1.0, velocity: 0.66 },
  { beat: 17.0, note: 'A4', duration: 2.0, velocity: 0.62 },

  // Happy birth-day to you
  { beat: 19.0, note: 'F5', duration: 0.72, velocity: 0.72 },
  { beat: 19.75, note: 'F5', duration: 0.25, velocity: 0.60 },
  { beat: 20.0, note: 'E5', duration: 1.0, velocity: 0.75 },
  { beat: 21.0, note: 'C5', duration: 1.0, velocity: 0.68 },
  { beat: 22.0, note: 'D5', duration: 1.0, velocity: 0.74 },
  { beat: 23.0, note: 'C5', duration: 2.6, velocity: 0.76 },
];

// 柔和圆舞曲分解和弦伴奏
const ACCOMPANIMENT: ScheduledEvent[] = [
  // Bar 1: C
  { beat: 1.0, note: 'C3', duration: 2.2, velocity: 0.26, isHarmony: true },
  { beat: 2.0, note: 'G3', duration: 1.4, velocity: 0.18, isHarmony: true },
  { beat: 3.0, note: 'E4', duration: 1.4, velocity: 0.18, isHarmony: true },
  // Bar 2: G7
  { beat: 4.0, note: 'G2', duration: 2.2, velocity: 0.24, isHarmony: true },
  { beat: 5.0, note: 'D3', duration: 1.4, velocity: 0.17, isHarmony: true },
  { beat: 5.5, note: 'G3', duration: 1.2, velocity: 0.14, isHarmony: true },
  // Bar 3: G7
  { beat: 7.0, note: 'G2', duration: 2.2, velocity: 0.24, isHarmony: true },
  { beat: 8.0, note: 'D3', duration: 1.4, velocity: 0.17, isHarmony: true },
  { beat: 9.0, note: 'F3', duration: 1.4, velocity: 0.18, isHarmony: true },
  // Bar 4: C
  { beat: 10.0, note: 'C3', duration: 2.2, velocity: 0.26, isHarmony: true },
  { beat: 11.0, note: 'G3', duration: 1.4, velocity: 0.18, isHarmony: true },
  { beat: 11.5, note: 'E4', duration: 1.2, velocity: 0.15, isHarmony: true },
  // Bar 5: C -> C7
  { beat: 13.0, note: 'C3', duration: 2.2, velocity: 0.28, isHarmony: true },
  { beat: 14.0, note: 'G3', duration: 1.4, velocity: 0.20, isHarmony: true },
  { beat: 15.0, note: 'E4', duration: 1.4, velocity: 0.20, isHarmony: true },
  // Bar 6: F
  { beat: 16.0, note: 'F2', duration: 2.4, velocity: 0.26, isHarmony: true },
  { beat: 17.0, note: 'C3', duration: 1.8, velocity: 0.20, isHarmony: true },
  { beat: 18.0, note: 'A3', duration: 1.6, velocity: 0.18, isHarmony: true },
  // Bar 7: C/G
  { beat: 20.0, note: 'G2', duration: 2.0, velocity: 0.24, isHarmony: true },
  { beat: 21.0, note: 'C3', duration: 1.4, velocity: 0.18, isHarmony: true },
  { beat: 21.5, note: 'G3', duration: 1.2, velocity: 0.16, isHarmony: true },
  // Bar 8: G7 -> C
  { beat: 22.0, note: 'G2', duration: 1.2, velocity: 0.24, isHarmony: true },
  { beat: 22.5, note: 'F3', duration: 1.0, velocity: 0.16, isHarmony: true },
  { beat: 23.0, note: 'C3', duration: 2.8, velocity: 0.28, isHarmony: true },
  { beat: 23.25, note: 'G3', duration: 2.5, velocity: 0.20, isHarmony: true },
  { beat: 23.5, note: 'E4', duration: 2.2, velocity: 0.18, isHarmony: true },
];

const SCORE: ScheduledEvent[] = [...MELODY, ...ACCOMPANIMENT].sort((a, b) => a.beat - b.beat);

export class BirthdayMusicBox {
  private ctx: AudioContext;
  private masterGain: GainNode;
  private delayNode: DelayNode;
  private delayFeedback: GainNode;
  private running = false;
  private timerId: number | null = null;
  private loopStartTime = 0;
  private nextEventIndex = 0;

  constructor(ctx: AudioContext, destination: AudioNode) {
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.68;

    // 轻柔回声营造八音盒共鸣腔质感
    this.delayNode = ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.24;

    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.22;

    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 2200;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.26;

    this.masterGain.connect(destination);
    this.masterGain.connect(this.delayNode);
    this.delayNode.connect(wetFilter);
    wetFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    wetFilter.connect(wetGain);
    wetGain.connect(destination);
  }

  private playTine(freq: number, startTime: number, durationSec: number, velocity: number, isHarmony: boolean) {
    const decay = Math.max(0.55, durationSec * (isHarmony ? 1.15 : 1.55));
    const endTime = startTime + decay + 0.08;

    // 基频：温润正弦波
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    const env1 = this.ctx.createGain();
    env1.gain.setValueAtTime(0.0001, startTime);
    env1.gain.linearRampToValueAtTime(velocity * 0.42, startTime + 0.008);
    env1.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc1.connect(env1);
    env1.connect(this.masterGain);
    osc1.start(startTime);
    osc1.stop(endTime + 0.02);

    // 二次泛音：八音盒金属清脆感
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const env2 = this.ctx.createGain();
    env2.gain.setValueAtTime(0.0001, startTime);
    env2.gain.linearRampToValueAtTime(velocity * (isHarmony ? 0.06 : 0.14), startTime + 0.005);
    env2.gain.exponentialRampToValueAtTime(0.0001, startTime + decay * 0.48);

    osc2.connect(env2);
    env2.connect(this.masterGain);
    osc2.start(startTime);
    osc2.stop(startTime + decay * 0.5 + 0.02);

    // 主旋律增加极短晶莹高频泛音
    if (!isHarmony) {
      const osc3 = this.ctx.createOscillator();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(freq * 3, startTime);

      const env3 = this.ctx.createGain();
      env3.gain.setValueAtTime(0.0001, startTime);
      env3.gain.linearRampToValueAtTime(velocity * 0.045, startTime + 0.003);
      env3.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);

      osc3.connect(env3);
      env3.connect(this.masterGain);
      osc3.start(startTime);
      osc3.stop(startTime + 0.18);
    }
  }

  private schedule = () => {
    if (!this.running || this.ctx.state !== 'running') return;
    const lookahead = 0.25;
    const now = this.ctx.currentTime;

    while (true) {
      const ev = SCORE[this.nextEventIndex];
      const eventTime = this.loopStartTime + ev.beat * BEAT_SEC;
      if (eventTime > now + lookahead) break;

      if (eventTime >= now - 0.05) {
        const freq = NOTE_FREQ[ev.note];
        if (freq) {
          this.playTine(freq, Math.max(now, eventTime), ev.duration * BEAT_SEC, ev.velocity, !!ev.isHarmony);
        }
      }

      this.nextEventIndex++;
      if (this.nextEventIndex >= SCORE.length) {
        this.nextEventIndex = 0;
        this.loopStartTime += LOOP_BEATS * BEAT_SEC;
      }
    }
  };

  start() {
    if (this.running) return;
    this.running = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.68, now, 0.04);
    this.loopStartTime = now + 0.08;
    this.nextEventIndex = 0;
    this.schedule();
    this.timerId = window.setInterval(this.schedule, 80);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
  }

  dispose() {
    this.stop();
    try {
      this.masterGain.disconnect();
      this.delayNode.disconnect();
      this.delayFeedback.disconnect();
    } catch {
      // ignore disconnect errors
    }
  }
}
