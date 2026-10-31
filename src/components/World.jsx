// World briefing room: shared task machinery the fan reuses — task rows,
// the detail/edit overlays, the task editor, and world-level scoring.

import React, { useState as useStateW, useEffect as useEffectW, useRef as useRefW, useMemo as useMemoW } from 'react';
import ReactDOM from 'react-dom';
import { inkOf, btnInkOf } from '../lib/color.js';
import { fmtDuration, fmtClock } from '../lib/format.js';

/* ─────────── EditableWorldName — click-to-rename inline title ─────────── */
function EditableWorldName({ world, onRename, fontSize = 22 }) {
  const [editing, setEditing] = useStateW(false);
  const [draft, setDraft] = useStateW(world.name);
  const inputRef = useRefW(null);

  useEffectW(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  function start() {
    setDraft(world.name);
    setEditing(true);
  }
  function commit() {
    const next = draft.trim().toUpperCase();
    if (next && next !== world.name) onRename(world.id, { name: next });
    setEditing(false);
  }
  function cancel() {
    setDraft(world.name);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') cancel();
        }}
        style={{
          fontSize, fontWeight: 600, color: 'var(--text-0)',
          letterSpacing: '0.06em', textTransform: 'uppercase',
          background: 'var(--bg-0)',
          border: `1px solid ${world.color}`,
          boxShadow: `0 0 10px ${world.color}44`,
          padding: '2px 8px', margin: '-3px 0',
          maxWidth: '100%', minWidth: 520, width: `${Math.max(draft.length + 2, 38)}ch`,
          fontFamily: 'inherit', outline: 'none'
        }} />);


  }

  return (
    <button
      onClick={start}
      title="Click to rename world"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        fontSize, fontWeight: 600, color: 'var(--text-0)',
        letterSpacing: '0.06em', background: 'transparent',
        border: '1px solid transparent', padding: '2px 8px', margin: '-3px 0 -3px -8px',
        cursor: 'text', transition: 'all 130ms', maxWidth: '100%'
      }}
      onMouseEnter={(e) => {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.querySelector('.rename-pencil').style.opacity = '0.85';}}
      onMouseLeave={(e) => {e.currentTarget.style.borderColor = 'transparent';e.currentTarget.querySelector('.rename-pencil').style.opacity = '0';}}>
      
      <span style={{ overflow: 'visible', textOverflow: 'clip', whiteSpace: 'nowrap' }}>{world.name}</span>
      <span className="rename-pencil" style={{
        flexShrink: 0, fontSize: fontSize * 0.5, color: inkOf(world.color),
        opacity: 0, transition: 'opacity 130ms'
      }}>✎</span>
    </button>);

}

/* ─────────── EstimateField — additive presets + manual entry ─────────── */
function EstimateField({ value, onChange, compact }) {
  const cur = parseInt(value, 10) || 0;
  const PRESETS = [2, 5, 25];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      {PRESETS.map((p) =>
      <button
        key={p}
        type="button"
        title={`Add ${p} minutes`}
        onClick={() => onChange(cur + p)}
        style={{
          padding: compact ? '7px 9px' : '8px 11px',
          fontSize: 11, letterSpacing: '0.04em',
          border: '1px solid var(--border-2)',
          color: 'var(--text-1)', background: 'transparent'
        }}>
        +{p}m</button>
      )}
      <input
        type="number" min={0} step={1}
        value={value}
        title="Total minutes — editable"
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: 50, padding: '8px 6px',
          border: `1px solid ${cur > 0 ? 'var(--accent)' : 'var(--border-2)'}`,
          background: 'var(--bg-0)', color: cur > 0 ? 'var(--accent)' : 'var(--text-0)',
          fontSize: 12, textAlign: 'center', fontWeight: 600
        }} />
      
      <span className="label" style={{ fontSize: 9 }}>MIN</span>
      <button
        type="button" title="Reset to 0"
        onClick={() => onChange(0)}
        disabled={cur === 0}
        style={{
          padding: '8px 8px', fontSize: 10, letterSpacing: '0.08em',
          border: '1px solid var(--border-2)',
          color: cur === 0 ? 'var(--text-3)' : 'var(--text-2)',
          background: 'transparent',
          cursor: cur === 0 ? 'default' : 'pointer',
          opacity: cur === 0 ? 0.5 : 1
        }}>
        CLR</button>
    </div>);

}

/* ─────────── AdjustTime — live add/remove time (no re-estimate) ─────────── */
// Used only when editing a task mid-session. Each press adjusts the running
// clock and accumulates a net "extra" on the task data.
function AdjustTime({ estimate, extraMin = 0, onAdjust, accent, remainingSec }) {
  const eff = Math.max(0, estimate + extraMin);
  const ADD = [5, 15, 25];
  const SUB = [5, 15];
  const over = remainingSec != null && remainingSec < 0;
  const btn = {
    padding: '8px 11px', fontSize: 11, letterSpacing: '0.04em',
    border: '1px solid var(--border-2)', background: 'transparent'
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {remainingSec != null &&
      <div style={{
        display: 'flex', flexDirection: 'column', gap: 3,
        border: `1px solid ${over ? 'var(--danger)' : accent || 'var(--border-2)'}55`,
        background: `${over ? 'rgba(255,92,92,0.06)' : (accent || '#7FFFB8') + '10'}`,
        padding: '12px 14px'
      }}>
          <span className="label" style={{ fontSize: 8.5, color: over ? 'var(--danger)' : 'var(--text-2)' }}>
            {over ? 'OVERTIME' : 'TIME REMAINING'}
          </span>
          <span className="num" style={{
          fontFamily: 'var(--font-mono)', fontSize: 38, fontWeight: 300, lineHeight: 1,
          color: over ? 'var(--danger)' : accent || 'var(--text-0)',
          textShadow: `0 0 24px ${over ? 'rgba(255,92,92,0.3)' : 'var(--accent-glow)'}`
        }}>
            {over ? '+' : ''}{fmtClock(Math.abs(remainingSec))}
          </span>
        </div>
      }
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 400, color: 'var(--text-1)', lineHeight: 1 }}>{fmtDuration(eff)}</span>
        <span className="label" style={{ fontSize: 8.5 }}>EFFECTIVE</span>
        {extraMin !== 0 &&
        <span className="num" style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: extraMin > 0 ? 'var(--accent)' : 'var(--warn)', marginLeft: 'auto' }}>
            {extraMin > 0 ? '+' : ''}{extraMin}m EXTRA
          </span>
        }
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <span className="label" style={{ fontSize: 8.5, width: 44 }}>ADD</span>
        {ADD.map((m) =>
        <button key={m} type="button" onClick={() => onAdjust(m)}
        style={{ ...btn, color: 'var(--accent)', borderColor: 'var(--accent)' }}>+{m}m</button>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <span className="label" style={{ fontSize: 8.5, width: 44 }}>REMOVE</span>
        {SUB.map((m) => {
          const blocked = eff - m < 1;
          return (
            <button key={m} type="button" disabled={blocked} onClick={() => onAdjust(-m)}
            style={{ ...btn, color: blocked ? 'var(--text-3)' : 'var(--warn)', borderColor: blocked ? 'var(--border-2)' : 'var(--warn)', opacity: blocked ? 0.5 : 1, cursor: blocked ? 'default' : 'pointer' }}>−{m}m</button>);

        })}
      </div>
    </div>);

}
function TagsEditor({ tags, onChange, accent }) {
  const [input, setInput] = useStateW('');
  function add() {
    const t = input.trim().toLowerCase();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setInput('');
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
      {tags.map((t) =>
      <span key={t} style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase',
        color: 'var(--text-1)', border: `1px solid ${accent}55`,
        padding: '3px 4px 3px 7px', background: `${accent}11`
      }}>
          {t}
          <button type="button" onClick={() => onChange(tags.filter((x) => x !== t))}
        style={{ color: 'var(--text-3)', fontSize: 11, lineHeight: 1, padding: '0 2px' }}>×</button>
        </span>
      )}
      <input
        value={input}
        placeholder="+ TAG"
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {if (e.key === 'Enter') {e.preventDefault();add();}if (e.key === 'Backspace' && !input && tags.length) onChange(tags.slice(0, -1));}}
        onBlur={add}
        style={{
          width: 72, padding: '4px 6px', fontSize: 9, letterSpacing: '0.12em',
          textTransform: 'uppercase', color: 'var(--text-0)',
          border: '1px dashed var(--border-2)', background: 'transparent'
        }} />
      
    </div>);

}

/* ─────────── TimelineSummary ─────────── */
// Horizontal stacked bar — each task is a segment, width ∝ estimate.
// Lives at the top of World view (replaces per-row giant bars).
function TimelineSummary({ tasks, world }) {
  const total = tasks.reduce((s, t) => s + t.estimate, 0);
  if (total === 0) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div className="label" style={{ fontSize: 9 }}>TIMELINE STACK</div>
        <div className="label" style={{ fontSize: 9, color: 'var(--text-3)' }}>
          1 SEGMENT = 1 TASK · WIDTH ∝ TIME
        </div>
      </div>
      <div style={{
        display: 'flex', height: 18, gap: 2,
        border: '1px solid var(--border-1)',
        padding: 2, background: 'var(--bg-1)'
      }}>
        {tasks.map((t) => {
          const pct = t.estimate / total * 100;
          return (
            <div
              key={t.id}
              title={`${t.title} — ${fmtDuration(t.estimate)}`}
              style={{
                flex: `0 0 calc(${pct}% - 2px)`,
                background: t.done ? `${world.color}` : `${world.color}33`,
                border: `1px solid ${t.done ? world.color : world.color + '66'}`,
                position: 'relative',
                cursor: 'help'
              }} />);


        })}
      </div>
    </div>);

}

/* ─────────── flyToRail — little chip that arcs from a row's + into the queue ─────────── */
function flyToRail(fromEl, world) {
  try {
    const rail = document.querySelector('[data-session-rail]');
    if (!fromEl || !rail) return;
    const a = fromEl.getBoundingClientRect();
    const b = rail.getBoundingClientRect();
    const startX = a.left + a.width / 2;
    const startY = a.top + a.height / 2;
    const endX = b.left + b.width / 2;
    const endY = b.top + 60;
    const chip = document.createElement('div');
    chip.textContent = '＋';
    chip.style.cssText = [
    'position:fixed', `left:${startX}px`, `top:${startY}px`,
    'transform:translate(-50%,-50%)', 'z-index:9999', 'pointer-events:none',
    'width:22px', 'height:22px', 'border-radius:50%',
    'display:flex', 'align-items:center', 'justify-content:center',
    'font-family:var(--font-mono)', 'font-size:12px', `color:${world.color}`,
    `background:${world.color}22`, `border:1px solid ${world.color}`,
    `box-shadow:0 0 12px ${world.color}88`,
    `--fly-end:translate(${endX - startX}px, ${endY - startY}px)`,
    'animation:flyChip 460ms cubic-bezier(0.3,0,0.2,1) forwards'].
    join(';');
    document.body.appendChild(chip);
    setTimeout(() => chip.remove(), 520);
  } catch (e) {/* non-fatal */}
}

