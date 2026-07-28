# Handoff: Chiron — Universal Cockpit (desktop)

## Overview
Chiron is a single-user focus/execution app for desktop. Work lives in **worlds** (life areas: PRODUCT, GROWTH, …), each holding **tasks** with a minute **estimate**. The home screen is **Orbit** — worlds as bodies drifting on a tilted Saturn-style ring. Clicking a world morphs the ring: every world flies into a vertical **rail** on the left (the chosen one enlarged and lit) and that world's open tasks **fan out on an upright arc** sweeping to the right. Beside the fan is the **Session Dock**, where the user queues tasks into a run with an optional time budget. Going live opens a full-screen **timer** with pause-reason logging, mid-run editing, task switching, and a scored completion review.

There is no separate "world screen" — the fan *is* the world view. Completed and archived tasks live in the world's **Stats overlay**.

The aesthetic is a *mission console / cockpit*: near-black green-tinted field, monospace telemetry, HUD corner brackets, tick-marked instrument rings, scanline + dot-grid ambience. Squared corners, no soft cards, no decorative gradients.

## About the design files
The files in this bundle are **design references built as browser-side React (Babel-transpiled JSX, no build step, no bundler)**. They are working prototypes that show intended look, motion, and behaviour — **not production code to copy**. The task is to **recreate these designs in the target codebase's environment** (React, Vue, Electron/Tauri desktop, native) using its established patterns, state layer, and component library. If no environment exists yet, choose the framework that suits the product — this is a pointer/keyboard-driven, animation-heavy desktop single-page app; React with a real state store, or a native desktop stack, both fit.

Prototype state is in-memory with seeded demo data (`chiron-data.js`) plus a handful of `localStorage` keys. Production needs a real data layer (see **State & persistence**).

Two things are *not* final: the seeded demo content, and the Tweaks panel (a designer-only control surface — see **Tweaks**).

## Fidelity
**High-fidelity.** Colors, type, spacing, geometry formulas, and motion timings in these files are final-intent. The layout math (ring ellipse, fan radius/step, rail slot spacing, morph FLIP) is precise and load-bearing — port the formulas, don't re-derive them. Copy strings are final.

---

## Files in this bundle

| File | Contains |
| --- | --- |
| `Chiron v3.html` | **Entry point and the real style sheet.** All CSS custom properties (design tokens), theme variants (`data-bg`, `data-density`, `data-texture`, `data-frames`), global resets, every keyframe animation, script load order. Read first. |
| `chiron3-app.jsx` | Root `App3` + the whole desktop shell: `OrbitRing`, `TransitionLayer`/`MorphOrb` (orbit↔world morph), `WorldRail`, `TaskFan`, `FanCard`, `FanAddNode`, `TopBar`, `StatsOverlay`, `GhostAdd`, `FlipPanel`, geometry helpers, tweak plumbing |
| `chiron3-dock.jsx` | `SessionDock` (right-hand run queue), `OrbitSessionPill`, `StreakBadge` |
| `chiron-live.jsx` | `LiveView` — the full-screen timer, pause flow, switch-task menu, stop reasons, completion review, confetti/pop celebrations |
| `chiron-world.jsx` | Shared task machinery the fan reuses: `TaskRow`, `TaskDetailCard`, `EditTaskCard`, `NewTaskCard`, `TaskEditor`, `EstimateField`, `AdjustTime`, `TagsEditor`, `WorldDashboard`, `taskScore`, plus `TimelineSummary`, `SessionRail`, `DropSection` |
| `chiron-orbit.jsx` | Legacy orbit view; still supplies `Telemetry`, `Kbd`, `CornerReticles`, `fmtDuration`, orb-radius helpers used elsewhere. Keep as dependency; the v3 orbit is `OrbitRing` in `chiron3-app.jsx` |
| `chiron-builder.jsx` | `SessionBuilder` (guided NAME → TIME → ADD flow), `BudgetPicker`, `SbTaskPool` |
| `tweaks-panel.jsx` | Designer tweak panel shell + controls (prototype tooling, not product UI) |
| `chiron-data.js` | Seed worlds/tasks — the shape of the domain model |

Load order matters and is declared at the bottom of `Chiron v3.html`: data → tweaks → orbit → world → live → builder → dock → app.

---

## Design tokens

Defined as CSS custom properties in `Chiron v3.html` `:root`. Three background themes exist (`data-bg="deep" | "soft" | "light"`); **deep is the default and the one to build against.**

