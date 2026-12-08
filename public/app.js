const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let TH = { filterAt: 40, cautionAt: 20 };
let data = null, filter = 'all', sortKey = 'default', sortDir = 1, pollTimer = null;

const usd = (n) => n == null ? '–' : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(0)}`;
const price = (p) => { if (p == null) return '–'; if (p >= 1) return '$' + p.toFixed(2); const d = Math.max(2, 2 - Math.floor(Math.log10(p))); return '$' + p.toFixed(Math.min(d + 1, 10)); };
const pct = (v) => v == null ? '<span class="mut">–</span>' : `<span class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '+' : ''}${Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(1)}%</span>`;
const age = (h) => h == null ? '–' : h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${h.toFixed(1)}h` : `${Math.round(h / 24)}d`;
const col = (s) => s >= TH.filterAt ? 'var(--red)' : s >= TH.cautionAt ? 'var(--amber)' : 'var(--green)';
const short = (a) => a ? a.slice(0, 4) + '…' + a.slice(-4) : '';
const BAD = /n[i1!]gg|fagg|retard|kike|chink|spic\b|tranny|rape|nazi|hitler|turd|\bcock\b|\bdick\b|pussy|cunt|shit|fuck|porn|nude|slut|whore|bitch|\bpenis\b|\bass\b|\.ass\b|\barse|\banal\b|\bsex|\btits?\b|\bcum\b|\bhoe\b|\bboob/i; // keep in sync with server/safe.js
const SAFE = new URLSearchParams(location.search).has('safe') || !/^(localhost|127\.|\[::1\])/.test(location.hostname); // safe mode is always on for the public site // ?safe=1 (used for recordings): logos only for CoinGecko-listed coins
const nm = (s) => BAD.test(s || '') ? '[name hidden]' : s;
const sym = (s) => BAD.test(s || '') ? '???' : s;
const showImg = (t) => t.image && !t.nsfw && !(SAFE && !t.cg?.coingeckoCoinId);
const avatar = (t, cls = 'av') => showImg(t) ? `<img src="${esc(t.image)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'av',textContent:'${esc(sym(t.symbol)[0] || '?')}'.replace(/[^\\w?]/g,'?')}))">` : `<div class="${cls}">${esc((sym(t.symbol)[0] || '?').toUpperCase())}</div>`;

function holderCell(t) {
  const h = t.holderCheck;
  if (!h?.available) return '<span class="mut">n/a</span>';
  const cls = h.level === 'whale-heavy' ? 'hb-whale' : h.level === 'elevated' ? 'hb-elev' : 'hb-ok';
  const label = h.level === 'whale-heavy' ? 'WHALE-HEAVY' : h.level === 'elevated' ? 'ELEVATED' : 'SPREAD';
  return `<div class="hcell"><b>${h.adjTop10.toFixed(1)}%</b><span class="hb ${cls}">${label}</span></div>`;
}

function authBadge(t) {
  const c = t.chain;
  if (!c?.found) return '<span class="ocb na">no data</span>';
  const mint = c.mintAuthority ? '<span class="ocb bad">Mint active</span>' : '<span class="ocb ok">Mint ✓</span>';
  const frz = c.freezeAuthority ? '<span class="ocb bad">Freeze active</span>' : '<span class="ocb ok">Freeze ✓</span>';
  return `<div class="oc">${mint}${frz}</div>`;
}

