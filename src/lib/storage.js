// Real persistence layer. One versioned localStorage record instead of the
// prototype's handful of scattered ad-hoc keys — worlds/tasks, banked points,
// streak, session history, and the in-progress live run (so the timer
// survives a refresh or app restart) all live here.

import { CHIRON_INITIAL_DATA } from './data.js';

const KEY = 'chiron_state_v1';

const DEFAULT_BUDGET_PRESETS = [
  { id: 'sprint', label: 'SHORT SPRINT', mins: 150 },
  { id: 'standard', label: 'STANDARD DAY', mins: 360 },
  { id: 'mega', label: 'MEGA DAY', mins: 600 },
];

const DEFAULT_SETTINGS = { bg: 'deep', accent: '#7FFFB8' };

let cache = null;
function ensureCache() {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? JSON.parse(raw) : {};
  } catch (e) { cache = {}; }
  if (!cache || typeof cache !== 'object') cache = {};
  return cache;
}

function loadState() { return { ...ensureCache() }; }
function saveState(partial) {
  const c = ensureCache();
  Object.assign(c, partial);
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* storage full/disabled — in-memory state still works this session */ }
}

export function loadWorlds() {
  const s = loadState();
  return Array.isArray(s.worlds) && s.worlds.length ? s.worlds : CHIRON_INITIAL_DATA.WORLDS;
}
export function saveWorlds(worlds) { saveState({ worlds }); }

export function loadSession() {
  const s = loadState();
  return Array.isArray(s.session) ? s.session : [];
}
export function saveSession(session) { saveState({ session }); }

export function loadStreak() {
  const s = loadState();
  return Number.isFinite(s.streak) ? s.streak : 0;
}
export function saveStreak(streak) { saveState({ streak }); }

export function loadSessionLog() {
  const s = loadState();
  return Array.isArray(s.sessionLog) ? s.sessionLog : [];
}
export function saveSessionLog(log) { saveState({ sessionLog: log.slice(0, 30) }); }

export function loadCockpitTitle() {
  const s = loadState();
  return typeof s.cockpitTitle === 'string' ? s.cockpitTitle : 'UNIVERSAL COCKPIT';
}
export function saveCockpitTitle(title) { saveState({ cockpitTitle: title }); }

export function loadSessionTitle() {
  const s = loadState();
  return typeof s.sessionTitle === 'string' ? s.sessionTitle : '';
}
export function saveSessionTitle(title) { saveState({ sessionTitle: title }); }

export function loadSessionBudget() {
  const s = loadState();
  return Number.isFinite(s.sessionBudget) ? s.sessionBudget : null;
}
export function saveSessionBudget(mins) { saveState({ sessionBudget: mins }); }

export function loadBudgetPresets() {
  const s = loadState();
  return Array.isArray(s.budgetPresets) && s.budgetPresets.length ? s.budgetPresets : DEFAULT_BUDGET_PRESETS;
}
export function saveBudgetPresets(list) { saveState({ budgetPresets: list }); }
export { DEFAULT_BUDGET_PRESETS };

export function loadSettings() {
  const s = loadState();
  return (s.settings && typeof s.settings === 'object') ? { ...DEFAULT_SETTINGS, ...s.settings } : { ...DEFAULT_SETTINGS };
}
export function saveSettings(settings) { saveState({ settings }); }

// In-progress live run — a timestamp/accumulated-seconds snapshot (never a
// tick count) so a refresh or restart can rehydrate the running clock exactly.
export function loadLiveRun() {
  const s = loadState();
  return s.liveRun && typeof s.liveRun === 'object' ? s.liveRun : null;
}
export function saveLiveRun(run) { saveState({ liveRun: run }); }
export function clearLiveRun() { saveState({ liveRun: null }); }
