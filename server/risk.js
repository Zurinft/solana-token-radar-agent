// Rule-based risk scoring. Higher = more risk signals. Every point is traceable to a flag.
// These are data-quality / structure signals, not predictions and not advice.
import { holderCheck } from './holders.js';
export const THRESHOLDS = { filterAt: 40, cautionAt: 20 };

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

export function scoreToken({ pool, info, topHolders, chain }) {
  const flags = [];
  const add = (id, sev, pts, text, source) => flags.push({ id, sev, pts, text, source });
  const liq = num(pool.reserve_in_usd);
  const ageH = pool.pool_created_at ? (Date.now() - Date.parse(pool.pool_created_at)) / 3.6e6 : null;

  // --- Solana RPC (authoritative on-chain facts) ---
  if (chain?.found) {
    if (chain.mintAuthority) add('mint_auth', 'high', 25, 'Mint authority is still active: supply can be increased', 'Solana RPC');
    if (chain.freezeAuthority) add('freeze_auth', 'high', 20, 'Freeze authority is active: accounts can be frozen', 'Solana RPC');
    const ex = chain.extensions || [];
    if (ex.includes('permanentDelegate')) add('perm_delegate', 'high', 30, 'Token-2022 permanent delegate can move any holder\'s tokens', 'Solana RPC');
    if (ex.includes('transferHook')) add('transfer_hook', 'med', 12, 'Token-2022 transfer hook runs custom code on transfers', 'Solana RPC');
    const fee = chain.extensionState?.transferFeeConfig?.newerTransferFee?.transferFeeBasisPoints;
    if (fee > 0) add('transfer_fee', fee >= 500 ? 'high' : 'med', fee >= 500 ? 20 : 10, `Token-2022 transfer fee of ${(fee / 100).toFixed(2)}%`, 'Solana RPC');
    if (ex.includes('pausableConfig')) add('pausable', 'med', 12, 'Token-2022 pausable: transfers can be paused', 'Solana RPC');
    if (ex.includes('defaultAccountState') && chain.extensionState?.defaultAccountState?.accountState === 'frozen')
      add('default_frozen', 'high', 20, 'New token accounts start frozen', 'Solana RPC');
  } else {
    add('no_chain', 'med', 10, 'Mint account could not be read from Solana RPC', 'Solana RPC');
  }
  if (chain?.largest?.top1Pct != null && chain.largest.top1Pct > 30)
    add('chain_top1', 'med', 10, `Largest token account holds ${chain.largest.top1Pct.toFixed(1)}% of supply (may be a pool vault)`, 'Solana RPC');

  // --- CoinGecko onchain data ---
  if (liq !== null) {
    if (liq < 10_000) add('liq', 'high', 25, `Very thin liquidity: $${Math.round(liq).toLocaleString('en-US')} in pool reserves`, 'CoinGecko');
    else if (liq < 50_000) add('liq', 'med', 15, `Thin liquidity: $${Math.round(liq).toLocaleString('en-US')} in pool reserves`, 'CoinGecko');
    else if (liq < 100_000) add('liq', 'low', 6, `Modest liquidity: $${Math.round(liq).toLocaleString('en-US')}`, 'CoinGecko');
  } else add('liq', 'med', 10, 'No liquidity figure reported', 'CoinGecko');

  if (ageH !== null && ageH < 6) add('age', 'med', 10, `Pool is only ${ageH < 1 ? Math.max(1, Math.round(ageH * 60)) + ' min' : ageH.toFixed(1) + ' h'} old`, 'CoinGecko');

  const a = info?.attributes;
  if (a) {
    if (a.is_honeypot === 'yes') add('honeypot', 'high', 60, 'Flagged as a honeypot', 'CoinGecko');
    const gt = num(a.gt_score);
    if (gt !== null) {
      if (gt < 30) add('gt', 'med', 10, `Low GT Score (${gt.toFixed(0)}/100)`, 'CoinGecko');
      else if (gt < 50) add('gt', 'low', 5, `Middling GT Score (${gt.toFixed(0)}/100)`, 'CoinGecko');
    }
    if (a.holders?.count != null && a.holders.count < 100) add('holders', 'med', 8, `Only ${a.holders.count} holders`, 'CoinGecko');
    if (!a.websites?.length && !a.twitter_handle && !a.telegram_handle) add('noinfo', 'low', 5, 'No website or socials listed', 'CoinGecko');
  } else add('noinfo', 'med', 10, 'No token info returned', 'CoinGecko');

  // Holder Check (Dec 7): LP-excluded concentration, see server/holders.js
  const hc = holderCheck({ info, topHolders, chainLargest: chain?.largest });
  for (const f of hc.flags || []) add(f.id, f.sev, f.pts, f.text, 'CoinGecko · Holder Check');

  // pool activity
  const b = pool.transactions?.h1?.buys, s = pool.transactions?.h1?.sells;
  if (b != null && s != null && b + s > 50 && s / Math.max(b, 1) > 1.6) add('sells', 'low', 5, `Sells outnumber buys ${s}:${b} in the last hour`, 'CoinGecko');
  const v24 = num(pool.volume_usd?.h24);
  if (liq && v24 && v24 / liq > 60) add('turnover', 'low', 5, `24h volume is ${(v24 / liq).toFixed(0)}x pool liquidity`, 'CoinGecko');
  const ch = num(pool.price_change_percentage?.h24);
  if (ch !== null && Math.abs(ch) > 1000) add('swing', 'low', 5, `Extreme 24h price swing (${ch > 0 ? '+' : ''}${ch.toFixed(0)}%)`, 'CoinGecko');

  // cross-check CoinGecko vs on-chain
  if (chain?.found && a) {
    const cgM = a.mint_authority, cgF = a.freeze_authority;
    const mism = [];
    if ((cgM === 'no') !== !chain.mintAuthority && (cgM === 'no' || cgM === 'yes')) mism.push('mint authority');
    if ((cgF === 'no') !== !chain.freezeAuthority && (cgF === 'no' || cgF === 'yes')) mism.push('freeze authority');
    if (mism.length) add('mismatch', 'med', 8, `CoinGecko and Solana RPC disagree on ${mism.join(' & ')}`, 'Cross-check');
  }

  const score = Math.min(100, flags.reduce((t, f) => t + f.pts, 0));
  const verdict = score >= THRESHOLDS.filterAt ? 'filtered' : score >= THRESHOLDS.cautionAt ? 'caution' : 'passed';
  return { score, verdict, top10adj: hc.available ? hc.adjTop10 : null, holder: hc, flags: flags.sort((x, y) => y.pts - x.pts) };
}
