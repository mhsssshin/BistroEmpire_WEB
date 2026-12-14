// AdFlow (ARCHITECTURE §4.7, PRD v1.1 §4.1 / §4.3, T23): the five rewarded placements — what each offer shows, when
// its ad button is enabled, and what it pays. DOM-free: the UI renders `offer()` and calls `watch()` / `alternative()`.
// Rules (AGENTS §5.4–5.6): reward only when the ad finished (adError / timeout / busy pay nothing); one ad per reward;
// no offers before the first-session tutorial is done (the Offline 2× offer on return is exempt); ads unavailable →
// the button is disabled with an inline note, never a popup; boost ad only while ≤ 10 min remain; the investor is
// hidden during its cooldown; daily gems 5 a day; crate ad every 2 h. Wall-clock timers use the injected clock.
import { balance } from '../data/balance';
import type { SaveV1 } from '../core/SaveManager';
import type { World } from '../sim/World';
import { boostMult, canGrantBoost } from '../sim/systems/Boost';
import { investorReward } from '../sim/economy';
import { openCrate, type CrateOutcome } from './cardFlow';

export type Placement = 'boost' | 'investor' | 'offline' | 'dailyGems' | 'crate';
/** Why the ad button is off: ads unavailable (inline note), a timer, or today's cap. */
export type OfferNote = 'unavailable' | 'wait' | 'cap' | null;
export interface OfferState {
  /** False: the offer is not shown at all (tutorial, investor cooldown). */
  visible: boolean;
  enabled: boolean;
  note: OfferNote;
  /** ms until the ad button is allowed again (boost: until ≤ 10 min remain; crate: cooldown). */
  waitMs: number;
  /** Daily gems: ads used today / cap. */
  used: number;
  cap: number;
}
export interface AdPort { readonly adsAvailable: boolean; run(kind: 'rewarded' | 'midgame'): Promise<{ ok: boolean; code?: string }> }
export interface Clockish { now(): number }
/** What a finished ad (or the gem alternative) paid. */
export interface Reward { placement: Placement; cash?: number; gems?: number; boostSec?: number; crate?: CrateOutcome }

const HZ = balance.fixedHz;

export class AdFlow {
  /** Wall-clock ms when the last rewarded ad ended (midgame waits 30 s after it, T24). */
  lastRewardedEnd = -Infinity;
  /** Offline claim offered on return (amount before the multiplier); null when none is pending. */
  offline: number | null = null;
  /** Placements whose last ad errored: the button stays off with the inline note until the view opens again. */
  private failed = new Set<Placement>();

  constructor(private port: AdPort, private clock: Clockish, private save: SaveV1, private world: World,
    /** Base income per second, boost excluded (the investor pays minutes of it). */
    private baseIncome: () => number,
    /** First session only: active seconds so far (no offers in its first 120 s even after the tutorial). */
    private firstSessionSec: () => number | null = () => null) {}

  private get tutorialDone(): boolean {
    const sec = this.firstSessionSec();
    return this.world.state.tutorial.done && (sec === null || sec >= balance.ads.noRewardedBeforeSec);
  }

  /** Investor reward now: 5 min of base income (boost excluded) × (1 + Lucky Coin). */
  investorAmount(): number {
    const s = this.world.state;
    return investorReward(this.baseIncome() / boostMult(s), s.perks.investorReward);
  }

  offer(p: Placement): OfferState {
    const now = this.clock.now(), s = this.world.state;
    const st: OfferState = { visible: true, enabled: true, note: null, waitMs: 0, used: 0, cap: 0 };
    if (p !== 'offline' && !this.tutorialDone) return { ...st, visible: false, enabled: false };
    if (this.world.viewOnly && p !== 'offline') return { ...st, visible: false, enabled: false };
    if (p === 'boost' && !canGrantBoost(s)) {
      const allowAt = balance.boost.adAllowedWhenRemainingMinutesAtMost * 60 * HZ;
      Object.assign(st, { enabled: false, note: 'wait', waitMs: Math.ceil(((s.boostTicks - allowAt) / HZ) * 1000) });
    } else if (p === 'investor') {
      if (now < this.save.investor.readyAt || !(this.investorAmount() > 0)) return { ...st, visible: false, enabled: false };
    } else if (p === 'offline') {
      if (this.offline === null) return { ...st, visible: false, enabled: false };
    } else if (p === 'dailyGems') {
      st.used = this.save.daily.adGemsUsed; st.cap = balance.dailyGems.perDay;
      if (st.used >= st.cap) Object.assign(st, { enabled: false, note: 'cap' });
    } else if (p === 'crate' && this.save.crates.adReadyAt > now) {
      Object.assign(st, { enabled: false, note: 'wait', waitMs: this.save.crates.adReadyAt - now });
    }
    if (st.enabled && (!this.port.adsAvailable || this.failed.has(p))) Object.assign(st, { enabled: false, note: 'unavailable' });
    return st;
  }

