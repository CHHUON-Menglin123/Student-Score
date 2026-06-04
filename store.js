/* store.js — on-disk data store (no external DB needed).
 *
 * All data lives in data.json next to this file. It is read into memory once
 * and written back (pretty-printed) on every change. For a classroom-scale
 * tool this is plenty; swap in Postgres/SQLite later by re-implementing the
 * load()/save() pair and the helper functions — the server only talks to this
 * module, never to the file directly.
 */
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data.json');

/* ---------- rubric (per-criterion max points) ---------- */
const RUBRIC = [
  { id: 'content', name: 'Content & Substance', max: 10, desc: 'Depth, accuracy, and relevance of the material; quality of evidence and analysis.' },
  { id: 'delivery', name: 'Delivery & Presence', max: 10, desc: 'Vocal clarity, pacing, eye contact, and overall confidence.' },
  { id: 'visuals', name: 'Visual Aids & Slides', max: 10, desc: 'Slides and visuals are legible, well-designed, and reinforce the message.' },
  { id: 'engagement', name: 'Engagement & Q&A', max: 5, desc: 'Connects with the audience and handles questions thoughtfully.' },
  { id: 'time', name: 'Time Management', max: 5, desc: 'Stays within the allotted time and paces the content appropriately.' },
];

/* ---------- 4-letter-word access keys ---------- */
const KEY_WORDS = [
  'pine', 'dune', 'reed', 'tide', 'vale', 'wisp', 'clay', 'moss',
  'fern', 'dawn', 'sage', 'lark', 'wren', 'gale', 'glen', 'cove',
  'mist', 'leaf', 'bark', 'kelp', 'pond', 'rock', 'sand', 'snow',
  'rain', 'wind', 'gold', 'jade', 'opal', 'teal', 'lime', 'plum',
  'rose', 'palm', 'reef', 'surf', 'peak', 'lake', 'mint', 'pear',
  'lily', 'iris', 'dove', 'swan', 'seal', 'frog', 'moth', 'crab',
];

function normalizeKey(s) {
  return String(s || '').toLowerCase().trim().replace(/[-_,]+/g, ' ').replace(/\s+/g, ' ');
}

function generateKey(takenSet) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const pool = [...KEY_WORDS];
    const out = [];
    for (let i = 0; i < 4; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    const key = out.join(' ');
    if (!takenSet || !takenSet.has(key)) return key;
  }
  return KEY_WORDS.slice(0, 4).join(' ') + ' ' + Date.now();
}

let _idc = 0;
function uid(prefix) { _idc += 1; return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + _idc; }

function allKeys(state) {
  const s = new Set();
  for (const g of state.groups) for (const m of g.members) s.add(normalizeKey(m.key));
  return s;
}

/* ---------- seed (first run only) ---------- */
function seed() {
  return {
    course: 'ENVS 320 · Spring 2026',
    instructorCode: process.env.INSTRUCTOR_CODE || 'gold sage reed pine',
    rubric: RUBRIC,
    records: {},
    groups: [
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
          { id: 'm6', name: 'Sofia Alvarez', key: 'jade opal teal lime' },
          { id: 'm7', name: 'Noah Bergström', key: 'plum rose palm reef' },
        ],
      },
    ],
  };
}

/* ---------- load / save ---------- */
let cache = null;

function load() {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      cache = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (!cache.rubric) cache.rubric = RUBRIC;
      return cache;
    }
  } catch (e) {
    console.error('Could not read data.json, reseeding:', e.message);
  }
  cache = seed();
  save();
  return cache;
}

function save() {
  if (!cache) return;
  fs.writeFileSync(DATA_FILE, JSON.stringify(cache, null, 2));
}

/* ---------- instructor-side: whole state ---------- */
function getInstructorState() {
  const s = load();
  return { course: s.course, rubric: s.rubric, groups: s.groups, records: s.records };
}

