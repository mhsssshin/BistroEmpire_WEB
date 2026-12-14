// Store asset check (T29, docs/STORE_ASSETS_PLAN.md): cover sizes from the PNG header, videos via ffprobe
// (H.264 yuv420p, 30 fps, 15–20 s, ≤ 50 MB, no audio, faststart, exact size). Prints a report (pasted into
// store_assets/listing.md) and exits 1 on any failure. FFPROBE overrides the ffprobe binary.
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const FFPROBE = process.env.FFPROBE || 'ffprobe';
const bad = [], lines = [];
const COVERS = [['cover_landscape_1920x1080.png', 1920, 1080], ['cover_portrait_800x1200.png', 800, 1200], ['cover_square_800x800.png', 800, 800]];
for (const [f, w, h] of COVERS) {
  const b = readFileSync(`store_assets/${f}`);
  const pw = b.readUInt32BE(16), ph = b.readUInt32BE(20);
  const ok = b.toString('latin1', 1, 4) === 'PNG' && pw === w && ph === h;
  if (!ok) bad.push(`${f}: ${pw}×${ph}`);
  lines.push(`${ok ? 'PASS' : 'FAIL'} ${f}: PNG ${pw}×${ph}, ${(b.length / 1024).toFixed(0)} KB`);
}
const VIDEOS = [['preview_landscape_1920x1080.mp4', 1920, 1080], ['preview_portrait_1080x1620.mp4', 1080, 1620]];
for (const [f, w, h] of VIDEOS) {
  const path = `store_assets/${f}`;
  const j = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_entries',
    'format=duration,size,format_name:stream=codec_type,codec_name,profile,width,height,pix_fmt,color_range,r_frame_rate,nb_frames', '-of', 'json', path]).toString());
  const v = j.streams.find((s) => s.codec_type === 'video'), audio = j.streams.filter((s) => s.codec_type === 'audio').length;
  const dur = Number(j.format.duration), mb = statSync(path).size / 1048576;
  const head = readFileSync(path).subarray(0, 64).toString('latin1');
  const faststart = head.indexOf('moov') >= 0 || readFileSync(path).indexOf('moov') < readFileSync(path).indexOf('mdat');
  const errs = [];
  if (v?.codec_name !== 'h264') errs.push(`codec ${v?.codec_name}`);
  if (v?.pix_fmt !== 'yuv420p') errs.push(`pix_fmt ${v?.pix_fmt}`);
  if (v?.width !== w || v?.height !== h) errs.push(`size ${v?.width}×${v?.height}`);
  if (v?.r_frame_rate !== '30/1') errs.push(`fps ${v?.r_frame_rate}`);
  if (!(dur >= 15 && dur <= 20)) errs.push(`duration ${dur}`);
  if (mb > 50) errs.push(`${mb.toFixed(1)} MB`);
  if (audio) errs.push(`${audio} audio stream(s)`);
  if (!faststart) errs.push('moov after mdat (no faststart)');
  if (errs.length) bad.push(`${f}: ${errs.join(', ')}`);
  lines.push(`${errs.length ? 'FAIL' : 'PASS'} ${f}: ${v?.codec_name} ${v?.profile} ${v?.width}×${v?.height} ${v?.pix_fmt} (${v?.color_range}) ${v?.r_frame_rate} fps, `
    + `${v?.nb_frames} frames, ${dur.toFixed(2)} s, ${mb.toFixed(2)} MB, audio streams ${audio}, faststart ${faststart ? 'yes' : 'no'}`);
}
console.log(lines.join('\n'));
if (bad.length) { console.error('FAILED: ' + bad.join('; ')); process.exit(1); }
console.log('ALL PASSED');
