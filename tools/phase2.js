// Usage: node phase2.js <site-dir> <out-dir>
// Checks: the ending at the last wave, the daily run and its stamps, goals, awards, the daily spin, the start boost, vibration.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2], out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
const FAR = '[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]';       // goals that cannot be met, so coins stay countable

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  async function open(query, saveJson, vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.addInitScript((s) => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', s); } catch (e) {} window.__vib = []; try { Object.defineProperty(navigator, 'vibrate', { value: p => { window.__vib.push(p); return true; }, configurable: true }); } catch (e) {} }, saveJson || '{"tut":1,"goals":' + FAR + '}');
    await page.goto(`http://127.0.0.1:${srv.address().port}/${query || ''}`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(300);
    await page.evaluate(() => {
      const bs = window.__bs; bs.manual = true;
      window.T = {
        // empty the lane and the queue so the wave under way counts as cleared, then run on to the pick of a boost
        clearWave() { bs.zombies.length = 0; bs.run.spawnList.length = 0; bs.run.ammo = 0; bs.run.specials.length = 0; let k = 0; while (bs.ph === 'play' && bs.scr === 'play' && k++ < 600) { bs.zombies.length = 0; bs.step(1 / 60); } k = 0; while (bs.ph === 'clear' && k++ < 600) bs.step(1 / 60); return bs.ph; },
        pick() { let k = 0; while (bs.ph === 'draft' && bs.run.phT < 0.5 && k++ < 120) bs.step(1 / 60); bs.run.cards[0] = bs.UPG.find(u => u.id === 'push'); bs.pickCard(0); },      // never the dart crate: its charge would change the next wave
        tap(r) { if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); },
        steps(s) { for (let i = 0; i < Math.round(s * 60); i++) { bs.adTick(1 / 60); bs.step(1 / 60); } },
      };
    });
    page.step = (s) => page.evaluate((s) => { window.T.steps(s); window.__bs.draw(); }, s);
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    return page;
  }

  // ================= 1. the ending
  let page = await open('');
  let a = await page.evaluate(() => {
    const bs = window.__bs, E = bs.EASE_FROM, old = n => (1 + 0.08 * (n - 1)) * Math.pow(1.04, n - 1), o = { E, end: bs.END_WAVE };
    o.early = [1, 3, E].every(n => Math.abs(bs.waveHp(n) - old(n)) < 1e-9 && Math.abs(bs.waveBudget(n) - (3.5 + 1.7 * n)) < 1e-9);
    o.late = Math.abs(bs.waveHp(E + 3) / bs.waveHp(E + 2) - bs.LATE_HP) < 1e-9 && Math.abs(bs.waveBudget(E + 3) - bs.waveBudget(E + 2) - bs.LATE_N) < 1e-9;
    o.gentler = bs.waveHp(20) < old(20) && bs.waveBudget(20) <= 3.5 + 1.7 * 20 && bs.bossX(20) <= 2.8;
    o.after = Math.abs(bs.waveHp(23) / bs.waveHp(22) - 1.08) < 1e-9 && Math.abs(bs.waveBudget(23) - bs.waveBudget(22) - 1.7) < 1e-9;
    o.boss5 = bs.bossX(5); o.boss5want = E >= 5 ? 1 : 1 + bs.BOSS_STEP * (E / 5 - 1) + bs.LATE_BOSS * (5 - E) / 5; o.hp20 = +bs.waveHp(20).toFixed(3); o.old20 = +old(20).toFixed(3); o.boss20 = +bs.bossX(20).toFixed(3);
    return o;
  });
  check('waves: unchanged up to the easing point, gentler from there to wave 20, steep again after', a.early && a.late && a.gentler && a.after && a.end === 20 && Math.abs(a.boss5 - a.boss5want) < 1e-9 && a.boss5 <= 1, a);
  a = await page.evaluate(() => {
    const bs = window.__bs, T = window.T, o = {}; bs.save.bank = 0; bs.startRun(); T.steps(0.5); bs.run.wave = 18; T.clearWave(); T.pick(); o.ph1 = T.clearWave(); T.pick();
    o.wave = bs.run.wave; o.banner = bs.run.banner && bs.run.banner.s; o.boss = bs.run.spawnList.indexOf('k') >= 0; o.won0 = bs.run.won; const c0 = bs.run.coins;
    o.ph2 = T.clearWave(); o.won = bs.run.won; o.wins = bs.save.wins; o.coins = bs.run.coins - c0; o.ph = bs.ph; bs.draw(); return o;
  });
  check('ending: wave 20 is announced as the final wave and has a boss', a.wave === 20 && a.banner === 'FINAL WAVE!' && a.boss && a.won0 === 0, a);
  check('ending: clearing it wins the game, pays 100 coins and opens the win screen', a.won === 2 && a.wins === 1 && a.coins >= 100 && a.ph === 'win', a);
  await page.step(0.8); await page.shot('p2_win');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, g = bs.R_WINGO(), e = bs.R_WINEND(); const o = { fits: e[1] + e[3] <= bs.L.H && g[1] + g[3] <= e[1] }; T.tap(bs.R_WINGO); o.ph = bs.ph; T.pick(); o.wave = bs.run.wave; o.scr = bs.scr; o.banner = bs.run.banner && bs.run.banner.s; const w = bs.save.wins; bs.run.wave = 24; T.clearWave(); o.again = bs.save.wins - w; o.ph3 = bs.ph; return o; });
  check('ending: KEEP GOING leads to a boost and wave 21, and the game is not won twice', a.fits && a.ph === 'draft' && a.wave === 21 && a.scr === 'play' && a.again === 0 && a.ph3 === 'draft', a);
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T; bs.startRun(); T.steps(0.5); bs.run.wave = 18; T.clearWave(); T.pick(); T.clearWave(); T.pick(); T.clearWave(); T.steps(0.8); T.tap(bs.R_WINEND); T.steps(1.2); bs.draw(); return { scr: bs.scr, hp: bs.run.hp > 0, best: bs.save.best, won: bs.run.won, wins: bs.save.wins, award: bs.awardState(bs.AWARDS[3]), ha: bs.run.ha.k }; });
  check('ending: FINISH ends the run as a win, best wave 20, award ready', a.scr === 'over' && a.hp && a.best === 20 && a.wins === 2 && a.award === 1 && a.ha === 'cheer', a);
  await page.shot('p2_victory');
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); window.T.steps(1); bs.run.wave = 7; bs.draw(); }); await page.shot('p2_hud');
  await page.context().close();

  // ================= 2. daily run
  const seq = async () => {
    const p = await open('');
    const r = await p.evaluate(() => {
      const bs = window.__bs, T = window.T, o = {}; bs.save.best = 30;
      T.tap(bs.R_QUICK(0)); o.panel = bs.menuPanel; bs.draw(); return o;
    });
    await p.shot('p2_daily_panel');
    const r2 = await p.evaluate(() => {
      const bs = window.__bs, T = window.T, o = {};
      T.tap(bs.R_PANELGO); o.scr = bs.scr; o.daily = bs.run.daily; o.seed = bs.run.seed; o.world = bs.wi; o.help = bs.needHelp(); o.panelAfter = bs.menuPanel;
      o.w1 = bs.run.spawnList.join(''); o.shapes = bs.run.queue.map(q => q.t); for (let i = 0; i < 40; i++) o.shapes.push(bs.makeNext().t);
      T.steps(0.5); o.boost = bs.boostShown(); T.clearWave(); T.pick(); o.w2 = bs.run.spawnList.join(''); T.clearWave(); T.pick(); o.w3 = bs.run.spawnList.join('');
      return o;
    });
    return { p, r: Object.assign(r, r2) };
  };
  const A = await seq(), B = await seq();
  check('daily run: the menu card opens a panel and PLAY starts it in the Backyard', A.r.panel === 'daily' && A.r.panelAfter === null && A.r.scr === 'play' && A.r.daily === true && A.r.world === 0 && /^d\d+-\d+-\d+$/.test(A.r.seed), { seed: A.r.seed, scr: A.r.scr });
  check('daily run: two players get the same 43 shapes', A.r.shapes.length === 43 && A.r.shapes.join(',') === B.r.shapes.join(','), A.r.shapes.slice(0, 12));
  check('daily run: and the same first three waves', A.r.w1.length > 0 && A.r.w1 === B.r.w1 && A.r.w2 === B.r.w2 && A.r.w3 === B.r.w3, { w1: A.r.w1, w3: A.r.w3 });
  check('daily run: no help and no start boost in it', A.r.help === 0 && A.r.boost === false, { help: A.r.help, boost: A.r.boost });
  a = await B.p.evaluate(() => { const bs = window.__bs, o = {}; bs.run.seed = 'd1999-1-1'; bs.run.count = 3; bs.run.bag = []; o.other = []; for (let i = 0; i < 40; i++) o.other.push(bs.makeNext().t); bs.startRun(true); o.notDaily = bs.run.daily; o.n1 = []; for (let i = 0; i < 40; i++) o.n1.push(bs.makeNext().t); return o; });
  check('daily run: another date deals other shapes; an ordinary run is not seeded', a.other.join(',') !== A.r.shapes.slice(3).join(',') && a.notDaily === false, {});
  await B.p.context().close();
  page = A.p;
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; bs.save.bank = 0; bs.run.coins = 7; bs.hurtHero(9999); T.steps(1.5); bs.draw(); o.scr = bs.scr; o.daily = bs.save.daily; o.bank = bs.save.bank; o.stamp = bs.run.stamp; o.life = bs.save.life.stamps; o.done = bs.dailyDone(); return o; });
  check('daily run: its end stamps the card and pays 20 coins', a.scr === 'over' && a.daily.stamps === 1 && a.daily.day === A.r.seed.slice(1) && a.bank === 27 && a.stamp.n === 1 && a.stamp.coins === 20 && a.life === 1 && a.done, a);
  await page.shot('p2_daily_result');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.tap(bs.R_MENU); T.steps(0.2); o.scr = bs.scr; bs.startDaily(); o.scr2 = bs.scr; T.tap(bs.R_QUICK(0)); bs.draw(); o.panel = bs.menuPanel; return o; });
  check('daily run: only one a day', a.scr === 'menu' && a.scr2 === 'menu' && a.panel === 'daily', a);
  await page.shot('p2_daily_done');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.tap(bs.R_PANELX); o.closed = bs.menuPanel === null; bs.save.daily.day = '2020-1-1'; const b0 = bs.save.bank; bs.startDaily(); T.steps(0.5); bs.run.coins = 0; bs.hurtHero(9999); T.steps(1.5); o.stamps = bs.save.daily.stamps; o.paid = bs.save.bank - b0; o.n = bs.run.stamp.n; return o; });
  check('daily run: a later day adds the second stamp for 25 coins; a gap costs nothing', a.closed && a.stamps === 2 && a.paid === 25 && a.n === 2, a);
  await page.context().close();

  // ================= 3. goals
  page = await open('', '{"tut":1}');
  a = await page.evaluate(() => { const bs = window.__bs, g = bs.save.goals; return { n: g.length, ids: g.map(x => x.id), distinct: new Set(g.map(x => x.id)).size, valid: g.every(x => bs.goalDef(x).n.indexOf(x.n) >= 0 && !x.done) }; });
  check('goals: three of different kinds are set for a player who has none', a.n === 3 && a.distinct === 3 && a.valid, a);
  a = await page.evaluate(() => {
    const bs = window.__bs, T = window.T, o = {}; bs.save.goals = [{ id: 'k', n: 50, done: false }, { id: 'multi', n: 2, done: false }, { id: 'wave', n: 3, done: false }]; bs.save.bank = 0;
    bs.startRun(); T.steps(0.5); o.kept = bs.save.goals.map(g => g.id + g.n).join(','); o.b0 = bs.save.bank;
    bs.run.kills = 49; T.steps(0.1); o.notYet = bs.save.goals[0].done; bs.run.kills = 50; T.steps(0.1); o.k = bs.save.goals[0].done; o.b1 = bs.save.bank; o.float = bs.floats.map(f => f.s).filter(s => /^GOAL/.test(s));
    bs.run.maxRows = 2; T.steps(0.1); o.b2 = bs.save.bank; bs.run.wave = 3; T.steps(0.1); o.w3 = bs.save.goals[2].done; bs.run.wave = 4; T.steps(0.1); o.w4 = bs.save.goals[2].done; o.b3 = bs.save.bank; o.goalCoins = bs.run.goalCoins;
    bs.draw(); return o;
  });
  check('goals: unmet goals are kept at the start of a run', a.kept === 'k50,multi2,wave3' && a.b0 === 0, a.kept);
  check('goals: each is paid the moment it is met, 15, 10 and 10 coins, with a GOAL float', a.notYet === false && a.k === true && a.b1 === 15 && a.float.length === 1 && a.b2 === 25 && a.w3 === false && a.w4 === true && a.b3 === 35 && a.goalCoins === 35, a);
  await page.shot('p2_goals_rim');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; bs.setPaused(true); bs.draw(); o.paused = bs.paused; return o; });
  await page.shot('p2_paused');
  a = await page.evaluate(() => {
    const bs = window.__bs, T = window.T, o = {}; bs.setPaused(false); bs.save.goals[1].done = false; const keep = bs.save.goals[1].id + bs.save.goals[1].n; bs.startRun();
    o.n = bs.save.goals.length; o.undone = bs.save.goals.every(g => !g.done); o.kept = bs.save.goals.some(g => g.id + g.n === keep); o.distinct = new Set(bs.save.goals.map(g => g.id)).size;
    bs.hurtHero(9999); T.steps(1.5); T.tap(bs.R_MENU); T.steps(0.2); T.tap(bs.R_QUICK(2)); bs.draw(); o.panel = bs.menuPanel; return o;
  });
  check('goals: met ones are swapped at the next run, the unmet one stays', a.n === 3 && a.undone && a.kept && a.distinct === 3 && a.panel === 'goals', a);
  await page.shot('p2_goals_panel');
  await page.context().close();

  // ================= 4. awards
  page = await open('', null, { width: 400, height: 640 });
  a = await page.evaluate(() => {
    const bs = window.__bs, T = window.T, o = {}; bs.save.best = 10; bs.save.bank = 0; bs.save.life.kills = 37; o.ready = bs.awardsReady();
    T.tap(bs.R_SHOP); o.tabs = bs.shopTabs().join(','); T.tap(bs.tabRect(3)); o.tab = bs.tabName(); bs.draw();
    const rs = bs.AWARDS.map((_, i) => bs.awardRect(i)), back = bs.R_SHOPBACK(); o.H = bs.L.H;
    o.fits = rs.every(r => r[0] >= 0 && r[0] + r[2] <= 400 && r[1] + r[3] <= back[1]) && back[1] + back[3] <= bs.L.H && rs[11][1] > rs[9][1] && rs[1][0] > rs[0][0] + rs[0][2];
    o.states = bs.AWARDS.map(x => bs.awardState(x)).join('');
    return o;
  });
  check('awards: a fourth tab of the shop, twelve cells that fit the shortest screen', a.tabs === 'BOOSTS,SKINS,MOVES,AWARDS' && a.tab === 'AWARDS' && a.fits && a.H === 640, a);
  check('awards: reaching wave 10 makes two of them ready', a.ready === 2 && a.states === '110000000000', a.states);
  await page.shot('p2_awards');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.tap(bs.awardRect(0)); o.bank1 = bs.save.bank; o.s0 = bs.awardState(bs.AWARDS[0]); T.tap(bs.awardRect(0)); o.bank2 = bs.save.bank; T.tap(bs.awardRect(2)); o.bank3 = bs.save.bank; T.tap(bs.awardRect(1)); o.bank4 = bs.save.bank; o.ready = bs.awardsReady(); o.stored = JSON.parse(localStorage.getItem('blockshooter.v1')).awards; bs.draw(); return o; });
  check('awards: a tap claims a ready one once, and nothing else', a.bank1 === 20 && a.s0 === 2 && a.bank2 === 20 && a.bank3 === 20 && a.bank4 === 60 && a.ready === 0 && a.stored.w5 === 1 && a.stored.w10 === 1, a);
  await page.shot('p2_awards_claimed');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.tap(bs.R_SHOPBACK); const k0 = bs.save.life.kills, r0 = bs.save.life.rows; bs.startRun(); T.steps(6); bs.spawnZombie('w'); const z = bs.zombies[bs.zombies.length - 1]; z.hp = 1; z.x = 200; bs.run.ammo = 3; T.steps(3); o.kills = bs.save.life.kills - k0; o.run = bs.run.kills; return o; });
  check('awards: zombies stopped are counted for good', a.kills === a.run && a.run >= 1, a);
  await page.context().close();

  // ================= 5. daily spin
  page = await open('');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; bs.save.bank = 0; o.left = bs.spinLeft(); o.can = bs.spinCan(); T.tap(bs.R_QUICK(1)); o.panel = bs.menuPanel; T.tap(bs.R_PANELGO); o.spinning = !!bs.spin && !bs.spin.done; o.n = bs.save.spin.n; T.steps(1); bs.draw(); o.bankMid = bs.save.bank; return o; });
  check('daily spin: one free spin, started from its panel', a.left === 2 && a.can && a.panel === 'spin' && a.spinning && a.n === 1 && a.bankMid === 0, a);
  await page.shot('p2_spin');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.steps(2.6); bs.draw(); const s = bs.spin, seg = Math.PI * 2 / bs.SPIN_PRIZES.length, a = bs.spinAngle(); o.done = s.done; o.prize = bs.SPIN_PRIZES[s.idx]; o.bank = bs.save.bank; o.under = Math.floor((((-a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / seg); o.idx = s.idx; o.left = bs.spinLeft(); o.can = bs.spinCan(); T.tap(bs.R_PANELGO); T.steps(0.5); o.bank2 = bs.save.bank; o.n = bs.save.spin.n; return o; });
  check('daily spin: the wedge under the pointer is the prize, and it is banked', a.done && a.bank === a.prize && a.under === a.idx, a);
  check('daily spin: with no ads there is no second spin', a.left === 1 && a.can === false && a.bank2 === a.bank && a.n === 1, a);
  await page.shot('p2_spin_done');
  a = await page.evaluate(() => { const bs = window.__bs; bs.save.spin.day = '2020-1-1'; return { left: bs.spinLeft(), eq: bs.SPIN_PRIZES.length === 8 }; });
  check('daily spin: a new day brings the free spin back', a.left === 2 && a.eq, a);
  await page.context().close();
  page = await open('?ads=test');
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; bs.save.bank = 0; T.tap(bs.R_QUICK(1)); T.tap(bs.R_PANELGO); T.steps(3.4); o.b1 = bs.save.bank; o.can = bs.spinCan(); T.tap(bs.R_PANELGO); o.ad = bs.ADS.busy; return o; });
  await page.step(2); await page.waitForTimeout(50);
  a = Object.assign(a, await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.steps(0.2); o.spinning = !!bs.spin && !bs.spin.done; T.steps(3.4); o.b2 = bs.save.bank; o.left = bs.spinLeft(); T.tap(bs.R_PANELGO); T.steps(0.3); o.ad2 = bs.ADS.busy; o.stat = bs.save.stat.ads['daily-spin']; return o; }));
  check('daily spin: the second spin is a rewarded ad, and there is no third', a.b1 > 0 && a.can && a.ad === true && a.spinning && a.b2 > a.b1 && a.left === 0 && a.ad2 === false && a.stat && a.stat[1] === 1, a);

  // ================= 6. start boost (same page: rewarded ads on)
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.tap(bs.R_PANELX); bs.startRun(); T.steps(0.6); bs.draw(); o.shown = bs.boostShown(); o.seen = (bs.save.stat.ads['start-boost'] || [0])[0]; return o; });
  check('start boost: offered in the empty SPECIAL box at the start of a run', a.shown === true && a.seen === 1, a);
  await page.shot('p2_boost');
  await page.evaluate(() => { const bs = window.__bs; window.T.tap(bs.R_BOOST); });
  a = await page.evaluate(() => ({ busy: window.__bs.ADS.busy }));
  await page.step(2); await page.waitForTimeout(50);
  a = Object.assign(a, await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; T.steps(0.2); o.sp = bs.run.specials.join(''); o.boosted = bs.run.boosted; o.shown = bs.boostShown(); o.stat = bs.save.stat.ads['start-boost']; bs.draw(); return o; }));
  check('start boost: the ad gives a bomb, a fireball and a freeze, once', a.busy === true && /^[123]{0,3}$/.test(a.sp) && a.boosted === true && a.shown === false && a.stat[1] === 1, a);
  a = await page.evaluate(() => { const bs = window.__bs, T = window.T, o = {}; bs.startRun(); T.steps(0.6); o.fresh = bs.boostShown(); bs.run.placed = 3; o.late = bs.boostShown(); bs.run.placed = 0; bs.run.specials.push(1); o.has = bs.boostShown(); bs.run.specials.length = 0; bs.run.wave = 2; o.wave2 = bs.boostShown(); return o; });
  check('start boost: gone after three shapes, with ammo already there, or past wave 1', a.fresh && !a.late && !a.has && !a.wave2, a);
  await page.context().close();
  page = await open('');
  a = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); window.T.steps(0.6); return { shown: bs.boostShown() }; });
  check('start boost: not offered where no rewarded ad exists', a.shown === false, a);

  // ================= 7. vibration (same page: the stub records every call)
  a = await page.evaluate(() => {
    const bs = window.__bs, T = window.T, o = {}, R = bs.L.ROWS - 1, clear = () => { const run = bs.run; for (const row of run.grid) row.fill(null); for (let c = 0; c < 8; c++) run.grid[R][c] = { s: 'blk_blue', sp: 0 }; run.grid[R - 1][0] = { s: 'blk_red', sp: 0 }; run.clearing = null; run.piece = { t: 6, rot: 0, x: 8, y: R, sp: null }; bs.lockPiece(true); T.steps(0.4); };
    o.can = bs.canBuzz(); window.__vib.length = 0; clear(); o.onClear = window.__vib.length; o.first = window.__vib[0];
    bs.setPaused(true); bs.draw(); T.tap(bs.R_BUZZ); o.stillPaused = bs.paused; o.haptic = bs.save.haptic; o.stored = JSON.parse(localStorage.getItem('blockshooter.v1')).haptic;
    T.tap([10, 300, 20, 20]); o.resumed = !bs.paused; window.__vib.length = 0; clear(); bs.hurtHero(5); o.offCalls = window.__vib.length;
    bs.setPaused(true); T.tap(bs.R_BUZZ); o.on = bs.save.haptic; bs.draw(); return o;
  });
  check('vibration: a row clear buzzes', a.can && a.onClear >= 1 && a.first === 20, a);
  check('vibration: the switch on the pause screen turns it off and on without resuming', a.stillPaused && a.haptic === false && a.stored === false && a.resumed && a.offCalls === 0 && a.on === true, a);
  await page.shot('p2_pause_switch');
  await page.context().close();

  // ================= 8. the menu on the shortest screen
  page = await open('', null, { width: 400, height: 640 });
  a = await page.evaluate(() => { const bs = window.__bs, q = [0, 1, 2].map(i => bs.R_QUICK(i)), p = bs.R_PLAY(), pn = bs.R_PANEL(), go = bs.R_PANELGO(); bs.draw(); return { H: bs.L.H, on: bs.quickOn(), row: q.every(r => r[1] + r[3] <= p[1] && r[0] >= 0 && r[0] + r[2] <= 400), gap: q[1][0] - q[0][0] - q[0][2], panel: pn[1] + pn[3] <= bs.L.H && go[1] + go[3] <= pn[1] + pn[3] }; });
  check('menu: the three cards sit above PLAY and every panel fits at 640 high', a.H === 640 && a.on && a.row && a.gap > 0 && a.panel, a);
  await page.shot('p2_menu_640');
  for (const [i, n] of [[0, 'daily'], [1, 'spin'], [2, 'goals']]) { await page.evaluate((i) => { const bs = window.__bs; bs.menuPanel = null; window.T.tap(bs.R_QUICK(i)); bs.draw(); }, i); await page.shot('p2_640_' + n); }
  await page.context().close();
  page = await open('', '{}');
  a = await page.evaluate(() => { const bs = window.__bs; return { scr: bs.scr, on: bs.quickOn() }; });
  check('menu: a brand-new player still goes straight into a run', a.scr === 'play', a);
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
