// The only code that touches window.CrazyGames (AGENTS §2, ARCHITECTURE §8). Every SDK call is wrapped so an SDK
// failure can never stop the game (AGENTS §3). Browser globals arrive through AdapterHost, so the whole adapter runs
// in Node tests with fake SDK objects and fake timers.
import type { Flags } from '../debug/flags';
import { makeStub } from './SdkStub';
import type {
  AdErrorCode, AdKind, AdResult, ApplicationType, DeviceType, RawSdk, SdkEnv, SdkError, SdkSettings,
} from './types';

export const INIT_TIMEOUT_MS = 9000;  // SDK init race (disabled env alone takes ~7 s to resolve)
export const AD_GUARD_MS = 60000;     // a silent SDK can never hold the spinner longer than this (AGENTS §5.3)
const ADBLOCK_CHECK_MS = 3000;
const AD_CODES: readonly AdErrorCode[] = ['unfilled', 'adblock', 'adCooldown', 'adsDisabled', 'timeout', 'busy', 'other'];

export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export interface AdapterHost {
  /** window.CrazyGames?.SDK, read at init time (the script tag may be blocked). */
  getSdk(): RawSdk | undefined;
  /** localStorage, or null when unavailable (private mode, sandboxed iframe). */
  storage(): KeyValueStore | null;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
  language: string;
  warn(...a: unknown[]): void;
  log(...a: unknown[]): void;
}

export function browserHost(): AdapterHost {
  return {
    getSdk: () => (window as unknown as { CrazyGames?: { SDK?: RawSdk } }).CrazyGames?.SDK,
    storage: () => { try { return window.localStorage; } catch { return null; } },
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => window.clearTimeout(id as number),
    language: navigator.language || 'en',
    warn: (...a) => console.warn(...a),
    log: (...a) => console.log(...a),
  };
}

function errorCode(e: unknown): string {
  if (e && typeof e === 'object' && 'code' in e) return String((e as SdkError).code);
  return String(e);
}

export class CrazyGamesAdapter {
  private sdk: RawSdk;
  private flags: Flags | null = null;
  private envValue: SdkEnv = 'stub';
  private playing = false;
  private adBusy = false;
  private lastAdError: AdErrorCode | null = null;
  private progress = -1;
  private dataFallback = false;
  private muteListeners: ((m: boolean) => void)[] = [];
  private storeWarned = false;
  adblock = false;
  /** Call log for tests (window.__be.sdk.calls). */
  readonly calls: string[] = [];

  constructor(private host: AdapterHost) {
    this.sdk = makeStub('stub', { sdklog: false } as Flags, { set: (fn, ms) => host.setTimeout(fn, ms) }, host.language);
  }

  /** Never throws. Real SDK only for crazygames/local; stub otherwise. Resolves within INIT_TIMEOUT_MS (+ adblock check). */
  async init(flags: Flags): Promise<void> {
    this.flags = flags;
    const stub = (env: 'stub' | 'disabled') =>
      makeStub(env, flags, { set: (fn, ms) => this.host.setTimeout(fn, ms) }, this.host.language);
    let chosen: RawSdk = stub('stub');
    if (!flags.nosdk) {
      chosen = stub('disabled');
      const real = this.safe(() => this.host.getSdk(), undefined);
      if (real) {
        try {
          await this.race(Promise.resolve(real.init()), INIT_TIMEOUT_MS, 'init timeout');
          if (real.environment === 'crazygames' || real.environment === 'local') chosen = real;
        } catch (e) {
          this.host.warn('CrazyGames SDK unavailable, using the local stub:', errorCode(e));
        }
      }
    }
    this.sdk = chosen;
    this.envValue = chosen.environment as SdkEnv;
    this.log('init:' + this.envValue);
    this.safe(() => this.sdk.game.addSettingsChangeListener?.((s: SdkSettings) => {
      const m = !!s.muteAudio;
      for (const fn of this.muteListeners) this.safe(() => fn(m), undefined);
    }), undefined);
    try { this.adblock = !!(await this.race(this.sdk.ad.hasAdblock(), ADBLOCK_CHECK_MS, 'adblock check timeout')); }
    catch { this.adblock = false; }
  }

  get env(): SdkEnv { return this.envValue; }
  get isReal(): boolean { return this.envValue === 'crazygames' || this.envValue === 'local'; }
  /** Rewarded buttons are enabled only when this is true (AGENTS §5.6). */
  get adsAvailable(): boolean {
    return this.envValue !== 'disabled' && !this.adblock && !this.isOfflineMode && this.lastAdError !== 'adsDisabled';
  }
  get adInProgress(): boolean { return this.adBusy; }
  get isPlaying(): boolean { return this.playing; }
  get locale(): string { return this.safe(() => this.sdk.user?.systemInfo?.locale, undefined) || this.host.language || 'en'; }
  get deviceType(): DeviceType {
    const t = this.safe(() => this.sdk.user?.systemInfo?.device?.type, undefined);
    return t === 'mobile' || t === 'tablet' ? t : 'desktop';
  }
  get applicationType(): ApplicationType {
    const t = this.safe(() => this.sdk.user?.systemInfo?.applicationType, undefined);
    return t === 'google_play_store' || t === 'apple_store' || t === 'pwa' ? t : 'web';
  }
  get isOfflineMode(): boolean { return !!this.safe(() => this.sdk.game.isOfflineMode, false); }
  /** SDK mute setting; the in-game mute can never override it (AGENTS §5.7). */
  get muteAudio(): boolean { return !!this.safe(() => this.sdk.game.settings?.muteAudio, false); }
  onMuteChange(fn: (muted: boolean) => void): void { this.muteListeners.push(fn); }
  /** Tests (stub env only): flip the SDK muteAudio setting as the CrazyGames settings menu would. */
  testSetMute(v: boolean): void { this.safe(() => this.sdk.game.testSetSettings?.({ muteAudio: v }), undefined); }

