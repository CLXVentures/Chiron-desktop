# Chiron — Universal Cockpit

**Live: https://clxventures.github.io/chiron-desktop/**

A single-user focus and execution cockpit for desktop. Work lives in **worlds** (life areas — PRODUCT, GROWTH, …), each holding **tasks** with a minute estimate.

The home screen is **Orbit**: worlds drift as bodies on a tilted Saturn-style ring. Clicking a world morphs the ring — every world flies into a vertical rail on the left, and that world's open tasks fan out on an upright arc to the right. Beside the fan sits the **Session Dock**, where you queue tasks into a run with an optional time budget. Going live opens a full-screen **timer** with pause-reason logging, mid-run editing, task switching, and a scored completion review.

The aesthetic is a mission console: near-black green-tinted field, monospace telemetry, HUD corner brackets, tick-marked instrument rings. Squared corners, no soft cards.

## Running locally

```bash
npm install
npm run dev      # http://localhost:5173
```

Other scripts:

```bash
npm run build    # production build → dist/
npm run preview  # serve the production build locally
```

## Stack

React 18 + Vite 6. No backend — all state persists to the browser's `localStorage` (`src/lib/storage.js`), so each browser keeps its own independent data.

## Layout

| Path | Contains |
| --- | --- |
| `src/App.jsx` | Root shell — orbit ring, world rail, task fan, morph transitions |
| `src/components/` | `Orbit`, `World`, `Live`, `Builder`, `Dock`, `Settings`, `EditableTitle` |
| `src/lib/` | `data.js` (seed worlds/tasks), `storage.js`, `format.js`, `color.js` |
| `docs/DESIGN-HANDOFF.md` | Full design spec — tokens, geometry formulas, motion timings |

Design tokens, the ring/fan layout math, and animation timings are documented in [`docs/DESIGN-HANDOFF.md`](docs/DESIGN-HANDOFF.md). The layout formulas are load-bearing — port them rather than re-deriving.

## Deployment

Every push to `main` triggers `.github/workflows/deploy.yml`, which builds the app and publishes `dist/` to GitHub Pages. Because the site is served from a subpath, `vite.config.js` sets `base: '/chiron-desktop/'`.
