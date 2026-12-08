// Records the demo video: headed Chrome on a private Xvfb display + ffmpeg x11grab.
// DISPLAY=:97 must be a 1920x1080 Xvfb. Output: video/raw-capture.mp4 (+ video/scenes.json). No key is read here.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const URL_ = 'http://127.0.0.1:4177/?safe=1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const radar = await fetch(URL_.replace('/?safe=1', '') + '/api/radar').then((r) => r.json());
const sample = (() => { const T = radar.data.tokens.filter((t) => t.holderCheck?.available); const w = [...T].sort((a, b) => (b.holderCheck.top1Pct || 0) - (a.holderCheck.top1Pct || 0))[0]; return { sym: w.symbol, top1: w.holderCheck.top1Pct, adj: w.holderCheck.adjTop10, level: w.holderCheck.level, holders: w.holderCheck.holders.slice(0, 12).map((h) => ({ pct: h.pct, ex: h.excluded })) }; })();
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

  .t-badge{font-size:24px;font-weight:800;letter-spacing:.14em;color:#0b110d;background:#8dc647;border-radius:10px;padding:6px 18px;margin-bottom:22px}
  .pbar{display:flex;width:1240px;height:74px;border-radius:16px;overflow:hidden;background:#17211b;gap:2px;margin-top:10px;box-shadow:0 20px 60px rgba(0,0,0,.5)}
  .pbar i{display:block;height:100%;background:#8dc647;opacity:.9}.pbar i.lp{background:repeating-linear-gradient(45deg,#4b5a51,#4b5a51 6px,#37433b 6px,#37433b 12px);opacity:1}.pbar i.over{background:#ff5d5d;opacity:1}
  .pleg{display:flex;gap:30px;margin-top:20px;font-size:22px;color:#a9b8ae;font-weight:600}.pleg i{display:inline-block;width:20px;height:20px;border-radius:5px;background:#8dc647;margin-right:10px;vertical-align:-3px}.pleg i.lp{background:repeating-linear-gradient(45deg,#4b5a51,#4b5a51 4px,#37433b 4px,#37433b 8px)}.pleg i.over{background:#ff5d5d}
  .pnote{margin-top:44px;font-size:34px;font-weight:600;color:#e7f0e9;text-align:center}.pnote b{color:#ff7a7a}
  .lessons{display:flex;flex-direction:column;gap:20px;width:1320px}
  .les{display:flex;gap:22px;align-items:center;background:linear-gradient(180deg,#101812,#0c120e);border:1.5px solid #243229;border-radius:18px;padding:22px 28px;font-size:30px;font-weight:600;line-height:1.3;color:#e7f0e9;opacity:0;transform:translateY(18px);transition:opacity .6s,transform .6s}.les.on{opacity:1;transform:none}
  .les .n{flex:none;width:50px;height:50px;border-radius:50%;background:rgba(141,198,71,.15);border:2px solid #8dc647;color:#a6dd5f;font-weight:800;font-size:24px;display:grid;place-items:center}.les em{font-style:normal;color:#a6dd5f}
  table.colhi td:nth-child(7),table.colhi th:nth-child(7){background:rgba(141,198,71,.14);box-shadow:inset 0 0 0 1px rgba(141,198,71,.5)}
  #drawer{scroll-behavior:smooth}
  `;
  document.head.appendChild(css);
  // wrap page content in a zoomable stage
  const stage = document.createElement('div'); stage.id = 'stage';
  const scr = document.createElement('div'); scr.id = 'scroll'; stage.appendChild(scr);
  [...document.body.children].forEach((c) => { if (c.tagName !== 'SCRIPT' && !c.classList.contains('scrim') && !c.classList.contains('drawer') && !c.classList.contains('bg-glow')) scr.appendChild(c); });
  document.body.insertBefore(stage, document.body.firstChild);
  const logo = `<svg class="big-logo" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21" class="r1"/><circle cx="24" cy="24" r="13" class="r1"/><circle cx="24" cy="24" r="5" class="r1"/><path d="M24 24 L42 12" class="sweep"/><circle cx="24" cy="24" r="2.4" class="dot"/><circle cx="35" cy="17" r="2" class="blip"/></svg>`;
  const vo = document.createElement('div'); vo.id = 'vo';
  vo.innerHTML = `
  <div class="card on" id="c-title">${logo.replace('big-logo', 'big-logo rise')}
    <div class="t-badge rise d1">DAY 2</div>
    <div class="t-h1 rise d1">Day 2: <em>holder check</em></div>
    <div class="t-sub rise d2">Solana Token Radar · CoinGecko × Superteam Long Tail</div>
    <div class="t-chip rise d3"><span>AI Agents track</span><span>Powered by CoinGecko API</span></div></div>
  <div class="card" id="c-problem">
    <div class="flow-h rise">A few wallets can hold <em>most of the supply</em></div>
    <div class="pbar rise d1">${sample.holders.map((h, k) => `<i class="${h.ex ? 'lp' : (h.pct >= 15 ? 'over' : '')}" style="width:${Math.max(h.pct, 0.5)}%"></i>`).join('')}</div>
    <div class="pleg rise d2"><span><i></i>wallet</span><span><i class="lp"></i>LP / pool wallet</span><span><i class="over"></i>wallet over 15%</span></div>
    <div class="pnote rise d3">${sample.sym}: the largest non-LP wallet holds <b>${sample.top1.toFixed(1)}%</b> of supply (CoinGecko top_holders)</div></div>
  <div class="card" id="c-lesson"><div class="flow-h rise">What I <em>learned</em></div><div class="lessons" id="lessons"></div></div>
  <div class="card" id="c-end">${logo.replace('big-logo', 'big-logo rise')}
    <div class="end-h rise d1"><em>@coingecko_api</em> data on Solana</div>
    <div class="end-l rise d2">@superteam Long Tail · Built by @zuri_nft</div>
    <div class="pbadge rise d3">Powered by CoinGecko API</div>
    <div class="end-s rise d4">Data signals only. Not financial advice.</div></div>`;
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
async function moveTo(sel, idx = 0, wait = 820) {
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
async function clickChip(f) {
  await click(`.chip[data-f="${f}"]`);
  const on = await page.evaluate(() => document.querySelector('.chip.on')?.dataset.f);
  if (on !== f) { console.log('chip click fallback', f, on); await page.evaluate((f) => document.querySelector(`.chip[data-f="${f}"]`).click(), f); }
}
const zoom = (x, y, s) => page.evaluate(([x, y, s]) => V.zoom(x, y, s), [x, y, s]);

// ---------- start recording ----------
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'x11grab', '-framerate', '30', '-video_size', '1920x1080', '-draw_mouse', '0', '-i', ':97',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '14', '-pix_fmt', 'yuv420p', 'video/raw-post2.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
await sleep(1200);
t0 = Date.now();


const radarNow = () => page.evaluate(() => data);
const flash = (sel, idx, on) => page.evaluate(([sel, idx, on]) => { const els = document.querySelectorAll(sel); (idx === 'all' ? [...els] : [els[idx]]).forEach((e) => e && e.classList.toggle('hi', on)); }, [sel, idx, on]);

// 1) title
mark('title');
await page.evaluate(() => V.card('c-title', false)); await page.evaluate(() => V.card('c-title', true));
await sleep(3000);

// 2) problem
mark('problem');
await page.evaluate(() => { V.card('c-title', false); V.card('c-problem', true); });
await sleep(800);
await cap('A few wallets can hold most of the supply', 'PROBLEM');
await sleep(3600);

// 3) live scan
mark('live-scan');
await capOff();
await page.evaluate(() => V.card('c-problem', false));
await sleep(800);
await cap('Live scan: the agent now checks holders too', 'LIVE');
await click('#scanBtn');
await page.waitForFunction(() => !document.querySelector('#scanBtn').disabled, null, { timeout: 30000 });
await sleep(900);
const d0 = await radarNow();
await page.evaluate(() => document.querySelector('#scroll').scrollTo({ top: 250, behavior: 'smooth' }));
await sleep(900);
const tTop = await page.evaluate(() => { const r = V.rect('.tablecard', 0); return r.y - r.h / 2 - 6; });
await zoom(0, tTop, 1.25);
await page.evaluate(() => document.querySelector('#tbl').classList.add('colhi'));
await cap('New Holders column: top-10 share without LP wallets', 'NEW');
await sleep(3300);
await page.evaluate(() => document.querySelector('#tbl').classList.remove('colhi'));

// 4) drawer: token where excluding LP changes the number most
mark('drawer');
await zoom(0, tTop, 1.0);
const pick = await page.evaluate(() => { const T = data.tokens.map((t, i) => ({ m: t.mint, s: t.symbol, h: t.holderCheck })).filter((x) => x.h?.available); T.sort((a, b) => (b.h.rawTop10 - b.h.adjTop10) - (a.h.rawTop10 - a.h.adjTop10)); const x = T[0]; return { mint: x.m, sym: x.s, raw: x.h.rawTop10, adj: x.h.adjTop10 }; });
console.log('drawer token', pick.sym, pick.raw.toFixed(1), pick.adj.toFixed(1));
const idx = await page.evaluate((m) => { const rows = [...document.querySelectorAll('tr.row')]; return rows.findIndex((r) => r.dataset.m === m); }, pick.mint);
await cap('Open any token to see its holders', 'HOLDERS');
await page.evaluate((i) => { const r = document.querySelectorAll('tr.row')[i]; const w = document.querySelector('.tablewrap'); w.scrollTo({ top: Math.max(0, r.offsetTop - 140), behavior: 'smooth' }); }, idx);
await sleep(900);
await click('tr.row', idx);
await sleep(800);
await page.evaluate(() => { const sec = document.querySelector('.newtag').closest('.sec'); document.querySelector('#drawer').scrollTo({ top: sec.offsetTop - 16, behavior: 'smooth' }); });
await sleep(900);
await cap('LP wallets are greyed out and excluded', 'LP EXCLUDED');
await flash('.exb', 'all', true);
await sleep(2700);
await flash('.exb', 'all', false);
await cap(`Top-10 share: ${pick.raw.toFixed(1)}% raw, ${pick.adj.toFixed(1)}% without LP`, 'RAW vs ADJUSTED');
await flash('.cmp .cr', 'all', true);
await sleep(3000);
await flash('.cmp .cr', 'all', false);
await click('#closeD');
await sleep(600);

// 5) whale-heavy chip
mark('whale-chip');
const nWhale = await page.evaluate(() => data.tokens.filter((t) => t.holderCheck?.whaleHeavy).length);
await cap('Whale-heavy filter: top 10 wallets hold 40%+, or one holds 15%+', 'FILTER');
await clickChip('whale');
await sleep(3000);
await clickChip('all');
await sleep(200);

// 6) brief
mark('brief');
await zoom(1600, tTop, 1.3);
await cap('The daily brief now mentions holders', 'BRIEF');
await sleep(900);
await page.evaluate(() => { const b = document.querySelector('.brief-body'); const p = [...b.querySelectorAll('p')].find((x) => x.textContent.startsWith('Holder check')); if (p) { b.scrollTo({ top: p.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - 90, behavior: 'smooth' }); p.classList.add('hi'); } });
await sleep(3300);
await page.evaluate(() => document.querySelectorAll('.brief-body .hi').forEach((e) => e.classList.remove('hi')));
await zoom(1600, tTop, 1.0);
await capOff();
await page.evaluate(() => { document.querySelector('#cur').classList.add('hide'); });
await sleep(300);

// 7) lesson card (numbers computed from this run)
mark('lesson');
const L = await page.evaluate(() => { const T = data.tokens.filter((t) => t.holderCheck?.available); const lp = [...T].sort((a, b) => (b.holderCheck.rawTop10 - b.holderCheck.adjTop10) - (a.holderCheck.rawTop10 - a.holderCheck.adjTop10))[0]; const w = [...T].filter((t) => t.holderCheck.whaleHeavy).sort((a, b) => b.holderCheck.top1Pct - a.holderCheck.top1Pct)[0]; return { lp: { s: lp.symbol, raw: lp.holderCheck.rawTop10, adj: lp.holderCheck.adjTop10 }, w: w ? { s: w.symbol, top1: w.holderCheck.top1Pct, lab: w.holderCheck.top1Label } : null }; });
await page.evaluate((L) => {
  const rows = [
    `LP wallets inflate concentration: <em>${L.lp.s}</em> showed a ${L.lp.raw.toFixed(1)}% top-10 share, but ${L.lp.adj.toFixed(1)}% once LP wallets are excluded.`,
    `Public Solana RPC rate-limited the holder calls, so holder data comes from <em>CoinGecko top_holders</em>.`,
    L.w ? `Big unlabelled wallets still count: <em>${L.w.s}</em> has one at ${L.w.top1.toFixed(1)}%. It may be a vault, so this is a signal, not a verdict.` : `Unlabelled big wallets may be vaults, so a flag is a signal, not a verdict.`,
  ];
  document.querySelector('#lessons').innerHTML = rows.map((t, i) => `<div class="les"><div class="n">${i + 1}</div><div>${t}</div></div>`).join('');
}, L);
await page.evaluate(() => V.card('c-lesson', true));
await sleep(600);
for (let i = 0; i < 3; i++) { await page.evaluate((i) => document.querySelectorAll('.les')[i].classList.add('on'), i); await sleep(i === 2 ? 2800 : 1900); }
await sleep(100);

// 8) end
mark('end');
await page.evaluate(() => { V.card('c-lesson', false); V.card('c-end', true); });
await sleep(3500);
mark('stop');
ff.stdin.write('q');
await new Promise((r) => ff.on('close', r));
fs.writeFileSync('video/scenes-post2.json', JSON.stringify({ scenes, facts: { drawer: pick, lesson: L, problem: sample, whaleHeavyCount: nWhale, scanned: d0.counts } }, null, 1));
await ctx.close();
console.log('done');
