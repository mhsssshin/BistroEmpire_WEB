// A pure module: mentions window and Math.random only in comments.
import type { Rng } from '../core/Rng';
import { SPEED } from '../data/tun';
export const step = (r: Rng, x: number) => x + SPEED * r.next();
