// Records the demo video: headed Chrome on a private Xvfb display + ffmpeg x11grab.
// DISPLAY=:97 must be a 1920x1080 Xvfb. Output: video/raw-capture.mp4 (+ video/scenes.json). No key is read here.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const URL_ = 'http://127.0.0.1:4177/?safe=1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sample = JSON.parse(fs.readFileSync('samples/first-call.json', 'utf8'));
fs.rmSync('/tmp/pw-prof-97', { recursive: true, force: true });

const ctx = await chromium.launchPersistentContext('/tmp/pw-prof-97', {
  executablePath: '/usr/bin/google-chrome', headless: false, viewport: null, ignoreDefaultArgs: ['--enable-automation'],
  args: ['--no-sandbox', `--app=${URL_}`, '--window-position=0,0', '--window-size=1600,900', '--force-device-scale-factor=1.2',
    '--hide-scrollbars', '--disable-infobars', '--noerrdialogs', '--no-first-run', '--disable-features=Translate'],
});
await sleep(1500);
const page = ctx.pages()[0];
await page.waitForSelector('tr.row');
await page.waitForTimeout(800);

// ---------- inject stage, overlay cards, caption, cursor ----------
await page.evaluate((sample) => {
  const css = document.createElement('style');
  css.textContent = `
  .tablewrap,.brief-body{max-height:455px!important}
  html,body{overflow:hidden!important;height:100%}#stage{position:fixed;inset:0;overflow:hidden;transition:transform 1.5s cubic-bezier(.45,0,.2,1);will-change:transform}#scroll{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;scroll-behavior:smooth}
  #cur{position:fixed;left:800px;top:760px;width:30px;height:30px;z-index:400;pointer-events:none;transition:left .95s cubic-bezier(.4,0,.2,1),top .95s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 3px 5px rgba(0,0,0,.6))}
  #cur.hide{opacity:0}
  .rip{position:fixed;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:3px solid #8dc647;z-index:399;pointer-events:none;animation:rip .6s ease-out forwards}
  @keyframes rip{to{transform:scale(4.5);opacity:0}}
  #cap{position:fixed;left:50%;bottom:34px;transform:translate(-50%,16px);z-index:300;display:flex;align-items:center;gap:16px;padding:13px 30px 13px 14px;border-radius:18px;background:rgba(7,11,9,.9);border:1.5px solid rgba(141,198,71,.6);box-shadow:0 14px 40px rgba(0,0,0,.55);font:700 29px/1.2 Inter,sans-serif;color:#f1f7f2;opacity:0;transition:opacity .45s,transform .45s;white-space:nowrap}
  #cap.on{opacity:1;transform:translate(-50%,0)}
  #cap b{background:#8dc647;color:#0b110d;border-radius:11px;padding:6px 14px;font-size:22px;letter-spacing:.04em}
  #cap b:empty{display:none}
  #cap:has(b:empty){padding-left:30px}
  .hi{outline:2.5px solid #8dc647;outline-offset:3px;box-shadow:0 0 28px rgba(141,198,71,.55)!important;transition:.3s}
  #vo .card{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(900px 480px at 80% 0%,rgba(141,198,71,.16),transparent 60%),radial-gradient(700px 400px at 0% 100%,rgba(141,198,71,.09),transparent 60%),linear-gradient(rgba(141,198,71,.045) 1px,transparent 1px) 0 0/48px 48px,linear-gradient(90deg,rgba(141,198,71,.045) 1px,transparent 1px) 0 0/48px 48px,#070b09;opacity:0;pointer-events:none;transition:opacity .6s;font-family:Inter,sans-serif;color:#eef5ef}
  #vo .card.on{opacity:1}
  .rise{opacity:0;transform:translateY(22px);transition:opacity .7s,transform .7s}.card.on .rise{opacity:1;transform:none}
  .d1{transition-delay:.15s!important}.d2{transition-delay:.45s!important}.d3{transition-delay:.8s!important}.d4{transition-delay:1.2s!important}
  .big-logo{width:150px;height:150px;margin-bottom:30px}
  .big-logo .r1{fill:none;stroke:#8dc647;stroke-opacity:.55;stroke-width:1.4}.big-logo .sweep{stroke:#8dc647;stroke-width:2;stroke-linecap:round;transform-origin:24px 24px;animation:spin 3.2s linear infinite}.big-logo .dot{fill:#8dc647}.big-logo .blip{fill:#a6dd5f;animation:blip 1.6s ease-in-out infinite}
  .t-h1{font-size:76px;font-weight:800;letter-spacing:-.02em;text-align:center;line-height:1.08;max-width:1300px}.t-h1 em{font-style:normal;color:#8dc647}
  .t-sub{font-size:34px;font-weight:600;color:#a6dd5f;margin-top:26px}
  .t-chip{margin-top:34px;display:flex;gap:14px}.t-chip span{border:1.5px solid rgba(141,198,71,.55);border-radius:999px;padding:9px 22px;font-size:22px;color:#cfe3b4;font-weight:600;background:rgba(141,198,71,.07)}
  .term{width:1240px;border-radius:18px;background:#0a0f0c;border:1.5px solid #243229;box-shadow:0 30px 80px rgba(0,0,0,.6);overflow:hidden}
  .term .bar{display:flex;gap:9px;align-items:center;padding:14px 18px;background:#121a15;border-bottom:1px solid #243229;font:600 16px Inter;color:#8a9b90}
  .term .bar i{width:13px;height:13px;border-radius:50%;background:#2c3a31}.term .bar span{margin-left:12px}
  .term pre{margin:0;padding:26px 30px 30px;font:500 20.5px/1.55 "JetBrains Mono","DejaVu Sans Mono",monospace;color:#d6e6d9;white-space:pre-wrap;min-height:430px}
  .term .g{color:#8dc647}.term .k{color:#8fbaff}.term .s{color:#e9c46a}.term .m{color:#6e8076}.term .y{background:rgba(141,198,71,.2);color:#d6f5a8;padding:1px 6px;border-radius:5px}
  .caret{display:inline-block;width:11px;height:22px;background:#8dc647;vertical-align:-4px;animation:blip 1s steps(2) infinite}
  .flow-h{font-size:54px;font-weight:800;letter-spacing:-.02em;margin-bottom:46px}.flow-h em{font-style:normal;color:#8dc647}
  .steps{display:flex;gap:18px;align-items:stretch}
  .st{width:340px;background:linear-gradient(180deg,#101812,#0c120e);border:1.5px solid #243229;border-radius:20px;padding:28px 26px;min-height:300px}
  .st .n{width:54px;height:54px;border-radius:50%;background:rgba(141,198,71,.15);border:2px solid #8dc647;color:#a6dd5f;font-weight:800;font-size:26px;display:grid;place-items:center;margin-bottom:18px}
  .st h3{margin:0 0 10px;font-size:36px;font-weight:800;color:#a6dd5f}.st p{margin:0 0 18px;font-size:23px;line-height:1.35;color:#d7e3da;font-weight:500}
  .st code{display:block;font:500 15px/1.45 "JetBrains Mono","DejaVu Sans Mono",monospace;color:#8a9b90}
  .ar{align-self:center;color:#8dc647;font-size:40px;font-weight:700}
  .end-h{font-size:64px;font-weight:800;text-align:center;letter-spacing:-.02em;line-height:1.12}.end-h em{font-style:normal;color:#8dc647}
  .end-l{margin-top:24px;font-size:34px;font-weight:600;color:#a6dd5f}
  .end-s{margin-top:40px;font-size:22px;color:#8a9b90;font-weight:500}
  .pbadge{margin-top:34px;display:flex;align-items:center;gap:14px;font-size:28px;font-weight:700;color:#eaf5dc;border:1.5px solid rgba(141,198,71,.55);padding:12px 26px;border-radius:16px;background:rgba(141,198,71,.08)}
  `;
  document.head.appendChild(css);
  // wrap page content in a zoomable stage
  const stage = document.createElement('div'); stage.id = 'stage';
  const scr = document.createElement('div'); scr.id = 'scroll'; stage.appendChild(scr);
  [...document.body.children].forEach((c) => { if (c.tagName !== 'SCRIPT' && !c.classList.contains('scrim') && !c.classList.contains('drawer') && !c.classList.contains('bg-glow')) scr.appendChild(c); });
  document.body.insertBefore(stage, document.body.firstChild);
  const logo = `<svg class="big-logo" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" class="r1"/><circle cx="24" cy="24" r="13" class="r1"/><circle cx="24" cy="24" r="5" class="r1"/><path d="M24 24 L42 12" class="sweep"/><circle cx="24" cy="24" r="2.4" class="dot"/><circle cx="35" cy="17" r="2" class="blip"/></svg>`;
  const pools = sample.response_trimmed.first_3;
  const poolJson = pools.map((p) => `    { <span class="k">"name"</span>: <span class="s">"${p.name}"</span>, <span class="k">"dex"</span>: <span class="s">"${p.dex}"</span>,\n      <span class="k">"reserve_in_usd"</span>: <span class="s">"${Number(p.reserve_in_usd).toFixed(0)}"</span>, <span class="k">"volume_usd_h1"</span>: <span class="s">"${Number(p.volume_usd_h1).toFixed(0)}"</span> }`).join(',\n');
  window.__resp = `<span class="m">// response (trimmed)</span>\n{\n  <span class="k">"pools_returned"</span>: <span class="y">${sample.response_trimmed.pools_returned}</span>,\n  <span class="k">"first_3"</span>: [\n${poolJson}\n  ]\n}`;
  window.__cmd = `curl "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools?duration=1h" \\\n  -H "x-cg-pro-api-key: <YOUR_KEY>"`;
  const vo = document.createElement('div'); vo.id = 'vo';
  vo.innerHTML = `
  <div class="card on" id="c-title">${logo.replace('big-logo', 'big-logo rise')}
    <div class="t-h1 rise d1">I built a <em>Solana Token Radar</em> Agent</div>
    <div class="t-sub rise d2">CoinGecko × Superteam Long Tail hackathon</div>
    <div class="t-chip rise d3"><span>AI Agents track</span><span>Powered by CoinGecko API</span></div></div>
  <div class="card" id="c-api"><div class="term rise"><div class="bar"><i></i><i></i><i></i><span>first-api-call.sh</span></div><pre id="termout"></pre></div></div>
  <div class="card" id="c-flow"><div class="flow-h rise">How the agent <em>works</em></div><div class="steps">
    <div class="st rise d1"><div class="n">1</div><h3>Observe</h3><p>Watch trending and new Solana pools</p><code>/onchain/networks/solana/<br>trending_pools · new_pools</code></div><div class="ar rise d1">→</div>
    <div class="st rise d2"><div class="n">2</div><h3>Verify</h3><p>Check each token with CoinGecko data and the Solana chain</p><code>/tokens/{mint}/info · top_holders<br>getMultipleAccounts</code></div><div class="ar rise d2">→</div>
    <div class="st rise d3"><div class="n">3</div><h3>Decide</h3><p>Score the risk from 0 to 100 and filter the riskiest</p><code>rule-based<br>every point has a visible flag</code></div><div class="ar rise d3">→</div>
    <div class="st rise d4"><div class="n">4</div><h3>Report</h3><p>Write a plain-English daily brief</p><code>no predictions<br>no advice</code></div></div></div>
  <div class="card" id="c-end">${logo.replace('big-logo', 'big-logo rise')}
    <div class="end-h rise d1">Built with <em>@coingecko_api</em> data on Solana</div>
    <div class="end-l rise d2">@superteam Long Tail hackathon</div>
    <div class="pbadge rise d3">Powered by CoinGecko API</div>
    <div class="end-s rise d4">Built by @zuri_nft · Data signals only. Not financial advice.</div></div>`;
  document.body.appendChild(vo);
  const cap = document.createElement('div'); cap.id = 'cap'; cap.innerHTML = '<b></b><span></span>'; document.body.appendChild(cap);
  const cur = document.createElement('div'); cur.id = 'cur'; cur.className = 'hide';
  cur.innerHTML = `<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 2 L3 19 L8 14.6 L11.4 22 L14.2 20.8 L10.9 13.5 L17.5 13.2 Z" fill="#fff" stroke="#0b110d" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  document.body.appendChild(cur);

  const $ = (s) => document.querySelector(s);
  window.V = {
    card(id, on) { $('#' + id).classList.toggle('on', on); },
    cap(text, tag = '') { const c = $('#cap'); c.classList.remove('on'); setTimeout(() => { c.querySelector('b').textContent = tag; c.querySelector('span').textContent = text; c.classList.add('on'); }, 260); },
    capOff() { $('#cap').classList.remove('on'); },
    zoom(x, y, s) { const st = $('#stage'); st.style.transformOrigin = `${x}px ${y}px`; st.style.transform = `scale(${s})`; },
    rect(sel, idx = 0) { const e = idx === -1 ? sel : document.querySelectorAll(sel)[idx]; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; },
    cursor(x, y) { const c = $('#cur'); c.classList.remove('hide'); c.style.left = x - 5 + 'px'; c.style.top = y - 3 + 'px'; },
    ripple(x, y) { const r = document.createElement('div'); r.className = 'rip'; r.style.left = x + 'px'; r.style.top = y + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 700); },
    async type(sel, html, ms, raw) { const el = $(sel); const text = html; for (let i = 1; i <= text.length; i++) { el.innerHTML = text.slice(0, i) + '<span class="caret"></span>'; await new Promise((r) => setTimeout(r, ms)); } el.innerHTML = text; },
  };
}, sample);

// ---------- helpers ----------
const scenes = [];
let t0 = 0;
const mark = (name) => { const t = (Date.now() - t0) / 1000; scenes.push({ t: +t.toFixed(1), name }); console.log(t.toFixed(1), name); };
const cap = (t, tag) => page.evaluate(([t, tag]) => V.cap(t, tag), [t, tag || '']);
const capOff = () => page.evaluate(() => V.capOff());
async function moveTo(sel, idx = 0, wait = 1050) {
  const r = await page.evaluate(([s, i]) => V.rect(s, i), [sel, idx]);
  await page.evaluate(([x, y]) => V.cursor(x, y), [r.x, r.y]);
  await sleep(wait); await page.mouse.move(r.x, r.y); await sleep(120);
  return r;
}
async function click(sel, idx = 0) {
  const r = await moveTo(sel, idx);
  await page.evaluate(([x, y]) => V.ripple(x, y), [r.x, r.y]);
  await page.mouse.click(r.x, r.y);
  await sleep(250);
}
const zoom = (x, y, s) => page.evaluate(([x, y, s]) => V.zoom(x, y, s), [x, y, s]);

// ---------- start recording ----------
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'x11grab', '-framerate', '30', '-video_size', '1920x1080', '-draw_mouse', '0', '-i', ':97',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '14', '-pix_fmt', 'yuv420p', 'video/raw-capture.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
await sleep(1200);
t0 = Date.now();

// 1) title
mark('title');
await page.evaluate(() => V.card('c-title', false)); await page.evaluate(() => V.card('c-title', true));
await sleep(3600);

// 2) first API call
mark('first-api-call');
await page.evaluate(() => { V.card('c-title', false); V.card('c-api', true); });
await sleep(700);
await cap('My first CoinGecko API call', 'STEP 1');
await page.evaluate(() => { document.querySelector('#termout').innerHTML = '<span class="g">$</span> '; });
// typing helper was given html; do it char-safe by revealing progressively instead:
await page.evaluate(async () => {
  const el = document.querySelector('#termout');
  const cmd = '<span class="g">$</span> <span class="g">curl</span> <span class="s">"https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools?duration=1h"</span> \\\n  -H <span class="s">"x-cg-pro-api-key: &lt;YOUR_KEY&gt;"</span>';
  const plain = cmd.replace(/<[^>]+>/g, '');
  // progressive reveal by visible-character count, preserving tags
  const vis = (n) => { let out = '', count = 0, inTag = false; for (const ch of cmd) { if (ch === '<') inTag = true; if (inTag) out += ch; else if (count < n) { out += ch; if (ch === '&') { /* entity handled below */ } count++; } if (ch === '>') inTag = false; } return out; };
  const total = cmd.replace(/<[^>]+>/g, '').length;
  for (let n = 0; n <= total; n += 3) { el.innerHTML = vis(n) + '<span class="caret"></span>'; await new Promise((r) => setTimeout(r, 22)); }
  el.innerHTML = cmd;
});
await sleep(700);
await page.evaluate(() => { const el = document.querySelector('#termout'); el.innerHTML += '\n\n' + window.__resp; });
await cap('20 trending Solana pools came back', 'RESULT');
await sleep(3300);
await cap('Pool, liquidity and volume: live onchain data', 'DATA');
await sleep(2400);

// 3) live app
mark('live-app');
await capOff();
await page.evaluate(() => V.card('c-api', false));
await sleep(900);
await cap('Now the live agent', 'DEMO');
await sleep(1300);
await cap('It scans trending and new Solana pools', 'OBSERVE');
await click('#scanBtn');
await page.waitForFunction(() => !document.querySelector('#scanBtn').disabled, null, { timeout: 30000 });
await sleep(900);
const counts = await page.evaluate(() => { const s = [...document.querySelectorAll('.stat b')].map((b) => b.textContent); const em = document.querySelector('.stat:nth-child(5) em').textContent; return { scanned: s[0], passed: s[1], caution: s[2], filtered: s[3], secs: (em.match(/([\d.]+)s scan/) || [])[1] }; });
mark('stats');
const secs = counts.secs ? `${Number(counts.secs).toFixed(1)}s` : null;
await cap(`${counts.scanned} tokens checked${secs ? ' in ' + secs : ''}`, 'RESULT');
await sleep(2000);
await cap(`${counts.passed} passed · ${counts.caution} caution · ${counts.filtered} filtered out`, 'RESULT');
for (const i of [1, 2, 3]) {
  await page.evaluate((i) => document.querySelectorAll('.stat')[i].classList.add('hi'), i);
  await sleep(750);
  await page.evaluate((i) => document.querySelectorAll('.stat')[i].classList.remove('hi'), i);
}

mark('table');
await page.evaluate(() => document.querySelector('#scroll').scrollTo({ top: 250, behavior: 'smooth' }));
await sleep(900);
const tTop = (await page.evaluate(() => V.rect('.tablecard', 0))).y - (await page.evaluate(() => V.rect('.tablecard', 0))).h / 2 - 6;
await zoom(0, tTop, 1.3);
await cap('Every token gets a risk score from 0 to 100', 'DECIDE');
await sleep(1800);
await click('th[data-k="risk"]');
await sleep(700);
await click('th[data-k="risk"]');
await sleep(1500);
await cap('Thin, brand-new pools get filtered out', 'FILTER');
await click('.chip[data-f="filtered"]');
await sleep(2700);
await click('.chip[data-f="all"]');
await sleep(300);

mark('drawer');
await zoom(0, tTop, 1.0);
await cap('Open a token to see why it scored that way', 'VERIFY');
await sleep(500);
// pick a token with an active mint authority if there is one
const rowIdx = await page.evaluate(() => { const rows = [...document.querySelectorAll('tr.row')]; const i = rows.findIndex((r) => r.textContent.includes('Mint active')); return i < 0 ? 0 : i; });
await page.evaluate((i) => { const r = document.querySelectorAll('tr.row')[i]; const w = document.querySelector('.tablewrap'); w.scrollTo({ top: Math.max(0, r.offsetTop - 120), behavior: 'smooth' }); }, rowIdx);
await sleep(900);
await click('tr.row', rowIdx);
await sleep(1200);
await cap('Mint authority is read straight from Solana', 'ON-CHAIN');
await page.evaluate(() => { const k = document.querySelector('.drawer .kv'); k.children[0].classList.add('hi'); k.children[1].classList.add('hi'); });
await sleep(2800);
await page.evaluate(() => { const k = document.querySelector('.drawer .kv'); k.children[0].classList.remove('hi'); k.children[1].classList.remove('hi'); k.children[4].classList.add('hi'); k.children[5].classList.add('hi'); });
await cap('CoinGecko data is cross-checked on-chain', 'CROSS-CHECK');
await sleep(3000);
await page.evaluate(() => document.querySelectorAll('.drawer .kv')[0].querySelectorAll('.hi').forEach((e) => e.classList.remove('hi')));
await click('#closeD');
await sleep(700);

mark('brief');
await zoom(1600, tTop, 1.35);
await cap('The agent writes a plain-English daily brief', 'REPORT');
await sleep(1300);
await page.evaluate(() => document.querySelector('.brief-body').scrollTo({ top: 220, behavior: 'smooth' }));
await sleep(2300);
await page.evaluate(() => document.querySelector('.brief-body').scrollTo({ top: 0, behavior: 'smooth' }));
await sleep(1000);
await zoom(1600, tTop, 1.0);
await sleep(900);
await page.evaluate(() => document.querySelector('#scroll').scrollTo({ top: 99999, behavior: 'smooth' }));
await cap('Powered by CoinGecko API + Solana RPC', 'DATA');
await sleep(3000);
await capOff();
await page.evaluate(() => { document.querySelector('#cur').classList.add('hide'); });

// 4) agent flow card
mark('agent-flow');
await page.evaluate(() => V.card('c-flow', true));
await sleep(6800);

// 5) end card
mark('end');
await page.evaluate(() => { V.card('c-flow', false); V.card('c-end', true); });
await sleep(4600);
mark('stop');
ff.stdin.write('q');
await new Promise((r) => ff.on('close', r));
fs.writeFileSync('video/scenes.json', JSON.stringify(scenes, null, 1));
await ctx.close();
console.log('done');
