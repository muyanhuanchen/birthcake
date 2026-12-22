import React, { useEffect, useRef } from 'react';
import { AudioData } from '../types';
import { BirthdayMusicBox } from '../lib/birthdayMusicBox';

export const BUILTIN_MUSICBOX_URL = 'builtin:birthday-musicbox';

interface Props {
  isPlaying: boolean;
  audioUrl?: string;
  onAudioUpdate: (data: AudioData) => void;
  /** 有声自动播放被浏览器拦截时回调（用于界面提示用户点击开声） */
  onAutoplayBlocked?: () => void;
}

const AudioHandler: React.FC<Props> = ({ isPlaying, audioUrl = BUILTIN_MUSICBOX_URL, onAudioUpdate, onAutoplayBlocked }) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicBoxRef = useRef<BirthdayMusicBox | null>(null);
  const rafRef = useRef<number | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const audioUrlRef = useRef(audioUrl);
  const onAudioUpdateRef = useRef(onAudioUpdate);
  const onAutoplayBlockedRef = useRef(onAutoplayBlocked);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { audioUrlRef.current = audioUrl; }, [audioUrl]);
  useEffect(() => { onAudioUpdateRef.current = onAudioUpdate; }, [onAudioUpdate]);
  useEffect(() => { onAutoplayBlockedRef.current = onAutoplayBlocked; }, [onAutoplayBlocked]);

  const ensureAudioGraph = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.crossOrigin = 'anonymous';
      audioRef.current.loop = true;
      (window as any).__birthdayAudio = audioRef.current;
    }
    if (!audioContextRef.current) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      analyser.connect(ctx.destination);

      const source = ctx.createMediaElementSource(audioRef.current);
      source.connect(analyser);

      audioContextRef.current = ctx;
      analyserRef.current = analyser;
      sourceRef.current = source;
      musicBoxRef.current = new BirthdayMusicBox(ctx, analyser);
    }
  };

  // 首次用户交互后唤醒 AudioContext 并恢复发声（尊重用户暂停意愿）
  useEffect(() => {
    const unlock = () => {
      if (!isPlayingRef.current || !audioUrlRef.current) return;
      ensureAudioGraph();
      const ctx = audioContextRef.current;
      const audio = audioRef.current;
      const isBuiltin = audioUrlRef.current === BUILTIN_MUSICBOX_URL;

      if (ctx && ctx.state === 'suspended') {
        ctx.resume().then(() => {
          if (isBuiltin && isPlayingRef.current) {
            musicBoxRef.current?.start();
          }
        }).catch(() => {});
      }

      if (!isBuiltin && audio) {
        const resolvedUrl = new URL(audioUrlRef.current, window.location.href).href;
        if (audio.src !== resolvedUrl) {
          audio.src = resolvedUrl;
        }
        if (audio.paused) {
          audio.muted = false;
          audio.play().catch(() => {
            audio.muted = true;
            audio.play().catch(() => {});
          });
        } else if (audio.muted) {
          audio.muted = false;
        }
      }
    };
    document.addEventListener('pointerdown', unlock);
    return () => document.removeEventListener('pointerdown', unlock);
  }, []);

  // 统一管理内置八音盒与用户上传音乐的播放/暂停及频谱采集
  useEffect(() => {
    if (!audioUrl) return;
    ensureAudioGraph();
    const ctx = audioContextRef.current!;
    const audio = audioRef.current!;
    const musicBox = musicBoxRef.current!;
    const isBuiltin = audioUrl === BUILTIN_MUSICBOX_URL;

    if (isPlaying) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      if (isBuiltin) {
        audio.pause();
        if (ctx.state === 'suspended') {
          onAutoplayBlockedRef.current?.();
        }
        musicBox.start();
      } else {
        musicBox.stop();
        const resolvedUrl = new URL(audioUrl, window.location.href).href;
        if (audio.src !== resolvedUrl) {
          audio.src = resolvedUrl;
        }
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((error: any) => {
            console.warn('Audio autoplay prevented or failed:', error);
            if (error && error.name === 'NotAllowedError' && !audio.muted) {
              onAutoplayBlockedRef.current?.();
              audio.muted = true;
              audio.play().catch((e: any) => console.warn('Muted autoplay also failed:', e));
            }
          });
        }
      }

      const update = () => {
        if (analyserRef.current) {
          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
          analyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const average = sum / dataArray.length;
          onAudioUpdateRef.current({
            averageFrequency: average,
            frequencyData: dataArray,
          });
        }
        rafRef.current = requestAnimationFrame(update);
      };
      update();
    } else {
      musicBox.stop();
      audio.pause();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      onAudioUpdateRef.current({ averageFrequency: 0, frequencyData: new Uint8Array(0) });
    }

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, audioUrl]);

  useEffect(() => {
    return () => {
      musicBoxRef.current?.dispose();
      audioRef.current?.pause();
    };
  }, []);

  return null;
};

export default AudioHandler;
