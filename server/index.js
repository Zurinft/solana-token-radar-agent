import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, hasKey } from './env.js';
import { runRadar } from './radar.js';
import { getLargest, getMints } from './solana.js';

const PORT = Number(process.env.PORT || 4177);
const PUB = path.join(ROOT, 'public');
const LATEST = path.join(ROOT, 'data', 'latest.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

let current = fs.existsSync(LATEST) ? JSON.parse(fs.readFileSync(LATEST, 'utf8')) : null;
let running = null;
let status = { running: false, message: 'idle', startedAt: null, error: null };
const largestCache = new Map();

function refresh() {
  if (running) return running;
  status = { running: true, message: 'Starting…', startedAt: Date.now(), error: null };
  running = runRadar({ log: (m) => { status.message = m; console.log('[radar]', m); } })
    .then((r) => { current = r; status = { running: false, message: 'done', error: null }; })
    .catch((e) => { status = { running: false, message: 'failed', error: e.message }; console.error('[radar] failed:', e.message); })
    .finally(() => { running = null; });
  return running;
}

const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/radar') return json(res, 200, { status, data: current });
    if (url.pathname === '/api/status') return json(res, 200, { status, hasData: !!current });
    if (url.pathname === '/api/refresh' && req.method === 'POST') { refresh(); return json(res, 202, { status }); }
    const m = url.pathname.match(/^\/api\/largest\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (m) {
      const mint = m[1];
      if (largestCache.has(mint) && Date.now() - largestCache.get(mint).t < 600000) return json(res, 200, largestCache.get(mint).v);
      try {
        const t = current?.tokens.find((x) => x.mint === mint);
        const supply = t?.chain?.supply ?? (await getMints([mint]))[mint]?.supply;
        const v = { ok: true, ...(await getLargest(mint, supply)) };
        largestCache.set(mint, { t: Date.now(), v });
        return json(res, 200, v);
      } catch (e) { return json(res, 200, { ok: false, limited: !!e.limited, error: e.limited ? 'Public Solana RPC rate-limited getTokenLargestAccounts' : e.message }); }
    }
    // static
    let p = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = path.normalize(path.join(PUB, p));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  } catch (e) { json(res, 500, { error: e.message }); }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`Token Radar listening on http://127.0.0.1:${PORT} (CoinGecko key ${hasKey() ? 'set' : 'MISSING'})`);
  if (hasKey() && (!current || Date.now() - Date.parse(current.generatedAt) > 10 * 60000)) refresh();
});
