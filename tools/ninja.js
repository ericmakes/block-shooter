// Usage: node ninja.js <site-dir> <out-dir>
// Checks the NINJA STRIKE wheel prize (who is cut, who is not, that the lane stands still, that it ends) and the SIX SEVEN
// dance move (ninth card, price, frames for every skin, never mixed up with the katana poses).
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
  async function open(opt) {
    opt = opt || {};
    const ctx = await browser.newContext({ viewport: opt.vp || { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: opt.calm ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.addInitScript((o) => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', JSON.stringify(Object.assign({ tut: 1, goals: [{ id: 'k', n: 99999 }, { id: 'rows', n: 99999 }, { id: 'wave', n: 99999 }] }, o.extra || {}))); } catch (e) {} }, opt);
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForFunction('window.__bs.danceReady', null, { timeout: 20000 }); await page.waitForTimeout(200);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.steps = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 120); i++) bs.step(1 / 120); bs.draw(); }, s);
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    return page;
  }
  // a lane set up by hand: kinds at places; returns each zombie's starting state
  const lane = (page, list) => page.evaluate((list) => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.zombies.length = 0; bs.run.spawnList.length = 0; bs.run.ammo = 25; bs.run.specials.length = 0; bs.run.specials.push(1);
    return list.map(([k, x]) => { bs.spawnZombie(k); const z = bs.zombies[bs.zombies.length - 1]; z.x = x; return { k, x, hp: z.hp, arm: z.arm, shield: z.shield }; }); }, list);
  const zs = (page) => page.evaluate(() => window.__bs.zombies.map(z => ({ k: z.k, x: Math.round(z.x * 10) / 10, hp: z.hp, dead: z.dead, arm: z.arm, shield: z.shield })));

  // ================= 1. NINJA STRIKE
  let page = await open(), a, b, c;
  a = await page.evaluate(() => { const bs = window.__bs, o = { rank: bs.SUPER.ninja.rank, name: bs.SUPER.ninja.name, worlds: [] }; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60);
    for (let w = 0; w < 4; w++) { bs.setWorld(w); bs.run.wheelQ = 1; bs.startWheel(); o.worlds.push([bs.run.wheel.set.length, bs.run.wheel.set.indexOf('ninja') >= 0]); bs.run.wheel = null; bs.run.wheelQ = 0; bs.startWheel(); o.worlds[w].push(bs.run.wheel.gold, bs.run.wheel.set.filter(k => k === 'ninja').length); bs.run.wheel = null; } bs.setWorld(0); return o; });
  check('NINJA STRIKE is a rank 5 prize on the wheel of every world (eleven wedges), and twice on every golden wheel', a.rank === 5 && a.name === 'NINJA STRIKE' && a.worlds.every(w => w[0] === 11 && w[1] === true && w[2] === true && w[3] === 2), a.worlds);
  // walker 150, hard hat 180, brute 220, plank 260, boss 300; walker 385 is beyond his reach
  const start = await lane(page, [['w', 150], ['h', 180], ['b', 220], ['s', 260], ['k', 300], ['w', 385]]);
  start[4].hp = await page.evaluate(() => { const z = window.__bs.zombies[4]; z.hp = z.maxHp = 2000; return z.hp; });      // a boss strong enough to outlast both cuts
  a = await page.evaluate(() => { const bs = window.__bs; bs.zombies[0].x = bs.hero.x + 30 + bs.zombies[0].h * 0.2; bs.zombies[0].state = 'attack'; bs.zombies[0].atkT = 0.01; bs.startSuper('ninja'); return { lx: bs.run.sup.lx, hp: bs.run.hp, ammo: bs.run.ammo, sp: bs.run.specials.length, x0: bs.zombies[0].x, reach: bs.NINJA.reach, end: bs.ninjaEnd(), P: bs.run.power, banner: bs.run.banner && bs.run.banner.s }; });
  const near = a.x0, lxWant = (near + 300) / 2;
  check('he lands in the middle of the crowd nearest to him; the walker far down the lane is out of reach', Math.abs(a.lx - lxWant) < 0.01 && 385 - a.lx > a.reach && a.banner === 'NINJA STRIKE!', { lx: a.lx, want: lxWant, reach: a.reach });
  await page.steps(1.0); b = await zs(page); c = await page.evaluate(() => { const bs = window.__bs; return { hp: bs.run.hp, ammo: bs.run.ammo, sp: bs.run.specials.length, shots: bs.shots ? bs.shots.length : -1 }; });
  check('while he is away the zombies stand still, the one at his post does not bite, and nothing is fired', b.every((z, i) => Math.abs(z.x - (i === 0 ? near : start[i].x)) < 0.01 && !z.dead && z.hp === start[i].hp) && c.hp === a.hp && c.ammo === a.ammo && c.sp === a.sp, { xs: b.map(z => z.x), c });
  await page.screenshot({ path: path.join(out, 'n1_air.png') });
  await page.steps(0.16); b = await zs(page); await page.screenshot({ path: path.join(out, 'n2_cut1.png') });
  const D = 160 * a.P, B = 170 * a.P;
  check('first cut: 160 to every zombie in reach (the hat takes its share first; the plank does not stop a blade), the boss takes 170, the far walker nothing', b[0].dead && b[1].arm === 0 && b[1].hp === start[1].hp - (D - start[1].arm) && b[2].hp === start[2].hp - D && !b[2].dead && b[3].hp === start[3].hp - D && b[3].dead && b[4].hp === start[4].hp - B && !b[4].dead && b[5].hp === start[5].hp && !b[5].dead, b.map(z => [z.k, z.hp, z.dead]));
  await page.steps(0.3); b = await zs(page); await page.screenshot({ path: path.join(out, 'n3_cut2.png') });
  check('second cut: every zombie in reach is cut down, the boss has taken 170 twice and stands, the far walker is untouched', b.slice(0, 4).every(z => z.dead) && !b[4].dead && b[4].hp === start[4].hp - 2 * B && !b[5].dead && b[5].hp === start[5].hp, b.map(z => [z.k, z.dead, z.hp]));
  await page.steps(1.0); c = await page.evaluate(() => { const bs = window.__bs; return { sup: !!bs.run.sup, t: bs.run.sup && +bs.run.sup.t.toFixed(2) }; });
  check('2.46 seconds in it is still going', c.sup === true && c.t === 2.46, c);
  await page.steps(0.1); c = await page.evaluate(() => { const bs = window.__bs; return { sup: !!bs.run.sup, kills: bs.run.kills, hp: bs.run.hp }; });
  check('it is over after 2.52 seconds, with four zombies counted and the shooter unhurt', a.end === 2.52 && c.sup === false && c.kills === 4 && c.hp === a.hp, { end: a.end, c });
  await page.steps(0.6); c = await page.evaluate(() => { const bs = window.__bs; return { ammo: bs.run.ammo, moved: bs.zombies.filter(z => !z.dead && z.k === 'w')[0].x }; });
  check('afterwards the lane carries on: he fires again and the far walker walks', c.ammo < a.ammo && c.moved < 385, c);
  await page.context().close();

  page = await open({ calm: true });
  await lane(page, [['w', 150], ['r', 200], ['b', 240]]); await page.evaluate(() => window.__bs.startSuper('ninja')); await page.steps(0.9); await page.screenshot({ path: path.join(out, 'n4_calm.png') }); await page.steps(2.0);
  a = await page.evaluate(() => { const bs = window.__bs; return { sup: !!bs.run.sup, alive: bs.zombies.filter(z => !z.dead).length }; });
  check('reduced motion: the strike runs to its end without the spin, and cuts the same', a.sup === false && a.alive === 0, a);
  await page.context().close();

  page = await open();
  await lane(page, [['w', 150], ['r', 200]]); await page.evaluate(() => { const bs = window.__bs; for (let i = 0; i < 6; i++) delete bs.FR['hero_dance9_' + i]; bs.startSuper('ninja'); }); await page.steps(3.0);
  a = await page.evaluate(() => { const bs = window.__bs; return { sup: !!bs.run.sup, alive: bs.zombies.filter(z => !z.dead).length }; });
  check('before the dance sheet has loaded: ordinary frames stand in and the strike still runs to its end', a.sup === false && a.alive === 0, a);

  await page.context().close();

  // ================= 2. SIX SEVEN
  page = await open();
  a = await page.evaluate(() => { const bs = window.__bs, D = bs.DATA, o = {}; o.moves = bs.MOVES.map(m => m.name + ':' + m.d + ':' + m.price); o.n = D.danceN; 
    o.classic = [8, 9].map(d => { let k = 0; for (let i = 0; i < D.danceN[d]; i++) if (bs.FR['hero_dance' + d + '_' + i] || D.frames['hero_dance' + d + '_' + i]) k++; return k; });
    o.skins = Object.keys(D.skins).map(id => [id, [8, 9].map(d => { let k = 0; for (let i = 0; i < D.danceN[d]; i++) if (D.skins[id]['hero_dance' + d + '_' + i]) k++; return k; }).join('+')]); return o; });
  check('nine moves, the ninth SIX SEVEN for 2,000 coins; its 16 frames and the 6 katana poses are there for the standard shooter and all seven skins', a.moves.length === 9 && a.moves[8] === 'SIX SEVEN:8:2000' && a.n.length === 10 && a.n[8] === 16 && a.n[9] === 6 && a.classic.join('+') === '16+6' && a.skins.length === 7 && a.skins.every(s => s[1] === '16+6'), { moves: a.moves, skins: a.skins });
  await page.context().close();

  page = await open({ extra: { bank: 1999 }, vp: { width: 400, height: 640 } });
  await page.tap('R_SHOP'); await page.tap('tabRect(2)');
  a = await page.evaluate(() => { const bs = window.__bs, r = bs.lockRect(8), back = bs.R_SHOPBACK(), H = bs.H; return { r, back, H, cols: bs.lockCols(), inScreen: r[0] >= 0 && r[0] + r[2] <= 400 && r[1] + r[3] <= back[1], backIn: back[1] + back[3] <= H }; });
  check('smallest screen: the nine cards sit five to a row, the ninth clear of BACK, and BACK is on the screen', a.cols === 5 && a.inScreen && a.backIn, a);
  await page.tap('lockRect(8)'); b = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, own: !!bs.save.own.m[8], list: bs.DANCE_LIST }; });
  check('with 1,999 coins the move stays locked', b.bank === 1999 && !b.own && b.list.indexOf(8) < 0, b);
  await page.evaluate(() => { window.__bs.save.bank = 2000; }); await page.tap('lockRect(8)'); await page.steps(0.4); await page.screenshot({ path: path.join(out, 'n5_sixseven_small.png') });
  b = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, own: !!bs.save.own.m[8], list: bs.DANCE_LIST, f: bs.danceFrame(0.2, bs.DANCE_LIST.indexOf(8)) }; });
  check('with 2,000 it is bought, switched on, and danced', b.bank === 0 && b.own && b.list.indexOf(8) >= 0 && /^hero_dance8_\d+$/.test(b.f), b);
  await page.tap('lockRect(8)'); c = await page.evaluate(() => window.__bs.DANCE_LIST);
  check('a second tap switches it off again', c.indexOf(8) < 0, c);
  await page.context().close();

  page = await open({ extra: { premium: true } });
  a = await page.evaluate(() => { const bs = window.__bs; bs.danceSetup(); const seen = {}; for (let t = 0; t < 200; t += 0.05) seen[bs.danceFrame(t, 0).split('_')[1]] = 1; return { list: bs.DANCE_LIST, sets: Object.keys(seen).sort() }; });
  check('with every move owned he dances all nine, and never the katana poses', a.list.indexOf(8) >= 0 && a.list.indexOf(9) < 0 && a.sets.indexOf('dance9') < 0 && a.sets.length === 9, a);
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  if (fails.length || errs.length) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; } else console.log('ALL CHECKS PASSED');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
