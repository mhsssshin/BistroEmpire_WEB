// T14 audio: effective mute = SDK mute || user mute || ad playing (AGENTS §5.3, §5.7), the in-game toggle cannot
// un-mute the SDK mute, the SDK settings listener flips it live, and voices never pile up (10-min soak, node count
// stable). Uses a fake AudioContext that fires `onended` when its clock passes a source's stop time.
import { AdRunner } from '../src/app/AdRunner';
import { MuteSetting } from '../src/app/PauseController';
import { AudioManager } from '../src/core/AudioManager';
import { audioTuning } from '../src/data/audio';
import { makeStub } from '../src/sdk/SdkStub';
import type { CrazyGamesAdapter } from '../src/sdk/CrazyGamesAdapter';
import type { Flags } from '../src/debug/flags';
import { assert, eq, test } from './harness';

class FakeParam {
  value = 0;
  setValueAtTime(v: number) { this.value = v; return this; }
  exponentialRampToValueAtTime() { return this; }
  linearRampToValueAtTime() { return this; }
  cancelScheduledValues() { return this; }
}

class FakeCtx {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = { name: 'dest' };
  connected = new Set<object>();
  sources: { stopAt: number; node: { onended: (() => void) | null }; ended: boolean }[] = [];
  private node(extra: Record<string, unknown> = {}) {
    const self = this;
    const n: Record<string, unknown> = {
      gain: new FakeParam(), frequency: new FakeParam(), Q: new FakeParam(), type: '', buffer: null, onended: null,
      connect() { self.connected.add(n); }, disconnect() { self.connected.delete(n); }, ...extra,
    };
    return n;
  }
  private source() {
    const n = this.node();
    n.start = () => {};
    n.stop = (at: number) => { this.sources.push({ stopAt: at, node: n as { onended: (() => void) | null }, ended: false }); };
    return n;
  }
  createGain() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createOscillator() { return this.source(); }
  createBufferSource() { return this.source(); }
  createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { getChannelData: () => d }; }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  advance(dt: number) {
    this.currentTime += dt;
    for (const s of this.sources) if (!s.ended && s.stopAt <= this.currentTime) { s.ended = true; s.node.onended?.(); }
    this.sources = this.sources.filter((s) => !s.ended);
  }
}

function setup() {
  const ctx = new FakeCtx();
  const audio = new AudioManager(() => ctx as unknown as AudioContext);
  audio.unlock();
  return { ctx, audio };
}

test('effective mute: SDK mute || user mute || ad playing drives the master gain', () => {
  const { audio } = setup();
  eq(audio.gain, audioTuning.masterVolume);
  audio.setSdkMute(true); eq(audio.gain, 0); eq(audio.muted, true);
  audio.setUserMute(false); eq(audio.gain, 0, 'user un-mute cannot override the SDK');
  audio.setSdkMute(false); eq(audio.gain, audioTuning.masterVolume);
  audio.setUserMute(true); eq(audio.gain, 0);
  audio.setUserMute(false); audio.setAdPlaying(true); eq(audio.gain, 0);
  audio.setAdPlaying(false); eq(audio.gain, audioTuning.masterVolume);
});

test('muted: no voices are started (nothing to leak, nothing audible)', () => {
  const { audio } = setup();
  audio.setUserMute(true);
  for (let i = 0; i < 50; i++) { audio.play('coin'); audio.update(); }
  eq(audio.started, 0);
});

test('HUD toggle cannot un-mute ?muteAudio=true; the settings listener flips it live', () => {
  const flags = { muteAudio: true } as unknown as Flags;
  const raw = makeStub('stub', flags, { set: () => 0 }, 'en-US');
  let user = false;
  const sdk = { get muteAudio() { return !!raw.game.settings?.muteAudio; } } as unknown as CrazyGamesAdapter;
  const mute = new MuteSetting(sdk, () => user, (v) => { user = v; });
  const { audio } = setup();
  audio.setSdkMute(sdk.muteAudio);
  raw.game.addSettingsChangeListener?.((s) => audio.setSdkMute(!!s.muteAudio));
  eq(mute.muted, true); eq(mute.locked, true);
  mute.toggle(); mute.toggle();
  eq(user, false, 'toggle ignored while the SDK mutes'); eq(audio.gain, 0);
  raw.game.testSetSettings?.({ muteAudio: false });
  eq(mute.locked, false); eq(audio.muted, false); eq(audio.gain, audioTuning.masterVolume);
  raw.game.testSetSettings?.({ muteAudio: true });
  eq(audio.gain, 0);
});

test('ads: audio muted only from adStarted to the end of the ad', async () => {
  const { audio } = setup();
  const seen: string[] = [];
  let start: () => void = () => {};
  let finish: (r: { ok: true }) => void = () => {};
  const sdk = {
    isPlaying: true, setPlaying() {},
    requestAd(_k: string, hooks: { onStart(): void }) { start = hooks.onStart; return new Promise((r) => { finish = r; }); },
  } as unknown as CrazyGamesAdapter;
  const engine = { setPaused() {} } as never;
  const runner = new AdRunner(sdk, engine, { show() {}, hide() {} }, audio);
  const p = runner.run('rewarded');
  seen.push(`requested:${audio.muted}`);
  start(); seen.push(`started:${audio.muted}`);
  finish({ ok: true }); await p; seen.push(`finished:${audio.muted}`);
  eq(seen.join(), 'requested:false,started:true,finished:false');
});

test('10-minute soak with rush-level SFX: voices capped, node count stable, all freed when quiet', () => {
  const { ctx, audio } = setup();
  const base = ctx.connected.size;                         // master + sfx bus + bgm bus
  let maxLive = 0, maxNodes = 0;
  const sfx = ['coin', 'coin', 'coin', 'pop', 'sizzle', 'chime', 'drain', 'hire'] as const;
  for (let f = 0; f < 600 * 60; f++) {
    ctx.advance(1 / 60);
    audio.setRush(f % (180 * 60) < 30 * 60);
    if (f % 3 === 0) audio.play(sfx[(f / 3) % sfx.length]!);  // 20 sounds/s
    audio.update();
    maxLive = Math.max(maxLive, audio.live);
    maxNodes = Math.max(maxNodes, ctx.connected.size);
  }
  assert(maxLive <= audioTuning.maxVoices, `live voices ${maxLive}`);
  assert(maxNodes <= base + audioTuning.maxVoices * 3, `connected nodes ${maxNodes}`);
  audio.setUserMute(true);                                  // nothing new is scheduled
  ctx.advance(3);
  eq(audio.live, 0, 'voices left running');
  eq(ctx.connected.size, base, 'nodes left connected');
  assert(audio.started > 10000, `started ${audio.started}`);
});
