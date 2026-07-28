// Budget picker used both in the session top bar and the session dock. Preset
// state is lifted to the caller (backed by lib/storage.js) rather than each
// instance keeping its own localStorage-backed copy — the prototype had two
// independent copies that could silently drift out of sync with each other.

import React, { useState as useSB, useRef as useRefSB, useEffect as useEffectSB } from 'react';
import { fmtHM } from '../lib/format.js';

const SEED_BUDGET_IDS = new Set(['sprint', 'standard', 'mega']);

function BudgetPicker({ mins, onChange, presets, onSavePreset, onDeletePreset }) {
  const [open, setOpen] = useSB(false);
  const [custom, setCustom] = useSB(false);
  const [ch, setCh] = useSB(2);
  const [cm, setCm] = useSB(30);
  const [cname, setCname] = useSB('');
  const wrapRef = useRefSB(null);

  useEffectSB(() => {
    if (!open) return;
    const onDoc = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) { setOpen(false); setCustom(false); } };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const match = presets.find((p) => p.mins === mins);
  const curLabel = mins == null ? 'NO BUDGET' : (match ? match.label : 'CUSTOM');

  function commitCustom(saveIt) {
    const total = (parseInt(ch, 10) || 0) * 60 + (parseInt(cm, 10) || 0);
    if (total <= 0) return;
    if (saveIt) onSavePreset({ label: (cname.trim() || fmtHM(total)).toUpperCase(), mins: total });
    onChange(total);
    setCustom(false); setCname(''); setOpen(false);
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative', flexShrink: 0 }}>
      <button onClick={() => setOpen((v) => !v)}
        style={{
          display: 'flex', alignItems: 'center', gap: 9, padding: '8px 13px',
          border: `1px solid ${mins != null ? 'var(--accent)' : 'var(--border-2)'}`,
          background: mins != null ? 'var(--accent-glow)' : 'transparent',
          color: mins != null ? 'var(--accent)' : 'var(--text-2)', cursor: 'pointer',
          fontFamily: 'var(--font-mono)', transition: 'all 130ms',
        }}>
        <span className="label" style={{ fontSize: 8.5, letterSpacing: '0.16em' }}>BUDGET</span>
        <span style={{ fontSize: 11, letterSpacing: '0.06em' }}>{curLabel}</span>
        {mins != null && <span className="num" style={{ fontSize: 11 }}>{fmtHM(mins)}</span>}
        <span style={{ fontSize: 8, opacity: 0.7, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 160ms' }}>▾</span>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 30, width: 244,
          border: '1px solid var(--border-2)', background: 'var(--bg-1)',
          boxShadow: '0 18px 44px -16px rgba(0,0,0,0.8)', padding: 8,
          animation: 'panelIn 180ms cubic-bezier(0.2,0.8,0.2,1)',
        }}>
          {presets.map((p) => {
            const active = p.mins === mins;
            return (
              <div key={p.id}
                onClick={() => { onChange(p.mins); setOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', cursor: 'pointer',
                  border: `1px solid ${active ? 'var(--accent)' : 'transparent'}`,
                  background: active ? 'var(--accent-glow)' : 'transparent', marginBottom: 3,
                }}
                onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'var(--surface)'; }}
                onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}>
                <span style={{ flex: 1, minWidth: 0, fontSize: 10.5, letterSpacing: '0.08em', color: active ? 'var(--accent)' : 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.label}</span>
                <span className="num" style={{ fontSize: 11, color: active ? 'var(--accent)' : 'var(--text-2)', flexShrink: 0 }}>{fmtHM(p.mins)}</span>
                {!SEED_BUDGET_IDS.has(p.id) &&
                  <button onClick={(e) => { e.stopPropagation(); onDeletePreset(p.id); }} title="Delete preset"
                    style={{ color: 'var(--text-3)', fontSize: 12, lineHeight: 1, padding: '0 2px', flexShrink: 0 }}>×</button>}
              </div>
            );
          })}

          <div style={{ height: 1, background: 'var(--border-1)', margin: '6px 2px' }} />

          {!custom ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setCustom(true)}
                style={{ flex: 1, padding: '8px', fontSize: 9.5, letterSpacing: '0.12em', border: '1px solid var(--border-2)', color: 'var(--text-1)', background: 'transparent', cursor: 'pointer' }}>＋ CUSTOM</button>
              <button onClick={() => { onChange(null); setOpen(false); }}
                style={{ flex: 1, padding: '8px', fontSize: 9.5, letterSpacing: '0.12em', border: '1px solid var(--border-2)', color: 'var(--text-2)', background: 'transparent', cursor: 'pointer' }}>NO BUDGET</button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '4px 2px 2px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="number" min={0} max={23} value={ch} onChange={(e) => setCh(e.target.value)}
                  style={budgetInput} /> <span className="label" style={{ fontSize: 9 }}>H</span>
                <input type="number" min={0} max={59} step={5} value={cm} onChange={(e) => setCm(e.target.value)}
                  style={budgetInput} /> <span className="label" style={{ fontSize: 9 }}>M</span>
              </div>
              <input value={cname} placeholder="NAME (OPTIONAL)" onChange={(e) => setCname(e.target.value)}
                style={{ ...budgetInput, width: '100%', textAlign: 'left', letterSpacing: '0.08em', textTransform: 'uppercase' }} />
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => commitCustom(false)}
                  style={{ flex: 1, padding: '8px', fontSize: 9.5, letterSpacing: '0.12em', border: '1px solid var(--accent)', color: 'var(--accent)', background: 'var(--accent-glow)', cursor: 'pointer' }}>SET</button>
                <button onClick={() => commitCustom(true)}
                  style={{ flex: 1, padding: '8px', fontSize: 9.5, letterSpacing: '0.12em', border: '1px solid var(--accent)', color: 'var(--bg-0)', background: 'var(--accent)', cursor: 'pointer', fontWeight: 700 }}>SAVE</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const budgetInput = {
  width: 52, padding: '7px 6px', textAlign: 'center', fontSize: 12,
  border: '1px solid var(--border-2)', background: 'var(--bg-0)', color: 'var(--text-0)',
  fontFamily: 'var(--font-mono)',
};

export { BudgetPicker, SEED_BUDGET_IDS };