/* ─────────── TaskRow ─────────── */
// Compact connected row; click to expand an inline detail card.
function TaskRow({ task, world, selected, maxEstimate, showWorld, index = 0, hideSpine, onToggle, onAdd, onRemove, onEdit, onDelete, onArchive, onStartNow, onReorder }) {
  const [hover, setHover] = useStateW(false);
  const [expanded, setExpanded] = useStateW(false);
  const [popKey, setPopKey] = useStateW(0); // bumps to replay the + → ✓ pop
  const [reorderOver, setReorderOver] = useStateW(false); // a reorder drag is hovering this row
  const pressRef = useRefW(null); // pointer-down origin, to tell a click from a drag

  // Open the detail pop-out on a genuine click anywhere on the row. The row is
  // draggable (to queue tasks), and HTML5 drag makes a plain onClick unreliable —
  // so we detect it manually: a mouseup near the mousedown point, not on a control.
  function onRowMouseDown(e) {pressRef.current = { x: e.clientX, y: e.clientY };}
  function onRowMouseUp(e) {
    const d = pressRef.current;
    pressRef.current = null;
    if (!d) return;
    if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) return; // it was a drag
    if (e.target.closest && e.target.closest('button')) return; // a control handled it
    setExpanded(true);
  }

  // ESC closes the focused pop-out.
  useEffectW(() => {
    if (!expanded) return;
    const onKey = (e) => {if (e.key === 'Escape') setExpanded(false);};
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  // Partial progress: time already spent in a stopped run.
  const spentMin = Math.round((task.spent || 0) / 60);
  const inProgress = !task.done && (task.spent || 0) > 0 && spentMin < (task.estimate + (task.extraMin || 0));
  const remainMin = Math.max(0, (task.estimate + (task.extraMin || 0)) - spentMin);

  // Efficiency score for a completed task (null until it has a recorded actual time).
  const doneScore = (() => {
    if (!task.done) return null;
    const s = taskScore(task);
    return s ? s.effPts + s.overPts : null;
  })();

  function handleDragStart(e) {
    // Carry BOTH payloads so the whole row can be picked up from anywhere:
    //  · text/cc-reorder  → dropped on another task row, it reorders the list
    //  · text/plain       → dropped on the session rail, it queues the task
    e.dataTransfer.setData('text/cc-reorder', task.id);
    e.dataTransfer.setData('text/plain', task.id);
    e.dataTransfer.effectAllowed = 'copyMove';

    // Custom drag image sized to the session queue width, so the task previews
    // at its destination size the moment it's picked up.
    const rail = document.querySelector('[data-session-rail]');
    const ghostW = rail ? Math.max(180, rail.clientWidth - 36) : 300;

    const ghost = document.createElement('div');
    ghost.style.cssText = [
    'position:absolute', 'top:-1000px', 'left:-1000px',
    `width:${ghostW}px`, 'box-sizing:border-box',
    'padding:10px 12px', 'display:flex', 'align-items:center', 'gap:10px',
    `border:1px solid ${world.color}88`,
    `background:linear-gradient(to right, ${world.color}1f, #0b0e0d)`,
    'font-family:inherit', 'pointer-events:none'].
    join(';');

    const num = document.createElement('span');
    num.textContent = '⠿';
    num.style.cssText = `color:${world.color};font-size:13px;flex-shrink:0;letter-spacing:-2px;font-family:var(--font-mono)`;

    const title = document.createElement('span');
    title.textContent = task.title;
    title.style.cssText = 'flex:1;min-width:0;font-size:13px;line-height:1.3;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';

    const dur = document.createElement('span');
    dur.textContent = fmtDuration(task.estimate);
    dur.style.cssText = `color:${world.color};font-size:11px;flex-shrink:0;font-family:var(--font-mono)`;

    ghost.append(num, title, dur);
    document.body.appendChild(ghost);
    // Anchor the ghost to the row's actual top-left so it lifts off from
    // exactly where the element lives — pin the ghost point under the cursor
    // to the cursor's offset within the row, not a fixed corner.
    const r = e.currentTarget.getBoundingClientRect();
    e.dataTransfer.setDragImage(ghost, e.clientX - r.left, e.clientY - r.top);
    setTimeout(() => ghost.remove(), 0);
  }

  return (
    <div className="row-in" style={{
      borderBottom: task.done ? 'none' : '1px solid var(--border-1)',
      background: expanded ? 'var(--bg-1)' : 'transparent',
      animationName: 'rowIn',
      animationDuration: '340ms',
      animationTimingFunction: 'cubic-bezier(0.2,0.8,0.2,1)',
      animationDelay: `${Math.min(index, 12) * 28}ms`,
      animationFillMode: 'backwards'
    }}>
      {/* COLLAPSED ROW */}
      <div
        draggable={!task.done && !expanded}
        onDragStart={handleDragStart}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onMouseDown={onRowMouseDown}
        onMouseUp={onRowMouseUp}
        onDragOver={(e) => { if ([...e.dataTransfer.types].includes('text/cc-reorder')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (!reorderOver) setReorderOver(true); } }}
        onDragLeave={() => { if (reorderOver) setReorderOver(false); }}
        onDrop={(e) => { const fid = e.dataTransfer.getData('text/cc-reorder'); if (fid) { e.preventDefault(); setReorderOver(false); if (onReorder) onReorder(fid, task.id); } }}
        title={task.title}
        style={{
          position: 'relative',
          display: 'flex', alignItems: 'center', gap: 14,
          padding: '12px 18px',
          minHeight: 58,
          ['--live-accent']: 'var(--warn)',
          animation: 'none',
          background: expanded ?
          `linear-gradient(to right, ${world.color}16, transparent 70%)` :
          hover && !task.done ?
          `linear-gradient(to right, ${world.color}0E, transparent 60%)` :
          selected ?
          `linear-gradient(to right, ${world.color}1A, transparent 70%)` :
          'transparent',
          cursor: task.done ? 'pointer' : 'grab',
          opacity: task.done ? 0.42 : 1,
          transition: 'background 140ms, box-shadow 140ms',
          boxShadow: reorderOver ? 'inset 0 3px 0 -1px var(--accent)' : 'none'
        }}>
        
        {/* status spine — world-coloured; lit=active/queued, dim=done (no yellow) */}
        {!hideSpine &&
        <div style={{
          position: 'absolute', left: 0, top: 0, bottom: 0,
          width: inProgress || selected || expanded ? 3 : 2,
          background: world.color,
          opacity: inProgress || selected || expanded ? 1 : task.done ? 0.35 : 0.5,
          boxShadow: inProgress || selected ? `0 0 8px ${world.color}` : 'none'
        }} />
        }

        {/* world badge (cross-world views only) */}
        {showWorld &&
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '3px 8px', border: `1px solid ${world.color}55`,
          fontSize: 9, letterSpacing: '0.14em', color: inkOf(world.color),
          flexShrink: 0, width: 104, whiteSpace: 'nowrap'
        }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: world.color, boxShadow: `0 0 4px ${world.color}` }} />
            {world.name}
          </div>
        }

        {/* done check (sibling, so the title keeps full width) */}
        {task.done &&
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={inkOf(world.color)} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
        }

        {/* reorder grip — drag to rearrange the list order */}
        {!task.done &&
        <span
          draggable
          onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/cc-reorder', task.id); }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          title="Drag to reorder"
          style={{ flexShrink: 0, cursor: 'grab', color: 'var(--text-3)', fontSize: 14, lineHeight: 1, padding: '0 1px', letterSpacing: '-0.12em', opacity: hover ? 0.6 : 0, transition: 'opacity 140ms' }}>⠿</span>
        }

        {/* title */}
        <div style={{
          flex: 1, fontSize: 13.5, color: task.done ? 'var(--text-2)' : 'var(--text-0)', fontWeight: 400, minWidth: 0,
          lineHeight: 1.35, letterSpacing: '0.01em',
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          textDecoration: 'none'
        }}>{task.title}</div>

        {/* INFO — sheet icon; opens the task detail / edit screen. Sits left of START. */}
        <button
          onClick={(e) => {e.stopPropagation();setExpanded((v) => !v);}}
          title="Task details"
          style={{
            flexShrink: 0, width: 28, height: 28, padding: 0,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: 'none', background: 'transparent',
            color: 'var(--text-2)', cursor: 'pointer', transition: 'color 130ms'
          }}
          onMouseEnter={(e) => {e.currentTarget.style.color = inkOf(world.color);}}
          onMouseLeave={(e) => {e.currentTarget.style.color = 'var(--text-2)';}}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 3 H14 L18 7 V20 A1 1 0 0 1 17 21 H8 A1 1 0 0 1 7 20 Z" />
            <polyline points="14 3 14 7 18 7" />
            <line x1="10" y1="12.5" x2="15" y2="12.5" />
            <line x1="10" y1="16" x2="15" y2="16" />
          </svg>
        </button>

        {/* ADD-TO-QUEUE — one tap to drop this task into the session plan */}
        {!task.done &&
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (selected) {onRemove && onRemove(task.id);} else
            {flyToRail(e.currentTarget, world);setPopKey((k) => k + 1);onAdd && onAdd(task.id);}
          }}
          title={selected ? 'In session queue — tap to remove' : 'Add to session queue'}
          style={{
            flexShrink: 0, width: 28, height: 28, padding: 0, borderRadius: 999,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: `1px solid ${selected ? world.color : 'var(--border-2)'}`,
            background: selected ? `${world.color}22` : 'transparent',
            color: selected ? inkOf(world.color) : 'var(--text-2)',
            fontSize: 15, lineHeight: 1, cursor: 'pointer',
            transition: 'all 140ms', opacity: selected ? 1 : 0.9
          }}
          onMouseEnter={(e) => {if (!selected) {e.currentTarget.style.borderColor = world.color;e.currentTarget.style.color = inkOf(world.color);}}}
          onMouseLeave={(e) => {if (!selected) {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = 'var(--text-2)';}}}>
          <span key={popKey} style={{ display: 'inline-flex', animation: selected ? 'queuePop 360ms ease-out' : 'none' }}>
            {selected ?
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg> :
            '＋'}
          </span>
        </button>
        }

        {/* START / RESUME — play glyph; world-coloured, turns yellow once started */}
        {!task.done && onStartNow &&
        <button
          onClick={(e) => {e.stopPropagation();onStartNow(task.id);}}
          style={{
            width: 28, height: 28, borderRadius: 999, flexShrink: 0, padding: 0,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: `1px solid ${inProgress ? 'var(--warn)' : 'var(--accent)'}`,
            background: inProgress ? 'var(--warn)' : 'var(--accent)',
            color: 'var(--bg-0)', opacity: hover ? 1 : 0.9,
            transition: 'opacity 140ms, background 140ms, border-color 140ms'
          }}
          title={inProgress ? 'Resume — back to Live' : 'Start now — go straight to Live'}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: 1 }}><path d="M6 4 L20 12 L6 20 Z" /></svg>
        </button>
        }

        {/* PAUSED — started but not finished and not currently running */}
        {inProgress &&
        <span title="Paused — started, not finished" style={{ flexShrink: 0, display: 'inline-flex' }}>
          <svg width="11" height="12" viewBox="0 0 24 24" fill="var(--warn)">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
        </span>
        }

        {/* SCORE — efficiency points for a completed task */}
        {task.done && doneScore != null &&
        <span title={`Estimate ${fmtClock((task.estimate + (task.extraMin || 0)) * 60)} · Actual ${fmtClock(task.actualSec)}${task.clean ? ' · Clean run +5' : ''}${(task.streakAt || 0) >= 2 ? ' · Streak ×2' : ''}`}
          style={{
            flexShrink: 0, display: 'inline-flex', alignItems: 'baseline', gap: 3,
            padding: '2px 8px', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600,
            border: `1px solid ${inkOf(world.color)}66`,
            color: inkOf(world.color), whiteSpace: 'nowrap'
          }}>
          +{doneScore}<span className="label" style={{ fontSize: 7.5, opacity: 0.75 }}>PTS</span>
        </span>
        }

        {/* duration — clock format: MM:SS, or H:MM:SS when over an hour */}
        <div className="num" style={{
          fontFamily: 'var(--font-mono)', fontSize: 13, color: inkOf(world.color),
          width: 88, textAlign: 'right', fontWeight: 500, whiteSpace: 'nowrap', flexShrink: 0
        }} title={inProgress ? `${spentMin}m elapsed of ${task.estimate + (task.extraMin || 0)}m · ${remainMin}m left` : `${task.estimate + (task.extraMin || 0)}m total`}>
          {inProgress ?
          fmtClock(Math.max(0, (task.estimate + (task.extraMin || 0)) * 60 - (task.spent || 0))) :
          fmtClock((task.estimate + (task.extraMin || 0)) * 60)}
        </div>
      </div>

      {/* DETAIL — pops out as a centered overlay (like the pause screen) instead of
            expanding inline and shoving the list around. Portaled to <body> so it escapes
            the WorldView's scale() transform and centres on the viewport. */}
      {expanded && ReactDOM.createPortal(
        <div
          onClick={() => setExpanded(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 400,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: '48px 24px',
            background: 'rgba(5,8,7,0.58)',
            backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
            animation: 'overlayIn 200ms ease-out'
          }}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="no-scrollbar"
            style={{
              width: task.done ? 'min(720px, 94vw)' : 'min(800px, 95vw)',
              maxHeight: '86vh', overflowY: 'auto',
              boxShadow: '0 32px 90px -24px rgba(0,0,0,0.82)',
              animation: 'panelIn 280ms cubic-bezier(0.2,0.8,0.2,1)'
            }}>
            {task.done ?
            <TaskDetailCard
              task={task}
              world={world}
              onArchive={onArchive}
              onDelete={() => {onDelete(task.id);setExpanded(false);}}
              onClose={() => setExpanded(false)} /> :
            <EditTaskCard
              task={task}
              world={world}
              onEdit={onEdit}
              selected={selected}
              onToggleSession={onAdd && onRemove ? () => {selected ? onRemove(task.id) : onAdd(task.id);} : undefined}
              onStart={onStartNow ? () => {onStartNow(task.id);setExpanded(false);} : undefined}
              onDelete={() => {onDelete(task.id);setExpanded(false);}}
              onClose={() => setExpanded(false)} />}
          </div>
        </div>,
        document.body)
      }
    </div>);

}

/* ─────────── per-task scoring ─────────── */
// +1 pt per minute banked under estimate — overtime costs NOTHING.
// ×2 on banked points while on a 2+ under-time streak, +5 CLEAN RUN (no pauses).
function taskScore(task) {
  if (task.actualSec == null) return null;
  const estSec = (task.estimate + (task.extraMin || 0)) * 60;
  const d = estSec - task.actualSec; // +ve = early
  const underMin = d >= 0 ? d / 60 : 0;
  const overMin = d < 0 ? -d / 60 : 0;
  const banked = Math.round(underMin);
  const mult = (task.streakAt || 0) >= 2 && banked > 0 ? 2 : 1;
  const cleanPts = task.clean ? 5 : 0;
  const pts = task.pts != null ? task.pts : banked * mult + cleanPts;
  return {
    actualSec: task.actualSec,
    deltaSec: -d, // +ve = over
    underMin, overMin,
    banked, mult, cleanPts, pts,
    effPts: pts, overPts: 0 // legacy consumers sum effPts + overPts
  };
}

/* compact key→value row for the completed-task data sheet (no boxes) */
function SheetRow({ label, value, color, strong }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderBottom: '1px solid var(--border-1)' }}>
      <span className="label" style={{ fontSize: 8.5, color: 'var(--text-2)', letterSpacing: '0.16em', whiteSpace: 'nowrap' }}>{label}</span>
      <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: strong ? 15 : 12, fontWeight: strong ? 400 : 300, color: color || 'var(--text-0)', whiteSpace: 'nowrap' }}>{value}</span>
    </div>);

}

/* 1–10 review meter — label, value, thin bar (no box) */
function ReviewMeter({ label, value, color }) {
  const has = value != null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span className="label" style={{ fontSize: 8.5, color: 'var(--text-2)', letterSpacing: '0.14em', whiteSpace: 'nowrap' }}>{label}</span>
        <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: has ? color : 'var(--text-3)' }}>
          {has ? value : '—'}<span style={{ fontSize: 8, color: 'var(--text-3)', marginLeft: 2 }}>/10</span>
        </span>
      </div>
      <div style={{ height: 3, background: 'var(--bg-0)', overflow: 'hidden' }}>
        <div style={{ width: has ? `${value * 10}%` : '0%', height: '100%', background: has ? color : 'transparent', transition: 'width 240ms' }} />
      </div>
    </div>);

}

/* small section heading used across the completed-task detail sheet */
function SheetSection({ label, right, children, style }) {
  return (
    <div style={style}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
        <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)', letterSpacing: '0.22em', whiteSpace: 'nowrap' }}>{label}</span>
        {right}
      </div>
      {children}
    </div>);

}

