import * as THREE from 'three';
import type { GameContext, Sfx } from './types';

// ================== SUARA (WebAudio sintetis) ==================

interface NoiseOpts { type?: BiquadFilterType; f0?: number; f1?: number; q?: number; gain?: number; attack?: number; delay?: number }
interface ToneOpts { type?: OscillatorType; f0?: number; f1?: number; gain?: number; attack?: number; delay?: number }

function env(g: GainNode, t: number, dur: number, gain: number, attack: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

export function createSfx(ctx: GameContext): Sfx {
  let actx: AudioContext | null = null;
  let master: GainNode;
  let noiseBuf: AudioBuffer;

  function noise(dur: number, { type = 'bandpass', f0 = 800, f1 = f0, q = 1, gain = 0.4, attack = 0.01, delay = 0 }: NoiseOpts = {}): void {
    if (!actx) return;
    const t = actx.currentTime + delay;
    const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = actx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = actx.createGain(); env(g, t, dur, gain, attack);
    src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + dur + 0.05);
  }

  function tone(dur: number, { type = 'sine', f0 = 440, f1 = f0, gain = 0.2, attack = 0.01, delay = 0 }: ToneOpts = {}): void {
    if (!actx) return;
    const t = actx.currentTime + delay;
    const o = actx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = actx.createGain(); env(g, t, dur, gain, attack);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  }

  const whoosh = (): void => { noise(0.35, { f0: 500, f1: 2500, q: 0.7, gain: 0.45 }); };

  return {
    init() {
      if (actx) return;
      // webkitAudioContext untuk Safari lama
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      actx = new AC();
      master = actx.createGain(); master.gain.value = 0.45; master.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    },
    equip(f = 500) { tone(0.3, { f0: f, f1: f * 2, gain: 0.08, attack: 0.05 }); noise(0.25, { f0: 3000, f1: 6000, gain: 0.05, attack: 0.08 }); },
    whoosh,
    fire() { whoosh(); tone(0.3, { type: 'sawtooth', f0: 220, f1: 70, gain: 0.06 }); },
    boom(s = 1) {
      noise(0.9 * s, { type: 'lowpass', f0: 2000, f1: 80, gain: Math.min(0.9, 0.6 * s), q: 0.5 });
      tone(0.7 * s, { f0: 130, f1: 32, gain: Math.min(0.9, 0.55 * s) });
    },
    zap() {
      noise(0.3, { type: 'highpass', f0: 3000, f1: 1500, gain: 0.35 });
      for (let i = 0; i < 6; i++) tone(0.05, { type: 'square', f0: 200 + Math.random() * 1200, f1: 100 + Math.random() * 400, gain: 0.07, delay: i * 0.035 });
    },
    barrier() { tone(0.8, { type: 'triangle', f0: 180, f1: 360, gain: 0.18, attack: 0.05 }); noise(0.6, { f0: 800, f1: 3000, q: 2, gain: 0.15, attack: 0.1 }); },
    nova() { tone(1.0, { type: 'sawtooth', f0: 90, f1: 400, gain: 0.08, attack: 0.3 }); whoosh(); },
    growl(v = 1) { tone(0.6, { type: 'sawtooth', f0: 95, f1: 60, gain: 0.12 * v, attack: 0.05 }); noise(0.5, { type: 'lowpass', f0: 500, f1: 200, gain: 0.15 * v, attack: 0.05 }); },
    grunt(v = 1) { tone(0.12, { type: 'square', f0: 240 + Math.random() * 60, f1: 150, gain: 0.05 * v }); },
    squeal(v = 1) { tone(0.18, { type: 'triangle', f0: 500 + Math.random() * 200, f1: 900, gain: 0.12 * v }); },
    die(v = 1) { tone(0.5, { type: 'triangle', f0: 700, f1: 180, gain: 0.12 * v }); },
    thud(v = 1) { noise(0.2, { type: 'lowpass', f0: 600, f1: 80, gain: 0.4 * v }); tone(0.18, { f0: 110, f1: 45, gain: 0.3 * v }); },
    hurt() { tone(0.25, { type: 'sawtooth', f0: 180, f1: 90, gain: 0.12 }); noise(0.15, { type: 'lowpass', f0: 1200, f1: 300, gain: 0.25 }); },
    horn() { tone(1.3, { type: 'sawtooth', f0: 110, f1: 104, gain: 0.08, attack: 0.15 }); tone(1.3, { type: 'sawtooth', f0: 165, f1: 156, gain: 0.05, attack: 0.15 }); },
    tsunami() {
      noise(1.6, { type: 'lowpass', f0: 300, f1: 1800, q: 0.7, gain: 0.5, attack: 0.25 });
      noise(1.2, { type: 'bandpass', f0: 2500, f1: 900, q: 0.6, gain: 0.18, attack: 0.1, delay: 0.2 });
      tone(1.2, { f0: 70, f1: 45, gain: 0.3, attack: 0.2 });
    },
    splash(v = 1) { noise(0.35, { type: 'highpass', f0: 1500, f1: 600, gain: 0.25 * v }); },
    volAt(p) { return THREE.MathUtils.clamp(1 - ctx.render.camera.position.distanceTo(p) / 30, 0.05, 1); },
  };
}
