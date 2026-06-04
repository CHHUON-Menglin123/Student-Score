/* app.jsx — connected app. Same UI as the prototype, but state lives on the
 * server via window.API. Instructor loads/saves the whole dataset; students are
 * scoped by the backend to their own group only. */
const { useState, useEffect, useMemo, useRef } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "scorecardLayout": "segmented",
  "accent": "#2f6f4f",
  "showAnchors": true
}/*EDITMODE-END*/;
const DEFAULT_DATE = 'May 4, 2026';

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  const [view, setView] = useState('home'); // 'home' | 'instructor' | 'student'
  const [instructorAuthed, setInstructorAuthed] = useState(false);

  // instructor dataset
  const [groups, setGroups] = useState([]);
  const [records, setRecords] = useState({});
  const [active, setActive] = useState(null);
  const [saveStatus, setSaveStatus] = useState('idle'); // idle|saving|saved|error
  const skipSave = useRef(true);

  // student session
  const [student, setStudent] = useState(null); // { group, memberId, yourKey }
  const [studentResults, setStudentResults] = useState(null);
  const skipStudentSave = useRef(true);

  const [managerOpen, setManagerOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  /* accent tweak → CSS vars */
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--accent', t.accent);
    root.style.setProperty('--accent-ink', shade(t.accent, -0.18));
    root.style.setProperty('--accent-soft', mix(t.accent, '#ffffff', 0.86));
    root.style.setProperty('--accent-softer', mix(t.accent, '#ffffff', 0.93));
  }, [t.accent]);

  /* ---------- instructor autosave (debounced) ---------- */
  useEffect(() => {
    if (!instructorAuthed) return;
    if (skipSave.current) { skipSave.current = false; return; }
    setSaveStatus('saving');
    const to = setTimeout(async () => {
      try { await API.saveInstructorState({ groups, records }); setSaveStatus('saved'); }
      catch (e) { console.error(e); setSaveStatus('error'); }
    }, 600);
    return () => clearTimeout(to);
  }, [groups, records, instructorAuthed]);

  /* ---------- student autosave (debounced) ---------- */
  useEffect(() => {
    if (!student) return;
    if (skipStudentSave.current) { skipStudentSave.current = false; return; }
    const to = setTimeout(async () => {
      try {
        const view = await API.saveStudentGroup({
          topic: student.group.topic,
          members: student.group.members.map((m) => ({ id: m.id, name: m.name })),
        });
        // adopt server-canonical ids (new members get real ids/keys)
        skipStudentSave.current = true;
        setStudent((s) => s && ({ ...s, group: view.group, yourKey: view.yourKey, memberId: view.memberId }));
      } catch (e) { console.error(e); }
    }, 700);
    return () => clearTimeout(to);
  }, [student && student.group]);

  /* ---------- student results: poll so scores appear live ---------- */
  useEffect(() => {
    if (!student) { setStudentResults(null); return; }
    let alive = true;
    const fetchResults = async () => {
      try { const r = await API.studentResults(); if (alive) setStudentResults(r); } catch (e) {}
    };
    fetchResults();
    const iv = setInterval(fetchResults, 5000);
    return () => { alive = false; clearInterval(iv); };
  }, [student && student.memberId]);

  /* ---------- auth handlers (async; gates await these) ---------- */
  async function instructorLogin(code) {
    try {
      await API.instructorLogin(code);
      const st = await API.instructorState();
      skipSave.current = true;
      setGroups(st.groups || []);
      setRecords(st.records || {});
      setActive((st.groups && st.groups[0] && st.groups[0].id) || null);
      setInstructorAuthed(true);
      return true;
    } catch (e) { return false; }
  }
  async function studentLogin(key) {
    try {
      const data = await API.studentLogin(key);
      skipStudentSave.current = true;
      setStudent({ group: data.group, memberId: data.memberId, yourKey: data.yourKey });
      return true;
    } catch (e) { return false; }
  }
  function goHome() { setStudent(null); setView('home'); }
  function instructorSignOut() {
    API.instructorLogout();
    setInstructorAuthed(false); setGroups([]); setRecords({});
    setManagerOpen(false); setReportOpen(false); setView('home');
  }
  function studentSignOut() { API.studentLogout(); setStudent(null); setView('home'); }

  /* ---------- instructor group/member actions ---------- */
  const actions = {
    addGroup() {
      const num = groups.reduce((mx, g) => Math.max(mx, g.number), 0) + 1;
      const id = 'g_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
      setGroups((p) => [...p, { id, number: num, topic: '', members: [{ id: id + '_m', name: '', key: '' }] }]);
      return id;
    },
    removeGroup(id) {
      setGroups((p) => p.filter((g) => g.id !== id));
      setRecords((p) => { const n = { ...p }; delete n[id]; return n; });
      setActive((a) => (a === id ? (groups.find((g) => g.id !== id) || {}).id : a));
    },
    updateGroup(id, patch) { setGroups((p) => p.map((g) => (g.id === id ? { ...g, ...patch } : g))); },
    addMember(gid) {
      const mid = 'm_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
      setGroups((p) => p.map((g) => (g.id === gid ? { ...g, members: [...g.members, { id: mid, name: '', key: '' }] } : g)));
    },
    updateMember(gid, mid, patch) {
      setGroups((p) => p.map((g) => (g.id === gid ? { ...g, members: g.members.map((m) => (m.id === mid ? { ...m, ...patch } : m)) } : g)));
    },
    removeMember(gid, mid) {
      setGroups((p) => p.map((g) => (g.id === gid ? { ...g, members: g.members.filter((m) => m.id !== mid) } : g)));
    },
    regenKey() { /* server assigns keys on save; clearing forces a fresh one */ },
  };

  /* ---------- student actions (scoped to own group) ---------- */
  const studentActions = {
    updateGroup(_id, patch) { setStudent((s) => s && ({ ...s, group: { ...s.group, ...patch } })); },
    addMember() {
      const mid = 'new_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
      setStudent((s) => s && ({ ...s, group: { ...s.group, members: [...s.group.members, { id: mid, name: '' }] } }));
    },
    updateMember(_gid, mid, patch) {
      setStudent((s) => s && ({ ...s, group: { ...s.group, members: s.group.members.map((m) => (m.id === mid ? { ...m, ...patch } : m)) } }));
    },
    removeMember(_gid, mid) {
      setStudent((s) => s && ({ ...s, group: { ...s.group, members: s.group.members.filter((m) => m.id !== mid) } }));
    },
  };

  /* ---------- scoring ---------- */
  function setScore(critId, value) {
    setRecords((prev) => { const cur = { ...(prev[active] || {}) }; if (value === null) delete cur[critId]; else cur[critId] = value; return { ...prev, [active]: cur }; });
  }
  function setNote(critId, text) {
    setRecords((prev) => { const cur = { ...(prev[active] || {}) }; const notes = { ...(cur.notes || {}) }; if (text) notes[critId] = text; else delete notes[critId]; cur.notes = notes; return { ...prev, [active]: cur }; });
  }
  function setOverall(text) { setRecords((prev) => ({ ...prev, [active]: { ...(prev[active] || {}), overall: text } })); }
  function setDate(text) { setRecords((prev) => ({ ...prev, [active]: { ...(prev[active] || {}), date: text } })); }
  function nextGroup() {
    const i = groups.findIndex((g) => g.id === active);
    const next = groups[(i + 1) % groups.length];
    if (next) setActive(next.id);
    const sc = document.querySelector('.scroll'); if (sc) sc.scrollTop = 0;
  }

  /* =================== HOME =================== */
  if (view === 'home') {
    return (<React.Fragment><Landing onChoose={(c) => setView(c)} />{tweaksPanel(t, setTweak)}</React.Fragment>);
  }

  /* =================== STUDENT =================== */
  if (view === 'student') {
    if (!student) {
      return (<React.Fragment><StudentGate onUnlock={studentLogin} onBack={goHome} />{tweaksPanel(t, setTweak)}</React.Fragment>);
    }
    const g = student.group;
    const member = { id: student.memberId, name: (g.members.find((m) => m.id === student.memberId) || {}).name || '', key: student.yourKey };
    return (
      <React.Fragment>
        <StudentForm group={g} member={member} actions={studentActions} onSignOut={studentSignOut} results={studentResults} />
        {tweaksPanel(t, setTweak)}
      </React.Fragment>
    );
  }

  /* =================== INSTRUCTOR SIGN-IN =================== */
  if (!instructorAuthed) {
    return (<React.Fragment><InstructorGate onUnlock={instructorLogin} onBack={goHome} />{tweaksPanel(t, setTweak)}</React.Fragment>);
  }

  /* =================== INSTRUCTOR APP =================== */
  const group = groups.find((g) => g.id === active) || groups[0];
  const rec = (group && records[group.id]) || {};
  const sum = summarize(rec);
  const date = rec.date || DEFAULT_DATE;

  return (
    <div className="app">
      <Sidebar
        onExit={instructorSignOut}
        active={active} onSelect={(id) => { setActive(id); const sc = document.querySelector('.scroll'); if (sc) sc.scrollTop = 0; }}
        groups={groups} records={records}
        onManage={() => setManagerOpen(true)}
        saveStatus={saveStatus}
      />

      <div className="main">
        {group ? (
          <React.Fragment>
            <header className="topbar">
              <div>
                <div className="topbar__id">Now scoring</div>
                <div className="topbar__name">{groupLabel(group)}</div>
                <div className="topbar__topic"><span className="em">“{group.topic || 'Untitled topic'}”</span> · {memberNames(group)}</div>
              </div>
              <div className="topbar__right">
                <label className="date-field">Date presented<input value={date} onChange={(e) => setDate(e.target.value)} /></label>
              </div>
            </header>

            <div className="scroll">
              <div className="scorecard">
                <div className="scorecard__intro">
                  <h2>Evaluation rubric</h2>
                  <span>Scored per criterion · {MAX_TOTAL} points total</span>
                </div>
                {RUBRIC.map((c, i) => (
                  <CritRow key={c.id} crit={c} index={i} value={rec[c.id]} note={rec.notes && rec.notes[c.id]}
                    layout={t.scorecardLayout} showAnchors={t.showAnchors}
                    onScore={(v) => setScore(c.id, v)} onNote={(text) => setNote(c.id, text)} />
                ))}
                <div className="overall">
                  <h3>Overall feedback for {groupLabel(group)}</h3>
                  <textarea placeholder="Summarize strengths, areas to improve, and a closing note for the group…"
                    value={rec.overall || ''} onChange={(e) => setOverall(e.target.value)} />
                </div>
              </div>
            </div>
          </React.Fragment>
        ) : (
          <div className="empty-main">No groups yet — open <b style={{ margin: '0 6px' }}>Manage</b> in the sidebar to add one.</div>
        )}
      </div>

      {group && (
        <footer className="footer">
          <div className="summary">
            <div className="summary__total"><span className="n" style={{ color: sum.scored ? 'var(--ink)' : 'var(--line-strong)' }}>{sum.sum}</span><span className="d">/ {MAX_TOTAL}</span></div>
            <div className="summary__grade"><span className="label">Grade</span><span className="grade-chip">{sum.scored ? sum.pct + '% · ' + sum.grade : '—'}</span></div>
            <div className="summary__progress"><span className="label">{sum.scored} of {sum.total} rated</span><div className="dots">{RUBRIC.map((c) => (<span key={c.id} className={'dot' + (typeof rec[c.id] === 'number' ? ' is-on' : '')}></span>))}</div></div>
          </div>
          <div className="footer__actions">
            <button className="btn" onClick={() => setReportOpen(true)}>Export report</button>
            <button className="btn btn--primary" onClick={nextGroup}>Save &amp; next group →</button>
          </div>
        </footer>
      )}

      {managerOpen && (<GroupManager groups={groups} records={records} actions={actions} onClose={() => setManagerOpen(false)} />)}
      {reportOpen && group && (<Report group={group} record={rec} date={date} onClose={() => setReportOpen(false)} />)}
      {tweaksPanel(t, setTweak)}
    </div>
  );
}

function tweaksPanel(t, setTweak) {
  return (
    <TweaksPanel>
      <TweakSection label="Scorecard layout" />
      <TweakRadio label="Score input" value={t.scorecardLayout} options={['segmented', 'slider']} onChange={(v) => setTweak('scorecardLayout', v)} />
      <TweakToggle label="Show scale labels" value={t.showAnchors} onChange={(v) => setTweak('showAnchors', v)} />
      <TweakSection label="Theme" />
      <TweakColor label="Accent" value={t.accent} options={['#2f6f4f', '#3a5fcc', '#c1632a', '#7a3f9e', '#1a1a1a']} onChange={(v) => setTweak('accent', v)} />
    </TweaksPanel>
  );
}

function hexToRgb(h) { const m = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16)); }
function rgbToHex(r, g, b) { return '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join(''); }
function mix(a, b, amt) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A[0] + (B[0] - A[0]) * amt, A[1] + (B[1] - A[1]) * amt, A[2] + (B[2] - A[2]) * amt); }
function shade(a, amt) { const A = hexToRgb(a), f = 1 + amt; return rgbToHex(A[0] * f, A[1] * f, A[2] * f); }

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
