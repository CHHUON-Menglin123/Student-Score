/* server.js — Express API + static hosting for the Presentation Scorer.
 *
 *   npm install        (once)
 *   npm start          -> http://localhost:3000
 *
 * Two sections share ONE server-side dataset:
 *   - Instructor: signs in with a code, reads/writes everything.
 *   - Student:    signs in with a 4-word key, scoped to their own group only.
 *
 * Auth uses opaque bearer tokens held in memory (reset on restart — students/
 * instructor just sign in again). Swap for JWT/DB sessions in production.
 */
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const store = require('./store');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));

/* ---------- token sessions ---------- */
const sessions = new Map(); // token -> { role, groupId?, memberId? }

function issueToken(session) {
  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, session);
  return token;
}
function sessionOf(req) {
  const h = req.headers.authorization || '';
  const token = h.replace(/^Bearer\s+/i, '').trim();
  return sessions.get(token) || null;
}
function requireInstructor(req, res, next) {
  const s = sessionOf(req);
  if (!s || s.role !== 'instructor') return res.status(401).json({ error: 'Instructor sign-in required.' });
  req.session = s; next();
}
function requireStudent(req, res, next) {
  const s = sessionOf(req);
  if (!s || s.role !== 'student') return res.status(401).json({ error: 'Student sign-in required.' });
  req.session = s; next();
}

/* ===================== INSTRUCTOR ===================== */
app.post('/api/instructor/login', (req, res) => {
  const code = store.normalizeKey(req.body && req.body.code);
  if (!code || code !== store.normalizeKey(store.getInstructorCode())) {
    return res.status(401).json({ error: 'Incorrect instructor code.' });
  }
  res.json({ token: issueToken({ role: 'instructor' }) });
});

app.get('/api/instructor/state', requireInstructor, (req, res) => {
  res.json(store.getInstructorState());
});

app.put('/api/instructor/state', requireInstructor, (req, res) => {
  const body = req.body || {};
  if (!Array.isArray(body.groups)) return res.status(400).json({ error: 'groups[] required.' });
  res.json(store.setInstructorState({ groups: body.groups, records: body.records || {} }));
});

/* ===================== STUDENT ===================== */
app.post('/api/student/login', (req, res) => {
  const found = store.findByKey(req.body && req.body.key);
  if (!found) return res.status(401).json({ error: 'That key does not match any student.' });
  const token = issueToken({ role: 'student', groupId: found.groupId, memberId: found.memberId });
  res.json({ token, ...store.getStudentView(found.groupId, found.memberId) });
});

app.get('/api/student/group', requireStudent, (req, res) => {
  const view = store.getStudentView(req.session.groupId, req.session.memberId);
  if (!view) return res.status(404).json({ error: 'Group not found.' });
  res.json(view);
});

app.put('/api/student/group', requireStudent, (req, res) => {
  const view = store.updateStudentGroup(req.session.groupId, req.session.memberId, req.body || {});
  if (!view) return res.status(404).json({ error: 'Group not found.' });
  res.json(view);
});

// Read-only: the student's own evaluation (appears as soon as the instructor scores).
app.get('/api/student/results', requireStudent, (req, res) => {
  const r = store.getStudentResults(req.session.groupId);
  if (!r) return res.status(404).json({ error: 'Group not found.' });
  res.json(r);
});

/* ===================== STATIC APP ===================== */
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log('\n  Presentation Scorer running:  http://localhost:' + PORT + '\n');
  console.log('  Instructor code:  ' + store.getInstructorCode());
  console.log('  Data file:        server/data.json\n');
});
