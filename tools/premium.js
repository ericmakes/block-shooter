// Usage: node premium.js <site-dir> <out-dir>
// Checks Turbo (earned at every tenth clear in a row, always on with Turbo Mode) and the Premium unlock.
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
  async function open(query, vp, init) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    if (init) await ctx.addInitScript(init);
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

  // =========== Turbo Mode
  let page = await open('');
  let r = await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 5999; bs.scr = 'shop'; const i = bs.SHOP.findIndex(x => x.id === 'turbo'), a = bs.buyShop(i); bs.save.bank = 6000; const b = bs.buyShop(i);
    return { i, a, b, bank: bs.save.bank, own: bs.turboOwned(), price: bs.SHOP[i].price[0], dearest: Math.max(...bs.SHOP.map(x => x.price[x.price.length - 1]), ...bs.SKINS.map(x => x.price), ...bs.MOVES.map(x => x.price)) }; });
  check('Turbo Mode: 6,000 coins, the dearest item; one coin short buys nothing', r.a === false && r.b === true && r.bank === 0 && r.own && r.price === 6000 && r.dearest === 6000, r);
  await page.step(0.1); await page.shot('a_boosts_turbo_owned');
  await page.context().close();

  // not owned: the board waits while he fires; ten clears in a row switch Turbo on until the wave is cleared
  page = await open('');
  const volleyOn = `(() => { const bs = window.__bs, run = bs.run; run.spawnT = 999; bs.zombies.length = 0; bs.spawnZombie('k'); const z = bs.zombies[0]; z.x = 330; z.hp = z.maxHp = 1e6; run.ammo = 400; run.hp = run.maxHp; for (let i = 0; i < 20; i++) bs.step(1 / 60); })()`;
  const clearRow = `(() => { const bs = window.__bs, run = bs.run, R = bs.L.ROWS - 1; for (const row of run.grid) row.fill(null); for (let c = 0; c < 8; c++) run.grid[R][c] = { s: 'blk_blue', sp: 0 }; run.grid[R - 1][0] = { s: 'blk_red', sp: 0 }; run.clearing = null; run.piece = { t: 6, rot: 0, x: 8, y: R, sp: null }; bs.lockPiece(true); for (let i = 0; i < 24; i++) bs.step(1 / 60); })()`;
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 40; i++) bs.step(1 / 60); }); await page.evaluate(volleyOn);
  r = await page.evaluate(() => { const bs = window.__bs; return { own: bs.turboOwned(), on: bs.turboOn(), volley: bs.volley(), move: bs.tryMove(1) }; });
  check('not owned: the board waits while he fires', !r.own && !r.on && r.volley && r.move === false, r);
  await page.step(0.1); await page.shot('b_firing_waiting');
  await page.evaluate(() => { window.__bs.run.streak = 8; window.__bs.run.miss = 0; }); await page.evaluate(clearRow);
  r = await page.evaluate(() => ({ streak: window.__bs.run.streak, on: window.__bs.turboOn() }));
  check('Turbo: nine clears in a row are not enough', r.streak === 9 && r.on === false, r);
  await page.evaluate(clearRow);
  r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; const o = { streak: run.streak, on: bs.turboOn(), banner: run.banner && run.banner.s }; run.ammo = 400; for (let i = 0; i < 45; i++) bs.step(1 / 60);
    const y0 = run.piece && run.piece.y, mv = bs.tryMove(1) || bs.tryMove(-1); for (let i = 0; i < 90; i++) bs.step(1 / 60);
    return Object.assign(o, { volley: bs.volley(), ammo: run.ammo > 0, piece: !!run.piece, mv, fell: run.piece ? run.piece.y > y0 || run.placed > 0 : run.placed > 0 }); });
  check('Turbo: the tenth clear in a row switches it on', r.streak === 10 && r.on === true && r.banner === 'TURBO!', r);
  check('Turbo: blocks come down and can be moved while he is still firing', !r.volley && r.ammo && r.piece && r.mv && r.fell, r);
  await page.shot('d_turbo_running');
  r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; run.wheelQ = 1; const w = bs.volley(); run.wheelQ = 0; return { wheelStops: w }; });
  check('Turbo: the wheel still stops the board', r.wheelStops === true, r);
  await page.evaluate(() => { window.__bs.run.ammo = 0; }); await toDraft(page); await page.step(0.6);
  r = await page.evaluate(() => { const bs = window.__bs; return { on: bs.turboOn(), turbo: bs.run.turbo, ph: bs.ph }; });
  check('Turbo: it ends when the wave is cleared', r.on === false && r.turbo === 0 && r.ph === 'draft', r);
  await page.evaluate(() => { const bs = window.__bs; bs.run.cards[0] = bs.UPG.find(u => u.id === 'push'); bs.pickCard(0); }); await page.step(0.3); await page.evaluate(volleyOn);
  r = await page.evaluate(() => { const bs = window.__bs; return { volley: bs.volley(), move: bs.tryMove(1) }; });
  check('Turbo: in the next wave the board waits again', r.volley === true && r.move === false, r);
  await page.evaluate(() => { window.__bs.run.streak = 19; window.__bs.run.miss = 0; }); await page.evaluate(clearRow);
  r = await page.evaluate(() => ({ streak: window.__bs.run.streak, on: window.__bs.turboOn() }));
  check('Turbo: the twentieth clear in a row switches it on again', r.streak === 20 && r.on === true, r);
  // earned between two waves: it holds through the next one
  r = await page.evaluate((clearRow) => {
    const bs = window.__bs, run = bs.run, o = {}; run.ammo = 0; run.specials.length = 0; bs.zombies.length = 0; run.spawnList.length = 0; let k = 0; while (bs.ph === 'play' && k++ < 600) { bs.zombies.length = 0; bs.step(1 / 60); }
    o.ph = bs.ph; o.offAtClear = !bs.turboOn(); run.streak = 29; run.miss = 0; eval(clearRow); o.onBetween = bs.turboOn(); k = 0; while (bs.ph === 'clear' && k++ < 600) bs.step(1 / 60);
    k = 0; while (run.phT < 0.5 && k++ < 120) bs.step(1 / 60); bs.pickCard(0); for (let i = 0; i < 30; i++) bs.step(1 / 60); o.onNextWave = bs.turboOn(); o.ph2 = bs.ph;
    run.ammo = 0; run.specials.length = 0; bs.zombies.length = 0; run.spawnList.length = 0; k = 0; while (bs.ph === 'play' && k++ < 600) { bs.zombies.length = 0; bs.step(1 / 60); } o.offAfter = !bs.turboOn(); return o;
  }, clearRow);
  check('Turbo: earned between two waves, it holds until the next wave is cleared', r.ph === 'clear' && r.offAtClear && r.onBetween && r.onNextWave && r.ph2 === 'play' && r.offAfter, r);
  // Turbo Mode from the shop: always on
  r = await page.evaluate((volleyOn) => {
    const bs = window.__bs, o = {}; bs.save.shop.turbo = 1; bs.startRun(); for (let i = 0; i < 40; i++) bs.step(1 / 60); o.start = bs.turboOn(); eval(volleyOn); o.volley = bs.volley(); o.move = bs.tryMove(1) || bs.tryMove(-1);
    const run = bs.run; run.ammo = 0; run.specials.length = 0; bs.zombies.length = 0; run.spawnList.length = 0; let k = 0; while (bs.ph !== 'draft' && k++ < 900) { bs.zombies.length = 0; bs.step(1 / 60); }
    o.afterWave = bs.turboOn(); o.turbo = run.turbo; bs.draw(); return o;
  }, volleyOn);
  check('Turbo Mode owned: on from the first shape and still on after a wave is cleared', r.start && r.volley === false && r.move && r.afterWave && r.turbo === 0, r);
  await page.evaluate(() => { const bs = window.__bs; bs.pickCard(0); for (let i = 0; i < 90; i++) bs.step(1 / 60); bs.draw(); }); await page.shot('c_turbo_owned');
  await page.context().close();

  // =========== Premium
  // no host and no test mode: nothing to buy, so no tab
  page = await open('');
  r = await page.evaluate(() => { const bs = window.__bs; return { offer: bs.premiumOffer(), tabs: bs.shopTabs().join(','), premium: bs.save.premium }; });
  check('no host: Premium is not offered and the tab is not shown', r.offer === '' && r.tabs === 'BOOSTS,SKINS,MOVES,AWARDS' && r.premium === false, r);
  await page.context().close();

  // test mode: a switch
  page = await open('?ads=test');
  await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 300; bs.tapSkin(1); bs.scr = 'shop'; }); await page.tap('tabRect(3)'); await page.step(0.1);
  r = await page.evaluate(() => { const bs = window.__bs, b = bs.R_SHOPBACK(), q = bs.R_PREMIUM(), pr = bs.premRect(); return { tab: bs.shopTab, tabs: bs.shopTabs().length, offer: bs.premiumOffer(), fits: b[1] + b[3] <= bs.L.H && q[1] + q[3] <= pr[1] + pr[3] }; });
  check('test mode: the PREMIUM tab opens and fits', r.tab === 3 && r.tabs === 5 && r.offer === 'test' && r.fits, r);
  await page.shot('f_premium_off');
  await page.tap('R_PREMIUM'); await page.step(0.1);
  r = await page.evaluate(() => { const bs = window.__bs; return { premium: bs.save.premium, skins: bs.SKINS.every(k => bs.ownsSkin(k.id)), moves: bs.MOVES.every(m => bs.moveOn(m.d)), boosts: bs.SHOP.map(x => x.id + (bs.save.shop[x.id] || 0)).join(','),
    turbo: bs.turboOwned(), adFree: bs.adFree(), list: bs.DANCE_LIST.join(','), later: bs.ownsSkin('a_skin_added_next_year'), bank: bs.save.bank }; });
  check('Premium on: every skin, every move, Turbo and no ads', r.premium && r.skins && r.moves && r.turbo && r.adFree && r.list === '6,8,0,6,2,3,6,7,1,6,5,4', r);
  check('Premium on: a skin added later is owned too, and no coins were taken', r.later === true && r.bank === 0, r);
  await page.shot('g_premium_on');
  await page.evaluate(() => { const bs = window.__bs; bs.tapSkin(7); bs.shopTab = 0; }); await page.step(0.1); await page.shot('h_boosts_premium');
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); return { hp: bs.run.maxHp, ammo: bs.run.ammo, skin: bs.save.skin }; });
  check('Premium on: every boost at full in a run', r.hp === 150 && r.ammo === 50 && r.skin === 'robot', r);
  await page.evaluate(() => { const bs = window.__bs; bs.hurtHero(9999); for (let i = 0; i < 60 * 9; i++) bs.step(1 / 60); });
  await page.reload(); await page.waitForFunction('window.__bs && window.__bs.ready');
  r = await page.evaluate(() => { const bs = window.__bs; return { premium: bs.save.premium, skin: bs.save.skin }; });
  check('Premium is saved', r.premium === true && r.skin === 'robot', r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.tapPremium(); return { premium: bs.save.premium, skin: bs.save.skin, violet: bs.ownsSkin('violet'), robot: bs.ownsSkin('robot'), turbo: bs.turboOwned(), list: bs.DANCE_LIST.join(','), hpLv: bs.save.shop.hp || 0 }; });
  check('test switch off: back to what was bought with coins', !r.premium && r.skin === 'classic' && r.violet && !r.robot && !r.turbo && r.list === '2,1,5', r);
  await page.context().close();

  // a host that sells it
  const host = (ok, extra) => `window.BSAds = Object.assign({ rewarded: () => Promise.resolve(true), interstitial: () => Promise.resolve(), purchasePremium: () => Promise.resolve(${ok}), premiumPrice: '$4.99' }, ${extra || '{}'});`;
  page = await open('', null, host(true));
  await page.evaluate(() => { window.__bs.scr = 'shop'; window.__bs.shopTab = 3; }); await page.step(0.1); await page.shot('i_premium_host');
  r = await page.evaluate(() => { const bs = window.__bs; return { offer: bs.premiumOffer(), before: bs.save.premium }; });
  await page.tap('R_PREMIUM'); await page.waitForTimeout(100);
  r = Object.assign(r, await page.evaluate(() => { const bs = window.__bs; return { after: bs.save.premium, api: window.BlockShooter.premium, robot: bs.ownsSkin('robot') }; }));
  check('host: the button asks the host, and a yes unlocks everything', r.offer === 'buy' && r.before === false && r.after === true && r.api === true && r.robot, r);
  await page.context().close();
  page = await open('', null, host(false));
  await page.evaluate(() => { window.__bs.scr = 'shop'; window.__bs.shopTab = 3; }); await page.tap('R_PREMIUM'); await page.waitForTimeout(100);
  r = await page.evaluate(() => ({ premium: window.__bs.save.premium }));
  check('host: a no unlocks nothing', r.premium === false, r);
  r = await page.evaluate(() => { window.BlockShooter.setPremium(true); const a = window.__bs.save.premium; window.BlockShooter.setPremium(false); return { a, b: window.__bs.save.premium }; });
  check('host: BlockShooter.setPremium sets and clears it', r.a === true && r.b === false, r);
  await page.context().close();
  page = await open('', null, host(false, '{ premium: true }'));
  r = await page.evaluate(() => ({ premium: window.__bs.save.premium, turbo: window.__bs.turboOwned() }));
  check('host: an owner is recognised at start-up', r.premium === true && r.turbo, r);
  await page.context().close();

  // small screen
  page = await open('?ads=test', { width: 400, height: 640 });
  await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 260; bs.scr = 'shop'; }); await page.step(0.1); await page.shot('j_small_boosts');
  r = await page.evaluate(() => { const bs = window.__bs, o = {}; const b = bs.R_SHOPBACK(); o.boosts = b[1] + b[3]; o.card = bs.shopRect(3); bs.shopTab = 3; const c = bs.R_SHOPBACK(), q = bs.R_PREMIUM(), pr = bs.premRect(); o.prem = c[1] + c[3]; o.btn = q[1] + q[3] <= pr[1] + pr[3]; o.H = bs.L.H; return o; });
  check('small screen: the boosts and the PREMIUM tab fit', r.boosts <= r.H && r.prem <= r.H && r.btn && r.card[3] >= 100 && r.card[0] + r.card[2] <= 400, r);
  await page.step(0.1); await page.shot('k_small_premium');
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
