// Title wordmark (T26): "Bistro Empire" in a chunky two-tone logotype over a ribbon with "Street to Skyline". Drawn in
// code so it stays sharp at any size; the pause menu shows it, and the cover script (T29) reuses drawWordmark.
// Covers and the preview-video intro pass `{ tagline: false }`: CrazyGames allows the title only there.
// The name is a brand, not a translated string: both locales show the same wordmark (the tagline is translated).
import { t } from '../data/locales';
import { FONT, rr } from './venueArt';

/** Draw the wordmark centred at (cx, cy) for a logo `width` px wide (height ≈ 0.42 × width). */
export function drawWordmark(c: CanvasRenderingContext2D, cx: number, cy: number, width: number, opts: { tagline?: boolean } = {}): void {
  const u = width / 400;   // design units: 400 × 168
  c.save();
  c.translate(cx, cy); c.scale(u, u);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  // two lines of the name with a thick dark outline, a gold face and a warm drop
  const lines: [string, number, number][] = [['BISTRO', -26, 80], ['EMPIRE', 48, 92]];
  for (const [text, y, size] of lines) {
    c.font = `900 ${size}px ${FONT}`;
    c.lineJoin = 'round';
    c.fillStyle = '#5a2a12'; c.fillText(text, 0, y + 6);
    c.strokeStyle = '#3b1d0c'; c.lineWidth = 12; c.strokeText(text, 0, y);
    const g = c.createLinearGradient(0, y - size * 0.8, 0, y);
    g.addColorStop(0, '#fff2b8'); g.addColorStop(0.45, '#ffd23f'); g.addColorStop(1, '#f28c28');
    c.fillStyle = g; c.fillText(text, 0, y);
  }
  // ribbon with the tagline (store covers and the video intro take the title alone)
  if (opts.tagline === false) { drawHat(c); c.restore(); return; }
  const ry = 64;
  c.fillStyle = '#8c1d2a';
  c.beginPath(); c.moveTo(-170, ry + 4); c.lineTo(-150, ry + 4); c.lineTo(-150, ry + 34); c.lineTo(-170, ry + 34); c.lineTo(-160, ry + 19); c.fill();
  c.beginPath(); c.moveTo(170, ry + 4); c.lineTo(150, ry + 4); c.lineTo(150, ry + 34); c.lineTo(170, ry + 34); c.lineTo(160, ry + 19); c.fill();
  c.fillStyle = '#d7263d'; rr(c, -152, ry, 304, 32, 6); c.fill();
  c.fillStyle = '#fff4dc';
  c.font = `800 24px ${FONT}`; c.textBaseline = 'middle';
  c.fillText(t('title.tagline'), 0, ry + 17, 290);
  drawHat(c);
  c.restore();
}

/** A little chef hat crowning the logo (design units). */
function drawHat(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#ffffff'; c.strokeStyle = '#3b1d0c'; c.lineWidth = 4;
  c.beginPath(); c.arc(-14, -122, 13, 0, Math.PI * 2); c.arc(14, -122, 13, 0, Math.PI * 2); c.arc(0, -130, 14, 0, Math.PI * 2);
  c.stroke(); c.fill();
  rr(c, -20, -120, 40, 18, 4); c.stroke(); c.fill();
}

/**
 * Paint the wordmark into a DOM canvas. CSS sizes the element (`.wordmark`, scales with the UI); the backing store is
 * 640 × 384, enough for the largest UI scale at DPR 2 without blur.
 */
export function paintWordmark(cv: HTMLCanvasElement): void {
  cv.width = 640; cv.height = 384;
  const c = cv.getContext('2d');
  if (!c) return;
  c.clearRect(0, 0, cv.width, cv.height);
  drawWordmark(c, 320, 222, 540);
}
