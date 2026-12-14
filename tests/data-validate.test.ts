import { test, eq, assert } from './harness';
import { ALL_VENUE_BASES, VENUES } from '../src/data/venues';
import { STATIONS, stationById } from '../src/data/stations';
import { balance } from '../src/data/balance';
import { hasKey } from '../src/data/locales';
import type { VenueDef } from '../src/data/types';

const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

test('data: venue ids, indices 1..5, palettes, 4 stations each, locale keys exist', () => {
  eq(ALL_VENUE_BASES.length, 5);
  eq(new Set(ALL_VENUE_BASES.map((v) => v.id)).size, 5, 'duplicate venue id');
  ALL_VENUE_BASES.forEach((v, i) => {
    eq(v.index, i + 1, `${v.id} index`);
    assert(KEBAB.test(v.id), `${v.id} not kebab`);
    for (const c of Object.values(v.palette)) assert(/^#[0-9a-f]{6}$/i.test(c), `${v.id} colour ${c}`);
    eq(v.stations.length, 4, `${v.id} stations`);
    for (const s of v.stations) assert(stationById(s)?.venue === v.id, `${v.id}: station ${s} missing or wrong venue`);
    assert(hasKey(v.nameKey), `${v.nameKey} missing in en`);
    assert(v.priceMult > 0 && v.costMult >= v.priceMult, `${v.id} multipliers (T22: costs grow faster than prices)`);
  });
  eq([...ALL_VENUE_BASES].map((v) => v.priceMult).join(','), '1,4,16,65,250');
});

test('data: stations — 20 unique ids, positive numbers, milestones, menu keys, slot structure repeats per venue', () => {
  eq(STATIONS.length, 20);
  eq(new Set(STATIONS.map((s) => s.id)).size, 20, 'duplicate station id');
  for (const s of STATIONS) {
    assert(KEBAB.test(s.id), `${s.id} not kebab`);
    for (const k of ['basePrice', 'baseCost', 'cookSec', 'eatSec', 'orderWeight'] as const) assert(s[k] > 0, `${s.id}.${k}`);
    eq(s.milestones.join(','), '10,25,50,100');
    eq(s.tierVisuals.length, 5);
    assert(hasKey(s.menuKey), `${s.menuKey} missing in en`);
  }
  const v1 = STATIONS.filter((s) => s.venue === 'street-cart');
  eq(v1.map((s) => `${s.basePrice}/${s.baseCost}/${s.cookSec}`).join(' '), '10/32/2.5 30/160/3.5 120/250/3.5 400/700/4', 'BALANCE §2 V1 values (T22)');
});

function validateLayout(v: VenueDef): void {
  const L = v.layout;
  eq(L.map.length, L.size.h, `${v.id} map height`);
  for (const row of L.map) eq(row.length, L.size.w, `${v.id} map width`);
  const ch = (p: { x: number; y: number }) => L.map[p.y]?.[p.x];
  // door on the outer edge
  eq(ch(L.door), 'D', 'door tile');
  assert(L.door.x === 0 || L.door.y === 0 || L.door.x === L.size.w - 1 || L.door.y === L.size.h - 1, 'door not on the edge');
  eq(ch(L.register), 'R', 'register tile');
  eq(ch(L.playerSpawn), '.', 'spawn tile');
  // every station has a slot on an 'S' tile, every 'S' tile is a slot
  for (const s of v.stations) {
    const slot = L.stationSlots[s];
    assert(slot, `${v.id}: station ${s} has no slot`);
    eq(ch(slot!.pos), 'S', `${s} slot tile`);
    assert(slot!.outputSlots >= 1, `${s} output slots`);
  }
  const sTiles = L.map.join('').split('').filter((c) => c === 'S').length;
  eq(sTiles, v.stations.length, 'S tiles vs stations');
  eq(Object.keys(L.stationSlots).length, 4);
  // ids unique (tables, pads); references resolve
  const tableIds = L.tables.map((t) => t.id), padIds = L.pads.map((p) => p.id);
  eq(new Set(tableIds).size, tableIds.length, 'duplicate table id');
  eq(new Set(padIds).size, padIds.length, 'duplicate pad id');
  for (const id of [...tableIds, ...padIds]) assert(KEBAB.test(id), `${id} not kebab`);
  assert(L.tables.some((t) => t.initiallyUnlocked), 'no starting table');
  for (const t of L.tables) eq(ch(t.pos), '.', `table ${t.id} not on floor`);
  const unlockTargets = new Set<string>();
  for (const p of L.pads) {
    eq(ch(p.pos), '.', `pad ${p.id} not on floor`);
    assert(p.cost > 0, `pad ${p.id} cost`);
    for (const r of p.requires) assert(padIds.includes(r), `pad ${p.id} requires unknown ${r}`);
    const e = p.effect;
    if (e.kind === 'unlock-table') {
      const t = L.tables.find((x) => x.id === e.tableId);
      assert(t && !t.initiallyUnlocked, `pad ${p.id}: table ${e.tableId}`);
      assert(t!.pos.x === p.pos.x && t!.pos.y === p.pos.y, `pad ${p.id} not on its table`);
      unlockTargets.add(e.tableId);
    }
    if (e.kind === 'unlock-station') {
      assert(v.stations.includes(e.stationId) && e.stationId !== v.stations[0], `pad ${p.id}: station ${e.stationId}`);
      unlockTargets.add(e.stationId);
    }
    if (e.kind === 'decor') assert(L.decor[e.decorIndex] !== undefined, `pad ${p.id}: decor ${e.decorIndex}`);
  }
  for (const t of L.tables) if (!t.initiallyUnlocked) assert(unlockTargets.has(t.id), `table ${t.id} has no pad`);
  for (const s of v.stations.slice(1)) assert(unlockTargets.has(s), `station ${s} has no pad`);
  // requires is acyclic and pads are listed in unlock order (every requirement appears earlier)
  L.pads.forEach((p, i) => { for (const r of p.requires) assert(padIds.indexOf(r) < i, `pad ${p.id} listed before ${r}`); });
  // no two objects share a tile (pads may only share with the table they unlock)
  const used = new Map<string, string>();
  const claim = (pos: { x: number; y: number }, who: string) => {
    const k = `${pos.x},${pos.y}`;
    assert(!used.has(k), `${who} overlaps ${used.get(k)} at ${k}`);
    used.set(k, who);
  };
  claim(L.playerSpawn, 'spawn'); claim(L.door, 'door'); claim(L.register, 'register');
  for (const t of L.tables) claim(t.pos, t.id);
  for (const p of L.pads) if (p.effect.kind !== 'unlock-table') claim(p.pos, p.id);
  for (const s of v.stations) claim(L.stationSlots[s]!.pos, s);
  for (const d of L.decor) { assert(ch(d.pos) === '#' || ch(d.pos) === 'C', `decor ${d.kind} at ${d.pos.x},${d.pos.y} not on a wall`); claim(d.pos, 'decor ' + d.kind); }
  // tutorial: fixed steps 1..3 (grill, table, cash) then pad steps continue the sequence up to arrowSteps
  const steps = L.pads.filter((p) => p.tutorialStep !== undefined).map((p) => p.tutorialStep as number).sort((a, b) => a - b);
  const want = Array.from({ length: balance.tutorial.arrowSteps - balance.tutorial.fixedSteps }, (_, i) => balance.tutorial.fixedSteps + 1 + i);
  // onboarding arrows run in the first venue only (PRD §2.2); later venues have no tutorial pads (T17)
  eq(steps.join(','), v.index === 1 ? want.join(',') : '', 'tutorialStep sequence');
  // the first pad of every venue is the $30 table (× costMult): no requirements
  const first = v.index === 1 ? L.pads.find((p) => p.tutorialStep === balance.tutorial.fixedSteps + 1)! : L.pads[0]!;
  eq(first.requires.length, 0, 'first tutorial pad has requirements');
  eq(first.cost, 30, 'PRD §2.2: table 2 pad $30');
}

test('data: every complete venue layout validates (tiles, slots, ids, references, overlaps, tutorial steps)', () => {
  assert(VENUES.length >= 1, 'no complete venue');
  for (const v of VENUES) validateLayout(v);
});

test('data: validator catches broken layouts', () => {
  const v = VENUES[0]!;
  const broken: VenueDef = JSON.parse(JSON.stringify(v));
  broken.layout.pads.push({ id: 'v1-pad-ghost', pos: { x: 3, y: 4 }, cost: 5, effect: { kind: 'hire', role: 'chef' }, requires: ['v1-pad-missing'] });
  let threw = false;
  try { validateLayout(broken); } catch { threw = true; }
  assert(threw, 'missing requirement not caught');
  const overlap: VenueDef = JSON.parse(JSON.stringify(v));
  overlap.layout.pads[2]!.pos = { ...overlap.layout.playerSpawn };
  threw = false;
  try { validateLayout(overlap); } catch { threw = true; }
  assert(threw, 'overlap not caught');
});
