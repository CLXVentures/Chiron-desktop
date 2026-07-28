// Shared time-formatting helpers. Consolidated from what used to be several
// near-identical copies scattered across the prototype's files (each screen
// had reinvented "minutes -> Xh Ym" and "minutes -> projected clock time") so
// there is exactly one implementation of each format, used everywhere.

// Compact duration, e.g. 80 -> "1h 20m", 45 -> "45m", 120 -> "2h".
export function fmtDuration(mins) {
  const m = Math.max(0, Math.round(mins));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (rem === 0) return `${h}h`;
  return `${h}h ${String(rem).padStart(2, '0')}m`;
}

// Digital H:MM readout, e.g. 80 -> "1:20", 5 -> "0:05". Used for budgets.
export function fmtHM(mins) {
  const m = Math.max(0, Math.round(mins));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}

// Clock countdown/stopwatch readout: seconds -> "M:SS" or "H:MM:SS" once past
// an hour. withSign prefixes a "−"; negative input always gets a "+" (overrun).
export function fmtClock(totalSec, withSign = false) {
  const sign = totalSec < 0 ? '+' : withSign ? '−' : '';
  const s = Math.abs(Math.floor(totalSec));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor(s % 3600 / 60);
  const ss = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  const body = hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${mm}:${pad(ss)}`;
  return `${sign}${body}`;
}

// HH:MM:SS, always zero-padded (orbit/rail world totals), e.g. 4805 -> "01:20:05".
export function fmtHMS(totalSec) {
  let s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Projected 12-hour wall-clock time `mins` minutes from now, e.g. "4:35 PM".
export function endClock(mins) {
  const d = new Date(Date.now() + Math.max(0, mins) * 60000);
  let h = d.getHours();
  const m = d.getMinutes();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}
