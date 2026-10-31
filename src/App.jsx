// Root shell: "Fan" Chiron. Click a world orb in Orbit -> the worlds rack up
// into a left SIDEBAR (the chosen one enlarged + lit) and its OPEN tasks fan
// out on an upright arc that sweeps to the right. The fan scrolls with an
// rAF-eased value (wheel / drag / arrows) so it glides at 60fps. Switch worlds
// from the sidebar; the back button (sidebar or top bar) zooms out to Orbit.
// Completed + archived tasks live in the world's STATS panel (top-bar button).

import React, { useState as useS, useEffect as useE, useMemo as useM, useRef as useR, useCallback as useCb } from 'react';
import ReactDOM from 'react-dom';
import { inkOf, chironDarkCompanion, chironBrightHue, setChironLight } from './lib/color.js';
import { fmtDuration, fmtClock, endClock } from './lib/format.js';
import {
  loadWorlds, saveWorlds, loadSession, saveSession, loadStreak, saveStreak,
  loadSessionLog, saveSessionLog, loadCockpitTitle, saveCockpitTitle,
  loadSessionTitle, saveSessionTitle, loadSessionBudget, saveSessionBudget,
  loadBudgetPresets, saveBudgetPresets, loadSettings, saveSettings,
  loadLiveRun, saveLiveRun, clearLiveRun,
} from './lib/storage.js';
import { Telemetry } from './components/Orbit.jsx';
import { TaskEditor, EditTaskCard, WorldDashboard, EditableWorldName, TaskRow, taskScore, flyToRail } from './components/World.jsx';
import { LiveView } from './components/Live.jsx';
import { SessionDock, OrbitSessionPill, StreakBadge } from './components/Dock.jsx';
import { BudgetPicker } from './components/Builder.jsx';
import { EditableTitle } from './components/EditableTitle.jsx';
import { Settings } from './components/Settings.jsx';

/* anchor the fan pivot here (fraction of the fan-canvas region) — near the left
   edge now that worlds live in the sidebar, so cards sweep out to the right */
const FAN_ANCHOR = { x: 0.14, y: 0.5 };
const FOCUS_R = 92;          // focused-orb radius (px) — legacy
const FAN_STEP = 15.5;       // degrees between fan cards
const FAN_VIS = 3.3;         // how many cards each side of centre stay visible

/* ── Saturn-style orbit ring geometry (shared by OrbitRing + the morph) ── */
const RAIL_SEL_R = 80;       // matches WorldRail's selected-orb radius → morph target size
const RAIL_SML_R = 44;       // WorldRail's non-selected orb radius
const RAIL_STEP = 138;       // WorldRail's vertical centre-to-centre slot spacing
const ORB_BOX = 260;         // fixed layout box per ring orb (content centred inside)
function prefersReducedMotion() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}
/* Digital H:MM readout, e.g. 80 → "1:20", 5 → "0:05". */
function fmtDigital(mins) {
  const m = Math.max(0, Math.round(mins));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
/* HH:MM:SS readout, e.g. 4805s → "01:20:05". */
function fmtHMS(totalSec) {
  let s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
/* Time LEFT for a world = remaining minutes across its open tasks (estimate − spent). */
function worldRemainMins(world) {
  return world.tasks.reduce((s, t) => (t.done || t.archived) ? s : s + Math.max(0, t.estimate - Math.round((t.spent || 0) / 60)), 0);
}
/* Time LEFT in seconds = remaining seconds across open tasks (estimate×60 − spent-seconds). */
function worldRemainSecs(world) {
  return world.tasks.reduce((s, t) => (t.done || t.archived) ? s : s + Math.max(0, t.estimate * 60 - (t.spent || 0)), 0);
}
function ringGeom(cw, ch) {
  return {
    cx: cw * 0.5,
    cy: ch * 0.53,
    Rx: Math.max(220, Math.min(cw * 0.40, 560)),   // wide axis
    Ry: Math.max(78, Math.min(ch * 0.27, 215)),    // short axis → tilted-ellipse / ring look
  };
}
function ringTheta0(i, n) { return -Math.PI / 2 + (n ? (i / n) * Math.PI * 2 : 0); }
function ringPoint(theta, g) {
  const x = g.cx + g.Rx * Math.cos(theta);
  const y = g.cy + g.Ry * Math.sin(theta);
  const depth = (Math.sin(theta) + 1) / 2;   // 0 = far back (top of ring), 1 = near front (bottom)
  const scale = 0.58 + depth * 0.64;         // front bodies bigger, back bodies smaller
  return { x, y, depth, scale, z: 20 + Math.round(depth * 120) };
}
function orbRingR(mins) {
  const s = Math.sqrt(mins) * 4.7;
  return Math.max(38, Math.min(74, s));
}

// Real user preferences (accent + background theme) are the two design-token
// controls promoted from the prototype's designer Tweaks panel; everything
// else that panel exposed ships fixed at its intended default (comfortable
// density, drift motion, grid texture, frame brackets on, mono type, normal
// glow) — see Settings.jsx.
const ACCENT_OPTIONS_3 = ['#7FFFB8', '#5BFFE6', '#5BB8FF', '#A38FFF', '#F26EC9', '#FF8A65', '#E8C547'];
function hexToRgb3(h) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map(c => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function applyAccent3(hex, light) {
  const root = document.documentElement;
  const [r, g, b] = hexToRgb3(hex);
  const ink = light ? chironDarkCompanion(hex) : hex;
  const [ir, ig, ib] = hexToRgb3(ink);
  const dim = `rgb(${Math.round(ir * 0.78)},${Math.round(ig * 0.78)},${Math.round(ib * 0.78)})`;
  root.style.setProperty('--accent', ink);
  root.style.setProperty('--accent-dim', dim);
  root.style.setProperty('--accent-glow', `rgba(${r},${g},${b},0.18)`);
}

/* ── orb radius (orbit level) ── */
function orbR3(mins) {
  const min = 52, max = 116;
  const scaled = Math.sqrt(mins) * 6.4;
  return Math.max(min, Math.min(max, scaled));
}

/* World score = sum of its tasks' points. Reuses taskScore (World.jsx) rather
   than re-deriving the rule here, so the ×2 streak multiplier and +5 clean-run
   bonus can't silently drift out of sync with the per-task score shown on
   every task row. */
function worldScoreOf(world) {
  return world.tasks.reduce((s, t) => {
    if (!t.done) return s;
    const sc = taskScore(t);
    return s + (sc ? sc.pts : 0);
  }, 0);
}

/* ─────────── OrbDecor — shared orb instrument face (ring + arc + ticks) ─────────── */
function OrbDecor({ world, pct = 0, size, active = true, ctx = '', tickDepth = { long: 9, short: 6 } }) {
  const r = size / 2;
  const circ = 2 * Math.PI * (r - 2);
  const gid = `od3-${ctx}-${world.id}`;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <defs>
        <radialGradient id={gid} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={world.color} stopOpacity="0.18" />
          <stop offset="65%" stopColor={world.color} stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={r} cy={r} r={r - 4} fill={`url(#${gid})`} />
      <circle cx={r} cy={r} r={r - 2} fill="none" stroke={world.color} strokeOpacity={active ? 0.6 : 0.32} strokeWidth="1" />
      <circle cx={r} cy={r} r={r - 2} fill="none" stroke={world.color} strokeWidth="2" strokeLinecap="butt"
        strokeDasharray={`${circ * pct} ${circ}`} transform={`rotate(-90 ${r} ${r})`}
        style={{ filter: active ? `drop-shadow(0 0 6px ${world.color}88)` : 'none' }} />
      {Array.from({ length: 24 }).map((_, i) => {
        const a = (i / 24) * Math.PI * 2;
        const inner = i % 4 === 0 ? r - tickDepth.long : r - tickDepth.short;
        return <line key={i} x1={r + Math.cos(a) * inner} y1={r + Math.sin(a) * inner}
          x2={r + Math.cos(a) * (r - 2)} y2={r + Math.sin(a) * (r - 2)}
          stroke={world.color} strokeOpacity={i % 4 === 0 ? 0.5 : 0.18} strokeWidth="1" />;
      })}
    </svg>
  );
}

/* ─────────── OrbFace — the centred sector/name/time label shared by every orb shell ─────────── */
function OrbFace({ world, totalMins, doneCount, big }) {
  return (
    <React.Fragment>
      <div className="label" style={{ color: inkOf(world.color), opacity: 0.9, marginBottom: 3, fontSize: big ? 9 : 8.5 }}>{world.sector}</div>
      <div style={{ fontSize: big ? 17 : 13, fontWeight: 600, color: 'var(--text-0)', letterSpacing: '0.06em' }}>{world.name}</div>
      <div className="num" style={{ fontSize: big ? 20 : 15, fontWeight: 300, color: inkOf(world.color), lineHeight: 1, margin: '6px 0 4px' }}>{fmtHMS(worldRemainSecs(world))}</div>
      <div className="label" style={{ fontSize: 8.5 }}>{world.tasks.length} TSK · {doneCount}/{world.tasks.length}</div>
    </React.Fragment>
  );
}

/* ─────────── OrbitRing — worlds sitting on a 3D satin ring, drifting around it ───────────
   The ring is a tilted ellipse (Rx ≫ Ry). Each world rides an angle on it; bodies at
   the front (bottom) read larger + in front, bodies at the back (top) shrink + recede +
   soften. Positions/scale/z/opacity are written straight to the DOM in an rAF loop so the
   orbital drift stays at 60fps without re-rendering the whole app. */
function OrbitRing({ worlds, canvasSize, motion, onSelect, hideId, hideAll, frozen }) {
  const refs = useR([]);
  const rafRef = useR(null);
  const angleRef = useR(0);
  const cw = canvasSize.w, ch = canvasSize.h;

  const layoutAll = useCb((ts) => {
    const g = ringGeom(cw, ch);
    for (let i = 0; i < worlds.length; i++) {
      const el = refs.current[i];
      if (!el) continue;
      const w = worlds[i];
      // while a morph is in flight we pin to the base layout (angle 0, no bob) so the
      // stand-in orbs land on these EXACT seats — the cross-dissolve is then seamless.
      const theta = ringTheta0(i, worlds.length) + (motion === 'drift' && !frozen ? angleRef.current : 0);
      const p = ringPoint(theta, g);
      const hidden = hideAll || w.id === hideId;
      el.style.transform = `translate(${(p.x - ORB_BOX / 2).toFixed(2)}px, ${(p.y - ORB_BOX / 2).toFixed(2)}px) scale(${p.scale.toFixed(4)})`;
      el.style.zIndex = String(p.z);
      el.style.opacity = hidden ? '0' : (0.5 + p.depth * 0.5).toFixed(3);
      el.style.visibility = hidden ? 'hidden' : 'visible';
      el.style.filter = 'none';
    }
  }, [worlds, cw, ch, motion, hideId, hideAll, frozen]);

  // run before paint so orbs never flash at the origin
  React.useLayoutEffect(() => { layoutAll(performance.now()); }, [layoutAll]);

  useE(() => {
    if (motion !== 'drift') { layoutAll(performance.now()); return; }
    let last = performance.now();
    const tick = (ts) => {
      const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
      if (!frozen) angleRef.current += dt * 0.05;   // slow orbital travel; paused during a morph
      layoutAll(ts);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [motion, frozen, layoutAll]);

  const g = ringGeom(cw, ch);
  return (
    <React.Fragment>
      {/* faint ground glow pooled under the ring */}
      <div style={{
        position: 'absolute', left: g.cx, top: g.cy, width: g.Rx * 2.1, height: g.Ry * 2.6,
        transform: 'translate(-50%, -50%)', borderRadius: '50%', pointerEvents: 'none', zIndex: 4,
        background: 'radial-gradient(ellipse at center, var(--accent-glow) 0%, transparent 66%)', opacity: 0,
      }} />
      {/* the satin ring band — sheen gradient gives the 3D sheen */}
      <svg width={cw} height={ch} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 5, opacity: 0 }}>
        <defs>
          <linearGradient id="ringSheen3" x1="0%" y1="0%" x2="100%" y2="20%">
            <stop offset="0%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.05 }} />
            <stop offset="26%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.6 }} />
            <stop offset="50%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.12 }} />
            <stop offset="74%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.55 }} />
            <stop offset="100%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.05 }} />
          </linearGradient>
        </defs>
        <ellipse cx={g.cx} cy={g.cy} rx={g.Rx + 16} ry={g.Ry + 8} fill="none" style={{ stroke: 'var(--accent)' }} strokeOpacity="0.10" strokeWidth="1" />
        <ellipse cx={g.cx} cy={g.cy} rx={g.Rx} ry={g.Ry} fill="none" stroke="url(#ringSheen3)" strokeWidth="2.5" />
        <ellipse cx={g.cx} cy={g.cy} rx={g.Rx - 16} ry={g.Ry - 8} fill="none" style={{ stroke: 'var(--accent)' }} strokeOpacity="0.10" strokeWidth="1" />
      </svg>

      {/* the worlds, riding the ring */}
      {worlds.map((w, i) => {
        const mins = w.tasks.reduce((s, tk) => s + tk.estimate, 0);
        const doneCount = w.tasks.filter(tk => tk.done).length;
        const pct = w.tasks.length ? doneCount / w.tasks.length : 0;
        const D = orbRingR(mins) * 2;
        return (
          <div key={w.id} ref={el => { refs.current[i] = el; }}
            style={{ position: 'absolute', left: 0, top: 0, width: ORB_BOX, height: ORB_BOX, transformOrigin: 'center', pointerEvents: 'none', willChange: 'transform' }}>
            <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: D + 56, height: D + 56, borderRadius: '50%', background: `radial-gradient(circle, ${w.color}22 0%, transparent 62%)`, pointerEvents: 'none' }} />
            <div role="button" tabIndex={0} data-orb-id={w.id}
              onClick={(e) => { e.stopPropagation(); onSelect(w.id, e); }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(w.id, e); } }}
              title={`Enter ${w.name}`}
              style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: D, height: D, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 8, cursor: 'pointer', pointerEvents: 'auto' }}>
              <OrbDecor world={w} pct={pct} size={D} ctx="ring" />
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none' }}>
                <OrbFace world={w} totalMins={mins} doneCount={doneCount} big={D > 120} />
              </div>
            </div>
          </div>
        );
      })}
    </React.Fragment>
  );
}

