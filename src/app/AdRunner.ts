// Ad blocking state (ARCHITECTURE §4.1 AdBlocking): spinner + inputs blocked + sim paused + gameplayStop from the
// request until adFinished/adError/timeout, then back to the previous state. Whatever the outcome, the spinner is
// released and the loop resumes. Audio is muted only from adStarted to the end of the ad (AGENTS §5.3, T14).
// Offers, rewards and pacing are AdFlow's job (T23).
import type { Engine } from '../core/Engine';
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { AdKind, AdResult } from '../sdk/types';

export interface AdUi { show(): void; hide(): void }
export interface AdAudio { setAdPlaying(v: boolean): void }

export class AdRunner {
  /** True while an ad request is open (inputs must ignore events). */
  blocking = false;

  constructor(private sdk: CrazyGamesAdapter, private engine: Engine, private ui: AdUi, private audio?: AdAudio) {}

  async run(kind: AdKind, onStart: () => void = () => {}): Promise<AdResult> {
    if (this.blocking) return { ok: false, code: 'busy' };
    this.blocking = true;
    const wasPlaying = this.sdk.isPlaying;
    this.ui.show();
    this.engine.setPaused('ad', true);
    this.sdk.setPlaying(false);
    try {
      return await this.sdk.requestAd(kind, { onStart: () => { this.audio?.setAdPlaying(true); onStart(); } });
    } catch {
      return { ok: false, code: 'other' }; // requestAd never rejects; belt and braces
    } finally {
      this.audio?.setAdPlaying(false);
      this.ui.hide();
      this.engine.setPaused('ad', false);
      if (wasPlaying) this.sdk.setPlaying(true);
      this.blocking = false;
    }
  }
}
