/* components.jsx — scoring UI (selectors, criterion rows, sidebar, report) */
const { useState } = React;

/* ---------- Score selectors ---------- */
function SegSelector({ value, max, onChange }) {
  return (
    <div className="seg">
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          className={'seg__btn' + (value === n ? ' is-on' : '')}
          onClick={() => onChange(value === n ? null : n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

function SegScale({ max }) {
  const mid = Math.ceil(max / 2);
  return (
    <div className="seg__scale" style={{ maxWidth: (max / 10) * 100 + '%' }}>
      <span>1 · Poor</span>
      <span>{mid} · Fair</span>
      <span>{max} · Excellent</span>
    </div>
  );
}

function SliderSelector({ value, max, onChange }) {
  const v = value || 0;
  const fill = max > 1 ? ((v - 1) / (max - 1)) * 100 : 0;
  return (
    <div>
      <div className="slider-wrap">
        <input
          type="range" className="slider" min="1" max={max} step="1"
          value={v || 1}
          style={{ '--fill': (value ? fill : 0) + '%' }}
          onChange={(e) => onChange(parseInt(e.target.value, 10))}
        />
      </div>
      <div className="slider__ticks">
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (<span key={n}>{n}</span>))}
      </div>
    </div>
  );
}

/* ---------- Criterion row ---------- */
function CritRow({ crit, index, value, note, layout, showAnchors, onScore, onNote }) {
  const [showNote, setShowNote] = useState(!!note);
  const scored = typeof value === 'number';
  return (
    <div className={'crit' + (scored ? ' is-scored' : '')}>
      <div className="crit__head">
        <div>
          <div className="crit__index">{String(index + 1).padStart(2, '0')}</div>
          <div className="crit__title">{crit.name}</div>
          <div className="crit__desc">{crit.desc}</div>
        </div>
        <div className="crit__readout">
          <div className={'crit__num' + (scored ? '' : ' is-empty')}>
            {scored ? value : '–'}<small>/{crit.max}</small>
          </div>
          <div className="crit__anchor">{scored && showAnchors ? anchorFor(value, crit.max) : ''}</div>
        </div>
      </div>

      <div className="scorebar">
        {layout === 'slider' ? (
          <SliderSelector value={value} max={crit.max} onChange={onScore} />
        ) : (
          <React.Fragment>
            <SegSelector value={value} max={crit.max} onChange={onScore} />
            {showAnchors ? <SegScale max={crit.max} /> : null}
          </React.Fragment>
        )}
      </div>

      <div className="note">
        {showNote ? (
          <textarea
            placeholder={'Notes on ' + crit.name.toLowerCase() + '…'}
            value={note || ''}
            onChange={(e) => onNote(e.target.value)}
            autoFocus={!note}
          />
        ) : (
          <button className="note__toggle" onClick={() => setShowNote(true)}>+ Add a comment</button>
        )}
      </div>
    </div>
  );
}

/* ---------- Sidebar (instructor) ---------- */
function Sidebar({ onExit, active, onSelect, groups, records, onManage, saveStatus }) {
  const doneCount = groups.filter((g) => summarize(records[g.id]).complete).length;
  const saveText = saveStatus === 'saving' ? 'Saving…' : saveStatus === 'error' ? 'Save failed' : saveStatus === 'saved' ? 'All changes saved' : 'Instructor view';
  return (
    <aside className="sidebar">
      <div className="sidebar__head">
        <div className="brand">
          <div className="brand__mark">P</div>
          <div>
            <div className="brand__name">Presentation Scorer</div>
            <div className="brand__sub">Final Project Presentations</div>
          </div>
        </div>
        <div className="sidebar__signrow">
          <span className={'sidebar__role' + (saveStatus === 'error' ? ' is-error' : '')}>{saveText}</span>
          <button className="sidebar__signout" onClick={onExit}>Sign out</button>
        </div>
        <div className="sidebar__meta">
          <span>{COURSE}</span>
          <span><b>{doneCount}</b> / {groups.length} scored</span>
        </div>
      </div>

      <div className="roster">
        <div className="roster__head">
          <span className="roster__label">Groups</span>
          <button className="roster__manage" onClick={onManage}>Manage</button>
        </div>
        {groups.length === 0 && (
          <div className="roster__empty">No groups yet. Click <b>Manage</b> to add one.</div>
        )}
        {groups.map((g) => {
          const s = summarize(records[g.id]);
          let cls = 'chip-score is-empty', txt = '—';
          if (s.complete) { cls = 'chip-score'; txt = s.sum + '/' + MAX_TOTAL; }
          else if (s.scored > 0) { cls = 'chip-score is-partial'; txt = s.scored + '/' + s.total; }
          return (
            <button key={g.id} className={'student' + (active === g.id ? ' is-active' : '')} onClick={() => onSelect(g.id)}>
              <div className="student__name">{groupLabel(g)}</div>
              <div className="student__topic">{g.topic ? g.topic : memberNames(g)}</div>
              <div className="student__status"><span className={cls}>{txt}</span></div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

/* ---------- Report ---------- */
function Report({ group, record, date, onClose }) {
  const s = summarize(record);
  return (
    <div className="report-overlay" onClick={onClose}>
      <div className="report__close">
        <button className="btn" onClick={onClose}>Close</button>
        <button className="btn btn--primary" onClick={() => window.print()} style={{ marginLeft: 10 }}>Print / Save PDF</button>
      </div>
      <div className="report" onClick={(e) => e.stopPropagation()}>
        <div className="report__head">
          <div>
            <div className="report__brand">{COURSE} · Presentation Evaluation</div>
            <h1>{groupLabel(group)}</h1>
            <div className="report__topic"><em>“{group.topic || 'Untitled topic'}”</em></div>
            <div className="report__members">{memberNames(group)}</div>
          </div>
          <div className="report__bigscore">
            <div className="pct">{s.scored ? s.pct + '%' : '—'}</div>
            <div className="gr">{s.grade}</div>
            <div className="raw">{s.sum} / {MAX_TOTAL} pts</div>
          </div>
        </div>

        <div className="report__rows">
          {RUBRIC.map((c) => {
            const v = record && record[c.id];
            const note = record && record.notes && record.notes[c.id];
            return (
              <div className="rrow" key={c.id}>
                <div className="rrow__name">{c.name}</div>
                <div className="rrow__score">{typeof v === 'number' ? v : '–'}<small> /{c.max}</small></div>
                <div className="rrow__bar-wrap">
                  <div className="rrow__bar"><i style={{ width: (typeof v === 'number' ? (v / c.max) * 100 : 0) + '%' }}></i></div>
                </div>
                {note ? <div className="rrow__note">“{note}”</div> : null}
              </div>
            );
          })}
        </div>

        <div className="report__overall">
          <h4>Overall feedback</h4>
          {record && record.overall ? <p>{record.overall}</p> : <p className="empty">No overall feedback recorded.</p>}
        </div>

        <div className="report__sign">
          <span>Evaluated {date}</span>
          <span>Instructor signature ____________________</span>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { CritRow, Sidebar, Report });
