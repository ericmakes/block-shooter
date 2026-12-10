// Usage: node locker.js <site-dir> <out-dir>
// Checks the locker: skins and dance moves bought with banked coins on the shop's SKINS and MOVES tabs.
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
  async function open(query, vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.addInitScript(SEED); await page.goto(`http://127.0.0.1:${srv.address().port}/${query || ''}`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.step = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); bs.draw(); }, s);
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    return page;
  }
  const toDraft = (page) => page.evaluate(() => { const bs = window.__bs; bs.run.spawnList.length = 0; bs.zombies.length = 0; bs.run.waveTotal = Math.max(1, bs.run.waveTotal); for (let i = 0; i < 60 * 4 && bs.ph !== 'draft'; i++) bs.step(1 / 60); return bs.ph; });

  // ---- a new player: the standard skin, three free moves
  let page = await open('', { width: 390, height: 844 });
  let r = await page.evaluate(() => { const bs = window.__bs; return { skin: bs.save.skin, skins: bs.SKINS.map(k => bs.ownsSkin(k.id) ? 1 : 0).join(''), moves: bs.MOVES.map(m => bs.moveOn(m.d) ? 1 : 0).join(''), list: bs.DANCE_LIST.join(','),
    art: bs.SKINS.filter(k => k.id !== 'classic').map(k => Object.keys(bs.DATA.skins[k.id] || {}).length).join(','), pics: bs.SKINS.filter(k => !bs.DATA.frames['skinpic_' + k.id]).length }; });
  check('new player: standard skin, only the three free moves', r.skin === 'classic' && r.skins === '10000000' && r.moves === '111000000' && r.list === '2,1,5', r);
  check('every skin has all 178 frames listed and a portrait', r.art === '178,178,178,178,178,178,178' && r.pics === 0, r);

  // ---- the shop's tabs
  await page.evaluate(() => { const bs = window.__bs; bs.scr = 'shop'; }); await page.step(0.1); await page.shot('a_boosts');
  await page.tap('tabRect(1)'); await page.step(0.1);
  r = await page.evaluate(() => { const bs = window.__bs, b = bs.R_SHOPBACK(), c = bs.lockRect(7), t = bs.tabRect(2); return { tab: bs.shopTab, bottom: b[1] + b[3], H: bs.L.H, right: c[0] + c[2], top: bs.lockRect(0)[1], tabBottom: t[1] + t[3], h: c[3] }; });
  check('SKINS tab opens and its eight cards fit', r.tab === 1 && r.bottom <= r.H && r.right <= 400 && r.top >= r.tabBottom + 4 && r.h >= 100, r);
  await page.shot('b_skins_new');

  // ---- no coins: nothing is bought
  r = await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 2199; const ok = bs.tapSkin(5); return { ok, bank: bs.save.bank, own: bs.ownsSkin('ninja'), skin: bs.save.skin }; });
  check('skin: one coin short buys nothing', r.ok === false && r.bank === 2199 && !r.own && r.skin === 'classic', r);

  // ---- buy by tapping the card: charged once, worn at once, and the sheet arrives
  await page.evaluate(() => { window.__bs.save.bank = 4000; }); await page.tap('lockRect(5)');
  r = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, own: bs.ownsSkin('ninja'), skin: bs.save.skin }; });
  check('skin: tapping the card buys and wears it', r.bank === 1800 && r.own && r.skin === 'ninja', r);
  await page.waitForFunction('window.__bs.skinReady("ninja")');
  r = await page.evaluate(() => { const bs = window.__bs, a = bs.heroArt('hero_idle0'), b = bs.heroArt('hero_dance6_3'); return { skinFrame: a[0] === bs.DATA.skins.ninja.hero_idle0, dance: b[0] === bs.DATA.skins.ninja.hero_dance6_3, img: !!a[1] && a[1] === b[1] && a[1].width === 2048 }; });
  check('skin: his frames now come from the skin\'s own sheet', r.skinFrame && r.dance && r.img, r);
  await page.step(0.2); await page.shot('c_skins_ninja');
  r = await page.evaluate(() => { const bs = window.__bs; const a = bs.tapSkin(0), s1 = bs.save.skin, b = bs.tapSkin(5); return { a, s1, b, skin: bs.save.skin, bank: bs.save.bank }; });
  check('skin: switching between owned skins is free', r.a && r.s1 === 'classic' && r.b && r.skin === 'ninja' && r.bank === 1800, r);

  // ---- moves: buy, switch off and on, one always stays on
  await page.tap('tabRect(2)'); await page.step(0.3); await page.shot('d_moves');
  await page.tap('lockRect(7)');
  r = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, own: bs.ownsMove(6), list: bs.DANCE_LIST.join(',') }; });
  check('move: tapping the card buys it and it joins the dances, every third turn', r.bank === 300 && r.own && r.list === '6,2,1,6,5', r);
  await page.step(0.5); await page.shot('e_moves_bought');
  r = await page.evaluate(() => { const bs = window.__bs; const off = bs.tapMove(0), l1 = bs.DANCE_LIST.join(','), on1 = bs.moveOn(1); bs.tapMove(1); bs.tapMove(2); const last = bs.tapMove(7), l2 = bs.DANCE_LIST.join(','); bs.tapMove(0);
    return { off, l1, on1, last, l2, l3: bs.DANCE_LIST.join(','), bank: bs.save.bank }; });
  check('move: an owned move switches off and on for free', r.off && r.l1 === '6,2,5' && !r.on1 && r.l3 === '6,1' && r.bank === 300, r);
  check('move: the last move left on cannot be switched off', r.last === false && r.l2 === '6', r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 149; const ok = bs.tapMove(3); return { ok, own: bs.ownsMove(0), bank: bs.save.bank }; });
  check('move: one coin short buys nothing', r.ok === false && !r.own && r.bank === 149, r);

  // ---- it is all still there after a reload
  await page.reload(); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.evaluate(() => { window.__bs.manual = true; });
  r = await page.evaluate(() => { const bs = window.__bs; return { skin: bs.save.skin, ninja: bs.ownsSkin('ninja'), m6: bs.moveOn(6), m2: bs.moveOn(2), list: bs.DANCE_LIST.join(','), bank: bs.save.bank }; });
  check('saved: skin, moves, switches and coins survive a reload', r.skin === 'ninja' && r.ninja && r.m6 && !r.m2 && r.list === '6,1' && r.bank === 149, r);
  await page.waitForFunction('window.__bs.skinReady("ninja") && window.__bs.danceReady');

  // ---- in a run he wears it: aiming, shooting, dancing
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.spawnT = 999; bs.zombies.length = 0; for (let i = 0; i < 20; i++) bs.step(1 / 60);
    const f = bs.heroFrame(), a = bs.heroArt(f); return { f, skin: a[0] === bs.DATA.skins.ninja[f], moves: bs.DANCE_LIST.join(',') }; });
  check('in a run: he dances in his skin, with the moves that are on', /^hero_dance[61]_/.test(r.f) && r.skin, r);
  await page.shot('f_run_ninja_dance');
  await page.evaluate(() => { const bs = window.__bs; bs.run.ammo = 30; bs.spawnZombie('w'); bs.zombies[0].x = 300; for (let i = 0; i < 24; i++) bs.step(1 / 60); }); await page.shot('g_run_ninja_shoot');
  await page.context().close();

  // ---- every skin, worn in the lane and in the shop
  for (const id of ['violet', 'grandpa', 'pirate', 'agent', 'dummy', 'robot']) {
    page = await open('', { width: 390, height: 844 });
    r = await page.evaluate((id) => { const bs = window.__bs; bs.save.bank = 12000; const i = bs.SKINS.findIndex(k => k.id === id); bs.MOVES.forEach((m, j) => { if (!bs.ownsMove(m.d)) bs.tapMove(j); }); bs.scr = 'shop'; bs.shopTab = 1; return { ok: bs.tapSkin(i), price: bs.SKINS[i].price, bank: bs.save.bank, list: bs.DANCE_LIST.join(',') }; }, id);
    await page.waitForFunction((id) => window.__bs.skinReady(id) && window.__bs.danceReady, id);
    await page.step(1.2); await page.shot('h_' + id);
    check('skin ' + id + ': bought, loaded, all nine moves on', r.ok && r.list === '6,8,0,6,2,3,6,7,1,6,5,4', r);
    await page.context().close();
  }

  // ---- old and broken saves
  page = await open('', { width: 390, height: 844 });
  // (the page saves again as it closes, so the old-style save is put in place of the one in memory)
  await page.evaluate(() => { const sv = window.__bs.save; for (const k of ['own', 'off', 'skin']) delete sv[k]; Object.assign(sv, { best: 7, bank: 120, shop: { hp: 2 }, unl: [1, 1, 0, 0], start: 1 }); localStorage.setItem('blockshooter.v1', JSON.stringify(sv)); });
  await page.reload(); await page.waitForFunction('window.__bs && window.__bs.ready');
  r = await page.evaluate(() => { const bs = window.__bs; return { skin: bs.save.skin, best: bs.save.best, bank: bs.save.bank, list: bs.DANCE_LIST.join(','), own: JSON.stringify(bs.save.own) }; });
  check('a save from before the locker loads as a new locker, nothing else lost', r.skin === 'classic' && r.best === 7 && r.bank === 120 && r.list === '2,1,5' && r.own === '{"s":{},"m":{}}', r);
  await page.evaluate(() => { const sv = window.__bs.save; Object.assign(sv, { skin: 'robot', own: 5, off: { 1: 1, 2: 1, 5: 1 } }); localStorage.setItem('blockshooter.v1', JSON.stringify(sv)); });
  await page.reload(); await page.waitForFunction('window.__bs && window.__bs.ready');
  r = await page.evaluate(() => { const bs = window.__bs; return { skin: bs.save.skin, list: bs.DANCE_LIST.join(','), robot: bs.ownsSkin('robot') }; });
  check('a broken save: an unowned skin is taken off, and a move is always on', r.skin === 'classic' && !r.robot && r.list === '2,1,5', r);
  await page.context().close();

  // ---- small screen
  page = await open('', { width: 400, height: 640 });
  await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 260; bs.scr = 'shop'; bs.shopTab = 1; }); await page.step(0.2); await page.shot('i_small_skins');
  r = await page.evaluate(() => { const bs = window.__bs, b = bs.R_SHOPBACK(); const o = { skins: b[1] + b[3], h: bs.lockRect(0)[3] }; bs.shopTab = 0; const c = bs.R_SHOPBACK(); o.boosts = c[1] + c[3]; o.H = bs.L.H; o.row = bs.shopRect(0)[3]; bs.shopTab = 2; return o; });
  check('small screen: every tab fits', r.skins <= r.H && r.boosts <= r.H && r.h >= 96 && r.row >= 60, r);
  await page.step(0.4); await page.shot('j_small_moves');
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