/* ─────────── TaskDetailCard — expandable editor for one task ─────────── */
function TaskDetailCard({ task, world, onEdit, onDelete, onArchive, onClose }) {
  const [notes, setNotes] = useStateW(task.notes || '');
  const [draft, setDraft] = useStateW({
    title: task.title,
    estimate: task.estimate,
    tags: task.tags,
    notes: task.notes || ''
  });

  // ── COMPLETED: locked readout. Only the note is editable. ──
  if (task.done) {
    const score = taskScore(task);
    const notesDirty = notes !== (task.notes || '');
    const net = score ? score.effPts + score.overPts : 0;
    const review = task.review || {};
    const hasReview = ['focus', 'quality', 'speed'].some((k) => review[k] != null);
    return (
      <div style={{
        border: '1px solid var(--border-2)', borderLeft: `3px solid ${world.color}`,
        background: `linear-gradient(to right, ${world.color}0c, transparent 40%), var(--bg-2)`,
        padding: '20px 24px 18px', display: 'grid',
        gridTemplateColumns: 'minmax(0,1fr) 296px', gap: 30
      }}>
        {/* LEFT — task identity + report note */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
          <SheetSection
            label="TASK"
            right={<span style={{ fontSize: 8.5, letterSpacing: '0.16em', color: inkOf(world.color), display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: inkOf(world.color) }} />COMPLETE
            </span>}>
            <div style={{ fontSize: 16, lineHeight: 1.35, color: 'var(--text-0)', fontWeight: 400 }}>{task.title}</div>
            {task.tags.length > 0 &&
            <div style={{ display: 'flex', gap: 12, marginTop: 9, flexWrap: 'wrap' }}>
              {task.tags.map((tg) =>
              <span key={tg} style={{ fontSize: 9, letterSpacing: '0.1em', color: 'var(--text-3)' }}>#{tg}</span>
              )}
            </div>
            }
          </SheetSection>

          <SheetSection label="NOTES · REPORT" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <textarea
              value={notes}
              placeholder="Report on this task — outcome, blockers, follow-ups…"
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
              style={{
                width: '100%', flex: 1, resize: 'vertical', minHeight: 96, padding: '10px 12px',
                border: '1px solid var(--border-1)', background: 'var(--bg-0)',
                color: 'var(--text-1)', fontSize: 12.5, lineHeight: 1.55, fontFamily: 'var(--font-mono)'
              }} />
            <button
              onClick={() => onEdit(task.id, { notes: notes.trim() })}
              disabled={!notesDirty}
              style={{
                alignSelf: 'flex-start', marginTop: 8, padding: '7px 16px', fontSize: 9.5, letterSpacing: '0.16em',
                border: '1px solid', borderColor: notesDirty ? 'var(--accent)' : 'var(--border-2)',
                color: notesDirty ? 'var(--accent)' : 'var(--text-3)',
                background: notesDirty ? 'var(--accent-glow)' : 'transparent',
                cursor: notesDirty ? 'pointer' : 'default'
              }}>
              SAVE NOTE</button>
          </SheetSection>
        </div>

        {/* RIGHT — data sheet: timing · score · review */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {score ?
          <React.Fragment>
            <SheetSection label="TIMING">
              <SheetRow label="ESTIMATE" value={fmtDuration(task.estimate + (task.extraMin || 0))} />
              <SheetRow label="ACTUAL" value={fmtClock(score.actualSec)} color={score.deltaSec > 0 ? 'var(--warn)' : 'var(--accent)'} />
              <SheetRow
                label="DELTA"
                value={score.deltaSec === 0 ? 'ON TIME' : (score.deltaSec > 0 ? '+' : '−') + fmtDuration(Math.max(1, Math.round(Math.abs(score.deltaSec) / 60)))}
                color={score.deltaSec > 0 ? 'var(--warn)' : 'var(--accent)'} />
              {task.extraMin ?
              <SheetRow label="TIME ADJUSTED" value={`${task.extraMin > 0 ? '+' : ''}${task.extraMin}m`} color={task.extraMin > 0 ? 'var(--accent)' : 'var(--warn)'} /> : null}
            </SheetSection>

            <SheetSection label="SCORE" right={
            <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 22, color: inkOf(world.color), lineHeight: 1 }}>
                +{net}<span style={{ fontSize: 9, color: 'var(--text-3)', marginLeft: 4, letterSpacing: '0.12em' }}>PTS</span>
              </span>
            }>
              <SheetRow label="TIME BANKED" value={`+${score.banked * score.mult}${score.mult === 2 ? ' (×2 STREAK)' : ''}`} color="var(--accent)" />
              <SheetRow label="CLEAN RUN" value={score.cleanPts ? '+5' : '—'} color={score.cleanPts ? 'var(--accent)' : undefined} />
              {score.overMin > 0 && <SheetRow label="OVERTIME" value="NO PENALTY" />}
            </SheetSection>
          </React.Fragment> :
          <SheetSection label="TIMING">
            <div className="label" style={{ fontSize: 9, color: 'var(--text-3)', padding: '8px 0', lineHeight: 1.6 }}>
              NO TIMING DATA — CLOSED OUTSIDE LIVE
            </div>
          </SheetSection>
          }

          {/* PERFORMANCE REVIEW — the 1–10 self-ratings captured at close */}
          <SheetSection label="PERFORMANCE REVIEW">
            {hasReview ?
            <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <ReviewMeter label="FOCUS LEVEL" value={review.focus} color={inkOf(world.color)} />
              <ReviewMeter label="WORK QUALITY" value={review.quality} color={inkOf(world.color)} />
              <ReviewMeter label="SPEED" value={review.speed} color={inkOf(world.color)} />
            </div> :
            <div className="label" style={{ fontSize: 9, color: 'var(--text-3)', padding: '6px 0', lineHeight: 1.6 }}>
              NOT RECORDED — REVIEW SKIPPED AT CLOSE
            </div>
            }
          </SheetSection>

          <div style={{ flex: 1 }} />

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button onClick={() => {onArchive && onArchive(task.id);onClose();}} title="Archive — hide from list" style={{
              padding: '8px 14px', fontSize: 9.5, letterSpacing: '0.14em',
              border: '1px solid var(--border-2)', color: 'var(--text-1)', background: 'transparent'
            }}>ARCHIVE</button>
            <button onClick={onDelete} title="Delete task" style={{
              padding: '8px 14px', fontSize: 9.5, letterSpacing: '0.14em',
              border: '1px solid var(--danger)', color: 'var(--danger)', background: 'transparent'
            }}>DELETE</button>
            <div style={{ flex: 1 }} />
            <button onClick={onClose} style={{ padding: '8px 6px', fontSize: 9.5, letterSpacing: '0.16em', color: 'var(--text-3)', background: 'transparent' }}>CLOSE</button>
          </div>
        </div>
      </div>);

  }

}

/* ─────────── DropSection — collapsible labelled drawer (notes / history) ─────────── */
function DropSection({ label, open, onToggle, accent, hint, children }) {
  return (
    <div style={{ border: '1px solid var(--border-1)', background: 'var(--bg-1)' }}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '9px 12px', background: open ? `${accent}10` : 'transparent',
          transition: 'background 130ms', cursor: 'pointer'
        }}>
        <span className="label" style={{ fontSize: 9, color: open ? accent : 'var(--text-2)' }}>{label}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {hint && <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)' }}>{hint}</span>}
          <span style={{
            fontSize: 10, color: open ? accent : 'var(--text-3)',
            transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 160ms', display: 'inline-block'
          }}>▸</span>
        </span>
      </button>
      {open && <div style={{ padding: '2px 12px 12px', animation: 'cardDrop 140ms ease-out' }}>{children}</div>}
    </div>);

}

/* ─────────── NewTaskCard — full add-task screen (title first, time starts at 0:00) ─────────── */
function NewTaskCard({ world, onCreate, onStart, onCancel }) {
  const [title, setTitle] = useStateW('');
  const [estimate, setEstimate] = useStateW(0); // minutes — starts at 00:00
  const [tags, setTags] = useStateW([]);
  const [notes, setNotes] = useStateW('');
  const [openSection, setOpenSection] = useStateW(null); // 'notes' | 'history' | null
  const [revealed, setRevealed] = useStateW(false); // time + details unlock only after the Enter/Continue trigger
  const titleRef = useRefW(null);
  const firstTimeBtnRef = useRefW(null);

  // Focus the title first — user names the task before anything else.
  useEffectW(() => {titleRef.current && titleRef.current.focus();}, []);

  const hasTitle = title.trim().length > 0;
  const ready = hasTitle && estimate > 0; // everything unlocks once time is on the clock

  // Enter (or the Continue button) is the trigger: lock the title in, reveal the
  // time controls + details, and jump focus to the clock.
  function reveal() {
    if (!hasTitle) return;
    setRevealed(true);
    requestAnimationFrame(() => firstTimeBtnRef.current && firstTimeBtnRef.current.focus());
  }

  function payload() {
    return { title: title.trim(), estimate: Math.max(1, estimate), tags, notes: notes.trim() };
  }

  const lockedBtn = {
    cursor: 'default', borderColor: 'var(--border-2)', color: 'var(--text-3)', background: 'transparent'
  };

  return (
    <div style={{
      position: 'relative',
      background: 'transparent',
      padding: '18px 18px 22px 18px',
      borderBottom: '1px solid var(--border-1)',
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      animation: 'cardDrop 160ms ease-out'
    }}>
      {/* CLOSE — bare X, top right (no box) */}
      <button
        onClick={onCancel}
        title="Close"
        aria-label="Close"
        style={{
          position: 'absolute', top: 12, right: 10,
          width: 22, height: 22,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', color: 'var(--text-3)',
          background: 'transparent', cursor: 'pointer', fontSize: 17, lineHeight: 1,
          transition: 'color 130ms'
        }}
        onMouseEnter={(e) => {e.currentTarget.style.color = 'var(--danger)';}}
        onMouseLeave={(e) => {e.currentTarget.style.color = 'var(--text-3)';}}>
        ×</button>

      {/* TITLE — always visible */}
      <div>
        <div className="label" style={{ fontSize: 9, marginBottom: 5, display: 'flex', justifyContent: 'space-between', paddingRight: 30 }}>
          <span>TASK</span>
          {!hasTitle ? <span style={{ color: inkOf(world.color), letterSpacing: '0.14em' }}>NAME IT FIRST</span> :
          !revealed ? <span style={{ color: inkOf(world.color), letterSpacing: '0.14em' }}>↵ ENTER TO CONTINUE</span> : null}
        </div>
        <textarea
          ref={titleRef}
          value={title}
          placeholder="TASK TITLE"
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {if (e.key === 'Enter' && !e.shiftKey) {e.preventDefault();reveal();}}}
          rows={2}
          style={{
            width: '100%', resize: 'none', padding: '6px 0',
            border: 'none', borderBottom: `1px solid ${hasTitle ? 'var(--border-2)' : world.color + '88'}`,
            background: 'transparent',
            color: 'var(--text-0)', fontSize: 16, lineHeight: 1.4,
            fontFamily: 'var(--font-mono)', letterSpacing: '0.04em'
          }} />
      </div>

      {/* CONTINUE — explicit trigger that mirrors the Enter key (only before reveal) */}
      {!revealed &&
      <button
        onClick={reveal}
        disabled={!hasTitle}
        title={hasTitle ? 'Continue — set the time' : 'Name the task first'}
        style={{
          alignSelf: 'flex-start', padding: 0,
          border: 'none', background: 'transparent',
          color: hasTitle ? inkOf(world.color) : 'var(--text-3)',
          fontSize: 11, letterSpacing: '0.18em', fontWeight: 600,
          display: 'inline-flex', alignItems: 'center', gap: 8,
          cursor: hasTitle ? 'pointer' : 'default'
        }}>
          ADD TASK →</button>
      }

      {/* CLOCK + TIME CONTROLS — hidden until the Enter/Continue trigger fires */}
      <div style={{
        overflow: 'hidden',
        maxHeight: revealed ? 280 : 0,
        opacity: revealed ? 1 : 0,
        transition: 'max-height 260ms ease, opacity 220ms ease'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, paddingTop: 4 }}>
          <span className="label" style={{ fontSize: 9, color: 'var(--text-2)' }}>TIME REMAINING</span>
          <span className="num" style={{
            fontFamily: 'var(--font-mono)', fontSize: 44, fontWeight: 300, lineHeight: 1,
            color: estimate > 0 ? world.color : 'var(--text-2)',
            textShadow: estimate > 0 ? `0 0 24px ${world.color}55` : 'none',
            transition: 'color 160ms, text-shadow 160ms'
          }}>{String(Math.floor(estimate)).padStart(2, '0')}:00</span>

          {/* ADD row */}
          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            {[5, 15, 25].map((m) =>
            <button key={m} ref={m === 5 ? firstTimeBtnRef : null} type="button" onClick={() => setEstimate((e) => Math.max(0, e + m))}
            style={{
              width: 50, padding: '6px 0', fontSize: 11, letterSpacing: '0.02em',
              fontFamily: 'var(--font-mono)', borderRadius: 7,
              border: `1px solid ${world.color}`, color: inkOf(world.color),
              background: `${world.color}14`, cursor: 'pointer',
              transition: 'background 130ms, transform 80ms'
            }}
            onMouseEnter={(e) => {e.currentTarget.style.background = `${world.color}26`;}}
            onMouseLeave={(e) => {e.currentTarget.style.background = `${world.color}14`;}}
            onMouseDown={(e) => {e.currentTarget.style.transform = 'scale(0.95)';}}
            onMouseUp={(e) => {e.currentTarget.style.transform = 'scale(1)';}}>
              +{m}m</button>
            )}
          </div>

          {/* SUBTRACT + CLEAR row */}
          <div style={{
            display: 'flex', gap: 6, marginTop: 6,
            opacity: estimate > 0 ? 1 : 0,
            pointerEvents: estimate > 0 ? 'auto' : 'none',
            transition: 'opacity 160ms'
          }}>
            {[5, 15].map((m) => {
              const blocked = estimate - m < 0;
              return (
                <button key={m} type="button" disabled={blocked}
                onClick={() => setEstimate((e) => Math.max(0, e - m))}
                style={{
                  width: 50, padding: '4px 0', fontSize: 10, letterSpacing: '0.02em',
                  fontFamily: 'var(--font-mono)', borderRadius: 7,
                  border: `1px solid ${blocked ? 'var(--border-2)' : 'var(--warn)'}`,
                  color: blocked ? 'var(--text-3)' : 'var(--warn)',
                  background: blocked ? 'transparent' : 'rgba(232,197,71,0.10)',
                  cursor: blocked ? 'default' : 'pointer',
                  opacity: blocked ? 0.45 : 1,
                  transition: 'background 130ms'
                }}>−{m}m</button>);

            })}
            <button type="button" onClick={() => setEstimate(0)}
            style={{
              width: 50, padding: '4px 0', fontSize: 9, letterSpacing: '0.08em',
              fontFamily: 'var(--font-mono)', borderRadius: 7,
              border: '1px solid var(--border-2)', color: 'var(--text-2)',
              background: 'transparent', cursor: 'pointer',
              transition: 'border-color 130ms, color 130ms'
            }}
            onMouseEnter={(e) => {e.currentTarget.style.borderColor = 'var(--danger)';e.currentTarget.style.color = 'var(--danger)';}}
            onMouseLeave={(e) => {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = 'var(--text-2)';}}>
              CLEAR</button>
          </div>
        </div>
      </div>

      {/* NOTES + HISTORY — collapsible drawers, available once the time step is revealed */}
      <div style={{
        display: 'flex', flexDirection: 'column', gap: 8,
        maxHeight: revealed ? 600 : 0, overflow: 'hidden',
        opacity: revealed ? 1 : 0,
        transition: 'max-height 260ms ease, opacity 220ms ease'
      }}>
        <DropSection
          label="NOTES"
          accent={world.color}
          open={openSection === 'notes'}
          hint={notes.trim() ? `${notes.trim().length} CHARS` : 'OPTIONAL'}
          onToggle={() => setOpenSection((s) => s === 'notes' ? null : 'notes')}>
          <textarea
            value={notes}
            placeholder="Context, links, sub-steps…"
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            style={{
              width: '100%', resize: 'vertical', minHeight: 64, padding: '6px 0',
              border: 'none', borderBottom: '1px solid var(--border-2)', background: 'transparent',
              color: 'var(--text-1)', fontSize: 12, lineHeight: 1.5, fontFamily: 'var(--font-mono)'
            }} />
        </DropSection>

        <DropSection
          label="HISTORY"
          accent={world.color}
          open={openSection === 'history'}
          hint="NOT STARTED"
          onToggle={() => setOpenSection((s) => s === 'history' ? null : 'history')}>
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
            padding: '18px 12px', border: '1px dashed var(--border-2)', textAlign: 'center'
          }}>
            <span className="label" style={{ fontSize: 9, color: 'var(--text-2)' }}>NO HISTORY YET</span>
            <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)', lineHeight: 1.6 }}>
              RUNS &amp; TIME ADJUSTMENTS APPEAR<br />HERE ONCE THIS TASK IS STARTED
            </span>
          </div>
        </DropSection>
      </div>

      {/* ACTIONS — only after the time step is revealed */}
      {revealed &&
      <div style={{ display: 'flex', gap: 26, alignItems: 'center', marginTop: 2 }}>
        <button
          onClick={() => ready && onStart(payload())}
          disabled={!ready}
          title={ready ? 'Create and start now' : 'Add a title and time first'}
          style={{
            padding: 0, border: 'none', background: 'transparent',
            color: ready ? inkOf(world.color) : 'var(--text-3)',
            fontSize: 11, letterSpacing: '0.18em', fontWeight: 600,
            display: 'inline-flex', alignItems: 'center', gap: 8,
            cursor: ready ? 'pointer' : 'default'
          }}>
          ▶ START TASK</button>
        <button
          onClick={() => ready && onCreate(payload())}
          disabled={!ready}
          style={{
            padding: 0, border: 'none', background: 'transparent',
            fontSize: 11, letterSpacing: '0.18em', fontWeight: 600,
            color: ready ? 'var(--accent)' : 'var(--text-3)',
            cursor: ready ? 'pointer' : 'default'
          }}>
          ADD TASK</button>
      </div>
      }
    </div>);

}

