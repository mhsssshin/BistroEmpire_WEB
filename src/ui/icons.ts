// v1.1 UI: one inline-SVG icon set for the HUD, the dock and the panel headers. Emoji and symbol glyphs (⬆ ☺ 🂠 ⌂)
// render differently on every OS and blur at small sizes; these are crisp at any DPR and take colour from CSS
// (`currentColor` for strokes, `--ic-fill` for the main fill and `--ic-acc` for accents).
const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true" class="ic">${body}</svg>`;
const S = 'stroke="#2b160a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';

export const ICONS = {
  upgrades: svg(`<path d="M24 5 41 22H31v12H17V22H7z" fill="#7be06a" ${S}/><path d="M17 39h14v5H17z" fill="#4fbf45" ${S}/>`
    + '<path d="M24 11 34 21" stroke="#e6ffe0" stroke-width="3" stroke-linecap="round" opacity=".8"/>'),
  staff: svg(`<path d="M13 22c-5 0-7-4-7-7 0-4 3-7 7-7 1-3 5-5 9-4 2-2 6-2 8 0 4-1 8 1 9 4 4 0 7 3 7 7 0 3-2 7-7 7z" fill="#fff" ${S}/>`
    + `<path d="M13 22h22v9H13z" fill="#ffe1b8" ${S}/><path d="M11 31h26v6a4 4 0 0 1-4 4H15a4 4 0 0 1-4-4z" fill="#ff6b5a" ${S}/>`),
  cards: svg(`<rect x="6" y="11" width="22" height="30" rx="4" transform="rotate(-14 17 26)" fill="#6fb7ff" ${S}/>`
    + `<rect x="20" y="8" width="22" height="30" rx="4" transform="rotate(10 31 23)" fill="#c38bff" ${S}/>`
    + '<path d="m31 16 2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="#ffe066" transform="rotate(10 31 23)"/>'),
  boost: svg(`<path d="M27 3 9 27h13l-3 18 20-27H26z" fill="#ffd23f" ${S}/><path d="M24 9 15 23" stroke="#fff6c2" stroke-width="3" stroke-linecap="round"/>`),
  venues: svg(`<path d="M8 20h32v22H8z" fill="#fff4dc" ${S}/><path d="M5 12 9 5h30l4 7v4a5 5 0 0 1-9.5 2 5 5 0 0 1-9.5 0 5 5 0 0 1-9.5 0A5 5 0 0 1 5 16z" fill="#ff6b5a" ${S}/>`
    + `<path d="M14 5v11M24 5v11M34 5v11" stroke="#fff" stroke-width="3"/><path d="M19 30h10v12H19z" fill="#7fc8ff" ${S}/>`),
  missions: svg(`<rect x="9" y="7" width="30" height="36" rx="5" fill="#fff4dc" ${S}/><path d="M17 4h14v8H17z" fill="#ffb347" ${S}/>`
    + '<path d="m15 22 3 3 5-6M15 33l3 3 5-6" fill="none" stroke="#3fa34d" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M27 23h6M27 34h6" stroke="#2b160a" stroke-width="3" stroke-linecap="round"/>'),
  soundOn: svg(`<path d="M7 18h8l10-8v28l-10-8H7z" fill="#fff" ${S}/><path d="M31 17a9 9 0 0 1 0 14M36 12a16 16 0 0 1 0 24" fill="none" ${S} stroke="#fff"/>`),
  soundOff: svg(`<path d="M7 18h8l10-8v28l-10-8H7z" fill="#fff" ${S}/><path d="m31 19 10 10m0-10L31 29" fill="none" stroke="#ff7a6a" stroke-width="4" stroke-linecap="round"/>`),
  pause: svg(`<rect x="12" y="9" width="9" height="30" rx="3" fill="#fff" ${S}/><rect x="27" y="9" width="9" height="30" rx="3" fill="#fff" ${S}/>`),
  investor: svg(`<rect x="5" y="15" width="38" height="26" rx="5" fill="#b5713a" ${S}/><path d="M17 15v-4a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4" fill="none" ${S}/>`
    + `<path d="M5 25h38" ${S}/><rect x="20" y="21" width="8" height="8" rx="2" fill="#ffd23f" ${S}/>`),
  coin: svg('<circle cx="24" cy="24" r="19" fill="#ffc53d" stroke="#a8620a" stroke-width="3"/><circle cx="24" cy="24" r="13" fill="#ffdb6e" stroke="#e09a1c" stroke-width="2"/>'
    + '<path d="M24 15v18M28.5 18.5c-1-1.5-2.6-2-4.5-2-2.6 0-4.4 1.3-4.4 3.3 0 4.6 9 2.3 9 7 0 2-1.9 3.4-4.6 3.4-2 0-3.8-.7-4.8-2.2" fill="none" stroke="#a8620a" stroke-width="2.6" stroke-linecap="round"/>'),
  gem: svg('<path d="M14 8h20l9 11-19 22L5 19z" fill="#4fc3f7" stroke="#14608a" stroke-width="3" stroke-linejoin="round"/>'
    + '<path d="M5 19h38M14 8l4 11 6 22 6-22 4-11" fill="none" stroke="#14608a" stroke-width="2" stroke-linejoin="round"/><path d="M14 8l4 11H5z" fill="#b3ecff"/>'),
  star: svg('<path d="m24 4 6 12.6 13.8 1.8-10.1 9.6 2.5 13.7L24 35l-12.2 6.7 2.5-13.7L4.2 18.4 18 16.6z" fill="currentColor" stroke="#7a4a08" stroke-width="3" stroke-linejoin="round"/>'),
} as const;

export type IconId = keyof typeof ICONS;