  loadingStart(): void { this.call('loadingStart', () => this.sdk.game.loadingStart()); }
  loadingStop(): void { this.call('loadingStop', () => this.sdk.game.loadingStop()); }
  happytime(): void { this.call('happytime', () => this.sdk.game.happytime()); }

  /** Idempotent gameplayStart / gameplayStop: only a change reaches the SDK, so they always alternate. */
  setPlaying(on: boolean): void {
    if (on === this.playing) return;
    this.playing = on;
    if (on) this.call('gameplayStart', () => this.sdk.game.gameplayStart());
    else this.call('gameplayStop', () => this.sdk.game.gameplayStop());
  }

  /** reportGameCompletedPercentage, clamped 0..100 and monotonic within a session. */
  reportProgress(percent: number): void {
    const p = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)));
    if (p <= this.progress) return;
    this.progress = p;
    this.call('progress:' + p, () => this.sdk.game.reportGameCompletedPercentage?.(p));
  }

  setContext(ctx: Record<string, string | number>): void {
    this.call('context', () => this.sdk.game.setGameContext?.(ctx));
  }

  /**
   * Ask for an ad. Resolves exactly once: {ok:true} on adFinished, otherwise {ok:false, code} on adError, a thrown
   * exception, a second request while one runs ('busy') or AD_GUARD_MS of silence ('timeout'). The caller shows the
   * spinner and pauses before calling, and grants a reward only on ok (AGENTS §5.3). hooks.onStart fires on adStarted.
   */
  requestAd(kind: AdKind, hooks: { onStart(): void }): Promise<AdResult> {
    if (this.adBusy) { this.log('requestAd:busy'); return Promise.resolve({ ok: false, code: 'busy' }); }
    this.adBusy = true;
    this.log('requestAd:' + kind);
    return new Promise<AdResult>((resolve) => {
      let done = false;
      const finish = (r: AdResult) => {
        if (done) return;
        done = true;
        this.host.clearTimeout(guard);
        this.adBusy = false;
        this.lastAdError = r.ok ? null : r.code;
        resolve(r);
      };
      const guard = this.host.setTimeout(() => { this.log('adTimeout'); finish({ ok: false, code: 'timeout' }); }, AD_GUARD_MS);
      const cb = {
        adStarted: () => {
          if (done) return;
          this.log('adStarted');
          this.safe(() => hooks.onStart(), undefined);
        },
        adFinished: () => { if (done) return; this.log('adFinished'); finish({ ok: true }); },
        adError: (e: SdkError) => {
          if (done) return;
          const raw = errorCode(e);
          const code = (AD_CODES as readonly string[]).includes(raw) ? (raw as AdErrorCode) : 'other';
          this.log('adError:' + code);
          finish({ ok: false, code });
        },
      };
      try { this.sdk.ad.requestAd(kind, cb); }
      catch (e) { this.host.warn('requestAd threw', e); cb.adError({ code: 'other', message: String(e) }); }
    });
  }

  /** Key-value storage: SDK.data in crazygames/local (AGENTS §5.8), localStorage otherwise or after dataModuleDisabled. */
  readonly data: KeyValueStore = {
    getItem: (k) => this.dataOp('getItem', (s) => s.getItem(k), null),
    setItem: (k, v) => this.dataOp('setItem', (s) => s.setItem(k, v), undefined),
    removeItem: (k) => this.dataOp('removeItem', (s) => s.removeItem(k), undefined),
  };

  /** Which store data goes to right now (for tests / debug overlay). */
  get dataBackend(): 'sdk' | 'local' { return this.isReal && this.sdk.data && !this.dataFallback ? 'sdk' : 'local'; }

  private dataOp<T>(op: string, fn: (s: KeyValueStore) => T, fallback: T): T {
    this.log('data.' + op);
    if (this.dataBackend === 'sdk' && this.sdk.data) {
      try { return fn(this.sdk.data); }
      catch (e) {
        const code = errorCode(e);
        if (code === 'dataModuleDisabled') {
          this.dataFallback = true; // stay on localStorage for the session; warn once
          this.host.warn('SDK.data disabled (dataModuleDisabled); saving to localStorage instead');
        } else {
          this.host.warn(`SDK.data.${op} failed:`, code);
          return fallback;
        }
      }
    }
    const store = this.host.storage();
    if (!store) {
      if (!this.storeWarned) { this.storeWarned = true; this.host.warn('No storage available; progress will not persist'); }
      return fallback;
    }
    try { return fn(store); } catch (e) { this.host.warn(`localStorage.${op} failed:`, errorCode(e)); return fallback; }
  }

  private call(name: string, fn: () => void): void {
    this.log(name);
    try { fn(); } catch (e) { this.host.warn(`SDK ${name} failed:`, errorCode(e)); }
  }

  private log(entry: string): void {
    this.calls.push(entry);
    if (this.flags?.sdklog) this.host.log('[sdk]', entry);
  }

  private safe<T>(fn: () => T, fallback: T): T { try { return fn(); } catch { return fallback; } }

  private race<T>(p: Promise<T>, ms: number, msg: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const id = this.host.setTimeout(() => reject(new Error(msg)), ms);
      p.then((v) => { this.host.clearTimeout(id); resolve(v); }, (e) => { this.host.clearTimeout(id); reject(e); });
    });
  }
}
