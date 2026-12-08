// Holder Check (built Dec 7, 2026): concentration analysis that excludes liquidity-pool wallets.
//
// Inputs (CoinGecko onchain): tokens/{mint}/top_holders?holders=20 (labels + % of supply),
// tokens/{mint}/info (holder count, distribution, developer holding).
// Optional: Solana getTokenLargestAccounts (only when SOLANA_RPC_URL is set, or on demand in the UI).
//
// THRESHOLDS (picked from real scans of ~25 Solana tokens on Dec 7: healthy trending tokens had
// an LP-adjusted top-10 share of ~14-26% and a largest non-LP wallet of 2-7%; ZEC sat at ~34%; TRUMP
// had 88% with one unlabelled wallet at ~70%):
//   whale-heavy : adjusted top-10 >= 40%  OR  largest non-LP wallet >= 15%   (+20 risk, +25 if >=60% / >=30%)
//   elevated    : adjusted top-10 >= 30%  OR  largest non-LP wallet >= 10%   (+8 risk)
//   dev holding : developer wallet >= 10%                                    (+10 risk)
export const HOLDER_THRESHOLDS = { whaleTop10: 40, whaleTop10Severe: 60, whaleTop1: 15, whaleTop1Severe: 30, elevTop10: 30, elevTop1: 10, devHolding: 10 };

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
export const isLP = (label) => /(^|[^a-z])(lp|liquidity|pool)([^a-z]|$)/i.test(label || '');

export function holderCheck({ info, topHolders, chainLargest }) {
  const a = info?.attributes;
  const list = (topHolders?.attributes?.holders || []).map((h) => ({
    rank: h.rank, address: h.address, label: h.label || null, pct: num(h.percentage), excluded: isLP(h.label),
  })).filter((h) => h.pct !== null);
  if (!list.length) return { available: false, level: 'n/a', whaleHeavy: false, reasons: [], holders: [], count: a?.holders?.count ?? null, devHolding: num(a?.developer_holding_percentage) };

  const rawTop10 = list.slice(0, 10).reduce((t, h) => t + h.pct, 0);
  const lpInTop10 = list.slice(0, 10).filter((h) => h.excluded).reduce((t, h) => t + h.pct, 0);
  const nonLP = list.filter((h) => !h.excluded);
  const adjTop10 = nonLP.slice(0, 10).reduce((t, h) => t + h.pct, 0); // top 10 wallets that are NOT LP
  const top1 = nonLP[0] || null;
  const lpTotal = list.filter((h) => h.excluded).reduce((t, h) => t + h.pct, 0);
  const T = HOLDER_THRESHOLDS;
  const dev = num(a?.developer_holding_percentage);

  let level = 'ok';
  const reasons = [];
  if (adjTop10 >= T.whaleTop10 || (top1 && top1.pct >= T.whaleTop1)) level = 'whale-heavy';
  else if (adjTop10 >= T.elevTop10 || (top1 && top1.pct >= T.elevTop1)) level = 'elevated';
  if (adjTop10 >= T.whaleTop10) reasons.push(`top 10 non-LP wallets hold ${adjTop10.toFixed(1)}%`);
  else if (adjTop10 >= T.elevTop10) reasons.push(`top 10 non-LP wallets hold ${adjTop10.toFixed(1)}%`);
  if (top1 && top1.pct >= T.elevTop1) reasons.push(`largest non-LP wallet holds ${top1.pct.toFixed(1)}%${top1.label ? ' (' + top1.label + ')' : ' (unlabelled)'}`);

  const severe = adjTop10 >= T.whaleTop10Severe || (top1 && top1.pct >= T.whaleTop1Severe);
  const flags = [];
  if (level === 'whale-heavy') flags.push({ id: 'whale', sev: 'high', pts: severe ? 25 : 20, text: `Whale-heavy: ${reasons.join('; ')}` });
  else if (level === 'elevated') flags.push({ id: 'whale', sev: 'med', pts: 8, text: `Elevated concentration: ${reasons.join('; ')}` });
  if (dev !== null && dev >= T.devHolding) flags.push({ id: 'dev', sev: 'med', pts: 10, text: `Developer wallet holds ${dev.toFixed(1)}%` });

  return {
    available: true, level, whaleHeavy: level === 'whale-heavy', reasons, flags,
    rawTop10, lpInTop10, lpTotal, adjTop10, top1Pct: top1?.pct ?? null, top1Label: top1?.label ?? null, top1Address: top1?.address ?? null,
    devHolding: dev, count: a?.holders?.count ?? null, holders: list.slice(0, 20),
    onchain: chainLargest ? { top1Pct: chainLargest.top1Pct, top5Pct: chainLargest.top5Pct } : null,
  };
}
