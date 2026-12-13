// Web Audio synth SFX + generative BGM (PRD v1.1 §5, ARCHITECTURE §1). No audio files.
// effectiveMute = sdkMute || userMute || adPlaying (AGENTS §5.3, §5.7): the master gain goes to 0, and no new voices or
// BGM notes are scheduled while muted. adPlaying is set only on adStarted and cleared on adFinished/adError.
// The AudioContext is created on the first user gesture and resumed on every later one (iOS needs touchend/click);
// it is suspended while the page is hidden. Every voice disconnects all its nodes when its source ends, and voices
// are capped (audioTuning.maxVoices), so the node count stays bounded in long sessions (T14 soak).
import { audioTuning as A, MOODS, type Mood } from '../data/audio';
import type { VenueId } from '../data/types';
import { Rng } from './Rng';

export type Sfx = 'coin' | 'sizzle' | 'chime' | 'pop' | 'hire' | 'fanfare' | 'drain';

const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private rng = new Rng(0x5eed);
  private sdkMute = false;
  private userMute = false;
  private adPlaying = false;
  private hidden = false;
  /** Voices whose source has not ended yet. */
  live = 0;
  /** Voices started since boot (stats). */
  started = 0;
  private coinStep = 0;
  private lastCoin = -1e9;
  private mood: Mood = MOODS['street-cart'];
  private rush = false;
  private nextBeat = 0;
  private beat = 0;

  constructor(private factory: () => AudioContext | null) {}

  get muted(): boolean { return this.sdkMute || this.userMute || this.adPlaying; }
  get state(): string { return this.ctx ? this.ctx.state : 'none'; }
  get flags(): { sdkMute: boolean; userMute: boolean; adPlaying: boolean } {
    return { sdkMute: this.sdkMute, userMute: this.userMute, adPlaying: this.adPlaying };
  }
  get gain(): number { return this.master ? this.master.gain.value : 0; }

  setSdkMute(v: boolean): void { this.sdkMute = v; this.apply(); }
  setUserMute(v: boolean): void { this.userMute = v; this.apply(); }
  setAdPlaying(v: boolean): void { this.adPlaying = v; this.apply(); }
  setHidden(v: boolean): void {
    this.hidden = v;
    if (!this.ctx) return;
    if (v) void this.ctx.suspend().catch(() => {});
    else void this.ctx.resume().catch(() => {});
  }
  setMood(venue: VenueId): void { this.mood = MOODS[venue]; }
  setRush(on: boolean): void { this.rush = on; }

  /** Call from user gestures (pointerdown, touchend, click, keydown): creates or resumes the context. */
  unlock(): void {
    if (!this.ctx) {
      try { this.ctx = this.factory(); } catch { this.ctx = null; }
      const c = this.ctx;
      if (!c) return;
      this.master = c.createGain();
      this.master.connect(c.destination);
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = A.sfxVolume; this.sfxBus.connect(this.master);
      this.bgmBus = c.createGain(); this.bgmBus.gain.value = A.bgmVolume; this.bgmBus.connect(this.master);
      const len = Math.floor(c.sampleRate * 0.4);
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = this.rng.next() * 2 - 1;
      this.nextBeat = c.currentTime + 0.1;
      this.apply();
    }
    if (this.ctx && this.ctx.state !== 'running' && !this.hidden) void this.ctx.resume().catch(() => {});
  }

  private apply(): void {
    if (!this.master || !this.ctx) return;
    const g = this.master.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.value = this.muted ? 0 : A.masterVolume;                   // immediate, readable at once
  }

  private ready(): AudioContext | null {
    const c = this.ctx;
    return c && c.state === 'running' && !this.muted && this.sfxBus ? c : null;
  }

  /** One oscillator voice: attack/decay envelope, optional pitch slide. Disconnects itself when done. */
  private tone(dest: AudioNode, f: number, at: number, dur: number, type: OscillatorType, vol: number, slideTo = 0): void {
    const c = this.ctx;
    if (!c || this.live >= A.maxVoices) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (slideTo > 0) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(dest);
    this.live++; this.started++;
    o.onended = () => { o.disconnect(); g.disconnect(); this.live--; };
    o.start(at); o.stop(at + dur + 0.02);
  }

  private hiss(at: number, dur: number, vol: number): void {
    const c = this.ctx;
    if (!c || !this.noise || !this.sfxBus || this.live >= A.maxVoices) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    this.live++; this.started++;
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); this.live--; };
    s.start(at); s.stop(at + dur);
  }

  play(sfx: Sfx): void {
    const c = this.ready(), bus = this.sfxBus;
    if (!c || !bus) return;
    const t = c.currentTime;
    switch (sfx) {
      case 'coin': {
        // rising pitch while coins keep coming (PRD §5.1)
        this.coinStep = t - this.lastCoin < A.coinWindowSec ? Math.min(A.coinMaxSteps, this.coinStep + 1) : 0;
        this.lastCoin = t;
        const n = 79 + this.mood.scale[this.coinStep % this.mood.scale.length]! + 12 * Math.floor(this.coinStep / this.mood.scale.length);
        this.tone(bus, hz(n), t, 0.09, 'square', 0.12);
        this.tone(bus, hz(n + 7), t + 0.06, 0.16, 'square', 0.1);
        return;
      }
      case 'drain': this.tone(bus, hz(72 + (this.started % 5)), t, 0.05, 'triangle', 0.08); return;
      case 'sizzle': this.hiss(t, 0.35, 0.2); return;
      case 'pop': this.tone(bus, 520, t, 0.12, 'sine', 0.35, 980); return;
      case 'chime':
        [0, 4, 7, 12].forEach((s, i) => this.tone(bus, hz(this.mood.root + 12 + s), t + i * 0.07, 0.5, 'triangle', 0.22));
        return;
      case 'hire':
        [0, 7, 12].forEach((s, i) => this.tone(bus, hz(this.mood.root + 12 + s), t + i * 0.09, 0.22, 'square', 0.12));
        return;
      case 'fanfare':
        [0, 4, 7, 12, 7, 12].forEach((s, i) => this.tone(bus, hz(this.mood.root + 12 + s), t + i * 0.1, 0.25, 'sawtooth', 0.1));
        return;
    }
  }

  /** Once per frame: schedule BGM notes up to lookaheadSec ahead (bass on beats 1/3, a pentatonic melody line). */
  update(): void {
    const c = this.ready(), bus = this.bgmBus;
    if (!c || !bus) { if (this.ctx) this.nextBeat = Math.max(this.nextBeat, this.ctx.currentTime + 0.05); return; }
    if (this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.05;   // after a pause: no burst of old notes
    const spb = 60 / (this.mood.bpm * (this.rush ? A.rushTempoMult : 1)) / 2;   // eighth notes
    while (this.nextBeat < c.currentTime + A.lookaheadSec) {
      const m = this.mood, b = this.beat % 16;
      if (b % 8 === 0) this.tone(bus, hz(m.root - 24 + (b === 8 ? 7 : 0)), this.nextBeat, spb * 3, 'triangle', 0.5);
      if (b % 2 === 0 && this.rng.chance(0.55)) {
        const deg = this.rng.int(m.scale.length);
        this.tone(bus, hz(m.root + m.scale[deg]! + (this.rng.chance(0.3) ? 12 : 0)), this.nextBeat, spb * 1.6, 'sine', 0.3);
      }
      if (this.rush && b % 2 === 1) this.tone(bus, 2400, this.nextBeat, 0.03, 'square', 0.04);
      this.nextBeat += spb;
      this.beat++;
    }
  }
}