### Colors — deep (default)
| Token | Hex | Use |
| --- | --- | --- |
| `--bg-0` | `#050807` | app background |
| `--bg-1` | `#0A1410` | panels, overlays |
| `--bg-2` | `#0F1B16` | secondary fill |
| `--surface` | `#122620` | rows, tiles |
| `--surface-2` | `#18342B` | hover / selected |
| `--border-1` | `#1F3329` | hairlines |
| `--border-2` | `#2A4A3C` | stronger borders |
| `--text-0` | `#E6F4E8` | titles, primary values |
| `--text-1` | `#B8CFBE` | body |
| `--text-2` | `#6B8779` | labels |
| `--text-3` | `#3D5147` | disabled, hints |
| `--accent` | `#7FFFB8` | primary action, progress, live |
| `--accent-dim` | `#4DC993` | secondary accent |
| `--accent-glow` | `rgba(127,255,184,0.18)` | glow fills, scan sweep |
| `--warn` | `#E8C547` | near estimate |
| `--danger` | `#FF5C5C` | overrun, distraction |
| `--info` | `#5BB8FF` | fast finish, breaks |

`soft` lightens the greens (`--bg-0 #0A1A14` … `--border-2 #366659`); `light` is a full inversion onto a warm paper palette (`--bg-0 #F0EDE6`, `--text-0 #0A1410`, `--accent #1F8A5B`). If you only ship one theme, ship **deep**.

Accent is user-selectable at runtime (`applyAccent3`): options `#7FFFB8 #5BFFE6 #5BB8FF #A38FFF #F26EC9 #FF8A65 #E8C547`. Setting it rewrites `--accent`, `--accent-dim` (78% of the ink) and `--accent-glow` (alpha 0.09 / 0.18 / 0.32 for soft / normal / intense glow).