/* ─────────── TransitionOrb — the shared-element morph between orbit and world ───────────
   Reuses the SAME orb icons (OrbDecor + OrbFace). On entry EVERY world slides + scales
   from its ring seat into its world-view slot — the chosen one swelling to the rail pivot,
   the rest settling into the stacked rail — and the reverse on leaving. The orbit's real
   orbs are hidden while these stand in, and the world view takes over once they land. */
function MorphOrb({ world, from, to, phase, big }) {
  const totalMins = world.tasks.reduce((s, t) => s + t.estimate, 0);
  const doneCount = world.tasks.filter(t => t.done).length;
  const pct = world.tasks.length ? doneCount / world.tasks.length : 0;
  const size = to.size;
  const scaleStart = from.size / to.size;
  const cur = phase === 'start'
    ? { x: from.x, y: from.y, s: scaleStart }
    : { x: to.x, y: to.y, s: 1 };
  return (
    <div style={{
      position: 'absolute', left: 0, top: 0, width: size, height: size,
      transformOrigin: 'center',
      transform: `translate(${cur.x - size / 2}px, ${cur.y - size / 2}px) scale(${cur.s})`,
      transition: 'transform 560ms cubic-bezier(0.5,0,0.18,1)',
      zIndex: big ? 230 : 215, pointerEvents: 'none',
    }}>
      <div style={{ position: 'absolute', inset: -30, borderRadius: '50%', background: `radial-gradient(circle, ${world.color}33 0%, transparent 62%)`, pointerEvents: 'none' }} />
      <OrbDecor world={world} pct={pct} size={size} ctx="trans" active />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 10, pointerEvents: 'none' }}>
        <OrbFace world={world} totalMins={totalMins} doneCount={doneCount} big={big} />
      </div>
    </div>
  );
}

function TransitionLayer({ items, worlds, selectedId, onLand, onDone }) {
  const [phase, setPhase] = useS('start');   // start → end (move) → fade (dissolve into real view)
  useE(() => {
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPhase('end')));
    // once the orbs have settled on their marks, reveal the real view UNDER the
    // stand-ins, then dissolve the stand-ins out — no hard swap, so no flicker.
    const land = setTimeout(() => { onLand && onLand(); setPhase('fade'); }, 580);
    const done = setTimeout(() => { onDone && onDone(); }, 580 + 260);
    return () => { cancelAnimationFrame(raf); clearTimeout(land); clearTimeout(done); };
  }, []);
  return (
    <div style={{
      position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 215,
      opacity: phase === 'fade' ? 0 : 1,
      transition: 'opacity 240ms ease',
    }}>
      {items.map(it => {
        const w = worlds.find(x => x.id === it.worldId);
        if (!w) return null;
        return <MorphOrb key={it.worldId} world={w} from={it.from} to={it.to}
          phase={phase === 'start' ? 'start' : 'end'} big={it.worldId === selectedId} />;
      })}
    </div>
  );
}

/* ─────────── CanvasOrb — a world as a drifting body; glides to anchor when focused ─────────── */
function CanvasOrb({ world, totalMins, doneCount, onSelect, motion, idx, focused, dimmed, anchor }) {
  const baseR = orbR3(totalMins);
  const r = focused ? FOCUS_R : baseR;
  const driftKey = `drift-${(idx % 6) + 1}`;
  const pct = world.tasks.length ? doneCount / world.tasks.length : 0;
  const motionStyle = (motion === 'drift' && !focused && !dimmed)
    ? { animation: `${driftKey} ${15 + idx * 1.7}s ease-in-out infinite` }
    : { animation: 'none' };

  const left = focused ? anchor.x * 100 : world.x * 100;
  const top = focused ? anchor.y * 100 : world.y * 100;

  return (
    <div
      role="button" tabIndex={0}
      data-orb-id={world.id}
      onClick={(e) => { e.stopPropagation(); onSelect(world.id, e); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(world.id, e); } }}
      style={{
        position: 'absolute', left: `${left}%`, top: `${top}%`,
        transform: 'translate(-50%, -50%)', width: r * 2 + 70, height: r * 2 + 70,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', zIndex: focused ? 30 : (dimmed ? 10 : Math.round(world.depth * 100)),
        opacity: dimmed ? 0.34 : 1,
        filter: dimmed ? 'blur(4px) saturate(0.7)' : 'none',
        transition: 'left 520ms cubic-bezier(0.4,0,0.2,1), top 520ms cubic-bezier(0.4,0,0.2,1), opacity 360ms ease, filter 360ms ease',
        pointerEvents: 'auto',
      }}
      title={dimmed ? `Switch to ${world.name}` : undefined}
    >
      {/* pulse ring on the focused orb */}
      {focused && (
        <span style={{
          position: 'absolute', width: r * 2 + 8, height: r * 2 + 8, borderRadius: '50%',
          border: `1px solid ${world.color}`, opacity: 0.6,
          animation: 'pulseRing 2.6s ease-out infinite', pointerEvents: 'none',
        }} />
      )}
      <div className="orb-anim" style={{ position: 'relative', width: r * 2, height: r * 2, transition: 'width 460ms cubic-bezier(0.4,0,0.2,1), height 460ms cubic-bezier(0.4,0,0.2,1)', ...motionStyle }}>
        <div style={{
          position: 'absolute', inset: -28, borderRadius: '50%',
          background: `radial-gradient(circle, ${world.color}22 0%, transparent 62%)`,
          opacity: focused ? 0.85 : 0.5 * world.depth + 0.25, pointerEvents: 'none',
        }} />
        <OrbDecor world={world} pct={pct} size={r * 2} ctx="orbit" />
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 10, pointerEvents: 'none',
        }}>
          <div className="label" style={{ color: inkOf(world.color), opacity: 0.9, marginBottom: 3, fontSize: 8.5 }}>{world.sector}</div>
          <div style={{ fontSize: r > 86 ? 17 : 13, fontWeight: 600, color: 'var(--text-0)', letterSpacing: '0.06em' }}>{world.name}</div>
          <div className="num" style={{ fontSize: r > 86 ? 20 : 15, fontWeight: 300, color: inkOf(world.color), lineHeight: 1, margin: '6px 0 4px' }}>
            {fmtHMS(worldRemainSecs(world))}
          </div>
          <div className="label" style={{ fontSize: 8.5 }}>{world.tasks.length} TSK · {doneCount}/{world.tasks.length}</div>
        </div>
      </div>
    </div>
  );
}

/* ─────────── FlipPanel — grows a panel from an origin rect (FLIP) and shrinks back on close ─────────── */
function FlipPanel({ originRect, closing, duration = 360, onClosed, onClick, className, style, children }) {
  const ref = useR(null);
  const deltaTo = (el) => {
    if (!originRect) return null;
    const f = el.getBoundingClientRect();
    if (!f.width || !f.height) return null;
    return {
      dx: (originRect.left + originRect.width / 2) - (f.left + f.width / 2),
      dy: (originRect.top + originRect.height / 2) - (f.top + f.height / 2),
      sx: Math.max(0.04, originRect.width / f.width),
      sy: Math.max(0.04, originRect.height / f.height),
    };
  };
  // Grow IN from the tile on mount.
  React.useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const d = deltaTo(el);
    if (!d) return;
    el.style.transformOrigin = 'center center';
    el.style.transform = `translate(${d.dx}px, ${d.dy}px) scale(${d.sx}, ${d.sy})`;
    el.style.opacity = '0.45';
    el.getBoundingClientRect(); // force reflow so the next frame transitions
    const id = requestAnimationFrame(() => {
      el.style.transition = `transform ${duration}ms cubic-bezier(0.2,0.85,0.25,1), opacity ${Math.round(duration * 0.55)}ms ease`;
      el.style.transform = 'none';
      el.style.opacity = '1';
    });
    return () => cancelAnimationFrame(id);
  }, []);
  // Shrink BACK into the tile when closing.
  React.useEffect(() => {
    if (!closing) return;
    const el = ref.current;
    const d = el && deltaTo(el);
    if (!el || !d) { onClosed && onClosed(); return; }
    el.style.transition = `transform ${duration}ms cubic-bezier(0.4,0,0.6,1), opacity ${Math.round(duration * 0.7)}ms ease`;
    el.style.transform = `translate(${d.dx}px, ${d.dy}px) scale(${d.sx}, ${d.sy})`;
    el.style.opacity = '0';
    const t = setTimeout(() => onClosed && onClosed(), duration);
    return () => clearTimeout(t);
  }, [closing]);
  return <div ref={ref} onClick={onClick} className={className} style={style}>{children}</div>;
}

