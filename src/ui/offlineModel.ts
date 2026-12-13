// Offline modal text model (PRD v1.1 §3.4 P6, T18): away time, amount and "N upgrades ready" — how many things the
// wallet could buy right after claiming 1× (next station level, staff hire / upgrade, a pad's remaining price).
import { padCost } from '../sim/systems/Pads';
import type { World } from '../sim/World';
import { staffModel } from './staffModel';
import { upgradesModel } from './upgradesModel';

/** Count of affordable purchases with `cash` in the wallet (the world's cash is restored afterwards). */
export function upgradesReady(w: World, cash: number): number {
  const keep = w.state.cash;
  w.state.cash = cash;
  try {
    let n = upgradesModel(w).filter((r) => r.buy.x1.count > 0).length;
    for (const r of staffModel(w)) n += (r.hire.ok ? 1 : 0) + r.upgrades.filter((u) => u.plan.ok).length;
    const def = w.venueDef, v = w.state.venue;
    if (def && v) n += w.availablePads().filter((p) => padCost(p, def) - (v.padPaid[p.id] ?? 0) <= cash).length;
    return n;
  } finally {
    w.state.cash = keep;
  }
}

/** "2h 05m" / "45m" away text. */
export function awayText(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}