/* ─────────── EditTaskCard — cockpit-styled editor for an existing OPEN task ───────────
   Mirrors the add-task card: sharp edges, big clock + preset time controls, and
   collapsible NOTES / HISTORY / TAGS drawers. Edits patch the task immediately. */
function EditTaskCard({ task, world, onEdit, onDelete, onStart, onClose, selected, onToggleSession, liveRemainingSec }) {
  const [title, setTitle] = useStateW(task.title);
  const [notes, setNotes] = useStateW(task.notes || '');
  const [saved, setSaved] = useStateW(false); // brief ✓ SAVED flash after committing
  const savedTimer = useRefW(null);
  const [showTags, setShowTags] = useStateW(false); // reveal the tag editor
  const [editingTime, setEditingTime] = useStateW(false); // reveal +/- presets while running
  const [timeMode, setTimeMode] = useStateW('add'); // 'add' | 'sub' — sign for the amount buttons
  useEffectW(() => () => clearTimeout(savedTimer.current), []);
  const accent = world.color;
  const estimate = task.estimate;
  // In Live, the real remaining seconds are passed in so the clock stays accurate.
  const liveMode = liveRemainingSec != null;
  const effMin = task.estimate + (task.extraMin || 0);
  const spentMin = liveMode ? Math.max(0, Math.round((effMin * 60 - liveRemainingSec) / 60)) : Math.round((task.spent || 0) / 60);
  const started = liveMode || (task.spent || 0) > 0;

  // Title + notes are held as drafts and committed only via the SAVE button
  // (or Enter in the title), so an in-progress edit is never written until asked.
  const dirty = title.trim() !== task.title || notes.trim() !== (task.notes || '');
  function save() {
    if (!dirty) return;
    const t = title.trim();
    onEdit(task.id, { title: t || task.title, notes: notes.trim() });
    if (!t) setTitle(task.title);
    setSaved(true);
    clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 1400);
  }
  // EDIT TIME +/- nudges the time budget via extraMin, so every change is logged
  // as a +/- adjustment (audit trail) rather than silently rewriting the estimate.
  const adjustTime = (delta) => onEdit(task.id, { extraMin: (task.extraMin || 0) + delta });

  const remainMin = effMin - spentMin; // may go negative → overtime
  // Seconds-accurate remaining, so opening this screen mirrors the live timer
  // exactly (not rounded to the nearest whole minute).
  const remainSec = effMin * 60 - (task.spent || 0);
  const over = liveMode ? liveRemainingSec < 0 : remainSec < 0;

  // pause log → count, total paused duration, reasons (deduped w/ counts)
  const pauses = task.pauses || [];
  const pauseCount = pauses.length;
  const pausedSec = pauses.reduce((s, p) => s + (p.sec || 0), 0);

  // The single hero clock: estimate before start, remaining once running.
  const clockLabel = started ? over ? 'OVERTIME' : 'TIME REMAINING' : 'TIME ESTIMATE';
  const clockText = liveMode ?
  (over ? '+' : '') + fmtClock(Math.abs(liveRemainingSec)) :
  started ?
  (over ? '+' : '') + fmtClock(Math.abs(remainSec)) :
  String(Math.floor(effMin)).padStart(2, '0') + ':00';
  // Once a task has started (e.g. reaching this screen from a pause), the clock
  // turns the same yellow the world list uses for in-progress timers.
  const clockColor = over ? 'var(--danger)' : started ? 'var(--warn)' : accent;
  const clockGlow = over ? 'rgba(255,92,92,0.33)' : started ? 'rgba(232,197,71,0.33)' : `${accent}55`;

  // Task timer data — goal/estimate, time spent, and pause accounting.
  const timerRows = started ?
  [
  ['Goal', fmtDuration(effMin)],
  ['Time spent', `${spentMin}m`],
  ['Time adjusted', task.extraMin ? `${task.extraMin > 0 ? '+' : ''}${task.extraMin}m` : '—'],
  ['Paused', pauseCount ? `${pauseCount}× · ${fmtDuration(Math.max(1, Math.round(pausedSec / 60)))}` : 'never']] :

  [
  ['Goal', fmtDuration(effMin)],
  ['Time adjusted', task.extraMin ? `${task.extraMin > 0 ? '+' : ''}${task.extraMin}m` : '—']];


  // mini progress ring echoing the orbit orbs
  const ringPct = effMin > 0 ? Math.min(1, spentMin / effMin) : 0;
  const ringCirc = 2 * Math.PI * 10;

  const chipBase = {
    display: 'inline-flex', alignItems: 'center', gap: 7,
    padding: '8px 13px', fontSize: 10, letterSpacing: '0.14em',
    fontFamily: 'var(--font-mono)', border: '1px solid var(--border-2)',
    color: 'var(--text-1)', background: 'transparent', cursor: 'pointer',
    whiteSpace: 'nowrap', transition: 'border-color 130ms, color 130ms, background 130ms'
  };

  return (
    <div style={{
      position: 'relative', border: '1px solid var(--border-2)', borderLeft: `3px solid ${accent}`,
      background: 'var(--bg-0)', overflow: 'hidden', fontFamily: 'var(--font-mono)'
    }}>
      {/* TOP BAR — board breadcrumb + status + close */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '12px 16px', borderBottom: '1px solid var(--border-1)'
      }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 9,
          fontSize: 9.5, color: 'var(--text-2)', letterSpacing: '0.13em',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: accent, flexShrink: 0 }} />
          {world.sector} · {world.codename}
          <span style={{ color: 'var(--text-3)' }}>·</span>
          <span style={{ color: started ? 'var(--warn)' : 'var(--text-3)' }}>{started ? 'ACTIVE' : 'OPEN'}</span>
        </span>
        <span style={{ flex: 1 }} />
        <button
          onClick={onClose} aria-label="Close"
          style={{
            width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid var(--border-2)', color: 'var(--text-2)', background: 'transparent',
            fontSize: 15, lineHeight: 1, flexShrink: 0, cursor: 'pointer',
            transition: 'border-color 130ms, color 130ms'
          }}
          onMouseEnter={(e) => {e.currentTarget.style.borderColor = 'var(--danger)';e.currentTarget.style.color = 'var(--danger)';}}
          onMouseLeave={(e) => {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = 'var(--text-2)';}}>
          ×</button>
      </div>

      {/* BODY — title (left) · clock + start + telemetry (right) */}
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        {/* LEFT — title */}
        <div style={{ flex: 1, minWidth: 0, padding: '18px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', gap: 15 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <svg width="24" height="24" viewBox="0 0 26 26" style={{ flexShrink: 0, marginTop: 5 }}>
              <circle cx="13" cy="13" r="10" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="1.5" />
              <circle cx="13" cy="13" r="10" fill="none" stroke={over ? 'var(--danger)' : accent} strokeWidth="1.5"
              strokeDasharray={`${ringCirc * ringPct} ${ringCirc}`} transform="rotate(-90 13 13)"
              style={{ transition: 'stroke-dasharray 300ms' }} />
            </svg>
            <textarea
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={(e) => {e.currentTarget.style.borderColor = 'transparent';e.currentTarget.style.background = 'transparent';}}
              onFocus={(e) => {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.background = 'var(--bg-1)';}}
              onKeyDown={(e) => {if (e.key === 'Enter' && !e.shiftKey) {e.preventDefault();save();e.currentTarget.blur();}}}
              rows={2}
              style={{
                flex: 1, resize: 'none', padding: '4px 8px', minWidth: 0,
                border: '1px solid transparent', background: 'transparent',
                color: 'var(--text-0)', fontSize: 19, fontWeight: 500, lineHeight: 1.3,
                fontFamily: 'var(--font-sans)', letterSpacing: '0.01em',
                transition: 'border-color 130ms, background 130ms'
              }} />
          </div>

          {/* DESCRIPTION — under the title */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-2)" strokeWidth="2" strokeLinecap="round">
                <line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="14" y2="17" />
              </svg>
              <span className="label" style={{ fontSize: 9.5, letterSpacing: '0.18em', color: 'var(--text-1)' }}>DESCRIPTION</span>
            </div>
            <textarea
              value={notes}
              placeholder="Context, links, sub-steps…"
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              style={{
                width: '100%', resize: 'vertical', minHeight: 84, padding: '10px 12px',
                border: '1px solid var(--border-1)', background: 'var(--bg-1)',
                color: 'var(--text-1)', fontSize: 12.5, lineHeight: 1.55, fontFamily: 'var(--font-mono)'
              }} />
          </div>

          {/* ACTION BAR — session · tags · delete · room for more */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {onToggleSession &&
            <button
              onClick={onToggleSession}
              title={selected ? 'In the session builder — tap to remove' : 'Add this task to the session builder'}
              style={{ ...chipBase, borderColor: selected ? accent : 'var(--border-2)', color: selected ? inkOf(accent) : 'var(--text-1)', background: selected ? `${accent}12` : 'transparent' }}
              onMouseEnter={(e) => {if (!selected) {e.currentTarget.style.borderColor = accent;e.currentTarget.style.color = inkOf(accent);}}}
              onMouseLeave={(e) => {if (!selected) {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = 'var(--text-1)';}}}>
                {selected ? '✓ IN SESSION' : '＋ SESSION'}
              </button>
            }
            <button
              onClick={() => setShowTags((v) => !v)}
              style={{ ...chipBase, borderColor: showTags ? accent : 'var(--border-2)', color: showTags ? inkOf(accent) : 'var(--text-1)', background: showTags ? `${accent}12` : 'transparent' }}
              onMouseEnter={(e) => {if (!showTags) {e.currentTarget.style.borderColor = accent;e.currentTarget.style.color = inkOf(accent);}}}
              onMouseLeave={(e) => {if (!showTags) {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = 'var(--text-1)';}}}>
              TAGS{(task.tags || []).length ? <span style={{ color: 'var(--text-3)', marginLeft: 4 }}>{(task.tags || []).length}</span> : null}
            </button>
            <button
              onClick={onDelete} title="Delete task"
              style={{ ...chipBase, color: 'var(--text-2)' }}
              onMouseEnter={(e) => {e.currentTarget.style.borderColor = 'var(--danger)';e.currentTarget.style.color = 'var(--danger)';}}
              onMouseLeave={(e) => {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = 'var(--text-2)';}}>
              DELETE
            </button>
            <span style={{ flex: 1 }} />
            <button
              onClick={save}
              disabled={!dirty && !saved}
              title={dirty ? 'Save changes' : 'No unsaved changes'}
              style={{
                ...chipBase,
                borderColor: saved ? inkOf(accent) : dirty ? 'var(--accent)' : 'var(--border-2)',
                color: saved ? inkOf(accent) : dirty ? 'var(--accent)' : 'var(--text-3)',
                background: saved ? `${accent}14` : dirty ? 'var(--accent-glow)' : 'transparent',
                cursor: dirty ? 'pointer' : 'default', fontWeight: 600
              }}>
              {saved ? '✓ SAVED' : dirty ? 'SAVE' : 'SAVED'}
            </button>
          </div>

          {/* TAGS editor / read-only strip */}
          {showTags &&
          <div style={{ animation: 'pauseFadeUp 200ms ease-out' }}>
              <TagsEditor tags={task.tags || []} accent={accent} onChange={(tags) => onEdit(task.id, { tags })} />
            </div>
          }
        </div>

        {/* RIGHT — clock · start/resume · edit time · telemetry */}
        <div style={{
          width: 268, flexShrink: 0, padding: '16px 18px',
          borderLeft: '1px solid var(--border-1)', background: 'var(--bg-0)',
          display: 'flex', flexDirection: 'column', gap: 14
        }}>
          {/* CLOCK + START/RESUME — one block */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.22em', color: over ? 'var(--danger)' : 'var(--text-3)' }}>{clockLabel}</span>
            <span className="num" style={{
              fontSize: 38, fontWeight: 300, lineHeight: 1,
              color: clockColor, textShadow: `0 0 14px ${clockGlow}`, fontFamily: "Righteous"
            }}>{clockText}</span>
            {started &&
            <span className="label" style={{ fontSize: 8, color: 'var(--text-3)', marginTop: 3 }}>{spentMin}m OF {fmtDuration(effMin)} ELAPSED</span>
            }

            {onStart &&
            <button onClick={onStart} title={started ? 'Resume — back to Live' : 'Start now — go straight to Live'}
            style={{
              width: '100%', marginTop: 12, padding: '11px',
              border: `1px solid ${started ? 'var(--warn)' : accent}`,
              background: started ? 'var(--warn)' : accent,
              color: started ? 'var(--bg-0)' : btnInkOf(accent),
              fontSize: 11, fontWeight: 700, letterSpacing: '0.18em', cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8
            }}>▶ {started ? 'RESUME' : 'START'}</button>
            }

            <button type="button" onClick={() => setEditingTime((v) => !v)}
            style={{
              alignSelf: 'flex-start', marginTop: 10, padding: '5px 13px', fontSize: 9, letterSpacing: '0.16em',
              fontFamily: 'var(--font-mono)',
              border: `1px solid ${editingTime ? accent : 'var(--border-2)'}`,
              color: editingTime ? accent : 'var(--text-2)',
              background: editingTime ? `${accent}12` : 'transparent', cursor: 'pointer',
              transition: 'border-color 130ms, color 130ms, background 130ms'
            }}>{editingTime ? 'DONE' : 'EDIT TIME'}</button>

            {editingTime &&
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12, animation: 'pauseFadeUp 240ms ease-out' }}>
                <div style={{ display: 'flex', border: '1px solid var(--border-2)', overflow: 'hidden' }}>
                  {[['add', '＋ ADD', accent], ['sub', '－ SUB', 'var(--warn)']].map(([mode, lbl, c]) => {
                  const activeM = timeMode === mode;
                  return (
                    <button key={mode} type="button" onClick={() => setTimeMode(mode)}
                    style={{
                      flex: 1, padding: '7px 0', fontSize: 9.5, letterSpacing: '0.08em', fontFamily: 'var(--font-mono)',
                      border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
                      background: activeM ? c : 'transparent', color: activeM ? 'var(--bg-0)' : 'var(--text-2)',
                      fontWeight: activeM ? 600 : 400, transition: 'background 130ms, color 130ms'
                    }}>{lbl}</button>);

                })}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[5, 15, 25].map((m) => {
                  const sub = timeMode === 'sub';
                  const blocked = sub && effMin - m < 1;
                  const c = sub ? 'var(--warn)' : accent;
                  return (
                    <button key={m} type="button" disabled={blocked}
                    onClick={() => adjustTime(sub ? -m : m)}
                    style={{
                      flex: 1, padding: '7px 0', fontSize: 11, letterSpacing: '0.02em', fontFamily: 'var(--font-mono)',
                      border: `1px solid ${blocked ? 'var(--border-2)' : c}`, color: blocked ? 'var(--text-3)' : c,
                      background: blocked ? 'transparent' : sub ? 'rgba(232,197,71,0.10)' : `${accent}14`,
                      cursor: blocked ? 'default' : 'pointer', opacity: blocked ? 0.4 : 1, transition: 'background 130ms'
                    }}>{sub ? '−' : '+'}{m}m</button>);

                })}
                </div>
              </div>
            }
          </div>

          <div style={{ height: 1, background: 'var(--border-1)' }} />

          {/* TELEMETRY ROWS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.22em', color: 'var(--text-3)', marginBottom: 6 }}>TELEMETRY</span>
            {timerRows.map(([k, v]) =>
            <div key={k} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, padding: '6px 0', borderBottom: '1px solid var(--border-1)' }}>
                <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.14em' }}>{k}</span>
                <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-0)' }}>{v}</span>
              </div>
            )}
          </div>

          {/* PAUSE / ACTIVITY LOG */}
          {started && pauseCount > 0 &&
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.22em', color: 'var(--warn)' }}>PAUSE LOG</span>
              {pauses.map((p, i) =>
            <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '6px 9px', border: '1px solid var(--border-1)', background: 'var(--bg-0)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span style={{ width: 5, height: 5, background: 'var(--warn)', flexShrink: 0 }} />
                    <span style={{ color: 'var(--text-1)', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.reason}</span>
                  </span>
                  <span className="num" style={{ color: 'var(--warn)', fontSize: 10.5, fontFamily: 'var(--font-mono)', flexShrink: 0 }}>{fmtClock(p.sec)}</span>
                </div>
            )}
            </div>
          }
        </div>
      </div>
    </div>);

}

