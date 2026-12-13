// Bottleneck Hint label (PRD v1.1 §2.1 G10, T12): a small pill in the world over the stuck stage. Its position comes
// from the hint's target: a station (label in front of the counter, the slot itself is under the HUD), a table, a
// table pad, or the door.
import { t } from '../data/locales';
import type { VenueDef } from '../data/types';
import type { HintKind } from '../sim/systems/Bottleneck';
import { FONT, rr } from './venueArt';

const T = 64;
const ICON: Record<HintKind, string> = { kitchen: '🔥', food: '🍽', tables: '🧾', seats: '🪑' };
const COLOR: Record<HintKind, string> = { kitchen: '#d9532b', food: '#d98a1f', tables: '#3c8a4f', seats: '#5a6fd0' };

/** World anchor (tile units, label bottom centre) of a hint target; null if the target is not in this venue. */
export function hintAnchor(def: VenueDef, kind: HintKind, target: string): { x: number; y: number } | null {
  const slot = def.layout.stationSlots[target];
  if (slot) return { x: slot.pos.x + 0.5, y: slot.pos.y + 2.1 };
  const tb = def.layout.tables.find((x) => x.id === target);
  if (tb) return { x: tb.pos.x + 0.5, y: tb.pos.y - 0.9 };
  const pad = def.layout.pads.find((p) => p.id === target);
  if (pad) return { x: pad.pos.x + 0.5, y: pad.pos.y - 0.15 };
  if (kind === 'seats') return { x: def.layout.door.x + 0.5, y: def.layout.door.y - 1.3 };
  return null;
}

export function drawHintLabel(c: CanvasRenderingContext2D, kind: HintKind, x: number, y: number, time: number): void {
  const text = `${ICON[kind]} ${t(`hint.${kind}`)}`;
  const px = x * T, py = y * T - Math.abs(Math.sin(time * 3)) * 4;
  c.font = `800 24px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width + 22, h = 34;
  c.fillStyle = 'rgba(0, 0, 0, 0.25)'; rr(c, px - w / 2 + 2, py - h + 3, w, h, 12); c.fill();
  c.fillStyle = COLOR[kind]; rr(c, px - w / 2, py - h, w, h, 12); c.fill();
  c.beginPath(); c.moveTo(px - 8, py - 1); c.lineTo(px + 8, py - 1); c.lineTo(px, py + 9); c.fill();
  c.fillStyle = '#ffffff'; c.fillText(text, px, py - h / 2 + 1);
}
