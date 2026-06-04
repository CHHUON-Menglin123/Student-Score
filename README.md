# Presentation Scorer — backend + web app

A small, real backend that **stores presentation-scoring data on disk** and serves
the web app. Two sections share one dataset:

- **Instructor** signs in with a code → manages groups, hands out access keys, and
  scores every group. All changes are saved to the server.
- **Student** signs in with a private **4-word key** → can see and edit **only their
  own group** (topic + member names). The server enforces this — a student can never
  read another group's data, anyone's scores, or a teammate's key.

No external database is required: data is stored in `data.json`. (Swap in
Postgres/SQLite later by re-implementing `store.js` — the server only talks to that module.)

---

## Run it

You need **Node.js 18+** ([nodejs.org](https://nodejs.org)).

```bash
cd server
npm install        # one time — installs Express
npm start          # starts the server
```

Then open **http://localhost:3000**.

On first run the server seeds sample data and prints the **instructor code** in the
terminal (default: `gold sage reed pine`).

### Sample student keys (seed data)
| Group | Member | Key |
|------|--------|-----|
| 1 | Maya Okonkwo | `reed pine dune wren` |
| 1 | Daniel Reyes | `sage moss clay tide` |
| 2 | Priya Nair | `lark fern gale glen` |
| 2 | Liam Chen | `cove mist leaf kelp` |
| 2 | Aisha Rahman | `rock sand snow rain` |
| 3 | Sofia Alvarez | `jade opal teal lime` |
| 3 | Noah Bergström | `plum rose palm reef` |

When the instructor adds a member, the server generates a fresh 4-word key for them
(visible in **Manage groups** to copy and hand out).

---

## Configuration
Environment variables (optional):

- `PORT` — port to listen on (default `3000`).
- `INSTRUCTOR_CODE` — the instructor sign-in code (default `gold sage reed pine`).
  Set this before first run, e.g. `INSTRUCTOR_CODE="your secret code" npm start`.

To **reset all data** back to the sample seed, stop the server and delete
`server/data.json`, then start again.

---

## How it's wired

```
server/
  server.js          Express app: API routes + serves the web app
  store.js           on-disk data store (data.json) + access-control helpers
  data.json          created on first run — your live data (gitignored)
  package.json
  public/            the web app (served at /)
    index.html
    api.js           fetch client for the API (window.API)
    app.jsx          UI wired to the server (no localStorage)
    components.jsx   sidebar, scorecard, report
    group-admin.jsx  landing, gates, group manager
    styles.css
    data.js          rubric + grading constants (shared with UI)
    tweaks-panel.jsx
```

### API
```
POST /api/instructor/login        { code }            -> { token }
GET  /api/instructor/state        (Bearer token)      -> { groups, records, rubric }
PUT  /api/instructor/state        { groups, records } -> saved state

POST /api/student/login           { key }             -> { token, group, memberId, yourKey }
GET  /api/student/group           (Bearer token)      -> { group, memberId, yourKey }
PUT  /api/student/group           { topic, members }  -> updated (own group only)
GET  /api/student/results         (Bearer token)      -> { rubric, record, summary } (own group's scores)
```

**Live scores:** the student portal polls `/api/student/results` every few seconds, so
the moment the instructor scores a group, that group's students see their criterion
scores, total, grade, and written feedback appear automatically — no refresh. A
student only ever receives their **own** group's evaluation.

Auth uses opaque bearer tokens held in memory (a student token is bound to one
group on the server). Tokens reset when the server restarts — users just sign in
again. The frontend keeps its token in `sessionStorage` so a page refresh stays
signed in for that tab.

### Security model (the important part)
- **Students are scoped server-side.** A student token carries the `groupId`; every
  `/api/student/*` response is built from that group only, returns member **names**
  (not keys), and never includes scores. Editing is limited to the student's own
  group's topic and member names.
- **Keys** are simple 4-word phrases (low-sensitivity, classroom use) stored so the
  instructor can redistribute them. For higher security, hash them in `store.js`
  (`crypto.scrypt`) and match on hash — the lookup is isolated to `findByKey`.
- **Instructor** is trusted within the dataset. Replace the single `INSTRUCTOR_CODE`
  with per-instructor accounts (email + password hash, or SSO) for multi-instructor use.

---

## Deploying
This needs a host that runs a **Node process** (not static-file hosting), e.g.
Render, Railway, Fly.io, or a small VPS.

1. Push the `server/` folder to the host.
2. Set `INSTRUCTOR_CODE` (and `PORT` if required).
3. Run `npm install` then `npm start` (most hosts read these automatically).
4. Ensure `data.json` is on a **persistent disk** so data survives restarts/redeploys.

> Note on production builds: the app transforms JSX in the browser via Babel for
> zero-config simplicity. For production, precompile the `.jsx` with a real build
> step (Vite) and serve the bundle — behaviour is identical, just faster to load.
