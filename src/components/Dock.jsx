// The SESSION DOCK: the one, always-visible place a session is built. Lives
// as the right column of the world view (beside the task fan). Tap + on any
// task tile -> it flies in here; drag to reorder; set a time budget; GO LIVE
// runs the queue. Also exports the orbit-level session pill and the streak
// badge used by the top bars.

import React, { useState as useSD, useRef as useRD } from 'react';
import { inkOf } from '../lib/color.js';
import { fmtDuration, fmtClock, endClock } from '../lib/format.js';
import { EditableTitle } from './EditableTitle.jsx';
import { BudgetPicker } from './Builder.jsx';

function sdRemainOf(t) { return Math.max(0, (t.estimate + (t.extraMin || 0)) - Math.round((t.spent || 0) / 60)); }

/* ─────────── StreakBadge — consecutive under-time finishes (×2 pts at 2+) ─────────── */
function StreakBadge({ streak = 0, compact }) {
  const hot = streak >= 2;
  return (
    <div title="Consecutive under-time finishes — banked points ×2 at a 2+ streak"
      style={{ display: 'flex', flexDirection: 'column', gap: compact ? 2 : 3, alignItems: 'flex-start', flexShrink: 0 }}>
      <span className="label" style={{ fontSize: compact ? 9 : 8.5, letterSpacing: '0.22em', color: 'var(--text-3)', whiteSpace: 'nowrap' }}>STREAK</span>
      <span className="num" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontFamily: 'var(--font-mono)', fontSize: compact ? 13 : 18, fontWeight: compact ? 500 : 300, lineHeight: 1, color: hot ? 'var(--accent)' : streak > 0 ? 'var(--text-1)' : 'var(--text-3)', whiteSpace: 'nowrap' }}>
        <svg width={compact ? 8 : 10} height={compact ? 10 : 12} viewBox="0 0 12 14" fill={hot ? 'var(--accent)' : streak > 0 ? 'var(--text-2)' : 'var(--text-3)'} style={hot ? { filter: 'drop-shadow(0 0 4px var(--accent))' } : null}><path d="M7 0 L1 8 H5 L4 14 L11 5 H6.5 Z" /></svg>
        {streak}{hot ? <span style={{ fontSize: compact ? 8.5 : 10, color: 'var(--accent)', letterSpacing: '0.08em' }}>×2</span> : null}
      </span>
    </div>
  );
}

/* ─────────── OrbitSessionPill — orbit-level shortcut to the built session ─────────── */
function OrbitSessionPill({ count, mins, ends, title, onGoLive }) {
  return (
    <div data-screen-label="Session pill" style={{
      position: 'absolute', left: '50%', bottom: 26, transform: 'translateX(-50%)', zIndex: 90,
      display: 'flex', alignItems: 'stretch',
      border: '1px solid var(--accent)',
      background: 'linear-gradient(to right, var(--accent-glow), transparent 70%), var(--bg-1)',
      boxShadow: '0 18px 44px -16px rgba(0,0,0,0.8), 0 0 26px -8px var(--accent-glow)',
      animation: 'pauseFadeUp 300ms ease-out',
    }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, padding: '10px 20px 11px' }}>
        <span className="label label-accent" style={{ fontSize: 8.5, letterSpacing: '0.22em' }}>◈ SESSION READY{title && title.trim() ? ` · ${title.trim().toUpperCase()}` : ''}</span>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 9 }}>
          <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 19, fontWeight: 300, lineHeight: 1, color: 'var(--accent)' }}>{fmtDuration(mins)}</span>
          <span className="label" style={{ fontSize: 8.5, color: 'var(--text-3)' }}>{String(count).padStart(2, '0')} TSK · ENDS {ends}</span>
        </span>
      </div>
      <button onClick={onGoLive} style={{
        padding: '0 24px', background: 'var(--accent)', color: 'var(--bg-0)',
        fontWeight: 700, fontSize: 11, letterSpacing: '0.18em', border: 'none', cursor: 'pointer',
        fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap',
      }}>▶ GO LIVE</button>
    </div>
  );
}

