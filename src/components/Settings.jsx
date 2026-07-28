// Minimal user-facing settings: background theme + accent color. Everything
// else the prototype's designer Tweaks panel exposed (density, orbit motion,
// ambient texture, glow intensity, frame brackets, type system) ships fixed
// at its intended default per the design handoff — that panel was prototype
// tooling, not product UI, and isn't shipped here.

import React, { useState, useRef, useEffect } from 'react';

const BG_OPTIONS = [
  { key: 'deep', label: 'DEEP' },
  { key: 'soft', label: 'SOFT' },
  { key: 'light', label: 'LIGHT' },
];

function Settings({ bg, accent, accentOptions, onChangeBg, onChangeAccent }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative', flexShrink: 0 }}>
      <button onClick={() => setOpen((v) => !v)} title="Settings"
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', width: 38, height: 38,
          border: '1px solid var(--border-1)', color: open ? 'var(--accent)' : 'var(--text-2)',
          background: 'transparent', cursor: 'pointer', transition: 'all 140ms',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-1)'; e.currentTarget.style.color = open ? 'var(--accent)' : 'var(--text-2)'; }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3.2" />
          <path d="M19.4 13.6a1.7 1.7 0 0 0 .34 1.87l.06.06a2.05 2.05 0 1 1-2.9 2.9l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56v.17a2.05 2.05 0 1 1-4.1 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2.05 2.05 0 1 1-2.9-2.9l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H2.6a2.05 2.05 0 1 1 0-4.1h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2.05 2.05 0 1 1 2.9-2.9l.06.06a1.7 1.7 0 0 0 1.87.34h.08a1.7 1.7 0 0 0 1.03-1.56V2.6a2.05 2.05 0 1 1 4.1 0v.09a1.7 1.7 0 0 0 1.03 1.56h.08a1.7 1.7 0 0 0 1.87-.34l.06-.06a2.05 2.05 0 1 1 2.9 2.9l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.56 1.03h.17a2.05 2.05 0 1 1 0 4.1h-.09a1.7 1.7 0 0 0-1.56 1.03Z" />
        </svg>
      </button>

      {open &&
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 90, width: 220,
          border: '1px solid var(--border-2)', background: 'var(--bg-1)',
          boxShadow: '0 18px 44px -16px rgba(0,0,0,0.8)', padding: '14px 14px 12px',
          animation: 'panelIn 180ms cubic-bezier(0.2,0.8,0.2,1)',
        }}>
          <div className="label" style={{ fontSize: 8.5, letterSpacing: '0.2em', color: 'var(--text-3)', marginBottom: 9 }}>BACKGROUND</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
            {BG_OPTIONS.map((o) => (
              <button key={o.key} onClick={() => onChangeBg(o.key)}
                style={{
                  flex: 1, padding: '8px 0', fontSize: 9, letterSpacing: '0.1em',
                  border: `1px solid ${bg === o.key ? 'var(--accent)' : 'var(--border-2)'}`,
                  background: bg === o.key ? 'var(--accent-glow)' : 'transparent',
                  color: bg === o.key ? 'var(--accent)' : 'var(--text-2)', cursor: 'pointer',
                }}>{o.label}</button>
            ))}
          </div>

          <div className="label" style={{ fontSize: 8.5, letterSpacing: '0.2em', color: 'var(--text-3)', marginBottom: 9 }}>ACCENT COLOR</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {accentOptions.map((c) => (
              <button key={c} onClick={() => onChangeAccent(c)} title={c}
                style={{
                  width: 24, height: 24, borderRadius: '50%', background: c, cursor: 'pointer',
                  border: accent === c ? '2px solid var(--text-0)' : '2px solid transparent',
                  boxShadow: accent === c ? `0 0 0 1px ${c}, 0 0 10px ${c}` : 'none',
                }} />
            ))}
          </div>
        </div>
      }
    </div>
  );
}

export { Settings };
