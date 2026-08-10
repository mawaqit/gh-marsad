/* MAWAQIT Eng Ops — incremental live GitHub store.

   Nothing heavy happens on boot. index() lists the org's repositories (2 calls).
   loadRepo(name) fetches one repository's PRs / reviews / issues / releases and
   merges it into the MQ-shaped state; results are cached in sessionStorage so
   switching back is free. loadMemberCommits(login) pulls commit timestamps for a
   single person, only when their profile is opened.

   The token is passed in by the dashboard from localStorage — never stored here. */
(function () {
  const API = 'https://api.github.com';
  const PROXY = '/api/gh';
  const DAY = 86400000, HOUR = 3600000;
  const CACHE_TTL = 30 * 60 * 1000;
  const CLOSE_RE = /\b(clos(?:e|es|ed)|fix(?:es|ed)?|resolv(?:e|es|ed))\s*:?\s*#(\d+)/i;
  const MENTION_RE = /#(\d+)/;
  const TEST_RE = /(^|\/)(test|tests|spec|specs|__tests__)\//i;
  const isBot = l => !l || /\[bot\]$/i.test(l) || l === 'github-actions';

  async function pool(items, fn, width) {
    const out = new Array(items.length); let i = 0;
    await Promise.all(Array.from({ length: Math.min(width || 8, Math.max(1, items.length)) }, async () => {
      while (i < items.length) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { console.warn('[mq] request failed:', (e && e.message) || e); out[k] = null; } }
    }));
    return out;
  }

  function makeClient(token, onCall) {
    /* 'proxy' (or no token) = the deployment holds the token server-side */
    const viaProxy = !token || token === 'proxy';
    const H = viaProxy ? { Accept: 'application/vnd.github+json' } : { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    async function raw(path) {
      const target = path.startsWith('http') ? path : API + path;
      const r = await fetch(viaProxy ? PROXY + '?url=' + encodeURIComponent(target) : target, { headers: H });
      if (onCall) onCall();
      if (r.status === 401 || r.status === 403 || r.status === 404) return { err: r.status };
      const link = r.headers.get('link') || '';
      return { j: await r.json().catch(() => null), next: (link.match(/<([^>]+)>;\s*rel="next"/) || [])[1] || null };
    }
    async function all(path, stop, cap) {
      let url = path, out = [], pages = 0;
      while (url && pages < (cap || 10)) {
        const r = await raw(url);
        if (r.err || !Array.isArray(r.j)) return { err: r.err, items: out };
        out = out.concat(r.j); pages++;
        if (stop && r.j.length && stop(r.j[r.j.length - 1])) break;
        url = r.next;
      }
      return { items: out };
    }
    return { raw, all };
  }

  /* ---- one repository, in login-keyed form so it can be cached and replayed ---- */
  async function fetchRepo(c, org, name, days, NOW, progress, deep) {
    const windowStart = NOW - days * DAY;
    const since = new Date(windowStart).toISOString();
    const say = t => progress && progress(t);

    say('pull requests');
    const prList = await c.all('/repos/' + org + '/' + name + '/pulls?state=all&sort=updated&direction=desc&per_page=100',
      last => new Date(last.updated_at).getTime() < windowStart, 8);
    const candidates = (prList.items || []).filter(p => p.state === 'open' || new Date(p.updated_at).getTime() >= windowStart);

    say(candidates.length + ' pull requests');
    const rows = await pool(candidates, async p => {
      const d = await c.raw('/repos/' + org + '/' + name + '/pulls/' + p.number);
      if (!d.j) return null;
      const rv = await c.raw('/repos/' + org + '/' + name + '/pulls/' + p.number + '/reviews?per_page=100');
      let revComments = null;
      if (d.j.review_comments > 0) {
        const rc = await c.raw('/repos/' + org + '/' + name + '/pulls/' + p.number + '/comments?per_page=100');
        if (Array.isArray(rc.j)) { revComments = {}; rc.j.forEach(x => { const l = x.user && x.user.login; if (l) revComments[l] = (revComments[l] || 0) + 1; }); }
      }
      let files = null;
      if (deep) {
        const f = await c.raw('/repos/' + org + '/' + name + '/pulls/' + p.number + '/files?per_page=100');
        if (Array.isArray(f.j)) files = f.j.map(x => x.filename);
      }
      return { p, d: d.j, rv: Array.isArray(rv.j) ? rv.j : [], revComments, files };
    }, 10);

    const prs = [];
    rows.forEach(row => {
      if (!row) return;
      const p = row.p, d = row.d;
      const mergedAt = p.merged_at ? new Date(p.merged_at).getTime() : null;
      const closedAt = p.closed_at ? new Date(p.closed_at).getTime() : null;
      if (p.state !== 'open' && (mergedAt || closedAt || 0) < windowStart) return;
      const body = p.body || '';
      let linkMethod = null, linkedIssue = null;
      const mc = body.match(CLOSE_RE), mm = body.match(MENTION_RE);
      const mb = ((p.head && p.head.ref) || '').match(/(?:^|[^0-9])(\d{2,6})(?:[^0-9]|$)/);
      if (mc) { linkMethod = 'closes'; linkedIssue = +mc[2]; }
      else if (mm) { linkMethod = 'mention'; linkedIssue = +mm[1]; }
      else if (mb) { linkMethod = 'branch'; linkedIssue = +mb[1]; }
      prs.push({
        repo: name, number: p.number, title: p.title || '', authorLogin: p.user && p.user.login,
        createdAt: new Date(p.created_at).getTime(), mergedAt, closedAt,
        state: mergedAt ? 'merged' : (p.state === 'open' ? 'open' : 'closed'),
        additions: d.additions || 0, deletions: d.deletions || 0, isDraft: !!p.draft,
        hasTests: row.files ? row.files.some(x => TEST_RE.test(x) || /_test\.|\.test\.|\.spec\./i.test(x)) : true,
        mergeSha: d.merge_commit_sha || null, branch: p.head && p.head.ref, base: (p.base && p.base.ref) || null,
        updatedAt: new Date(p.updated_at).getTime(),
        requested: (p.requested_reviewers || []).map(u => u.login).filter(l => !isBot(l)),
        linkMethod, linkedIssue,
        reviews: row.rv.filter(r => r.submitted_at && !isBot(r.user && r.user.login)).map(r => ({
          login: r.user.login, at: new Date(r.submitted_at).getTime(),
          comments: (row.revComments && row.revComments[r.user.login]) || 0, approved: r.state === 'APPROVED',
        })),
      });
    });

    say('issues');
    const issOpen = await c.all('/repos/' + org + '/' + name + '/issues?state=open&per_page=100&sort=updated&direction=desc', null, 8);
    const issTouched = await c.all('/repos/' + org + '/' + name + '/issues?state=all&per_page=100&sort=updated&direction=desc&since=' + encodeURIComponent(since),
      last => new Date(last.updated_at).getTime() < windowStart, 6);
    const seen = {};
    const issRaw = [].concat(issOpen.items || [], issTouched.items || []).filter(i => !i.pull_request && !seen[i.number] && (seen[i.number] = 1));

    const chatty = issRaw.filter(i => i.comments > 0 && new Date(i.updated_at).getTime() >= windowStart).slice(0, 220);
    const sets = await pool(chatty, async i => {
      const r = await c.raw('/repos/' + org + '/' + name + '/issues/' + i.number + '/comments?per_page=100');
      return { n: i.number, list: Array.isArray(r.j) ? r.j : [] };
    }, 10);
    const commentsBy = {};
    sets.forEach(s => { if (s) commentsBy[s.n] = s.list; });

    const issues = issRaw.map(i => {
      const cev = (commentsBy[i.number] || []).map(x => ({ login: x.user && x.user.login, ts: new Date(x.created_at).getTime() })).filter(x => x.login && !isBot(x.login));
      const closedAt = i.closed_at ? new Date(i.closed_at).getTime() : null;
      return {
        repo: name, number: i.number, title: i.title || '', authorLogin: i.user && i.user.login,
        createdAt: new Date(i.created_at).getTime(), closedAt, state: i.state === 'closed' ? 'closed' : 'open',
        labels: (i.labels || []).map(l => (typeof l === 'string' ? l : l.name)),
        labelColors: (i.labels || []).reduce((a, l) => { if (l && typeof l !== 'string' && l.color) a[l.name] = '#' + l.color; return a; }, {}),
        assigneeLogin: i.assignee && i.assignee.login, comments: i.comments || 0, commentEvents: cev,
        lastActivity: Math.max(new Date(i.created_at).getTime(), new Date(i.updated_at).getTime(), closedAt || 0, ...cev.map(x => x.ts)),
        updatedAt: new Date(i.updated_at).getTime(),
      };
    });

    /* commit log on the default branch — this is the only way direct pushes ever show up */
    say('commits');
    const commits = [];
    const mergeShas = {};
    prs.forEach(p => { if (p.mergeSha) mergeShas[p.mergeSha] = 1; });
    const cl = await c.all('/repos/' + org + '/' + name + '/commits?per_page=100&since=' + encodeURIComponent(since), null, 6);
    const canCommits = !cl.err;
    (cl.items || []).forEach(k => {
      const rec = normCommit(k, name, windowStart, mergeShas);
      if (rec) commits.push(rec);
    });

    /* releases + attribution (needs Contents: read; silently skipped otherwise) */
    say('releases');
    const releases = [];
    const rl = await c.all('/repos/' + org + '/' + name + '/releases?per_page=100', null, 3);
    const caps = { releases: !rl.err, commits: true, commitLog: canCommits };
    if (!rl.err) {
      const list = (rl.items || []).filter(r => r.published_at).map(r => ({ repo: name, tag: r.tag_name, at: new Date(r.published_at).getTime(), prs: [] }));
      list.sort((a, b) => a.at - b.at);
      if (list.length) {
        const shaToPr = {};
        prs.filter(p => p.mergeSha).forEach(p => { shaToPr[p.mergeSha] = p; });
        let first = list.findIndex(r => r.at >= windowStart);
        if (first < 1) first = 1;
        const pairs = [];
        for (let k = Math.max(1, first - 1); k < list.length; k++) pairs.push(k);
        await pool(pairs, async k => {
          for (let page = 1; page <= 4; page++) {
            const cmp = await c.raw('/repos/' + org + '/' + name + '/compare/' + encodeURIComponent(list[k - 1].tag) + '...' + encodeURIComponent(list[k].tag) + '?per_page=250&page=' + page);
            if (cmp.err) { caps.commits = false; return; }
            const cs = (cmp.j && cmp.j.commits) || [];
            cs.forEach(x => { const p = shaToPr[x.sha]; if (p && !p.releaseTag) { list[k].prs.push(p.number); p.releaseTag = list[k].tag; } });
            if (cs.length < 250) break;
          }
        }, 6);
        if (caps.commits) {
          const latest = list[list.length - 1].tag;
          const pending = prs.filter(p => p.mergedAt && !p.releaseTag && p.mergeSha);
          say('tracing ' + pending.length + ' merges');
          await pool(pending, async p => {
            const cmp = await c.raw('/repos/' + org + '/' + name + '/compare/' + p.mergeSha + '...' + encodeURIComponent(latest));
            const st = cmp.j && cmp.j.status;
            // base = merge commit, head = latest tag: 'ahead' means the tag contains the merge
            p.releaseState = (st === 'ahead' || st === 'identical') ? 'shipped-untagged' : st === 'behind' ? 'unreleased' : 'unknown';
          }, 8);
        }
      }
      releases.push.apply(releases, list);
    }
    prs.filter(p => p.mergedAt).forEach(p => { if (!p.releaseState) p.releaseState = p.releaseTag ? 'released' : 'unknown'; });
    return { name, prs, issues, releases, commits, caps, fetchedAt: NOW };
  }

  /* shape one raw commit into the MQ commit record (shared by default-branch and branch scans) */
  function normCommit(k, name, windowStart, mergeShas) {
    const iso = k.commit && k.commit.author && k.commit.author.date;
    if (!iso) return null;
    const ts = new Date(iso).getTime();
    if (ts < windowStart) return null;
    const off = iso.match(/([+-]\d\d):?(\d\d)$/);
    const shifted = off ? ts + (off[1][0] === '-' ? -1 : 1) * (Math.abs(+off[1]) * 60 + +off[2]) * 60000 : ts;
    const d = new Date(shifted);
    const msg = String((k.commit && k.commit.message) || '').split('\n')[0];
    const isMerge = /^Merge (pull request|branch|remote)/i.test(msg) || (k.parents || []).length > 1;
    const prRef = (msg.match(/^Merge pull request #(\d+)/i) || [])[1] || null;
    const viaPr = !!(mergeShas && mergeShas[k.sha]) || !!prRef;
    return {
      sha: k.sha, short: k.sha.slice(0, 7), repo: name,
      login: (k.author && k.author.login) || (k.commit && k.commit.author && k.commit.author.name) || null,
      known: !!(k.author && k.author.login),
      ts, hour: d.getUTCHours(), dow: d.getUTCDay(), local: !!off, msg,
      merge: isMerge, viaPr, prRef, direct: !viaPr && !isMerge,
    };
  }

  /* every non-default branch, for work that never reached main.
     Branches whose tip is already in `knownShas` are fully merged — skipped for free. */
  async function fetchBranches(c, org, name, days, NOW, progress, knownShas) {
    const windowStart = NOW - days * DAY;
    const since = new Date(windowStart).toISOString();
    progress && progress('branch list');
    const br = await c.all('/repos/' + org + '/' + name + '/branches?per_page=100', null, 3);
    if (br.err) return { err: br.err, commits: [], branches: [], scanned: 0 };
    const open = (br.items || []).filter(b => b.commit && b.commit.sha && !knownShas[b.commit.sha]);
    if (!open.length) return { commits: [], branches: [], scanned: 0, fetchedAt: NOW };
    progress && progress(open.length + ' unmerged branches');
    const out = [], seen = {}, hit = {};
    await pool(open, async b => {
      const cl = await c.all('/repos/' + org + '/' + name + '/commits?per_page=100&sha=' + encodeURIComponent(b.name) + '&since=' + encodeURIComponent(since), null, 2);
      if (cl.err) return;
      (cl.items || []).forEach(k => {
        if (knownShas[k.sha] || seen[k.sha]) return;
        const rec = normCommit(k, name, windowStart, null);
        if (!rec) return;
        seen[k.sha] = 1;
        hit[b.name] = (hit[b.name] || 0) + 1;
        out.push(Object.assign(rec, { branch: b.name, unmerged: true, direct: false, viaPr: false, prRef: null }));
      });
    }, 5);
    return { commits: out, branches: Object.keys(hit).map(n => ({ name: n, commits: hit[n] })), scanned: open.length, fetchedAt: NOW };
  }

  function createStore(opts) {
    const org = opts.org || 'mawaqit', days = opts.days || 90;
    const NOW = Date.now();
    let calls = 0;
    const c = makeClient(opts.token, () => { state.scope.calls = ++calls; });
    // note: per-call progress is intentionally NOT emitted — phase updates are enough

    const members = [], byLogin = {};
    const state = {
      NOW, DAY, HOUR, org, members, repos: [], prs: [], issues: [], releases: [], commits: [],
      live: true, caps: { releases: true, commits: true, commitLog: true, members: false, teams: false },
      scope: { days, calls: 0, fetchedAt: NOW, repos: [], loaded: [], loading: [], catalog: [] },
    };
    const idxOf = login => {
      if (isBot(login)) return -1;
      if (byLogin[login] != null) return byLogin[login];
      const i = members.length;
      members.push({ i, name: login, login, team: '', topRepo: '', tz: 'UTC', _n: {} });
      byLogin[login] = i;
      return i;
    };
    const touch = (i, repo) => { if (i >= 0) { const m = members[i]; m._n[repo] = (m._n[repo] || 0) + 1; const top = Object.keys(m._n).sort((a, b) => m._n[b] - m._n[a])[0]; m.topRepo = top; m.team = top; } };

    const loaded = {}, inflight = {}, seenSha = {};
    const CACHE_V = 'v5'; // bump whenever the per-repo payload shape changes
    const cacheKey = name => 'mq-live:' + CACHE_V + ':' + org + ':' + name + ':' + days;

    function readCache(name) {
      try {
        const raw = sessionStorage.getItem(cacheKey(name));
        if (!raw) return null;
        const v = JSON.parse(raw);
        if (!v || !Array.isArray(v.prs) || !Array.isArray(v.issues) || !Array.isArray(v.commits)) return null;
        if (v.commits.length && !('viaPr' in v.commits[0])) return null; // older shape
        if (v.prs.length && !('base' in v.prs[0])) return null;
        return Date.now() - v.fetchedAt < CACHE_TTL ? v : null;
      } catch (e) { console.warn('[mq] cache read skipped:', (e && e.message) || e); return null; }
    }
    function writeCache(name, payload) {
      try { sessionStorage.setItem(cacheKey(name), JSON.stringify(payload)); } catch (e) { console.warn('[mq] cache write skipped (' + name + '):', (e && e.name) || e); }
    }

    function mergeCommits(repoName, list) {
      (list || []).forEach(k => {
        if (seenSha[k.sha]) return;
        seenSha[k.sha] = 1;
        let m = k.known ? idxOf(k.login) : -1;
        if (m < 0 && k.login) {
          // commit email not linked to a GitHub account: match the git name against the roster
          const norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
          const want = norm(k.login);
          for (var qi = 0; qi < members.length; qi++) {
            if (want && (norm(members[qi].login) === want || norm(members[qi].name) === want)) { m = members[qi].i; break; }
          }
          if (m < 0) { m = idxOf(k.login); if (m >= 0) members[m].fromCommits = true; }
        }
        if (m >= 0) touch(m, repoName);
        state.commits.push({ m, ts: k.ts, hour: k.hour, dow: k.dow, local: k.local, repo: repoName, sha: k.sha, short: k.short, msg: k.msg, direct: k.direct, merge: k.merge, viaPr: k.viaPr, prRef: k.prRef, branch: k.branch || null, unmerged: !!k.unmerged, author: k.login || 'unknown' });
      });
    }

    function merge(res) {
      state.repos.push({ name: res.name, team: '', w: 1 });
      res.prs.forEach(p => {
        const ai = idxOf(p.authorLogin); touch(ai, res.name);
        const reviewers = p.reviews.map(r => ({ m: idxOf(r.login), at: r.at, comments: r.comments, approved: r.approved })).filter(r => r.m >= 0);
        reviewers.forEach(r => touch(r.m, res.name));
        reviewers.sort((a, b) => a.at - b.at);
        state.prs.push(Object.assign({}, p, {
          author: p.authorLogin || 'automation', authorIdx: ai, reviewers,
          requestedIdx: (p.requested || []).map(l => idxOf(l)).filter(x => x >= 0),
          firstReviewAt: reviewers.length ? reviewers[0].at : null,
          cycleH: p.mergedAt ? (p.mergedAt - p.createdAt) / HOUR : null,
        }));
      });
      res.issues.forEach(i => {
        const known = i.authorLogin && byLogin[i.authorLogin] != null;
        const cev = i.commentEvents.map(x => ({ m: idxOf(x.login), ts: x.ts })).filter(x => x.m >= 0);
        cev.forEach(x => touch(x.m, res.name));
        state.issues.push(Object.assign({}, i, {
          author: i.authorLogin || '?', authorIdx: known ? byLogin[i.authorLogin] : -1, ext: !known,
          assignee: i.assigneeLogin ? idxOf(i.assigneeLogin) : null, commentEvents: cev, hasPR: false,
        }));
      });
      mergeCommits(res.name, res.commits);
      if (res.caps && res.caps.commitLog === false) state.caps.commitLog = false;
      state.releases.push.apply(state.releases, res.releases);
      state.releases.sort((a, b) => b.at - a.at);
      if (!res.caps.releases) state.caps.releases = false;
      if (!res.caps.commits) state.caps.commits = false;
      const key = {};
      state.issues.forEach(i => { key[i.repo + '#' + i.number] = i; });
      state.prs.forEach(p => { if (p.linkedIssue) { const i = key[p.repo + '#' + p.linkedIssue]; if (i) i.hasPR = true; } });
      loaded[res.name] = true;
      state.scope.loaded = Object.keys(loaded);
      state.scope.repos = state.scope.loaded;
    }

    async function index() {
      const r = await c.all('/orgs/' + org + '/repos?per_page=100&sort=pushed', null, 2);
      state.scope.catalog = (r.items || [])
        .filter(x => new Date(x.pushed_at).getTime() > NOW - 365 * DAY)
        .map(x => ({ name: x.name, priv: x.private, openIssues: x.open_issues_count, pushedAt: new Date(x.pushed_at).getTime() }));
      return state.scope.catalog;
    }

    function loadRepo(name, onPhase) {
      if (loaded[name]) return Promise.resolve(false);
      if (inflight[name]) return inflight[name];
      const cached = readCache(name);
      if (cached) { merge(cached); return Promise.resolve(true); }
      state.scope.loading = Object.keys(inflight).concat([name]);
      inflight[name] = (async () => {
        try {
          const res = await fetchRepo(c, org, name, days, NOW, t => onPhase && onPhase(name + ' · ' + t), !!opts.deep);
          writeCache(name, res);
          merge(res);
          return true;
        } finally {
          delete inflight[name];
          state.scope.loading = Object.keys(inflight);
        }
      })();
      return inflight[name];
    }

    /* PRs behind a release older than the fetch window — resolved on demand from the tag range */
    const relPrDone = {}, relPrFlight = {};
    function loadReleasePrs(repo, tag, onPhase) {
      const key = repo + ' ' + tag;
      if (relPrDone[key]) return Promise.resolve(false);
      if (relPrFlight[key]) return relPrFlight[key];
      relPrFlight[key] = (async () => {
        try {
          const list = state.releases.filter(r => r.repo === repo).slice().sort((a, b) => a.at - b.at);
          const at = list.findIndex(r => r.tag === tag);
          if (at < 1) { relPrDone[key] = true; return false; }
          const prev = list[at - 1].tag;
          if (onPhase) onPhase(tag + ' · comparing tags');
          const nums = {};
          for (let page = 1; page <= 4; page++) {
            const cmp = await c.raw('/repos/' + org + '/' + repo + '/compare/' + encodeURIComponent(prev) + '...' + encodeURIComponent(tag) + '?per_page=250&page=' + page);
            if (cmp.err) { relPrDone[key] = true; return false; }
            const cs = (cmp.j && cmp.j.commits) || [];
            cs.forEach(x => {
              const m = String((x.commit && x.commit.message) || '').match(/^Merge pull request #(\d+)/i);
              if (m) nums[+m[1]] = 1;
            });
            if (cs.length < 250) break;
          }
          const have = {};
          state.prs.forEach(p => { if (p.repo === repo) have[p.number] = 1; });
          const want = Object.keys(nums).map(Number).filter(n => !have[n]).slice(0, 80);
          if (onPhase) onPhase(tag + ' · ' + want.length + ' pull requests');
          const rows = await pool(want, async n => {
            const d = await c.raw('/repos/' + org + '/' + repo + '/pulls/' + n);
            return d.j && d.j.number ? d.j : null;
          }, 8);
          rows.filter(Boolean).forEach(p => {
            const body = (p.body || '') + ' ' + (p.title || '');
            const mc = body.match(CLOSE_RE), mm = body.match(MENTION_RE);
            const mergedAt = p.merged_at ? new Date(p.merged_at).getTime() : null;
            const login = p.user && p.user.login;
            const ai = idxOf(login);
            if (ai >= 0) touch(ai, repo);
            state.prs.push({
              repo, number: p.number, title: p.title || '', authorLogin: login,
              author: login || 'automation', authorIdx: ai,
              createdAt: new Date(p.created_at).getTime(), mergedAt,
              closedAt: p.closed_at ? new Date(p.closed_at).getTime() : null,
              state: mergedAt ? 'merged' : (p.state === 'open' ? 'open' : 'closed'),
              additions: p.additions || 0, deletions: p.deletions || 0, isDraft: !!p.draft,
              hasTests: true, mergeSha: p.merge_commit_sha || null,
              branch: p.head && p.head.ref, base: (p.base && p.base.ref) || null,
              updatedAt: new Date(p.updated_at).getTime(),
              requested: [], requestedIdx: [], reviews: [], reviewers: [],
              firstReviewAt: null, cycleH: mergedAt ? (mergedAt - new Date(p.created_at).getTime()) / HOUR : null,
              linkMethod: mc ? 'closes' : mm ? 'mention' : null,
              linkedIssue: mc ? +mc[2] : mm ? +mm[1] : null,
              releaseTag: tag, releaseState: 'released', archival: true,
            });
          });
          relPrDone[key] = true;
          return true;
        } finally { delete relPrFlight[key]; }
      })();
      return relPrFlight[key];
    }

    /* commit timestamps for one person: only their PRs, only when asked */
    async function loadMemberCommits(login, onPhase) {
      const mi = byLogin[login];
      if (mi == null) return false;
      const mine = state.prs.filter(p => p.authorIdx === mi && !p._commitsRead);
      if (!mine.length) return false;
      if (onPhase) onPhase(login + ' · commit times');
      await pool(mine, async p => {
        p._commitsRead = true;
        const r = await c.raw('/repos/' + org + '/' + p.repo + '/pulls/' + p.number + '/commits?per_page=100');
        if (!Array.isArray(r.j)) return;
        r.j.forEach(k => {
          const iso = k.commit && k.commit.author && k.commit.author.date;
          if (!iso) return;
          const off = iso.match(/([+-]\d\d):?(\d\d)$/);
          const ts = new Date(iso).getTime();
          const shifted = off ? ts + (off[1][0] === '-' ? -1 : 1) * (Math.abs(+off[1]) * 60 + +off[2]) * 60000 : ts;
          const d = new Date(shifted);
          const who = (k.author && k.author.login) || login;
          const m = byLogin[who];
          if (m != null && !seenSha[k.sha]) { seenSha[k.sha] = 1; state.commits.push({ m, ts, hour: d.getUTCHours(), dow: d.getUTCDay(), local: !!off, repo: p.repo, pr: p.number, sha: k.sha, short: String(k.sha).slice(0, 7), msg: String((k.commit && k.commit.message) || '').split('\n')[0], direct: false, viaPr: true, prRef: String(p.number), author: who }); }
        });
      }, 10);
      if (state.commits.length) members[mi].tz = 'commit-local';
      return true;
    }

    /* opt-in second pass: commits living only on feature branches */
    const branchDone = {}, branchFlight = {};
    function loadBranches(name, onPhase) {
      if (!loaded[name] || branchDone[name]) return Promise.resolve(false);
      if (branchFlight[name]) return branchFlight[name];
      const ck = cacheKey(name) + ':branches';
      let cached = null;
      try { const raw = sessionStorage.getItem(ck); if (raw) { const v = JSON.parse(raw); if (v && Date.now() - v.fetchedAt < CACHE_TTL) cached = v; } } catch (e) {}
      if (cached) {
        branchDone[name] = true;
        mergeCommits(name, cached.commits);
        state.scope.branchRepos = Object.keys(branchDone);
        state.scope.branches = (state.scope.branches || []).concat((cached.branches || []).map(b => Object.assign({ repo: name }, b)));
        return Promise.resolve(true);
      }
      branchFlight[name] = (async () => {
        try {
          const res = await fetchBranches(c, org, name, days, NOW, t => onPhase && onPhase(name + ' · ' + t), seenSha);
          if (res.err) { state.caps.branches = false; return false; }
          try { sessionStorage.setItem(ck, JSON.stringify(res)); } catch (e) {}
          branchDone[name] = true;
          mergeCommits(name, res.commits);
          state.scope.branchRepos = Object.keys(branchDone);
          state.scope.branches = (state.scope.branches || []).concat((res.branches || []).map(b => Object.assign({ repo: name }, b)));
          return true;
        } finally { delete branchFlight[name]; }
      })();
      return branchFlight[name];
    }

    return { state, index, loadRepo, loadBranches, loadReleasePrs, hasReleasePrs: (repo, tag) => !!relPrDone[repo + ' ' + tag], loadMemberCommits, isLoaded: n => !!loaded[n], isLoading: n => !!inflight[n], hasBranches: n => !!branchDone[n], loadedNames: () => Object.keys(loaded) };
  }

  window.MQLive = { createStore };
})();
