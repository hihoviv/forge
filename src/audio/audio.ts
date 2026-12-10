/**
 * Procedural audio: every sound is synthesised with WebAudio at runtime (no asset files).
 * - one-shot SFX for construction, demolition, sales, milestones, research and warnings
 * - ambient layers (machine hum, belt rattle, wind, night insects) whose gains follow
 *   what is actually on screen and running
 */
export type Sfx = 'place' | 'belt' | 'demolish' | 'sale' | 'milestone' | 'research' | 'warn' | 'click' | 'error';

const VOL_KEY = 'forge.volume';

export function getVolume(): number {
  const v = Number(localStorage.getItem(VOL_KEY) ?? '0.6');
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.6;
}

export interface AmbientLevels {
  /** 0..1 working machines nearby */
  machines: number;
  /** 0..1 moving belts nearby */
  belts: number;
  /** 0..1 generators under load nearby */
  power: number;
  /** 0..1 night */
  night: number;
  /** camera zoom (closer → louder machinery, quieter wind) */
  zoom: number;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private noise!: AudioBuffer;
  private amb: Record<'machines' | 'belts' | 'power' | 'wind' | 'insects', GainNode> | null = null;
  private lastPlayed = new Map<Sfx, number>();
  volume = getVolume();

  /** Must be called from a user gesture (browser autoplay policy). Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);
    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.55;
    this.ambBus.connect(this.master);
    // 2 s of white noise shared by every noise-based sound
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      d[i] = (seed / 4294967296) * 2 - 1;
    }
    this.startAmbient();
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    localStorage.setItem(VOL_KEY, String(this.volume));
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  destroy(): void {
    void this.ctx?.close();
    this.ctx = null;
    this.amb = null;
  }

  // ------------------------------------------------------------------ building blocks
  private noiseSrc(loop = false): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.loop = loop;
    return s;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private tone(type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number, attack = 0.005): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    this.env(g, t, peak, attack, dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  private burst(t: number, dur: number, peak: number, filter: BiquadFilterType, freq: number, q = 1): void {
    const ctx = this.ctx!;
    const s = this.noiseSrc();
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.004, dur);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.05);
  }

  // ------------------------------------------------------------------ one-shots
  play(name: Sfx, intensity = 1): void {
    const ctx = this.ctx;
    if (!ctx || this.volume <= 0) return;
    // per-sound rate limit so a 200-belt drag or a busy terminal never becomes noise
    const minGap: Record<Sfx, number> = { place: 0.06, belt: 0.045, demolish: 0.08, sale: 0.5, milestone: 1, research: 1, warn: 1.2, click: 0.03, error: 0.25 };
    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -1) < minGap[name]) return;
    this.lastPlayed.set(name, now);
    const t = now + 0.005;
    const k = Math.max(0.2, Math.min(1.5, intensity));
    switch (name) {
      case 'place':
        // heavy metallic thunk: low sine drop + filtered impact noise + short ring
        this.tone('sine', 160, 48, t, 0.22, 0.55 * k);
        this.burst(t, 0.09, 0.35 * k, 'lowpass', 900);
        this.tone('triangle', 620, 560, t + 0.01, 0.18, 0.06 * k);
        break;
      case 'belt':
        this.burst(t, 0.05, 0.16, 'bandpass', 2400, 3);
        this.tone('square', 300, 240, t, 0.03, 0.025);
        break;
      case 'demolish':
        for (let i = 0; i < 4; i++) this.burst(t + i * 0.045, 0.12, 0.28 * k, 'lowpass', 600 - i * 90);
        this.tone('sawtooth', 120, 40, t, 0.3, 0.08 * k);
        break;
      case 'sale': {
        // soft two-note register chime
        this.tone('sine', 1318.5, 1318.5, t, 0.25, 0.08);
        this.tone('sine', 1760, 1760, t + 0.08, 0.35, 0.07);
        break;
      }
      case 'milestone': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, i) => {
          this.tone('triangle', f, f, t + i * 0.11, 0.5, 0.12);
          this.tone('sine', f * 2, f * 2, t + i * 0.11, 0.3, 0.03);
        });
        break;
      }
      case 'research': {
        const notes = [659.25, 987.77, 1318.5];
        notes.forEach((f, i) => this.tone('sine', f, f, t + i * 0.14, 0.7, 0.1));
        this.burst(t, 0.6, 0.03, 'highpass', 6000);
        break;
      }
      case 'warn':
        this.tone('square', 440, 440, t, 0.09, 0.05);
        this.tone('square', 349.23, 349.23, t + 0.13, 0.12, 0.05);
        break;
      case 'error':
        this.tone('square', 196, 180, t, 0.1, 0.06);
        break;
      case 'click':
        this.tone('sine', 1800, 1200, t, 0.03, 0.04);
        break;
    }
  }

  // ------------------------------------------------------------------ ambient beds
  private startAmbient(): void {
    const ctx = this.ctx!;
    const mk = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(this.ambBus);
      return g;
    };
    const amb = { machines: mk(), belts: mk(), power: mk(), wind: mk(), insects: mk() };
    // machine hum: detuned 50/100 Hz harmonics with slow beating
    for (const [f, a] of [[55, 0.5], [110, 0.35], [165, 0.12], [111.3, 0.2]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = a;
      o.connect(g).connect(amb.machines);
      o.start();
    }
    // belt rattle: band-passed noise with tremolo
    {
      const s = this.noiseSrc(true);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800;
      f.Q.value = 0.9;
      const trem = ctx.createGain();
      trem.gain.value = 0.6;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7.5;
      const lfoAmt = ctx.createGain();
      lfoAmt.gain.value = 0.4;
      lfo.connect(lfoAmt).connect(trem.gain);
      lfo.start();
      s.connect(f).connect(trem).connect(amb.belts);
      s.start();
    }
    // generator rumble: low-passed noise + 30 Hz
    {
      const s = this.noiseSrc(true);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 140;
      s.connect(f).connect(amb.power);
      s.start();
      const o = ctx.createOscillator();
      o.frequency.value = 31;
      const g = ctx.createGain();
      g.gain.value = 0.5;
      o.connect(g).connect(amb.power);
      o.start();
    }
    // wind: slowly swept low-passed noise
    {
      const s = this.noiseSrc(true);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 500;
      f.Q.value = 0.7;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const amt = ctx.createGain();
      amt.gain.value = 260;
      lfo.connect(amt).connect(f.frequency);
      lfo.start();
      s.connect(f).connect(amb.wind);
      s.start();
    }
    // night insects: high band-passed noise chopped by a fast LFO
    {
      const s = this.noiseSrc(true);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 4800;
      f.Q.value = 8;
      const chop = ctx.createGain();
      chop.gain.value = 0;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = 17;
      const amt = ctx.createGain();
      amt.gain.value = 0.5;
      lfo.connect(amt).connect(chop.gain);
      lfo.start();
      s.connect(f).connect(chop).connect(amb.insects);
      s.start();
    }
    this.amb = amb;
  }

  /** Called a few times per second with levels derived from the visible, running factory. */
  setAmbient(l: AmbientLevels): void {
    if (!this.ctx || !this.amb) return;
    const t = this.ctx.currentTime;
    const near = Math.max(0.25, Math.min(1.4, l.zoom));
    const set = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 0.6);
    set(this.amb.machines, 0.09 * Math.sqrt(l.machines) * near);
    set(this.amb.belts, 0.05 * Math.sqrt(l.belts) * near);
    set(this.amb.power, 0.12 * Math.sqrt(l.power) * near);
    set(this.amb.wind, 0.05 * (1.3 - Math.min(1, near * 0.7)));
    set(this.amb.insects, 0.012 * l.night);
  }
}
