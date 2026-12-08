// Rule-based plain-English brief. No LLM, no predictions, no advice.
const usd = (n) => n == null ? 'n/a' : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${Math.round(n)}`;
import { maskSym } from './safe.js';
const ok = maskSym;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function writeBrief(run) {
  const { tokens, generatedAt } = run;
  const date = new Date(generatedAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const passed = tokens.filter((t) => t.risk.verdict === 'passed');
  const caution = tokens.filter((t) => t.risk.verdict === 'caution');
  const filtered = tokens.filter((t) => t.risk.verdict === 'filtered');
  const lines = [];
  const reasonCount = {};
  for (const t of filtered) for (const f of t.risk.flags.filter((f) => f.sev === 'high')) reasonCount[f.id] = (reasonCount[f.id] || 0) + 1;
  const label = { mint_auth: 'an active mint authority', freeze_auth: 'an active freeze authority', liq: 'very thin liquidity', top10: 'heavy top-10 holder concentration', honeypot: 'a honeypot flag', perm_delegate: 'a Token-2022 permanent delegate', transfer_fee: 'a high transfer fee', default_frozen: 'frozen-by-default accounts', pausable: 'pausable transfers', whale: 'whale-heavy holder concentration' };
  const topReasons = Object.entries(reasonCount).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${label[k] || k} (${v})`);

  const title = `Solana Token Radar: daily brief for ${date}`;
  lines.push(`Scanned ${plural(tokens.length, 'token')} from Solana's trending and newly created DEX pools. ${plural(passed.length, 'token')} stayed under the caution line (risk score below ${run.thresholds.cautionAt}), ${caution.length} need${caution.length === 1 ? 's' : ''} caution, and ${filtered.length} ${filtered.length === 1 ? 'was' : 'were'} filtered out.`);
  if (topReasons.length) lines.push(`The most common reasons for filtering: ${topReasons.join(', ')}.`);

  const picks = [...passed].sort((a, b) => (b.pool.volume1h || 0) - (a.pool.volume1h || 0)).slice(0, 3);
  if (picks.length) {
    lines.push('Passed the risk filters and busiest in the last hour:');
    for (const t of picks) {
      const age = t.pool.ageHours < 1 ? '<1h old' : t.pool.ageHours < 48 ? `${t.pool.ageHours.toFixed(1)}h old` : `${Math.round(t.pool.ageHours / 24)}d old`;
      lines.push(`• ${ok(t.symbol)} (${ok(t.pool.name)}, ${t.pool.dex}): ${usd(t.pool.volume1h)} traded in 1h against ${usd(t.pool.liquidity)} of liquidity, pool ${age}, ${t.holders?.count != null ? t.holders.count.toLocaleString('en-US') + ' holders, ' : ''}risk score ${t.risk.score}/100.${t.chain?.found && !t.chain.mintAuthority && !t.chain.freezeAuthority ? ' Mint and freeze authority are both revoked on-chain.' : ''}`);
    }
  } else lines.push('No token passed the risk filters in this scan, which happens on busy launch days.');

  const worst = [...filtered].sort((a, b) => b.risk.score - a.risk.score).slice(0, 2);
  if (worst.length) {
    lines.push('Filtered out, with the reasons:');
    for (const t of worst) lines.push(`• ${ok(t.symbol)} (score ${t.risk.score}): ${t.risk.flags.slice(0, 3).map((f) => f.text).join('; ')}.`);
  }
  // Holder Check paragraph (Dec 7): only numbers from this run
  const withH = tokens.filter((t) => t.holderCheck?.available);
  if (withH.length) {
    const whales = withH.filter((t) => t.holderCheck.whaleHeavy);
    let line = `Holder check: ${withH.length} tokens had holder data, ${whales.length} ${whales.length === 1 ? 'is' : 'are'} whale-heavy (top 10 non-LP wallets hold 40% or more, or one non-LP wallet holds 15% or more).`;
    if (whales.length) { const w = [...whales].sort((a, b) => b.holderCheck.adjTop10 - a.holderCheck.adjTop10)[0]; line += ` Most concentrated: ${ok(w.symbol)}, top 10 non-LP wallets hold ${w.holderCheck.adjTop10.toFixed(1)}% and the largest holds ${w.holderCheck.top1Pct.toFixed(1)}%.`; }
    const cut = [...withH].sort((a, b) => (b.holderCheck.rawTop10 - b.holderCheck.adjTop10) - (a.holderCheck.rawTop10 - a.holderCheck.adjTop10))[0];
    if (cut && cut.holderCheck.rawTop10 - cut.holderCheck.adjTop10 >= 1) line += ` Excluding liquidity-pool wallets cut ${ok(cut.symbol)}'s top-10 share from ${cut.holderCheck.rawTop10.toFixed(1)}% to ${cut.holderCheck.adjTop10.toFixed(1)}%.`;
    lines.push(line);
  }
  const mism = tokens.filter((t) => t.risk.flags.some((f) => f.id === 'mismatch')).length;
  lines.push(`Method: pools and token details come from CoinGecko's onchain API; mint and freeze authority, supply and Token-2022 extensions are read straight from Solana RPC${mism ? `, and ${plural(mism, 'token')} showed a CoinGecko/RPC mismatch` : ''}.`);
  lines.push('This brief describes market structure and data signals only. It is not financial advice and makes no predictions.');
  return { title, lines, text: [title, '', ...lines].join('\n') };
}
