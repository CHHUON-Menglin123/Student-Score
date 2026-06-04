/* api.js — tiny client for the Presentation Scorer backend.
 * Exposes window.API. Tokens are kept in memory + sessionStorage so a refresh
 * keeps you signed in until the tab closes. */
(function () {
  const TOK = {
    get instructor() { return sessionStorage.getItem('ps_tok_instructor') || null; },
    set instructor(v) { v ? sessionStorage.setItem('ps_tok_instructor', v) : sessionStorage.removeItem('ps_tok_instructor'); },
    get student() { return sessionStorage.getItem('ps_tok_student') || null; },
    set student(v) { v ? sessionStorage.setItem('ps_tok_student', v) : sessionStorage.removeItem('ps_tok_student'); },
  };

  async function req(method, url, token, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || ('Request failed (' + res.status + ')'));
    return data;
  }

  window.API = {
    tokens: TOK,

    async instructorLogin(code) {
      const { token } = await req('POST', '/api/instructor/login', null, { code });
      TOK.instructor = token;
      return token;
    },
    instructorState() { return req('GET', '/api/instructor/state', TOK.instructor); },
    saveInstructorState(state) { return req('PUT', '/api/instructor/state', TOK.instructor, state); },
    instructorLogout() { TOK.instructor = null; },

    async studentLogin(key) {
      const data = await req('POST', '/api/student/login', null, { key });
      TOK.student = data.token;
      return data; // { token, group, memberId, yourKey }
    },
    studentGroup() { return req('GET', '/api/student/group', TOK.student); },
    saveStudentGroup(payload) { return req('PUT', '/api/student/group', TOK.student, payload); },
    studentResults() { return req('GET', '/api/student/results', TOK.student); },
    studentLogout() { TOK.student = null; },
  };
})();
