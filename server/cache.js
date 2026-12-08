// Shared, cached scan for the public (Vercel) deployment. Visitors never trigger their own scan:
// one scan is reused for SCAN_TTL_SEC (default 10 min) per warm instance, and the API routes also send
// s-maxage so Vercel's CDN serves it without even invoking the function. Nothing here touches the key.
import { runRadar } from './radar.js';
import { getLargest, getMints } from './solana.js';

export const TTL_SEC = Number(process.env.SCAN_TTL_SEC || 600);
const TTL = TTL_SEC * 1000;
let cur = null, fetchedAt = 0, inflight = null, lastErr = null, errAt = 0;

export async function getScan() {
  const now = Date.now();
  if (cur && now - fetchedAt < TTL) return cur;
  if (!inflight) {
    if (!cur && lastErr && now - errAt < 60000) throw lastErr; // back off for 60 s after a failed first scan
    inflight = runRadar({ persist: false })
      .then((r) => { cur = r; fetchedAt = Date.now(); lastErr = null; })
      .catch((e) => { lastErr = e; errAt = Date.now(); })
      .finally(() => { inflight = null; });
  }
  await inflight;
  if (cur) return cur; // fresh, or the previous scan if the refresh failed
  throw lastErr || new Error('scan failed');
}

// ---- tiny per-instance rate limiter (best effort; the CDN cache is the main protection) ----
const hits = new Map();
export function limited(req, bucket, max, windowMs = 60000) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  const k = bucket + ':' + ip, now = Date.now();
  const arr = (hits.get(k) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(k, arr);
  if (hits.size > 5000) for (const [kk, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(kk);
  return arr.length > max;
}

// ---- on-demand getTokenLargestAccounts (public RPC), only for tokens in the current scan, cached ----
const largest = new Map();
export async function largestFor(mint) {
  const hit = largest.get(mint);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const run = await getScan();
  const t = run.tokens.find((x) => x.mint === mint);
  if (!t) return { ok: false, error: 'Token is not in the current scan' };
  let v;
  try {
    const supply = t.chain?.supply ?? (await getMints([mint]))[mint]?.supply;
    v = { ok: true, ...(await getLargest(mint, supply)) };
  } catch (e) {
    v = { ok: false, limited: !!e.limited, error: e.limited ? 'Public Solana RPC rate-limited getTokenLargestAccounts' : 'Solana RPC call failed' };
  }
  largest.set(mint, { t: v.ok ? Date.now() : Date.now() - TTL + 60000, v }); // failures are cached for 60 s
  return v;
}

export function send(res, code, obj, cache = 'no-store') {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', cache);
  res.end(JSON.stringify(obj));
}
export const SHARED_CC = `public, max-age=0, s-maxage=${TTL_SEC}, stale-while-revalidate=1800`;
