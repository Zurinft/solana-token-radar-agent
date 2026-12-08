import { largestFor, limited, send } from '../../server/cache.js';

export default async function handler(req, res) {
  const mint = String(req.query?.mint || req.url.split('/').pop().split('?')[0]);
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return send(res, 400, { ok: false, error: 'bad mint' });
  if (limited(req, 'largest', 10)) return send(res, 429, { ok: false, error: 'Too many requests, slow down' });
  const v = await largestFor(mint);
  send(res, 200, v, v.ok ? 'public, max-age=0, s-maxage=600' : 'public, max-age=0, s-maxage=60');
}
