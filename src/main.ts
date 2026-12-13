// Bistro Empire — boot (T01 scaffold): draws the blank venue background only. The real boot sequence lands in T02/T03.
import './style.css';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const frame = document.getElementById('frame') as HTMLDivElement;
function fit(): void {
  const w = Math.min(innerWidth, (innerHeight * 16) / 9), h = (w * 9) / 16;
  frame.style.width = `${w}px`; frame.style.height = `${h}px`;
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  canvas.width = Math.round(w); canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d');
  if (ctx) { ctx.fillStyle = '#3b2a1e'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
}
addEventListener('resize', fit);
fit();