/* ─────────── SessionDock ─────────── */
function SessionDock({ items, title, onRenameTitle, budgetMins, onBudgetChange, budgetPresets, onSaveBudgetPreset, onDeleteBudgetPreset, onRemove, onClear, onReorder, onGoLive, lastSession }) {
  const [overIdx, setOverIdx] = useSD(null);
  const [dragIdx, setDragIdx] = useSD(null);
  const dragFrom = useRD(null);

  const mins = items.reduce((s, x) => s + sdRemainOf(x.task), 0);
  const has = items.length > 0;
  const over = budgetMins != null && mins > budgetMins;
  const ends = endClock(mins);

  function itemDragStart(i, e) {
    dragFrom.current = i; setDragIdx(i);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('application/x-dock-index', String(i)); } catch (err) {/* */}
  }
  function itemDragOver(i, e) { if (dragFrom.current == null) return; e.preventDefault(); setOverIdx(i); }
  function itemDrop(i, e) {
    if (dragFrom.current == null) return;
    e.preventDefault();
    if (dragFrom.current !== i && onReorder) onReorder(dragFrom.current, i);
    dragFrom.current = null; setDragIdx(null); setOverIdx(null);
  }
  function itemDragEnd() { dragFrom.current = null; setDragIdx(null); setOverIdx(null); }

  return (
    <div data-session-rail data-screen-label="Session builder" style={{
      width: 'clamp(274px, 22vw, 332px)', flexShrink: 0, minHeight: 0,
      display: 'flex', flexDirection: 'column',
      borderLeft: '1px solid var(--border-2)', background: 'var(--bg-1)',
      boxShadow: '-10px 0 26px -18px rgba(0,0,0,0.6)',
      animation: 'dockSlideIn 380ms cubic-bezier(0.22,0.9,0.32,1) both',
    }}>
      {/* HEADER — identity + totals + the time-budget boundary */}
      <div style={{
        padding: '13px 18px 13px', flexShrink: 0,
        borderTop: '2px solid var(--accent)', borderBottom: '1px solid var(--border-1)',
        background: 'linear-gradient(to bottom, var(--accent-glow), transparent 92%)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
          <span className="label label-accent" style={{ fontSize: 9, letterSpacing: '0.24em' }}>◈ SESSION</span>
          {has && <button onClick={onClear} title="Empty the queue" style={{ color: 'var(--text-3)', fontSize: 8.5, letterSpacing: '0.14em', padding: '2px 0' }}>CLEAR</button>}
        </div>
        <EditableTitle title={title} onRename={onRenameTitle} fontSize={14} placeholder="UNTITLED SESSION" />

        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, marginTop: 9 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label" style={{ fontSize: 8, color: 'var(--text-3)' }}>QUEUED</span>
            <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 300, lineHeight: 1, color: over ? 'var(--warn)' : has ? 'var(--accent)' : 'var(--text-3)' }}>{fmtDuration(mins)}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="label" style={{ fontSize: 8, color: 'var(--text-3)' }}>TASKS</span>
            <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 15, color: has ? 'var(--text-0)' : 'var(--text-3)', lineHeight: 1.2 }}>{String(items.length).padStart(2, '0')}</span>
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'flex-end' }}>
            <span className="label" style={{ fontSize: 8, color: 'var(--text-3)' }}>ENDS</span>
            <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: has ? 'var(--text-1)' : 'var(--text-3)', lineHeight: 1.2 }}>{has ? ends : '—'}</span>
          </div>
        </div>

        {/* the boundary: a time budget with a fill meter */}
        <div style={{ marginTop: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <BudgetPicker mins={budgetMins} onChange={onBudgetChange} presets={budgetPresets} onSavePreset={onSaveBudgetPreset} onDeletePreset={onDeleteBudgetPreset} />
            {budgetMins != null &&
              <span className="num label" style={{ fontSize: 8.5, letterSpacing: '0.12em', color: over ? 'var(--warn)' : 'var(--text-3)', whiteSpace: 'nowrap' }}>
                {over ? `${fmtDuration(mins - budgetMins)} OVER` : `${fmtDuration(budgetMins - mins)} LEFT`}
              </span>}
          </div>
          {budgetMins != null &&
            <div style={{ height: 3, background: 'var(--bg-0)', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, (mins / budgetMins) * 100)}%`, height: '100%', background: over ? 'var(--warn)' : 'var(--accent)', transition: 'width 240ms ease, background 240ms' }} />
            </div>}
        </div>
      </div>

      {/* QUEUE */}
      <div className="no-scrollbar" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '12px 14px 6px' }}>
        {!has &&
          <div style={{ border: '1px dashed var(--border-2)', padding: '30px 16px', textAlign: 'center', lineHeight: 1.7 }}>
            <div style={{ fontSize: 20, marginBottom: 8, color: 'var(--text-3)' }}>＋</div>
            <div style={{ fontSize: 10.5, letterSpacing: '0.08em', color: 'var(--text-2)' }}>Tap <span style={{ color: 'var(--accent)' }}>＋</span> on any task tile</div>
            <div style={{ fontSize: 9.5, letterSpacing: '0.05em', color: 'var(--text-3)' }}>to queue it into this run — from any world.</div>
          </div>}
        {items.map(({ task, world: tw }, i) =>
          <div key={task.id}
            draggable
            onDragStart={(e) => itemDragStart(i, e)}
            onDragOver={(e) => itemDragOver(i, e)}
            onDrop={(e) => itemDrop(i, e)}
            onDragEnd={itemDragEnd}
            title={`${task.title} · drag to reorder`}
            style={{
              display: 'flex', alignItems: 'center', gap: 9, padding: '9px 10px 9px 9px', marginBottom: 6,
              border: `1px solid ${overIdx === i && dragIdx != null ? 'var(--accent)' : tw.color + '55'}`,
              borderLeft: `3px solid ${tw.color}`,
              background: `linear-gradient(to right, ${tw.color}10, transparent 72%)`,
              opacity: dragIdx === i ? 0.4 : 1,
              cursor: 'grab', animation: 'railItemIn 200ms ease-out both',
            }}>
            <span className="num label" style={{ color: inkOf(tw.color), fontSize: 9, width: 15, flexShrink: 0 }}>{String(i + 1).padStart(2, '0')}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, lineHeight: 1.3, color: 'var(--text-0)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{task.title}</div>
              <div className="label" style={{ fontSize: 8, color: 'var(--text-3)', letterSpacing: '0.14em', marginTop: 2 }}>{tw.name}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0, lineHeight: 1.1 }}>
              <span className="num" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 500, color: inkOf(tw.color), whiteSpace: 'nowrap' }}>{fmtDuration(sdRemainOf(task))}</span>
              <span className="label" style={{ fontSize: 7, color: 'var(--text-3)', letterSpacing: '0.16em', marginTop: 1 }}>{(task.spent || 0) > 0 ? 'LEFT' : 'EST'}</span>
            </div>
            <button onClick={() => onRemove(task.id)} title="Remove from session" style={{ color: 'var(--text-3)', fontSize: 14, lineHeight: 1, padding: '0 1px 0 3px', flexShrink: 0 }}>×</button>
          </div>
        )}
      </div>

      {/* FOOTER — plan stripe · last-run capture · GO LIVE */}
      <div style={{ padding: '11px 14px 14px', borderTop: '1px solid var(--border-1)', flexShrink: 0 }}>
        {has &&
          <div style={{ display: 'flex', height: 6, gap: 2, marginBottom: 10 }} title="The run, in order — each segment ∝ its minutes">
            {items.map(({ task, world: tw }) =>
              <div key={task.id} style={{ flex: Math.max(1, sdRemainOf(task)), background: tw.color, opacity: 0.85, boxShadow: `0 0 6px ${tw.color}55` }} />
            )}
          </div>}
        {lastSession &&
          <div title={`Last run${lastSession.title ? ` — ${lastSession.title}` : ''}: ${lastSession.done}/${lastSession.tasks} tasks · ${lastSession.cleanRuns} clean · best streak ${lastSession.bestStreak}`}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 1px', marginBottom: 10 }}>
            <span className="label" style={{ fontSize: 7.5, color: 'var(--text-3)', letterSpacing: '0.2em', flexShrink: 0 }}>LAST RUN</span>
            <span style={{ flex: 1, height: 1, background: 'var(--border-1)' }} />
            <span className="num" style={{ fontSize: 10, color: 'var(--accent)', flexShrink: 0 }}>+{lastSession.pts} PTS</span>
            <span className="num" style={{ fontSize: 10, color: 'var(--text-2)', flexShrink: 0 }}>{lastSession.done}/{lastSession.tasks} · {fmtClock(lastSession.actualSec)}</span>
          </div>}
        <button
          disabled={!has}
          onClick={onGoLive}
          style={{
            width: '100%', padding: '15px',
            background: has ? 'var(--accent)' : 'transparent',
            color: has ? 'var(--bg-0)' : 'var(--text-3)',
            fontSize: 13, fontWeight: 700, letterSpacing: '0.22em', fontFamily: 'var(--font-mono)',
            border: '1px solid', borderColor: has ? 'var(--accent)' : 'var(--border-2)',
            cursor: has ? 'pointer' : 'default',
            boxShadow: has ? '0 0 22px -6px var(--accent)' : 'none',
            position: 'relative', transition: 'all 160ms',
          }}>
          ▶ GO LIVE
          {has && <span className="num" style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontSize: 10, opacity: 0.75, fontWeight: 400 }}>{fmtDuration(mins)}</span>}
        </button>
      </div>
    </div>
  );
}

export { SessionDock, OrbitSessionPill, StreakBadge };
