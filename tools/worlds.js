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
  const r = await page.evaluate(() => { const bs = window.__bs; let maxOn = 0, gaps = [], picks = {}, waves = [], spinsAll = 0, worlds = [], t = 0;
    for (let n = 0; n < 6; n++) { bs.startRun(); t = 0; let next = 1, usedAt = null, was = false; worlds = [];
    while (t < 900 && bs.scr === 'play' && bs.run.wave < 16) { bs.step(1 / 60); t += 1 / 60; if (bs.ph === 'draft') { if (bs.run.phT > 0.4) bs.pickCard(0); continue; } if (worlds[worlds.length - 1] !== bs.wi) worlds.push(bs.wi);
      { const r = bs.run; let on = 0; if (r.piece && r.piece.sp && r.piece.sp.k === 9) on++; for (const q of r.queue) if (q.sp && q.sp.k === 9) on++; for (const row of r.grid) for (const c of row) if (c && c.sp === 9) on++; maxOn = Math.max(maxOn, on);
        if (r.wheel && !was) { usedAt = r.spawned; const k = r.wheel.set[r.wheel.idx]; picks[k] = (picks[k] || 0) + 1; } was = !!r.wheel; if (usedAt != null && on > 0 && !r.wheel) { gaps.push(r.spawned - usedAt); usedAt = null; } }
      const p = bs.run.piece; if (p && t >= next && !bs.run.clearing && bs.run.ammo === 0 && !bs.run.wheel) { next = t + 0.9;
        let best = null; for (let rot = 0; rot < 4; rot++) for (let x = -2; x < bs.COLS; x++) { if (!bs.fits(p, rot, x, p.y)) continue; let y = p.y; while (bs.fits(p, rot, x, y + 1)) y++; const g = bs.run.grid.map(r => r.map(c => c ? 1 : 0)); let bad = false; for (const [cx, cy] of bs.cellsOf(p, rot, x, y)) { if (cy < 0) { bad = true; break; } g[cy][cx] = 1; } if (bad) continue; let lines = 0, holes = 0, agg = 0; const R = g.length; for (let r = 0; r < R; r++) if (g[r].every(v => v)) lines++; for (let c = 0; c < bs.COLS; c++) { let h = 0; for (let r = 0; r < R; r++) if (g[r][c]) { h = R - r; break; } agg += h; for (let r = R - h; r < R; r++) if (!g[r][c]) holes++; } const score = lines * 8 - holes * 4 - agg * 0.5; if (!best || score > best.score) best = { rot, x, score }; }
        if (best) { p.rot = best.rot; p.x = best.x; bs.hardDrop(); } } }
    waves.push(bs.run.wave); spinsAll += bs.run.spins; }
    const tally = {}; let spread = 0, misland = 0; bs.startRun(); for (let i = 0; i < 20000; i++) { bs.run.wheelQ = 1; bs.startWheel(); const w = bs.run.wheel, rk = bs.SUPER[w.set[w.idx]].rank; for (const q of w.arcs) spread = Math.max(spread, Math.abs((q[1] - q[0]) - 2 * Math.PI / w.set.length)); { let a = (-Math.PI / 2 - w.a1) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; if (!(a > w.arcs[w.idx][0] && a < w.arcs[w.idx][1])) misland++; } tally[rk] = (tally[rk] || 0) + 1; bs.run.wheel = null; }
    for (const k in tally) tally[k] = Math.round(tally[k] / 200) + '%';
    bs.draw(); return { wedgeSizeSpread: spread, pointerOutsideWinningWedge: misland, rankShare: tally, waves, spinsAll, maxWheelBlocksOnScreen: maxOn, minGapShapes: gaps.length ? Math.min.apply(null, gaps) : null, gaps: gaps.length, picks, wave: bs.run.wave, t: Math.round(t), worlds, spins: bs.run.spins, hp: Math.round(bs.run.hp), scr: bs.scr, unl: bs.save.unl }; });
  console.log('bot', JSON.stringify(r)); await page.screenshot({ path: path.join(out, 'z_after_bot.png') });
  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