/* ─────────── StepLabel / Reveal — staged-form scaffolding ─────────── */
function StepLabel({ n, title, hint, state, accent }) {
  const lit = state !== 'pending';
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
        <span className="num" style={{
          fontSize: 10, letterSpacing: '0.06em', fontWeight: 700,
          color: lit ? accent : 'var(--text-3)',
          opacity: state === 'done' ? 0.6 : 1, transition: 'color 200ms'
        }}>{n}</span>
        <span style={{ width: 16, height: 1, background: lit ? accent : 'var(--border-2)', opacity: state === 'done' ? 0.5 : 1 }} />
        <span className="label" style={{ fontSize: 9.5, letterSpacing: '0.24em', color: lit ? 'var(--text-1)' : 'var(--text-3)' }}>{title}</span>
      </span>
      {hint &&
      <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.16em', color: state === 'active' ? inkOf(accent) : 'var(--text-3)', whiteSpace: 'nowrap' }}>{hint}</span>}
    </div>);
}

function Reveal({ open, mt = 0, children }) {
  return (
    <div style={{
      overflow: 'hidden',
      maxHeight: open ? 1200 : 0,
      opacity: open ? 1 : 0,
      marginTop: open ? mt : 0,
      transition: 'max-height 380ms cubic-bezier(0.2,0.8,0.2,1), opacity 300ms ease, margin-top 300ms ease'
    }}>{children}</div>);
}

