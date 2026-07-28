// Live cockpit: big timer, HUD context, pause/done accountability.
//
// Timer model: `accumSecRef` holds seconds already committed for the current
// task (from prior runs/pauses); `runStartedAtRef` holds the timestamp the
// current run segment began, or null while not actively running. Displayed
// elapsed time is always DERIVED as accumSec + (now - runStartedAt) — never a
// decrementing counter — so it can't drift under setInterval throttling, and
// a value that's recomputed from a wall-clock timestamp survives backgrounding
// and a full page reload (see the `resume` prop) without any special-casing.

import React, { useState as useStateL, useEffect as useEffectL, useRef as useRefL, useMemo as useMemoL } from 'react';
import ReactDOM from 'react-dom';
import { inkOf } from '../lib/color.js';
import { fmtDuration, fmtClock } from '../lib/format.js';
import { Telemetry } from './Orbit.jsx';
import { EditTaskCard } from './World.jsx';

// hex -> rgba helper
function hexA(hex, a) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// Sleek completion "pop" — a spring-in glowing checkmark, two shockwave rings,
// a soft core flash and a tight ring of sparks in the world colour. Canvas-
// based, self-cleaning, ~0.8s. Colours: [worldColor, tintColor].
function firePop(colors) {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483600';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const W = window.innerWidth, H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cx = W / 2, cy = H * 0.46;
  const accent = (colors && colors[0]) || '#7FFFB8';
  const accent2 = (colors && colors[1]) || '#E6F4E8';
  const R = Math.max(94, Math.min(W, H) * 0.15);

  const N = 18;
  const sparks = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    sparks.push({ a, len: R * (0.16 + Math.random() * 0.12), reach: R * (1.0 + Math.random() * 0.55), w: i % 4 === 0 ? 2.5 : 1.5, color: i % 3 === 0 ? accent2 : accent });
  }

  const D = 820;
  const start = performance.now();
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

  function draw(now) {
    const t = Math.min(1, (now - start) / D);
    ctx.clearRect(0, 0, W, H);

    for (let k = 0; k < 2; k++) {
      const rt = t * 1.12 - k * 0.14;
      if (rt > 0 && rt < 1) {
        const rr = R * 0.28 + easeOut(rt) * R * (2.1 - k * 0.55);
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.strokeStyle = k === 0 ? accent : accent2;
        ctx.globalAlpha = Math.max(0, 1 - rt) * (0.55 - k * 0.2);
        ctx.lineWidth = (1 - rt) * 3 + 0.5; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if (t < 0.5) {
      const ft = t / 0.5;
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (0.7 + ft * 0.9));
      const a = (1 - ft) * 0.5;
      gr.addColorStop(0, hexA(accent, a)); gr.addColorStop(0.55, hexA(accent, a * 0.35)); gr.addColorStop(1, hexA(accent, 0));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }

    const st = Math.min(1, t / 0.55);
    for (const s of sparks) {
      const d = R * 0.4 + easeOut(st) * s.reach;
      const ox = Math.cos(s.a), oy = Math.sin(s.a);
      ctx.globalAlpha = Math.max(0, 1 - st) * 0.9;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx + ox * d, cy + oy * d); ctx.lineTo(cx + ox * (d - s.len), cy + oy * (d - s.len)); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (t > 0.04) {
      const ct = Math.min(1, (t - 0.04) / 0.42);
      const scale = easeOutBack(ct);
      const fade = t > 0.82 ? Math.max(0, 1 - (t - 0.82) / 0.18) : 1;
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(scale, scale);
      ctx.beginPath(); ctx.arc(0, 0, R * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = hexA(accent, 0.16); ctx.globalAlpha = fade; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = accent; ctx.globalAlpha = fade * 0.85; ctx.stroke();
      const cp = easeOut(Math.min(1, ct * 1.25));
      const a0 = { x: -R * 0.28, y: R * 0.03 }, a1 = { x: -R * 0.05, y: R * 0.25 }, a2 = { x: R * 0.32, y: -R * 0.22 };
      const s1 = dist(a0, a1), s2 = dist(a1, a2), tot = s1 + s2, cur = cp * tot;
      ctx.globalAlpha = fade; ctx.strokeStyle = accent; ctx.lineWidth = R * 0.1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.shadowColor = accent; ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y);
      if (cur <= s1) { const f = cur / s1; ctx.lineTo(a0.x + (a1.x - a0.x) * f, a0.y + (a1.y - a0.y) * f); }
      else { ctx.lineTo(a1.x, a1.y); const f = (cur - s1) / s2; ctx.lineTo(a1.x + (a2.x - a1.x) * f, a1.y + (a2.y - a1.y) * f); }
      ctx.stroke();
      ctx.restore();
    }

    if (t < 1) requestAnimationFrame(draw); else canvas.remove();
  }
  requestAnimationFrame(draw);
}