function render() {
  const d = data;
  if (!d) return;
  TH = d.thresholds;
  const c = d.counts;
  $('#stats').innerHTML = `
    <div class="stat"><small>Tokens scanned</small><b>${c.scanned}</b><em>trending + new pools</em></div>
    <div class="stat g"><small>Passed</small><b>${c.passed}</b><em>risk score &lt; ${d.thresholds.cautionAt}</em></div>
    <div class="stat a"><small>Caution</small><b>${c.caution}</b><em>score ${d.thresholds.cautionAt}–${d.thresholds.filterAt - 1}</em></div>
    <div class="stat r"><small>Filtered out</small><b>${c.filtered}</b><em>score ≥ ${d.thresholds.filterAt}</em></div>
    <div class="stat"><small>CoinGecko API calls</small><b>${d.api.coingeckoCalls}</b><em>Analyst plan · ${(d.durationMs / 1000).toFixed(1)}s scan</em></div>
    <div class="stat"><small>Solana RPC calls</small><b>${d.api.solanaRpcCalls}</b><em>on-chain mint checks</em></div>`;

  const chips = [['all', 'All'], ['trending', 'Trending'], ['new', 'New pools'], ['passed', 'Passed'], ['caution', 'Caution'], ['filtered', 'Filtered'], ['whale', 'Whale-heavy']];
  $('#chips').innerHTML = chips.map(([k, l]) => `<button class="chip ${filter === k ? 'on' : ''} ${k === 'whale' ? 'whale' : ''}" data-f="${k}">${l}${k === 'whale' ? ` <i>${d.tokens.filter((t) => t.holderCheck?.whaleHeavy).length}</i>` : ''}</button>`).join('');

  let rows = d.tokens.filter((t) => filter === 'all' || (filter === 'whale' ? t.holderCheck?.whaleHeavy : t.sources.includes(filter) || t.risk.verdict === filter));
  const keyf = { top10: (t) => (t.holderCheck?.available ? t.holderCheck.adjTop10 : -1), age: (t) => t.pool.ageHours, chg1h: (t) => t.pool.chg1h, chg24h: (t) => t.pool.chg24h, liq: (t) => t.pool.liquidity, vol1h: (t) => t.pool.volume1h, risk: (t) => t.risk.score, default: (t) => t.pool.volume1h };
  const dir = sortKey === 'default' ? -1 : sortDir;
  rows = [...rows].sort((a, b) => ((keyf[sortKey](a) ?? -1) - (keyf[sortKey](b) ?? -1)) * dir);
  document.querySelectorAll('th[data-k]').forEach((th) => th.classList.toggle('sorted', th.dataset.k === sortKey));

  $('#rows').innerHTML = rows.map((t) => {
    const p = t.pool;
    return `<tr class="row ${t.risk.verdict}" data-m="${esc(t.mint)}">
      <td><div class="tok">${avatar(t)}<div><b>${esc(sym(t.symbol))}${t.sources.includes('new') ? '<span class="src n">NEW</span>' : '<span class="src t">TRENDING</span>'}</b><small>${esc(nm(t.name))}</small></div></div></td>
      <td>${age(p.ageHours)}</td><td class="r">${pct(p.chg1h)}</td><td class="r">${pct(p.chg24h)}</td>
      <td class="r">${usd(p.liquidity)}</td><td class="r">${usd(p.volume1h)}</td>
      <td class="r">${holderCell(t)}</td>
      <td>${authBadge(t)}</td>
      <td><div class="risk"><span class="vb v-${t.risk.verdict}">${t.risk.verdict === 'passed' ? 'PASSED' : t.risk.verdict === 'caution' ? 'CAUTION' : 'FILTERED'}</span><div class="bar"><i style="width:${t.risk.score}%;background:${col(t.risk.score)}"></i></div><span class="sc">${t.risk.score}</span></div></td>
    </tr>`;
  }).join('') || '<tr><td colspan="9" class="mut" style="padding:30px;text-align:center">No tokens match this filter.</td></tr>';

  const b = d.brief.lines;
  $('#briefBody').innerHTML = `<h3>${esc(d.brief.title)}</h3>` + b.map((l, i) => {
    const last = i === b.length - 1;
    if (l.startsWith('•')) return `<p class="li">${esc(l)}</p>`;
    if (l.endsWith(':')) return `<p class="hd">${esc(l)}</p>`;
    return `<p class="${last ? 'foot' : ''}">${esc(l)}</p>`;
  }).join('');
  $('#statusText').textContent = `Live · scanned ${new Date(d.generatedAt).toISOString().slice(11, 16)} UTC${shared ? ' · shared scan, refreshed every ~10 min' : ''}`;
}

let shared = false; // public deployment: one shared, cached scan
function setBusy(s) {
  const busy = s?.running;
  $('#statusPill').classList.toggle('busy', !!busy);
  $('#scanBtn').disabled = !!busy;
  $('#scanBtn').textContent = busy ? 'Scanning…' : shared ? 'Reload' : 'Run scan';
  if (busy) $('#statusText').textContent = s.message || 'Scanning…';
  if (s?.error) $('#statusText').textContent = 'Scan failed: ' + s.error;
}

