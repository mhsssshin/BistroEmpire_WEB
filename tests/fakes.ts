// Fakes shared by adapter/save/ad tests: manual timers, in-memory storage, configurable SDK objects.
import type { AdapterHost, KeyValueStore } from '../src/sdk/CrazyGamesAdapter';
import type { AdCallbacks, AdKind, RawSdk, SdkSettings } from '../src/sdk/types';

export class FakeTimers {
  now = 0;
  private seq = 0;
  private q: { id: number; at: number; fn: () => void }[] = [];
  set = (fn: () => void, ms: number): number => { const id = ++this.seq; this.q.push({ id, at: this.now + ms, fn }); return id; };
  clear = (id: unknown): void => { this.q = this.q.filter((t) => t.id !== id); };
  get pending(): number { return this.q.length; }
  /** Advance virtual time, running due timers in order and letting promises settle in between. */
  async advance(ms: number): Promise<void> {
    const end = this.now + ms;
    for (;;) {
      await settle();
      this.q.sort((a, b) => a.at - b.at || a.id - b.id);
      const t = this.q[0];
      if (!t || t.at > end) break;
      this.q.shift();
      this.now = t.at;
      t.fn();
    }
    this.now = end;
    await settle();
  }
}

export async function settle(): Promise<void> { for (let i = 0; i < 30; i++) await Promise.resolve(); }

export class MemStore implements KeyValueStore {
  m = new Map<string, string>();
  ops: string[] = [];
  getItem(k: string) { this.ops.push('get:' + k); return this.m.has(k) ? (this.m.get(k) as string) : null; }
  setItem(k: string, v: string) { this.ops.push('set:' + k); this.m.set(k, v); }
  removeItem(k: string) { this.ops.push('remove:' + k); this.m.delete(k); }
}

export function fakeHost(t: FakeTimers, sdk: RawSdk | undefined, local: KeyValueStore | null = new MemStore()) {
  const warnings: string[] = [];
  const host: AdapterHost = {
    getSdk: () => sdk, storage: () => local, setTimeout: t.set, clearTimeout: t.clear, language: 'en-US',
    warn: (...a) => warnings.push(a.map(String).join(' ')), log: () => {},
  };
  return { host, warnings, local };
}

export type AdBehaviour = (cb: AdCallbacks, t: FakeTimers, kind: AdKind) => void;

export function fakeSdk(t: FakeTimers, opts: {
  env?: string; init?: 'ok' | 'never' | 'reject'; ad?: AdBehaviour; adblock?: boolean;
  data?: KeyValueStore | 'disabled' | 'none'; throwOn?: string[]; settings?: SdkSettings;
} = {}) {
  const calls: string[] = [];
  let settingsListener: ((s: SdkSettings) => void) | null = null;
  const thrower = (name: string) => () => { calls.push(name); if (opts.throwOn?.includes(name)) throw new Error(name + ' boom'); };
  const disabledErr = () => { throw { code: 'dataModuleDisabled', message: 'Data module disabled' }; };
  const data = opts.data === 'none' ? undefined : opts.data === 'disabled'
    ? { getItem: disabledErr, setItem: disabledErr, removeItem: disabledErr } : opts.data;
  const sdk: RawSdk = {
    environment: 'uninitialized',
    init: () => {
      if (opts.init === 'never') return new Promise(() => {});
      if (opts.init === 'reject') return Promise.reject(new Error('init failed'));
      sdk.environment = opts.env ?? 'local';
      return Promise.resolve();
    },
    game: {
      settings: opts.settings ?? { muteAudio: false },
      addSettingsChangeListener: (fn) => { settingsListener = fn; },
      loadingStart: thrower('loadingStart'), loadingStop: thrower('loadingStop'),
      gameplayStart: thrower('gameplayStart'), gameplayStop: thrower('gameplayStop'), happytime: thrower('happytime'),
      reportGameCompletedPercentage: (p) => calls.push('progress:' + p),
      setGameContext: () => calls.push('context'),
    },
    ad: {
      requestAd: (kind, cb) => { calls.push('requestAd:' + kind); (opts.ad ?? finishAd)(cb, t, kind); },
      hasAdblock: async () => !!opts.adblock,
    },
    data,
    user: { systemInfo: { locale: 'ko-KR', device: { type: 'mobile' }, applicationType: 'pwa' } },
  };
  return { sdk, calls, fireSettings: (s: SdkSettings) => settingsListener?.(s) };
}

export const finishAd: AdBehaviour = (cb, t) => { t.set(() => cb.adStarted(), 100); t.set(() => cb.adFinished(), 500); };
export const errorAd = (code: string): AdBehaviour => (cb, t) => { t.set(() => cb.adError({ code, message: code }), 50); };
