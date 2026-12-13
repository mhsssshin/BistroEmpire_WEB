// Pause flow (ARCHITECTURE §4.1, AGENTS §5.2): opening the pause menu freezes the sim, drops held input and sends
// gameplayStop; resuming sends gameplayStart. Ignored while an ad is blocking (the ad flow owns the pause then).
// Settings: the in-game mute is stored in the save; the SDK's muteAudio always wins (AGENTS §5.7).
import type { Engine } from '../core/Engine';
import type { InputManager } from '../core/InputManager';
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';

export interface PauseView { readonly open: boolean; show(): void; hide(): void; setMute(muted: boolean, locked: boolean): void }

/** The mute the game obeys: SDK mute OR the player's own toggle. */
export function effectiveMute(sdkMute: boolean, userMute: boolean): boolean { return sdkMute || userMute; }

export class PauseController {
  constructor(
    private engine: Engine,
    private sdk: CrazyGamesAdapter,
    private input: InputManager,
    private view: PauseView,
    private adBlocking: () => boolean,
  ) {}

  get isOpen(): boolean { return this.view.open; }

  open(): void {
    if (this.view.open || this.adBlocking()) return;
    this.view.show();
    this.engine.setPaused('pause', true);
    this.input.active = false;
    this.input.reset();
    this.sdk.setPlaying(false);
  }

  close(): void {
    if (!this.view.open) return;
    this.view.hide();
    this.engine.setPaused('pause', false);
    this.input.active = true;
    this.sdk.setPlaying(true);
  }

  toggle(): void { if (this.view.open) this.close(); else this.open(); }
}

export class MuteSetting {
  constructor(private sdk: CrazyGamesAdapter, private get: () => boolean, private set: (v: boolean) => void) {}
  get locked(): boolean { return this.sdk.muteAudio; }
  get muted(): boolean { return effectiveMute(this.sdk.muteAudio, this.get()); }
  /** Flip the player's own mute; does nothing while the SDK mute is on. */
  toggle(): void { if (!this.locked) this.set(!this.get()); }
}
