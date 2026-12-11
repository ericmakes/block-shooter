// Usage: node health.js <site-dir> <outdir>
// Build 33: a jam costs a tenth of full health at once and says so; a heart block (a fifth of full health back) turns up on the
// wheel block's terms while health is at a fifth or less.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = path.resolve(process.argv[2]), out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const SAVE = '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}';
let fails = 0; const ok = (c, name, extra) => { console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails++; };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  const open = async () => { const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.addInitScript(save => { try { localStorage.setItem('blockshooter.v1', save); } catch (e) {} }, SAVE); await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(400);
    await page.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.startRun(); for (let i = 0; i < 40; i++) bs.step(1 / 60);
      // helpers for the checks: a stack that fills the board but for one column, and a bottom row one block short
      window.fillTall = () => { const g = bs.run.grid; for (let r = 1; r < g.length; r++) for (let c = 0; c < bs.COLS - 1; c++) g[r][c] = { s: 'blk_red', sp: 0 }; };
      window.rowShort = (sp) => { const g = bs.run.grid, r = g.length - 1; for (let c = 1; c < bs.COLS; c++) g[r][c] = { s: 'blk_blue', sp: c === 4 ? sp : 0 }; bs.run.piece = { t: 6, rot: 0, x: 0, y: 0, sp: null }; }; });
    return page; };

  // ---- the jam
  { const page = await open();
    const a = await page.evaluate(() => { const bs = window.__bs, run = bs.run; window.fillTall(); const hp0 = run.hp; bs.hardDrop(); let n = 0; while (!run.jams && n++ < 400) { bs.step(1 / 60); if (run.piece && !run.clearing) bs.hardDrop(); }
      const fl = (window.__bsFloats || []); return { hp0, hp: run.hp, jams: run.jams, banner: run.banner && run.banner.s, s2: run.banner && run.banner.s2, ghost: run.hpGhost && +run.hpGhost.from.toFixed(2), fx: run.jamFx > 0, hurtT: run.hurtT, empty: run.grid.every(r => r.every(c => !c)), loss: bs.JAM_LOSS }; });
    ok(a.jams === 1 && a.hp0 === 100 && a.hp === 90 && a.empty, 'a jam (the stack reaches the top): a tenth of full health gone in the same step, the board wiped', { hp: a.hp0 + ' -> ' + a.hp });
    ok(a.banner === 'JAMMED!' && a.s2 === 'board full: -10% life' && a.ghost === 1 && a.fx && a.hurtT > 0.5, 'and it is shown: JAMMED! with "board full: -10% life" under it, the lost stretch lit on the bar, red flash, long red wash', { s2: a.s2 });
    await page.evaluate(() => { window.__bs.draw(); }); await page.screenshot({ path: path.join(out, 'jam.png') });
    const b = await page.evaluate(() => { const bs = window.__bs, run = bs.run; run.maxHp = 150; run.hp = 150; bs.jam(); const h1 = run.hp; run.hp = 7; bs.jam(); const h2 = run.hp, scr = bs.scr; return { h1, h2, scr }; });
    ok(b.h1 === 135, 'with 150 full health a jam takes 15', b.h1);
    ok(b.h2 === 0 && b.scr === 'over', 'a jam with less than a tenth left ends the run', b);
    const hist = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const run = bs.run; for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.jam(); let t = 0; while (t < 1.2) { bs.step(1 / 60); t += 1 / 60; } return { ghost: run.hpGhost, fx: run.jamFx > 0 }; });
    ok(hist.ghost === null && !hist.fx, 'the lit stretch and the flash are gone after about a second');
    await page.close(); }

  // ---- the heart block
  { const page = await open();
    const r = await page.evaluate(() => { const bs = window.__bs, run = bs.run, H = bs.HEART, o = {};
      const drain = () => { run.queue.length = 0; };                 // forget what was queued, so "one on screen" does not block the next draw
      const many = (n, prep) => { let h = 0, w = 0; for (let i = 0; i < n; i++) { drain(); prep(); const nx = bs.makeNext(); if (nx.sp && nx.sp.k === H) h++; if (nx.sp && nx.sp.k === 9) w++; } return [h, w]; };
      // above a fifth: never
      run.hp = 21; o.above = many(600, () => { run.heartMark = run.spawned - 99; })[0];
      // at a fifth or less, eligible: about 35 in 100 shapes, the wheel block's chance
      run.hp = 20; run.heartNote = false; run.note = null; const [h, w] = many(3000, () => { run.heartMark = run.spawned - 99; run.wheelMark = run.spawned; }); o.rate = h / 3000; o.note = run.note && [run.note.s, run.note.s2];
      run.hp = 100; const wr = many(3000, () => { run.wheelMark = run.spawned - 99; }); o.wheelRate = wr[1] / 3000; o.wheelP = bs.WHEEL_P;
      // the gap: nothing until the fifth shape after the last one was used
      run.hp = 10; o.gap = []; for (let gapN = 0; gapN <= 6; gapN++) o.gap.push(many(400, () => { run.heartMark = run.spawned - gapN; run.wheelMark = run.spawned; })[0] > 0);
      // one on screen at a time: in the queue, falling, or on the stack
      const one = where => { drain(); run.heartMark = run.spawned - 99; for (const row of run.grid) row.fill(null); run.piece = { t: 6, rot: 0, x: 4, y: 0, sp: null };
        if (where === 'queue') run.queue.push({ t: 0, sp: { i: 0, k: H } }); if (where === 'piece') run.piece.sp = { i: 0, k: H }; if (where === 'stack') run.grid[run.grid.length - 1][2] = { s: 'blk_red', sp: H };
        let n = 0; for (let i = 0; i < 300; i++) { run.heartMark = run.spawned - 99; const nx = bs.makeNext(); if (nx.sp && nx.sp.k === H) n++; } return n; };
      o.one = [one('queue'), one('piece'), one('stack')]; o.onScreen = bs.heartOnScreen();
      // a tee carries it on its middle block
      drain(); for (const row of run.grid) row.fill(null); run.piece.sp = null; let tee = null; for (let i = 0; i < 4000 && !tee; i++) { drain(); run.heartMark = run.spawned - 99; run.wheelMark = run.spawned; const nx = bs.makeNext(); if (nx.t === bs.TEE && nx.sp && nx.sp.k === H) tee = nx.sp.i; } o.tee = [tee, bs.TEE_CORE];
      return o; });
    ok(r.above === 0, 'above a fifth of full health: no heart block in 600 shapes');
    ok(Math.abs(r.rate - 0.35) < 0.035 && r.wheelP === 0.35 && Math.abs(r.wheelRate - 0.35) < 0.035, 'at a fifth or less, once the gap has passed: the wheel block\'s chance a shape', { heart: +r.rate.toFixed(3), wheel: +r.wheelRate.toFixed(3) });
    ok(r.gap.join() === [false, false, false, false, false, true, true].join(), 'none until the fifth shape after the last one was used (the wheel block\'s gap)', r.gap);
    ok(r.one.join() === '0,0,0' && r.onScreen, 'one on screen at a time: none is made while one is in NEXT, falling or on the stack', r.one);
    ok(r.tee[0] === r.tee[1], 'on a tee it sits on the middle block', r.tee);
    ok(r.note && r.note[0] === 'HEART BLOCK' && r.note[1] === 'clear its row: +20% life', 'the first one of a run is announced', r.note);
    await page.close(); }
  { const page = await open();
    const pay = async (hp, maxHp, lucky) => page.evaluate(([hp, maxHp, lucky]) => { const bs = window.__bs; bs.startRun(); const run = bs.run; for (let i = 0; i < 30; i++) bs.step(1 / 60); run.maxHp = maxHp; run.hp = hp; run.lucky = lucky; run.spawned = 40; run.heartMark = 0;
      for (const row of run.grid) row.fill(null); window.rowShort(bs.HEART); const before = run.hp; bs.hardDrop(); let n = 0, first = -1; while (n++ < 240) { bs.step(1 / 60); if (first < 0 && run.hp !== before) first = n; }
      return { before, hp: run.hp, first, mark: run.heartMark, spawnedThen: 40, hearts: run.hearts, specials: run.specials.length, ghostUp: null, lines: run.lines }; }, [hp, maxHp, lucky]);
    const a = await pay(15, 100, 1); ok(a.lines === 1 && a.hp === 35 && a.hearts === 1 && a.mark >= 40 && a.specials === 0, 'its row cleared: a fifth of full health back (15 -> 35), counted as used, no special ammo from it', a);
    const b = await pay(30, 150, 3); ok(b.hp === 60, 'with 150 full health it gives 30; the Lucky boost does not multiply it', b.hp);
    const c = await pay(95, 100, 1); ok(c.hp === 100, 'never above full health (95 -> 100): one made while he was low still pays later', c.hp);
    const j = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const run = bs.run; for (let i = 0; i < 30; i++) bs.step(1 / 60); run.spawned = 30; run.heartMark = 0; run.grid[run.grid.length - 1][3] = { s: 'blk_red', sp: bs.HEART }; bs.jam(); return { mark: run.heartMark, on: bs.heartOnScreen() }; });
    ok(j.mark === 30 && !j.on, 'a heart block lost in a jam counts as used', j);
    // pictures: a heart block in NEXT, falling and on the stack; then the payout
    await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const run = bs.run; for (let i = 0; i < 30; i++) bs.step(1 / 60); run.hp = 18; for (const row of run.grid) row.fill(null); window.rowShort(bs.HEART);
      run.queue[0] = { t: 2, sp: { i: 1, k: bs.HEART } }; run.piece = { t: 6, rot: 0, x: 0, y: 3, sp: null }; run.note = { s: 'HEART BLOCK', s2: 'clear its row: +20% life', t: 0.5, life: 3.4 }; bs.draw(); });
    await page.screenshot({ path: path.join(out, 'heart_block.png') });
    await page.evaluate(() => { const bs = window.__bs; bs.hardDrop(); for (let i = 0; i < 26; i++) bs.step(1 / 60); bs.draw(); }); await page.screenshot({ path: path.join(out, 'heart_paid.png') });
    await page.close(); }

  console.log('console errors:', errs.length ? errs.slice(0, 5) : 'none'); if (errs.length) fails++;
  await browser.close(); srv.close(); console.log(fails ? 'FAILED: ' + fails : 'ALL CHECKS PASSED'); process.exit(fails ? 1 : 0);
})();
