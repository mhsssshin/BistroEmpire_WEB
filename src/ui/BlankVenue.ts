// M0 placeholder renderer: an empty bistro floor (walls, planks, door mat). Replaced by ui/Renderer.ts in T04.
import { LOGICAL_H, LOGICAL_W } from '../core/Stage';
import type { World } from '../sim/World';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function drawBlankVenue(ctx: CanvasRenderingContext2D, world: World, alpha: number, showDummy: boolean): void {
  // floor planks
  ctx.fillStyle = '#7a5537';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  for (let y = 96, row = 0; y < LOGICAL_H; y += 48, row++) {
    ctx.fillStyle = row % 2 ? '#6f4c31' : '#80593a';
    ctx.fillRect(0, y, LOGICAL_W, 46);
    ctx.fillStyle = '#5c3f29';
    for (let x = (row % 3) * 110; x < LOGICAL_W; x += 330) ctx.fillRect(x, y, 3, 46);
  }
  // back wall with a stripe and a window band
  ctx.fillStyle = '#d9c4a3';
  ctx.fillRect(0, 0, LOGICAL_W, 96);
  ctx.fillStyle = '#b5473a';
  ctx.fillRect(0, 84, LOGICAL_W, 12);
  ctx.fillStyle = '#9fc6d6';
  for (let x = 120; x < LOGICAL_W - 100; x += 260) ctx.fillRect(x, 18, 150, 52);
  // door mat
  ctx.fillStyle = '#3d5a4a';
  ctx.fillRect(LOGICAL_W / 2 - 70, LOGICAL_H - 26, 140, 26);
  if (showDummy) {
    const d = world.state.dummy;
    const x = lerp(world.prev.x, d.x, alpha), y = lerp(world.prev.y, d.y, alpha);
    ctx.fillStyle = 'rgba(255, 240, 200, 0.85)';
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill();
  }
}
