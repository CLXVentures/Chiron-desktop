// Two-shade world-color system ─────────────────────────────────────────
// Every world has ONE stored hue (world.color = the BRIGHT shade), used for
// fills, glows, highlights, progress bars and status dots. From that hue we
// derive a DARK COMPANION — same hue, deep + saturated, legible on the light
// background — used for everything that must be READ (text, timers, world
// names, values, button labels). The dark companion is ONLY swapped in for
// light mode; dark mode keeps using the bright shade as before.

function hexToRgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  const d = max - min;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const to = (v) => ('0' + Math.round((v + m) * 255).toString(16)).slice(-2);
  return '#' + to(r) + to(g) + to(b);
}

const darkCompanionCache = {};
// Deep, legible-on-light version of any hue. Tuned to a fixed low lightness
// so even the bright green/yellow read clearly as text on the light bg.
export function chironDarkCompanion(hex) {
  if (!hex || typeof hex !== 'string' || hex[0] !== '#') return hex;
  if (darkCompanionCache[hex]) return darkCompanionCache[hex];
  const [h, s] = rgbToHsl.apply(null, hexToRgb(hex));
  const out = hslToHex(h, Math.min(0.92, Math.max(0.5, s)), 0.32);
  darkCompanionCache[hex] = out;
  return out;
}

// Auto-assign a NEW world a distinct BRIGHT hue, spaced from existing worlds
// via golden-angle rotation so it scales to any number of worlds. The dark
// companion is then derived from this on demand by chironDarkCompanion.
export function chironBrightHue(existingColors) {
  const used = [];
  (existingColors || []).forEach((c) => {
    try { used.push(rgbToHsl.apply(null, hexToRgb(c))[0]); } catch (e) {}
  });
  if (used.length === 0) return hslToHex(Math.random() * 360, 0.85, 0.72);
  const GOLD = 137.508;
  let best = 0, bestDist = -1;
  for (let i = 0; i < 48; i++) {
    const h = (used[used.length - 1] + (i + 1) * GOLD) % 360;
    let d = 360;
    for (const u of used) {
      const dd = Math.abs(((h - u + 540) % 360) - 180);
      if (dd < d) d = dd;
    }
    if (d > bestDist) { bestDist = d; best = h; }
  }
  return hslToHex(best, 0.85, 0.72);
}

// Light-mode flag — set imperatively by App during render (before its
// children render) so accent-derived colors never lag a theme toggle by a
// frame. Mirrors the original prototype's window.CHIRON_LIGHT mutable global.
export let CHIRON_LIGHT = false;
export function setChironLight(v) {
  CHIRON_LIGHT = !!v;
}

// Text / value / label ink: dark companion in light mode, bright otherwise.
export function inkOf(color) {
  return CHIRON_LIGHT ? chironDarkCompanion(color) : color;
}
// Label color for a BRIGHT-filled button: dark companion in light mode
// (legible on the bright fill), the dark base bg in dark mode (as before).
export function btnInkOf(color) {
  return CHIRON_LIGHT ? chironDarkCompanion(color) : 'var(--bg-0)';
}

export function hexToRgbArr(hex) {
  return hexToRgb(hex);
}
