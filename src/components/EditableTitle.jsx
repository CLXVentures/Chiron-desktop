// Click-to-rename title used for the cockpit title (top bar) and the session
// title (top bar + dock header). Shared so App.jsx and Dock.jsx don't need to
// import from each other.

import React, { useState, useEffect, useRef } from 'react';

function EditableTitle({ title, onRename, fontSize = 21, placeholder }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const inputRef = useRef(null);
  useEffect(() => {
    if (editing && inputRef.current) { inputRef.current.focus(); inputRef.current.select(); }
  }, [editing]);
  function start() { setDraft(title); setEditing(true); }
  function commit() {
    const next = draft.trim().toUpperCase();
    if (next && next !== title) onRename(next);
    setEditing(false);
  }
  function cancel() { setDraft(title); setEditing(false); }
  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') cancel(); }}
        style={{
          fontSize, fontWeight: 600, color: 'var(--text-0)',
          letterSpacing: '0.06em', textTransform: 'uppercase',
          background: 'var(--bg-0)', border: '1px solid var(--accent)',
          boxShadow: '0 0 10px var(--accent-glow)',
          padding: '2px 8px', margin: '-3px 0',
          maxWidth: '100%', width: `${Math.max(draft.length + 2, 16)}ch`,
          fontFamily: 'inherit', outline: 'none',
        }} />
    );
  }
  return (
    <button
      onClick={start}
      title="Click to rename"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        fontSize, fontWeight: 600, color: 'var(--text-0)',
        letterSpacing: '0.06em', background: 'transparent',
        border: '1px solid transparent', padding: '2px 8px', margin: '-3px 0 -3px -8px',
        cursor: 'text', transition: 'all 130ms', maxWidth: '100%',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--border-2)'; const p = e.currentTarget.querySelector('.rename-pencil'); if (p) p.style.opacity = '0.85'; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'transparent'; const p = e.currentTarget.querySelector('.rename-pencil'); if (p) p.style.opacity = '0'; }}>
      <span style={{ whiteSpace: 'nowrap', color: (title && title.trim()) ? 'var(--text-0)' : 'var(--text-3)' }}>{(title && title.trim()) ? title : (placeholder || '')}</span>
      <span className="rename-pencil" style={{ flexShrink: 0, fontSize: fontSize * 0.5, color: 'var(--accent)', opacity: 0, transition: 'opacity 130ms' }}>✎</span>
    </button>
  );
}

export { EditableTitle };