/* ─────────── FanCard — one compact, upright task on the arc ─────────── */
function FanCard({ task, world, width, active, dragging, selected, onStartNow, onAdd, onRemove, onUpdateTask, onDeleteTask, dragProps }) {
  const [expanded, setExpanded] = useS(false);
  const [closing, setClosing] = useS(false);
  const [originRect, setOriginRect] = useS(null);
  const cardRef = useR(null);
  const openDetails = () => {
    const el = cardRef.current;
    if (el) { const r = el.getBoundingClientRect(); setOriginRect({ left: r.left, top: r.top, width: r.width, height: r.height }); }
    setClosing(false); setExpanded(true);
  };
  const requestClose = () => setClosing(true);
  const [editingTitle, setEditingTitle] = useS(false);
  const [titleDraft, setTitleDraft] = useS(task.title);
  const titleInputRef = useR(null);
  useE(() => {
    if (editingTitle && titleInputRef.current) {
      const el = titleInputRef.current;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len); // caret at end, no full-title highlight
    }
  }, [editingTitle]);
  function commitTitle() {
    const t = titleDraft.trim();
    if (t && t !== task.title) onUpdateTask(task.id, { title: t });
    else setTitleDraft(task.title);
    setEditingTitle(false);
  }
  useE(() => {
    if (!expanded) return;
    const onKey = (e) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const ink = inkOf(world.color);
  const spentMin = Math.round((task.spent || 0) / 60);
  const inProgress = !task.done && (task.spent || 0) > 0 && spentMin < (task.estimate + (task.extraMin || 0));
  const effSec = (task.estimate + (task.extraMin || 0)) * 60;
  const clockText = inProgress ? fmtClock(Math.max(0, effSec - (task.spent || 0))) : fmtClock(effSec);

  const iconBtn = (extra) => ({
    flexShrink: 0, width: 30, height: 30, padding: 0, borderRadius: 999,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid var(--border-2)', background: 'transparent', color: 'var(--text-2)',
    cursor: 'pointer', transition: 'all 130ms', ...extra,
  });

  return (
    <div data-fan-card ref={cardRef} {...(dragProps || {})} style={{
      width, boxSizing: 'border-box', position: 'relative',
      borderStyle: 'solid',
      borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderLeftWidth: 3,
      borderTopColor: active ? world.color : world.color + '3A',
      borderRightColor: active ? world.color : world.color + '3A',
      borderBottomColor: active ? world.color : world.color + '3A',
      borderLeftColor: world.color,
      background: active
        ? `linear-gradient(105deg, ${world.color}20, var(--surface) 55%)`
        : `linear-gradient(105deg, ${world.color}0C, var(--bg-1) 55%)`,
      boxShadow: dragging
        ? `0 26px 64px -18px rgba(0,0,0,0.9), 0 0 0 1px ${world.color}, 0 0 30px ${world.color}44`
        : active ? `0 18px 50px -20px ${world.color}AA, 0 0 0 1px ${world.color}44` : '0 10px 26px -20px rgba(0,0,0,0.85)',
      padding: '12px 13px 11px 14px',
      display: 'flex', flexDirection: 'column', gap: 8,
      cursor: dragging ? 'grabbing' : 'grab', pointerEvents: 'auto', touchAction: 'none',
      userSelect: 'none', WebkitUserSelect: 'none',
      transition: 'border-color 180ms ease, background 180ms ease, box-shadow 180ms ease, width 300ms cubic-bezier(0.3,0.8,0.3,1)',
    }}>
      {selected && (
        <span title="Queued in the session" style={{ position: 'absolute', top: -4, right: -4, width: 9, height: 9, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 8px var(--accent)' }} />
      )}
      {/* title row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 9 }}>
        <span title="Drag to reorder" style={{ flexShrink: 0, marginTop: 2, color: active ? ink : 'var(--text-3)', opacity: active ? 0.75 : 0.4, fontSize: 13, lineHeight: 1.2, letterSpacing: '-2px', userSelect: 'none' }}>⠿</span>
        {editingTitle ? (
          <textarea data-no-drag ref={titleInputRef} value={titleDraft} rows={2}
            onChange={(e) => setTitleDraft(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitTitle(); }
              if (e.key === 'Escape') { setTitleDraft(task.title); setEditingTitle(false); }
            }}
            style={{
              flex: 1, minWidth: 0, resize: 'none', fontSize: 13, lineHeight: 1.34,
              color: 'var(--text-0)', fontWeight: 400, fontFamily: 'var(--font-sans)',
              border: 'none', borderBottom: `1px solid ${world.color}88`, background: 'transparent',
              padding: '0 0 2px', outline: 'none', userSelect: 'text', WebkitUserSelect: 'text',
            }} />
        ) : (
          <div onClick={(e) => { if (!active) return; e.stopPropagation(); setTitleDraft(task.title); setEditingTitle(true); }}
            title={active ? 'Click to rename' : 'Click to focus'}
            style={{
              flex: 1, minWidth: 0, fontSize: active ? 14 : 13, lineHeight: 1.35, color: active ? 'var(--text-0)' : 'var(--text-1)', fontWeight: active ? 500 : 400,
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', cursor: active ? 'text' : 'inherit',
              transition: 'color 160ms, font-size 160ms',
            }}>{task.title}</div>
        )}
      </div>

      {/* tags (only on the active card, to keep the rest calm) */}
      {active && task.tags && task.tags.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingLeft: 22 }}>
          {task.tags.slice(0, 3).map(tg => (
            <span key={tg} style={{ fontSize: 8.5, letterSpacing: '0.1em', color: 'var(--text-3)' }}>#{tg}</span>
          ))}
        </div>
      )}

      {/* footer: clock + actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 22, minHeight: 30 }}>
        <span className="num" title={inProgress ? `${spentMin}m of ${task.estimate + (task.extraMin || 0)}m` : 'estimate'}
          style={{ fontFamily: 'var(--font-mono)', fontSize: active ? 16 : 13.5, fontWeight: 500, color: inProgress ? 'var(--warn)' : ink, whiteSpace: 'nowrap', transition: 'font-size 160ms' }}>
          {clockText}
        </span>
        {inProgress && <span className="label" style={{ fontSize: 7.5, color: 'var(--warn)', letterSpacing: '0.14em' }}>LEFT</span>}
        <span style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: active ? 1 : 0, pointerEvents: active ? 'auto' : 'none', transition: 'opacity 160ms' }}>

        {/* details */}
        <button onClick={(e) => { e.stopPropagation(); openDetails(); }} title="Task details"
          style={iconBtn()}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = world.color; e.currentTarget.style.color = ink; e.currentTarget.style.boxShadow = `0 0 0 1px ${world.color}, 0 0 12px ${world.color}88`; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-2)'; e.currentTarget.style.boxShadow = 'none'; }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 3 H14 L18 7 V20 A1 1 0 0 1 17 21 H8 A1 1 0 0 1 7 20 Z" />
            <polyline points="14 3 14 7 18 7" /><line x1="10" y1="12.5" x2="15" y2="12.5" /><line x1="10" y1="16" x2="15" y2="16" />
          </svg>
        </button>

        {/* add-to-session */}
        <button onClick={(e) => { e.stopPropagation(); if (selected) { onRemove(task.id); } else { try { flyToRail(e.currentTarget, world); } catch (err) {/* */} onAdd(task.id); } }}
          title={selected ? 'In session queue — tap to remove' : 'Add to session queue'}
          style={iconBtn({ border: `1px solid ${selected ? world.color : 'var(--border-2)'}`, background: selected ? `${world.color}22` : 'transparent', color: selected ? ink : 'var(--text-2)', fontSize: 15, lineHeight: 1 })}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = world.color; e.currentTarget.style.color = ink; e.currentTarget.style.boxShadow = `0 0 0 1px ${world.color}, 0 0 12px ${world.color}88`; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = selected ? world.color : 'var(--border-2)'; e.currentTarget.style.color = selected ? ink : 'var(--text-2)'; e.currentTarget.style.boxShadow = 'none'; }}>
          {selected
            ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
            : '＋'}
        </button>

        {/* start / resume */}
        <button onClick={(e) => { e.stopPropagation(); onStartNow(task.id); }}
          title={inProgress ? 'Resume — back to Live' : 'Start now — go to Live'}
          style={iconBtn({ border: `1px solid ${inProgress ? 'var(--warn)' : 'var(--accent)'}`, background: inProgress ? 'var(--warn)' : 'var(--accent)', color: 'var(--bg-0)' })}
          onMouseEnter={(e) => { e.currentTarget.style.boxShadow = `0 0 0 1px ${world.color}, 0 0 12px ${world.color}88`; }}
          onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 1 }}><path d="M6 4 L20 12 L6 20 Z" /></svg>
        </button>
        </div>
      </div>

      {/* DETAIL overlay — grows out of the tapped tile, background blurs out */}
      {expanded && ReactDOM.createPortal(
        <div data-task-overlay onClick={requestClose} style={{
          position: 'fixed', inset: 0, zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '48px 24px', background: 'rgba(5,8,7,0.55)',
          backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
          opacity: closing ? 0 : 1,
          transition: 'opacity 320ms ease',
          animation: closing ? 'none' : 'overlayIn 240ms ease-out',
        }}>
          <FlipPanel originRect={originRect} closing={closing}
            onClosed={() => { setExpanded(false); setClosing(false); }}
            onClick={(e) => e.stopPropagation()} className="no-scrollbar"
            style={{ width: 'min(800px, 95vw)', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 32px 90px -24px rgba(0,0,0,0.82)' }}>
            <EditTaskCard
              task={task} world={world} onEdit={onUpdateTask} selected={selected}
              onToggleSession={() => { selected ? onRemove(task.id) : onAdd(task.id); }}
              onStart={() => { onStartNow(task.id); setExpanded(false); setClosing(false); }}
              onDelete={() => { onDeleteTask(task.id); setExpanded(false); setClosing(false); }}
              onClose={requestClose} />
          </FlipPanel>
        </div>, document.body)}
    </div>
  );
}

/* ─────────── FanAddNode — the "+" slot at the end of the fan ─────────── */
function FanAddNode({ world, active, width, onCreate }) {
  const [open, setOpen] = useS(false);
  return (
    <div data-fan-card style={{ width, boxSizing: 'border-box', pointerEvents: 'auto' }}>
      <button onClick={(e) => { e.stopPropagation(); setOpen(true); }} title={`Add a task to ${world.name}`}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 11, padding: '14px 14px',
          border: `1px dashed ${active ? world.color : 'var(--border-2)'}`,
          background: active ? `${world.color}10` : 'transparent', cursor: 'pointer', transition: 'all 150ms',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = world.color; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = active ? world.color : 'var(--border-2)'; }}>
        <span style={{
          width: 30, height: 30, flexShrink: 0, borderRadius: 999, border: `1px solid ${inkOf(world.color)}`,
          color: inkOf(world.color), display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, lineHeight: 1,
        }}>＋</span>
        <span className="label" style={{ fontSize: 9.5, color: inkOf(world.color), letterSpacing: '0.16em', textAlign: 'left' }}>
          ADD TASK<br /><span style={{ color: 'var(--text-3)', fontSize: 8.5 }}>TO {world.name}</span>
        </span>
      </button>

      {open && ReactDOM.createPortal(
        <div data-task-overlay onClick={() => setOpen(false)} style={{
          position: 'fixed', inset: 0, zIndex: 600, display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '48px 24px', background: 'rgba(5,8,7,0.58)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
          animation: 'overlayIn 200ms ease-out',
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(680px, 94vw)', animation: 'panelIn 280ms cubic-bezier(0.2,0.8,0.2,1)' }}>
            <TaskEditor world={world} isNew task={{ title: '', estimate: 0, tags: [], notes: '' }}
              onSave={(payload) => { onCreate(payload); setOpen(false); }}
              onCancel={() => setOpen(false)} />
          </div>
        </div>, document.body)}
    </div>
  );
}

/* ─────────── SessionTailNode — a static "add tasks" encouragement at the end of the run ─────────── */
function SessionTailNode({ width }) {
  return (
    <div data-fan-card style={{ width, boxSizing: 'border-box', pointerEvents: 'none' }}>
      <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 11, padding: '14px 14px', border: '1px dashed var(--border-2)', background: 'transparent' }}>
        <span style={{ width: 30, height: 30, flexShrink: 0, borderRadius: 999, border: '1px solid var(--accent)', color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, lineHeight: 1 }}>＋</span>
        <span className="label" style={{ fontSize: 9.5, color: 'var(--accent)', letterSpacing: '0.16em', textAlign: 'left' }}>
          ADD TASKS TO SESSION<br /><span style={{ color: 'var(--text-3)', fontSize: 8.5 }}>TAP ＋ ON TASKS IN ANY WORLD</span>
        </span>
      </div>
    </div>
  );
}

