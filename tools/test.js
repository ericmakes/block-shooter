// Usage: node test.js <site-dir> <out-dir> <mode> [args]
// modes: shots (screenshots of each screen), bot <pace> <mistake> <runs> (balance runs), touch (gesture check)
const SEED = () => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} };   // a returning player: the menu comes first
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const [site, outDir, mode, ...args] = process.argv.slice(2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.normalize(path.join(site, p === '/' ? 'index.html' : p));
  if (!fp.startsWith(site) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res);
});
const BOT = `
window.botPlace = function (mistake) {
  const bs = window.__bs, run = bs.run, p = run.piece; if (!p || run.clearing) return false;
  const ROWS = bs.L.ROWS, COLS = bs.COLS; let best = null; const all = [];
  for (let rot = 0; rot < 4; rot++) for (let x = -2; x < COLS; x++) {
    if (!bs.fits(p, rot, x, p.y)) continue;
    let y = p.y; while (bs.fits(p, rot, x, y + 1)) y++;
    const g = run.grid.map(r => r.map(c => c ? 1 : 0)); let bad = false;
    for (const [cx, cy] of bs.cellsOf(p, rot, x, y)) { if (cy < 0) { bad = true; break; } g[cy][cx] = 1; }
    if (bad) continue;
    let lines = 0; for (let r = ROWS - 1; r >= 0; r--) if (g[r].every(v => v)) { g.splice(r, 1); g.unshift(new Array(COLS).fill(0)); lines++; r++; }
    let agg = 0, holes = 0, bump = 0, prev = -1, maxh = 0;
    for (let c = 0; c < COLS; c++) { let h = 0; for (let r = 0; r < ROWS; r++) if (g[r][c]) { h = ROWS - r; break; } for (let r = ROWS - h; r < ROWS; r++) if (!g[r][c]) holes++; agg += h; maxh = Math.max(maxh, h); if (prev >= 0) bump += Math.abs(h - prev); prev = h; }
    const score = -0.51 * agg + 0.76 * lines - 0.36 * holes - 0.18 * bump - (maxh > ROWS - 4 ? 5 : 0);
    const o = { rot, x, score }; all.push(o); if (!best || score > best.score) best = o;
  }
  if (!best) return false;
  const pick = Math.random() < mistake ? all[Math.floor(Math.random() * all.length)] : best;
  p.rot = pick.rot; p.x = pick.x; bs.hardDrop(); return true;
};
window.botRun = function (pace, mistake, maxT) {
  const bs = window.__bs; bs.manual = true; bs.startRun();
  let t = 0, cur = null, due = 0, log = [], lastWave = 0, zeroT = 0;
  while (t < maxT && bs.scr === 'play') {
    bs.step(1 / 60); t += 1 / 60;
    const run = bs.run;
    if (bs.ph === 'draft') { if (run.phT > 0.4) { const prefs = ['heal', 'dmg', 'rate', 'clip', 'power', 'lucky', 'crate', 'push']; let bi = 0, bv = 99; run.cards.forEach((c, i) => { let v = prefs.indexOf(c.id); if (c.id === 'heal' && run.hp > run.maxHp * 0.6) v = 50; if (v < bv) { bv = v; bi = i; } }); bs.pickCard(bi); } continue; }
    if (bs.ph === 'win') { bs.winKeep(); continue; }
    if (!run.piece && !run.clearing) zeroT += 1 / 60;
    if (run.wave !== lastWave) { lastWave = run.wave; log.push({ w: run.wave, t: Math.round(t), hp: Math.round(run.hp), ammo: run.ammo, lines: run.lines, placed: run.placed }); }
    const p = run.piece;
    if (p && p !== cur) { cur = p; due = t + pace * (0.7 + Math.random() * 0.6); }
    if (p && t >= due && !run.clearing && run.holdT <= 0 && (run.ammo === 0 || bs.turboOn())) { if (window.botPlace(mistake) && run.piece !== p) cur = null; }
  }
  const run = bs.run;
  return { wave: run.wave, t: Math.round(t), hp: Math.round(run.hp), kills: run.kills, lines: run.lines, placed: run.placed, coins: run.coins, zeroPct: Math.round(zeroT / t * 100), jams: run.jams || 0, over: bs.scr === 'over', won: !!run.won, upg: run.upg, log };
};`;
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const vw = +(process.env.VW || 390), vh = +(process.env.VH || 844);
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  page.on('requestfailed', r => errs.push('REQFAIL ' + r.url()));
  await page.addInitScript(SEED); await page.goto(url);
  await page.waitForFunction('window.__bs && window.__bs.ready', null, { timeout: 20000 });
  await page.waitForTimeout(400);
  await page.addScriptTag({ content: BOT });
  const shot = n => page.screenshot({ path: path.join(outDir, n + '.png') });
  if (mode === 'shots') {
    await shot('01_menu');
    const tag = process.env.TAG || '';
    await page.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.startRun(); for (let i = 0; i < 60 * 2; i++) bs.step(1 / 60); bs.draw(); });
    await shot('02_start' + tag);
    await page.evaluate(() => { const bs = window.__bs; let t = 0, next = 0; while (t < 34 && bs.scr === 'play' && bs.ph !== 'draft') { bs.step(1 / 60); t += 1 / 60; if (t >= next) { next = t + 1.3; window.botPlace(0.05); } } bs.draw(); });
    await shot('03_mid' + tag);
    const st = await page.evaluate(() => { const bs = window.__bs; let t = 0, next = 0; while (t < 200 && bs.scr === 'play' && bs.ph !== 'draft') { bs.step(1 / 60); t += 1 / 60; if (t >= next) { next = t + 1.3; window.botPlace(0.05); } } for (let i = 0; i < 40; i++) bs.step(1 / 60); bs.draw(); return { ph: bs.ph, scr: bs.scr, wave: bs.run.wave, L: bs.L }; });
    console.log('state at draft', JSON.stringify(st));
    await shot('04_draft' + tag);
    // play on to a later wave with specials and a boss in view
    const st2 = await page.evaluate(() => { const bs = window.__bs; let t = 0, next = 0; while (t < 600 && bs.scr === 'play' && bs.run.wave < 5) { bs.step(1 / 60); t += 1 / 60; if (bs.ph === 'draft') { if (bs.run.phT > 0.4) bs.pickCard(0); continue; } if (t >= next) { next = t + 1.2; window.botPlace(0.03); } }
      let k = 0; while (k < 60 * 40 && bs.scr === 'play' && !bs.zombies.some(z => z.k === 'k' && z.x < 330)) { bs.step(1 / 60); k++; if (bs.ph === 'draft') { bs.pickCard(0); continue; } if (k % 70 === 0) window.botPlace(0.03); }
      bs.run.specials.push(1, 2, 3); for (let i = 0; i < 50; i++) bs.step(1 / 60); bs.draw(); return { wave: bs.run.wave, scr: bs.scr, hp: bs.run.hp, z: bs.zombies.length, counts: bs.counts }; });
    console.log('state at wave 5', JSON.stringify(st2));
    await shot('05_wave5' + tag);
    await page.evaluate(() => { const bs = window.__bs; for (let i = 0; i < 26; i++) bs.step(1 / 60); bs.draw(); }); await shot('06_wave5b' + tag);
    // jam
    await page.evaluate(() => { const bs = window.__bs; let n = 0; while (n < 60 && bs.scr === 'play' && bs.ph !== 'draft') { const p = bs.run.piece; if (p) { bs.hardDrop(); n++; } for (let i = 0; i < 4; i++) bs.step(1 / 60); if (bs.run.banner && bs.run.banner.s === 'JAMMED!') break; } for (let i = 0; i < 12; i++) bs.step(1 / 60); bs.draw(); });
    await shot('07_jam' + tag);
    await page.evaluate(() => { const bs = window.__bs; bs.hurtHero(999); for (let i = 0; i < 100; i++) bs.step(1 / 60); bs.draw(); });
    await shot('08_over' + tag);
  } else if (mode === 'bot') {
    const [pace, mistake, runs] = args.map(Number); const out = [];
    for (let i = 0; i < runs; i++) { const r = await page.evaluate(([p, m]) => window.botRun(p, m, 900), [pace, mistake]); out.push(r); console.log(`pace ${pace} mistake ${mistake}: wave ${r.wave} t=${r.t}s over=${r.over} hp=${r.hp} kills=${r.kills} coins=${r.coins} lines=${r.lines}/${r.placed} waiting=${r.zeroPct}% jams=${r.jams} upg=${JSON.stringify(r.upg)}`); if (i === 0) console.log('  log', r.log.map(l => `w${l.w}@${l.t}s hp${l.hp} a${l.ammo}`).join(' ')); }
  } else if (mode === 'volley') {
    const r = await page.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.startRun(); let t = 0, next = 1, seen = false;
      while (t < 120 && bs.scr === 'play') { bs.step(1 / 60); t += 1 / 60; if (bs.ph === 'draft') { bs.pickCard(0); continue; } if (bs.run.lines > 0 && bs.run.wave >= 2 && bs.run.ammo >= 5 && bs.zombies.filter(z => !z.dead && z.x < 380).length >= 2) { seen = true; break; } if (bs.run.piece && t >= next) { next = t + 1.2; window.botPlace(0.03); } }
      bs.draw(); return { seen, t: Math.round(t), ammo: bs.run.ammo, piece: !!bs.run.piece, wave: bs.run.wave }; });
    console.log('volley', JSON.stringify(r)); await shot('v1_firing');
    const r2 = await page.evaluate(() => { const bs = window.__bs; let k = 0; while (k < 60 * 30 && (bs.run.ammo > 0 || !bs.run.piece) && bs.scr === 'play' && bs.ph === 'play') { bs.step(1 / 60); k++; } for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.draw(); return { waited: +(k / 60).toFixed(1), ammo: bs.run.ammo, piece: !!bs.run.piece, ph: bs.ph }; });
    console.log('after', JSON.stringify(r2)); await shot('v2_blocks_back');
    // queue: many zombies, none shot
    await page.evaluate(() => { const bs = window.__bs; for (let i = 0; i < 12; i++) bs.spawnZombie(i % 4 === 3 ? 'b' : i % 3 === 1 ? 'r' : 'w'); let k = 0; while (k < 60 * 40 && bs.scr === 'play' && bs.run.hp > 60) { bs.step(1 / 60); k++; } bs.draw(); });
    await shot('v3_queue');
  } else if (mode === 'touch') {
    // real-time: tap play, then drag, tap and flick with real touch events through CDP
    const L = await page.evaluate(() => window.__bs.L);
    const sc = vw / 400, toS = (x, y) => [x * sc, y * sc + (vh - L.H * sc) / 2];
    const cdp = await ctx.newCDPSession(page);
    const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const r = await page.evaluate(() => window.__bs.R_PLAY());
    let [px, py] = toS(r[0] + r[2] / 2, r[1] + r[3] / 2);
    await touch('touchStart', px, py); await touch('touchEnd', px, py);
    await page.waitForTimeout(900);
    const s0 = await page.evaluate(() => ({ scr: window.__bs.scr, p: Object.assign({}, window.__bs.run.piece) }));
    const [bx, by] = toS(L.BX + 5 * L.CELL, L.BY + 8 * L.CELL);
    // drag right three cells
    await touch('touchStart', bx, by); for (let i = 1; i <= 10; i++) { await touch('touchMove', bx + i * L.CELL * sc * 0.3, by); await page.waitForTimeout(12); } await touch('touchEnd', bx, by);
    const s1 = await page.evaluate(() => Object.assign({}, window.__bs.run.piece));
    // tap = rotate
    await page.waitForTimeout(60); await touch('touchStart', bx, by); await page.waitForTimeout(50); await touch('touchEnd', bx, by);
    const s2 = await page.evaluate(() => Object.assign({}, window.__bs.run.piece));
    // slow drag down two cells = soft drop, no hard drop
    await page.waitForTimeout(60); await touch('touchStart', bx, by); for (let i = 1; i <= 12; i++) { await touch('touchMove', bx, by + i * L.CELL * sc * 0.17); await page.waitForTimeout(40); } await page.waitForTimeout(120); await touch('touchEnd', bx, by + 12 * L.CELL * sc * 0.17);
    const s3 = await page.evaluate(() => ({ p: Object.assign({}, window.__bs.run.piece), placed: window.__bs.run.placed }));
    // flick down = hard drop
    await page.waitForTimeout(60); await touch('touchStart', bx, by); for (let i = 1; i <= 5; i++) { await touch('touchMove', bx, by + i * 22); await page.waitForTimeout(8); } await touch('touchEnd', bx, by + 110);
    await page.waitForTimeout(100);
    const s4 = await page.evaluate(() => ({ placed: window.__bs.run.placed, snd: window.__bs.snd, music: window.__bs.music }));
    console.log(JSON.stringify({ s0, s1, s2, s3, s4 }));
    await page.waitForTimeout(600); await shot('touch_live');
  }
  console.log('console errors:', errs.length ? errs.slice(0, 8) : 'none');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
