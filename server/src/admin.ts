/**
 * The admin page: sign in, then manage verifications (blue ticks), applications, companies to email and job sources.
 * It holds no data itself: it loads /api/admin/*, which the server only answers to a signed-in admin (cookie), to
 * ADMIN_TOKEN, or, when neither is configured, to this computer. Names, links and notes come from users and other
 * websites, so the script only ever writes them with textContent, never as HTML, and only makes links out of
 * https:// addresses. The script is a separate file because the server's security policy (helmet) forbids inline scripts.
 */

export const ADMIN_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Jinder Jobs admin</title>
<style>
  :root { color-scheme: dark; --bg:#0b0b0d; --card:#141417; --line:#26262d; --text:#f2f2f5; --dim:#a1a1ab; --red:#e5383b; --ok:#3ecf8e; --blue:#1d9bf0; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:14px/1.45 system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
  main { max-width:1180px; margin:0 auto; padding:24px 16px 60px; }
  h1 { font-size:20px; margin:0; } h2 { font-size:15px; margin:24px 0 10px; color:var(--dim); font-weight:600; }
  .top { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
  .sub { color:var(--dim); font-size:12px; }
  .tabs { display:flex; gap:6px; margin:16px 0; flex-wrap:wrap; }
  .tab { background:var(--card); border:1px solid var(--line); color:var(--dim); border-radius:999px; padding:7px 14px; cursor:pointer; font-size:13px; }
  .tab.on { color:#fff; background:var(--red); border-color:var(--red); }
  .badge { display:inline-block; min-width:18px; padding:0 6px; margin-left:6px; border-radius:999px; background:#fff; color:#111; font-size:11px; font-weight:700; text-align:center; }
  .wrap { overflow-x:auto; border:1px solid var(--line); border-radius:10px; background:var(--card); }
  table { border-collapse:collapse; width:100%; min-width:760px; }
  th, td { text-align:left; padding:9px 12px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { color:var(--dim); font-weight:600; font-size:12px; white-space:nowrap; }
  tr:last-child td { border-bottom:0; }
  a { color:#ff7b7e; text-decoration:none; } a:hover { text-decoration:underline; }
  input, select { background:#0b0b0d; border:1px solid var(--line); color:var(--text); border-radius:6px; padding:6px 9px; font:inherit; }
  input[type=email] { width:200px; }
  button { background:var(--red); color:#fff; border:0; border-radius:6px; padding:6px 11px; cursor:pointer; font-size:12px; }
  button.ghost { background:transparent; border:1px solid var(--line); color:var(--text); }
  button.blue { background:var(--blue); }
  button:disabled { opacity:.5; cursor:default; }
  .tag { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; border:1px solid var(--line); color:var(--dim); }
  .tag.ok { color:var(--ok); border-color:#1f5c42; } .tag.warn { color:#f0b429; border-color:#5c4a14; } .tag.blue { color:var(--blue); border-color:#174f78; } .tag.bad { color:#ff7b7e; border-color:#5c2326; }
  .empty { color:var(--dim); padding:18px 12px; }
  .row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .cards { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:10px; }
  .stat { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px; }
  .stat b { display:block; font-size:26px; } .stat span { color:var(--dim); font-size:12px; }
  .note { max-width:360px; white-space:pre-wrap; word-break:break-word; }
  .kv { color:var(--dim); font-size:12px; } .kv b { color:var(--text); font-weight:600; }
  .login { max-width:340px; margin:12vh auto 0; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:22px; }
  .login label { display:block; margin:10px 0 4px; color:var(--dim); font-size:12px; } .login input { width:100%; }
  .err { color:#ff7b7e; font-size:12px; min-height:16px; margin-top:8px; }
  [hidden] { display:none !important; }
</style>
</head>
<body>
<div id="login" class="login" hidden>
  <h1>Admin sign in</h1>
  <div class="sub">Jinder Jobs</div>
  <label for="em">Email</label><input id="em" type="email" autocomplete="username">
  <label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password">
  <div id="lerr" class="err"></div>
  <button id="go" style="width:100%;margin-top:6px;padding:9px">Sign in</button>
</div>
<main id="app" hidden>
  <div class="top">
    <div><h1>Jinder Jobs admin</h1><div class="sub"><span id="updated">not loaded yet</span></div></div>
    <button id="out" class="ghost">Sign out</button>
  </div>
  <div id="tabs" class="tabs"></div>
  <section id="p-overview"></section>
  <section id="p-verify" hidden></section>
  <section id="p-apps" hidden></section>
  <section id="p-companies" hidden></section>
  <section id="p-jobs" hidden></section>
  <section id="p-notify" hidden></section>
</main>
<script src="/admin.js"></script>
</body>
</html>
`;

export const ADMIN_JS = `(function () {
  'use strict';
  var token = sessionStorage.getItem('adminToken') || '';
  var mode = 'local';
  var tab = 'overview';
  var vfilter = 'pending';
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function td(child) { var c = document.createElement('td'); if (typeof child === 'string') c.textContent = child; else if (child) c.appendChild(child); return c; }
  function when(ms) { return ms ? new Date(ms).toLocaleString() : ''; }
  function link(href, text) {
    if (!/^https:\\/\\//i.test(href || '')) return el('span', text || href || '');
    var a = el('a', text || href); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  }
  function tag(text, cls) { return el('span', text, 'tag ' + (cls || '')); }
  function api(path, init) {
    init = init || {};
    init.credentials = 'same-origin';
    init.headers = Object.assign({ 'Content-Type': 'application/json' }, init.headers || {}, token ? { Authorization: 'Bearer ' + token } : {});
    return fetch(path, init).then(function (r) {
      if (r.status === 401) { var e = new Error('unauthorized'); return r.json().catch(function () { return {}; }).then(function (b) { e.mode = b.mode; throw e; }); }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function post(path, body) { return api(path, { method: 'POST', body: JSON.stringify(body || {}) }); }
  function table(heads, rows, emptyText) {
    var wrap = el('div', null, 'wrap'), t = el('table'), h = el('thead'), hr = el('tr');
    heads.forEach(function (x) { hr.appendChild(el('th', x)); }); h.appendChild(hr); t.appendChild(h);
    var b = el('tbody');
    if (!rows.length) { var r = el('tr'), c = el('td', emptyText, 'empty'); c.colSpan = heads.length; r.appendChild(c); b.appendChild(r); }
    rows.forEach(function (cells) { var r = el('tr'); cells.forEach(function (c) { r.appendChild(td(c)); }); b.appendChild(r); });
    t.appendChild(b); wrap.appendChild(t); return wrap;
  }
  function clear(node) { node.textContent = ''; return node; }

  /* ---- sign in ---- */
  function showLogin(msg) { $('app').hidden = true; $('login').hidden = false; $('lerr').textContent = msg || ''; }
  function showApp() { $('login').hidden = true; $('app').hidden = false; }
  $('go').onclick = function () {
    $('lerr').textContent = '';
    post('/api/admin/login', { email: $('em').value, password: $('pw').value })
      .then(function () { $('pw').value = ''; boot(); })
      .catch(function () { $('lerr').textContent = 'Wrong email or password.'; });
  };
  $('pw').onkeydown = function (e) { if (e.key === 'Enter') $('go').onclick(); };
  $('out').onclick = function () { sessionStorage.removeItem('adminToken'); token = ''; post('/api/admin/logout').catch(function () {}).then(function () { showLogin(''); }); };

  /* ---- tabs ---- */
  var TABS = [['overview', 'Overview'], ['verify', 'Verifications'], ['apps', 'Applications'], ['companies', 'Companies'], ['jobs', 'Job sources'], ['notify', 'Notifications']];
  var pending = 0;
  function drawTabs() {
    var box = clear($('tabs'));
    TABS.forEach(function (t) {
      var b = el('button', t[1], 'tab' + (tab === t[0] ? ' on' : ''));
      if (t[0] === 'verify' && pending) b.appendChild(el('span', String(pending), 'badge'));
      b.onclick = function () { tab = t[0]; drawTabs(); load(); };
      box.appendChild(b);
    });
    TABS.forEach(function (t) { $('p-' + t[0]).hidden = tab !== t[0]; });
  }

  /* ---- overview ---- */
  function stat(n, label, go) { var s = el('div', null, 'stat'); s.appendChild(el('b', String(n))); s.appendChild(el('span', label)); if (go) { s.style.cursor = 'pointer'; s.onclick = function () { tab = go; drawTabs(); load(); }; } return s; }
  function drawOverview(o) {
    var box = clear($('p-overview'));
    var cards = el('div', null, 'cards');
    if (o.db) {
      cards.appendChild(stat(o.applications.total, 'applications saved', 'apps'));
      cards.appendChild(stat(o.applications.super, 'super applies', 'apps'));
      cards.appendChild(stat(o.applications.last7days, 'applications, last 7 days', 'apps'));
      cards.appendChild(stat(o.verifications.pending, 'waiting for your verification', 'verify'));
      cards.appendChild(stat(o.verifications.verified, 'blue ticks given', 'verify'));
    }
    cards.appendChild(stat(o.jobs.total, 'real jobs in the app', 'jobs'));
    cards.appendChild(stat(o.jobs.sources.length, 'job sources on', 'jobs'));
    box.appendChild(cards);
    if (!o.db) box.appendChild(el('div', 'Postgres is not connected (set DATABASE_URL on the server), so applications and verifications are not being saved.', 'empty'));
    var cats = Object.keys(o.jobs.byCategory).sort(function (a, b) { return o.jobs.byCategory[b] - o.jobs.byCategory[a]; });
    box.appendChild(el('h2', 'Real jobs by category'));
    box.appendChild(table(['Category', 'Jobs'], cats.map(function (c) { return [c, String(o.jobs.byCategory[c])]; }), 'No jobs loaded yet.'));
  }

  /* ---- verifications ---- */
  function summary(p) {
    var box = el('div', null, 'kv');
    var keys = ['category', 'city', 'country', 'experience', 'skills', 'bio', 'about', 'industry'];
    var any = false;
    keys.forEach(function (k) {
      if (p && p[k] != null && p[k] !== '' && !(Array.isArray(p[k]) && !p[k].length)) {
        any = true; var line = el('div'); line.appendChild(el('b', k + ': ')); line.appendChild(document.createTextNode(Array.isArray(p[k]) ? p[k].join(', ') : String(p[k]).slice(0, 200))); box.appendChild(line);
      }
    });
    if (!any) box.textContent = 'no profile details sent';
    return box;
  }
  function decide(id, status, reason) { return post('/api/admin/verifications/decision', { userId: id, status: status, reason: reason }).then(load); }
  function drawVerify(d) {
    var box = clear($('p-verify'));
    var bar = el('div', null, 'row');
    var sel = el('select'); [['pending', 'Waiting for review'], ['verified', 'Verified'], ['rejected', 'Rejected'], ['', 'All']].forEach(function (o) { var op = el('option', o[1]); op.value = o[0]; if (o[0] === vfilter) op.selected = true; sel.appendChild(op); });
    sel.onchange = function () { vfilter = sel.value; load(); };
    bar.appendChild(el('span', 'Show: ', 'sub')); bar.appendChild(sel); box.appendChild(bar);
    box.appendChild(el('div', 'Open the LinkedIn link, check it is really the person (name, photo, role), then press Verify. Verified people get a blue tick on their profile in the app.', 'sub'));
    var rows = d.verifications.map(function (v) {
      var act = el('div', null, 'row');
      if (v.status !== 'verified') { var ok = el('button', 'Verify', 'blue'); ok.onclick = function () { decide(v.user_id, 'verified'); }; act.appendChild(ok); }
      if (v.status !== 'rejected') { var no = el('button', 'Reject', 'ghost'); no.onclick = function () { var why = prompt('Reason to show the user (optional):') ; if (why !== null) decide(v.user_id, 'rejected', why); }; act.appendChild(no); }
      if (v.status === 'verified') { var rv = el('button', 'Remove tick', 'ghost'); rv.onclick = function () { if (confirm('Remove the blue tick?')) decide(v.user_id, 'pending'); }; act.appendChild(rv); }
      var who = el('div'); who.appendChild(el('div', v.name)); who.appendChild(el('div', v.email, 'sub')); who.appendChild(tag(v.role));
      var li = el('div'); li.appendChild(link(v.linkedin, v.linkedin)); if (v.extra) li.appendChild(el('div', v.extra, 'sub note'));
      var st = v.status === 'verified' ? tag('verified', 'blue') : v.status === 'rejected' ? tag('rejected', 'bad') : tag('pending', 'warn');
      var stc = el('div'); stc.appendChild(st); if (v.reason) stc.appendChild(el('div', v.reason, 'sub'));
      return [who, li, summary(v.profile), stc, when(Date.parse(v.submitted_at)), act];
    });
    box.appendChild(table(['Person', 'LinkedIn', 'Profile they sent', 'Status', 'Sent', 'Actions'], rows, 'Nothing here.'));
  }

  /* ---- applications ---- */
  function drawApps(d) {
    var box = clear($('p-apps'));
    var bar = el('div', null, 'row'); bar.appendChild(el('span', d.applications.length + ' shown (newest first)', 'sub'));
    var csv = el('a', 'Download CSV'); csv.href = '/api/admin/db/applications.csv'; bar.appendChild(csv); box.appendChild(bar);
    var rows = d.applications.map(function (a) {
      var job = el('div'); job.appendChild(el('div', a.job_title)); job.appendChild(el('div', a.company, 'sub'));
      var src = a.source ? link(a.source_url, a.source) : el('span', 'in-app job', 'sub');
      var who = el('div'); who.appendChild(el('div', a.candidate_name)); who.appendChild(el('div', a.candidate_email, 'sub'));
      return [who, job, a.kind === 'super' ? tag('super apply', 'warn') : tag('apply'), el('div', a.note || '', 'note'), src, when(Date.parse(a.applied_at))];
    });
    box.appendChild(table(['Candidate', 'Job', 'Type', 'Why the best fit', 'Source', 'Applied at'], rows, 'No applications saved yet.'));
  }

  /* ---- companies to email (outside jobs) ---- */
  function emailedCell(c) {
    var wrap = el('div');
    if (c.optedOut) { wrap.appendChild(tag('opted out', 'warn')); return wrap; }
    var last = c.emails && c.emails.length ? c.emails[c.emails.length - 1] : null;
    if (last) { wrap.appendChild(tag('emailed', 'ok')); wrap.appendChild(el('div', when(last.at) + (last.how === 'manual' ? ' (marked by you)' : ''), 'sub')); }
    else wrap.appendChild(tag(c.email ? 'not emailed yet' : 'no company email'));
    return wrap;
  }
  function drawCompanies(data) {
    var box = clear($('p-companies'));
    box.appendChild(el('div', 'Companies that outside-job applicants showed interest in. Add their email to let the daily run write to them.', 'sub'));
    var rows = data.companies.map(function (c) {
      var input = el('input'); input.type = 'email'; input.placeholder = 'hr@company.com'; input.value = c.email || ''; input.setAttribute('aria-label', 'Company email for ' + c.name);
      var save = el('button', 'Save', 'ghost'); save.onclick = function () { post('/api/admin/companies/email', { key: c.key, email: input.value.trim() }).then(load).catch(function () { alert('That does not look like an email address.'); }); };
      var f = el('div', null, 'row'); f.appendChild(input); f.appendChild(save);
      var mark = el('button', 'Mark as Emailed'); mark.onclick = function () { post('/api/admin/companies/mark-emailed', { key: c.key }).then(load); };
      var opt = el('button', c.optedOut ? 'Allow emails' : 'Opt out', 'ghost'); opt.onclick = function () { post('/api/admin/companies/opt-out', { key: c.key, optedOut: !c.optedOut }).then(load); };
      var acts = el('div', null, 'row'); acts.appendChild(mark); acts.appendChild(opt);
      return [c.name, String(c.applications), f, emailedCell(c), acts];
    });
    box.appendChild(table(['Company', 'Interested', 'Company email', 'Emailed', 'Actions'], rows, 'No companies yet.'));
  }

  /* ---- job sources ---- */
  function drawJobs(o) {
    var box = clear($('p-jobs'));
    var bar = el('div', null, 'row');
    var b = el('button', 'Refresh all sources now'); b.onclick = function () { b.disabled = true; b.textContent = 'Refreshing…'; post('/api/admin/jobs/refresh').then(load).catch(function () { b.textContent = 'Failed'; }); };
    bar.appendChild(b); bar.appendChild(el('span', 'Jobs are copied from these sources a few times a day. Sources that need a key only appear once the key is set on the server.', 'sub')); box.appendChild(bar);
    box.appendChild(table(['Source', 'Jobs held', 'Last refreshed', 'Status'], o.jobs.sources.map(function (s) {
      return [link(s.homepage, s.name), String(s.count), when(s.fetchedAt), s.error ? tag('error: ' + s.error, 'bad') : s.count ? tag('ok', 'ok') : tag('empty', 'warn')];
    }), 'No job sources are switched on.'));
  }

  /* ---- notifications ---- */
  var AUD = [['all', 'Everyone'], ['candidates', 'Job seekers'], ['companies', 'Companies'], ['verified', 'Verified (blue tick) only']];
  function drawNotify(d) {
    var box = clear($('p-notify'));
    box.appendChild(el('div', 'Send a push notification to phones that have the app and have allowed notifications. Keep it short and useful: people can switch notifications off.', 'sub'));
    var form = el('div', null, 'wrap'); form.style.padding = '16px'; form.style.marginTop = '12px'; form.style.maxWidth = '560px';
    var t = el('input'); t.placeholder = 'Title (max 60)'; t.maxLength = 60; t.style.width = '100%'; t.setAttribute('aria-label', 'Title');
    var b = el('textarea'); b.placeholder = 'Message (max 240)'; b.maxLength = 240; b.rows = 3; b.style.cssText = 'width:100%;margin-top:8px;background:#0b0b0d;border:1px solid var(--line);color:var(--text);border-radius:6px;padding:8px;font:inherit'; b.setAttribute('aria-label', 'Message');
    var sel = el('select'); sel.style.marginTop = '8px';
    AUD.forEach(function (a) { var o = el('option', a[1] + ' (' + (d.counts[a[0]] || 0) + ' devices)'); o.value = a[0]; sel.appendChild(o); });
    var send = el('button', 'Send notification'); send.style.marginTop = '12px'; send.disabled = !d.canSend;
    var msg = el('div', d.canSend ? '' : 'Sending is not set up on the server.', 'sub'); msg.style.marginTop = '8px';
    send.onclick = function () {
      if (!t.value.trim() || !b.value.trim()) { msg.textContent = 'Write a title and a message.'; return; }
      var n = d.counts[sel.value] || 0;
      if (!confirm('Send to ' + n + ' device(s)? This cannot be undone.')) return;
      send.disabled = true; msg.textContent = 'Sending…';
      post('/api/admin/notifications/send', { title: t.value, body: b.value, audience: sel.value })
        .then(function (r) { msg.textContent = 'Sent to ' + r.delivered + ' of ' + r.devices + ' devices' + (r.failed ? ' (' + r.failed + ' failed)' : '') + '.'; t.value = ''; b.value = ''; return load(); })
        .catch(function () { msg.textContent = 'Could not send.'; })
        .then(function () { send.disabled = !d.canSend; });
    };
    [t, b, sel, send, msg].forEach(function (x) { form.appendChild(x); });
    box.appendChild(form);
    box.appendChild(el('h2', 'Sent so far'));
    box.appendChild(table(['When', 'Title', 'Message', 'To', 'Delivered'], d.history.map(function (h) {
      return [when(Date.parse(h.created_at)), h.title, el('div', h.body, 'note'), h.audience, h.delivered + ' / ' + h.devices];
    }), 'Nothing sent yet.'));
  }

  /* ---- loading ---- */
  function load() {
    return api('/api/admin/overview').then(function (o) {
      pending = o.db ? o.verifications.pending : 0; drawTabs();
      $('updated').textContent = 'updated ' + new Date().toLocaleTimeString();
      if (tab === 'overview') drawOverview(o);
      if (tab === 'jobs') drawJobs(o);
      if (tab === 'verify') return api('/api/admin/verifications' + (vfilter ? '?status=' + vfilter : '')).then(drawVerify).catch(function () { clear($('p-verify')).appendChild(el('div', 'Verification needs Postgres (DATABASE_URL).', 'empty')); });
      if (tab === 'apps') return (o.db ? api('/api/admin/db/applications') : Promise.reject()).then(drawApps).catch(function () { clear($('p-apps')).appendChild(el('div', 'Applications are saved in Postgres (set DATABASE_URL on the server).', 'empty')); });
      if (tab === 'notify') return api('/api/admin/notifications').then(drawNotify).catch(function () { clear($('p-notify')).appendChild(el('div', 'Notifications need Postgres (DATABASE_URL).', 'empty')); });
      if (tab === 'companies') return api('/api/admin/applications').then(drawCompanies).catch(function () { clear($('p-companies')).appendChild(el('div', 'Not available.', 'empty')); });
    }).catch(function (e) {
      if (e.message === 'unauthorized') { mode = e.mode || mode; return needAuth(); }
      $('updated').textContent = 'could not load (' + e.message + ')';
    });
  }
  function needAuth() {
    if (mode === 'credentials') return showLogin('');
    if (mode === 'token') { token = prompt('Admin token:') || ''; sessionStorage.setItem('adminToken', token); if (token) return load(); }
    $('updated').textContent = 'not allowed';
  }
  function boot() { showApp(); drawTabs(); load(); }
  boot();
  setInterval(function () { var a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA')) return; if (!$('app').hidden) load(); }, 30000);
})();
`;