/* ─────────── TaskFan — the scrollable arc of task tiles; drag a tile to reorder ─────────── */
function TaskFan({ world, pivot, scroll, geom, sessionIds, sessionMode, worldForTask, onSessionAddMore, onStartNow, onAdd, onRemove, onUpdateTask, onDeleteTask, onAddTask, onReorder, onCenterCard }) {
  const openTasks = useM(() => world.tasks.filter(t => !t.done && !t.archived), [world.tasks]);
  const center = Math.round(scroll);

  /* ── drag-to-reorder ── */
  const [drag, setDrag] = useS(null);        // {id, from, to, dy} while a tile is held
  const dragRef = useR(null);                // transient pointer bookkeeping
  const dragLive = useR(null);
  dragLive.current = drag;
  const spacingPx = Math.max(44, geom.spacing);

  // when the canvas is resized (session dock mounting, window resize) the whole
  // fan GLIDES to its new geometry instead of snapping
  const [geomGlide, setGeomGlide] = useS(false);
  const geomKey = `${Math.round(pivot.x)}:${Math.round(pivot.y)}:${Math.round(geom.R)}:${Math.round(geom.cardW)}`;
  const geomKeyRef = useR(geomKey);
  useE(() => {
    if (geomKeyRef.current === geomKey) return;
    geomKeyRef.current = geomKey;
    setGeomGlide(true);
    const tm = setTimeout(() => setGeomGlide(false), 320);
    return () => clearTimeout(tm);
  }, [geomKey]);

  // preview order while dragging — the held tile occupies its target slot
  const displayTasks = useM(() => {
    if (!drag) return openTasks;
    const fi = openTasks.findIndex(t => t.id === drag.id);
    if (fi < 0) return openTasks;
    const arr = openTasks.slice();
    const [m] = arr.splice(fi, 1);
    arr.splice(Math.max(0, Math.min(arr.length, drag.to)), 0, m);
    return arr;
  }, [openTasks, drag]);

  function cardDown(task, e) {
    if (e.button != null && e.button !== 0) return;
    if (e.target.closest && e.target.closest('button, textarea, input, [data-no-drag]')) return;
    const from = openTasks.findIndex(t => t.id === task.id);
    if (from < 0) return;
    dragRef.current = { id: task.id, from, y0: e.clientY, x0: e.clientX, live: false, ptr: e.pointerId, el: e.currentTarget };
  }
  function cardMove(e) {
    const d = dragRef.current; if (!d) return;
    const dy = e.clientY - d.y0;
    if (!d.live) {
      if (Math.abs(dy) < 8 || Math.abs(dy) <= Math.abs(e.clientX - d.x0)) return;
      d.live = true;
      try { d.el.setPointerCapture(d.ptr); } catch (err) {/* */}
    }
    const to = Math.max(0, Math.min(openTasks.length - 1, Math.round(d.from + dy / spacingPx)));
    setDrag({ id: d.id, from: d.from, to, dy });
  }
  function cardUp() {
    const d = dragRef.current; dragRef.current = null;
    if (!d) return;
    if (d.live) {
      const st = dragLive.current;
      if (st && st.to !== d.from && onReorder) onReorder(d.id, st.to);
      setDrag(null);
    } else if (d.from !== center && onCenterCard) {
      onCenterCard(d.from);   // plain tap on an off-centre tile → glide it to focus
    }
  }

  const node = (i, child, key, opts = {}) => {
    const { dragging = false, animate = false } = opts;
    let pos = i - scroll;
    if (dragging && drag) pos = (drag.from - scroll) + drag.dy / spacingPx; // held tile tracks the pointer along the arc
    const ap = Math.min(Math.abs(pos), geom.vis + 0.6);
    if (!dragging && Math.abs(pos) > geom.vis + 0.85) return null;
    const rad = pos * geom.stepRad;
    const px = pivot.x + geom.R * Math.cos(rad);
    const py = pivot.y + geom.R * Math.sin(rad);
    const scale = dragging ? 1.05 : Math.min(1.04, Math.max(0.8, 1.04 - ap * 0.12));
    // dissolve smoothly at the arc's ends instead of letting the canvas edge chop tiles
    const arcFade = Math.max(0, Math.min(1, ((geom.vis + 0.55) - ap) / 0.9));
    const opacity = dragging ? 1 : Math.max(0.28, 1 - ap * 0.24) * arcFade;
    return (
      <div key={key} style={{
        position: 'absolute', left: px, top: py, width: geom.cardW,
        transform: `translateY(-50%) scale(${scale})`, transformOrigin: 'left center',
        opacity, zIndex: dragging ? 500 : 300 - Math.round(ap * 20),
        // positions track the rAF-eased scroll 1:1 for a 60fps fan; while a tile is
        // held, its NEIGHBOURS ease to their preview slots instead.
        transition: dragging ? 'opacity 200ms ease'
          : animate ? 'left 190ms ease, top 190ms ease, transform 190ms ease, opacity 200ms ease'
          : geomGlide ? 'left 300ms cubic-bezier(0.3,0.8,0.3,1), top 300ms cubic-bezier(0.3,0.8,0.3,1), width 300ms cubic-bezier(0.3,0.8,0.3,1), transform 300ms cubic-bezier(0.3,0.8,0.3,1), opacity 200ms ease'
          : 'opacity 200ms ease',
        willChange: 'left, top, transform',
        pointerEvents: 'none',
      }}>
        {child}
      </div>
    );
  };

  return (
    <div key={world.id} style={{
      position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 40,
      animation: prefersReducedMotion() ? undefined : 'fanOpen 240ms cubic-bezier(0.2,0.8,0.2,1)',
    }}>
      {displayTasks.map((t, i) => {
        const isDragged = !!drag && t.id === drag.id;
        return node(
          i,
          <FanCard task={t} world={worldForTask ? (worldForTask(t) || world) : world} width={geom.cardW}
            active={isDragged || (!drag && i === center)} dragging={isDragged}
            selected={sessionIds.includes(t.id)} onStartNow={onStartNow}
            onAdd={onAdd} onRemove={onRemove} onUpdateTask={onUpdateTask} onDeleteTask={onDeleteTask}
            dragProps={{ onPointerDown: (e) => cardDown(t, e), onPointerMove: cardMove, onPointerUp: cardUp, onPointerCancel: cardUp }} />,
          t.id, { dragging: isDragged, animate: !!drag && !isDragged });
      })}
      {node(displayTasks.length,
        sessionMode
          ? <SessionTailNode width={geom.cardW} />
          : <FanAddNode world={world} active={displayTasks.length === center} width={geom.cardW} onCreate={onAddTask} />,
        'addnode', { animate: !!drag })}
    </div>
  );
}

/* ─────────── WorldRail — worlds as circles down the left; selected pops out big ───────────
   No chrome/lines. The active world is enlarged at the fan pivot so the task fan
   arcs right around it; the others are small labelled orbs stacked above/below.
   Tap a small orb to switch; tap the big one for stats. */
