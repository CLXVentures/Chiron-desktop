// Seed worlds & tasks for the Chiron cockpit — used only the very first time
// the app runs (before anything is persisted). See lib/storage.js.

const NOW = Date.now();
const HR = 3600 * 1000, DAY = 24 * HR;

// Open task.
const task = (id, title, estimate, tags = [], extra = {}) => ({
  id, title, estimate, tags, done: false, ...extra,
});

// Done task w/ recorded actual time (seconds) + when it closed (ms ago).
// Drives the locked performance readout + scoring on load.
const done = (id, title, estimate, actualSec, agoMs, tags = [], extra = {}) => ({
  id, title, estimate, tags, done: true,
  actualSec, completedAt: NOW - agoMs, ...extra,
});

const WORLDS = [
  {
    id: 'w-product',
    name: 'PRODUCT',
    codename: 'ORBIT·CORE',
    sector: 'A·01',
    color: '#7FFFB8',
    x: 0.24, y: 0.30, depth: 0.85,
    tasks: [
      task('p1', 'Spec the session-queue drag interaction', 45, ['spec', 'ux'], {
        subs: [
          { id: 'p1a', title: 'Map the lift + drop states', done: false, min: 15 },
          { id: 'p1b', title: 'Define reorder haptics', done: false, min: 15 },
          { id: 'p1c', title: 'Write accept criteria', done: false, min: 15 },
        ],
      }),
      task('p2', 'Review onboarding flow with design', 30, ['review'], {
        notes: 'Walk through the empty-state copy and the first-world moment.',
        noteOnTimer: true,
      }),
      task('p3', 'Triage inbound bug reports', 25, ['triage', 'support']),
      task('p4', 'Draft Q3 roadmap one-pager', 60, ['planning', 'writing'], {
        spent: 18 * 60,
        pauses: [
          { reason: 'Standup', sec: 11 * 60 },
          { reason: 'Grabbed coffee', sec: 4 * 60 },
        ],
      }),
      done('p5', 'Cut the v0.3.1 release notes', 20, 17 * 60, 4 * HR, ['release'], {
        padSec: 150,
        review: { focus: 8, quality: 7, speed: 9, timeAlloc: 8 },
      }),
      done('p6', 'Approve the live-timer color tokens', 15, 22 * 60, 1 * DAY, ['design'], {
        padSec: 95,
        notes: 'Shipped — warn/danger thresholds feel right in the dark theme.',
        review: { focus: 6, quality: 9, speed: 4, timeAlloc: 5 },
      }),
      done('p7', 'Write the heat-multiplier spec', 40, 33 * 60, 5 * DAY, ['spec'], {
        padSec: 130,
        review: { focus: 8, quality: 8, speed: 7 },
      }),
      done('p8', 'Audit the pause-reason analytics', 25, 24 * 60, 3 * DAY, ['analytics'], {
        padSec: 380,
        pauses: [{ reason: 'INTERRUPTION', sec: 3 * 60 }],
      }),
    ],
  },
  {
    id: 'w-growth',
    name: 'GROWTH',
    codename: 'OUTBOUND·OPS',
    sector: 'B·02',
    color: '#5BB8FF',
    x: 0.73, y: 0.26, depth: 0.7,
    tasks: [
      task('g1', 'Write the launch announcement thread', 40, ['writing', 'social']),
      task('g2', 'Pull last week’s funnel numbers', 25, ['analytics']),
      task('g3', 'Reply to the 12 warmest leads', 35, ['outbound'], {
        spent: 9 * 60,
        pauses: [{ reason: 'Slack interruption', sec: 6 * 60 }],
      }),
      task('g4', 'Storyboard the 30s demo video', 50, ['video', 'creative']),
      done('g5', 'Schedule the newsletter for Tuesday', 15, 11 * 60, 6 * HR, ['email'], { padSec: 220 }),
      done('g6', 'Draft the referral email sequence', 30, 41 * 60, 2 * DAY, ['email'], {
        padSec: 520,
        review: { focus: 5, quality: 7, speed: 3 },
      }),
    ],
  },
  {
    id: 'w-research',
    name: 'RESEARCH',
    codename: 'DEEP·FIELD',
    sector: 'C·03',
    color: '#A38FFF',
    x: 0.30, y: 0.71, depth: 0.6,
    tasks: [
      task('r1', 'Read the two scheduling papers in the queue', 90, ['reading', 'deep'], {
        autoBreaks: true, breakEvery: 30, breakLen: 5,
        subs: [
          { id: 'r1a', title: 'Paper 1 — skim + margin notes', done: false, min: 45 },
          { id: 'r1b', title: 'Paper 2 — skim + margin notes', done: false, min: 45 },
        ],
      }),
      task('r2', 'Synthesize last round of user interviews', 75, ['synthesis', 'ux'], {
        notes: 'Five transcripts — pull the recurring “lost my place” complaint.',
      }),
      task('r3', 'Prototype the parallax orbit motion', 45, ['prototype']),
      done('r4', 'Competitive teardown — 4 planning apps', 60, 71 * 60, 2 * DAY, ['analysis'], {
        padSec: 310,
        notes: 'Most bury time estimates. Our orbit-as-mass framing is the edge.',
        review: { focus: 7, quality: 8, speed: 5, timeAlloc: 4 },
      }),
      done('r5', 'Annotate the focus-decay dataset', 50, 38 * 60, 6 * DAY, ['analysis'], {
        padSec: 90,
        pauses: [{ reason: 'DISTRACTION', sec: 7 * 60 }],
      }),
    ],
  },
  {
    id: 'w-life',
    name: 'LIFE',
    codename: 'HOME·BASE',
    sector: 'D·04',
    color: '#E8C547',
    x: 0.78, y: 0.68, depth: 0.5,
    tasks: [
      task('l1', 'Book the dentist appointment', 5, ['errand']),
      task('l2', 'Plan the weekend hiking route', 20, ['outdoors']),
      task('l3', 'Meal prep for the week', 45, ['home'], {
        spent: 12 * 60,
        pauses: [
          { reason: 'Phone call', sec: 8 * 60 },
          { reason: 'Stepped away', sec: 5 * 60 },
          { reason: 'Answered the door', sec: 3 * 60 },
        ],
      }),
      done('l4', 'Renew the gym membership', 5, 4 * 60, 3 * HR, ['errand'], { padSec: 45 }),
      done('l5', 'Call Mom', 15, 19 * 60, 1 * DAY, [], { padSec: 210 }),
      done('l6', 'Sort the insurance paperwork', 10, 9 * 60, 4 * DAY, ['errand'], { padSec: 60 }),
    ],
  },
];

export const CHIRON_INITIAL_DATA = { WORLDS };
