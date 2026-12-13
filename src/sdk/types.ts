// The subset of the CrazyGames HTML5 SDK v3 surface this game uses (docs.crazygames.com/sdk, checked 2026-12-13).
// Shared by the real SDK (window.CrazyGames.SDK) and SdkStub.
export type SdkEnv = 'crazygames' | 'local' | 'disabled' | 'stub';
export type AdKind = 'midgame' | 'rewarded';
export type AdErrorCode = 'unfilled' | 'adblock' | 'adCooldown' | 'adsDisabled' | 'timeout' | 'busy' | 'other';
export type AdResult = { ok: true } | { ok: false; code: AdErrorCode };
export type DeviceType = 'desktop' | 'tablet' | 'mobile';
export type ApplicationType = 'web' | 'google_play_store' | 'apple_store' | 'pwa';

export interface SdkError { code?: string; message?: string }
export interface AdCallbacks { adStarted(): void; adFinished(): void; adError(e: SdkError): void }
export interface SdkSettings { muteAudio?: boolean; disableChat?: boolean }

export interface RawSdk {
  environment: string;
  init(): Promise<unknown>;
  game: {
    settings?: SdkSettings;
    isOfflineMode?: boolean;
    addSettingsChangeListener?(fn: (s: SdkSettings) => void): void;
    loadingStart(): void; loadingStop(): void; gameplayStart(): void; gameplayStop(): void; happytime(): void;
    reportGameCompletedPercentage?(percent: number): void;
    setGameContext?(ctx: Record<string, string | number>): void;
    /** Stub only (tests): change the settings and notify the listeners like the real SDK would. */
    testSetSettings?(s: SdkSettings): void;
  };
  ad: { requestAd(kind: AdKind, cb: AdCallbacks): unknown; hasAdblock(): Promise<boolean> };
  data?: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
  user?: { systemInfo?: { locale?: string; device?: { type?: string }; applicationType?: string } };
}
