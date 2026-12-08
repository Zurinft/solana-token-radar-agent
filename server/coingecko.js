// CoinGecko Pro API client (Analyst plan). The key is sent only as a request header and is
// never logged, returned, or included in error messages.
import './env.js';

const BASE = 'https://pro-api.coingecko.com/api/v3';
export const stats = { calls: 0, byEndpoint: {} };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function cg(pathAndQuery, { label, retries = 3 } = {}) {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error('COINGECKO_API_KEY is not set');
  const tag = label || pathAndQuery.split('?')[0].replace(/\/tokens\/[1-9A-HJ-NP-Za-km-z]{32,44}/, '/tokens/{mint}');
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + pathAndQuery, {
      headers: { accept: 'application/json', 'x-cg-pro-api-key': key },
      signal: AbortSignal.timeout(20000),
    });
    stats.calls++;
    const e = (stats.byEndpoint[tag] ||= { ok: 0, err: 0 });
    if (res.ok) { e.ok++; return res.json(); }
    e.err++;
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await sleep(1500 * (attempt + 1));
      continue;
    }
    throw Object.assign(new Error(`CoinGecko ${res.status} for ${tag}`), { status: res.status });
  }
}