function WorldRail({ worlds, focusId, pivot, onFocus, onOpenStats, sessionWorld, onSessionPrimary }) {
  const idxOf = (id) => { const i = worlds.findIndex(w => w.id === id); return i < 0 ? 0 : i; };
  const RSEL = 80, RSML = 44, STEP = 138; // centre-to-centre slot spacing
  const n = worlds.length;                 // worlds occupy 0..n-1; index n = "new world" slot
  const clamp = (v) => Math.max(0, Math.min(n - 1, v));

  // pos = float scroll index; whichever world is nearest the centre is selected.
  const [pos, setPos] = useS(() => focusId === '__session' ? worlds.length : idxOf(focusId));
  const posRef = useR(pos);
  const targetRef = useR(pos);
  const rafRef = useR(null);
  const pressRef = useR(null);
  const snapT = useR(null);
  const lastIdRef = useR(focusId);

  function commitFocus() {
    const i = clamp(Math.round(posRef.current));
    const id = i >= worlds.length ? '__session' : (worlds[i] && worlds[i].id);
    if (id && id !== lastIdRef.current) { lastIdRef.current = id; onFocus(id); }
  }
  function raf() {
    if (rafRef.current != null) return;
    const tick = () => {
      const d = targetRef.current - posRef.current;
      if (Math.abs(d) < 0.002) { posRef.current = targetRef.current; setPos(posRef.current); rafRef.current = null; commitFocus(); return; }
      posRef.current += d * 0.22; setPos(posRef.current); commitFocus(); rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }
  function toTarget(v) { targetRef.current = clamp(v); raf(); }
  function toNow(v) { const c = clamp(v); if (rafRef.current != null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; } posRef.current = c; targetRef.current = c; setPos(c); commitFocus(); }
  function snap() { if (snapT.current) clearTimeout(snapT.current); snapT.current = setTimeout(() => toTarget(Math.round(targetRef.current)), 110); }

  // The rail owns selection once mounted: pos is initialised from focusId, and
  // from then on it drives focus (commitFocus). No focusId→pos reset effect — it
  // raced with the per-frame commits and snapped the scroll back. BUT focus can
  // also change from OUTSIDE the rail (e.g. opening the session from the bottom
  // tray while a world is focused) — snap the rail to that slot. Guarded by
  // lastIdRef so the rail's own per-frame commits never fight an active scroll.
  useE(() => () => { if (rafRef.current != null) cancelAnimationFrame(rafRef.current); }, []);
  useE(() => {
    if (focusId === lastIdRef.current) return;
    lastIdRef.current = focusId;
    toNow(focusId === '__session' ? worlds.length : idxOf(focusId));
  }, [focusId]);

  function onWheel(e) { e.stopPropagation(); toTarget(targetRef.current + e.deltaY * 0.004); snap(); }
  function onDown(e) { e.stopPropagation(); const orb = e.target.closest && e.target.closest('[data-world]'); pressRef.current = { y: e.clientY, pos: posRef.current, moved: false, id: orb ? orb.getAttribute('data-world') : null }; }
  function onMove(e) { const p = pressRef.current; if (!p) return; const dy = e.clientY - p.y; if (!p.moved && Math.abs(dy) > 5) p.moved = true; if (p.moved) { e.stopPropagation(); toNow(p.pos - dy / STEP); } }
  function onUp() {
    const p = pressRef.current; pressRef.current = null; if (!p) return;
    if (p.moved) { toTarget(Math.round(targetRef.current)); return; }
    if (!p.id) return;
    const cur = clamp(Math.round(posRef.current));
    if (p.id === '__session') { if (cur === n) { onSessionPrimary && onSessionPrimary(); } else toTarget(n); return; }
    const i = idxOf(p.id);
    if (i === cur) onOpenStats(); else toTarget(i);
  }

  const centerI = clamp(Math.round(pos));
  return (
    <div onWheel={onWheel} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
      style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: pivot.x + RSEL + 34, zIndex: 60, cursor: 'ns-resize' }}>
      {/* centre marker — subtle bracket showing the "selected" slot */}
      <div style={{ position: 'absolute', left: pivot.x, top: pivot.y, transform: 'translate(-50%, -50%)', width: RSEL * 2 + 26, height: RSEL * 2 + 26, borderRadius: '50%', border: '1px dashed var(--border-1)', opacity: 0.5, pointerEvents: 'none' }} />
      {worlds.map((w, i) => {
        const d = i - pos;
        if (Math.abs(d) > 3.4) return null;
        const t = Math.max(0, 1 - Math.abs(d));           // 1 at the centre slot
        const r = RSML + (RSEL - RSML) * t;
        const y = pivot.y + d * STEP;
        const big = t > 0.55;
        const totalMins = w.tasks.reduce((s, tk) => s + tk.estimate, 0);
        const doneCount = w.tasks.filter(tk => tk.done).length;
        const pct = w.tasks.length ? doneCount / w.tasks.length : 0;
        const ink = inkOf(w.color);
        const isCenter = i === centerI;
        return (
          <div key={w.id} data-world={w.id}
            title={isCenter ? `${w.name} — open stats` : `Go to ${w.name}`}
            style={{
              position: 'absolute', left: pivot.x, top: y, width: r * 2, height: r * 2,
              transform: 'translate(-50%, -50%)', borderRadius: '50%',
              display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
              cursor: 'pointer', opacity: 0.58 + 0.42 * t, zIndex: Math.round(100 + t * 100),
            }}>
            <div style={{ position: 'absolute', inset: -20, borderRadius: '50%', background: `radial-gradient(circle, ${w.color}22 0%, transparent 62%)`, opacity: 0.3 + 0.6 * t, pointerEvents: 'none' }} />
            <OrbDecor world={w} pct={pct} size={r * 2} active={big} ctx="rail" />
            {big ? (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: 8, pointerEvents: 'none' }}>
                <div className="label" style={{ color: ink, fontSize: 8, opacity: 0.9 }}>{w.sector}</div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-0)', letterSpacing: '0.05em' }}>{w.name}</div>
                <div className="num" style={{ fontSize: 14, fontWeight: 300, color: ink, lineHeight: 1, marginTop: 3 }}>{fmtHMS(worldRemainSecs(w))}</div>
              </div>
            ) : (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, padding: 6, pointerEvents: 'none' }}>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-1)', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>{w.name}</div>
                <div className="num" style={{ fontSize: 8.5, fontWeight: 300, color: ink, lineHeight: 1, opacity: 0.85 }}>{fmtHMS(worldRemainSecs(w))}</div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─────────── TopBar — orbit telemetry, or the focused world's stats ─────────── */
function TopBar({ worlds, totals, sysTime, focusWorld, onBackToOrbit, onOpenStats, onRename, cockpitTitle, onRenameCockpit, sessionTitle, onRenameSession, budgetMins, onBudgetChange, budgetPresets, onSaveBudgetPreset, onDeleteBudgetPreset, sessionQueuedMins, sessionEnds, sessionCount, onGoLive, streak, settings, onChangeBg, onChangeAccent }) {
  if (focusWorld && focusWorld.isSession) {
    const overBudget = budgetMins != null && sessionQueuedMins > budgetMins;
    const has = sessionCount > 0;
    return (
      <div key="sessionbar" style={{
        display: 'flex', alignItems: 'center', gap: 22, padding: '14px 24px',
        borderTop: '2px solid var(--accent)', borderBottom: '1px solid var(--border-1)', flexShrink: 0,
        background: 'linear-gradient(to bottom, var(--accent-glow), transparent 92%)',
        animation: 'panelDrop 320ms cubic-bezier(0.2,0.8,0.2,1), viewIn 280ms ease',
      }}>
        <button onClick={onBackToOrbit} title="Zoom out to orbit (or press Esc)"
          style={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0, border: '1px solid var(--border-2)', color: 'var(--text-2)', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 140ms' }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-2)'; }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="9" strokeOpacity="0.4" strokeDasharray="2 3" /></svg>
        </button>
        <span style={{ width: 11, height: 11, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 10px var(--accent)', flexShrink: 0 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="label label-accent" style={{ fontSize: 8.5, letterSpacing: '0.24em' }}>◈ SESSION · RUN QUEUE</span>
          <EditableTitle title={sessionTitle} onRename={onRenameSession} fontSize={14} placeholder="UNTITLED SESSION" />
        </div>
        <div style={{ flex: 1 }} />
        <BudgetPicker mins={budgetMins} onChange={onBudgetChange} presets={budgetPresets} onSavePreset={onSaveBudgetPreset} onDeletePreset={onDeleteBudgetPreset} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-end', flexShrink: 0 }}>
          <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)' }}>QUEUED</span>
          <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 300, lineHeight: 1, color: overBudget ? 'var(--warn)' : 'var(--accent)' }}>{fmtDuration(sessionQueuedMins) || '0m'}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-end', flexShrink: 0 }}>
          <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)' }}>ENDS</span>
          <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--text-1)' }}>{has ? sessionEnds : '—'}</span>
        </div>
        <button onClick={onGoLive} disabled={!has}
          style={{ padding: '12px 26px', background: has ? 'var(--accent)' : 'transparent', color: has ? 'var(--bg-0)' : 'var(--text-3)', fontSize: 12, fontWeight: 700, letterSpacing: '0.2em', border: `1px solid ${has ? 'var(--accent)' : 'var(--border-2)'}`, boxShadow: has ? '0 0 22px -6px var(--accent)' : 'none', cursor: has ? 'pointer' : 'default', whiteSpace: 'nowrap', flexShrink: 0 }}>▶ GO LIVE</button>
      </div>
    );
  }
  if (focusWorld) {
    const w = focusWorld;
    const totalMins = w.tasks.reduce((s, t) => s + t.estimate, 0);
    const doneMins = w.tasks.filter(t => t.done).reduce((s, t) => s + t.estimate, 0);
    const score = worldScoreOf(w);
    const ink = inkOf(w.color);
    return (
      <div key="worldbar" style={{
        display: 'flex', alignItems: 'center', gap: 26, padding: '14px 24px',
        borderTop: `2px solid ${w.color}`, borderBottom: '1px solid var(--border-1)', flexShrink: 0,
        background: `linear-gradient(to bottom, ${w.color}16, transparent 92%)`,
        animation: 'panelDrop 320ms cubic-bezier(0.2,0.8,0.2,1), viewIn 280ms ease',
      }}>
        {/* back to orbit */}
        <button onClick={onBackToOrbit} title="Zoom out to orbit (or click empty space)"
          style={{
            width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
            border: '1px solid var(--border-2)', color: 'var(--text-2)', background: 'transparent',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 140ms',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-2)'; }}>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="9" strokeOpacity="0.4" strokeDasharray="2 3" />
          </svg>
        </button>
        <span style={{ width: 11, height: 11, borderRadius: '50%', background: w.color, boxShadow: `0 0 10px ${w.color}`, flexShrink: 0 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="label" style={{ fontSize: 8.5, color: ink, letterSpacing: '0.24em' }}>{w.sector} · {w.codename}</span>
          <EditableWorldName world={w} onRename={onRename} fontSize={21} />
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 26, flexShrink: 0 }}>
          <Telemetry label="OPEN" value={String(w.tasks.filter(t => !t.done && !t.archived).length).padStart(2, '0')} />
          <Telemetry label="REMAINING" value={fmtDuration(totalMins - doneMins) || '0m'} />
        </div>
        <span style={{ width: 1, height: 34, background: 'var(--border-1)', flexShrink: 0 }} />
        <StreakBadge streak={streak} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end', flexShrink: 0 }}>
          <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.22em', color: 'var(--text-3)' }}>SCORE</span>
          <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 300, lineHeight: 1, color: ink }}>
            {score > 0 ? '+' : ''}{score}<span style={{ fontSize: 9.5, marginLeft: 4, color: 'var(--text-3)', letterSpacing: '0.12em' }}>PTS</span>
          </span>
        </div>
        <button onClick={onOpenStats} title="World stats · completed · archived"
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38, flexShrink: 0,
            border: '1px solid var(--border-1)', color: 'var(--text-2)', background: 'transparent', transition: 'all 140ms', cursor: 'pointer',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = w.color; e.currentTarget.style.color = ink; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-1)'; e.currentTarget.style.color = 'var(--text-2)'; }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <line x1="6" y1="20" x2="6" y2="13" /><line x1="12" y1="20" x2="12" y2="5" /><line x1="18" y1="20" x2="18" y2="10" />
          </svg>
        </button>
      </div>
    );
  }

  // ORBIT telemetry
  const totalScore = worlds.reduce((s, w) => s + worldScoreOf(w), 0);
  return (
    <div key="orbitbar" style={{
      padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 24,
      borderBottom: '1px solid var(--border-1)', background: 'linear-gradient(to bottom, var(--bg-1), transparent)', flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 18, height: 18, border: '1px solid var(--accent)', position: 'relative', flexShrink: 0 }}>
          <div style={{ position: 'absolute', inset: 3, background: 'var(--accent)', animation: 'spinSlow 6s linear infinite' }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
          <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.24em', display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <span className="label-accent">CHIRON · v3</span>
            <span style={{ color: 'var(--text-3)' }}>·</span>
            <span className="num" style={{ color: 'var(--text-2)', letterSpacing: '0.1em' }}>{sysTime}</span>
          </span>
          <EditableTitle title={cockpitTitle} onRename={onRenameCockpit} fontSize={21} />
        </div>
      </div>
      <div style={{ flex: 1 }} />
      <div style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
        <Telemetry label="WORLDS" value={String(worlds.length).padStart(2, '0')} />
        <Telemetry label="OPEN TSKS" value={String(totals.tasks - totals.done).padStart(3, '0')} />
        <Telemetry label="TOTAL" value={fmtDuration(totals.mins)} />
        <StreakBadge streak={streak} compact />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span className="label" style={{ fontSize: 9, whiteSpace: 'nowrap' }}>SCORE</span>
          <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 500, letterSpacing: '0.04em', whiteSpace: 'nowrap', color: 'var(--accent)' }}>
            {totalScore > 0 ? '+' : ''}{totalScore}<span style={{ fontSize: 8.5, marginLeft: 3, color: 'var(--text-3)', letterSpacing: '0.12em' }}>PTS</span>
          </span>
        </div>
        <span className="blink" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 8px var(--accent)' }} />
        <Settings bg={settings.bg} accent={settings.accent} accentOptions={ACCENT_OPTIONS_3} onChangeBg={onChangeBg} onChangeAccent={onChangeAccent} />
      </div>
    </div>
  );
}

/* ─────────── StatsOverlay — world dashboard + completed + archived ─────────── */
function CompletedList({ tasks, world, onUpdateTask, onDeleteTask }) {
  const maxEstimate = Math.max(60, ...tasks.map(t => t.estimate));
  return (
    <div style={{ flexShrink: 0, borderTop: `1px solid ${world.color}33`, background: 'var(--bg-1)', padding: '14px 24px 18px' }}>
      <div className="label" style={{ fontSize: 9, color: inkOf(world.color), letterSpacing: '0.22em', marginBottom: 8 }}>
        COMPLETED · {tasks.length}
      </div>
      <div className="no-scrollbar" style={{ maxHeight: 320, overflow: 'auto' }}>
        {tasks.map((t, i) => (
          <TaskRow key={t.id} task={t} world={world} index={i} maxEstimate={maxEstimate} hideSpine
            onToggle={(id) => onUpdateTask(id, { done: false })}
            onEdit={onUpdateTask} onDelete={onDeleteTask}
            onArchive={(id) => onUpdateTask(id, { archived: true })} />
        ))}
      </div>
    </div>
  );
}

