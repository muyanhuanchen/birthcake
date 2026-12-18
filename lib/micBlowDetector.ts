/**
 * 麦克风真实吹气检测器
 * 关闭浏览器降噪（noiseSuppression: false）以准确捕捉持续气流风声，
 * 通过低频气流能量与宽带湍流特征输出平滑的吹气强度 (0~1) 与累计熄灭进度 (0~1)。
 */

export interface BlowSample {
  strength: number; // 实时气流强度 0..1（用于驱动 3D 火焰摇曳倾斜）
  progress: number; // 累计吹灭进度 0..1（达到 1 时吹灭全部蜡烛）
}

export class MicBlowDetector {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private running = false;
  private smoothStrength = 0;
  private blowProgress = 0;
  private lastTs = 0;
  private onSample: (sample: BlowSample) => void;
  private onComplete: () => void;

  constructor(onSample: (sample: BlowSample) => void, onComplete: () => void) {
    this.onSample = onSample;
    this.onComplete = onComplete;
  }

  async start(): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('当前浏览器不支持麦克风访问');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.45;
    source.connect(this.analyser);

    this.running = true;
    this.smoothStrength = 0;
    this.blowProgress = 0;
    this.lastTs = performance.now();

    const freqBuf = new Uint8Array(this.analyser.frequencyBinCount);
    const timeBuf = new Uint8Array(this.analyser.fftSize);

    const loop = (now: number) => {
      if (!this.running || !this.analyser) return;
      const dt = Math.min((now - this.lastTs) / 1000, 0.1);
      this.lastTs = now;

      this.analyser.getByteFrequencyData(freqBuf);
      this.analyser.getByteTimeDomainData(timeBuf);

      // 1. 计算时域 RMS 振幅
      let rmsSum = 0;
      for (let i = 0; i < timeBuf.length; i++) {
        const v = (timeBuf[i] - 128) / 128;
        rmsSum += v * v;
      }
      const rms = Math.sqrt(rmsSum / timeBuf.length);

      // 2. 吹气声特征：低频风压 (bins 1..14) + 中高频气噪 (bins 15..70) 同时抬升
      let lowSum = 0;
      for (let i = 1; i <= 14; i++) lowSum += freqBuf[i];
      const lowAvg = lowSum / 14 / 255;

      let midSum = 0;
      for (let i = 15; i <= 70; i++) midSum += freqBuf[i];
      const midAvg = midSum / 56 / 255;

      // 综合风压指标（对柔和人声不敏感，对靠近麦克风吹气响应灵敏）
      const rawEnergy = Math.max(0, lowAvg * 0.65 + midAvg * 0.35 + rms * 0.7 - 0.17);
      const instant = Math.min(1, rawEnergy * 2.6);

      this.smoothStrength += (instant - this.smoothStrength) * Math.min(1, dt * 12);

      // 持续吹气约 0.65 秒即可吹灭全部蜡烛，中断时缓慢回落
      if (this.smoothStrength > 0.24) {
        this.blowProgress = Math.min(1, this.blowProgress + dt * (0.9 + this.smoothStrength * 1.1));
      } else {
        this.blowProgress = Math.max(0, this.blowProgress - dt * 0.55);
      }

      this.onSample({
        strength: this.smoothStrength,
        progress: this.blowProgress,
      });

      if (this.blowProgress >= 1) {
        this.stop();
        this.onComplete();
        return;
      }

      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.smoothStrength = 0;
    this.blowProgress = 0;
  }
}