async function load() {
  const r = await fetch('/api/radar').then((r) => r.json());
  shared = !!r.cache?.shared;
  $('#scanBtn').title = shared ? 'Public demo: one shared scan, refreshed server-side about every 10 minutes' : '';
  setBusy(r.status);
  if (r.data && (!data || r.data.generatedAt !== data.generatedAt)) { data = r.data; render(); }
  if (!r.data && !r.status.running) $('#statusText').textContent = r.status.error ? 'Scan failed: ' + r.status.error : 'No data yet';
  if (r.status.running && !pollTimer) pollTimer = setInterval(load, 1500);
  if (!r.status.running && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
}

function openDrawer(mint) {
  const t = data.tokens.find((x) => x.mint === mint);
  if (!t) return;
  const c = t.chain, p = t.pool, g = t.cg;
  const flags = t.risk.flags.length ? t.risk.flags.map((f) => `<div class="flag sev-${f.sev}"><span class="pts">+${f.pts}</span><div>${esc(f.text)}<small>source: ${esc(f.source)}</small></div></div>`).join('') : '<div class="flag"><span class="pts ok-line">✓</span><div>No risk flags raised<small>all checks clean</small></div></div>';
  const yn = (v) => v ? '<b style="color:var(--red)">active</b>' : '<b class="ok-line">revoked</b>';
  $('#drawer').innerHTML = `
    <div class="dh">${avatar(t)}<div><h3>${esc(sym(t.symbol))}</h3><small>${esc(nm(t.name))} · ${esc(p.dex)}</small></div><button class="x" id="closeD">✕</button></div>
    <div class="big"><div class="n" style="color:${col(t.risk.score)}">${t.risk.score}</div><div><span class="vb v-${t.risk.verdict}">${t.risk.verdict.toUpperCase()}</span><div class="mut" style="margin-top:6px;font-size:12px">Risk score out of 100 · filtered at ${TH.filterAt}+</div></div></div>
    <div class="sec">Why this score</div>${flags}
    <div class="sec">On-chain facts · Solana RPC</div>
    <div class="kv">
      <div><small>Mint authority</small>${c?.found ? yn(c.mintAuthority) : '–'}</div>
      <div><small>Freeze authority</small>${c?.found ? yn(c.freezeAuthority) : '–'}</div>
      <div><small>Token program</small><b>${c?.found ? (c.token2022 ? 'Token-2022' : 'SPL Token') : '–'}</b></div>
      <div><small>On-chain supply</small><b>${c?.found ? Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(c.supply) : '–'}</b></div>
      <div><small>Supply × pool price</small><b>${usd(t.fdvChain)}</b></div>
      <div><small>CoinGecko FDV</small><b>${usd(p.fdv)}</b></div>
    </div>
    ${holderSection(t)}
    <div class="sec">Largest token accounts · live Solana RPC</div>
    <div id="largest">${c?.largest ? renderLargest(c.largest) : '<button class="btn2" id="lgBtn">Fetch getTokenLargestAccounts</button>'}</div>
    <div class="sec">Mint address</div><div class="mono">${esc(t.mint)}</div>
    <div class="sec">Links</div>
    <div class="links"><a target="_blank" rel="noopener" href="https://www.geckoterminal.com/solana/pools/${esc(p.address)}">GeckoTerminal pool</a><a target="_blank" rel="noopener" href="https://solscan.io/token/${esc(t.mint)}">Solscan token</a></div>
    <p class="mut" style="font-size:11px;margin-top:18px">Data signals only. Not financial advice.</p>`;
  $('#drawer').classList.add('on'); $('#scrim').classList.add('on');
  $('#closeD').onclick = closeDrawer;
  const lg = $('#lgBtn');
  if (lg) lg.onclick = async () => {
    lg.disabled = true; lg.textContent = 'Calling Solana RPC…';
    const r = await fetch('/api/largest/' + t.mint).then((r) => r.json());
    $('#largest').innerHTML = r.ok ? renderLargest(r) : `<p class="mut" style="font-size:12px">${esc(r.error)}. Set SOLANA_RPC_URL to your own RPC to enable this.</p>`;
  };
}
function holderSection(t) {
  const h = t.holderCheck, g = t.cg;
  if (!h?.available) return `<div class="sec">Holder check <span class="newtag">NEW</span></div><div class="flag"><span class="pts mut">–</span><div>No holder data yet<small>CoinGecko has not indexed holders for this token (common for brand-new pools)</small></div></div>`;
  const top10 = h.holders.slice(0, 10);
  const seg = h.holders.slice(0, 20).map((x) => `<i class="seg ${x.excluded ? 'lp' : (x.pct >= 15 ? 'over' : '')}" style="width:${Math.max(x.pct, 0.4)}%" title="#${x.rank} ${x.pct.toFixed(2)}%"></i>`).join('');
  const shown = h.holders.slice(0, 10);
  const maxp = Math.max(...shown.map((x) => x.pct), 1);
  const lvl = h.level === 'whale-heavy' ? 'v-filtered' : h.level === 'elevated' ? 'v-caution' : 'v-passed';
  return `<div class="sec">Holder check <span class="newtag">NEW</span> · CoinGecko top_holders</div>
    <div class="hc-top"><span class="vb ${lvl}">${h.level === 'whale-heavy' ? 'WHALE-HEAVY' : h.level === 'elevated' ? 'ELEVATED' : 'SPREAD OUT'}</span><small class="mut">${esc(h.reasons.join(' · ') || 'no single wallet or small group dominates')}</small></div>
    <div class="cmp">
      <div class="cr"><span>Raw top-10 <small>(incl. LP)</small></span><div class="track"><i class="raw" style="width:${Math.min(100, h.rawTop10)}%"></i></div><b>${h.rawTop10.toFixed(1)}%</b></div>
      <div class="cr"><span>Adjusted <small>(LP excluded)</small></span><div class="track"><i class="adj ${h.level === 'whale-heavy' ? 'bad' : ''}" style="width:${Math.min(100, h.adjTop10)}%"></i></div><b>${h.adjTop10.toFixed(1)}%</b></div>
    </div>
    <div class="stack" title="Top 20 wallets as a share of total supply">${seg}</div>
    <div class="legend"><span><i class="seg"></i>wallet</span><span><i class="seg lp"></i>LP / pool (excluded)</span><span><i class="seg over"></i>over 15%</span></div>
    <table class="hl hltab">${shown.map((x) => `<tr class="${x.excluded ? 'ex' : ''}"><td class="mut">#${x.rank}</td><td class="mono">${esc(short(x.address))}</td><td>${x.excluded ? '<span class="exb">LP · excluded</span>' : esc(x.label || '')}</td><td class="bcell"><div class="mb"><i style="width:${(x.pct / maxp) * 100}%"></i></div></td><td class="r">${x.pct.toFixed(2)}%</td></tr>`).join('')}</table>
    <div class="kv" style="margin-top:10px">
      <div><small>Holder count</small><b>${h.count != null ? h.count.toLocaleString('en-US') : '–'}</b></div>
      <div><small>Developer holding</small><b>${h.devHolding != null ? h.devHolding + '%' : '–'}</b></div>
      <div><small>Largest non-LP wallet</small><b>${h.top1Pct != null ? h.top1Pct.toFixed(2) + '%' : '–'}</b></div>
      <div><small>LP wallets in top 20</small><b>${h.lpTotal.toFixed(1)}% of supply</b></div>
    </div>
    <p class="mut" style="font-size:11px;margin:8px 0 0">Whale-heavy = top-10 non-LP wallets hold 40%+ or one non-LP wallet holds 15%+. Unlabelled wallets can be vaults or treasuries; the flag is a data signal, not a verdict.</p>`;
}
function renderLargest(l) {
  return `<p class="mut" style="font-size:12px;margin:0 0 6px">Top account: ${l.top1Pct != null ? l.top1Pct.toFixed(2) : '–'}% of supply · top 5: ${l.top5Pct.toFixed(1)}% (token accounts, may include pool vaults)</p><table class="hl">${l.accounts.slice(0, 6).map((a, i) => `<tr><td class="mut">#${i + 1}</td><td class="mono">${esc(short(a.account))}</td><td class="r">${a.pct != null ? a.pct.toFixed(2) + '%' : ''}</td></tr>`).join('')}</table>`;
}
function closeDrawer() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); }

document.addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'); if (chip) { filter = chip.dataset.f; render(); return; }
  const th = e.target.closest('th[data-k]'); if (th) { sortDir = sortKey === th.dataset.k ? -sortDir : (th.dataset.k === 'risk' || th.dataset.k === 'age' ? 1 : -1); sortKey = th.dataset.k; render(); return; }
  const row = e.target.closest('tr.row'); if (row) openDrawer(row.dataset.m);
});
$('#scrim').onclick = closeDrawer;
document.addEventListener('keydown', (e) => e.key === 'Escape' && closeDrawer());
$('#scanBtn').onclick = async () => { await fetch('/api/refresh', { method: 'POST' }); load(); };
load(); setInterval(load, 20000);
