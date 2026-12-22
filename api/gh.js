/* Server-side GitHub proxy: the token lives in the GITHUB_TOKEN env var and
   never reaches the browser. Only api.github.com is reachable through it. */
export default async function handler(req, res) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return res.status(500).json({ error: 'GITHUB_TOKEN is not set on this deployment' });

  const q = req.query || {};
  let target;
  try {
    target = new URL(q.url || ('https://api.github.com' + (q.path || '/rate_limit')));
  } catch (e) {
    return res.status(400).json({ error: 'bad target' });
  }
  if (target.protocol !== 'https:' || target.hostname !== 'api.github.com' || target.port !== '' || target.username !== '' || target.password !== '') {
    return res.status(400).json({ error: 'host not allowed' });
  }

  const upstream = await fetch(target.toString(), {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'marsad-dashboard',
    },
  });

  const link = upstream.headers.get('link');
  if (link) res.setHeader('Link', link);
  res.setHeader('Access-Control-Expose-Headers', 'Link');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=1800');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(upstream.status).send(await upstream.text());
}