World colors (per-world identity, keys everything inside that world's fan and rail orb): same 7-hue set plus `#FF5C5C`.

### Typography
- `--font-mono`: **JetBrains Mono** 300–700 — the default body font (`--font-body`). All numerics, tabular: `font-variant-numeric: tabular-nums`, `font-feature-settings: 'tnum' 1, 'ss01' 1`.
- `--font-sans`: **Space Grotesk** 300–700.
- `--font-serif`: **Source Serif 4** (optical sizing 8–60) 300–600.
- `--font-body` is switchable at runtime between all three (`applyTypeSystem3`); mono is the default and the intended shipping choice.
- Base: 13px / 1.4, `letter-spacing: 0.01em`.
- `.label`: 10px, `letter-spacing: 0.16em`, uppercase, weight 500, `--text-2`. Sub-labels/hints drop to 8.5px with `0.18em`.
- `Telemetry` values: 11 (small) / 13 (default) / 17 (big, weight 500), `letter-spacing: 0.03em`.

### Spacing / geometry
- `--row-h` 64px, `--gap` 12px, `--radius` 4px at `comfortable` density. Density variants: `compact` 48/8, `airy` 84/18.
- **Corners are square** — `--radius: 4px` is used only on scrollbar thumbs and a few pills. Rings and orbs are circles.
- HUD corner brackets: 10×10px 1px accent L-shapes at each corner (`.hud-corner-*`); globally toggleable via `data-frames`.
- Custom scrollbars: 8px, thumb `--border-2`, transparent track; `.no-scrollbar` hides chrome in scroll regions.
- Ambient field on `body`: 1px scanlines `rgba(127,255,184,0.022)` every 3px + 48×48px dot grid `rgba(127,255,184,0.06)`. Variants: `grid` (both, default), `dots`, `lines`, `none`.
- Canvas decor: centred 600px crosshair fading at both ends, three dashed concentric rings (r 180/320/460) when a world is focused, and a 2px accent-glow line sweeping vertically (`scan`, 8s linear infinite).

### Motion
Keyframes are all in `Chiron v3.html` — reuse the names and timings.
`drift-1…6` (per-orb ambient wander, 6 unique paths), `spinSlow`, `pulseRing`, `scan`, `blink` 1.4s steps(2), `liveLine`, `cardDrop`, `overlayIn`, `panelIn`, `panelDrop`, `panelPop`, `panelSweepIn`, `pauseSlideIn`, `pauseFadeUp`, `viewIn`, `fanOpen` (whole fan opens together on world change), `rowIn`, `railItemIn`, `railSlideIn`, `dockSlideIn`, `queuePop`, `flyChip` (a chip arcs from a task's `+` into the dock, end point passed as `--fly-end`), `liveRowPulse`.
Ring progress arcs transition `stroke-dasharray 300ms cubic-bezier(0.4,0,0.2,1)`. The orbit↔world morph runs ~360ms `start → end → fade`, then cross-dissolves into the real view.
`prefers-reduced-motion: reduce` disables row/rail entrance animation and **skips the morph entirely** (`selectWorld`/`backToOrbit` jump straight to the target state).

---

## Layout geometry (port these formulas)

**Shell:** column flex — `TopBar` on top, then a row: fan canvas (`flex: 1`, `overflow: hidden`) on the left, `SessionDock` on the right (only while a world is focused). `LiveView` replaces the entire shell.

**Orbit ring** (`ringGeom`, `ringPoint`): ellipse centred at `cx = w/2`, `cy = h*0.53`, with `Rx = clamp(220, w*0.40, 560)` and `Ry = clamp(78, h*0.27, 215)` — the short vertical axis is what makes it read as a tilted ring. World *i* of *n* sits at `theta = -π/2 + (i/n)*2π`. Depth `= (sin θ + 1)/2` (0 = far back at the top, 1 = near front at the bottom) drives `scale = 0.58 + depth*0.64`, z-index `20 + depth*120`, and opacity. Orb radius `= clamp(38, sqrt(totalMins)*4.7, 74)`; each orb gets a fixed 260px layout box with content centred. Positions/scale/z are written **straight to the DOM in a rAF loop** — never re-render per frame.

**World rail:** selected orb radius 80, others 44, vertical centre-to-centre step 138px, anchored at the fan pivot. Slot *i* when *sel* is focused: `y = pivot.y + (i - sel) * 138`.

**Fan pivot:** `x = clamp(96 + 36k, w*0.16, 196)`, `y = h*0.5`, where `k = clamp01((w - 380)/320)` (0 at ≤380px canvas, 1 at ≥700px) — the whole left ensemble scales down smoothly on narrow canvases.

**Fan geometry** (`geom`): gutter `20 + 12k`; minimum tile width `208 + 24k`; desired tile `clamp(minCard, w*0.38, 400)`; arc radius `R = clamp(96 + 32k, min(h*0.54, w - pivot.x - gutter - card*1.05), 320)`; tile width capped so the focused tile's right edge never slides under the dock (`maxCardW = (w - pivot.x - R - gutter)/1.05`, ceiling always wins over the floor). Angular step `stepRad = clamp(0.32, 104/R, 0.5)`; visible cards each side `vis = maxAngle/stepRad` where `maxAngle = asin(min(0.95, max(110, h/2 - 58)/R))`; vertical spacing `max(54, R*stepRad)`. The centre tile is the arc's rightmost point and is the only expanded one.

**Fan scroll:** a float index. `posRef` is what's rendered, `targetRef` is where it's heading; a rAF loop lerps `pos += (target - pos) * 0.2` and stops under 0.0016. Wheel adds `deltaY * 0.0045` and schedules a 130ms snap-to-integer; drag sets position 1:1 (`-dy / spacing`); arrow keys step ±1 to the nearest integer. **No per-card CSS transition** — the transition is what made it feel laggy. Entering a world centres on the middle open task (`fanToMiddle`).

**Morph:** `readOrbRects` measures every orb's on-screen centre+size before the transition, `railSlot`/`ringRestPoint` compute the destinations, and `TransitionLayer` flies stand-ins between them while the real orbs are hidden; on landing the real view is revealed underneath and the stand-ins dissolve.

---

## Domain model

```
World {
  id, name (uppercase), codename, sector ("A·01"),
  color (hex),
  x, y, depth,            // legacy free-canvas placement; the ring derives position from index
  tasks: Task[]
}

Task {
  id, title, estimate,          // MINUTES — source of truth for scoring
  extraMin?,                    // minutes added mid-run via AdjustTime
  tags: string[],
  done, archived?, archivedAt?,
  spent?: sec,                  // accumulated time on an unfinished task
  actualSec?: sec, completedAt?: ms,
  padSec?: sec,
  pauses?: [{ reason, sec }],   // INTERRUPTION | DISTRACTION | BREAK | SKIP TO NEXT TASK | EDIT TASK
  subs?: [{ id, title, done, min }],
  notes?, noteOnTimer?,
  clean?, streakAt?, pts?,      // banked at completion — see scoring
  review?: { focus, quality, speed, timeAlloc?, notes? }   // 1–10 each
}

Session = Task.id[]             // ordered run queue, cross-world
```

The session is presented as a **synthetic world** (`id: '__session'`, sector `◈ SESSION`, codename `RUN QUEUE`, colored with the current accent) so the fan and rail render it with no special-casing.

---

## Scoring (desktop rules — `taskScore` in `chiron-world.jsx`, `worldScoreOf` in `chiron3-app.jsx`)

Deliberately gentler than a penalty system: **you bank the time you save; overrunning costs nothing.**

- `banked = round(max(0, (estimate + extraMin)*60 - actualSec) / 60)` → **+1 point per minute finished early**.
- **×2** on banked points while the under-time streak is ≥2 (`task.streakAt >= 2`).
- **+5 CLEAN RUN** when the task had no pauses (`task.clean`).
- Overtime: 0 points, no deduction.
- Points are **banked onto the task** (`task.pts`) at completion; `taskScore`/`worldScoreOf` reuse `pts` when present and only recompute for legacy rows. Keep this — retuning must never rewrite history.
- **Streak** = consecutive under-estimate finishes, persisted (`chiron_streak`). `StreakBadge` shows it and goes "hot" at ≥2 (that's the ×2 state).
- World score = sum of its tasks' points.

**Pause reasons** offered on pause: INTERRUPTION · DISTRACTION · BREAK · SKIP TO NEXT TASK (only when a next task exists) · EDIT TASK. Choosing DISTRACTION asks a second question: SOCIAL MEDIA · PHONE CALL OR MESSAGE · STARTED SOMETHING OUTSIDE ORGANISED WORK · DAYDREAMING · OTHER (free text). Stopping early asks: INTERRUPTED · LOW ENERGY · BLOCKED · SWITCHING TASK · OUT OF TIME · OTHER. Reason colors: DISTRACTION danger, BREAK/SCHEDULED/EDIT info, everything else warn.

**Completion review** (`QuickReview`): three 1–10 bars — FOCUS, QUALITY, SPEED — preset to 7, one button out. The longer `ReviewSliders` variant (adds TIME ALLOCATION + notes) exists for the full debrief.

---

## Screens

### 1. Orbit (home)
- **Purpose:** overview of every world, and the entry point.
- Worlds drift on the tilted ring (see geometry). Each orb is an instrument face (`OrbDecor`): thin base ring, glowing progress arc for done/total, 24 cockpit tick dashes (every 4th longer), with `OrbFace` centred inside — sector, world name, total time, done count.
- `GhostAdd` sits at the ring's core: a dashed orb that expands a name input **in place** (no modal). Its wrapper must stay `pointer-events: none` so it never blankets clicks meant for back-of-ring orbs.
- `OrbitSessionPill` appears bottom-of-canvas when a session is queued: count, remaining minutes, projected end time, title → GO LIVE.
- `TopBar` shows the editable cockpit title (default `UNIVERSAL COCKPIT`), system time (`HH:MM:SS`, UTC slice), totals (tasks / minutes / done), and the streak badge.
- Click an orb → morph into that world. Re-clicking the *already focused* world opens its Stats overlay.

### 2. World — rail + task fan
- **Purpose:** work one world's open tasks; queue them into the session.
- Worlds stack into the left rail (selected big and lit, others small labelled orbs above/below); ambient decor dims to 0.45 and blurs 2px behind the fan.
- **`FanCard`** — one upright task tile on the arc. Only the centre tile is expanded (title, estimate, tags, controls: start now, `＋` queue into session, edit, delete). Off-centre tiles are compact and fade out past `vis` steps. Tiles are drag-reorderable within the world's open list (`reorderTask` reorders only open tasks; done/archived stay after them). `FanAddNode` is the `+` slot at the end; `SessionTailNode` is a static "add tasks" nudge at the end of a session run.
- Expanding a tile grows a `FlipPanel` from the tile's rect and shrinks it back on close (FLIP, 360ms).
- Persistent hint at the canvas bottom: `DRAG A TILE TO REORDER · TAP ＋ TO QUEUE IT INTO THE SESSION →`.
- **Keyboard:** ↓/→ next card, ↑/← previous, Escape back to orbit (overlays handle their own Escape; typing in an input is ignored).
- **`StatsOverlay`** (top-bar button or re-click the focused world): world dashboard + `CompletedList` (per-task bar scaled to the largest estimate) + `ArchivedList` with restore/delete. Escape closes.

### 3. Session Dock (right rail, world view only)
- **Purpose:** the one place a session gets built.
- Editable session title, `BudgetPicker` time budget (presets, savable, persisted; over-budget queues flag in the top bar), ordered queue with drag-reorder and remove, total remaining minutes, projected end clock, last-session summary, CLEAR, and the primary **GO LIVE**.
- Adding a task from a fan tile flies a chip into the dock (`flyChip`) and pops the count (`queuePop`).
- `SessionBuilder` (`chiron-builder.jsx`) is the fuller guided flow — NAME → TIME → ADD, with a searchable cross-world task pool and per-world filter pills, `＋ALL` to drop a whole world in.

### 4. Live (full screen)
- **Purpose:** run the queue (or a single task started with "start now").
- The live queue is **snapshotted at mount** — completing a task removes it from the app session, so recomputing would shift the index.
- Big ring + clock (`fmtClock`; overrun shows a `+` prefix), task title, world colour throughout, notes if flagged, next-up preview, streak badge.
- Controls: complete · pause (→ reason list) · switch task (`SwitchTaskMenu`: next tasks with remaining time, exit to list, exit to orbit) · adjust time mid-run (`AdjustTime` — +5/+15/+25, patches the running clock and accumulates `extraMin`) · edit task mid-run · stop (→ stop-reason picker).
- Completion: points breakdown chips (banked / ×2 streak / +5 clean), `QuickReview`, then next task or session end. Celebrations are canvas-drawn and self-cleaning: `firePop` (~0.8s core flash + spark ring, world colour) per task, `fireConfetti` (world palette) on session end. Both respect reduced motion.
- Session end logs a record into `sessionLog` (last 30 kept).

---

## Tweaks (prototype-only)
`ChironTweaks3` exposes a designer panel: background (deep/soft/light), orbit motion (drift/static/parallax), ambient texture (grid/dots/lines/none), accent colour, glow (soft/normal/intense), frame brackets on/off, type system (mono/sans/serif). Applied by writing `data-*` attributes on `<html>` plus custom-property overrides.

**Do not ship this panel.** Decide which of these become real user preferences (accent colour and background theme are the plausible candidates) and drop the rest — the defaults in `TWEAK_DEFAULTS_3` are the intended design: `deep`, `comfortable`, `drift`, `mono`, `#7FFFB8`, `normal` glow, `grid`, frames on.

---

## State & persistence
`App3` state: `worlds`, `focusId` (`null` = orbit, world id, or `'__session'`), `statsOpen`, `trans`/`landed` (morph), `scroll`, `canvasSize`, `session`, `inLive`/`liveSession`/`liveMode`, `sessionTitle`, `sessionBudget`, `cockpitTitle`, `streak`, `sessionLog`.

Persisted today (`localStorage`): `chiron_cockpit_title`, `chiron_session_title`, `chiron_session_budget`, `chiron_streak`, `chiron_session_log` (30 most recent), plus saved budget presets.

Production needs:
- Real persistence for worlds, tasks, banked points, streak, and session history.
- The timer must survive backgrounding and app restart: store the run's start timestamp plus accumulated pause seconds, not a tick counter.
- Canvas measurement: the canvas node is held in **state** (not just a ref) so the ResizeObserver rebinds when it remounts (it unmounts while Live is open), and **zero sizes are ignored** — a 0×0 measurement mid-detach collapses the pivot and glitches the whole fan. Whatever the target framework, preserve that guard.

## Accessibility
Focus-visible outline 1px accent, 2px offset. Overlays trap Escape. Toggles use `role="switch"` + `aria-checked`. Decorative layers (`CornerReticles`, scan line, confetti canvases) are `aria-hidden`. The fan is keyboard-navigable (arrows + Escape); make sure every pointer-only affordance in the dock (drag-reorder) has a keyboard equivalent — the prototype does not.

## Assets
None external. Fonts: JetBrains Mono, Space Grotesk, Source Serif 4 (Google Fonts) — self-host in production. All icons and instrument graphics are inline SVG or CSS; celebrations are `<canvas>`. No raster images.
