// Usage: node phase1.js <site-dir> <out-dir>
// Checks: a new player's first launch, the clear streak and its quiet charge, PERFECT, the help-only shape order,
// the double-coins offer, the counters with their hidden screen, and the ad gap by play frequency.
const SEED = () => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} };   // a returning player: the menu comes first
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2], out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  async function open(query, vp, fresh) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    if (!fresh) await page.addInitScript(SEED);
    await page.goto(`http://127.0.0.1:${srv.address().port}/${query || ''}`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(300);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.step = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) { bs.adTick(1 / 60); bs.step(1 / 60); } bs.draw(); }, s);
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    return page;
  }
  // page-side helpers
  const HELPERS = () => {
    const bs = window.__bs;
    window.T = {
      R() { return bs.L.ROWS - 1; },
      wipe() { const g = bs.run.grid; for (const row of g) row.fill(null); bs.run.clearing = null; },
      // one row short of a single block at column 8; `keep` leaves a block on the row above so the board is not cleared right down
      clear(keep) {
        const run = bs.run, R = this.R(); this.wipe();
        for (let c = 0; c < 8; c++) run.grid[R][c] = { s: 'blk_blue', sp: 0 };
        if (keep) run.grid[R - 1][0] = { s: 'blk_red', sp: 0 };
        const tot0 = run.waveTotal, owe0 = run.owe, n0 = bs.floats.length;
        run.piece = { t: 6, rot: 0, x: 8, y: R, sp: null }; bs.lockPiece(true);
        for (let i = 0; i < 24; i++) bs.step(1 / 60);
        const fl = bs.floats.map(f => f.s);
        return { streak: run.streak, miss: run.miss, darts: fl.filter(s => /^\+\d+$/.test(s)).pop(), words: fl.filter(s => !/^\+\d+$/.test(s)), added: run.waveTotal - tot0, owe: run.owe - owe0, banner: run.banner && run.banner.s, wave: run.wave, ph: bs.ph };
      },
      miss() { const run = bs.run, R = this.R(); this.wipe(); run.piece = { t: 6, rot: 0, x: 4, y: R, sp: null }; bs.lockPiece(true); return { streak: run.streak, miss: run.miss }; },
      calm() { bs.zombies.length = 0; bs.run.spawnList.length = 0; bs.run.spawnList.push('w'); bs.run.spawnT = 999; bs.run.waveTotal = Math.max(1, bs.run.waveTotal); bs.run.ammo = 0; bs.run.specials.length = 0; },
    };
  };

  // ================= 1. first launch
  let page = await open('', null, true);
  await page.evaluate(HELPERS);
  let r = await page.evaluate(() => { const bs = window.__bs; return { scr: bs.scr, first: bs.run && bs.run.first, wave: bs.run && bs.run.wave, isNew: bs.isNew(), world: bs.wi }; });
  check('new player: no menu, a run is under way in the first world', r.scr === 'play' && r.first === true && r.wave === 1 && r.world === 0, r);
  await page.step(5);
  r = await page.evaluate(() => { const bs = window.__bs, p = bs.run.piece; return { z: bs.zombies.length, placed: bs.run.placed, t: p && p.t, queue: bs.run.queue.map(q => q.t), target: bs.firstTarget() }; });
  check('opening: bar of five falls first, bar of three and single wait in NEXT', r.t === 5 && r.queue[0] === 0 && r.queue[1] === 6, r);
  check('opening: outline marks the left five cells of the bottom row', r.target && r.target.length === 5 && r.target[0][0] === 0 && r.target[4][0] === 4, r.target);
  check('opening: no zombie comes before the first shape lands', r.z === 0 && r.placed === 0, r);
  await page.shot('p1_first_launch');
  const place = (x) => page.evaluate((x) => { const bs = window.__bs; let k = 0; while (!bs.run.piece && k++ < 600) bs.step(1 / 60); const p = bs.run.piece; let g = 0; while (p.x !== x && g++ < 20) bs.tryMove(p.x < x ? 1 : -1); bs.hardDrop(); for (let i = 0; i < 6; i++) bs.step(1 / 60); return { x: p.x, t: p.t }; }, x);
  await place(0);
  r = await page.evaluate(() => { const bs = window.__bs; let k = 0; while (!bs.run.piece && k++ < 600) bs.step(1 / 60); return { target: bs.firstTarget(), t: bs.run.piece.t }; });
  check('opening: second outline is the next three cells', r.t === 0 && r.target && r.target.length === 3 && r.target[0][0] === 5, r);
  await place(5);
  r = await page.evaluate(() => { const bs = window.__bs; let k = 0; while (!bs.run.piece && k++ < 600) bs.step(1 / 60); bs.draw(); return { target: bs.firstTarget(), t: bs.run.piece.t }; });
  check('opening: third outline is the last cell', r.t === 6 && r.target && r.target.length === 1 && r.target[0][0] === 8, r);
  await page.shot('p1_first_outline');
  await place(8);
  await page.step(0.5);
  r = await page.evaluate(() => { const bs = window.__bs; return { lines: bs.run.lines, first: bs.save.stat.first, t: Math.round(bs.run.t * 10) / 10, banner: bs.run.banner && bs.run.banner.s, darts: bs.floats.map(f => f.s), queue: bs.run.queue.map(q => q.sp && q.sp.k), tut: bs.save.tut, target: bs.firstTarget() }; });
  check('opening: the three shapes clear one row', r.lines === 1, r);
  check('opening: first clear is timed and falls inside ten seconds of play', r.first > 0 && r.first <= 10, { first: r.first, t: r.t });
  check('opening: the cleared board pays PERFECT (10 + 20 darts)', r.banner === 'PERFECT!' && r.darts.indexOf('+30') >= 0, { banner: r.banner, floats: r.darts });
  check('opening: a wheel block is the sixth shape', r.queue[2] === 9, r.queue);
  check('opening: outlines stop after the third shape', r.target === null);
  await page.shot('p1_first_clear');
  await page.reload(); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(300);
  r = await page.evaluate(() => { const bs = window.__bs; bs.manual = true; const a = { scr: bs.scr, isNew: bs.isNew() }; bs.startRun(); a.first = bs.run.first; a.queue = bs.run.queue.length; return a; });
  check('second visit: the menu comes first and the opening is not repeated', r.scr === 'menu' && r.isNew === false && r.first === false && r.queue === 3, r);
  await page.context().close();

  // ================= 2. streak
  page = await open('');
  await page.evaluate(HELPERS);
  await page.evaluate(() => { const bs = window.__bs; bs.HELP_ON = false; bs.startRun(); for (let i = 0; i < 40; i++) bs.step(1 / 60); window.T.calm(); });
  const walker = await page.evaluate(() => { const bs = window.__bs; return { hp: bs.ZTYPE.w.hp, dmg: bs.run.dmg, tax: bs.STREAK_TAX }; });
  check('streak: charge factor as calibrated by the bot runs', walker.tax === 1.6 && walker.hp === 40 && walker.dmg === 10, walker);
  let a = await page.evaluate(() => window.T.clear(true));
  check('streak: first clear is step one, plain 10 darts, no charge', a.streak === 1 && a.darts === '+10' && a.added === 0 && Math.abs(a.owe) < 1e-9, a);
  a = await page.evaluate(() => { window.T.calm(); return window.T.clear(true); });
  check('streak: second clear in a row pays 10% more and says so', a.streak === 2 && a.darts === '+11' && a.words.indexOf('STREAK x2') >= 0, a);
  let want = walker.tax * 1 * walker.dmg / walker.hp;
  check('streak: the extra dart is charged at its worth, fraction carried', Math.abs((a.added + a.owe) - want) < 1e-6, { added: a.added, owe: a.owe, want });
  a = await page.evaluate(() => { const T = window.T; T.calm(); const m1 = T.miss(), m2 = T.miss(); const c = T.clear(true); return { m1, m2, c }; });
  check('streak: survives two shapes that clear nothing', a.m1.streak === 2 && a.m2.streak === 2 && a.c.streak === 3 && a.c.darts === '+12', a);
  a = await page.evaluate(() => { const T = window.T; T.calm(); T.miss(); T.miss(); const m3 = T.miss(); const c = T.clear(true); return { m3, c }; });
  check('streak: the third such shape resets it', a.m3.streak === 0 && a.c.streak === 1 && a.c.darts === '+10', a);
  a = await page.evaluate(() => { const T = window.T, bs = window.__bs; T.calm(); bs.run.streak = 9; bs.run.owe = 0; return T.clear(true); });
  want = walker.tax * 3 * walker.dmg / walker.hp;
  check('streak: bonus stops at 25%', a.streak === 10 && a.darts === '+13', a);
  check('streak: three extra darts bring their worth in zombies', Math.abs((a.added + a.owe) - want) < 1e-6 && a.added === Math.floor(want), { added: a.added, owe: a.owe, want });
  a = await page.evaluate(() => { const T = window.T, bs = window.__bs; T.calm(); bs.run.streak = 0; bs.run.miss = 0; bs.run.owe = 0; return T.clear(false); });
  want = walker.tax * 20 * walker.dmg / walker.hp;
  check('PERFECT: an emptied board pays 20 darts with a banner', a.darts === '+30' && a.banner === 'PERFECT!', a);
  check('PERFECT: its darts are charged the same way', Math.abs((a.added + a.owe) - want) < 1e-6 && a.added === Math.floor(want), { added: a.added, owe: a.owe, want });
  await page.evaluate(() => { const T = window.T, bs = window.__bs; T.calm(); bs.run.streak = 3; bs.run.miss = 0; T.clear(true); bs.draw(); });
  await page.shot('p1_streak');
  a = await page.evaluate(() => { const bs = window.__bs; bs.run.spawnList.length = 0; bs.zombies.length = 0; for (let i = 0; i < 60 * 5 && bs.ph !== 'draft'; i++) bs.step(1 / 60); const d0 = bs.run.debt || 0; bs.streakCharge(20); return { ph: bs.ph, debt: (bs.run.debt || 0) - d0, want: 20 * bs.STREAK_TAX / bs.DART_TAX }; });
  check('streak: between waves the charge goes on the next wave', a.ph === 'draft' && Math.abs(a.debt - a.want) < 1e-9, a);
  await page.context().close();

  // ================= 3. help-only shape order
  page = await open('');
  await page.evaluate(HELPERS);
  a = await page.evaluate(() => {
    const bs = window.__bs, T = window.T, out = {}; bs.startRun(); const run = bs.run, R = T.R(), ROWS = bs.L.ROWS, all = () => bs.PIECES.map((_, i) => i).sort(() => Math.random() - 0.5);
    out.empty = bs.needHelp();
    // a five-wide gap on the bottom row: only the bar of five finishes it
    T.wipe(); for (let c = 5; c < 9; c++) run.grid[R][c] = { s: 'blk_blue', sp: 0 };
    out.rows = bs.PIECES.map((_, t) => bs.bestRows(t));
    out.lowStack = bs.needHelp();
    bs.save.best = 10; out.under = bs.needHelp();
    let hits = 0; for (let i = 0; i < 30; i++) { run.bag = all(); if (bs.kindPick() === 5) hits++; } out.kind = hits;
    // the bag is left alone, and with no row to finish (stack low) help has nothing to add
    run.bag = all(); const bag0 = run.bag.join(','); bs.kindPick(); bs.kindPick(); out.bagKept = run.bag.join(',') === bag0;
    T.wipe(); out.none = bs.kindPick(); for (let c = 5; c < 9; c++) run.grid[R][c] = { s: 'blk_blue', sp: 0 };
    bs.HELP_ON = false; out.off = bs.needHelp(); bs.HELP_ON = true;
    bs.save.best = 0; out.back = bs.needHelp();
    // a tall stack no single shape can finish a row of: the smallest shape goes first
    T.wipe(); const tall = Math.ceil(ROWS * 0.7); for (let r = ROWS - tall; r < ROWS; r++) for (let c = 0; c < 9; c += 2) run.grid[r][c] = { s: 'blk_blue', sp: 0 };
    out.high = bs.needHelp(); out.stack = bs.stackRows(); out.need = ROWS * 0.7;
    let small = 0; for (let i = 0; i < 40; i++) { run.bag = all(); const b0 = run.bag.join(','); if (bs.SMALL.indexOf(bs.kindPick()) >= 0 && run.bag.join(',') === b0) small++; } out.small = small;
    run.grid[ROWS - tall][0] = null; run.grid[ROWS - tall][2] = null; run.grid[ROWS - tall][4] = null; run.grid[ROWS - tall][6] = null; run.grid[ROWS - tall][8] = null; out.justUnder = bs.needHelp();
    return out;
  });
  check('help: off on an empty board for a player with no best wave', a.empty === 0 && a.lowStack === 0, { empty: a.empty, low: a.lowStack });
  check('help: on when the run is three or more waves under best', a.under === 1 && a.back === 0, { under: a.under, back: a.back });
  check('help: only the bar of five can finish that row, and it is the shape picked every time', a.rows[5] === 1 && a.rows.filter(x => x > 0).length === 1 && a.kind === 30 && a.rows.length === 11, { rows: a.rows, kind: a.kind });
  { const q = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const run = bs.run, o = { tees: 0, bare: 0, off: 0, kinds: {}, others: 0, othersPlain: 0, cells: bs.PIECES[bs.TEE].c.length, core: bs.PIECES[bs.TEE].c[bs.TEE_CORE].join(',') };
      for (let i = 0; i < 1500; i++) { const nx = bs.makeNext(); run.spawned++; if (nx.t === bs.TEE) { o.tees++; if (!nx.sp) o.bare++; else { if (nx.sp.i !== bs.TEE_CORE) o.off++; o.kinds[nx.sp.k] = (o.kinds[nx.sp.k] || 0) + 1; } } else { o.others++; if (!nx.sp) o.othersPlain++; } }
      const c = bs.PIECES[bs.TEE].c, m = c[bs.TEE_CORE]; o.touch = c.filter(x => Math.abs(x[0] - m[0]) + Math.abs(x[1] - m[1]) === 1).length; return o; });
    check('the tee: four blocks, and every one dealt carries a special block on the block the other three touch; other shapes still come plain most of the time', q.cells === 4 && q.touch === 3 && q.tees > 60 && q.bare === 0 && q.off === 0 && Object.keys(q.kinds).every(k => ['1', '2', '3', '9'].indexOf(k) >= 0) && q.othersPlain > q.others * 0.4, q); }
  check('help: the bag is left as it was, and an empty board gets no extra shape', a.bagKept === true && a.none === -1, { none: a.none });
  check('help: on at 70% stack height, off just under it', a.high === 2 && a.justUnder === 0, { high: a.high, stack: a.stack, need: a.need, justUnder: a.justUnder });
  check('help: tall stack with no row to finish, a small shape is added', a.small === 40, a.small);
  a = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const run = bs.run; let ok = true; for (let i = 0; i < 8; i++) { let k = 0; while (!run.piece && k++ < 600) bs.step(1 / 60); const next = run.queue[0].t; bs.hardDrop(); for (let j = 0; j < 4; j++) bs.step(1 / 60); k = 0; while ((!run.piece || run.clearing) && k++ < 900) { bs.zombies.length = 0; run.ammo = 0; bs.step(1 / 60); } if (!run.piece || run.piece.t !== next) ok = false; } return ok; });
  check('help: NEXT shows the shape that comes', a === true);
  await page.context().close();

  // ================= 4. double coins
  page = await open('?ads=test', { width: 400, height: 640 });
  a = await page.evaluate(() => { const bs = window.__bs; bs.save.best = 0; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.wave = 4; bs.run.coins = 37; bs.hurtHero(9999); for (let i = 0; i < 40; i++) bs.step(1 / 60); return { ph: bs.ph }; });
  await page.tap('R_NOREVIVE');
  await page.step(1.1);
  a = await page.evaluate(() => { const bs = window.__bs, d = bs.R_DOUBLE(), m = bs.R_MENU(), g = bs.R_AGAIN(); return { scr: bs.scr, shown: bs.doubleShown(), bank: bs.save.bank, coins: bs.run.coins, newBest: !!bs.run.newBest, H: bs.L.H, d, m, g, stat: bs.save.stat.ads['double-coins'] }; });
  check('double coins: offered on the results screen', a.scr === 'over' && a.shown === true && a.bank === 37 && a.stat && a.stat[0] === 1 && a.stat[1] === 0, a);
  check('double coins: fits beside WORLDS on the shortest screen with NEW BEST showing', a.newBest && a.d[0] >= 0 && a.d[0] + a.d[2] + 4 <= a.m[0] && a.H === 640 && a.m[0] + a.m[2] <= 400 && a.d[1] + a.d[3] <= a.H && a.d[1] >= a.g[1] + a.g[3], { d: a.d, m: a.m, g: a.g, H: a.H });
  await page.shot('p1_double_offer');
  await page.tap('R_DOUBLE');
  a = await page.evaluate(() => ({ busy: window.__bs.ADS.busy, card: !!window.__bs.ADS.card }));
  check('double coins: the tap asks for a rewarded ad', a.busy === true && a.card === true, a);
  await page.step(2); await page.waitForTimeout(50); await page.step(0.2);
  a = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, coins: bs.run.coins, doubled: bs.run.doubled, shown: bs.doubleShown(), stat: bs.save.stat.ads['double-coins'], stored: JSON.parse(localStorage.getItem('blockshooter.v1')).bank }; });
  check('double coins: the run\'s coins are banked a second time and saved', a.bank === 74 && a.coins === 74 && a.doubled === true && a.stored === 74 && a.stat[1] === 1, a);
  check('double coins: once a run', a.shown === false);
  await page.shot('p1_double_done');
  await page.tap('R_DOUBLE'); await page.step(0.3);
  a = await page.evaluate(() => ({ bank: window.__bs.save.bank, scr: window.__bs.scr }));
  check('double coins: a second tap there does nothing', a.bank === 74 && a.scr === 'over', a);
  await page.tap('R_MENU'); await page.step(0.2);
  // counters after that run
  a = await page.evaluate(() => { const bs = window.__bs, s = window.BlockShooter.stats(); s.runs = 999; return { stat: bs.save.stat, copyOnly: bs.save.stat.runs !== 999 }; });
  check('counters: the run is logged', a.stat.runs === 1 && a.stat.days === 1 && a.stat.last.length === 1 && a.stat.last[0][0] === 4 && a.stat.ads.revive[0] === 1 && a.stat.ads.revive[1] === 0 && a.copyOnly, a.stat);
  await page.reload(); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
  a = await page.evaluate(() => { const bs = window.__bs; bs.manual = true; return { stat: bs.save.stat, scr: bs.scr }; });
  check('counters: kept across a reload', a.stat.runs === 1 && a.stat.last.length === 1 && a.scr === 'menu', a.stat);
  // hidden screen
  for (let i = 0; i < 4; i++) await page.tap('R_BEST');
  a = await page.evaluate(() => window.__bs.statsOpen);
  check('stats screen: four taps do not open it', a === false);
  await page.tap('R_BEST');
  a = await page.evaluate(() => { const bs = window.__bs; return { open: bs.statsOpen, scr: bs.scr }; });
  check('stats screen: the fifth tap opens it, still on the menu', a.open === true && a.scr === 'menu', a);
  await page.shot('p1_stats');
  await page.tap('R_PLAY');
  a = await page.evaluate(() => { const bs = window.__bs; return { open: bs.statsOpen, scr: bs.scr }; });
  check('stats screen: a tap closes it and starts nothing', a.open === false && a.scr === 'menu', a);
  // ad gap by play frequency
  a = await page.evaluate(() => {
    const bs = window.__bs, s = bs.save.stat, out = {}, t = performance.now() / 1000;
    const tier = (runs, days) => { s.runs = runs; s.days = days; return bs.adTier(); };
    out.tiers = [tier(0, 1), tier(9, 1), tier(10, 1), tier(0, 2), tier(39, 6), tier(40, 1), tier(0, 7)]; out.gap = bs.AD_GAP;
    bs.ADS.t0 = -1e9; bs.ADS.last = t - 100; s.runs = 0; s.days = 1; out.new100 = bs.ADS.canInterstitial(); s.runs = 10; out.reg100 = bs.ADS.canInterstitial();
    bs.ADS.last = t - 70; out.reg70 = bs.ADS.canInterstitial(); s.runs = 40; out.often70 = bs.ADS.canInterstitial(); bs.ADS.last = t - 50; out.often50 = bs.ADS.canInterstitial();
    return out;
  });
  check('ad gap: tiers at 10 runs or 2 days, and 40 runs or 7 days', a.tiers.join('') === '0011122' && a.gap.join(',') === '120,90,60', a);
  check('ad gap: 100 s after an ad, only a regular player gets another', a.new100 === false && a.reg100 === true, a);
  check('ad gap: 70 s needs the top tier, 50 s is too soon for anyone', a.reg70 === false && a.often70 === true && a.often50 === false, a);
  await page.context().close();

  // no rewarded provider: no offer
  page = await open('');
  a = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.coins = 12; bs.hurtHero(9999); for (let i = 0; i < 120; i++) bs.step(1 / 60); return { scr: bs.scr, shown: bs.doubleShown() }; });
  check('double coins: not offered where no rewarded ad exists', a.scr === 'over' && a.shown === false, a);
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