/* ─────────── TaskEditor — shared inline form ─────────── */
function TaskEditor({ task, world, onSave, onCancel, onDelete, isNew }) {
  const [val, setVal] = useStateW({
    title: task?.title || '',
    estimate: task?.estimate ?? (isNew ? 0 : 30),
    tags: (task?.tags || []).join(', '),
    notes: task?.notes || ''
  });
  const [showMore, setShowMore] = useStateW(!isNew && !!(task?.notes || (task?.tags || []).length));
  const titleRef = useRefW(null);
  const firstPresetRef = useRefW(null);
  useEffectW(() => { if (isNew && titleRef.current) titleRef.current.focus(); }, []);

  function commit() {
    const title = val.title.trim();
    if (!title) {onCancel?.();return;}
    onSave({
      title,
      estimate: Math.max(1, parseInt(val.estimate, 10) || 1),
      tags: val.tags.split(',').map((t) => t.trim()).filter(Boolean),
      notes: val.notes.trim()
    });
  }

  const cur = parseInt(val.estimate, 10) || 0;
  const hasTitle = val.title.trim().length > 0;
  const ready = hasTitle && cur > 0;
  const ink = inkOf(world.color);
  const PRESETS = [2, 5, 25];
  const ADD = [5, 15, 25];

  // Bare text-link control shared by the inline preset/utility buttons (no boxes).
  const ctlBtn = {
    flexShrink: 0, cursor: 'pointer',
    padding: '4px 2px', fontSize: 11, letterSpacing: '0.04em',
    border: 'none', color: 'var(--text-2)', background: 'transparent'
  };

  // ═══════════ NEW-TASK — staged flow: name → allocate time → confirm ═══════════
  if (isNew) {
    const presetChip = {
      flex: '0 0 auto', padding: '10px 17px', fontFamily: 'var(--font-mono)',
      fontSize: 12.5, fontWeight: 600, letterSpacing: '0.03em',
      color: ink, background: `${world.color}10`, border: `1px solid ${world.color}40`,
      cursor: 'pointer', transition: 'background 140ms, border-color 140ms, transform 90ms'
    };
    return (
      <div style={{
        position: 'relative', background: 'var(--bg-1)',
        border: '1px solid var(--border-1)',
        maxHeight: '86vh', overflowY: 'auto',
        boxShadow: '0 32px 90px -28px rgba(0,0,0,0.82)',
        fontFamily: 'var(--font-mono)'
      }}>
        <span className="hud-corner-tl" /><span className="hud-corner-tr" />
        <span className="hud-corner-bl" /><span className="hud-corner-br" />
        <div style={{ height: 2, background: `linear-gradient(90deg, ${world.color}, transparent 70%)` }} />

        <div style={{ padding: '24px 30px 28px', display: 'flex', flexDirection: 'column' }}>
          {/* HEADER */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 9.5, letterSpacing: '0.22em', color: 'var(--text-2)' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: world.color, boxShadow: `0 0 10px ${world.color}` }} />
              NEW TASK · <span style={{ color: ink }}>{world.name}</span>
            </span>
            <button onClick={onCancel} aria-label="Close" title="Cancel"
              style={{ border: 'none', background: 'transparent', color: 'var(--text-3)', fontSize: 18, lineHeight: 1, cursor: 'pointer', transition: 'color 130ms' }}
              onMouseEnter={(e) => {e.currentTarget.style.color = 'var(--danger)';}}
              onMouseLeave={(e) => {e.currentTarget.style.color = 'var(--text-3)';}}>×</button>
          </div>

          {/* STAGE 01 — NAME */}
          <StepLabel n="01" title="NAME" accent={world.color}
            state={hasTitle ? 'done' : 'active'}
            hint={hasTitle ? '↵ ENTER TO ALLOCATE TIME' : 'WHAT NEEDS DOING?'} />
          <input
            ref={titleRef}
            value={val.title}
            onChange={(e) => setVal((v) => ({ ...v, title: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (ready) commit();
                else if (hasTitle && firstPresetRef.current) firstPresetRef.current.focus();
              }
              if (e.key === 'Escape') onCancel();
            }}
            placeholder="Task title…"
            style={{
              width: '100%', marginTop: 12, padding: '8px 0',
              border: 'none', borderBottom: `1px solid ${hasTitle ? 'var(--border-2)' : world.color}`,
              background: 'transparent', color: 'var(--text-0)',
              fontSize: 23, fontWeight: 500, letterSpacing: '0.01em',
              fontFamily: 'var(--font-sans)', transition: 'border-color 160ms'
            }} />

          {/* STAGE 02 — ALLOCATE TIME (unlocks once the task is named) */}
          <Reveal open={hasTitle} mt={28}>
            <StepLabel n="02" title="ALLOCATE TIME" accent={world.color}
              state={cur > 0 ? 'done' : 'active'}
              hint={cur > 0 ? `${cur} MIN BUDGET` : 'TAP TO BUILD A BUDGET'} />

            {/* hero clock */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, margin: '18px 0 18px' }}>
              <span className="num" style={{
                fontSize: 58, fontWeight: 300, lineHeight: 0.9,
                color: cur > 0 ? world.color : 'var(--text-3)',
                textShadow: cur > 0 ? `0 0 30px ${world.color}55` : 'none',
                transition: 'color 180ms, text-shadow 180ms'
              }}>{String(cur).padStart(2, '0')}<span style={{ fontSize: 30, opacity: 0.45 }}>:00</span></span>
              <span className="label" style={{ fontSize: 8.5, lineHeight: 1.5, color: 'var(--text-3)', letterSpacing: '0.18em' }}>EST.<br />BUDGET</span>
            </div>

            {/* additive presets + clear — one evenly weighted row */}
            <div style={{ display: 'flex', gap: 9 }}>
              {ADD.map((p, i) =>
              <button key={p} ref={i === 0 ? firstPresetRef : null} type="button" title={`Add ${p} minutes`}
                onClick={() => setVal((v) => ({ ...v, estimate: (parseInt(v.estimate, 10) || 0) + p }))}
                style={{ ...presetChip, flex: '1 1 0', textAlign: 'center' }}
                onMouseEnter={(e) => {e.currentTarget.style.background = `${world.color}22`;e.currentTarget.style.borderColor = world.color;}}
                onMouseLeave={(e) => {e.currentTarget.style.background = `${world.color}10`;e.currentTarget.style.borderColor = `${world.color}40`;}}
                onMouseDown={(e) => {e.currentTarget.style.transform = 'scale(0.94)';}}
                onMouseUp={(e) => {e.currentTarget.style.transform = 'scale(1)';}}>+{String(p).padStart(2, '0')}:00</button>)}
              <button type="button" title="Clear the clock"
                onClick={() => setVal((v) => ({ ...v, estimate: 0 }))}
                disabled={cur === 0}
                style={{
                  flex: '1 1 0', padding: '10px 0', textAlign: 'center',
                  fontFamily: 'var(--font-mono)', fontSize: 10.5, letterSpacing: '0.12em',
                  color: cur > 0 ? 'var(--text-2)' : 'var(--text-3)', background: 'transparent',
                  border: '1px solid var(--border-2)', opacity: cur > 0 ? 1 : 0.4,
                  cursor: cur > 0 ? 'pointer' : 'default', transition: 'border-color 130ms, color 130ms'
                }}
                onMouseEnter={(e) => {if (cur > 0) {e.currentTarget.style.borderColor = 'var(--danger)';e.currentTarget.style.color = 'var(--danger)';}}}
                onMouseLeave={(e) => {e.currentTarget.style.borderColor = 'var(--border-2)';e.currentTarget.style.color = cur > 0 ? 'var(--text-2)' : 'var(--text-3)';}}>CLEAR</button>
            </div>
          </Reveal>

          {/* STAGE 03 — CONFIRM (unlocks once budgeted) */}
          <Reveal open={ready} mt={26}>
            <div style={{ height: 1, background: 'var(--border-1)', marginBottom: 20 }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
              <button onClick={commit}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 12, padding: '13px 26px',
                  border: `1px solid ${world.color}`, background: world.color, color: btnInkOf(world.color),
                  fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.22em',
                  cursor: 'pointer', boxShadow: `0 0 26px -6px ${world.color}`,
                  transition: 'transform 90ms, box-shadow 180ms'
                }}
                onMouseDown={(e) => {e.currentTarget.style.transform = 'scale(0.97)';}}
                onMouseUp={(e) => {e.currentTarget.style.transform = 'scale(1)';}}
                onMouseLeave={(e) => {e.currentTarget.style.transform = 'scale(1)';}}>
                ADD TASK <span style={{ fontSize: 14 }}>→</span></button>
              <button onClick={() => setShowMore((s) => !s)}
                style={{ ...ctlBtn, color: showMore ? ink : 'var(--text-2)', fontSize: 10, letterSpacing: '0.16em' }}>
                {showMore ? '− DETAILS' : '+ NOTES & TAGS'}</button>
            </div>

            {/* optional notes + tags */}
            <Reveal open={showMore} mt={18}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <div className="label" style={{ fontSize: 9, marginBottom: 6, letterSpacing: '0.2em' }}>NOTES</div>
                  <textarea
                    value={val.notes}
                    placeholder="Context, links, sub-steps…"
                    onChange={(e) => setVal((v) => ({ ...v, notes: e.target.value }))}
                    rows={3}
                    style={{ width: '100%', resize: 'vertical', minHeight: 54, padding: '6px 0', border: 'none', borderBottom: '1px solid var(--border-2)', background: 'transparent', color: 'var(--text-1)', fontSize: 12, lineHeight: 1.5, fontFamily: 'var(--font-mono)' }} />
                </div>
                <div>
                  <div className="label" style={{ fontSize: 9, marginBottom: 6, letterSpacing: '0.2em' }}>TAGS</div>
                  <input
                    value={val.tags}
                    placeholder="tag, tag"
                    onChange={(e) => setVal((v) => ({ ...v, tags: e.target.value }))}
                    onKeyDown={(e) => e.key === 'Enter' && commit()}
                    style={{ width: '100%', padding: '6px 0', border: 'none', borderBottom: '1px solid var(--border-2)', background: 'transparent', color: 'var(--text-0)', fontSize: 11, letterSpacing: '0.06em' }} />
                </div>
              </div>
            </Reveal>
          </Reveal>
        </div>
      </div>);
  }

  // ═══════════ EDIT existing task — compact inline row ═══════════
  return (
    <div style={{
      borderBottom: '1px solid var(--border-1)',
      background: 'transparent'
    }}>
      {/* ROW — underline fields + inline text-links; no card, no boxes */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center',
        padding: '14px 16px'
      }}>
        <input
          autoFocus
          value={val.title}
          onChange={(e) => setVal((v) => ({ ...v, title: e.target.value }))}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
          placeholder="TASK TITLE"
          style={{
            flex: '1 1 180px', minWidth: 0,
            padding: '7px 0', border: 'none',
            borderBottom: `1px solid ${val.title.trim() ? 'var(--border-2)' : world.color + '88'}`,
            background: 'transparent', color: 'var(--text-0)', fontSize: 14, letterSpacing: '0.04em'
          }} />
        

        {/* additive time presets */}
        <div style={{ display: 'flex', gap: 14, flexShrink: 0 }}>
          {PRESETS.map((p) =>
          <button key={p} type="button" title={`Add ${p} minutes`}
          onClick={() => setVal((v) => ({ ...v, estimate: (parseInt(v.estimate, 10) || 0) + p }))}
          style={{ ...ctlBtn, color: inkOf(world.color), fontWeight: 600 }}>+{p}m</button>
          )}
        </div>

        {/* minutes field */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <input
            type="number" min={0} step={1}
            value={val.estimate}
            title="Total minutes"
            onChange={(e) => setVal((v) => ({ ...v, estimate: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
            style={{
              width: 46, padding: '6px 2px', textAlign: 'center', fontWeight: 600, fontSize: 14,
              border: 'none', borderBottom: `1px solid ${cur > 0 ? 'var(--accent)' : 'var(--border-2)'}`,
              background: 'transparent', color: cur > 0 ? 'var(--accent)' : 'var(--text-0)'
            }} />
          
          <span className="label" style={{ fontSize: 9 }}>MIN</span>
        </div>

        {/* notes / tags toggle */}
        <button
          type="button"
          onClick={() => setShowMore((s) => !s)}
          title="Notes & tags"
          aria-pressed={showMore}
          style={{
            ...ctlBtn,
            width: 24, padding: '4px 0', textAlign: 'center', fontSize: 14,
            color: showMore ? inkOf(world.color) : 'var(--text-2)',
            background: 'transparent'
          }}>
          ✎</button>

        <button onClick={commit} style={{ ...ctlBtn, color: 'var(--accent)', fontWeight: 600, fontSize: 11, letterSpacing: '0.16em' }}>
          {isNew ? 'ADD TASK' : 'SAVE'}
        </button>
        <button onClick={onCancel} style={{ ...ctlBtn, color: 'var(--text-3)', fontSize: 11, letterSpacing: '0.12em' }}>CANCEL</button>
        {!isNew && onDelete &&
        <button onClick={onDelete} style={{ ...ctlBtn, color: 'var(--danger)', fontSize: 11, letterSpacing: '0.12em' }}>DEL</button>
        }
      </div>

      {/* EXPANDED — notes + tags, full column width, stays inside the left column */}
      {showMore &&
      <div style={{ padding: '0 14px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <div className="label" style={{ fontSize: 9, marginBottom: 5 }}>NOTES</div>
            <textarea
            value={val.notes}
            placeholder="Context, links, sub-steps…"
            onChange={(e) => setVal((v) => ({ ...v, notes: e.target.value }))}
            rows={3}
            style={{
              width: '100%', resize: 'vertical', minHeight: 56, padding: '6px 0',
              border: 'none', borderBottom: '1px solid var(--border-2)', background: 'transparent',
              color: 'var(--text-1)', fontSize: 12, lineHeight: 1.5, fontFamily: 'var(--font-mono)'
            }} />
          
          </div>
          <div>
            <div className="label" style={{ fontSize: 9, marginBottom: 5 }}>TAGS</div>
            <input
            value={val.tags}
            placeholder="tag, tag"
            onChange={(e) => setVal((v) => ({ ...v, tags: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && commit()}
            style={{
              width: '100%', padding: '6px 0', border: 'none', borderBottom: '1px solid var(--border-2)',
              background: 'transparent', color: 'var(--text-0)', fontSize: 11, letterSpacing: '0.06em'
            }} />
          
          </div>
        </div>
      }
    </div>);

}

/* ─────────── SessionRail — shared with ComposeView ─────────── */
function SessionRail({ sessionIds, allWorlds, onRemoveFromSession, onClearSession, onGoLive, onDropTask, onReorderSession }) {
  const [dragOver, setDragOver] = useStateW(false);
  const [dragIdx, setDragIdx] = useStateW(null); // index of the queue item being reordered
  const [overIdx, setOverIdx] = useStateW(null);

  const sessionTasks = useMemoW(() => {
    const map = {};
    allWorlds.forEach((w) => w.tasks.forEach((t) => map[t.id] = { task: t, world: w }));
    return sessionIds.map((id) => map[id]).filter(Boolean);
  }, [sessionIds, allWorlds]);

  const remainOf = (t) => Math.max(0, (t.estimate + (t.extraMin || 0)) - Math.round((t.spent || 0) / 60));
  const sessionMins = sessionTasks.reduce((s, x) => s + remainOf(x.task), 0);

  // Capacity: this block measured against everything still open across all worlds.
  const openMins = useMemoW(() => {
    let m = 0;
    allWorlds.forEach((w) => w.tasks.forEach((t) => {if (!t.done && !t.archived) m += remainOf(t);}));
    return m;
  }, [allWorlds]);
  const capPct = openMins > 0 ? Math.min(100, Math.round(sessionMins / openMins * 100)) : 0;

  // End time = now + planned minutes.
  const endLabel = useMemoW(() => {
    const d = new Date(Date.now() + sessionMins * 60000);
    let h = d.getHours();
    const m = d.getMinutes();
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12;if (h === 0) h = 12;
    return `${h}:${String(m).padStart(2, '0')} ${ap}`;
  }, [sessionMins]);

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const id = e.dataTransfer.getData('text/plain');
    if (id) onDropTask(id);
  }

  // internal reorder dnd (does not collide with external task drops — uses index payload)
  function onItemDragStart(i, e) {
    setDragIdx(i);
    e.dataTransfer.effectAllowed = 'move';
    try {e.dataTransfer.setData('application/x-queue-index', String(i));} catch (_) {}
  }
  function onItemDragOver(i, e) {
    if (dragIdx === null) return;
    e.preventDefault();
    e.stopPropagation();
    setOverIdx(i);
  }
  function onItemDrop(i, e) {
    if (dragIdx === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (onReorderSession && dragIdx !== i) onReorderSession(dragIdx, i);
    setDragIdx(null);setOverIdx(null);
  }

  const hasTasks = sessionTasks.length > 0;

  return (
    <div
      data-session-rail
      onDragOver={(e) => {if (dragIdx === null) {e.preventDefault();setDragOver(true);}}}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      style={{
        width: '100%', minWidth: 0,
        background: 'var(--bg-1)',
        display: 'flex', flexDirection: 'column',
        position: 'relative', zIndex: 3,
        overflow: 'hidden',
        outline: dragOver ? '1px solid var(--accent)' : 'none',
        outlineOffset: -1,
        borderLeft: '1px solid var(--border-2)',
        boxShadow: '-8px 0 20px -14px rgba(0,0,0,0.5)'
      }}>
      
      <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--border-2)', background: 'var(--surface)', borderTop: '2px solid var(--accent)' }}>
        <div className="label label-accent" style={{ fontSize: 9, marginBottom: 8 }}>SESSION BUILDER</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, justifyContent: 'space-between' }}>
          <span className="num" style={{ fontSize: 32, fontWeight: 300, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
            {fmtDuration(sessionMins) || '0m'}
          </span>
          <div style={{ textAlign: 'right' }}>
            <div className="label" style={{ fontSize: 9 }}>TASKS</div>
            <div className="num" style={{ fontSize: 18, color: 'var(--text-0)' }}>{String(sessionTasks.length).padStart(2, '0')}</div>
          </div>
        </div>

        {hasTasks &&
        <React.Fragment>
          {/* composed plan timeline — each task a segment ∝ its minutes, world-colored */}
          <div style={{ display: 'flex', height: 7, marginTop: 12, gap: 2 }}>
            {sessionTasks.map(({ task, world: tw }) =>
            <div key={task.id} title={`${task.title} · ${fmtDuration(remainOf(task))}`}
            style={{ flex: Math.max(1, remainOf(task)), background: tw.color, opacity: 0.85, boxShadow: `0 0 6px ${tw.color}66` }} />
            )}
          </div>
          {/* end time + capacity */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 9 }}>
            <span className="label" style={{ fontSize: 9, color: 'var(--text-2)', whiteSpace: 'nowrap' }}>
              ENDS <span style={{ color: 'var(--accent)', letterSpacing: '0.06em' }}>{endLabel}</span>
            </span>
            <span className="label" style={{ fontSize: 9, color: 'var(--text-3)', whiteSpace: 'nowrap' }}>{capPct}% OF LOAD</span>
          </div>
          <div style={{ height: 3, marginTop: 5, background: 'var(--bg-0)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ width: `${capPct}%`, height: '100%', background: 'var(--accent)', opacity: 0.8, transition: 'width 240ms' }} />
          </div>
        </React.Fragment>
        }
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '12px 18px' }}>
        {!hasTasks &&
        <div style={{
          border: '1px dashed var(--border-2)',
          padding: '34px 16px', textAlign: 'center',
          color: 'var(--text-3)', lineHeight: 1.6
        }}>
            <div style={{ fontSize: 22, marginBottom: 10, opacity: 0.6 }}>＋</div>
            <div style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--text-2)', marginBottom: 5 }}>No block planned yet</div>
            <div style={{ fontSize: 10, letterSpacing: '0.04em', color: 'var(--text-3)' }}>Tap <span style={{ color: 'var(--accent)' }}>＋</span> on a task — or drag one here — to start building your run.</div>
          </div>
        }
        {sessionTasks.map(({ task, world: tw }, i) =>
        <div key={task.id}
        className="rail-item-in"
        draggable
        onDragStart={(e) => onItemDragStart(i, e)}
        onDragOver={(e) => onItemDragOver(i, e)}
        onDrop={(e) => onItemDrop(i, e)}
        onDragEnd={() => {setDragIdx(null);setOverIdx(null);}}
        style={{
          padding: '10px 10px', marginBottom: 6,
          border: `2px solid ${overIdx === i && dragIdx !== null ? 'var(--accent)' : tw.color + '88'}`,
          background: `linear-gradient(to right, ${tw.color}11, transparent)`,
          display: 'flex', alignItems: 'center', gap: 8,
          opacity: dragIdx === i ? 0.4 : 1,
          cursor: 'grab', animation: 'railItemIn 240ms ease-out both'
        }}>
            {/* drag handle */}
            <span style={{ flexShrink: 0, color: tw.color, opacity: 0.7, fontSize: 12, lineHeight: 1, cursor: 'grab', letterSpacing: '-1px' }} title="Drag to reorder">⠿</span>
            <span className="num label" style={{ color: tw.color, fontSize: 9, width: 16, flexShrink: 0 }}>
              {String(i + 1).padStart(2, '0')}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, lineHeight: 1.3, color: 'var(--text-0)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {task.title}
              </div>
              <div style={{ fontSize: 9, color: 'var(--text-3)', letterSpacing: '0.1em', marginTop: 2 }}>
                {tw.name}
              </div>
            </div>
            {/* clear time-left clock */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0, lineHeight: 1.1 }}>
              <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 500, color: inkOf(tw.color), whiteSpace: 'nowrap' }}>
                {fmtClock(remainOf(task) * 60)}
              </span>
              <span className="label" style={{ fontSize: 7.5, color: 'var(--text-3)', letterSpacing: '0.16em', marginTop: 1 }}>
                {(task.spent || 0) > 0 ? 'LEFT' : 'EST'}
              </span>
            </div>
            <button onClick={() => onRemoveFromSession(task.id)} title="Remove from plan" style={{ color: 'var(--text-3)', fontSize: 14, padding: '0 2px 0 4px', flexShrink: 0 }}>×</button>
          </div>
        )}
      </div>

      <div style={{ padding: '14px 18px', borderTop: '1px solid var(--border-1)' }}>
        {hasTasks &&
        <button onClick={onClearSession} style={{
          width: '100%', padding: '6px',
          color: 'var(--text-3)', fontSize: 9, letterSpacing: '0.16em',
          marginBottom: 8
        }}>CLEAR PLAN</button>
        }
        <button
          disabled={!hasTasks}
          onClick={onGoLive}
          style={{
            width: '100%', padding: '16px',
            background: !hasTasks ? 'transparent' : 'var(--accent)',
            color: !hasTasks ? 'var(--text-3)' : 'var(--bg-0)',
            fontSize: 14, fontWeight: 600, letterSpacing: '0.24em',
            border: '1px solid',
            borderColor: !hasTasks ? 'var(--border-2)' : 'var(--accent)',
            cursor: !hasTasks ? 'not-allowed' : 'pointer',
            boxShadow: hasTasks ? '0 0 22px -6px var(--accent)' : 'none',
            position: 'relative', transition: 'all 160ms'
          }}>
          
          ▶ GO LIVE
          {hasTasks &&
          <span style={{
            position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)',
            fontSize: 10, opacity: 0.7
          }}>{fmtDuration(sessionMins)}</span>
          }
        </button>
      </div>
    </div>);

}

/* ─────────── WorldTelemetryStrip — slim ambient footer that anchors the world screen ─────────── */
function WorldTelemetryStrip({ world }) {
  const startOfDay = (ts) => {const d = new Date(ts);d.setHours(0, 0, 0, 0);return d.getTime();};
  const todayStart = startOfDay(Date.now());

  const stats = useMemoW(() => {
    const done = world.tasks.filter((t) => t.done);
    // per-day points for the last 7 days (index 0 = 6 days ago … 6 = today)
    const days = Array.from({ length: 7 }, () => ({ pts: 0, count: 0 }));
    let focusSecToday = 0,doneToday = 0,ptsToday = 0;
    done.forEach((t) => {
      const sc = taskScore(t);
      const net = sc ? sc.effPts + sc.overPts : 0;
      const when = t.completedAt || 0;
      const dayIdx = 6 - Math.floor((todayStart - startOfDay(when)) / 86400000);
      if (dayIdx >= 0 && dayIdx <= 6) {days[dayIdx].pts += net;days[dayIdx].count += 1;}
      if (when >= todayStart) {
        doneToday += 1;ptsToday += net;
        focusSecToday += t.actualSec != null ? t.actualSec : t.spent || 0;
      }
    });
    // streak: consecutive days up to today with ≥1 completion
    let streak = 0;
    for (let i = 6; i >= 0; i--) {if (days[i].count > 0) streak++;else if (i < 6) break;else break;}
    // recompute streak properly walking back from today
    streak = 0;
    for (let back = 0; back < 60; back++) {
      const dayStart = todayStart - back * 86400000;
      const has = done.some((t) => startOfDay(t.completedAt || 0) === dayStart);
      if (has) streak++;else break;
    }
    return { days, focusMin: Math.round(focusSecToday / 60), doneToday, ptsToday, streak };
  }, [world.tasks]);

  const maxPts = Math.max(1, ...stats.days.map((d) => Math.abs(d.pts)));
  const ink = inkOf(world.color);

  const Cell = ({ label, value, color }) =>
  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
      <span className="label" style={{ fontSize: 8, letterSpacing: '0.18em', color: 'var(--text-3)' }}>{label}</span>
      <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 17, fontWeight: 400, lineHeight: 1, color: color || 'var(--text-0)', whiteSpace: 'nowrap' }}>{value}</span>
    </div>;


  return (
    <div style={{
      flexShrink: 0, display: 'flex', alignItems: 'center', gap: 26,
      padding: '12px 24px',
      borderTop: '1px solid var(--border-1)',
      background: `linear-gradient(to top, ${world.color}0e, var(--bg-1))`,
      position: 'relative', zIndex: 2
    }}>
      <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.24em', color: ink, writingMode: 'horizontal-tb', flexShrink: 0 }}>TODAY</span>
      <Cell label="POINTS" value={`${stats.ptsToday > 0 ? '+' : ''}${stats.ptsToday}`} color={stats.ptsToday >= 0 ? ink : 'var(--danger)'} />
      <Cell label="FOCUS" value={stats.focusMin > 0 ? fmtDuration(stats.focusMin) : '0m'} />
      <Cell label="DONE" value={stats.doneToday} />
      <Cell label="STREAK" value={`${stats.streak}d`} color={stats.streak > 0 ? 'var(--accent)' : 'var(--text-2)'} />

      {/* 7-day points sparkline */}
      <div style={{ marginLeft: 'auto', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
        <span className="label" style={{ fontSize: 8, letterSpacing: '0.16em', color: 'var(--text-3)' }}>7-DAY SCORE</span>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 26 }} title="Net points earned each of the last 7 days">
          {stats.days.map((d, i) => {
            const h = Math.max(2, Math.round(Math.abs(d.pts) / maxPts * 24));
            const isToday = i === 6;
            return (
              <div key={i} style={{
                width: 7, height: h,
                background: d.pts < 0 ? 'var(--danger)' : world.color,
                opacity: d.count === 0 ? 0.18 : isToday ? 1 : 0.6,
                boxShadow: isToday && d.count ? `0 0 6px ${world.color}` : 'none',
                transition: 'height 240ms'
              }} />);

          })}
        </div>
      </div>
    </div>);

}

