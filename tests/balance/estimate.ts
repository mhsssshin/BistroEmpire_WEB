// The good bot's income model (BALANCE §1 pipeline): throughput = min(demand, seating, cooking, delivery, checkout);
// the owner covers every stage that has no staff, splitting OWNER_RATE between them. An option's value is
// Δincome/s ÷ cost under this model. Rough on purpose: it only has to rank options like a reasonable player would.
import { balance } from '../../src/data/balance';
import { stationById } from '../../src/data/stations';
import type { StaffRole, VenueDef } from '../../src/data/types';
import { dishPrice, runnerCarry, staffSpeed } from '../../src/sim/economy';
import { chefStations, type StaffLevels } from '../../src/sim/systems/Staff';

/** Customers the owner alone can push through all stages per second (walk + cook + serve + collect). */
const OWNER_RATE = 0.22;
/** Seconds a guest holds a table besides cooking (walk in, order, eat, pay). */
const DINE_SEC = 9;
/** Average tiles for a runner / cashier trip. */
const TRIP_TILES = 10;

export interface EstState {
  tables: number;
  levels: Record<string, number>;
  hires: Record<StaffRole, number>;
  staffLv: StaffLevels;
}

export function incomeEstimate(def: VenueDef, s: EstState): number {
  const ids = def.stations.filter((id) => (s.levels[id] ?? 0) > 0);
  if (!ids.length) return 0;
  let price = 0, cookSec = 0;
  for (const id of ids) {
    const st = stationById(id)!;
    price += dishPrice(st.basePrice, s.levels[id]!, def.priceMult, st.milestones) * st.orderWeight;
    cookSec += st.cookSec;
  }
  const w = ids.reduce((a, id) => a + stationById(id)!.orderWeight, 0);
  price /= w; cookSec /= ids.length;
  const chefs = chefStations(def, s.hires.chef, s.levels);
  const chefShare = chefs.filter((id) => ids.includes(id)).length / ids.length;
  const unstaffed = (chefShare < 1 ? 1 : 0) + (s.hires.runner ? 0 : 1) + (s.hires.cashier ? 0 : 1);
  // the owner's time is shared by the stages nobody else covers (fewer stages each get more of it)
  const ownerPerStage = unstaffed ? OWNER_RATE * (1.5 / unstaffed) : 0;
  const chefRate = chefShare > 0 ? (chefShare * ids.length) / (cookSec / (1 + balance.staff.cookPerLevel * s.staffLv.chef.cook)) : 0;
  const cooking = chefRate + (chefShare < 1 ? ownerPerStage : 0);
  const runnerRate = s.hires.runner * runnerCarry(s.staffLv.runner.carry) * staffSpeed(balance.staff.runnerSpeed, s.staffLv.runner.speed) / TRIP_TILES;
  const delivery = runnerRate + (s.hires.runner ? 0 : ownerPerStage);
  const cashierRate = s.hires.cashier * staffSpeed(balance.staff.cashierSpeed, s.staffLv.cashier.speed) / (TRIP_TILES + balance.staff.settleSec);
  const checkout = cashierRate + (s.hires.cashier ? 0 : ownerPerStage);
  const demand = 1 / def.spawn.baseIntervalSec;
  const seating = s.tables / (DINE_SEC + cookSec);
  return Math.min(demand, seating, cooking, delivery, checkout) * price;
}
