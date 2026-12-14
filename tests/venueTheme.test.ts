import { test, eq, assert } from './harness';
import { VENUES } from '../src/data/venues';
import { THEMED_VENUES, themeOf } from '../src/ui/venueEnv';

// T26: each venue has its own environment (PRD v1.1 §3.2 palettes) — no venue falls back to another's look.
test('venue themes: every venue has its own floor, lane, wall, awning, edging, street edge and furniture (T26)', () => {
  eq(THEMED_VENUES.length, VENUES.length, 'one theme per venue');
  for (const v of VENUES) assert(THEMED_VENUES.includes(v.id), `${v.id} has a theme`);
  const keys = ['floor', 'lane', 'wall', 'awning', 'edge', 'street'] as const;
  for (const k of keys) {
    const vals = VENUES.map((v) => themeOf(v.id)[k]);
    eq(new Set(vals).size, VENUES.length, `${k} differs between venues: ${vals.join(', ')}`);
  }
  const seats = VENUES.map((v) => themeOf(v.id).table.seat + themeOf(v.id).table.top);
  eq(new Set(seats).size, VENUES.length, 'table colours differ');
  for (const v of VENUES) for (const c of [...Object.values(themeOf(v.id).counter), ...Object.values(themeOf(v.id).sign)]) {
    assert(/^#[0-9a-f]{6}$/i.test(c), `${v.id} colour ${c}`);
  }
});
