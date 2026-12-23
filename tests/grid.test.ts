import { test, eq, assert, deepEq } from './harness';
import { Grid } from '../src/sim/grid';
import { World } from '../src/sim/World';
import { VENUE_1 } from '../src/data/venues';
import type { Vec2, VenueLayout } from '../src/data/types';

const layout = (map: string[], version = 1): VenueLayout => ({
  version, size: { w: map[0]?.length ?? 0, h: map.length }, map, playerSpawn: { x: 1, y: 1 }, door: { x: 1, y: 1 },
  register: { x: 0, y: 0 }, stationSlots: {}, tables: [], queue: [], pads: [], decor: [], pickup: [],
});
const isContiguous = (p: readonly Vec2[]) => p.every((c, i) => i === 0 || (Math.abs(c.x - (p[i - 1] as Vec2).x) <= 1 && Math.abs(c.y - (p[i - 1] as Vec2).y) <= 1));

test('grid: map legend — only "." and "D" are walkable', () => {
  const g = Grid.fromLayout(layout(['#.D', 'CSR', '..#']));
  deepEq([g.walkable(0, 0), g.walkable(1, 0), g.walkable(2, 0)], [false, true, true]);
  deepEq([g.walkable(0, 1), g.walkable(1, 1), g.walkable(2, 1)], [false, false, false]);
  eq(g.walkable(-1, 0), false); eq(g.walkable(3, 0), false);
});

test('grid: A* goes around walls, never cuts corners, returns null when unreachable', () => {
  const g = Grid.fromLayout(layout([
    '.....',
    '.###.',
    '...#.',
    '##.#.',
    '.....',
  ]));
  const p = g.findPath({ x: 0, y: 2 }, { x: 4, y: 0 });
  assert(p !== null, 'no path');
  assert(isContiguous(p!), 'gap in path');
  for (const c of p!) assert(g.walkable(c.x, c.y), `through a wall at ${c.x},${c.y}`);
  for (let i = 1; i < p!.length; i++) {
    const a = p![i - 1] as Vec2, b = p![i] as Vec2;
    if (a.x !== b.x && a.y !== b.y) assert(g.walkable(b.x, a.y) && g.walkable(a.x, b.y), 'corner cut');
  }
  const closed = Grid.fromLayout(layout(['..#..', '..#..']));
  eq(closed.findPath({ x: 0, y: 0 }, { x: 4, y: 1 }), null);
  eq(closed.findPath({ x: 0, y: 0 }, { x: 2, y: 0 }), null, 'target blocked');
  deepEq(closed.findPath({ x: 1, y: 1 }, { x: 1, y: 1 }), [{ x: 1, y: 1 }]);
});

test('grid: paths are optimal (octile) and deterministic', () => {
  const g = Grid.fromLayout(layout(Array.from({ length: 8 }, () => '..........')));
  const p = g.findPath({ x: 0, y: 0 }, { x: 9, y: 4 })!;
  eq(p.length, 10, 'diagonal moves used');
  const g2 = Grid.fromLayout(layout(Array.from({ length: 8 }, () => '..........')));
  deepEq(g2.findPath({ x: 0, y: 0 }, { x: 9, y: 4 }), p);
});

test('grid: path cache hits until walkability changes; a new layout version starts a fresh cache', () => {
  const g = Grid.fromLayout(layout(['.....', '.....', '.....']));
  const a = g.findPath({ x: 0, y: 1 }, { x: 4, y: 1 });
  const b = g.findPath({ x: 0, y: 1 }, { x: 4, y: 1 });
  eq(a, b, 'same cached array');
  eq(g.searches, 1);
  const v = g.version;
  g.setBlocked(2, 1, true);
  eq(g.version, v + 1);
  const c = g.findPath({ x: 0, y: 1 }, { x: 4, y: 1 })!;
  eq(g.searches, 2, 'cache not invalidated');
  assert(!c.some((t) => t.x === 2 && t.y === 1), 'path through the new block');
  g.setBlocked(2, 1, true);
  eq(g.version, v + 1, 'no-op change bumped the version');
  const v2 = Grid.fromLayout(layout(['.....', '.....', '.....'], 2));
  assert(v2.version !== g.version && v2.version >= 2000, 'layout version not part of the grid version');
});

test('venue 1: A* reaches every table, station, queue slot and pick-up spot from the door; the lane reaches the window', () => {
  const w = new World(1);
  w.loadVenue(VENUE_1);
  const g = w.grid!;
  const door = VENUE_1.layout.door;
  assert(g.walkable(door.x, door.y), 'door blocked');
  for (const t of VENUE_1.layout.tables) {
    // locked tables are floor (their pad sits there); unlocked ones block their tile and are reached from a side
    const p = g.findPathToAdjacent(door, t.pos);
    assert(p !== null && isContiguous(p), `door → table ${t.id}`);
  }
  for (const [id, slot] of Object.entries(VENUE_1.layout.stationSlots)) {
    assert(!g.walkable(slot.pos.x, slot.pos.y), `station ${id} is walkable`);
    assert(g.findPathToAdjacent(door, slot.pos) !== null, `door → station ${id}`);
  }
  assert(g.findPathToAdjacent(VENUE_1.layout.playerSpawn, VENUE_1.layout.register) !== null, 'service lane → window');
  for (const q of [...VENUE_1.layout.queue, ...VENUE_1.layout.pickup]) assert(g.findPath(door, q) !== null, `door → ${q.x},${q.y}`);
  // with every table unlocked the venue is still fully connected
  for (const t of VENUE_1.layout.tables) g.setBlocked(t.pos.x, t.pos.y, true);
  for (const t of VENUE_1.layout.tables) assert(g.findPathToAdjacent(door, t.pos) !== null, `all tables placed: ${t.id}`);
  for (const p of VENUE_1.layout.pads) assert(g.walkable(p.pos.x, p.pos.y) || VENUE_1.layout.tables.some((t) => t.pos.x === p.pos.x && t.pos.y === p.pos.y), `pad ${p.id} unreachable`);
});

test('world: loadVenue — first station level 1, initial tables, table tiles block, only the first pad available', () => {
  const w = new World(3);
  w.loadVenue(VENUE_1);
  const v = w.state.venue!;
  deepEq(Object.values(v.stationLevels), [1, 0, 0, 0]);
  deepEq(v.tables.filter((t) => t.unlocked).map((t) => t.id), ['v1-t1']);
  const tpos = (id: string) => VENUE_1.layout.tables.find((t) => t.id === id)!.pos;
  eq(w.grid!.walkable(tpos('v1-t1').x, tpos('v1-t1').y), false, 'table 1 tile walkable');
  eq(w.grid!.walkable(tpos('v1-t2').x, tpos('v1-t2').y), true, 'locked table 2 tile blocked');
  deepEq(w.availablePads().map((p) => p.id), ['v1-pad-table-2']);
  v.padsDone.push('v1-pad-table-2');
  deepEq(w.availablePads().map((p) => p.id), ['v1-pad-table-3', 'v1-pad-chef-1']);
  const h1 = w.hash();
  const w2 = new World(3); w2.loadVenue(VENUE_1, { ...v, padsDone: [...v.padsDone] });
  w2.state.cash = w.state.cash; // the wallet is saved apart from the venue (T09); seed cash only on a fresh visit
  eq(w2.hash(), h1, 'reload from venue state');
});
