/**
 * Procedural Web Audio synthesizer for Mercury survival SFX.
 * Designed for crisp tactile feedback inside a vacuum environment
 * (transmitted through hull/rover chassis resonance).
 */
export class MercuryAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.8;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private stormGain: GainNode | null = null;
  private stormSource: AudioBufferSourceNode | null = null;
  private stormFilter: BiquadFilterNode | null = null;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
      this.setupStormLoop();
    } catch {
      this.ctx = null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(percent: number): void {
    this.volume = Math.min(1, Math.max(0, percent / 100));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
    if (this.muted && this.stormGain && this.ctx) {
      this.stormGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
    if (this.muted && this.stormGain && this.ctx) {
      this.stormGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  private setupStormLoop(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 1.8;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    src.start();

    this.stormSource = src;
    this.stormFilter = filter;
    this.stormGain = gain;
  }

  public updateStorm(activeIntensity: number, paused: boolean): void {
    if (!this.ctx || !this.stormGain || !this.stormFilter) return;
    const target = this.muted || paused ? 0 : Math.min(0.11, activeIntensity * 0.11);
    this.stormGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    this.stormFilter.frequency.setTargetAtTime(140 + activeIntensity * 420, this.ctx.currentTime, 0.15);
  }

  public silenceLoops(): void {
    if (!this.ctx || !this.stormGain) return;
    this.stormGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  public playJump(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const pitchJitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(125 * pitchJitter, t);
    osc.frequency.exponentialRampToValueAtTime(290 * pitchJitter, t + 0.14);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(520, t);
      f.frequency.exponentialRampToValueAtTime(140, t + 0.18);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.06, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.masterGain || this.ctx.destination);
      n.start(t);
      n.stop(t + 0.22);
    }
  }

  public playLand(strength: number): void {
    if (this.muted || !this.ctx) return;
    const vol = Math.min(0.16, Math.max(0.03, strength * 0.12));
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.16);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playPickup(kind: 'ice' | 'iron' | 'sodium'): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = kind === 'ice' ? 'sine' : 'triangle';
    const base = kind === 'ice' ? 660 : kind === 'iron' ? 320 : 520;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.12);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playCryoVent(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(420, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    n.connect(f);
    f.connect(g);
    g.connect(this.masterGain || this.ctx.destination);
    n.start(t);
    n.stop(t + 0.42);
  }

  public playShieldPulse(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.15);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.35);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(g);
    g.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playQuake(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(46, t);
    osc.frequency.linearRampToValueAtTime(28, t + 0.85);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 120;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.95);
  }

  public playImpact(): void {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.24);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playVictory(): void {
    if (this.muted || !this.ctx) return;
    const notes = [330, 440, 554.37, 659.25];
    const t = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.11);
      g.gain.setValueAtTime(0.001, t + i * 0.11);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.11 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.11 + 0.6);
      osc.connect(g);
      g.connect(this.masterGain || this.ctx.destination);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.65);
    });
  }

  public playDefeat(): void {
    if (this.muted || !this.ctx) return;
    const notes = [260, 220, 165, 110];
    const t = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      osc.frequency.setValueAtTime(freq, t + i * 0.14);
      g.gain.setValueAtTime(0.08, t + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.14 + 0.45);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain || this.ctx.destination);
      osc.start(t + i * 0.14);
      osc.stop(t + i * 0.14 + 0.5);
    });
  }

  public dispose(): void {
    try {
      this.stormSource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
  }
}
