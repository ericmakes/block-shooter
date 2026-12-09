// Usage: node coins.js <site-dir> <out-dir>
// Checks what coins do: the 10-coin boost refresh during a run, the bank, the shop and its boosts. Also screenshots the dances.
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
    await page.goto(`http://127.0.0.1:${srv.address().port}/${query || ''}`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.step = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); bs.draw(); }, s);
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    return page;
  }
  const toDraft = (page) => page.evaluate(() => { const bs = window.__bs; bs.run.spawnList.length = 0; bs.zombies.length = 0; bs.run.waveTotal = Math.max(1, bs.run.waveTotal); for (let i = 0; i < 60 * 4 && bs.ph !== 'draft'; i++) bs.step(1 / 60); return bs.ph; });

  // ---- boost refresh for coins (no ad provider: one button)
  let page = await open('');
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.coins = 25; });
  let r = await toDraft(page); check('draft reached', r === 'draft', r);
  await page.step(0.6); await page.shot('a_draft_refresh');
  const c0 = await page.evaluate(() => window.__bs.run.cards.map(c => c.id));
  await page.tap('R_REFRESH');
  r = await page.evaluate(() => { const bs = window.__bs; return { coins: bs.run.coins, cards: bs.run.cards.map(c => c.id), ph: bs.ph }; });
  check('refresh: costs 10 coins and deals three other boosts', r.coins === 15 && r.ph === 'draft' && r.cards.length === 3 && r.cards.every(c => c0.indexOf(c) < 0), { before: c0, after: r.cards, coins: r.coins });
  await page.step(0.5); await page.tap('R_REFRESH');
  r = await page.evaluate(() => window.__bs.run.coins); check('refresh: can be bought again', r === 5, r);
  await page.step(0.5); const c2 = await page.evaluate(() => window.__bs.run.cards.map(c => c.id)); await page.tap('R_REFRESH');
  r = await page.evaluate(() => { const bs = window.__bs; return { coins: bs.run.coins, same: bs.run.cards.map(c => c.id).join() }; });
  check('refresh: refused under 10 coins', r.coins === 5 && r.same === c2.join(), r);
  await page.shot('b_draft_no_coins');
  r = await page.evaluate(() => { const bs = window.__bs; for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.pickCard(0); return { ph: bs.ph, wave: bs.run.wave }; });
  check('a boost can still be picked after refreshing', r.ph === 'play' && r.wave === 2, r);

  // ---- bank: coins left at the end of the run are kept
  r = await page.evaluate(() => { const bs = window.__bs; const before = bs.save.bank; bs.run.coins = 37; bs.hurtHero(999); return { before, after: bs.save.bank, scr: bs.scr }; });
  check('bank: coins left over are banked at game over', r.scr === 'over' && r.after - r.before === 37, r);
  await page.step(1.2); await page.shot('c_result');
  await page.tap('R_MENU'); await page.shot('d_menu_shop_button');
  await page.tap('R_SHOP'); r = await page.evaluate(() => window.__bs.scr); check('shop opens from the menu', r === 'shop', r);
  await page.shot('e_shop_poor');
  r = await page.evaluate(() => { const bs = window.__bs; const ok = bs.buyShop(0); return { ok, bank: bs.save.bank, lv: bs.save.shop.hp || 0 }; });
  check('shop: cannot buy without enough coins', r.ok === false && r.bank === 37 && r.lv === 0, r);
  await page.evaluate(() => { window.__bs.save.bank = 400; });
  await page.tap('shopRect(0)'); await page.tap('shopRect(1)'); await page.tap('shopRect(1)'); await page.tap('shopRect(2)');
  r = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, shop: bs.save.shop, stored: JSON.parse(localStorage.getItem('blockshooter.v1')).shop }; });
  check('shop: purchases cost the listed prices and are saved', r.bank === 400 - 40 - 30 - 60 - 50 && r.shop.hp === 1 && r.shop.darts === 2 && r.shop.bonus === 1 && r.stored.darts === 2, r);
  await page.shot('f_shop_bought');
  r = await page.evaluate(() => { const bs = window.__bs; bs.save.shop.hp = 5; bs.save.bank = 999; const ok = bs.buyShop(0); return { ok, lv: bs.save.shop.hp, bank: bs.save.bank }; });
  check('shop: stops at level 5', r.ok === false && r.lv === 5 && r.bank === 999, r);
  await page.shot('g_shop_max');
  await page.evaluate(() => { window.__bs.save.shop.hp = 1; });
  await page.tap('R_SHOPBACK'); r = await page.evaluate(() => window.__bs.scr); check('shop: BACK returns to the menu', r === 'menu', r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const o = { hp: bs.run.hp, max: bs.run.maxHp, darts: bs.run.ammo }; for (let i = 0; i < 30; i++) bs.step(1 / 60); return o; });
  check('boosts apply at the start of a run', r.hp === 110 && r.max === 110 && r.darts === 20, r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.run.ammo = 0; bs.run.coins = 0; bs.run.spawnList.length = 0; bs.zombies.length = 0; bs.run.waveTotal = 1; for (let i = 0; i < 60 * 2.5 && bs.ph !== 'draft'; i++) bs.step(1 / 60); return { coins: bs.run.coins, ph: bs.ph }; });
  check('wave bonus pays 2 coins per level', r.coins === 2, r);

  // ---- dances: with nothing to fire the shooter dances; with darts loaded he aims
  r = await page.evaluate(() => { const bs = window.__bs; for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.pickCard(0); for (let i = 0; i < 40; i++) bs.step(1 / 60); bs.run.ammo = 0; bs.run.spawnT = 999; bs.zombies.length = 0; return { ph: bs.ph, wave: bs.run.wave }; });
  check('dance test is in play', r.ph === 'play', r);
  const seen = {};
  for (let i = 0; i < 8; i++) { await page.step(i ? 3.0 : 0.2); r = await page.evaluate(() => { const bs = window.__bs; const t = bs.time; return Math.floor(t / 3) % 8; }); seen[r] = 1; await page.shot('h_dance' + i); }
  check('dances: all eight loops come round', Object.keys(seen).length === 8, Object.keys(seen));
  await page.evaluate(() => { const bs = window.__bs; bs.setWorld(3); bs.run.ammo = 0; bs.run.spawnT = 999; }); await page.step(0.4); await page.shot('h_dance_space');
  r = await page.evaluate(() => { const bs = window.__bs; bs.run.ammo = 8; bs.draw(); return true; }); await page.shot('h_aiming');
  await page.context().close();

  // ---- with an ad provider: coin refresh and ad refresh side by side
  page = await open('?ads=test');
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.coins = 12; });
  await toDraft(page); await page.step(0.6); await page.shot('i_draft_both');
  r = await page.evaluate(() => { const bs = window.__bs, a = bs.R_REFRESH(), b = bs.R_REROLL(); return { overlap: a[0] + a[2] > b[0], a, b }; });
  check('draft: the two refresh buttons do not overlap', !r.overlap, r);
  await page.context().close();
  page = await open('?ads=test', { width: 400, height: 640 });
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.coins = 12; });
  await toDraft(page); await page.step(0.6); await page.shot('j_small_draft');
  await page.evaluate(() => { const bs = window.__bs; bs.pickCard(0); bs.hurtHero(999); for (let i = 0; i < 60 * 9; i++) bs.step(1 / 60); bs.scr = 'shop'; }); await page.shot('k_small_shop');
  r = await page.evaluate(() => { const bs = window.__bs, b = bs.R_SHOPBACK(); return { bottom: b[1] + b[3], H: bs.L.H }; }); check('small screen: shop fits', r.bottom <= r.H, r);
  await page.evaluate(() => { window.__bs.scr = 'menu'; }); await page.shot('l_small_menu');
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
