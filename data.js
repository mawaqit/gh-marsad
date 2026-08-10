/* MAWAQIT Eng Ops — deterministic mock dataset shaped like the GitHub REST API.
   Replace with live GH API calls in production (see README-handoff). */
(function () {
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const rnd = mulberry32(20260804);
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = a => a[Math.floor(rnd() * a.length)];
  function wpick(items, wf) { let t = 0; const ws = items.map(x => { t += wf(x); return t; }); const r = rnd() * t; for (let i = 0; i < ws.length; i++) if (r < ws[i]) return items[i]; return items[items.length - 1]; }

  const DAY = 86400000, HOUR = 3600000;
  const NOW = new Date(2026, 7, 4, 18, 0, 0).getTime(); // Aug 4 2026
  const SPAN = 130; // days of history

  // name, login, team, activity mult, night-owl, weekend, reviewer weight, sloppy-linkage
  const M = [
    ['Yassine Benali', 'ybenali', 'Mobile', 1.5, .04, .08, 1.7, .10],
    ['Amira Haddad', 'ahaddad', 'Mobile', 1.2, .05, .07, 1.0, .12],
    ['Karim Ziani', 'kziani', 'Mobile', 1.0, .06, .08, .8, .30],
    ['Sofiane Merah', 'smerah', 'Mobile', 0.9, .38, .18, .6, .22],
    ['Léa Fournier', 'lfournier', 'Mobile', 0.8, .03, .05, .7, .10],
    ['Mehdi Alaoui', 'malaoui', 'Mobile', 0.5, .05, .06, .4, .42],
    ['Nadia Cherif', 'ncherif', 'Backend', 1.4, .06, .10, 2.4, .06],
    ['Omar Kassem', 'okassem', 'Backend', 1.1, .07, .08, 1.1, .15],
    ['Julien Moreau', 'jmoreau', 'Backend', 1.0, .04, .06, 1.3, .12],
    ['Rania Belkacem', 'rbelkacem', 'Backend', 0.9, .05, .07, .8, .18],
    ['Tarek Sabri', 'tsabri', 'Backend', 0.7, .42, .30, .5, .28],
    ['Inès Dubois', 'idubois', 'Web', 1.2, .04, .06, 1.5, .08],
    ['Bilal Mansouri', 'bmansouri', 'Web', 1.0, .06, .09, .9, .20],
    ['Clara Nguyen', 'cnguyen', 'Web', 0.9, .05, .05, .8, .14],
    ['Hamza Toumi', 'htoumi', 'Web', 0.6, .08, .10, .5, .35],
    ['Adam Kaci', 'akaci', 'Infra', 1.1, .10, .14, 1.2, .12],
    ['Salma Rifai', 'srifai', 'Infra', 0.9, .07, .26, .8, .16],
    ['Pierre Lambert', 'plambert', 'Infra', 0.8, .05, .07, .9, .18],
    ['Dounia El Fassi', 'delfassi', 'QA', 0.9, .04, .06, .7, .15],
    ['Marc Petit', 'mpetit', 'QA', 0.7, .05, .08, .6, .25],
  ].map((r, i) => ({ i, name: r[0], login: r[1], team: r[2], mult: r[3], night: r[4], wknd: r[5], rev: r[6], sloppy: r[7], tz: i % 7 === 3 ? 'UTC+7' : i % 5 === 4 ? 'UTC+1' : 'UTC+2' }));

  const REPOS = [
    { name: 'mobile-app', team: 'Mobile', w: 34, numBase: 2140, ver: [3, 8] },
    { name: 'mawaqit-api', team: 'Backend', w: 22, numBase: 980, ver: [2, 14] },
    { name: 'mawaqit-web', team: 'Web', w: 16, numBase: 640, ver: [4, 2] },
    { name: 'admin-portal', team: 'Web', w: 10, numBase: 310, ver: [1, 9] },
    { name: 'prayer-engine', team: 'Backend', w: 8, numBase: 190, ver: [5, 1] },
    { name: 'infra', team: 'Infra', w: 6, numBase: 120, ver: [0, 22] },
    { name: 'e2e-tests', team: 'QA', w: 4, numBase: 85, ver: [1, 3] },
  ];

  const ACTIONS = ['Fix', 'Add', 'Refactor', 'Improve', 'Update', 'Remove', 'Migrate', 'Optimize', 'Handle', 'Support'];
  const SUBJ = {
    'mobile-app': ['adhan notification scheduling', 'qibla compass calibration', 'prayer times widget', 'mosque search geolocation', 'offline mode cache', 'iqama countdown screen', 'Ramadan calendar view', 'push token refresh', 'dark theme colors', 'onboarding flow', 'background sync worker', 'adhan audio player', 'iOS home screen widget', 'Android 15 notification channels', 'hijri date conversion', 'app startup time', 'mosque photos carousel', 'deep links from web', 'RTL localization', 'battery optimization prompt'],
    'mawaqit-api': ['prayer times endpoint caching', 'mosque search index', 'public API rate limiter', 'JWT refresh flow', 'mosque update webhooks', 'timezone resolution', 'database connection pool', 'iqama calculation service', 'API pagination', 'mosque import pipeline', 'announcement endpoints', 'backup job scheduling', 'nearby-mosques query'],
    'mawaqit-web': ['mosque page SEO tags', 'prayer timetable embed', 'search results layout', 'service worker caching', 'landing page performance', 'cookie consent banner', 'RTL layout', 'mosque claim flow'],
    'admin-portal': ['mosque admin onboarding', 'announcement composer', 'timetable bulk upload', 'user role management', 'statistics dashboard', 'photo moderation queue'],
    'prayer-engine': ['high-latitude calculation', 'asr madhab option', 'DST transition handling', 'calculation method presets', 'iqama offset rules'],
    'infra': ['Kubernetes autoscaling', 'CDN cache rules', 'Grafana alerts', 'CI pipeline speed', 'Terraform modules', 'Postgres 17 upgrade'],
    'e2e-tests': ['mobile smoke tests', 'API contract tests', 'flaky test retries', 'screenshot diffing'],
  };
  const SYMPTOM = ['not updating', 'shows wrong time', 'crashes on launch', 'fails silently', 'regression after last release', 'slow on low-end devices', 'missing translation', 'broken in RTL', 'returns 500', 'inconsistent with website', 'drains battery', 'ignores user setting'];
  const QUESTIONS = ['How to add my mosque?', 'When will Jumua times be supported?', 'Can I export the timetable?', 'How to become a mosque admin?', 'Is there a public API?', 'Widget for Wear OS?', 'How are prayer times calculated?', 'Support for Shafi asr?'];
  const LABELS = ['bug', 'crash', 'feature', 'enhancement', 'question', 'docs', 'android', 'ios', 'api', 'ux', 'help wanted', 'duplicate', 'performance', 'translation'];
  const EXT = ['abdelfetah-dev', 'mosque-alfath', 'farid-92', 'sara-bkr', 'hassan-dev', 'imam-tech', 'ali-contrib', 'mounir-b'];

  function tsFor(m, ageDays) {
    let d = NOW - ageDays * DAY;
    const day = new Date(d).getDay();
    if ((day === 0 || day === 6) && rnd() > (m ? m.wknd * 2.6 : .15)) d -= 2 * DAY;
    let h;
    if (m && rnd() < m.night) h = pick([22, 23, 0, 1, 2]);
    else h = 9 + Math.floor(rnd() * 10);
    return new Date(d).setHours(h, ri(0, 59), 0, 0);
  }
  const author = repo => wpick(M, m => (m.team === repo.team ? 2.4 : 0.25) * m.mult);

  // ---- Issues ----
  const issues = [];
  const N_ISSUES = 250;
  for (let k = 0; k < N_ISSUES; k++) {
    const repo = wpick(REPOS, r => r.w);
    const age = Math.pow(rnd(), 0.85) * SPAN;
    const ext = rnd() < 0.34;
    const au = ext ? null : author(repo);
    const created = tsFor(au, age);
    const kind = rnd();
    let title, labels = [];
    if (kind < 0.55) { title = `${pick(SUBJ[repo.name])} ${pick(SYMPTOM)}`; title = title.charAt(0).toUpperCase() + title.slice(1); labels = rnd() < 0.5 ? ['bug'] : ['bug', pick(['crash', 'android', 'ios', 'ux', 'performance', 'api'])]; }
    else if (kind < 0.82) { title = `${pick(['Add', 'Support', 'Allow'])} ${pick(SUBJ[repo.name])}`; labels = ['feature']; if (rnd() < 0.4) labels.push(pick(['enhancement', 'ux', 'help wanted'])); }
    else { title = pick(QUESTIONS); labels = rnd() < 0.6 ? ['question'] : []; }
    if (rnd() < 0.17) labels = [];
    if (rnd() < 0.05) labels = ['duplicate'];
    const closed = rnd() < 0.56;
    const closedAt = closed ? Math.min(NOW - HOUR, created + Math.exp(rnd() * 3.8) * DAY * 0.5) : null;
    const assignee = rnd() < 0.6 ? wpick(M, m => (m.team === repo.team ? 2.5 : 0.2) * m.mult).i : null;
    const nCom = Math.max(0, Math.floor(Math.exp(rnd() * 2.3)) - 1);
    const laEnd = closedAt || (created + Math.pow(rnd(), 0.55) * (NOW - created));
    const commentEvents = [];
    for (let c = 0; c < nCom; c++) {
      const cm = wpick(M, m => m.mult + (m.i === assignee ? 2 : 0));
      commentEvents.push({ m: cm.i, ts: created + rnd() * Math.max(HOUR, laEnd - created) });
    }
    commentEvents.sort((a, b) => a.ts - b.ts);
    const lastActivity = Math.max(laEnd, ...commentEvents.map(e => e.ts));
    // updated_at is also bumped by label/assignee edits — idle must use the timeline, not this
    const updatedAt = rnd() < 0.3 ? Math.min(NOW - HOUR, lastActivity + rnd() * 20 * DAY) : lastActivity;
    issues.push({ updatedAt, repo: repo.name, title, author: au ? au.login : pick(EXT), authorIdx: au ? au.i : -1, ext, createdAt: created, closedAt, state: closed ? 'closed' : 'open', labels, assignee, comments: nCom, commentEvents, lastActivity });
  }

  // ---- PRs ----
  const prs = [];
  const N_PRS = 195;
  for (let k = 0; k < N_PRS; k++) {
    const repo = wpick(REPOS, r => r.w);
    const age = Math.pow(rnd(), 1.1) * (SPAN - 8);
    const au = author(repo);
    const created = tsFor(au, age);
    const recent = (NOW - created) < 12 * DAY;
    let state = rnd() < (recent ? 0.45 : 0.07) ? 'open' : (rnd() < 0.85 ? 'merged' : 'closed');
    const cycleH = Math.exp(1.1 + rnd() * 3.5); // 3h .. ~300h
    let mergedAt = null, closedAt = null;
    if (state === 'merged') { mergedAt = Math.min(NOW - HOUR, created + cycleH * HOUR); closedAt = mergedAt; }
    if (state === 'closed') closedAt = Math.min(NOW - HOUR, created + cycleH * HOUR);
    const additions = Math.floor(Math.exp(2.6 + rnd() * 4.4));
    const deletions = Math.floor(additions * rnd() * 0.8);
    const hasTests = rnd() < (additions > 400 ? 0.5 : 0.72);
    const title = `${pick(ACTIONS)} ${pick(SUBJ[repo.name])}`;
    let linkMethod = null;
    if (rnd() >= au.sloppy) linkMethod = wpick([['closes', 6.5], ['mention', 2], ['branch', 1.5]], x => x[1])[0];
    const nRev = state === 'open' && rnd() < 0.3 ? 0 : ri(1, 3);
    const reviewers = [];
    const pool = M.filter(m => m.i !== au.i);
    for (let r = 0; r < nRev; r++) {
      const rv = wpick(pool.filter(p => !reviewers.some(x => x.m === p.i)), m => m.rev * (m.team === repo.team ? 2 : 0.5));
      const at = created + Math.max(0.4, cycleH * (0.15 + rnd() * 0.5)) * HOUR;
      if (at > NOW) continue;
      reviewers.push({ m: rv.i, at, comments: ri(0, 8), approved: rnd() < 0.72 });
    }
    reviewers.sort((a, b) => a.at - b.at);
    const firstReviewAt = reviewers.length ? reviewers[0].at : null;
    prs.push({ repo: repo.name, title, author: au.login, authorIdx: au.i, createdAt: created, mergedAt, closedAt, state, additions, deletions, hasTests, linkMethod, reviewers, firstReviewAt, cycleH: mergedAt ? (mergedAt - created) / HOUR : null });
  }

  // ---- Shared per-repo number sequence (issues + PRs, chronological) ----
  REPOS.forEach(repo => {
    const all = [...issues.filter(i => i.repo === repo.name), ...prs.filter(p => p.repo === repo.name)];
    all.sort((a, b) => a.createdAt - b.createdAt);
    let n = repo.numBase;
    all.forEach(x => { x.number = ++n; });
  });
  // link PRs to earlier issues of same repo
  prs.forEach(p => {
    if (!p.linkMethod) { p.linkedIssue = null; return; }
    const cand = issues.filter(i => i.repo === p.repo && i.createdAt < p.createdAt && (!i.closedAt || i.closedAt > p.createdAt - 30 * DAY));
    if (!cand.length) { p.linkMethod = null; p.linkedIssue = null; return; }
    const iss = cand[Math.floor(rnd() * cand.length)];
    p.linkedIssue = iss.number;
    iss.hasPR = true;
    if (p.linkMethod === 'branch') p.branch = `fix/${iss.number}-${iss.title.toLowerCase().split(' ').slice(0, 3).join('-').replace(/[^a-z0-9-]/g, '')}`;
  });

  // ---- Releases ----
  const releases = [];
  REPOS.forEach(repo => {
    let [maj, min] = repo.ver;
    const n = ri(2, 5);
    let t = NOW - (SPAN - 6) * DAY;
    for (let k = 0; k < n; k++) {
      t += (12 + rnd() * 30) * DAY;
      if (t > NOW - DAY) break;
      min += 1;
      releases.push({ repo: repo.name, tag: `v${maj}.${min}.0`, at: t });
    }
  });
  // ---- Release contents ----
  // Mirrors what GET /repos/{r}/compare/{prevTag}...{tag} → commit SHAs → /commits/{sha}/pulls
  // resolves: usually the first tag after the merge, but PRs can miss a release cut, and
  // patches can be cherry-picked into an earlier line.
  REPOS.forEach(repo => {
    const rel = releases.filter(r => r.repo === repo.name).sort((a, b) => a.at - b.at);
    if (!rel.length) return;
    rel.forEach(r => { r.prs = []; });
    prs.filter(p => p.repo === repo.name && p.mergedAt).sort((a, b) => a.mergedAt - b.mergedAt).forEach(p => {
      let idx = rel.findIndex(r => r.at >= p.mergedAt);
      if (idx === -1) return; // merged after the latest tag → not released yet
      const roll = rnd();
      if (roll < 0.09 && idx + 1 < rel.length) idx += 1;
      else if (roll > 0.96 && idx > 0) { idx -= 1; p.backport = true; }
      rel[idx].prs.push(p.number);
      p.releaseTag = rel[idx].tag;
    });
  });
  releases.sort((a, b) => b.at - a.at);

  // Never clobber a live dataset: helmet scripts re-run on hot reload.
  if (!window.MQ || !window.MQ.live) window.MQ = { NOW, DAY, HOUR, members: M, repos: REPOS, prs, issues, releases, org: 'mawaqit' };
})();
