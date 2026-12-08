// The agent loop: observe (CoinGecko pools) -> verify (token info/holders + Solana RPC) -> decide (risk) -> report (brief)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './env.js';
import { cg, stats } from './coingecko.js';
import { getMints, getLargest, customRpc, rpcStats } from './solana.js';
import { scoreToken, THRESHOLDS } from './risk.js';
import { writeBrief } from './brief.js';
import { maskName, maskSym } from './safe.js';

const SOL = 'So11111111111111111111111111111111111111112';
const STABLES = new Set([SOL, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const DATA = path.join(ROOT, 'data');
const num = (v) => (v == null || v === '' ? null : Number(v));

async function pool_(fn, items, n) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch((e) => ({ __err: e.message })); }
  }));
  return out;
}

export async function runRadar({ trending = 14, fresh = 10, log = () => {}, persist = true } = {}) {
  const t0 = Date.now();
  // per-scan API-call counters (the UI tiles say "calls" for this scan)
  stats.calls = 0; stats.byEndpoint = {}; rpcStats.calls = 0; rpcStats.limited = 0;
  const used = [];
  log('Fetching trending + new Solana pools from CoinGecko…');
  const [tp, np] = await Promise.all([
    cg('/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=1h&page=1'),
    cg('/onchain/networks/solana/new_pools?include=base_token,quote_token,dex&page=1'),
  ]);
  const included = new Map();
  for (const r of [tp, np]) for (const i of r.included || []) included.set(i.id, i);

  const cand = new Map();
  const take = (res, source, limit) => {
    let rank = 0;
    for (const p of res.data) {
      if (rank >= limit) break;
      const bId = p.relationships.base_token.data.id, qId = p.relationships.quote_token.data.id;
      const bAddr = bId.replace('solana_', ''), qAddr = qId.replace('solana_', '');
      const tokId = STABLES.has(bAddr) ? (STABLES.has(qAddr) ? null : qId) : bId;
      if (!tokId) continue;
      const mint = tokId.replace('solana_', '');
      rank++;
      if (cand.has(mint)) { cand.get(mint).sources.add(source); continue; }
      cand.set(mint, { mint, tokId, p, sources: new Set([source]), rank });
    }
  };
  take(tp, 'trending', trending);
  take(np, 'new', fresh);
  const list = [...cand.values()];
  log(`${list.length} candidate tokens. Reading token info, holders and on-chain mint data…`);

  const [infos, holders, mints] = await Promise.all([
    pool_((c) => cg(`/onchain/networks/solana/tokens/${c.mint}/info`), list, 4),
    pool_((c) => cg(`/onchain/networks/solana/tokens/${c.mint}/top_holders?holders=20`), list, 4),
    getMints(list.map((c) => c.mint)).catch((e) => { log('Solana RPC mint read failed: ' + e.message); return {}; }),
  ]);

  const largestStatus = { enabled: customRpc, ok: 0, limited: 0 };
  const tokens = [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i], p = c.p.attributes;
    const info = infos[i]?.__err ? null : infos[i]?.data;
    const th = holders[i]?.__err ? null : holders[i]?.data;
    const chain = mints[c.mint] || null;
    if (chain?.found && customRpc) {
      try { chain.largest = await getLargest(c.mint, chain.supply); largestStatus.ok++; }
      catch (e) { if (e.limited) largestStatus.limited++; }
    }
    const inc = included.get(c.tokId)?.attributes || {};
    const dexId = c.p.relationships.dex.data.id;
    const dexName = included.get(dexId)?.attributes?.name || dexId;
    const ageHours = p.pool_created_at ? (Date.now() - Date.parse(p.pool_created_at)) / 3.6e6 : null;
    const pool = {
      address: c.p.attributes.address, name: maskName(maskSym(p.name)), dex: dexName, createdAt: p.pool_created_at, ageHours,
      price: num(p.base_token_price_usd), liquidity: num(p.reserve_in_usd), fdv: num(p.fdv_usd), marketCap: num(p.market_cap_usd),
      volume1h: num(p.volume_usd?.h1), volume24h: num(p.volume_usd?.h24),
      chg1h: num(p.price_change_percentage?.h1), chg24h: num(p.price_change_percentage?.h24),
      buys1h: p.transactions?.h1?.buys, sells1h: p.transactions?.h1?.sells,
    };
    const ia = info?.attributes;
    const risk = scoreToken({ pool: p, info, topHolders: th, chain });
    // supply cross-check: on-chain supply x CoinGecko price
    const fdvChain = chain?.found && pool.price ? chain.supply * pool.price : null;
    tokens.push({
      mint: c.mint, symbol: maskSym(inc.symbol || ia?.symbol || '?'), name: maskName(inc.name || ia?.name || p.name), image: ia?.image?.small || inc.image_url || null, nsfw: ia?.is_nsfw === true,
      sources: [...c.sources], trendRank: c.sources.has('trending') ? c.rank : null,
      pool, risk, fdvChain,
      holders: ia?.holders ? { count: ia.holders.count, top10: num(ia.holders.distribution_percentage?.top_10), top10Adj: risk.top10adj, dist: ia.holders.distribution_percentage } : null,
      holderCheck: risk.holder,
      cg: ia ? { gtScore: num(ia.gt_score), gtVerified: ia.gt_verified, honeypot: ia.is_honeypot, mintAuthority: ia.mint_authority, freezeAuthority: ia.freeze_authority, devHolding: num(ia.developer_holding_percentage), website: ia.websites?.[0] || null, twitter: ia.twitter_handle || null, coingeckoCoinId: ia.coingecko_coin_id || null } : null,
      chain: chain ? { found: chain.found, program: chain.program, token2022: chain.token2022, supply: chain.supply, decimals: chain.decimals, mintAuthority: chain.mintAuthority, freezeAuthority: chain.freezeAuthority, extensions: chain.extensions, largest: chain.largest || null } : null,
    });
  }
  tokens.sort((a, b) => a.risk.score - b.risk.score || (b.pool.volume1h || 0) - (a.pool.volume1h || 0));
  const run = {
    generatedAt: new Date().toISOString(), durationMs: Date.now() - t0, network: 'solana', thresholds: THRESHOLDS,
    counts: { scanned: tokens.length, passed: tokens.filter((t) => t.risk.verdict === 'passed').length, caution: tokens.filter((t) => t.risk.verdict === 'caution').length, filtered: tokens.filter((t) => t.risk.verdict === 'filtered').length },
    api: { coingeckoCalls: stats.calls, byEndpoint: stats.byEndpoint, solanaRpcCalls: rpcStats.calls, solanaRpcRateLimited: rpcStats.limited, largestAccounts: largestStatus },
    tokens,
  };
  run.brief = writeBrief(run);
  if (persist) {
    fs.mkdirSync(path.join(DATA, 'briefs'), { recursive: true });
    fs.writeFileSync(path.join(DATA, 'latest.json'), JSON.stringify(run));
    fs.writeFileSync(path.join(DATA, 'briefs', run.generatedAt.slice(0, 10) + '.md'), run.brief.text + '\n');
  }
  log(`Done in ${(run.durationMs / 1000).toFixed(1)}s`);
  return run;
}

if (process.argv[1] && process.argv[1].endsWith('radar.js') && process.argv.includes('--once')) {
  runRadar({ log: console.error }).then((r) => console.log(r.brief.text)).catch((e) => { console.error(e.message); process.exit(1); });
}