  /** Watch the rewarded ad of a placement; pays only if it finished. null: not allowed, failed or nothing paid. */
  async watch(p: Placement): Promise<Reward | null> {
    if (!this.offer(p).enabled) return null;
    const res = await this.port.run('rewarded');
    if (!res.ok) { if (res.code !== 'busy') this.failed.add(p); return null; }
    this.lastRewardedEnd = this.clock.now();
    this.save.stats.adsWatched++;
    return this.pay(p, false);
  }

  /** A view showing the offer opened again: a failed ad may be tried once more. */
  retry(p?: Placement): void { if (p) this.failed.delete(p); else this.failed.clear(); }

  /** The non-ad option: gems (boost 15◆, investor 20◆, crate 30◆) or claim 1× (offline). Same reward, no ad. */
  alternative(p: Placement): Reward | null {
    if (p === 'offline') return this.pay(p, true);
    if (p === 'crate') { const crate = openCrate(this.save, this.world, this.clock.now(), 'gems'); return crate ? { placement: p, crate } : null; }
    if (p === 'boost') return this.pay(p, true);            // a gem purchase: no ad, so no tutorial gate
    if (p === 'investor' && this.offer(p).visible) return this.pay(p, true);
    return null;
  }

  /**
   * Midgame (PRD v1.1 §4.2, AGENTS §5.5, T24): asked only by Venue Opening / Star Review CONTINUE. Never before the
   * tutorial is done, in the first 180 s of a session (active play), within 30 s after a rewarded ad, while visiting,
   * or when ads are known to be unavailable. Everything else (frequency, `adCooldown`) is the SDK's job.
   */
  canMidgame(sessionSec: number): boolean {
    const a = balance.ads;
    return this.world.state.tutorial.done && !this.world.viewOnly && this.port.adsAvailable
      && sessionSec >= a.noMidgameBeforeSec && this.clock.now() - this.lastRewardedEnd >= a.noMidgameAfterRewardedSec * 1000;
  }

  /** Request the midgame if allowed; resolves when it ended or errored (any error just continues). True if it ran. */
  async midgame(sessionSec: number): Promise<boolean> {
    if (!this.canMidgame(sessionSec)) return false;
    this.midgames++;
    await this.port.run('midgame');
    return true;
  }
  /** Midgame requests made this session (tests). */
  midgames = 0;

  /** Investor "No thanks": the badge goes away for the cooldown, nothing is paid. */
  declineInvestor(): void { this.save.investor.readyAt = this.clock.now() + balance.investor.cooldownSec * 1000; }

  private pay(p: Placement, alt: boolean): Reward | null {
    const now = this.clock.now(), w = this.world;
    if (p === 'boost') {
      const ok = w.execute({ kind: 'grant', what: 'boost', amount: 0, gemCost: alt ? balance.boost.gemCost : 0 }).ok;
      return ok ? { placement: p, boostSec: balance.boost.minutesPerGrant * 60 } : null;
    }
    if (p === 'investor') {
      const cash = this.investorAmount();
      if (!w.execute({ kind: 'grant', what: 'cash', amount: cash, gemCost: alt ? balance.investor.gemCost : 0 }).ok) return null;
      this.save.investor.readyAt = now + balance.investor.cooldownSec * 1000;
      return { placement: p, cash };
    }
    if (p === 'offline') {
      if (this.offline === null) return null;
      const cash = this.offline * (alt ? 1 : 2);
      this.offline = null;
      w.state.cash += cash;   // the return claim lands before play resumes (also in view-only state it is the save's cash)
      return { placement: p, cash };
    }
    if (p === 'dailyGems') {
      if (!w.execute({ kind: 'grant', what: 'gems', amount: balance.dailyGems.amount }).ok) return null;
      this.save.daily.adGemsUsed++;
      return { placement: p, gems: balance.dailyGems.amount };
    }
    const crate = openCrate(this.save, w, now, 'ad');
    return crate ? { placement: p, crate } : null;
  }
}
