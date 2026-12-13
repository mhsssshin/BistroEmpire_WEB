// Local stand-in for the CrazyGames SDK (AGENTS §6). Used when ?nosdk=1 ('stub'), and when the real SDK is missing,
// blocked, times out or reports a foreign domain ('disabled'). It never touches the DOM: the fake "ad" is only a
// delay; the app shows its own spinner. Every ad request ends in exactly one of adFinished / adError.
import type { Flags } from '../debug/flags';
import type { AdCallbacks, AdKind, RawSdk, SdkSettings } from './types';

export interface StubTimers { set(fn: () => void, ms: number): unknown }

export function makeStub(env: 'stub' | 'disabled', flags: Flags, timers: StubTimers, locale: string): RawSdk {
  const log = (...a: unknown[]) => { if (flags.sdklog) console.log('[sdk-stub]', ...a); };
  const settings: SdkSettings = { muteAudio: flags.muteAudio };
  const listeners: ((s: SdkSettings) => void)[] = [];
  const fail = (cb: AdCallbacks, code: string, ms: number) => timers.set(() => cb.adError({ code, message: `stub: ${code}` }), ms);
  return {
    environment: env,
    async init() { /* nothing to load */ },
    game: {
      settings,
      isOfflineMode: false,
      addSettingsChangeListener(fn) { listeners.push(fn); },
      testSetSettings(s) { Object.assign(settings, s); for (const fn of listeners) fn({ ...settings }); },
      loadingStart: () => log('loadingStart'), loadingStop: () => log('loadingStop'),
      gameplayStart: () => log('gameplayStart'), gameplayStop: () => log('gameplayStop'),
      happytime: () => log('happytime'),
      reportGameCompletedPercentage: (p) => log('progress', p),
      setGameContext: (c) => log('context', c),
    },
    ad: {
      requestAd(kind: AdKind, cb: AdCallbacks) {
        log('requestAd', kind);
        if (env === 'disabled' || flags.adsdisabled) return fail(cb, 'adsDisabled', 100);
        if (flags.adblock) return fail(cb, 'adblock', 100);
        if (flags.adfail) return fail(cb, 'unfilled', 250);
        const len = flags.adfast ? 400 : 1500;
        timers.set(() => cb.adStarted(), 100);
        timers.set(() => cb.adFinished(), len);
        return undefined;
      },
      hasAdblock: async () => flags.adblock,
    },
    // no `data`: the adapter uses localStorage for stub/disabled
    user: { systemInfo: { locale, device: { type: flags.device ?? 'desktop' }, applicationType: 'web' } },
  };
}