// Instructor is trusted: replace groups + records wholesale, but make sure
// every member has a key (generate one for any new member that lacks it).
function setInstructorState(incoming) {
  const s = load();
  const taken = new Set();
  const groups = (incoming.groups || []).map((g) => ({
    id: g.id || uid('g'),
    number: g.number,
    topic: g.topic || '',
    members: (g.members || []).map((m) => {
      let key = normalizeKey(m.key);
      if (!key || key.split(' ').length !== 4 || taken.has(key)) key = generateKey(taken);
      taken.add(key);
      return { id: m.id || uid('m'), name: m.name || '', key };
    }),
  }));
  s.groups = groups;
  s.records = incoming.records || {};
  cache = s;
  save();
  return getInstructorState();
}

/* ---------- student-side: scoped to one group ---------- */
function findByKey(rawKey) {
  const key = normalizeKey(rawKey);
  if (!key) return null;
  const s = load();
  for (const g of s.groups) {
    for (const m of g.members) {
      if (normalizeKey(m.key) === key) return { groupId: g.id, memberId: m.id };
    }
  }
  return null;
}

// What a student is allowed to see: their own group only, member NAMES only,
// plus their OWN key. Never other groups, never teammates' keys, never scores.
function getStudentView(groupId, memberId) {
  const s = load();
  const g = s.groups.find((x) => x.id === groupId);
  if (!g) return null;
  const me = g.members.find((m) => m.id === memberId);
  return {
    group: {
      id: g.id,
      number: g.number,
      topic: g.topic,
      members: g.members.map((m) => ({ id: m.id, name: m.name })),
    },
    memberId,
    yourKey: me ? me.key : null,
  };
}

// A student may edit ONLY their own group's topic + member names (and add/remove members).
function updateStudentGroup(groupId, memberId, payload) {
  const s = load();
  const g = s.groups.find((x) => x.id === groupId);
  if (!g) return null;
  if (typeof payload.topic === 'string') g.topic = payload.topic;

  if (Array.isArray(payload.members)) {
    const taken = allKeys(s);
    const byId = new Map(g.members.map((m) => [m.id, m]));
    const next = [];
    for (const incoming of payload.members) {
      const existing = incoming.id && byId.get(incoming.id);
      if (existing) {
        existing.name = typeof incoming.name === 'string' ? incoming.name : existing.name;
        next.push(existing);
      } else {
        const key = generateKey(taken);
        taken.add(normalizeKey(key));
        next.push({ id: uid('m'), name: incoming.name || '', key });
      }
    }
    // never let a student remove themselves out of existence silently:
    if (!next.find((m) => m.id === memberId)) {
      const meStill = g.members.find((m) => m.id === memberId);
      if (meStill) next.push(meStill);
    }
    g.members = next;
  }

  cache = s;
  save();
  return getStudentView(groupId, memberId);
}

function getInstructorCode() { return load().instructorCode; }

/* ---------- student-side: read-only evaluation (their own group) ---------- */
function gradeFromPct(pct) {
  if (pct >= 93) return 'A'; if (pct >= 90) return 'A\u2212'; if (pct >= 87) return 'B+';
  if (pct >= 83) return 'B'; if (pct >= 80) return 'B\u2212'; if (pct >= 77) return 'C+';
  if (pct >= 73) return 'C'; if (pct >= 70) return 'C\u2212'; if (pct >= 67) return 'D+';
  if (pct >= 60) return 'D'; return 'F';
}

function summarizeRecord(record) {
  const r = record || {};
  const rubric = load().rubric || RUBRIC;
  const maxTotal = rubric.reduce((s, c) => s + c.max, 0);
  let sum = 0, scored = 0;
  for (const c of rubric) { if (typeof r[c.id] === 'number') { sum += r[c.id]; scored += 1; } }
  const pct = maxTotal ? Math.round((sum / maxTotal) * 100) : 0;
  return { sum, scored, total: rubric.length, maxTotal, pct, grade: scored > 0 ? gradeFromPct(pct) : '\u2014', released: scored > 0 };
}

// Scores for a student's OWN group only. Never another group's data.
function getStudentResults(groupId) {
  const s = load();
  const g = s.groups.find((x) => x.id === groupId);
  if (!g) return null;
  const record = s.records[groupId] || {};
  return { rubric: s.rubric || RUBRIC, record, summary: summarizeRecord(record) };
}

module.exports = {
  load, save,
  getInstructorState, setInstructorState,
  findByKey, getStudentView, updateStudentGroup, getStudentResults,
  getInstructorCode, normalizeKey, RUBRIC,
};
