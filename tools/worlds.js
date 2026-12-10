// Usage: node worlds.js <site-dir> <out-dir>   screenshots of the wheel, every super and every world
const SEED = () => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} };   // a returning player: the menu comes first
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2], out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); page.on('requestfailed', r => errs.push('REQFAIL ' + r.url()));
  await page.addInitScript(SEED); await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(300);
  await page.evaluate(() => { const bs = window.__bs; bs.save.unl = [1, 1, 0, 0]; bs.manual = true; bs.draw(); });
  await page.screenshot({ path: path.join(out, 'a_menu.png') });
  const step = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); bs.draw(); }, s);
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 90; i++) bs.step(1 / 60); bs.run.wheelQ = 1; });
  await step(1.3); await page.screenshot({ path: path.join(out, 'b_wheel_spin.png') });
  await step(1.5); await page.screenshot({ path: path.join(out, 'c_wheel_land.png') });
  const L = await page.evaluate(() => window.__bs.L);
  const sc = 390 / 400, top = (844 - L.H * sc) / 2, clip = { x: 0, y: top + L.LT * sc, width: 390, height: (L.LB - L.LT) * sc };
  const plan = [[0, 'coins', 0.5], [0, 'crate', 0.6], [0, 'shield', 1.2], [0, 'lightning', 0.25], [0, 'tornado', 1.1], [1, 'yeti', 1.2], [2, 'eruption', 1.3], [3, 'ufo', 2.2], [0, 'missile', 1.0], [0, 'giant', 0.75], [0, 'gun', 0.8], [0, 'bees', 1.2], [0, 'boulder', 0.8], [1, 'snowball', 0.85], [1, 'blizzard', 0.7], [2, 'meteors', 1.0], [2, 'magma', 0.9], [3, 'laser', 0.8], [3, 'hole', 1.6]];
  for (const [w, k, t] of plan) {
    const st = await page.evaluate(([w, k]) => { const bs = window.__bs, run = bs.run; run.wheel = null; run.wheelQ = 0; run.sup = null; run.supQ = []; run.hp = run.maxHp; bs.zombies.length = 0; bs.setWorld(w);
      for (const z of ['w', 'r', 'w', 'b', 'w', 'r', 'w']) bs.spawnZombie(z); bs.zombies.forEach((z, i) => { z.x = 170 + i * 30; });
      run.supQ.push(k); return { wi: bs.wi }; }, [w, k]);
    await step(t); await page.screenshot({ path: path.join(out, `s_${k}.png`), clip });
  }
  // a real run through three world changes with the bot, to catch errors
  const r = await page.evaluate(() => { const bs = window.__bs; let maxOn = 0, gaps = [], picks = {}, waves = [], spinsAll = 0, worlds = [], t = 0, wrong = 0, changes = [];
    for (let n = 0; n < 6; n++) { bs.startRun(); t = 0; let next = 1, usedAt = null, was = false; worlds = [];
    while (t < 900 && bs.scr === 'play' && bs.run.wave < 16) { bs.step(1 / 60); t += 1 / 60; if (bs.ph === 'draft') { if (bs.run.phT > 0.4) bs.pickCard(0); continue; } if (bs.wi !== bs.worldOf(bs.run.wave)) wrong++; if (worlds[worlds.length - 1] !== bs.wi) { worlds.push(bs.wi); if (bs.wi) changes.push(bs.run.wave + '>' + bs.wi); }
      { const r = bs.run; let on = 0; if (r.piece && r.piece.sp && r.piece.sp.k === 9) on++; for (const q of r.queue) if (q.sp && q.sp.k === 9) on++; for (const row of r.grid) for (const c of row) if (c && c.sp === 9) on++; maxOn = Math.max(maxOn, on);
        if (r.wheel && !was) { usedAt = r.spawned; const k = r.wheel.set[r.wheel.idx]; picks[k] = (picks[k] || 0) + 1; } was = !!r.wheel; if (usedAt != null && on > 0 && !r.wheel) { gaps.push(r.spawned - usedAt); usedAt = null; } }
      const p = bs.run.piece; if (p && t >= next && !bs.run.clearing && bs.run.ammo === 0 && !bs.run.wheel) { next = t + 0.9;
        let best = null; for (let rot = 0; rot < 4; rot++) for (let x = -2; x < bs.COLS; x++) { if (!bs.fits(p, rot, x, p.y)) continue; let y = p.y; while (bs.fits(p, rot, x, y + 1)) y++; const g = bs.run.grid.map(r => r.map(c => c ? 1 : 0)); let bad = false; for (const [cx, cy] of bs.cellsOf(p, rot, x, y)) { if (cy < 0) { bad = true; break; } g[cy][cx] = 1; } if (bad) continue; let lines = 0, holes = 0, agg = 0; const R = g.length; for (let r = 0; r < R; r++) if (g[r].every(v => v)) lines++; for (let c = 0; c < bs.COLS; c++) { let h = 0; for (let r = 0; r < R; r++) if (g[r][c]) { h = R - r; break; } agg += h; for (let r = R - h; r < R; r++) if (!g[r][c]) holes++; } const score = lines * 8 - holes * 4 - agg * 0.5; if (!best || score > best.score) best = { rot, x, score }; }
        if (best) { p.rot = best.rot; p.x = best.x; bs.hardDrop(); } } }
    waves.push(bs.run.wave); spinsAll += bs.run.spins; }
    const tally = {}; let spread = 0, misland = 0; bs.startRun(); for (let i = 0; i < 20000; i++) { bs.run.wheelQ = 1; bs.startWheel(); const w = bs.run.wheel, rk = bs.SUPER[w.set[w.idx]].rank; for (const q of w.arcs) spread = Math.max(spread, Math.abs((q[1] - q[0]) - 2 * Math.PI / w.set.length)); { let a = (-Math.PI / 2 - w.a1) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; if (!(a > w.arcs[w.idx][0] && a < w.arcs[w.idx][1])) misland++; } tally[rk] = (tally[rk] || 0) + 1; bs.run.wheel = null; }
    for (const k in tally) tally[k] = Math.round(tally[k] / 200) + '%';
    bs.draw(); return { wedgeSizeSpread: spread, pointerOutsideWinningWedge: misland, rankShare: tally, waves, spinsAll, maxWheelBlocksOnScreen: maxOn, minGapShapes: gaps.length ? Math.min.apply(null, gaps) : null, gaps: gaps.length, picks, wave: bs.run.wave, t: Math.round(t), worlds, wrong, changes: Array.from(new Set(changes)).sort(), spins: bs.run.spins, hp: Math.round(bs.run.hp), scr: bs.scr, unl: bs.save.unl }; });
  console.log('bot', JSON.stringify(r)); await page.screenshot({ path: path.join(out, 'z_after_bot.png') });
  // ---- the worlds come in order
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  check('bot runs: the world on screen is always the one its wave belongs to, and it only ever changes at waves 6, 11 and 16', r.wrong === 0 && r.changes.every(c => ['6>1', '11>2', '16>3'].indexOf(c) >= 0) && r.changes.length > 0, { wrong: r.wrong, changes: r.changes });
  let q = await page.evaluate(() => { const bs = window.__bs, m = []; for (let n = 1; n <= 30; n++) m.push(bs.worldOf(n)); return { m: m.join(''), opens: [0, 1, 2, 3].map(bs.worldOpens), per: bs.WAVES_PER_WORLD, gold: bs.GOLD_EVERY, end: bs.END_WAVE, all: bs.AWARDS.find(a => a.id === 'all').coins }; });
  check('waves 1-5 Backyard, 6-10 Ice, 11-15 Lava, 16-20 Space, and play after wave 20 stays in Space', q.m === '000001111122222333333333333333' && q.per === 5 && q.end === 20, q.m);
  check('locked worlds are labelled with waves 6, 11 and 16', JSON.stringify(q.opens) === '[1,6,11,16]', q.opens);
  check('the gold spin keeps its pace of once every three waves; seeing all four worlds pays 80 coins', q.gold === 3 && q.all === 80, { gold: q.gold, all: q.all });
  // an older save that started runs in Lava
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await c2.addInitScript(() => { try { localStorage.setItem('blockshooter.v1', '{"tut":1,"start":2,"unl":[1,1,1,0],"best":9,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} });
  const p2 = await c2.newPage(); p2.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p2.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p2.goto(`http://127.0.0.1:${srv.address().port}/`); await p2.waitForFunction('window.__bs && window.__bs.ready'); await p2.waitForTimeout(300);
  q = await p2.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.draw(); return { start: bs.save.start, wi: bs.wi, unl: bs.save.unl, scr: bs.scr }; });
  check('an older save that started in Lava: the menu and the next run start in Backyard, the worlds reached stay marked', q.start === 0 && q.wi === 0 && JSON.stringify(q.unl) === '[1,1,1,0]' && q.scr === 'menu', q);
  await p2.screenshot({ path: path.join(out, 'y_menu_map.png') });
  // a tap on a world that has been reached no longer picks it
  const spots = await p2.evaluate(() => { const bs = window.__bs, cv = document.getElementById('c').getBoundingClientRect(), L = bs.L, f = cv.width / 400; const r = bs.worldRect(1); return [[cv.left + (r[0] + r[2] / 2) * f, cv.top + (r[1] + r[3] / 2) * f], [cv.left + (r[0] + r[2] / 2) * f, cv.top + (r[1] + r[3] + 60) * f]]; });
  for (const sp of spots) { await p2.mouse.click(sp[0], sp[1]); await p2.waitForTimeout(80); }
  q = await p2.evaluate(() => { const bs = window.__bs; bs.draw(); return { start: bs.save.start, wi: bs.wi, scr: bs.scr }; });
  check('tapping the Ice chip or its picture on the menu changes nothing', q.start === 0 && q.wi === 0 && q.scr === 'menu', q);
  // a run walked through its world changes: wave 5 > 6, 10 > 11, 15 > 16, 20 > 21, 25 > 26
  q = await p2.evaluate(() => { const bs = window.__bs, o = []; bs.save.unl = [1, 0, 0, 0]; bs.startRun(); o.push([bs.run.wave, bs.wi, bs.save.unl.join('')]);
    for (const w of [5, 10, 15, 20, 25]) { bs.run.wave = w; bs.startWave(); o.push([bs.run.wave, bs.wi, bs.save.unl.join(''), bs.run.banner && bs.run.banner.s]); if (bs.ADS.busy) { bs.ADS.busy = false; bs.ADS.card = null; } }
    bs.setWorld(1); bs.run.wave = 7; bs.startWave(); o.push([bs.run.wave, bs.wi, bs.run.banner && bs.run.banner.s]); bs.setWorld(3); bs.run.wave = 19; bs.startWave(); o.push([bs.run.wave, bs.wi, bs.run.banner && bs.run.banner.s]); return o; });
  check('a run: starts in Backyard; wave 6 opens Ice, 11 Lava, 16 Space, each with its banner and its lock taken off; 21 and 26 stay in Space; a wave inside a world shows the plain wave banner, and wave 20 in Space is the final wave',
    JSON.stringify(q) === JSON.stringify([[1, 0, '1000'], [6, 1, '1100', 'ICE WORLD!'], [11, 2, '1110', 'LAVA WORLD!'], [16, 3, '1111', 'SPACE WORLD!'], [21, 3, '1111', 'WAVE 21'], [26, 3, '1111', 'WAVE 26'], [8, 1, 'WAVE 8'], [20, 3, 'FINAL WAVE!']]), q);
  await c2.close();
  if (fails.length) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; } else console.log('ALL CHECKS PASSED');
  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
