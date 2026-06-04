/* group-admin.jsx — instructor group manager + student key-gated form */
const { useState: useStateGA } = React;

/* ---------- Copyable key pill ---------- */
function KeyPill({ value, onRegenerate }) {
  const [copied, setCopied] = useStateGA(false);
  function copy() {
    try {
      navigator.clipboard.writeText(value);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = value; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) {}
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }
  return (
    <div className="keypill">
      <code className="keypill__code">{value}</code>
      <button className="keypill__btn" onClick={copy} title="Copy key">{copied ? '✓ Copied' : 'Copy'}</button>
      {onRegenerate && (
        <button className="keypill__btn" onClick={onRegenerate} title="Generate a new key">↻</button>
      )}
    </div>
  );
}

/* ---------- One group accordion ---------- */
function GroupCard({ group, open, onToggle, actions, scored }) {
  const named = group.members.filter((m) => m.name && m.name.trim()).length;
  return (
    <div className={'gcard' + (open ? ' is-open' : '')}>
      <button className="gcard__head" onClick={onToggle}>
        <span className="gcard__chev">{open ? '▾' : '▸'}</span>
        <span className="gcard__num">{groupLabel(group)}</span>
        <span className="gcard__topic">{group.topic || 'Untitled topic'}</span>
        <span className="gcard__count">{group.members.length} member{group.members.length === 1 ? '' : 's'} · {named} named</span>
      </button>

      {open && (
        <div className="gcard__body">
          <label className="field">
            <span className="field__label">Presentation topic</span>
            <input
              className="field__input"
              value={group.topic}
              placeholder="e.g. Microplastics in Freshwater Systems"
              onChange={(e) => actions.updateGroup(group.id, { topic: e.target.value })}
            />
          </label>

          <div className="members">
            <div className="members__label">Members &amp; access keys</div>
            {group.members.map((m, i) => (
              <div className="memrow" key={m.id}>
                <span className="memrow__n">{i + 1}</span>
                <input
                  className="field__input memrow__name"
                  value={m.name}
                  placeholder="Member name"
                  onChange={(e) => actions.updateMember(group.id, m.id, { name: e.target.value })}
                />
                <KeyPill value={m.key} onRegenerate={() => actions.regenKey(group.id, m.id)} />
                <button className="memrow__del" title="Remove member" onClick={() => actions.removeMember(group.id, m.id)}>✕</button>
              </div>
            ))}
            <button className="addbtn" onClick={() => actions.addMember(group.id)}>+ Add member</button>
          </div>

          <div className="gcard__foot">
            <span className="gcard__hint">Each member signs in with their own 4-word key and sees only this group.</span>
            <button className="linkbtn linkbtn--danger" onClick={() => actions.removeGroup(group.id)} disabled={scored}>
              {scored ? 'Scored — clear score to delete' : 'Delete group'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Manage groups modal ---------- */
function GroupManager({ groups, records, actions, onClose }) {
  const [openId, setOpenId] = useStateGA(groups.length ? groups[0].id : null);
  return (
    <div className="manager-overlay" onClick={onClose}>
      <div className="manager" onClick={(e) => e.stopPropagation()}>
        <div className="manager__head">
          <div>
            <h2>Manage groups</h2>
            <p>Add groups, fill in members, and share each member's access key.</p>
          </div>
          <button className="btn" onClick={onClose}>Done</button>
        </div>

        <div className="manager__list">
          {groups.map((g) => (
            <GroupCard
              key={g.id}
              group={g}
              open={openId === g.id}
              onToggle={() => setOpenId(openId === g.id ? null : g.id)}
              actions={actions}
              scored={summarize(records[g.id]).scored > 0}
            />
          ))}
          {groups.length === 0 && <div className="manager__empty">No groups yet — add your first below.</div>}
        </div>

        <button className="addgroup" onClick={() => { const id = actions.addGroup(); setOpenId(id); }}>
          + Add group
        </button>
      </div>
    </div>
  );
}

/* ---------- Student: key gate ---------- */
function StudentGate({ onUnlock, onBack }) {
  const [val, setVal] = useStateGA('');
  const [err, setErr] = useStateGA('');
  function submit(e) {
    e.preventDefault();
    Promise.resolve(onUnlock(val)).then((ok) => {
      if (!ok) setErr('That key doesn’t match any student. Check the four words and try again.');
    });
  }
  return (
    <div className="gate">
      <div className="gate__card">
        <div className="brand brand--center">
          <div className="brand__mark">P</div>
          <div className="brand__name">Presentation Scorer</div>
        </div>
        <h1 className="gate__title">Enter your access key</h1>
        <p className="gate__sub">Type the four words your instructor gave you. You’ll only see your own group.</p>
        <form onSubmit={submit}>
          <input
            className="gate__input"
            value={val}
            placeholder="four words like  reed pine dune wren"
            onChange={(e) => { setVal(e.target.value); setErr(''); }}
            autoFocus
          />
          {err && <div className="gate__err">{err}</div>}
          <button className="btn btn--primary gate__btn" type="submit">Unlock my group</button>
        </form>
        {onBack && <button className="gate__back" onClick={onBack}>← Back</button>}
      </div>
    </div>
  );
}

/* ---------- Student: own-group form ---------- */
function StudentForm({ group, member, actions, onSignOut, results }) {
  const sum = results && results.summary;
  const rubric = (results && results.rubric) || (typeof RUBRIC !== 'undefined' ? RUBRIC : []);
  const record = (results && results.record) || {};
  return (
    <div className="student-app">
      <header className="student-top">
        <div className="brand">
          <div className="brand__mark">P</div>
          <div>
            <div className="brand__name">Presentation Scorer</div>
            <div className="brand__sub">{COURSE}</div>
          </div>
        </div>
        <button className="btn" onClick={onSignOut}>Sign out</button>
      </header>

      <div className="student-body">
        <div className="student-card">
          <div className="student-card__id">
            <span className="student-card__group">{groupLabel(group)}</span>
            <span className="student-card__welcome">Signed in as <b>{member.name || 'unnamed member'}</b></span>
          </div>

          <p className="student-card__intro">
            Fill in your group’s details below. Your instructor will use this when scoring your presentation.
          </p>

          <label className="field">
            <span className="field__label">Presentation topic</span>
            <input
              className="field__input"
              value={group.topic}
              placeholder="What is your group presenting on?"
              onChange={(e) => actions.updateGroup(group.id, { topic: e.target.value })}
            />
          </label>

          <div className="members">
            <div className="members__label">Group members</div>
            {group.members.map((m, i) => (
              <div className="memrow memrow--student" key={m.id}>
                <span className="memrow__n">{i + 1}</span>
                <input
                  className={'field__input memrow__name' + (m.id === member.id ? ' is-you' : '')}
                  value={m.name}
                  placeholder="Member name"
                  onChange={(e) => actions.updateMember(group.id, m.id, { name: e.target.value })}
                />
                {m.id === member.id ? <span className="you-tag">you</span> : <span className="you-tag you-tag--ghost"></span>}
                <button className="memrow__del" title="Remove member" onClick={() => actions.removeMember(group.id, m.id)}>✕</button>
              </div>
            ))}
            <button className="addbtn" onClick={() => actions.addMember(group.id)}>+ Add a member</button>
          </div>

          <div className="yourkey">
            <span className="yourkey__label">Your access key</span>
            <code className="yourkey__code">{member.key}</code>
            <span className="yourkey__hint">Keep this private — it’s how you get back into your group.</span>
          </div>
        </div>

        <div className="student-card sresult">
          <div className="sresult__head">
            <h2 className="sresult__title">Your evaluation</h2>
            {sum && sum.released ? (
              <div className="sresult__score">
                <span className="sresult__pct">{sum.pct}%</span>
                <span className="sresult__grade">{sum.grade}</span>
                <span className="sresult__raw">{sum.sum} / {sum.maxTotal} pts</span>
              </div>
            ) : null}
          </div>

          {!sum || !sum.released ? (
            <p className="sresult__empty">Your instructor hasn’t scored your presentation yet. This page updates on its own as soon as they do.</p>
          ) : (
            <div className="sresult__body">
              {rubric.map((c) => {
                const v = record[c.id];
                const note = record.notes && record.notes[c.id];
                return (
                  <div className="srow" key={c.id}>
                    <div className="srow__name">{c.name}</div>
                    <div className="srow__score">{typeof v === 'number' ? v : '–'}<small> /{c.max}</small></div>
                    <div className="srow__bar-wrap"><div className="srow__bar"><i style={{ width: (typeof v === 'number' ? (v / c.max) * 100 : 0) + '%' }}></i></div></div>
                    {note ? <div className="srow__note">“{note}”</div> : null}
                  </div>
                );
              })}
              <div className="sresult__overall">
                <h4>Instructor feedback</h4>
                {record.overall ? <p>{record.overall}</p> : <p className="empty">No written feedback yet.</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Landing: choose your entrance ---------- */
function Landing({ onChoose }) {
  return (
    <div className="landing">
      <div className="landing__inner">
        <div className="brand brand--center landing__brand">
          <div className="brand__mark">P</div>
          <div className="brand__name">Presentation Scorer</div>
        </div>
        <h1 className="landing__title">Final Project Presentations</h1>
        <p className="landing__sub">{COURSE}</p>

        <div className="landing__cards">
          <button className="entrycard" onClick={() => onChoose('student')}>
            <div className="entrycard__tag">For students</div>
            <div className="entrycard__title">I’m a student</div>
            <p className="entrycard__desc">Enter your 4-word access key to fill in your group’s name and topic. You’ll only see your own group.</p>
            <span className="entrycard__go">Enter access key →</span>
          </button>

          <button className="entrycard entrycard--alt" onClick={() => onChoose('instructor')}>
            <div className="entrycard__tag">For the instructor</div>
            <div className="entrycard__title">I’m the instructor</div>
            <p className="entrycard__desc">Sign in to manage groups, share access keys, and score every group’s presentation.</p>
            <span className="entrycard__go">Instructor sign-in →</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Instructor sign-in gate ---------- */
function InstructorGate({ onUnlock, onBack }) {
  const [val, setVal] = useStateGA('');
  const [err, setErr] = useStateGA('');
  function submit(e) {
    e.preventDefault();
    Promise.resolve(onUnlock(val)).then((ok) => {
      if (!ok) setErr('That instructor code isn’t right. Check the four words and try again.');
    });
  }
  return (
    <div className="gate">
      <div className="gate__card">
        <div className="brand brand--center">
          <div className="brand__mark">P</div>
          <div className="brand__name">Instructor sign-in</div>
        </div>
        <h1 className="gate__title">Enter your instructor code</h1>
        <p className="gate__sub">This keeps scoring and student data instructor-only.</p>
        <form onSubmit={submit}>
          <input
            className="gate__input"
            value={val}
            placeholder="instructor code"
            onChange={(e) => { setVal(e.target.value); setErr(''); }}
            autoFocus
          />
          {err && <div className="gate__err">{err}</div>}
          <button className="btn btn--primary gate__btn" type="submit">Sign in</button>
        </form>
        <button className="gate__back" onClick={onBack}>← Back</button>
      </div>
    </div>
  );
}

Object.assign(window, { GroupManager, StudentGate, StudentForm, Landing, InstructorGate });