function LiveView({ session, allWorlds, onExit, onExitToOrbit, onComplete, onLogTime, onEditTask, onDeleteTask, isSession = true, streak = 0, sessionTitle = '', onSessionEnd, tweaks, resume, onPersist }) {
  const eff = (t) => (t.estimate + (t.extraMin || 0)) * 60;
  // Seconds left for a task, accounting for time already spent in a prior (stopped) run.
  const startRemaining = (t) => eff(t) - (t.spent || 0);

  // Snapshot the queue once at mount — completing a task removes it from the
  // app's session, so we must NOT recompute or the live index would shift.
  const [queue, setQueue] = useStateL(() => {
    const map = {};
    allWorlds.forEach((w) => w.tasks.forEach((t) => map[t.id] = { task: t, world: w }));
    const ids = resume ? resume.queueIds : session;
    return ids.map((id) => map[id]).filter(Boolean);
  });

  const [idx, setIdx] = useStateL(() => resume ? resume.idx : 0);
  // accumSec: seconds already committed for the CURRENT task. runStartedAt:
  // timestamp the current run segment began, or null while not running.
  const accumSecRef = useRefL(resume ? resume.accumSec : (queue[0] ? (queue[0].task.spent || 0) : 0));
  const runStartedAtRef = useRefL(resume ? resume.runStartedAt : null);
  const [now, setNow] = useStateL(() => Date.now());

  const [paused, setPaused] = useStateL(resume ? resume.paused : false);
  const [pauseStart, setPauseStart] = useStateL(resume ? resume.pauseStart : null);
  const [pauseElapsed, setPauseElapsed] = useStateL(0); // seconds spent in current pause
  const [actualMs, setActualMs] = useStateL(resume ? resume.actualMs : {}); // taskId -> elapsed seconds
  const [focusRatings, setFocusRatings] = useStateL(resume ? resume.focusRatings : {});
  const [qualityRatings, setQualityRatings] = useStateL(resume ? resume.qualityRatings : {});
  const [stopReasons, setStopReasons] = useStateL(resume ? resume.stopReasons : {});
  const [pauseReasons, setPauseReasons] = useStateL(resume ? resume.pauseReasons : {}); // taskId -> [reason, ...]
  const [showDone, setShowDone] = useStateL(false);
  const [popping, setPopping] = useStateL(false); // completion pop is playing → hide the cockpit
  const [reviewDone, setReviewDone] = useStateL(false);
  const swapRef = useRefL(null);
  const fromHRef = useRefL(null);
  const [showStop, setShowStop] = useStateL(false);
  const [showPause, setShowPause] = useStateL(false);
  const [showSwitch, setShowSwitch] = useStateL(false);
  const [showDistraction, setShowDistraction] = useStateL(false);
  const [pauseReason, setPauseReason] = useStateL(resume ? resume.pauseReason : null);
  const [breakEnded, setBreakEnded] = useStateL(false);
  const [showEdit, setShowEdit] = useStateL(false);
  const [awaitingStart, setAwaitingStart] = useStateL(resume ? resume.awaitingStart : false);
  const [finished, setFinished] = useStateL(false);
  const [runPauses, setRunPauses] = useStateL(resume ? resume.runPauses : 0); // pauses during the CURRENT run — 0 at completion = CLEAN RUN (+5)
  const aggRef = useRefL(resume ? resume.agg : { pts: 0, done: 0, clean: 0, bestStreak: 0, bankedMin: 0 });
  const startedAtRef = useRefL(resume ? resume.startedAt : Date.now());
  const sessionLoggedRef = useRefL(false);

  const current = queue[idx];

  // The clock only runs while none of these overlays/holds are active — the
  // single source of truth for both the visible ring/digits AND the commit
  // bookkeeping below.
  const running = !paused && !finished && !showDone && !showStop && !showPause && !showEdit && !awaitingStart;

  // Ticks a re-render every second while running (purely so the derived clock
  // advances on screen) and commits real elapsed wall-clock time into
  // accumSecRef the instant `running` goes false — a resume later (or a
  // recompute after the tab was backgrounded/throttled) is then just
  // `accumSec + (Date.now() - runStartedAt)`, always correct regardless of
  // how many interval ticks actually fired in between.
  useEffectL(() => {
    if (!running) return;
    if (runStartedAtRef.current == null) runStartedAtRef.current = Date.now();
    setNow(Date.now());
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(i);
      if (runStartedAtRef.current != null) {
        accumSecRef.current += (Date.now() - runStartedAtRef.current) / 1000;
        runStartedAtRef.current = null;
      }
    };
  }, [running]);

  // Also resync immediately when the tab regains visibility, so a long
  // background stint doesn't wait up to a second to catch up on screen.
  useEffectL(() => {
    const onVis = () => { if (!document.hidden) setNow(Date.now()); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // pause stopwatch — counts up the whole time the task is paused (keeps going after
  // END BREAK / INTERRUPTION OVER); only resets once RESUME un-pauses the task.
  useEffectL(() => {
    if (!paused || !pauseStart) { setPauseElapsed(0); return; }
    setPauseElapsed(Math.floor((Date.now() - pauseStart) / 1000));
    const i = setInterval(() => setPauseElapsed(Math.floor((Date.now() - pauseStart) / 1000)), 1000);
    return () => clearInterval(i);
  }, [paused, pauseStart]);

  // On save, smoothly "withdraw" the panel body from the tall slider form down
  // to the compact summary — one continuous height transition, no screen flick.
  React.useLayoutEffect(() => {
    const el = swapRef.current;
    if (!el || !reviewDone) return;
    const from = fromHRef.current;
    if (from == null) return;
    const to = el.scrollHeight;
    if (Math.abs(from - to) < 2) return;
    el.style.overflow = 'hidden';
    el.style.height = from + 'px';
    void el.offsetHeight;
    el.style.transition = 'height 560ms cubic-bezier(0.22,0.61,0.36,1)';
    el.style.height = to + 'px';
    const done = (e) => {
      if (e.target !== el || e.propertyName !== 'height') return;
      el.style.transition = ''; el.style.height = ''; el.style.overflow = '';
      el.removeEventListener('transitionend', done);
    };
    el.addEventListener('transitionend', done);
  }, [reviewDone]);

  // Session record — captured once per run, when the debrief shows (or on early stop).
  function buildSessionRecord() {
    const a = aggRef.current;
    return {
      id: 's' + Date.now().toString(36),
      title: (sessionTitle || '').trim(),
      startedAt: startedAtRef.current, endedAt: Date.now(),
      plannedSec: totalEstimate,
      actualSec: Object.values(actualMs).reduce((s, v) => s + v, 0),
      tasks: queue.length, done: a.done,
      pts: a.pts, bankedMin: a.bankedMin, cleanRuns: a.clean, bestStreak: a.bestStreak,
    };
  }
  useEffectL(() => {
    if (!finished || !isSession || sessionLoggedRef.current || !onSessionEnd) return;
    sessionLoggedRef.current = true;
    onSessionEnd(buildSessionRecord());
  }, [finished]);

  // Persist a restart-survivable snapshot on every durable transition (never
  // on the per-second tick — accumSec/runStartedAt only change on the
  // transitions below, and re-deriving elapsed time from a stored timestamp
  // needs no continuous writing).
  useEffectL(() => {
    if (!onPersist || finished || !current) return;
    onPersist({
      queueIds: queue.map((q) => q.task.id),
      idx,
      accumSec: accumSecRef.current,
      runStartedAt: runStartedAtRef.current,
      paused, pauseStart, pauseReason, runPauses, awaitingStart,
      actualMs, focusRatings, qualityRatings, pauseReasons, stopReasons,
      agg: aggRef.current, startedAt: startedAtRef.current, isSession,
    });
  }, [queue, idx, running, paused, pauseStart, pauseReason, runPauses, awaitingStart, actualMs, focusRatings, qualityRatings, pauseReasons, stopReasons]);

  if (!current) {
    return (
      <div style={{ padding: 40, color: 'var(--text-1)' }}>
        No tasks in session. <button onClick={onExit} style={{ color: 'var(--accent)' }}>Back</button>
      </div>
    );
  }

  const taskTotalSec = eff(current.task);
  const elapsedThis = accumSecRef.current + (runStartedAtRef.current != null ? Math.max(0, (now - runStartedAtRef.current) / 1000) : 0);
  const remaining = taskTotalSec - elapsedThis;
  const pct = Math.max(0, Math.min(1, elapsedThis / taskTotalSec));
  const overrun = remaining < 0;

  const totalEstimate = useMemoL(() => queue.reduce((s, x) => s + eff(x.task), 0), [queue]);
  const elapsedTotal = useMemoL(() => {
    let e = 0;
    for (let i = 0; i < idx; i++) e += eff(queue[i].task);
    e += taskTotalSec - remaining;
    return e;
  }, [queue, idx, remaining, taskTotalSec]);
  const totalRemaining = Math.max(0, totalEstimate - elapsedTotal);

  // ALL upcoming open tasks beyond the current one: first the rest of THIS
  // world's list, then the rest of every other world's list.
  const allUpcoming = useMemoL(() => {
    const inQueue = new Set(queue.map((x) => x.task.id));
    const out = [];
    const curWorld = current.world;
    const ci = curWorld.tasks.findIndex((t) => t.id === current.task.id);
    for (let i = ci + 1; i < curWorld.tasks.length; i++) {
      const t = curWorld.tasks[i];
      if (!t.done && !inQueue.has(t.id)) out.push({ task: t, world: curWorld });
    }
    for (const w of allWorlds) {
      if (w.id === curWorld.id) continue;
      for (const t of w.tasks) {
        if (!t.done && !inQueue.has(t.id)) out.push({ task: t, world: w });
      }
    }
    return out;
  }, [current, allWorlds, queue]);

  const upNext = useMemoL(() => allUpcoming.slice(0, 2), [allUpcoming]);

  const switchTargets = useMemoL(() => {
    const out = [];
    const seen = new Set([current.task.id]);
    for (let i = idx + 1; i < queue.length; i++) {
      const it = queue[i];
      if (it && !it.task.done && !seen.has(it.task.id)) { out.push(it); seen.add(it.task.id); }
    }
    if (!isSession) {
      for (const it of allUpcoming) {
        if (!seen.has(it.task.id)) { out.push(it); seen.add(it.task.id); }
      }
    }
    return out;
  }, [queue, idx, current, allUpcoming, isSession]);

  // Scoring: +1 pt/min banked under estimate — overtime costs NOTHING.
  // ×2 on banked points at a 2+ under-time streak · +5 CLEAN RUN (zero pauses).
  const reviewUnder = elapsedThis <= taskTotalSec;
  const reviewBanked = Math.round(Math.max(0, taskTotalSec - elapsedThis) / 60);
  const reviewStreakNext = reviewUnder ? streak + 1 : 0;
  const reviewMult = reviewStreakNext >= 2 && reviewBanked > 0 ? 2 : 1;
  const reviewClean = runPauses === 0;
  const reviewPts = reviewBanked * reviewMult + (reviewClean ? 5 : 0);

  function togglePause() {
    if (!paused) { setShowPause(true); return; }
    setPauseStart(null);
    setPaused(false);
    setPauseReason(null);
    setBreakEnded(false);
  }

  function confirmPause(reason, kind) {
    setPauseStart(Date.now());
    setPaused(true);
    setRunPauses((p) => p + 1); // clean-run bonus is lost for this task
    setPauseReason(kind || reason || null);
    setBreakEnded(false);
    if (reason) {
      setPauseReasons((p) => ({ ...p, [current.task.id]: [...(p[current.task.id] || []), reason] }));
    }
    setShowPause(false);
    setShowDistraction(false);
  }

  function markDone() {
    setPaused(true);
    setReviewDone(false);
    fromHRef.current = null;
    setPopping(true);
    firePop([current.world.color, '#E6F4E8']);
    setTimeout(() => { setShowDone(true); setPopping(false); }, 680);
  }

  function startTask() {
    setAwaitingStart(false);
    setRunPauses(0);
    setPaused(false);
    setPauseStart(null);
    setPauseReason(null);
    setBreakEnded(false);
  }

  // Persist the completion — points meta + optional ratings. Called once per
  // task by whichever review action closes it (log / skip / exit).
  function finalizeReview(ratings, note) {
    if (ratings) {
      if (ratings.focus != null) setFocusRatings((r) => ({ ...r, [current.task.id]: ratings.focus }));
      if (ratings.quality != null) setQualityRatings((r) => ({ ...r, [current.task.id]: ratings.quality }));
    }
    setActualMs((a) => ({ ...a, [current.task.id]: elapsedThis }));
    const review = ratings ? { focus: ratings.focus ?? null, quality: ratings.quality ?? null, speed: ratings.speed ?? null } : null;
    const meta = {
      actualSec: Math.max(0, Math.round(elapsedThis)),
      review,
      clean: reviewClean,
      streakAt: reviewStreakNext,
      pts: reviewPts,
    };
    if (note && note.trim()) meta.notes = note.trim();
    const a = aggRef.current;
    a.pts += reviewPts; a.done += 1;
    a.bankedMin += reviewBanked * reviewMult;
    if (reviewClean) a.clean += 1;
    if (reviewStreakNext > a.bestStreak) a.bestStreak = reviewStreakNext;
    onComplete(current.task.id, true, meta);
  }

  const hasNextTask = idx + 1 < queue.length;

  function reviewAdvance(ratings, note) {
    finalizeReview(ratings, note);
    setShowDone(false);
    if (hasNextTask) {
      const nxt = queue[idx + 1];
      setIdx(idx + 1);
      accumSecRef.current = nxt.task.spent || 0;
      runStartedAtRef.current = null;
      setPaused(false);
      setPauseStart(null);
      setRunPauses(0);
      setAwaitingStart(true); // hold — require explicit start
    } else if (isSession) {
      setFinished(true);
    } else {
      onExit();
    }
  }

  function reviewExitList(ratings, note) {
    finalizeReview(ratings, note);
    setShowDone(false);
    onExit();
  }

  function confirmStop(reason) {
    if (reason) setStopReasons((r) => ({ ...r, [current.task.id]: reason }));
    setActualMs((a) => ({ ...a, [current.task.id]: elapsedThis }));
    if (onLogTime) onLogTime(current.task.id, Math.max(0, elapsedThis));
    if (isSession && onSessionEnd && !sessionLoggedRef.current && aggRef.current.done > 0) {
      sessionLoggedRef.current = true;
      onSessionEnd(buildSessionRecord());
    }
    setShowStop(false);
    onExit();
  }

  function exitKeepingProgress() {
    if (onLogTime) onLogTime(current.task.id, Math.max(0, elapsedThis));
    setShowPause(false);
    setShowSwitch(false);
    setShowDistraction(false);
    onExit();
  }

  function exitToOrbit() {
    if (onLogTime) onLogTime(current.task.id, Math.max(0, elapsedThis));
    setShowPause(false);
    setShowSwitch(false);
    setShowDistraction(false);
    if (onExitToOrbit) onExitToOrbit(); else onExit();
  }

  // Switch live to another task. Logs the current task's cumulative time so it
  // can be resumed later, then jumps and starts running.
  function switchToTask(item) {
    if (!item || item.task.id === current.task.id) return;
    const spent = Math.max(0, Math.round(elapsedThis));
    if (onLogTime) onLogTime(current.task.id, spent);
    let nextQueue = queue.map((q, i) => i === idx ? { ...q, task: { ...q.task, spent } } : q);
    let targetIdx = nextQueue.findIndex((q) => q.task.id === item.task.id);
    if (targetIdx === -1) {
      nextQueue = [...nextQueue.slice(0, idx + 1), { task: item.task, world: item.world }, ...nextQueue.slice(idx + 1)];
      targetIdx = idx + 1;
    }
    setQueue(nextQueue);
    setIdx(targetIdx);
    accumSecRef.current = item.task.spent || 0;
    runStartedAtRef.current = null;
    setPaused(false);
    setPauseStart(null);
    setShowSwitch(false);
    setShowPause(false);
    setAwaitingStart(false);
    setRunPauses(0);
    setPauseReason(null);
    setBreakEnded(false);
  }

  // Live autosave for the detail panel — patches title/notes/tags/extraMin
  // without closing the panel. Elapsed time is derived from `extraMin` via
  // `eff()`, so an estimate/time-budget edit here can never desync the clock.
  function patchTaskLive(patch) {
    if (onEditTask) onEditTask(current.task.id, patch);
    setQueue((q) => q.map((item, i) => i === idx ? { ...item, task: { ...item.task, ...patch } } : item));
  }

  function resumeFromPanel() {
    setShowEdit(false);
    setPauseStart(null);
    setPaused(false);
  }

  // FINISHED screen
  if (finished) {
    const completed = aggRef.current.done;
    const totalActual = Object.values(actualMs).reduce((s, v) => s + v, 0);
    const avgFocus = Object.values(focusRatings).length ? Object.values(focusRatings).reduce((s, v) => s + v, 0) / Object.values(focusRatings).length : null;
    const avgQuality = Object.values(qualityRatings).length ? Object.values(qualityRatings).reduce((s, v) => s + v, 0) / Object.values(qualityRatings).length : null;
    return (
      <div className="live-enter" style={{
        position: 'absolute', inset: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--bg-0)',
        flexDirection: 'column', gap: 40, padding: 40,
      }}>
        <div style={{ position: 'absolute', top: 24, left: 24 }}>
          <div className="label label-accent" style={{ fontSize: 9 }}>CHIRON · SESSION CLOSED</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div className="label label-accent" style={{ fontSize: 11, letterSpacing: '0.4em', marginBottom: 24 }}>
            ◆ SESSION COMPLETE ◆
          </div>
          <div style={{
            fontSize: 96, fontWeight: 300, color: 'var(--accent)',
            fontFamily: 'var(--font-mono)', letterSpacing: '-0.02em',
            textShadow: '0 0 40px var(--accent-glow)',
          }}>
            {fmtClock(totalActual)}
          </div>
          <div className="label" style={{ fontSize: 10, marginTop: 8 }}>ACTUAL FOCUS TIME</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 44, padding: '20px 36px', border: '1px solid var(--accent)', background: 'var(--accent-glow)' }}>
          <Stat label="POINTS EARNED" value={`+${aggRef.current.pts}`} />
          <Stat label="TIME BANKED" value={fmtDuration(aggRef.current.bankedMin)} />
          <Stat label="CLEAN RUNS" value={`${aggRef.current.clean}/${aggRef.current.done}`} />
          <Stat label="BEST STREAK" value={aggRef.current.bestStreak >= 2 ? `${aggRef.current.bestStreak} · ×2` : String(aggRef.current.bestStreak)} />
        </div>
        <div style={{ display: 'flex', gap: 48, padding: '18px 36px', border: '1px solid var(--border-2)' }}>
          <Stat label="TASKS CLOSED" value={`${completed}/${queue.length}`} />
          <Stat label="ESTIMATE" value={fmtClock(totalEstimate)} />
          <Stat label="ACTUAL" value={fmtClock(totalActual)} />
          {avgFocus != null && <Stat label="AVG FOCUS" value={avgFocus.toFixed(1) + ' / 10'} />}
          {avgQuality != null && <Stat label="AVG QUALITY" value={avgQuality.toFixed(1) + ' / 10'} />}
        </div>
        <button onClick={onExit} style={{ padding: '14px 36px', border: '1px solid var(--accent)', color: 'var(--accent)', fontSize: 12, letterSpacing: '0.3em' }}>RETURN TO ORBIT →</button>
      </div>
    );
  }

  return (
    <div className="live-enter" style={{
      position: 'relative', width: '100%', height: '100%',
      background: 'radial-gradient(ellipse at center, var(--bg-1), var(--bg-0) 80%)',
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
    }}>
      {/* LIVE SIGNAL LINE */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 2, zIndex: 20,
        background: `linear-gradient(to right, transparent, ${overrun ? 'var(--danger)' : paused ? 'var(--warn)' : 'var(--accent)'}, transparent)`,
        boxShadow: `0 0 14px ${overrun ? 'var(--danger)' : paused ? 'var(--warn)' : 'var(--accent)'}`,
        animation: paused ? 'none' : 'liveLine 1.8s ease-in-out infinite',
        opacity: paused ? 0.4 : 1,
        pointerEvents: 'none',
      }} />
      {popping && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 150, background: 'radial-gradient(ellipse at center, var(--bg-1), var(--bg-0) 80%)', animation: 'overlayIn 160ms ease-out' }} />
      )}
      {/* TOP HUD */}
      <div style={{ padding: '14px 24px', display: 'flex', alignItems: 'center', gap: 16, borderBottom: '1px solid var(--border-1)' }}>
        <button onClick={exitKeepingProgress} title="Back to task list — keeps this task where it is"
          style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', padding: '4px 6px 4px 0', cursor: 'pointer', transition: 'opacity 140ms' }}
          onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.62'; }}
          onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}>
          <span style={{ color: 'var(--text-3)', fontSize: 13, lineHeight: 1, marginRight: -2 }}>‹</span>
          <div style={{ width: 14, height: 14, borderRadius: '50%', background: current.world.color, boxShadow: `0 0 8px ${current.world.color}` }} />
          <span className="label" style={{ color: current.world.color, fontSize: 10 }}>{current.world.sector} · {current.world.name}</span>
        </button>
        <div style={{ flex: 1 }} />
        <span title={runPauses === 0 ? 'No pauses this run — +5 pts on completion' : 'Paused this run — clean bonus lost'}
          className="label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 9, letterSpacing: '0.16em', color: runPauses === 0 ? 'var(--accent)' : 'var(--text-3)', whiteSpace: 'nowrap' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: runPauses === 0 ? 'var(--accent)' : 'var(--text-3)', boxShadow: runPauses === 0 ? '0 0 6px var(--accent)' : 'none' }} />
          CLEAN {runPauses === 0 ? '+5' : 'LOST'}
        </span>
        <span title="Consecutive under-time finishes — banked points ×2 at a 2+ streak"
          className="label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 9, letterSpacing: '0.16em', color: streak >= 2 ? 'var(--accent)' : 'var(--text-2)', whiteSpace: 'nowrap' }}>
          <svg width="9" height="11" viewBox="0 0 12 14" fill={streak >= 2 ? 'var(--accent)' : 'var(--text-3)'}><path d="M7 0 L1 8 H5 L4 14 L11 5 H6.5 Z" /></svg>
          STREAK {streak}{streak >= 2 ? ' · ×2' : ''}
        </span>
        {isSession &&
          <React.Fragment>
            <Telemetry label="TASK" value={`${idx + 1}/${queue.length}`} />
            <Telemetry label="SESSION REMAINING" value={fmtClock(totalRemaining)} accent />
          </React.Fragment>
        }
      </div>

      {/* CENTER STAGE */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 34, position: 'relative', padding: '20px 24px', minHeight: 0,
        filter: showPause ? 'blur(7px)' : 'none', opacity: showPause ? 0.55 : 1,
        transition: 'filter 240ms ease, opacity 240ms ease',
      }}>
        <div style={{ textAlign: 'center', maxWidth: 800 }}>
          <div className="label" style={{ fontSize: 10, letterSpacing: '0.3em', color: paused ? 'var(--warn)' : current.world.color, marginBottom: 8 }}>
            {paused ?
              pauseReason === 'BREAK' ? 'ON BREAK FROM' :
              pauseReason === 'INTERRUPTION' ? 'INTERRUPTED FROM' :
              pauseReason === 'DISTRACTION' ? 'DISTRACTED FROM' :
              'PAUSED FROM' :
              'NOW FOCUSING ON'}
          </div>
          <div style={{ fontSize: 21, fontWeight: 500, color: 'var(--text-0)', letterSpacing: '-0.005em', lineHeight: 1.2, textWrap: 'pretty' }}>
            {current.task.title}
          </div>
        </div>

        {/* Big timer w/ ring */}
        <div style={{ position: 'relative', width: 230, height: 230, flexShrink: 0 }}>
          <svg viewBox="0 0 380 380" width={230} height={230} style={{ position: 'absolute', inset: 0 }}>
            {Array.from({ length: 60 }).map((_, i) => {
              const a = i / 60 * Math.PI * 2 - Math.PI / 2;
              const r1 = i % 5 === 0 ? 160 : 165;
              const r2 = 172;
              const x1 = 190 + Math.cos(a) * r1;
              const y1 = 190 + Math.sin(a) * r1;
              const x2 = 190 + Math.cos(a) * r2;
              const y2 = 190 + Math.sin(a) * r2;
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 5 === 0 ? 'var(--text-2)' : 'var(--border-1)'} strokeWidth="1" />;
            })}
            <circle cx="190" cy="190" r="148" fill="none" stroke="var(--border-1)" strokeWidth="1" />
            <circle cx="190" cy="190" r="148" fill="none"
              stroke={overrun ? 'var(--danger)' : paused ? 'var(--warn)' : 'var(--accent)'}
              strokeWidth="2"
              strokeDasharray={`${2 * Math.PI * 148 * pct} ${2 * Math.PI * 148}`}
              strokeLinecap="butt"
              transform="rotate(-90 190 190)"
              style={{ filter: `drop-shadow(0 0 8px ${overrun ? '#FF5C5C' : paused ? '#E8C547' : 'var(--accent)'})`, transition: 'stroke-dasharray 300ms linear' }} />
          </svg>

          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <div
              key={awaitingStart ? 'ready' : paused ? breakEnded ? 'resume-ready' : 'paused' : 'running'}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, animation: 'pauseFadeUp 340ms cubic-bezier(0.2,0.8,0.2,1)' }}>
              {paused ?
                <React.Fragment>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <span className="blink" style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--warn)', boxShadow: '0 0 6px var(--warn)' }} />
                    <span className="label" style={{ fontSize: 10, color: 'var(--warn)', letterSpacing: '0.2em' }}>
                      {breakEnded ? 'READY TO RESUME' : pauseReason === 'BREAK' ? 'ON BREAK' : pauseReason === 'INTERRUPTION' ? 'INTERRUPTION' : pauseReason === 'DISTRACTION' ? 'DISTRACTED' : 'PAUSED'}
                    </span>
                  </div>
                  <div className="num" style={{ fontSize: 58, fontWeight: 400, color: overrun ? 'var(--danger)' : 'var(--warn)', letterSpacing: '0.02em', textShadow: `0 0 42px ${overrun ? 'rgba(255,92,92,0.5)' : 'rgba(232,197,71,0.45)'}`, lineHeight: 1, fontFamily: "Righteous" }}>
                    {overrun ? '+' : ''}{fmtClock(Math.abs(remaining))}
                  </div>
                  <div className="label num" style={{ color: 'var(--text-2)', letterSpacing: '0.1em', fontSize: "11px" }}>
                    {pauseReason === 'BREAK' ? 'BREAK' : pauseReason === 'INTERRUPTION' ? 'INTERRUPTION' : pauseReason === 'DISTRACTION' ? 'DISTRACTION' : 'PAUSED'} {fmtClock(pauseElapsed)}
                  </div>
                </React.Fragment> :
                <React.Fragment>
                  {awaitingStart ?
                    <div className="label" style={{ fontSize: 9, color: 'var(--accent)' }}>READY · TASK {String(idx + 1).padStart(2, '0')}/{String(queue.length).padStart(2, '0')}</div> :
                    <div className="label" style={{ fontSize: 9, color: overrun ? 'var(--danger)' : 'var(--text-2)' }}>{overrun ? 'OVERTIME · NO PENALTY' : 'COUNTDOWN'}</div>
                  }
                  <div className="num" style={{ fontSize: 58, fontWeight: 400, color: overrun ? 'var(--danger)' : 'var(--text-0)', letterSpacing: '0.02em', textShadow: `0 0 42px ${overrun ? 'rgba(255,92,92,0.5)' : 'var(--accent-glow)'}`, lineHeight: 1, fontFamily: "Righteous" }}>
                    {overrun ? '+' : ''}{fmtClock(Math.abs(remaining))}
                  </div>
                  <div className="label num" style={{ fontSize: 10, color: overrun ? 'var(--danger)' : 'var(--text-2)' }}>
                    {overrun ?
                      `OVER BY ${fmtDuration(Math.max(1, Math.round(Math.abs(remaining) / 60)))}${runPauses === 0 ? ' · CLEAN +5 STILL LIVE' : ''}` :
                      `${Math.round(pct * 100)}% · OF ${fmtDuration(current.task.estimate + (current.task.extraMin || 0))}`}
                  </div>
                </React.Fragment>
              }
            </div>
          </div>
        </div>

        {/* Controls */}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {awaitingStart ?
            <button onClick={startTask} style={{ ...controlBtnStyle('var(--accent)', true), display: 'inline-flex', alignItems: 'center', gap: 12, padding: '16px 40px', whiteSpace: 'nowrap' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4 L20 12 L6 20 Z" /></svg>
              START TASK
            </button> :
            <React.Fragment>
              <button onClick={togglePause}
                title={paused ? 'Click to start live task clock' : undefined}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-3px)';
                  if (paused) { e.currentTarget.style.background = 'var(--accent-glow)'; e.currentTarget.style.boxShadow = '0 6px 20px var(--accent-glow)'; }
                  else { e.currentTarget.style.color = 'var(--text-0)'; e.currentTarget.style.textShadow = '0 0 16px rgba(255,255,255,0.35)'; e.currentTarget.style.boxShadow = '0 8px 24px var(--accent-glow)'; }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  if (paused) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.boxShadow = 'none'; }
                  else { e.currentTarget.style.color = 'var(--text-1)'; e.currentTarget.style.textShadow = 'none'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.background = 'transparent'; }
                }}
                style={paused ? {
                  padding: '14px 28px', border: '1px solid var(--accent)', color: 'var(--accent)', background: 'transparent',
                  fontSize: 12, fontWeight: 600, letterSpacing: '0.24em', borderRadius: 999, cursor: 'pointer', transition: 'all 140ms', whiteSpace: 'nowrap',
                } : {
                  padding: '14px 28px', border: 'none', color: 'var(--text-1)', background: 'transparent',
                  fontSize: 12, fontWeight: 600, letterSpacing: '0.24em', cursor: 'pointer', transition: 'all 140ms',
                }}>
                {paused ?
                  <span key="back" style={{ display: 'inline-block', animation: 'pauseFadeUp 300ms ease-out' }}>I'M BACK, LET'S GO LIVE.</span> :
                  <span key="pause" style={{ display: 'inline-block', animation: 'pauseFadeUp 300ms ease-out' }}>
                    <span style={{ textShadow: 'none' }}>❚❚</span> PAUSE
                  </span>}
              </button>
              {!paused &&
                <button onClick={markDone}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-3px)'; e.currentTarget.style.boxShadow = '0 8px 24px var(--accent-glow)'; e.currentTarget.style.filter = 'brightness(1.12)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; e.currentTarget.style.filter = 'none'; }}
                  style={{ ...controlBtnStyle('var(--accent)', true), display: 'inline-flex', alignItems: 'center', gap: 10, color: "rgb(230, 244, 232)", backgroundColor: "rgba(152, 127, 255, 0)", borderStyle: "none" }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="6" y1="3" x2="6" y2="21" style={{ stroke: "rgb(230, 244, 232)" }} />
                    <path d="M6 4 H18 L15 8 L18 12 H6 Z" fill="currentColor" stroke="none" style={{ fill: "rgb(230, 244, 232)" }} />
                  </svg>
                  COMPLETE
                </button>
              }
            </React.Fragment>
          }
        </div>
      </div>

      {/* BOTTOM HUD — ambient context (session only) */}
      {isSession &&
        <div style={{ padding: '14px 24px', display: 'flex', gap: 32, alignItems: 'flex-start', borderTop: '1px solid var(--border-1)', background: 'linear-gradient(to top, var(--bg-1), transparent)' }}>
          <div style={{ flex: 1 }}>
            <div className="label" style={{ fontSize: 9, marginBottom: 8 }}>UP NEXT</div>
            {queue.slice(idx + 1, idx + 3).length === 0 &&
              <div style={{ color: 'var(--text-3)', fontSize: 11 }}>— LAST TASK IN SESSION —</div>
            }
            {queue.slice(idx + 1, idx + 3).map(({ task, world }, i) =>
              <div key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <span className="label num" style={{ fontSize: 9, width: 24, color: 'var(--text-3)' }}>{String(i + 2).padStart(2, '0')}</span>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: world.color, boxShadow: `0 0 4px ${world.color}` }} />
                <span style={{ fontSize: 12, color: 'var(--text-1)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.title}</span>
                <span className="num" style={{ fontSize: 11, color: inkOf(world.color) }}>{fmtDuration(task.estimate)}</span>
              </div>
            )}
          </div>
          <div style={{ width: 1, alignSelf: 'stretch', background: 'var(--border-1)' }} />
          <div style={{ width: 260 }}>
            <div className="label" style={{ fontSize: 9, marginBottom: 8 }}>SESSION PROGRESS</div>
            <div style={{ position: 'relative', height: 4, background: 'var(--border-1)', marginBottom: 8 }}>
              <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${totalEstimate > 0 ? elapsedTotal / totalEstimate * 100 : 0}%`, background: 'var(--accent)', boxShadow: '0 0 8px var(--accent-glow)', transition: 'width 400ms linear' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
              <span className="num" style={{ color: 'var(--text-1)' }}>{fmtClock(elapsedTotal)}</span>
              <span className="num" style={{ color: 'var(--text-3)' }}>{fmtClock(totalEstimate)}</span>
            </div>
          </div>
        </div>
      }

      {/* BOTTOM HUD — single-task mode */}
      {!isSession &&
        <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border-1)', background: 'linear-gradient(to top, var(--bg-1), transparent)' }}>
          <div className="label" style={{ fontSize: 9, marginBottom: 8 }}>UP NEXT</div>
          {upNext.length === 0 &&
            <div style={{ color: 'var(--text-3)', fontSize: 11, letterSpacing: '0.04em' }}>— NOTHING ELSE QUEUED —</div>
          }
          {upNext.map(({ task, world }, i) =>
            <div key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <span className="label num" style={{ fontSize: 9, width: 24, color: 'var(--text-3)' }}>{String(i + 1).padStart(2, '0')}</span>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: world.color, boxShadow: `0 0 4px ${world.color}` }} />
              <span style={{ fontSize: 12, color: 'var(--text-1)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.title}</span>
              <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)', letterSpacing: '0.12em' }}>{world.name}</span>
              <span className="num" style={{ fontSize: 11, color: inkOf(world.color) }}>{fmtDuration(task.estimate)}</span>
            </div>
          )}
        </div>
      }

      {/* TASK COMPLETE — points earned + one-tap review */}
      {showDone &&
        <div data-screen-label="Review" style={{
          position: 'absolute', inset: 0, zIndex: 200,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 28,
          background: 'rgba(5,8,7,0.72)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)',
          animation: 'viewIn 200ms cubic-bezier(0.2,0.7,0.2,1)',
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{
            position: 'relative', width: 'min(440px, 100%)', maxHeight: '100%', overflowY: 'auto',
            display: 'flex', flexDirection: 'column', padding: '28px 30px 22px',
            background: 'var(--bg-1)', border: '1px solid var(--border-2)', borderTop: '2px solid var(--accent)',
            boxShadow: '0 40px 100px -40px rgba(0,0,0,0.85)', animation: 'panelPop 280ms cubic-bezier(0.2,0.8,0.2,1)',
          }}>
            <div style={{ opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: '40ms' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 }}>
                <span style={{ width: 22, height: 22, flexShrink: 0, borderRadius: '50%', border: '1px solid var(--accent)', background: 'var(--accent-glow)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                </span>
                <span className="label" style={{ fontSize: 9.5, color: 'var(--accent)', letterSpacing: '0.2em' }}>TASK COMPLETE</span>
                <span style={{ flex: 1 }} />
                <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 300, color: 'var(--accent)', lineHeight: 1 }}>+{reviewPts}</span>
                <span className="label" style={{ fontSize: 9, color: 'var(--text-3)', letterSpacing: '0.14em' }}>PTS</span>
              </div>
              <div style={{ fontSize: 18, fontWeight: 500, color: 'var(--text-0)', lineHeight: 1.32, letterSpacing: '-0.005em' }}>{current.task.title}</div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border-1)' }}>
                <PtsChip on={reviewBanked > 0} label={reviewBanked > 0 ? `BANKED ${fmtDuration(reviewBanked)}` : 'NO TIME BANKED'} value={reviewBanked > 0 ? `+${reviewBanked * reviewMult}` : ''} />
                {reviewMult === 2 && <PtsChip on label={`STREAK ${reviewStreakNext}`} value="×2" />}
                {reviewUnder && reviewMult !== 2 && <PtsChip on={false} label={`STREAK ${reviewStreakNext} OF 2`} value="" />}
                <PtsChip on={reviewClean} label="CLEAN RUN" value={reviewClean ? '+5' : 'LOST'} />
                {!reviewUnder && <PtsChip on={false} label={`OVER ${fmtClock(Math.abs(remaining))}`} value="NO PENALTY" />}
                <span style={{ flex: 1 }} />
                <span className="num label" style={{ fontSize: 9, color: 'var(--text-3)' }}>{fmtClock(elapsedThis)} OF {fmtClock(taskTotalSec)}</span>
              </div>
            </div>

            <QuickReview
              key={current.task.id}
              primaryLabel={hasNextTask ? 'LOG & START NEXT →' : isSession ? 'LOG & FINISH SESSION →' : 'LOG & FINISH →'}
              onLog={(ratings, note) => reviewAdvance(ratings, note)}
              onSkip={() => reviewAdvance(null, '')}
              onExitList={(ratings, note) => reviewExitList(ratings, note)} />
          </div>
        </div>
      }

      {/* PAUSE reason picker */}
      {showPause &&
        <div onClick={() => { setShowSwitch(false); setShowDistraction(false); setShowPause(false); }}
          style={{ position: 'absolute', inset: 0, zIndex: 200, display: 'flex', alignItems: 'stretch' }}>
          <div onClick={(e) => e.stopPropagation()} style={{
            position: 'relative', width: 'min(360px, 78%)', height: '100%',
            display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, padding: '40px 44px',
            background: tweaks && tweaks.bg === 'light' ?
              'linear-gradient(to right, rgba(240,237,230,0.80) 0%, rgba(240,237,230,0.55) 55%, transparent 100%)' :
              'linear-gradient(to right, rgba(8,10,9,0.92) 0%, rgba(8,10,9,0.78) 55%, transparent 100%)',
            backdropFilter: 'blur(5px)', WebkitBackdropFilter: 'blur(5px)',
            animation: 'pauseSlideIn 260ms cubic-bezier(0.2,0.8,0.2,1)',
          }}>
            <div style={{ opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: '60ms' }}>
              <div className="label" style={{ fontSize: 9, color: 'var(--warn)', letterSpacing: '0.3em', marginBottom: 4 }}>❚❚ PAUSED</div>
              <div style={{ fontSize: 22, fontWeight: 500, letterSpacing: '0.16em', color: 'var(--warn)', marginBottom: 22 }}>
                {showSwitch ? (isSession ? 'NEXT TASK' : 'SWITCH TASK') : showDistraction ? 'DISTRACTION' : 'PAUSE REASON'}
              </div>
            </div>

            {showSwitch ?
              <SwitchTaskMenu
                nextTasks={switchTargets}
                isSession={isSession}
                startRemaining={startRemaining}
                onSwitch={switchToTask}
                onExitList={exitKeepingProgress}
                onExitOrbit={exitToOrbit}
                onBack={() => setShowSwitch(false)} /> :
              showDistraction ?
                <DistractionReasonList onPick={(r) => confirmPause(r, 'DISTRACTION')} onBack={() => setShowDistraction(false)} /> :
                <React.Fragment>
                  <PauseReasonList isSession={isSession} hasNext={switchTargets.length > 0} onPick={(r) => {
                    if (r === 'SKIP TO NEXT TASK') switchToTask(switchTargets[0]);
                    else if (r === 'DISTRACTION') setShowDistraction(true);
                    else if (r === 'EDIT TASK') { setShowPause(false); setShowSwitch(false); setShowDistraction(false); setShowEdit(true); }
                    else confirmPause(r);
                  }} />

                  <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginTop: 26, opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: '320ms' }}>
                    <button onClick={exitKeepingProgress} title="Leave to the task list — keeps this task paused where it is"
                      style={{ background: 'none', color: 'var(--warn)', fontSize: 10, letterSpacing: '0.16em', padding: 0 }}>
                      ← EXIT TO LIST
                    </button>
                    {isSession &&
                      <button onClick={() => { setShowPause(false); setShowSwitch(false); setShowDistraction(false); setShowStop(true); }}
                        title="End the session early"
                        style={{ background: 'none', color: 'var(--danger)', fontSize: 10, letterSpacing: '0.16em', padding: 0 }}>
                        ■ STOP SESSION
                      </button>
                    }
                    <button onClick={() => { setShowSwitch(false); setShowDistraction(false); setShowPause(false); }}
                      style={{ background: 'none', color: 'var(--text-3)', fontSize: 10, letterSpacing: '0.16em', padding: 0 }}>
                      CANCEL
                    </button>
                  </div>
                </React.Fragment>
            }
          </div>
        </div>
      }

      {/* STOP modal — optional reason */}
      {showStop &&
        <Modal title="◆ STOPPING EARLY" accent="var(--danger)">
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, color: 'var(--text-1)', marginBottom: 6 }}>Stop session before finishing?</div>
            <div className="label num" style={{ fontSize: 10 }}>{queue.length - idx} TASK{queue.length - idx === 1 ? '' : 'S'} REMAIN · {fmtClock(totalRemaining)} LEFT</div>
          </div>
          <div style={{ marginBottom: 18 }}>
            <div className="label" style={{ fontSize: 9, marginBottom: 8 }}>REASON · OPTIONAL</div>
            <StopReasonPicker onPick={(r) => confirmStop(r)} />
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setShowStop(false)} style={modalBtnSecondary}>STAY</button>
            <button onClick={() => confirmStop(null)} style={{ ...modalBtnSecondary, borderColor: 'var(--danger)', color: 'var(--danger)' }}>STOP ANYWAY</button>
          </div>
        </Modal>
      }

      {/* EDIT TASK — opened from the pause menu */}
      {showEdit && current &&
        <div onClick={() => setShowEdit(false)} style={{
          position: 'fixed', inset: 0, zIndex: 300,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 24px',
          background: 'rgba(5,8,7,0.62)', backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
          animation: 'overlayIn 200ms ease-out',
        }}>
          <div onClick={(e) => e.stopPropagation()} className="no-scrollbar"
            style={{ width: 'min(800px, 95vw)', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 32px 90px -24px rgba(0,0,0,0.82)', animation: 'panelIn 280ms cubic-bezier(0.2,0.8,0.2,1)' }}>
            <EditTaskCard
              task={current.task}
              world={current.world}
              liveRemainingSec={remaining}
              onEdit={(id, patch) => patchTaskLive(patch)}
              onStart={resumeFromPanel}
              onDelete={() => { setShowEdit(false); if (onDeleteTask) onDeleteTask(current.task.id); }}
              onClose={() => setShowEdit(false)} />
          </div>
        </div>
      }
    </div>
  );
}

function controlBtnStyle(color, primary) {
  return {
    padding: '14px 28px', border: `1px solid ${color}`, color: primary ? 'var(--bg-0)' : color,
    background: primary ? color : 'transparent', fontSize: 12, fontWeight: 600, letterSpacing: '0.24em',
    transition: 'all 140ms', cursor: 'pointer',
  };
}

const modalBtnSecondary = { padding: '10px 18px', border: '1px solid var(--border-2)', color: 'var(--text-1)', fontSize: 11, letterSpacing: '0.16em' };

function Modal({ title, accent, children }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'rgba(5, 8, 7, 0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, animation: 'viewIn 200ms cubic-bezier(0.2,0.7,0.2,1)' }}>
      <div style={{ width: 480, background: 'var(--bg-1)', border: `1px solid ${accent || 'var(--border-2)'}`, boxShadow: `0 0 60px ${accent === 'var(--danger)' ? 'rgba(255,92,92,0.2)' : 'var(--accent-glow)'}`, padding: 24, position: 'relative' }}>
        <div className="hud-corner-tl" style={{ borderColor: accent }} />
        <div className="hud-corner-tr" style={{ borderColor: accent }} />
        <div className="hud-corner-bl" style={{ borderColor: accent }} />
        <div className="hud-corner-br" style={{ borderColor: accent }} />
        {title && <div className="label" style={{ fontSize: 10, color: accent || 'var(--accent)', marginBottom: 18 }}>{title}</div>}
        {children}
      </div>
    </div>
  );
}

function PtsChip({ on, label, value }) {
  return (
    <span className="label" style={{
      display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 9px',
      fontSize: 8.5, letterSpacing: '0.14em', whiteSpace: 'nowrap',
      border: `1px solid ${on ? 'var(--accent)' : 'var(--border-2)'}`,
      background: on ? 'var(--accent-glow)' : 'transparent',
      color: on ? 'var(--accent)' : 'var(--text-3)',
    }}>
      {label}{value ? <span className="num" style={{ fontWeight: 600 }}>{value}</span> : null}
    </span>
  );
}

/* QuickReview — ONE-step self-rating: three 1–10 bars preset to 7, one button out */
function QuickReview({ primaryLabel, onLog, onSkip, onExitList }) {
  const ITEMS = [{ key: 'focus', label: 'FOCUS' }, { key: 'quality', label: 'QUALITY' }, { key: 'speed', label: 'SPEED' }];
  const [vals, setVals] = useStateL({ focus: 7, quality: 7, speed: 7 });
  const [hover, setHover] = useStateL({});
  const [noteOpen, setNoteOpen] = useStateL(false);
  const [notes, setNotes] = useStateL('');
  const set = (k, v) => setVals((s) => ({ ...s, [k]: v }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 17, marginTop: 20 }}>
      {ITEMS.map((it, i) => {
        const shown = hover[it.key] || vals[it.key];
        return (
          <div key={it.key} style={{ opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: `${70 + i * 55}ms` }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 7 }}>
              <span className="label" style={{ fontSize: 9.5, color: 'var(--text-1)', letterSpacing: '0.16em' }}>{it.label}</span>
              <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 14, color: 'var(--accent)' }}>{shown}<span style={{ fontSize: 9, color: 'var(--text-3)' }}> / 10</span></span>
            </div>
            <div style={{ display: 'flex', gap: 4 }} onMouseLeave={() => setHover((s) => ({ ...s, [it.key]: 0 }))}>
              {Array.from({ length: 10 }, (_, n) => n + 1).map((n) => (
                <button key={n} type="button" title={`${n} / 10`}
                  onClick={() => set(it.key, n)}
                  onMouseEnter={() => setHover((s) => ({ ...s, [it.key]: n }))}
                  style={{ flex: 1, minWidth: 0, height: 9, padding: 0, border: 'none', borderRadius: 2, cursor: 'pointer', background: shown >= n ? 'var(--accent)' : 'var(--border-1)', boxShadow: shown >= n ? '0 0 8px var(--accent-glow)' : 'none', transition: 'background 130ms, box-shadow 130ms' }} />
              ))}
            </div>
          </div>
        );
      })}

      {noteOpen ?
        <textarea autoFocus value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Note — outcome, blockers, follow-ups…"
          style={{ width: '100%', resize: 'vertical', minHeight: 44, padding: '10px 12px', border: '1px solid var(--border-1)', background: 'var(--bg-0)', color: 'var(--text-1)', fontSize: 12.5, lineHeight: 1.5, fontFamily: 'var(--font-mono)', outline: 'none' }} /> :
        <button onClick={() => setNoteOpen(true)} style={{ alignSelf: 'flex-start', padding: 0, color: 'var(--text-3)', fontSize: 9.5, letterSpacing: '0.16em', background: 'transparent', border: 'none', cursor: 'pointer' }}>+ NOTE</button>
      }

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: '240ms' }}>
        <button onClick={() => onLog(vals, notes)} style={{ width: '100%', padding: '15px 18px', border: '1px solid var(--accent)', background: 'var(--accent)', color: 'var(--bg-0)', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.16em', fontFamily: 'var(--font-mono)', cursor: 'pointer', transition: 'filter 120ms' }}
          onMouseEnter={(e) => { e.currentTarget.style.filter = 'brightness(1.08)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}>{primaryLabel}</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <button onClick={onSkip} title="Complete without ratings" style={{ padding: '8px 0', color: 'var(--text-2)', fontSize: 10, letterSpacing: '0.16em', background: 'transparent', border: 'none', cursor: 'pointer' }}>SKIP RATINGS →</button>
          <span style={{ flex: 1 }} />
          <button onClick={() => onExitList(vals, notes)} style={{ padding: '8px 0', color: 'var(--text-3)', fontSize: 10, letterSpacing: '0.16em', background: 'transparent', border: 'none', cursor: 'pointer' }}>← LOG & EXIT TO LIST</button>
        </div>
      </div>
    </div>
  );
}

function PauseIcon({ name }) {
  const common = { width: 28, height: 28, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
  switch (name) {
    case 'INTERRUPTION':
      return (<svg {...common}><path d="M12 4 L21 19 L3 19 Z" /><line x1="12" y1="10" x2="12" y2="14" /><circle cx="12" cy="16.6" r="0.4" fill="currentColor" stroke="none" /></svg>);
    case 'BREAK':
      return (<svg {...common}><circle cx="12" cy="12" r="8.5" /><line x1="10" y1="9" x2="10" y2="15" /><line x1="14" y1="9" x2="14" y2="15" /></svg>);
    case 'SKIP TO NEXT TASK':
      return (<svg {...common}><path d="M5 6 L12 12 L5 18 Z" fill="currentColor" stroke="none" /><path d="M12 6 L19 12 L12 18 Z" fill="currentColor" stroke="none" /><line x1="20" y1="6" x2="20" y2="18" /></svg>);
    case 'SWITCH TASK':
      return (<svg {...common}><polyline points="14 5 18 9 14 13" /><line x1="18" y1="9" x2="6" y2="9" /><polyline points="10 19 6 15 10 11" /><line x1="6" y1="15" x2="18" y2="15" /></svg>);
    case 'DISTRACTION':
      return (<svg {...common}><path d="M4 8 C8 5, 11 11, 15 8 C18 6, 20 8, 20 8" /><circle cx="6.5" cy="16" r="1" fill="currentColor" stroke="none" /><circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none" /><circle cx="17.5" cy="15" r="1" fill="currentColor" stroke="none" /></svg>);
    case 'EDIT TASK':
      return (<svg {...common}><path d="M5 19 L5 15 L15 5 L19 9 L9 19 Z" /><line x1="13" y1="7" x2="17" y2="11" /></svg>);
    default:
      return (<svg {...common}><circle cx="6" cy="12" r="1.1" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" /><circle cx="18" cy="12" r="1.1" fill="currentColor" stroke="none" /></svg>);
  }
}

function SwitchTaskMenu({ nextTasks, startRemaining, onSwitch, onExitList, onExitOrbit, onBack, isSession }) {
  const exitBtn = { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 2px', width: '100%', background: 'none', border: 'none', color: 'var(--warn)', textAlign: 'left', fontSize: 11, letterSpacing: '0.16em', cursor: 'pointer', transition: 'transform 120ms' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: '40ms' }}>
      <div className="label" style={{ fontSize: 9, color: 'var(--text-3)', letterSpacing: '0.2em' }}>{isSession ? 'NEXT TASKS IN THIS SESSION' : 'JUMP TO ANY UPCOMING TASK'}</div>
      {nextTasks.length === 0 ?
        <div style={{ fontSize: 12, color: 'var(--text-3)', padding: '4px 0 6px' }}>{isSession ? 'This is the last task in the session.' : 'No more tasks queued after this one.'}</div> :
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 118, overflowY: 'auto', paddingRight: 4, scrollSnapType: 'y proximity', WebkitOverflowScrolling: 'touch' }}>
          {nextTasks.map((item, i) => {
            const { task, world } = item;
            return (
              <button key={task.id} onClick={() => onSwitch(item)} title={task.title}
                style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', flexShrink: 0, scrollSnapAlign: 'start', padding: '11px 12px', border: '1px solid var(--border-2)', background: 'rgba(18,26,22,0.6)', color: 'var(--text-1)', cursor: 'pointer', transition: 'border-color 120ms, background 120ms' }}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = world.color; e.currentTarget.style.background = 'rgba(18,26,22,0.92)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.background = 'rgba(18,26,22,0.6)'; }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: world.color, flexShrink: 0, boxShadow: `0 0 8px ${world.color}` }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--text-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</span>
                  <span className="label" style={{ fontSize: 8.5, color: i === 0 ? inkOf(world.color) : 'var(--text-3)', letterSpacing: '0.14em' }}>{i === 0 ? `NEXT · ${world.name}` : world.name}</span>
                </span>
                <span className="num" style={{ fontSize: 12, color: inkOf(world.color), fontFamily: 'var(--font-mono)', flexShrink: 0 }}>{fmtClock(Math.max(0, startRemaining(task)))}</span>
              </button>
            );
          })}
        </div>}

      <div style={{ height: 1, background: 'var(--border-1)', margin: '8px 0 2px' }} />

      <button onClick={onExitList} style={exitBtn}
        onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateX(4px)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateX(0)'; }}>← EXIT TO LIST</button>
      {onExitOrbit &&
        <button onClick={onExitOrbit} style={exitBtn}
          onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateX(4px)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.transform = 'translateX(0)'; }}>⌂ EXIT TO ORBIT</button>}

      <button onClick={onBack} style={{ padding: '8px 2px', marginTop: 4, background: 'none', border: 'none', color: 'var(--text-3)', fontSize: 10, letterSpacing: '0.16em', textAlign: 'left', cursor: 'pointer' }}>‹ BACK</button>
    </div>
  );
}

function PauseReasonList({ onPick, isSession, hasNext }) {
  let reasons = ['INTERRUPTION', 'DISTRACTION', 'BREAK', 'SKIP TO NEXT TASK', 'EDIT TASK'];
  if (!hasNext) reasons = reasons.filter((r) => r !== 'SKIP TO NEXT TASK');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {reasons.map((r, i) =>
        <button key={r} onClick={() => onPick(r)} title={r}
          style={{
            display: 'flex', alignItems: 'center', gap: 16, padding: '12px 2px', width: '100%',
            background: 'none', border: 'none', color: 'var(--text-1)', textAlign: 'left',
            letterSpacing: '0.16em', fontSize: 14, cursor: 'pointer', transition: 'color 120ms, transform 120ms',
            opacity: 0, animation: 'pauseFadeUp 320ms ease-out forwards', animationDelay: `${120 + i * 70}ms`,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--warn)'; e.currentTarget.style.transform = 'translateX(4px)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-1)'; e.currentTarget.style.transform = 'translateX(0)'; }}>
          <PauseIcon name={r} />
          <span>{r}</span>
        </button>
      )}
    </div>
  );
}

function DistractionReasonList({ onPick, onBack }) {
  const reasons = ['SOCIAL MEDIA', 'PHONE CALL OR MESSAGE', 'STARTED SOMETHING OUTSIDE ORGANISED WORK', 'DAYDREAMING', 'OTHER'];
  const [pickedOther, setPickedOther] = useStateL(false);
  const [other, setOther] = useStateL('');
  const log = (label) => onPick(`Distraction · ${label}`);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: 0, animation: 'pauseFadeUp 300ms ease-out forwards', animationDelay: '40ms' }}>
      <div className="label" style={{ fontSize: 9, color: 'var(--text-3)', letterSpacing: '0.2em' }}>WHAT PULLED YOU AWAY?</div>
      {pickedOther ?
        <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
          <input autoFocus value={other} onChange={(e) => setOther(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && log(other ? `Other — ${other}` : 'Other')}
            placeholder="WHAT WAS IT?"
            style={{ flex: 1, padding: '10px 12px', border: '1px solid var(--border-2)', background: 'var(--bg-0)', color: 'var(--text-0)', fontSize: 11, letterSpacing: '0.06em' }} />
          <button onClick={() => log(other ? `Other — ${other}` : 'Other')} style={{ padding: '10px 14px', border: '1px solid var(--warn)', color: 'var(--warn)', background: 'none', fontSize: 10, letterSpacing: '0.16em', cursor: 'pointer' }}>LOG</button>
        </div> :
        reasons.map((r, i) =>
          <button key={r} onClick={() => r === 'OTHER' ? setPickedOther(true) : log(r.charAt(0) + r.slice(1).toLowerCase())} title={r}
            style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px', width: '100%',
              background: 'rgba(18,26,22,0.6)', border: '1px solid var(--border-2)', color: 'var(--text-1)', textAlign: 'left',
              letterSpacing: '0.12em', fontSize: 11, lineHeight: 1.35, cursor: 'pointer', transition: 'border-color 120ms, color 120ms, background 120ms',
              opacity: 0, animation: 'pauseFadeUp 320ms ease-out forwards', animationDelay: `${80 + i * 60}ms`,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--warn)'; e.currentTarget.style.color = 'var(--warn)'; e.currentTarget.style.background = 'rgba(18,26,22,0.92)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-1)'; e.currentTarget.style.background = 'rgba(18,26,22,0.6)'; }}>
            <span style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--warn)', flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{r}</span>
          </button>
        )}
      <button onClick={pickedOther ? () => setPickedOther(false) : onBack} style={{ padding: '8px 2px', marginTop: 6, background: 'none', border: 'none', color: 'var(--text-3)', fontSize: 10, letterSpacing: '0.16em', textAlign: 'left', cursor: 'pointer' }}>‹ BACK</button>
    </div>
  );
}

function StopReasonPicker({ onPick }) {
  const reasons = ['INTERRUPTED', 'LOW ENERGY', 'BLOCKED', 'SWITCHING TASK', 'OUT OF TIME', 'OTHER'];
  const [other, setOther] = useStateL('');
  const [pickedOther, setPickedOther] = useStateL(false);
  if (pickedOther) {
    return (
      <div style={{ display: 'flex', gap: 6 }}>
        <input autoFocus value={other} onChange={(e) => setOther(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onPick(other || 'OTHER')}
          placeholder="WHAT HAPPENED?"
          style={{ flex: 1, padding: '10px 12px', border: '1px solid var(--border-2)', background: 'var(--bg-0)', color: 'var(--text-0)', fontSize: 11, letterSpacing: '0.06em' }} />
        <button onClick={() => onPick(other || 'OTHER')} style={{ padding: '10px 14px', border: '1px solid var(--accent)', color: 'var(--accent)', fontSize: 10, letterSpacing: '0.16em' }}>LOG</button>
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
      {reasons.map((r) =>
        <button key={r} onClick={() => r === 'OTHER' ? setPickedOther(true) : onPick(r)}
          style={{ padding: '10px 8px', border: '1px solid var(--border-2)', color: 'var(--text-1)', fontSize: 10, letterSpacing: '0.12em', transition: 'all 100ms' }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--warn)'; e.currentTarget.style.color = 'var(--warn)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; e.currentTarget.style.color = 'var(--text-1)'; }}>
          {r}
        </button>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <span className="label" style={{ fontSize: 9 }}>{label}</span>
      <span className="num" style={{ fontSize: 22, fontWeight: 300, color: 'var(--text-0)', fontFamily: 'var(--font-mono)' }}>{value}</span>
    </div>
  );
}

export { LiveView };
