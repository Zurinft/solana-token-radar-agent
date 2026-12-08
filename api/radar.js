import { getScan, limited, send, SHARED_CC } from '../server/cache.js';

export default async function handler(req, res) {
  if (limited(req, 'radar', 60)) return send(res, 429, { status: { running: false, error: 'Too many requests, slow down' }, data: null }, 'no-store');
  try {
    const data = await getScan();
    send(res, 200, { status: { running: false, message: 'done', error: null }, data, cache: { shared: true } }, SHARED_CC);
  } catch {
    send(res, 503, { status: { running: false, message: 'failed', error: 'The scan is temporarily unavailable, try again in a minute' }, data: null }, 'public, max-age=0, s-maxage=30');
  }
}