/* ─────────── WorldView ─────────── */
function WorldView({ world, allWorlds, onBack, onSelectWorld, onUpdateTask, onUpdateWorld, onAddTask, onAddTaskAndStart, onDeleteTask, sessionIds, onAddToSession, onRemoveFromSession, onClearSession, onGoLive, onStartTaskNow, onOpenCompose, onReorderSession, tweaks }) {
  const [query, setQuery] = useStateW('');
  const [activeTag, setActiveTag] = useStateW(null);
  const [adding, setAdding] = useStateW(false);
  const [findOpen, setFindOpen] = useStateW(false);
  const [dashOpen, setDashOpen] = useStateW(false);
  const [showArchived, setShowArchived] = useStateW(false);

  const archivedCount = useMemoW(() => world.tasks.filter((t) => t.archived).length, [world.tasks]);

  // Other worlds for the inline switcher (everything except the active anchor).
  const otherWorlds = useMemoW(() => allWorlds.filter((w) => w.id !== world.id), [allWorlds, world.id]);

  const doneCount = useMemoW(() => world.tasks.filter((t) => t.done).length, [world.tasks]);
  const pct = world.tasks.length ? Math.round(doneCount / world.tasks.length * 100) : 0;

  const totalMins = useMemoW(() => world.tasks.reduce((s, t) => s + t.estimate, 0), [world.tasks]);
  const doneMins = useMemoW(() => world.tasks.filter((t) => t.done).reduce((s, t) => s + t.estimate, 0), [world.tasks]);
  const allTags = useMemoW(() => {
    const set = new Set();
    world.tasks.forEach((t) => t.tags.forEach((tag) => set.add(tag)));
    return Array.from(set);
  }, [world.tasks]);

  const maxEstimate = useMemoW(() => Math.max(60, ...world.tasks.map((t) => t.estimate)), [world.tasks]);

  const visibleTasks = world.tasks.filter((t) => {
    if (t.archived && !showArchived) return false;
    if (query && !t.title.toLowerCase().includes(query.toLowerCase()) && !t.tags.some((tag) => tag.toLowerCase().includes(query.toLowerCase()))) return false;
    if (activeTag && !t.tags.includes(activeTag)) return false;
    return true;
  });
  // Sort: open first, then done
  const sortedTasks = [...visibleTasks].sort((a, b) => Number(a.done) - Number(b.done));

  return (
    <div className="view-enter" style={{
      position: 'relative', width: '100%', height: '100%',
      display: 'flex', flexDirection: 'column',
      background: 'var(--bg-0)'
    }}>
      {/* WORLD HEADER — title on top, world data underneath */}
      <div style={{
        padding: 0,
        display: 'flex', flexDirection: 'column', gap: 0,
        borderBottom: '1px solid var(--border-2)',
        background: `radial-gradient(120% 140% at 18% -10%, ${world.color}1f, transparent 60%), var(--bg-1)`,
        position: 'relative', zIndex: 4,
        boxShadow: '0 10px 24px -8px rgba(0,0,0,0.55)',
        transition: 'background 360ms ease'
      }}>
        {/* TOP BAR — back */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 24px 0' }}>
          <button onClick={onBack} style={navBtn}>← ORBIT</button>
        </div>

        {/* WORLD TABS — fixed order; the OPEN tab connects down into the panel below. Scrolls if they overflow. */}
        <div className="no-scrollbar" style={{
          display: 'flex', alignItems: 'flex-end', gap: 0,
          overflowX: 'auto', padding: '8px 24px 0',
          borderBottom: '1px solid var(--border-2)',
          maskImage: 'linear-gradient(to right, #000 calc(100% - 34px), transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to right, #000 calc(100% - 34px), transparent 100%)'
        }}>
          {allWorlds.map((w, i) => {
            const active = w.id === world.id;
            const prevActive = i > 0 && allWorlds[i - 1].id === world.id;
            const showDivider = i > 0 && !active && !prevActive;
            const codeEl =
            <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.13em', color: active ? inkOf(w.color) : 'var(--text-3)', whiteSpace: 'nowrap' }}>
                {w.sector} · {w.codename}
              </span>;

            const dotEl =
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: w.color, flexShrink: 0, boxShadow: active ? `0 0 8px ${w.color}99` : 'none' }} />;

            return (
              <React.Fragment key={w.id}>
                {showDivider &&
                <span style={{ width: 1, height: 34, background: 'var(--border-1)', alignSelf: 'center', margin: '0 2px', flexShrink: 0 }} />
                }
                {active ?
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4,
                  padding: '7px 18px 11px', flexShrink: 0,
                  background: 'var(--bg-1)',
                  borderTop: `2px solid ${w.color}`,
                  borderLeft: '1px solid var(--border-2)', borderRight: '1px solid var(--border-2)',
                  borderTopLeftRadius: 5, borderTopRightRadius: 5,
                  marginBottom: -1, position: 'relative', zIndex: 1
                }}>
                    {codeEl}
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {dotEl}
                      <EditableWorldName world={world} onRename={onUpdateWorld} fontSize={22} />
                    </span>
                  </div> :

                <button onClick={() => onSelectWorld && onSelectWorld(w.id)} title={`Switch to ${w.name}`}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4,
                  padding: '7px 18px 11px', flexShrink: 0,
                  background: 'transparent', border: 'none', borderTop: '2px solid transparent',
                  cursor: 'pointer', opacity: 0.4,
                  transition: 'opacity 160ms ease, background 160ms ease'
                }}
                onMouseEnter={(e) => {e.currentTarget.style.opacity = '0.9';e.currentTarget.style.background = `${w.color}0C`;}}
                onMouseLeave={(e) => {e.currentTarget.style.opacity = '0.4';e.currentTarget.style.background = 'transparent';}}>
                    {codeEl}
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {dotEl}
                      <span style={{ fontSize: 22, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', whiteSpace: 'nowrap', color: 'var(--text-0)', lineHeight: 1 }}>{w.name}</span>
                    </span>
                  </button>
                }
              </React.Fragment>);

          })}
        </div>

        {/* BOTTOM ROW — world data, spread evenly (the "dashboard" the open tab connects into) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'space-between', padding: '14px 24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 120, flex: '0 1 auto' }}>
            <span className="label" style={{ fontSize: 9 }}>PROGRESS</span>
            <span className="num" style={{ fontSize: 9, color: 'var(--text-2)', letterSpacing: '0.08em' }}>{doneCount}/{world.tasks.length} DONE</span>
          </div>
          <Telemetry label="COMMITTED" value={fmtDuration(totalMins)} accent />
          <Telemetry label="REMAINING" value={fmtDuration(totalMins - doneMins) || '0m'} />
          <button onClick={() => setDashOpen((v) => !v)} style={{
            ...navBtn,
            border: dashOpen ? `1px solid ${world.color}` : '1px solid var(--border-1)',
            color: dashOpen ? inkOf(world.color) : 'var(--text-2)',
            background: dashOpen ? `${world.color}14` : 'transparent',
            padding: '6px 12px', flexShrink: 0
          }} title="Toggle world dashboard">{dashOpen ? '⊟ DASHBOARD' : '⊞ DASHBOARD'}</button>
        </div>
      </div>

      {/* COLUMNS — main work area + fixed-width session queue */}
      <div style={{
        flex: 1, minHeight: 0,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr) clamp(264px, 26vw, 360px)'
      }}>
      {/* MAIN */}
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
        {/* INLINE DASHBOARD — slides down in context, doesn't yank you out */}
        {dashOpen &&
          <WorldDashboard world={world} onRename={onUpdateWorld} onClose={() => setDashOpen(false)} />
          }
        {/* TASK LIST */}
        <div style={{ flex: 1, overflow: 'auto', background: 'var(--bg-0)', position: 'relative', zIndex: 1 }}>
          <div style={{
              position: 'sticky', top: 0, zIndex: 2,
              padding: '11px 24px',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'var(--bg-0)',
              borderBottom: '1px solid var(--border-1)'
            }}>
            <span className="label" style={{ fontSize: 9, color: 'var(--text-2)', letterSpacing: '0.22em' }}>TASK LIST</span>
            <span className="num label" style={{ fontSize: 9, color: 'var(--text-3)', letterSpacing: '0.16em' }}>
              {doneCount}/{world.tasks.length} DONE
            </span>
          </div>
          {sortedTasks.map((t, i) =>
            <TaskRow
              key={t.id}
              task={t}
              world={world}
              index={i}
              maxEstimate={maxEstimate}
              selected={sessionIds.includes(t.id)}
              onToggle={(id) => onUpdateTask(id, t.done ? { done: false } : { done: true, completedAt: Date.now() })}
              onAdd={onAddToSession}
              onRemove={onRemoveFromSession}
              onEdit={onUpdateTask}
              onDelete={onDeleteTask}
              onArchive={(id) => onUpdateTask(id, { archived: true })}
              onStartNow={(id) => {
                const i = sortedTasks.findIndex((x) => x.id === id);
                const next = sortedTasks.slice(i + 1).filter((x) => !x.done).slice(0, 2).map((x) => x.id);
                onStartTaskNow(id, next);
              }} />

            )}

          {adding ?
            <NewTaskCard
              world={world}
              onCreate={(payload) => {onAddTask(payload);setAdding(false);}}
              onStart={(payload) => {onAddTaskAndStart ? onAddTaskAndStart(payload) : onAddTask(payload);setAdding(false);}}
              onCancel={() => setAdding(false)} /> :


            <button
              onClick={() => setAdding(true)}
              style={{
                width: '100%', padding: '14px 18px',
                color: 'var(--text-2)',
                fontSize: 11, letterSpacing: '0.14em',
                textAlign: 'left',
                background: 'transparent',
                borderBottom: '1px solid var(--border-1)',
                transition: 'all 140ms'
              }}
              onMouseEnter={(e) => {e.currentTarget.style.color = world.color;e.currentTarget.style.background = `${world.color}08`;}}
              onMouseLeave={(e) => {e.currentTarget.style.color = 'var(--text-2)';e.currentTarget.style.background = 'transparent';}}>
              + ADD TASK TO {world.name}</button>
            }
        </div>
        {/* BOTTOM TELEMETRY STRIP — anchors the void, surfaces the dashboard pulse */}
        <WorldTelemetryStrip world={world} />
      </div>

      {/* SESSION RAIL */}
      <SessionRail
          sessionIds={sessionIds}
          allWorlds={allWorlds}
          onRemoveFromSession={onRemoveFromSession}
          onClearSession={onClearSession}
          onGoLive={onGoLive}
          onReorderSession={onReorderSession}
          onDropTask={onAddToSession} />
        
      </div>
    </div>);

}

const navBtn = {
  display: 'flex', alignItems: 'center', gap: 8,
  color: 'var(--text-2)',
  fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase',
  padding: '6px 12px',
  border: '1px solid var(--border-1)',
  transition: 'all 140ms',
  whiteSpace: 'nowrap'
};

/* ─────────── WorldDashboard — detailed world readout overlay ─────────── */
function DashStat({ label, value, sub, color }) {
  return (
    <div style={{
      border: '1px solid var(--border-1)', background: 'var(--bg-1)',
      padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4
    }}>
      <span className="label" style={{ fontSize: 9 }}>{label}</span>
      <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 300, color: color || 'var(--text-0)', lineHeight: 1 }}>{value}</span>
      {sub && <span className="label" style={{ fontSize: 9, color: 'var(--text-3)' }}>{sub}</span>}
    </div>);

}

