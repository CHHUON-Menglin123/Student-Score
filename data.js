/* data.js — rubric, groups, key generation, and grading helpers (plain globals) */

const COURSE = 'ENVS 320 · Spring 2026';
const SECTION = 'Sec A';

// Demo instructor sign-in code. In the real backend this becomes a proper
// instructor account/login — see the developer handoff.
const INSTRUCTOR_CODE = 'gold sage reed pine';
function checkInstructor(raw) { return normalizeKey(raw) === normalizeKey(INSTRUCTOR_CODE); }

const RUBRIC = [
  { id: 'content', name: 'Content & Substance', max: 10, desc: 'Depth, accuracy, and relevance of the material; quality of evidence and analysis.' },
  { id: 'delivery', name: 'Delivery & Presence', max: 10, desc: 'Vocal clarity, pacing, eye contact, and overall confidence.' },
  { id: 'visuals', name: 'Visual Aids & Slides', max: 10, desc: 'Slides and visuals are legible, well-designed, and reinforce the message.' },
  { id: 'engagement', name: 'Engagement & Q&A', max: 5, desc: 'Connects with the audience and handles questions thoughtfully.' },
  { id: 'time', name: 'Time Management', max: 5, desc: 'Stays within the allotted time and paces the content appropriately.' },
];

const MAX_TOTAL = RUBRIC.reduce((s, c) => s + c.max, 0); // sum of per-criterion maxes

function critMax(id) { const c = RUBRIC.find((x) => x.id === id); return c ? c.max : 10; }

// Qualitative anchor based on how close the score is to that criterion's max.
function anchorFor(value, max) {
  if (typeof value !== 'number') return '';
  const r = value / max;
  if (r <= 0.2) return 'Poor';
  if (r <= 0.4) return 'Weak';
  if (r <= 0.6) return 'Fair';
  if (r <= 0.8) return 'Good';
  return 'Excellent';
}

/* ---------- 4-word access keys ---------- */
const KEY_WORDS = [
  'pine', 'dune', 'reed', 'tide', 'vale', 'wisp', 'clay', 'moss',
  'fern', 'dawn', 'sage', 'lark', 'wren', 'gale', 'glen', 'cove',
  'mist', 'leaf', 'bark', 'kelp', 'pond', 'rock', 'sand', 'snow',
  'rain', 'wind', 'gold', 'jade', 'opal', 'teal', 'lime', 'plum',
  'rose', 'palm', 'reef', 'surf', 'peak', 'lake', 'mint', 'pear',
  'lily', 'iris', 'dove', 'swan', 'seal', 'frog', 'moth', 'crab',
];

function generateKey() {
  const pool = [...KEY_WORDS];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out.join(' ');
}

function normalizeKey(s) {
  return (s || '').toLowerCase().trim().replace(/[-_,]+/g, ' ').replace(/\s+/g, ' ');
}

// Look up which group + member a key belongs to. Returns {group, member} or null.
function findByKey(groups, raw) {
  const key = normalizeKey(raw);
  if (!key) return null;
  for (const g of groups) {
    for (const m of g.members) {
      if (normalizeKey(m.key) === key) return { group: g, member: m };
    }
  }
  return null;
}

let _idc = 0;
function uid(prefix) { _idc += 1; return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + _idc; }

function makeMember(name) {
  return { id: uid('m'), name: name || '', key: generateKey() };
}

const DEFAULT_GROUPS = [
  {
    id: 'g1', number: 1, topic: 'Microplastics in Freshwater Systems',
    members: [
      { id: 'm1', name: 'Maya Okonkwo', key: 'reed pine dune wren' },
      { id: 'm2', name: 'Daniel Reyes', key: 'sage moss clay tide' },
    ],
  },
  {
    id: 'g2', number: 2, topic: 'Urban Heat Islands & Tree Canopy',
    members: [
      { id: 'm3', name: 'Priya Nair', key: 'lark fern gale glen' },
      { id: 'm4', name: 'Liam Chen', key: 'cove mist leaf kelp' },
      { id: 'm5', name: 'Aisha Rahman', key: 'rock sand snow rain' },
    ],
  },
  {
    id: 'g3', number: 3, topic: 'Tidal Energy Feasibility',
    members: [
      { id: 'm6', name: 'Sofia Alvarez', key: 'gold jade opal teal' },
      { id: 'm7', name: 'Noah Bergström', key: 'lime plum rose palm' },
    ],
  },
];

function groupLabel(g) { return 'Group ' + g.number; }
function memberNames(g) {
  const named = g.members.filter((m) => m.name && m.name.trim());
  return named.length ? named.map((m) => m.name.trim()).join(', ') : '—';
}

function gradeFromPct(pct) {
  if (pct >= 93) return 'A';
  if (pct >= 90) return 'A−';
  if (pct >= 87) return 'B+';
  if (pct >= 83) return 'B';
  if (pct >= 80) return 'B−';
  if (pct >= 77) return 'C+';
  if (pct >= 73) return 'C';
  if (pct >= 70) return 'C−';
  if (pct >= 67) return 'D+';
  if (pct >= 60) return 'D';
  return 'F';
}

function summarize(record) {
  const r = record || {};
  let sum = 0, scored = 0;
  for (const c of RUBRIC) {
    if (typeof r[c.id] === 'number') { sum += r[c.id]; scored += 1; }
  }
  const pct = MAX_TOTAL ? Math.round((sum / MAX_TOTAL) * 100) : 0;
  return { sum, scored, total: RUBRIC.length, pct, grade: scored > 0 ? gradeFromPct(pct) : '—', complete: scored === RUBRIC.length };
}

Object.assign(window, {
  COURSE, SECTION, INSTRUCTOR_CODE, checkInstructor, RUBRIC, MAX_TOTAL, critMax, anchorFor,
  KEY_WORDS, generateKey, normalizeKey, findByKey, uid, makeMember,
  DEFAULT_GROUPS, groupLabel, memberNames, gradeFromPct, summarize,
});
