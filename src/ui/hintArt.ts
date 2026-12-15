// Bottleneck Hint label (PRD v1.1 §2.1 G10, T12): a small pill in the world over the stuck stage. Its position comes
// from the hint's target: a station (label in front of the counter, the slot itself is under the HUD), a table, a
// table pad, or the door.
import { t } from '../data/locales';
import type { VenueDef } from '../data/types';
import type { HintKind } from '../sim/systems/Bottleneck';
import { FONT, rr, shade } from './venueArt';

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

/**
 * Glossy pill: a lit gradient in the hint colour with a white rim, a top gloss band, a round icon badge on the left
 * and a pointer toward the target; it bobs gently.
 */
export function drawHintLabel(c: CanvasRenderingContext2D, kind: HintKind, x: number, y: number, time: number): void {
  const label = t(`hint.${kind}`);
  const px = x * T, py = y * T - Math.abs(Math.sin(time * 3)) * 4;
  c.font = `800 22px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
  const tw = c.measureText(label).width, h = 36, badge = 26, w = tw + badge + 30;
  const x0 = px - w / 2, y0 = py - h, col = COLOR[kind];
  c.fillStyle = 'rgba(40, 20, 5, 0.3)'; rr(c, x0 + 2, y0 + 4, w, h, 18); c.fill();
  const g = c.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, shade(col, 0.25)); g.addColorStop(1, shade(col, -0.18));
  c.fillStyle = g; rr(c, x0, y0, w, h, 18); c.fill();
  c.beginPath(); c.moveTo(px - 9, py - 1); c.lineTo(px + 9, py - 1); c.lineTo(px, py + 10); c.closePath(); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; rr(c, x0, y0, w, h, 18); c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, 0.22)'; rr(c, x0 + 6, y0 + 3, w - 12, h * 0.38, 10); c.fill();
  const bx = x0 + 6 + badge / 2, by = y0 + h / 2;
  c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(bx, by, badge / 2, 0, Math.PI * 2); c.fill();
  c.strokeStyle = shade(col, -0.3); c.lineWidth = 1.5; c.stroke();
  c.font = `16px ${FONT}`; c.textAlign = 'center'; c.fillStyle = '#000000'; c.fillText(ICON[kind], bx, by + 1);
  c.font = `800 22px ${FONT}`; c.textAlign = 'left';
  c.lineWidth = 3; c.strokeStyle = shade(col, -0.45); c.strokeText(label, bx + badge / 2 + 7, by + 1);
  c.fillStyle = '#ffffff'; c.fillText(label, bx + badge / 2 + 7, by + 1);
}