function WorldDashboard({ world, onRename, onClose, onDelete }) {
  useEffectW(() => {
    const onKey = (e) => {if (e.key === 'Escape') onClose();};
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const [deleteArmed, setDeleteArmed] = useStateW(false);
  const deleteArmT = useRefW(null);
  useEffectW(() => () => clearTimeout(deleteArmT.current), []);

  const tasks = world.tasks;
  const total = tasks.reduce((s, t) => s + t.estimate, 0);
  const doneTasks = tasks.filter((t) => t.done);

  // ── PERFORMANCE SCORING ──────────────────────────────────────────
  // Points: +1/min banked under estimate · ×2 on a 2+ streak · +5 clean run · overtime free.
  const [period, setPeriod] = useStateW('week');
  const PERIODS = [
  { k: 'day', label: 'DAY', span: 24 * 3600 * 1000 },
  { k: 'week', label: 'WEEK', span: 7 * 24 * 3600 * 1000 },
  { k: 'month', label: 'MONTH', span: 30 * 24 * 3600 * 1000 },
  { k: 'all', label: 'ALL TIME', span: Infinity }];

  const periodLabel = (PERIODS.find((p) => p.k === period) || {}).label;
  const perf = useMemoW(() => {
    const span = (PERIODS.find((p) => p.k === period) || {}).span;
    const since = span === Infinity ? 0 : Date.now() - span;
    const closed = doneTasks.filter((t) => period === 'all' ? true : (t.completedAt || 0) >= since);
    let banked = 0, pts = 0, clean = 0, bestStreak = 0, timed = 0;
    closed.forEach((t) => {
      const s = taskScore(t);
      if (!s) return;
      timed++;
      banked += Math.round(s.underMin);
      pts += s.pts;
      if (t.clean) clean++;
      if ((t.streakAt || 0) > bestStreak) bestStreak = t.streakAt;
    });
    return { count: closed.length, timed, banked, pts, clean, bestStreak, total: pts };
  }, [doneTasks, period]);

  // ── SELF-REVIEW AVERAGES ─────────────────────────────────────────
  // Mean of the three post-task review scores (1–10) across completed,
  // reviewed tasks in this world.
  const review = useMemoW(() => {
    const reviewed = doneTasks.filter((t) => t.review && ['focus', 'quality', 'speed'].some((k) => t.review[k] != null));
    const avgOf = (key) => {
      const vals = reviewed.map((t) => t.review[key]).filter((v) => v != null);
      return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    };
    return { count: reviewed.length, focus: avgOf('focus'), quality: avgOf('quality'), speed: avgOf('speed') };
  }, [doneTasks]);

  return (
    <div
      style={{
        position: 'relative',
        background: 'var(--surface)',
        border: '1px solid var(--border-2)',
        borderTop: `3px solid ${world.color}`
      }}>

        {/* header */}
        <div style={{
        display: 'flex', alignItems: 'center', gap: 14,
        padding: '16px 24px', borderBottom: '1px solid var(--border-1)',
        background: `linear-gradient(to bottom, ${world.color}12, transparent)`,
        position: 'sticky', top: 0, zIndex: 2, backdropFilter: 'blur(2px)'
      }}>
          <div style={{
          width: 26, height: 26, borderRadius: '50%',
          background: `radial-gradient(circle, ${world.color}66, ${world.color}11)`,
          border: `1px solid ${world.color}`, boxShadow: `0 0 12px ${world.color}66`
        }} />
          <div style={{ flex: 1 }}>
            <div className="label" style={{ color: inkOf(world.color), fontSize: 9, marginBottom: 2 }}>
              {world.sector} · {world.codename} · WORLD DASHBOARD
            </div>
            <EditableWorldName world={world} onRename={onRename} fontSize={20} />
          </div>
          {onDelete &&
          <button
            onClick={() => {
              if (!deleteArmed) {
                setDeleteArmed(true);
                clearTimeout(deleteArmT.current);
                deleteArmT.current = setTimeout(() => setDeleteArmed(false), 2200);
              } else {
                clearTimeout(deleteArmT.current);
                onDelete(world.id);
              }
            }}
            style={{
              ...navBtn, padding: '6px 10px',
              color: deleteArmed ? 'var(--danger)' : 'var(--text-2)',
              borderColor: deleteArmed ? 'var(--danger)' : 'var(--border-1)'
            }}>
            {deleteArmed ? '⚠ TAP TO CONFIRM DELETE' : '🗑 DELETE WORLD'}
          </button>
          }
          <button onClick={onClose} style={{ ...navBtn, padding: '6px 10px' }}>ESC ✕ CLOSE</button>
        </div>

        <div style={{ padding: '22px 24px 26px', display: 'flex', flexDirection: 'column', gap: 26 }}>
          {/* PERFORMANCE — the headline score + how it was earned */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="label" style={{ fontSize: 9 }}>PERFORMANCE</span>
              <div style={{ display: 'flex', border: '1px solid var(--border-1)' }}>
                {PERIODS.map((p, i) =>
              <button
                key={p.k}
                onClick={() => setPeriod(p.k)}
                style={{
                  padding: '5px 12px', fontSize: 9, letterSpacing: '0.14em',
                  color: period === p.k ? 'var(--bg-0)' : 'var(--text-2)',
                  background: period === p.k ? world.color : 'transparent',
                  borderLeft: i === 0 ? 'none' : '1px solid var(--border-1)',
                  transition: 'all 120ms'
                }}>
                  {p.label}</button>
              )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 1.35fr) repeat(4, 1fr)', gap: 10 }}>
              {/* headline score */}
              <div style={{
              border: `1px solid ${world.color}66`,
              background: `linear-gradient(135deg, ${world.color}18, transparent 80%)`,
              padding: '16px 18px',
              display: 'flex', flexDirection: 'column', gap: 6, justifyContent: 'center'
            }}>
                <span className="label" style={{ fontSize: 9, color: inkOf(world.color) }}>SCORE · {periodLabel}</span>
                <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 44, fontWeight: 300, color: inkOf(world.color), lineHeight: 1 }}>
                  +{perf.total}<span style={{ fontSize: 13, marginLeft: 7, color: 'var(--text-3)', letterSpacing: '0.12em' }}>PTS</span>
                </span>
              </div>
              <DashStat label="COMPLETED" value={perf.count} sub="TASKS CLOSED" />
              <DashStat label="TIME BANKED" value={fmtDuration(perf.banked) || '0m'} sub="+1 PT / MIN EARLY" color="var(--accent)" />
              <DashStat label="CLEAN RUNS" value={perf.clean} sub="+5 · NO PAUSES" color="var(--accent)" />
              <DashStat label="BEST STREAK" value={perf.bestStreak >= 2 ? `${perf.bestStreak} ×2` : perf.bestStreak} sub="2+ UNDER = ×2 PTS" />
            </div>
            <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)', letterSpacing: '0.14em' }}>
              +1 PT PER MINUTE UNDER ESTIMATE · ×2 ON A 2+ STREAK · +5 CLEAN RUN · OVERTIME COSTS NOTHING
            </span>
          </div>

          {/* SELF-REVIEW · AVERAGES — mean of the three post-task scores */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span className="label" style={{ fontSize: 9 }}>SELF-REVIEW · AVERAGES</span>
              <span className="label" style={{ fontSize: 9, color: 'var(--text-3)' }}>
                {review.count ? `${review.count} REVIEWED TASK${review.count === 1 ? '' : 'S'}` : 'NO REVIEWS YET'}
              </span>
            </div>
            {review.count ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                {[
                  { k: 'FOCUS', v: review.focus },
                  { k: 'WORK QUALITY', v: review.quality },
                  { k: 'SPEED', v: review.speed },
                ].map((row) => (
                  <div key={row.k} style={{
                    border: '1px solid var(--border-1)', background: 'var(--bg-1)',
                    padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 7,
                  }}>
                    <span className="label" style={{ fontSize: 9 }}>{row.k}</span>
                    <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 24, fontWeight: 300, color: row.v != null ? inkOf(world.color) : 'var(--text-3)', lineHeight: 1 }}>
                      {row.v != null ? row.v.toFixed(1) : '—'}<span style={{ fontSize: 10, marginLeft: 5, color: 'var(--text-3)', letterSpacing: '0.12em' }}>/ 10</span>
                    </span>
                    <div style={{ height: 3, background: 'var(--bg-0)' }}>
                      <div style={{ width: `${row.v != null ? row.v / 10 * 100 : 0}%`, height: '100%', background: world.color, opacity: 0.9 }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{
                border: '1px dashed var(--border-2)', padding: '14px 16px',
                fontSize: 10.5, letterSpacing: '0.06em', color: 'var(--text-3)',
              }}>
                Complete a task in Live to log focus, quality &amp; speed — averages land here.
              </div>
            )}
          </div>
        </div>
    </div>);

}

/* ─────────── CardSection — collapsible section used by TaskCard ─────────── */
function CardSection({ title, openKey, open, setOpen, children }) {
  const isOpen = open === openKey;
  return (
    <div style={{ borderTop: '1px solid var(--border-1)' }}>
      <button
        onClick={() => setOpen(isOpen ? null : openKey)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          minHeight: 50, background: 'transparent', border: 0, color: 'var(--text-0)',
          fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.18em',
          cursor: 'pointer', padding: '0 2px'
        }}>
        <span>{title}</span>
        <span style={{
          width: 8, height: 8,
          borderRight: '1.6px solid var(--text-2)', borderBottom: '1.6px solid var(--text-2)',
          transform: isOpen ? 'rotate(-135deg)' : 'rotate(45deg)',
          marginBottom: isOpen ? 0 : 4, marginTop: isOpen ? 4 : 0,
          transition: 'transform 200ms'
        }} />
      </button>
      <div style={{ maxHeight: isOpen ? 360 : 0, overflow: 'hidden', transition: 'max-height 280ms ease' }}>
        <div style={{ padding: '0 2px 16px' }}>{children}</div>
      </div>
    </div>);

}

/* ─────────── TaskCard — the ONE shared task editor (Live pause + task list + anywhere) ───────────
   Time editing is gated: a single EDIT TIME button reveals the +/− controls and a
   CONFIRM TIME button that collapses them again. */
function TaskCard({
  task, world,
  statusLabel, statusColor,
  clockSec, clockLabel, overrun = false,
  onAdjust,
  primaryLabel, onPrimary,
  pauseCount = 0,
  onPatch, onDelete, onClose
}) {
  const [title, setTitle] = useStateW(task.title);
  const [notes, setNotes] = useStateW(task.notes || '');
  const [open, setOpen] = useStateW(null);
  const [editingTime, setEditingTime] = useStateW(false);
  const [saved, setSaved] = useStateW(false);
  const [armed, setArmed] = useStateW(false);
  const savedT = useRefW(null);
  const armT = useRefW(null);
  useEffectW(() => () => { clearTimeout(savedT.current); clearTimeout(armT.current); }, []);
  const accent = statusColor || world.color;
  const clockColor = overrun ? 'var(--danger)' : 'var(--warn)';

  function flashSaved() {setSaved(true);clearTimeout(savedT.current);savedT.current = setTimeout(() => setSaved(false), 1100);}
  function commitTitle() {const t = title.trim();if (t && t !== task.title) {onPatch({ title: t });flashSaved();}}
  function commitNotes() {if (notes !== (task.notes || '')) {onPatch({ notes: notes.trim() });flashSaved();}}

  const MINUS = [15, 5],PLUS = [5, 15, 25];
  const pill = { flex: 1, minHeight: 44, borderRadius: 10, background: 'transparent', fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 500, cursor: 'pointer', transition: 'background 120ms' };

  return (
    <div style={{
      background: 'var(--surface)', border: '1px solid var(--border-2)', borderRadius: 18,
      padding: '20px 18px 14px', borderLeft: `3px solid ${world.color}`,
      boxShadow: `0 0 40px rgba(0,0,0,0.55), 0 0 24px ${world.color}1f`
    }}>
      {/* top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <span style={{
          fontSize: 10, letterSpacing: '0.22em', color: inkOf(accent),
          border: `1px solid ${accent}66`, borderRadius: 999, padding: '5px 11px',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '72%'
        }}>{statusLabel}</span>
        <button onClick={onClose} aria-label="Close" style={{
          width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'transparent', border: '1px solid var(--border-1)', borderRadius: 10,
          color: 'var(--text-2)', fontSize: 20, cursor: 'pointer', flexShrink: 0
        }}>×</button>
      </div>

      {/* title */}
      <div className="label" style={{ fontSize: 11, letterSpacing: '0.2em', color: 'var(--text-2)', marginBottom: 8 }}>TASK</div>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={(e) => {if (e.key === 'Enter') {e.preventDefault();commitTitle();e.currentTarget.blur();}}}
        style={{
          width: '100%', background: 'var(--bg-0)', border: '1px solid var(--border-1)', borderRadius: 10,
          color: 'var(--text-0)', fontFamily: 'var(--font-mono)', fontSize: 17, padding: 12, outline: 'none', marginBottom: 20
        }} />
      

      {/* time */}
      <div className="label" style={{ fontSize: 11, letterSpacing: '0.2em', color: 'var(--text-2)', marginBottom: 8 }}>{clockLabel}</div>
      <div style={{
        textAlign: 'center', fontSize: 72, fontWeight: 500, color: clockColor, lineHeight: 1,
        letterSpacing: '0.01em', fontFamily: 'var(--font-mono)',
        textShadow: `0 0 30px ${overrun ? 'rgba(255,92,92,0.3)' : 'var(--accent-glow)'}`, marginBottom: 16
      }}>{overrun ? '+' : ''}{fmtClock(Math.abs(clockSec))}</div>

      {/* EDIT TIME → +/− + CONFIRM */}
      {!editingTime ?
      <button onClick={() => setEditingTime(true)} style={{
        width: '100%', minHeight: 44, borderRadius: 10, background: 'transparent',
        border: '1px solid var(--border-2)', color: 'var(--text-1)', fontFamily: 'var(--font-mono)',
        fontSize: 13, letterSpacing: '0.16em', cursor: 'pointer', marginBottom: 20,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8
      }}>✎ EDIT TIME</button> :

      <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            {MINUS.map((m) => <button key={m} onClick={() => onAdjust(-m)} style={{ ...pill, border: '1px solid rgba(232,197,71,0.45)', color: 'var(--warn)' }}>−{m}</button>)}
            <span style={{ width: 1, alignSelf: 'stretch', background: 'var(--border-1)', margin: '3px 2px' }} />
            {PLUS.map((m) => <button key={m} onClick={() => onAdjust(m)} style={{ ...pill, border: '1px solid rgba(127,255,184,0.4)', color: 'var(--accent)' }}>+{m}</button>)}
          </div>
          <button onClick={() => setEditingTime(false)} style={{
          width: '100%', minHeight: 42, borderRadius: 10, background: 'var(--accent-glow)',
          border: '1px solid rgba(127,255,184,0.5)', color: 'var(--accent)', fontFamily: 'var(--font-mono)',
          fontSize: 13, letterSpacing: '0.16em', cursor: 'pointer'
        }}>✓ CONFIRM TIME</button>
        </div>
      }

      {/* primary action */}
      {primaryLabel && onPrimary &&
      <button onClick={onPrimary} style={{
        width: '100%', minHeight: 54, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        background: 'var(--accent-glow)', border: '1px solid rgba(127,255,184,0.5)', borderRadius: 11,
        color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 600,
        letterSpacing: '0.14em', cursor: 'pointer', marginBottom: 6
      }}>
          <svg width="13" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4 L20 12 L6 20 Z" /></svg>{primaryLabel}
        </button>
      }

      {/* sections */}
      <CardSection title="NOTES" openKey="notes" open={open} setOpen={setOpen}>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={commitNotes} rows={4} placeholder="Context, links, sub-steps…" style={{
          width: '100%', resize: 'none', background: 'var(--bg-0)', border: '1px solid var(--border-1)', borderRadius: 10,
          color: 'var(--text-1)', fontFamily: 'var(--font-mono)', fontSize: 13, lineHeight: 1.5, padding: 12, outline: 'none'
        }} />
      </CardSection>

      <CardSection title="HISTORY" openKey="history" open={open} setOpen={setOpen}>
        <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
          {[['Paused', `${pauseCount}×`], ['Time adjusted', task.extraMin ? `${task.extraMin > 0 ? '+' : ''}${task.extraMin}m` : '—'], ['Base estimate', fmtDuration(task.estimate)]].map(([k, v], i, arr) =>
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: i < arr.length - 1 ? '1px solid var(--border-1)' : 'none' }}>
              <span>{k}</span><span style={{ color: 'var(--text-0)' }}>{v}</span>
            </div>
          )}
        </div>
      </CardSection>

      <CardSection title="TAGS" openKey="tags" open={open} setOpen={setOpen}>
        <TagsEditor tags={task.tags || []} accent={world.color} onChange={(tags) => {onPatch({ tags });flashSaved();}} />
      </CardSection>

      {/* footer */}
      <div style={{ borderTop: '1px solid var(--border-1)', paddingTop: 13, marginTop: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, letterSpacing: '0.12em', color: saved ? 'var(--accent)' : 'var(--text-2)', transition: 'color 200ms' }}>✓ {saved ? 'SAVED' : 'AUTO-SAVED'}</span>
        <button onClick={() => {
          if (!armed) {setArmed(true);clearTimeout(armT.current);armT.current = setTimeout(() => setArmed(false), 2200);} else
          {clearTimeout(armT.current);onDelete();}
        }} style={{ background: 'transparent', border: 0, color: armed ? 'var(--danger)' : 'var(--text-3)', fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.12em', cursor: 'pointer', padding: 6 }}>{armed ? 'TAP TO CONFIRM' : 'DELETE'}</button>
      </div>
    </div>);

}

export {
  WorldView, TaskRow, TaskDetailCard, TaskCard, CardSection, TaskEditor, EditTaskCard,
  EstimateField, AdjustTime, TagsEditor, SessionRail, TimelineSummary, WorldDashboard,
  EditableWorldName, navBtn, taskScore, flyToRail, StepLabel, Reveal,
};