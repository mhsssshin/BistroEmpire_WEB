// URL flags, read once at boot (AGENTS §6). Test-only flags are never set by the game itself.
import { parseClockFlag } from '../core/Clock';
import type { DeviceType } from '../sdk/types';

export interface Flags {
  /** Force the SDK stub (dev, headless tests). */
  nosdk: boolean;
  /** Stub: every ad ends with adError 'unfilled'. */
  adfail: boolean;
  /** Stub: hasAdblock() is true and ads error 'adblock'. */
  adblock: boolean;
  /** Stub behaves like Basic Launch: every ad errors 'adsDisabled'. */
  adsdisabled: boolean;
  /** Stub: short fake ads (0.4 s). */
  adfast: boolean;
  /** Stub: SDK muteAudio setting on. */
  muteAudio: boolean;
  /** Expose window.__be. */
  test: boolean;
  /** Frames do not advance the sim; tests call __be.step(n). */
  manual: boolean;
  seed: number | null;
  /** Fake wall clock start (epoch ms). */
  clock: number | null;
  /** Console-log every SDK call. */
  sdklog: boolean;
  /** Draw debug overlays. */
  debug: boolean;
  /** Stub: systemInfo.device.type (default desktop). Mobile UI follows the SDK, never touch detection. */
  device: DeviceType | null;
}

export function parseFlags(search: string): Flags {
  const q = new URLSearchParams(search);
  const on = (k: string) => q.has(k) && q.get(k) !== '0' && q.get(k) !== 'false';
  const seedRaw = q.get('seed');
  const dev = q.get('device');
  const seed = seedRaw !== null && /^\d+$/.test(seedRaw) ? Number(seedRaw) >>> 0 : null;
  return {
    nosdk: on('nosdk'), adfail: on('adfail'), adblock: on('adblock'), adsdisabled: on('adsdisabled'),
    adfast: on('adfast'), muteAudio: q.get('muteAudio') === 'true', test: on('test'), manual: on('manual'),
    seed, clock: parseClockFlag(q.get('clock')), sdklog: on('sdklog'), debug: on('debug'),
    device: dev === 'mobile' || dev === 'tablet' || dev === 'desktop' ? dev : null,
  };
}

export const NO_FLAGS: Flags = parseFlags('');
