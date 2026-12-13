// Rush banner (PRD v1.1 §2.1, T13): a non-blocking pill at the top centre while a Lunch Rush or VIP Critic runs, with
// the seconds left. pointer-events: none — it never covers a control or pauses anything.
import { t } from '../data/locales';
import type { World } from '../sim/World';

export class RushBanner {
  readonly el: HTMLDivElement;
  private last = '';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'rush-banner hidden';
    this.el.id = 'rush-banner';
    parent.appendChild(this.el);
  }

  update(w: World): void {
    const r = w.state.rush;
    let text = '';
    if (r.kind === 'lunch-rush') {
      text = t('rush.lunch', { sec: Math.max(1, Math.ceil((r.endsAt - w.tickCount) / 60)) });
    } else {
      // the critic's own clock matters more than the rush window: show it while the critic is in the venue
      const c = w.state.customers.find((x) => x.critic && !x.critic.won && !x.sad);
      if (c?.critic) text = t('rush.critic', { sec: Math.ceil(c.critic.left / 60) });
      else if (r.kind === 'vip-critic') text = t('rush.criticSoon');
    }
    const key = `${r.kind ?? ''}|${text}`;
    if (key === this.last) return;
    this.last = key;
    this.el.className = text ? `rush-banner ${r.kind === 'lunch-rush' ? 'lunch' : 'critic'}` : 'rush-banner hidden';
    this.el.textContent = text;
  }
}
