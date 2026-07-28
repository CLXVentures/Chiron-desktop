// Small shared HUD readout used across the top bar, live view, and world
// telemetry strip. (The legacy free-canvas orbit screen this file used to
// live alongside — OrbitView/WorldOrb/GhostOrb — was superseded by OrbitRing
// in App.jsx and is not ported; it had no other live callers.)

function Telemetry({ label, value, accent, big, small }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <span className="label" style={{ fontSize: 9, whiteSpace: 'nowrap' }}>{label}</span>
      <span className="num" style={{
        fontFamily: 'var(--font-mono)',
        fontSize: big ? 18 : (small ? 11 : 13),
        fontWeight: big ? 500 : 400,
        color: accent ? 'var(--accent)' : 'var(--text-0)',
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
      }}>{value}</span>
    </div>
  );
}

export { Telemetry };