function ArchivedList({ tasks, world, onRestore, onDelete }) {
  return (
    <div style={{ flexShrink: 0, borderTop: `1px solid ${world.color}33`, background: 'var(--bg-0)', padding: '14px 24px 18px' }}>
      <div className="label" style={{ fontSize: 9, color: 'var(--text-2)', letterSpacing: '0.22em', marginBottom: 10 }}>ARCHIVED · {tasks.length}</div>
      <div className="no-scrollbar" style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflow: 'auto' }}>
        {tasks.map((t) => (
          <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', border: '1px solid var(--border-1)', background: 'var(--bg-1)' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: world.color, opacity: 0.6, flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: t.done ? 'line-through' : 'none', textDecorationColor: `${world.color}66` }}>{t.title}</span>
            <button onClick={() => onRestore(t.id)} style={{ padding: '5px 12px', border: `1px solid ${world.color}`, color: inkOf(world.color), fontSize: 9, letterSpacing: '0.14em', background: 'transparent', flexShrink: 0 }}>RESTORE</button>
            <button onClick={() => onDelete(t.id)} style={{ padding: '5px 10px', border: '1px solid var(--border-2)', color: 'var(--text-3)', fontSize: 9, letterSpacing: '0.14em', background: 'transparent', flexShrink: 0 }}>DEL</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatsOverlay({ world, onClose, onRename, onUpdateTask, onDeleteTask, onDeleteWorld }) {
  useE(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const doneTasks = world.tasks.filter(t => t.done && !t.archived).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  const archived = world.tasks.filter(t => t.archived);
  return ReactDOM.createPortal(
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, zIndex: 500, display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '40px 24px', background: 'rgba(5,8,7,0.6)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', animation: 'overlayIn 200ms ease-out',
    }}>
      <div onClick={(e) => e.stopPropagation()} className="no-scrollbar"
        style={{ width: 'min(1000px, 95vw)', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 32px 90px -24px rgba(0,0,0,0.82)', animation: 'panelIn 280ms cubic-bezier(0.2,0.8,0.2,1)' }}>
        <WorldDashboard world={world} onRename={onRename} onClose={onClose} onDelete={onDeleteWorld} />
        {doneTasks.length > 0 && <CompletedList tasks={doneTasks} world={world} onUpdateTask={onUpdateTask} onDeleteTask={onDeleteTask} />}
        {archived.length > 0 && <ArchivedList tasks={archived} world={world} onRestore={(id) => onUpdateTask(id, { archived: false })} onDelete={onDeleteTask} />}
      </div>
    </div>, document.body);
}

/* ─────────── GhostAdd — inline new-world affordance (orbit only) ─────────── */
const GHOST_COLORS_3 = ['#7FFFB8', '#E8C547', '#5BB8FF', '#A38FFF', '#FF8A65', '#F26EC9', '#FF5C5C', '#5BFFE6'];
function GhostAdd({ x, y, onCreate, hidden }) {
  const [open, setOpen] = useS(false);
  const [name, setName] = useS('');
  const inputRef = useR(null);
  useE(() => { if (open && inputRef.current) inputRef.current.focus(); }, [open]);
  function submit() {
    if (!name.trim()) return;
    onCreate({ name: name.trim().toUpperCase(), codename: 'NEW·SYSTEM', color: GHOST_COLORS_3[Math.floor(Math.random() * GHOST_COLORS_3.length)] });
    setName(''); setOpen(false);
  }
  return (
    <div style={{
      position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, transform: 'translate(-50%, -50%)', zIndex: 80,
      opacity: hidden ? 0 : 1, pointerEvents: hidden ? 'none' : 'auto', transition: 'opacity 300ms ease',
    }}
      onClick={(e) => e.stopPropagation()}>
      {!open ? (
        <button onClick={() => setOpen(true)}
          style={{
            position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: 120, height: 120, borderRadius: '50%', border: '1px dashed var(--border-2)',
            color: 'var(--text-2)', background: 'radial-gradient(circle, var(--accent-glow) 0%, transparent 65%)', transition: 'all 160ms',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-2)'; }}>
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ display: 'block' }}>
            <line x1="13" y1="3" x2="13" y2="23" /><line x1="3" y1="13" x2="23" y2="13" />
          </svg>
          <span className="label" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, 24px)', fontSize: 8.5, letterSpacing: '0.2em', whiteSpace: 'nowrap' }}>NEW WORLD</span>
        </button>
      ) : (
        <div style={{ width: 220, display: 'flex', flexDirection: 'column', gap: 14, animation: 'panelIn 200ms cubic-bezier(0.2,0.7,0.2,1)' }}>
          <div className="label label-accent" style={{ fontSize: 9, letterSpacing: '0.2em' }}>ADD NEW WORLD</div>
          <input ref={inputRef} value={name} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') { setName(''); setOpen(false); } }}
            placeholder="WORLD NAME"
            style={{ width: '100%', padding: '8px 0', border: 'none', borderBottom: '1px solid var(--border-2)', background: 'transparent', color: 'var(--text-0)', fontSize: 17, letterSpacing: '0.08em', textTransform: 'uppercase' }} />
          <div style={{ display: 'flex', gap: 20, marginTop: 2 }}>
            <button onClick={submit} disabled={!name.trim()} style={{ padding: 0, background: 'transparent', border: 'none', color: name.trim() ? 'var(--accent)' : 'var(--text-3)', fontSize: 11, letterSpacing: '0.18em', fontWeight: 600, cursor: name.trim() ? 'pointer' : 'default' }}>CREATE →</button>
            <button onClick={() => { setName(''); setOpen(false); }} style={{ padding: 0, background: 'transparent', border: 'none', color: 'var(--text-3)', fontSize: 11, letterSpacing: '0.16em' }}>CANCEL</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────── SessionTray — global plan; thin when empty (same as v2) ─────────── */
function SessionTray({ sessionIds, allWorlds, onRemove, onClear, onGoLive, onReorder, onOpenBuilder }) {
  const [overIdx, setOverIdx] = useS(null);
  const dragIdx = useR(null);
  const items = useM(() => {
    const map = {};
    allWorlds.forEach(w => w.tasks.forEach(t => map[t.id] = { task: t, world: w }));
    return sessionIds.map(id => map[id]).filter(Boolean);
  }, [sessionIds, allWorlds]);
  const remainOf = (t) => Math.max(0, t.estimate - Math.round((t.spent || 0) / 60));
  const mins = items.reduce((s, x) => s + remainOf(x.task), 0);
  const has = items.length > 0;
  const endLabel = useM(() => {
    const d = new Date(Date.now() + mins * 60000);
    let h = d.getHours(); const m = d.getMinutes(); const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) h = 12;
    return `${h}:${String(m).padStart(2, '0')} ${ap}`;
  }, [mins]);
  return (
    <div data-session-rail style={{
      flexShrink: 0, borderTop: `1px solid ${has ? 'var(--accent)' : 'var(--border-2)'}`,
      background: 'linear-gradient(to top, var(--bg-1), var(--bg-0))',
      boxShadow: has ? '0 -10px 30px -18px var(--accent-glow)' : 'none', transition: 'border-color 200ms, box-shadow 200ms',
      display: 'flex', alignItems: 'center', gap: 18, padding: '14px 24px', minHeight: has ? 80 : 66,
    }}>
      <div onClick={onOpenBuilder} title="Open your session run" style={{ display: 'flex', alignItems: 'center', gap: 13, flexShrink: 0, minWidth: has ? 132 : 'auto', cursor: 'pointer' }}>
        <div style={{ width: 34, height: 34, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%', border: `1px solid ${has ? 'var(--accent)' : 'var(--border-2)'}`, background: has ? 'var(--accent-glow)' : 'transparent', color: 'var(--accent)' }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15.5 14" /></svg>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <span className="label label-accent" style={{ fontSize: 9.5 }}>SESSION</span>
          {has ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
              <span className="num" style={{ fontSize: 24, fontWeight: 300, color: 'var(--accent)' }}>{fmtDuration(mins)}</span>
              <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)' }}>{String(items.length).padStart(2, '0')} TSK</span>
            </div>
          ) : (
            <span style={{ fontSize: 11, color: 'var(--text-2)', letterSpacing: '0.04em' }}>Queue tasks into a focused run, then go live.</span>
          )}
        </div>
      </div>
      {has && (
        <div className="no-scrollbar" style={{ flex: 1, minWidth: 0, display: 'flex', gap: 8, overflowX: 'auto', alignItems: 'stretch', padding: '2px 0' }}>
          {items.map(({ task, world }, i) => (
            <div key={task.id} draggable
              onDragStart={() => { dragIdx.current = i; }}
              onDragOver={(e) => { if (dragIdx.current !== null) { e.preventDefault(); setOverIdx(i); } }}
              onDrop={(e) => { e.preventDefault(); if (dragIdx.current !== null && dragIdx.current !== i) onReorder(dragIdx.current, i); dragIdx.current = null; setOverIdx(null); }}
              onDragEnd={() => { dragIdx.current = null; setOverIdx(null); }}
              title={`${task.title} · ${fmtDuration(remainOf(task))}`}
              style={{ flex: '0 0 auto', maxWidth: 230, display: 'flex', alignItems: 'center', gap: 9, padding: '9px 11px', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', border: `1px solid ${overIdx === i ? 'var(--accent)' : world.color + '88'}`, background: `linear-gradient(to right, ${world.color}14, transparent)`, animation: 'railItemIn 220ms ease-out both' }}>
              <span className="num label" style={{ color: world.color, fontSize: 9, flexShrink: 0 }}>{String(i + 1).padStart(2, '0')}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: 'var(--text-0)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.title}</span>
              <span className="num" style={{ fontSize: 11, color: inkOf(world.color), flexShrink: 0, fontFamily: 'var(--font-mono)' }}>{fmtDuration(remainOf(task))}</span>
              <button onClick={() => onRemove(task.id)} title="Remove" style={{ color: 'var(--text-3)', fontSize: 13, lineHeight: 1, padding: '0 1px', flexShrink: 0 }}>×</button>
            </div>
          ))}
        </div>
      )}
      {!has && (
        <React.Fragment>
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0, color: 'var(--text-3)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: 999, border: '1px solid var(--border-2)', color: 'var(--accent)', fontSize: 14, lineHeight: 1 }}>＋</span>
            <span className="label" style={{ fontSize: 9, letterSpacing: '0.1em' }}>TAP ＋ ON ANY TASK TO QUEUE IT</span>
          </div>
        </React.Fragment>
      )}
      {has && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
          <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)' }}>ENDS</span>
            <span className="num" style={{ fontSize: 13, color: 'var(--accent)' }}>{endLabel}</span>
          </div>
          <button onClick={onClear} title="Clear plan" style={{ color: 'var(--text-3)', fontSize: 9, letterSpacing: '0.14em', padding: '6px 8px' }}>CLEAR</button>
          <button onClick={onGoLive} style={{ padding: '14px 28px', background: 'var(--accent)', color: 'var(--bg-0)', fontSize: 13, fontWeight: 700, letterSpacing: '0.2em', border: '1px solid var(--accent)', boxShadow: '0 0 22px -6px var(--accent)', whiteSpace: 'nowrap', cursor: 'pointer' }}>▶ GO LIVE</button>
        </div>
      )}
    </div>
  );
}

/* ═════════════════════════ APP ═════════════════════════ */
function App3() {
  const [settings, setSettings] = useS(() => loadSettings());
  setChironLight(settings.bg === 'light'); // imperative, before children render — no effect-lag on theme toggle
  function setBg(bg) { setSettings((s) => ({ ...s, bg })); }
  function setAccent(accent) { setSettings((s) => ({ ...s, accent })); }
  useE(() => { saveSettings(settings); }, [settings]);

  const [worlds, setWorlds] = useS(() => loadWorlds());
  useE(() => { saveWorlds(worlds); }, [worlds]);
  const [focusId, setFocusId] = useS(null);            // null = orbit; else worldId (fanned)
  const [statsOpen, setStatsOpen] = useS(false);
  const [trans, setTrans] = useS(null);                // active orbit↔world morph, or null
  const [landed, setLanded] = useS(false);             // morph reached its marks; real view revealed beneath
  const [scroll, setScroll] = useS(0);                 // fan scroll position (float index)
  const [now, setNow] = useS(new Date());
  const [canvasSize, setCanvasSize] = useS({ w: 1200, h: 700 });
  const canvasRef = useR(null);
  const canvasRoRef = useR(null);
  const snapTimer = useR(null);
  const pressRef = useR(null);
  const posRef = useR(0);      // rendered fan-scroll position
  const targetRef = useR(0);   // fan-scroll target (lerped toward)
  const rafRef = useR(null);   // active scroll rAF handle

  const [session, setSession] = useS(() => loadSession());
  useE(() => { saveSession(session); }, [session]);

  /* live-run resume: if the app closed mid-run, a persisted snapshot brings
     the timer straight back up (its own start-timestamp is authoritative —
     see Live.jsx) instead of losing the in-progress task. */
  const [liveRunResume, setLiveRunResume] = useS(() => loadLiveRun());
  const [inLive, setInLive] = useS(() => !!liveRunResume);
  const [liveSession, setLiveSession] = useS(() => liveRunResume ? liveRunResume.queueIds : []);
  const [liveMode, setLiveMode] = useS(() => (liveRunResume && liveRunResume.isSession === false) ? 'single' : 'session');

  const [sessionTitle, setSessionTitle] = useS(() => loadSessionTitle());
  useE(() => { saveSessionTitle(sessionTitle); }, [sessionTitle]);
  const [sessionBudget, setSessionBudget] = useS(() => loadSessionBudget());
  useE(() => { saveSessionBudget(sessionBudget); }, [sessionBudget]);
  const [budgetPresets, setBudgetPresets] = useS(() => loadBudgetPresets());
  useE(() => { saveBudgetPresets(budgetPresets); }, [budgetPresets]);
  function saveBudgetPreset(preset) { setBudgetPresets((p) => [...p, { id: 'b' + Date.now(), ...preset }]); }
  function deleteBudgetPreset(id) { setBudgetPresets((p) => p.filter((x) => x.id !== id)); }
  const [cockpitTitle, setCockpitTitle] = useS(() => loadCockpitTitle());
  useE(() => { saveCockpitTitle(cockpitTitle); }, [cockpitTitle]);

  /* gamification: current under-time streak (persisted) + captured session history */
  const [streak, setStreak] = useS(() => loadStreak());
  useE(() => { saveStreak(streak); }, [streak]);
  const [sessionLog, setSessionLog] = useS(() => loadSessionLog());
  useE(() => { saveSessionLog(sessionLog); }, [sessionLog]);
  function logSession(rec) { setSessionLog(l => [rec, ...l]); }

  useE(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);

  useE(() => {
    document.documentElement.dataset.bg = settings.bg;
    document.documentElement.dataset.density = 'comfortable';
    document.documentElement.dataset.texture = 'grid';
    document.documentElement.dataset.frames = 'on';
    applyAccent3(settings.accent, settings.bg === 'light');
  }, [settings.bg, settings.accent]);

  // measure the canvas region. A callback ref re-measures whenever the canvas
  // node (re)mounts — the canvas unmounts while Live/Builder is open, so the
  // plain []-effect version never re-ran and (worse) the old ResizeObserver
  // fired a 0×0 size as the node detached, collapsing pivot.y to 0 and glitching
  // the whole fan on return. We now ignore zero sizes and re-bind on remount.
  // measure the canvas region. The node is held in STATE (not just a ref) so the
  // observer effect below re-runs whenever the canvas (re)mounts — the canvas
  // unmounts while Live/Builder is open — and its cleanup is always paired with
  // the observer it created. Zero sizes (mid-detach) are ignored.
  const [canvasEl, setCanvasEl] = useS(null);
  const setCanvasNode = useCb((node) => { canvasRef.current = node; setCanvasEl(node); }, []);
  useE(() => {
    if (!canvasEl) return;
    const measure = () => {
      const w = canvasEl.clientWidth, h = canvasEl.clientHeight;
      if (w > 0 && h > 0) setCanvasSize(s => (s.w === w && s.h === h) ? s : { w, h });
    };
    measure();
    const raf = requestAnimationFrame(measure); // again after flex layout settles
    let ro = null;
    if (window.ResizeObserver) { ro = new ResizeObserver(measure); ro.observe(canvasEl); }
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure); if (ro) ro.disconnect(); };
  }, [canvasEl]);

  const sessionItems = useM(() => {
    const map = {};
    worlds.forEach(w => w.tasks.forEach(tk => { map[tk.id] = { task: tk, world: w }; }));
    return session.map(id => map[id]).filter(Boolean);
  }, [session, worlds]);
  const sessionWorldOf = useM(() => { const m = {}; sessionItems.forEach(x => { m[x.task.id] = x.world; }); return m; }, [sessionItems]);
  const sessionRemainMins = useM(() => sessionItems.reduce((s, x) => s + Math.max(0, (x.task.estimate + (x.task.extraMin || 0)) - Math.round((x.task.spent || 0) / 60)), 0), [sessionItems]);
  const sessionEnds = useM(() => endClock(sessionRemainMins), [sessionRemainMins]);
  const sessionWorld = useM(() => ({
    id: '__session', name: (sessionTitle.trim() || 'SESSION').toUpperCase(), codename: 'RUN QUEUE',
    sector: '◈ SESSION', color: settings.accent, x: 0.5, y: 0.5, depth: 1, isSession: true,
    tasks: sessionItems.map(x => x.task),
  }), [sessionTitle, settings.accent, sessionItems]);
  const activeWorld = focusId === '__session' ? sessionWorld : worlds.find(w => w.id === focusId);

  const totals = useM(() => {
    let mins = 0, tasks = 0, done = 0;
    worlds.forEach(w => w.tasks.forEach(tk => { mins += tk.estimate; tasks++; if (tk.done) done++; }));
    return { mins, tasks, done };
  }, [worlds]);

  // fan geometry, derived from the measured canvas
  const pivot = useM(() => {
    const w = canvasSize.w;
    const k = Math.max(0, Math.min(1, (w - 380) / 320)); // keep in sync with geom's narrow-factor
    return { x: Math.max(96 + 36 * k, Math.min(196, w * 0.16)), y: canvasSize.h * 0.5 };
  }, [canvasSize]);
  const geom = useM(() => {
    const h = canvasSize.h, w = canvasSize.w;
    // Fit BOTH axes. The arc radius takes what the height offers, but never so much
    // width that the focused tile gets squeezed or clipped: the centre tile is the
    // arc's rightmost point, its right edge at pivot.x + R + cardW×(1.05 while dragging).
    // GUTTER keeps it clear of the session dock — a flex sibling flush against the
    // canvas's clipped (overflow:hidden) right edge. On narrow canvases the whole left
    // ensemble (pivot, radius floor, gutter, card floor) scales down smoothly so the
    // tile always keeps a readable width with its controls inside.
    const k = Math.max(0, Math.min(1, (w - 380) / 320)); // 0 at ≤380px … 1 at ≥700px
    const px = Math.max(96 + 36 * k, Math.min(196, w * 0.16)); // mirrors the pivot formula
    const GUTTER = 20 + 12 * k;
    const minCard = 208 + 24 * k;                            // smallest width the tile's controls fit in
    const wantCard = Math.max(minCard, Math.min(400, w * 0.38)); // a comfortable tile width
    const Rw = w - px - GUTTER - wantCard * 1.05;            // radius the width can afford
    const R = Math.max(96 + 32 * k, Math.min(320, Math.min(h * 0.54, Rw)));
    const maxCardW = (w - px - R - GUTTER) / 1.05;    // hard ceiling: never under the dock
    let cardW = Math.min(460, Math.min(w * 0.38, maxCardW));
    cardW = Math.max(Math.min(minCard, maxCardW), cardW); // floor, but the ceiling always wins
    // step sized so adjacent cards keep a comfortable vertical gap near centre
    const stepRad = Math.min(0.5, Math.max(0.32, 104 / R));
    const maxReach = Math.max(110, h / 2 - 58);
    const maxAngle = Math.asin(Math.min(0.95, maxReach / R));
    const vis = Math.max(1.5, maxAngle / stepRad);
    const spacing = Math.max(54, R * stepRad);
    return { R, cardW, stepRad, vis, spacing };
  }, [canvasSize]);

  const openCount = activeWorld ? activeWorld.tasks.filter(tk => !tk.done && !tk.archived).length : 0;
  const maxScroll = Math.max(0, openCount); // +1 add node → last index = openCount

  function clampScroll(v) { return Math.max(0, Math.min(maxScroll, v)); }

  // ── rAF-eased fan scroll ─────────────────────────────────────────
  // posRef = the position actually rendered; targetRef = where it's heading.
  // Each frame we lerp pos toward target, so wheel/keys glide and the cards
  // track the value at 60fps with NO per-card CSS transition (kills the lag
  // that made the fan feel like wading through molasses). Drag sets pos 1:1.
  function runScrollRAF() {
    if (rafRef.current != null) return;
    const tick = () => {
      const diff = targetRef.current - posRef.current;
      if (Math.abs(diff) < 0.0016) {
        posRef.current = targetRef.current;
        setScroll(posRef.current);
        rafRef.current = null;
        return;
      }
      posRef.current += diff * 0.2;
      setScroll(posRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }
  function setScrollTarget(v) { targetRef.current = clampScroll(v); runScrollRAF(); }
  function setScrollNow(v) {
    const c = clampScroll(v);
    if (rafRef.current != null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    posRef.current = c; targetRef.current = c; setScroll(c);
  }
  function scheduleSnap() {
    if (snapTimer.current) clearTimeout(snapTimer.current);
    snapTimer.current = setTimeout(() => setScrollTarget(Math.round(targetRef.current)), 130);
  }
  useE(() => () => { if (rafRef.current != null) cancelAnimationFrame(rafRef.current); }, []);

  // Centre the fan on the middle open task of a world, so cards sit ABOVE and
  // below the focused one on entry (instead of starting at the first task with
  // empty space above). Sets the position directly — the new world's clamp range
  // becomes correct on the next render.
  function fanToMiddle(id) {
    const w = id === '__session' ? sessionWorld : worlds.find(x => x.id === id);
    const openN = w ? w.tasks.filter(tk => !tk.done && !tk.archived).length : 0;
    const mid = Math.floor(openN / 2);
    if (rafRef.current != null) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    posRef.current = mid; targetRef.current = mid; setScroll(mid);
  }

  /* nav */
  // Resting seat (centre + on-screen size) of a world on the ring — the morph's
  // landing/launch point. Mirrors OrbitRing's base layout (no drift) for that index.
  function ringRestPoint(id) {
    const i = worlds.findIndex(w => w.id === id);
    if (i < 0) return { x: pivot.x, y: pivot.y, size: 140 };
    const g = ringGeom(canvasSize.w, canvasSize.h);
    const p = ringPoint(ringTheta0(i, worlds.length), g);
    const mins = worlds[i].tasks.reduce((s, t) => s + t.estimate, 0);
    return { x: p.x, y: p.y, size: orbRingR(mins) * 2 * p.scale };
  }

  // Read on-screen centre+size of every orb currently in the DOM, keyed by world id.
  function readOrbRects(attr) {
    const cr = canvasRef.current && canvasRef.current.getBoundingClientRect();
    const map = {};
    if (!cr) return map;
    canvasRef.current.querySelectorAll(`[${attr}]`).forEach(n => {
      const id = n.getAttribute(attr);
      const b = n.getBoundingClientRect();
      map[id] = { x: b.left + b.width / 2 - cr.left, y: b.top + b.height / 2 - cr.top, size: Math.max(b.width, b.height) };
    });
    return map;
  }
  // The world-rail slot a world lands in when `selIdx` is focused.
  function railSlot(i, selIdx) {
    return {
      x: pivot.x,
      y: pivot.y + (i - selIdx) * RAIL_STEP,
      size: (i === selIdx ? RAIL_SEL_R : RAIL_SML_R) * 2,
    };
  }

  function selectWorld(id, e) {
    if (id === focusId) { setStatsOpen(true); return; }      // re-tap the active world → stats
    if (focusId) { setFocusId(id); setStatsOpen(false); fanToMiddle(id); return; } // switch worlds (rail)
    // orbit → world: every world flies from its ring seat into the world view
    if (!canvasRef.current || prefersReducedMotion()) { setFocusId(id); setStatsOpen(false); fanToMiddle(id); return; }
    const selIdx = worlds.findIndex(w => w.id === id);
    const fromMap = readOrbRects('data-orb-id');
    const items = worlds.map((w, i) => ({
      worldId: w.id,
      from: fromMap[w.id] || ringRestPoint(w.id),
      to: railSlot(i, selIdx),
    }));
    setTrans({ dir: 'in', selectedId: id, items });
  }
  function backToOrbit() {
    if (!focusId) { setFocusId(null); setStatsOpen(false); return; }
    if (focusId === '__session' || prefersReducedMotion() || !canvasRef.current) { setFocusId(null); setStatsOpen(false); setTrans(null); return; }
    // world → orbit: every world flies from its rail slot back onto the ring
    const wid = focusId;
    const selIdx = worlds.findIndex(w => w.id === wid);
    const fromMap = readOrbRects('data-world');
    const items = worlds.map((w, i) => ({
      worldId: w.id,
      from: fromMap[w.id] || railSlot(i, selIdx),
      to: ringRestPoint(w.id),
    }));
    setStatsOpen(false);
    setFocusId(null);
    setTrans({ dir: 'out', selectedId: wid, items });
  }
  // switch the open world without the "same id → stats" behaviour (used by the rail)
  function focusWorldId(id) { if (id !== focusId) { setFocusId(id); setStatsOpen(false); fanToMiddle(id); } }

  // wheel + drag + keys on the fan canvas, only while a world is open
  function onCanvasWheel(e) {
    if (!focusId) return;
    setScrollTarget(targetRef.current + e.deltaY * 0.0045);
    scheduleSnap();
  }
  function onCanvasPointerDown(e) {
    if (!focusId) return;
    pressRef.current = { x: e.clientX, y: e.clientY, scroll: posRef.current, moved: false, onCard: !!(e.target.closest && (e.target.closest('[data-fan-card]') || e.target.closest('[data-task-overlay]'))) };
  }
  function onCanvasPointerMove(e) {
    const p = pressRef.current;
    if (!p || !focusId) return;
    const dy = e.clientY - p.y, dx = e.clientX - p.x;
    if (!p.moved && Math.abs(dy) + Math.abs(dx) > 5) p.moved = true;
    if (p.moved && !p.onCard) setScrollNow(p.scroll - dy / geom.spacing);
  }
  function onCanvasPointerUp() {
    const p = pressRef.current; pressRef.current = null;
    if (!p || !focusId) return;
    // drag-release → snap to nearest card. A plain click no longer exits —
    // worlds are switched from the sidebar; the back button zooms out.
    if (p.moved && !p.onCard) setScrollTarget(Math.round(targetRef.current));
  }
  useE(() => {
    if (!focusId) return;
    const onKey = (e) => {
      const overlayOpen = statsOpen || !!document.querySelector('[data-task-overlay]');
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target && e.target.tagName);
      if (e.key === 'Escape') {
        if (overlayOpen) return;   // overlay handles its own Escape
        backToOrbit();
      }
      else if (overlayOpen || typing) return;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setScrollTarget(Math.round(targetRef.current) + 1); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setScrollTarget(Math.round(targetRef.current) - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusId, statsOpen, maxScroll]);

  /* task CRUD */
  function updateTask(taskId, patch) { setWorlds(ws => ws.map(w => ({ ...w, tasks: w.tasks.map(tk => tk.id === taskId ? { ...tk, ...patch } : tk) }))); }
  function updateWorld(worldId, patch) { setWorlds(ws => ws.map(w => w.id === worldId ? { ...w, ...patch } : w)); }
  function addTask(payload) {
    if (!focusId) return null;
    const id = 'n' + Math.random().toString(36).slice(2, 8);
    setWorlds(ws => ws.map(w => w.id === focusId ? { ...w, tasks: [...w.tasks, { id, done: false, ...payload }] } : w));
    return id;
  }
  function deleteTask(taskId) {
    setWorlds(ws => ws.map(w => ({ ...w, tasks: w.tasks.filter(tk => tk.id !== taskId) })));
    setSession(s => s.filter(id => id !== taskId));
  }
  /* drag-reorder an OPEN task to a new position within its world's open list */
  function reorderTask(taskId, toIdx) {
    setWorlds(ws => ws.map(w => {
      if (!w.tasks.some(tk => tk.id === taskId)) return w;
      const open = w.tasks.filter(tk => !tk.done && !tk.archived);
      const rest = w.tasks.filter(tk => tk.done || tk.archived);
      const fi = open.findIndex(tk => tk.id === taskId);
      if (fi < 0) return w;
      const arr = open.slice();
      const [m] = arr.splice(fi, 1);
      arr.splice(Math.max(0, Math.min(arr.length, toIdx)), 0, m);
      return { ...w, tasks: [...arr, ...rest] };
    }));
  }

  /* session plan */
  function addToSession(id) { setSession(s => s.includes(id) ? s : [...s, id]); }
  function removeFromSession(id) { setSession(s => s.filter(x => x !== id)); }
  function clearSession() { setSession([]); }
  function reorderSession(from, to) {
    setSession(s => { if (from === to || from < 0 || to < 0 || from >= s.length || to >= s.length) return s; const next = s.slice(); const [m] = next.splice(from, 1); next.splice(to, 0, m); return next; });
  }

  /* live */
  function goLive() { if (!session.length) return; setLiveRunResume(null); setLiveSession(session); setLiveMode('session'); setInLive(true); }
  function startTaskNow(taskId) { setLiveRunResume(null); setLiveSession([taskId]); setLiveMode('single'); setInLive(true); }
  function exitLive() { setInLive(false); setLiveRunResume(null); clearLiveRun(); }
  function exitLiveToOrbit() { setInLive(false); setFocusId(null); setLiveRunResume(null); clearLiveRun(); }
  function completeFromLive(taskId, done, meta = {}) {
    updateTask(taskId, { done, ...(done ? { completedAt: Date.now(), ...meta } : {}) });
    if (done && meta.streakAt != null) setStreak(meta.streakAt);
    setSession(s => s.filter(id => id !== taskId));
  }

  /* new world */
  function createWorld({ name, codename, color }) {
    const id = 'w' + Math.random().toString(36).slice(2, 8);
    const xy = pickPos(worlds);
    const letters = 'ABCDEFGHIJKLMNOP';
    setWorlds(ws => [...ws, {
      id, name, codename, sector: `${letters[ws.length] || 'X'}·${String(ws.length + 1).padStart(2, '0')}`,
      color: color || chironBrightHue(ws.map(w => w.color)),
      x: xy.x, y: xy.y, depth: 0.7, tasks: [],
    }]);
    return id;
  }
  function deleteWorld(worldId) {
    const w = worlds.find(x => x.id === worldId);
    const taskIds = w ? w.tasks.map(t => t.id) : [];
    setWorlds(ws => ws.filter(x => x.id !== worldId));
    if (taskIds.length) setSession(s => s.filter(id => !taskIds.includes(id)));
    setStatsOpen(false);
    if (focusId === worldId) { setFocusId(null); setTrans(null); }
  }

  const sysTime = now.toISOString().slice(11, 19);
  const focused = !!focusId;

  return (
    <div data-canvas style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--bg-0)' }}>
      {inLive ? (
        <LiveView
          session={liveSession} allWorlds={worlds}
          onExit={exitLive} onExitToOrbit={exitLiveToOrbit}
          streak={streak} sessionTitle={sessionTitle} onSessionEnd={logSession}
          onComplete={completeFromLive}
          onLogTime={(id, spent) => updateTask(id, { spent })}
          onEditTask={updateTask}
          onDeleteTask={(id) => { deleteTask(id); exitLive(); }}
          isSession={liveMode === 'session'} tweaks={settings}
          resume={liveRunResume} onPersist={saveLiveRun} />
      ) : (
        <>
          <TopBar
            worlds={worlds} totals={totals} sysTime={sysTime}
            focusWorld={activeWorld} onBackToOrbit={backToOrbit}
            cockpitTitle={cockpitTitle} onRenameCockpit={setCockpitTitle}
            sessionTitle={sessionTitle} onRenameSession={setSessionTitle}
            budgetMins={sessionBudget} onBudgetChange={setSessionBudget}
            budgetPresets={budgetPresets} onSaveBudgetPreset={saveBudgetPreset} onDeleteBudgetPreset={deleteBudgetPreset}
            sessionQueuedMins={sessionRemainMins} sessionEnds={sessionEnds}
            sessionCount={sessionItems.length} onGoLive={goLive}
            streak={streak} settings={settings} onChangeBg={setBg} onChangeAccent={setAccent}
            onOpenStats={() => setStatsOpen(true)} onRename={updateWorld} />

          {/* THE UNIVERSE + SESSION DOCK — canvas left, session builder right */}
          <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <div
            data-screen-label={focused ? 'World · task fan' : 'Orbit'}
            ref={setCanvasNode}
              onWheel={onCanvasWheel}
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
              style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', cursor: focused ? 'grab' : 'auto' }}>

              {/* ambient decor */}
              <div style={{
                position: 'absolute', inset: 0, pointerEvents: 'none',
                opacity: focused ? 0.45 : 1, filter: focused ? 'blur(2px)' : 'none', transition: 'opacity 380ms ease, filter 380ms ease',
              }}>
                <div style={{ position: 'absolute', left: '50%', top: '50%', width: 1, height: 1 }}>
                  <div style={{ position: 'absolute', left: -300, top: 0, width: 600, height: 1, background: 'linear-gradient(to right, transparent, var(--border-1), transparent)' }} />
                  <div style={{ position: 'absolute', left: 0, top: -300, width: 1, height: 600, background: 'linear-gradient(to bottom, transparent, var(--border-1), transparent)' }} />
                </div>
                {focused && [180, 320, 460].map((rr, i) => (
                  <div key={rr} style={{ position: 'absolute', left: '50%', top: '50%', width: rr * 2, height: rr * 2, borderRadius: '50%', border: '1px dashed var(--border-1)', opacity: 0.4 - i * 0.08, transform: 'translate(-50%, -50%)' }} />
                ))}
                <div style={{ position: 'absolute', left: 0, right: 0, height: 2, background: 'linear-gradient(to bottom, transparent, var(--accent-glow), transparent)', animation: 'scan 8s linear infinite' }} />
              </div>

              {/* ORBIT — worlds drifting on the satin ring (overview only) */}
              {!focused && (
                <div style={{ position: 'absolute', inset: 0, pointerEvents: trans ? 'none' : 'auto' }}>
                  <OrbitRing worlds={worlds} canvasSize={canvasSize} motion="drift" onSelect={selectWorld} hideAll={!!trans && !landed} frozen={!!trans} />
                  {/* add-world hub at the ring's core — the wrapper must stay
                      pointer-transparent so it never blankets the canvas and
                      eats clicks meant for back-of-ring orbs (which sit below
                      this z-index). GhostAdd re-enables pointer events on just
                      its own button. */}
                  <div data-ghost-add style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 70 }}>
                    <GhostAdd x={0.5} y={0.53} onCreate={createWorld} hidden={!!trans} />
                  </div>
                </div>
              )}

              {/* MORPH — every world icon flying between its ring seat and its world-view slot.
                  Lands on the real seats, then cross-dissolves into the real view (no flicker). */}
              {trans && (
                <TransitionLayer
                  items={trans.items} worlds={worlds} selectedId={trans.selectedId}
                  onLand={() => {
                    if (trans.dir === 'in') { setFocusId(trans.selectedId); setStatsOpen(false); fanToMiddle(trans.selectedId); }
                    else { setLanded(true); }
                  }}
                  onDone={() => { setTrans(null); setLanded(false); }} />
              )}

              {/* WORLD RAIL — worlds as circles; the selected pops out big, fan wraps it */}
              {focused && focusId !== '__session' && (
                <WorldRail worlds={worlds} focusId={focusId} pivot={pivot} onFocus={focusWorldId} onOpenStats={() => setStatsOpen(true)} sessionWorld={sessionWorld} onSessionPrimary={goLive} />
              )}

              {/* FAN — the focused world's tasks (or the session run) */}
              {activeWorld && (
                <TaskFan
                  world={activeWorld} pivot={pivot} scroll={scroll} geom={geom}
                  sessionIds={session}
                  sessionMode={!!activeWorld.isSession}
                  worldForTask={activeWorld.isSession ? (tk => sessionWorldOf[tk.id] || activeWorld) : null}
                  onSessionAddMore={backToOrbit}
                  onStartNow={startTaskNow} onAdd={addToSession} onRemove={removeFromSession}
                  onUpdateTask={updateTask} onDeleteTask={deleteTask} onAddTask={addTask}
                  onReorder={reorderTask} onCenterCard={(i) => setScrollTarget(i)} />
              )}

              {/* hint */}
              {focused && (
                <div className="label" style={{ position: 'absolute', left: '50%', bottom: 14, transform: 'translateX(-50%)', fontSize: 8.5, color: 'var(--text-3)', letterSpacing: '0.18em', pointerEvents: 'none', textAlign: 'center' }}>
                  DRAG A TILE TO REORDER · TAP ＋ TO QUEUE IT INTO THE SESSION →
                </div>
              )}

              {/* SESSION PILL — orbit-level shortcut to the built session */}
              {!focused && !trans && sessionItems.length > 0 && (
                <OrbitSessionPill count={sessionItems.length} mins={sessionRemainMins} ends={sessionEnds} title={sessionTitle} onGoLive={goLive} />
              )}
          </div>

          {/* SESSION DOCK — the one place a session is built; beside the task fan */}
          {focused && (
            <SessionDock
              items={sessionItems}
              title={sessionTitle} onRenameTitle={setSessionTitle}
              budgetMins={sessionBudget} onBudgetChange={setSessionBudget}
              budgetPresets={budgetPresets} onSaveBudgetPreset={saveBudgetPreset} onDeleteBudgetPreset={deleteBudgetPreset}
              onRemove={removeFromSession} onClear={clearSession}
              onReorder={reorderSession} onGoLive={goLive}
              lastSession={sessionLog[0] || null}
            />
          )}
          </div>

        </>
      )}

      {statsOpen && activeWorld && (
        <StatsOverlay world={activeWorld} onClose={() => setStatsOpen(false)} onRename={updateWorld} onUpdateTask={updateTask} onDeleteTask={deleteTask} onDeleteWorld={deleteWorld} />
      )}
    </div>
  );
}

function pickPos(existing) {
  let best = { x: 0.5, y: 0.5 }, bestDist = -1;
  for (let i = 0; i < 30; i++) {
    const x = 0.15 + Math.random() * 0.7, y = 0.2 + Math.random() * 0.6;
    let minD = 99; existing.forEach(w => { const d = Math.hypot(w.x - x, w.y - y); if (d < minD) minD = d; });
    if (minD > bestDist) { bestDist = minD; best = { x, y }; }
  }
  return best;
}

export default App3;
