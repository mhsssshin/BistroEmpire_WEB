// Audio wiring (T14): which sim events make which sound, the user-gesture unlock (iOS: touchend / click), page
// visibility, and the SDK mute listener. The AudioManager owns the mute rule; this file only feeds it.
import type { AudioManager, Sfx } from '../core/AudioManager';
import type { CrazyGamesAdapter } from '../sdk/CrazyGamesAdapter';
import type { SimEvent } from '../sim/events';

const SFX: Partial<Record<SimEvent['type'], Sfx>> = {
  CashCollected: 'coin', CashBanked: 'coin', PadUnlocked: 'chime', DishCooked: 'sizzle', CustomerServed: 'pop',
  StationLeveled: 'pop', MilestoneReached: 'chime', StaffHired: 'hire', StaffUpgraded: 'pop', RushStarted: 'fanfare',
  StarBonus: 'chime', StarEarned: 'fanfare',
};

/** Sounds for one frame's events. PadPaid fires every tick while draining: one tick sound per 8 payments. */
export function playEvents(audio: AudioManager, events: readonly SimEvent[], state: { drain: number }): void {
  for (const e of events) {
    if (e.type === 'PadPaid') { if (state.drain++ % 8 === 0) audio.play('drain'); continue; }
    const s = SFX[e.type];
    if (s) audio.play(s);
  }
}

export function bindAudio(audio: AudioManager, sdk: CrazyGamesAdapter, win: Window, doc: Document, onSdkMute: () => void): void {
  audio.setSdkMute(sdk.muteAudio);
  sdk.onMuteChange((m) => { audio.setSdkMute(m); onSdkMute(); });
  const unlock = () => audio.unlock();
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) win.addEventListener(ev, unlock, { capture: true, passive: true });
  doc.addEventListener('visibilitychange', () => audio.setHidden(doc.visibilityState === 'hidden'));
}

/** The browser's AudioContext, or null where Web Audio is missing (the game runs silent). */
export function createAudioContext(): AudioContext | null {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const C = w.AudioContext ?? w.webkitAudioContext;
  return C ? new C() : null;
}
