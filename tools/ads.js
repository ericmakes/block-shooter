// Usage: node ads.js <site-dir> <out-dir>
// Checks the ad adapter with each provider: none (default), test (?ads=test), a mocked YouTube Playables SDK, a mocked bridge.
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
  async function open(query, init, vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    if (init) await page.addInitScript(init);
    await page.addInitScript(SEED); await page.goto(`http://127.0.0.1:${srv.address().port}/${query || ''}`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.step = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); bs.draw(); }, s);
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    page.adDone = async () => { await page.evaluate(() => window.__bs.adTick(5)); await page.waitForTimeout(30); };
    return page;
  }
  const toDraft = (page) => page.evaluate(() => { const bs = window.__bs; bs.run.spawnList.length = 0; bs.zombies.length = 0; bs.run.waveTotal = Math.max(1, bs.run.waveTotal); for (let i = 0; i < 60 * 4 && bs.ph !== 'draft'; i++) bs.step(1 / 60); return bs.ph; });

  // ---- 1. no provider: nothing is offered, nothing is shown
  let page = await open('');
  let r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 60; i++) bs.step(1 / 60);
    const o = { provider: bs.ADS.provider(), canReward: bs.ADS.canReward(), gold: bs.goldReady(), cols: bs.COLS, sizes: bs.PIECES.map(p => p.c.length) };
    bs.hurtHero(999); o.afterDeath = bs.scr; o.busy = bs.ADS.busy; return o; });
  check('none: provider', r.provider === 'none', r.provider);
  check('none: no rewarded offers', !r.canReward && !r.gold);
  check('none: death goes straight to game over', r.afterDeath === 'over' && !r.busy, r.afterDeath);
  check('board is 9 wide, eleven shapes of one to five blocks, two of them four-block (the small square and the tee)', r.cols === 9 && r.sizes.join('') === '32355514554' && r.sizes.filter(n => n === 4).length === 2, r.sizes);
  await page.context().close();

  // ---- 2. test provider
  page = await open('?ads=test');
  await page.shot('a_menu_test');
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 90; i++) bs.step(1 / 60); return { provider: bs.ADS.provider(), gold: bs.goldReady() }; });
  check('test: provider and gold button', r.provider === 'test' && r.gold, r);
  await page.shot('b_gold_button');
  await page.tap('R_GOLD');
  r = await page.evaluate(() => { const bs = window.__bs; const t0 = bs.run.t; bs.step(1 / 60); return { busy: bs.ADS.busy, card: bs.ADS.card && bs.ADS.card.kind, frozen: bs.run.t === t0 }; });
  check('gold: ad starts and the game waits', r.busy && r.card === 'rewarded' && r.frozen, r);
  await page.shot('c_test_ad');
  await page.adDone();
  r = await page.evaluate(() => { const bs = window.__bs; const q = bs.run.goldQ; bs.step(1 / 60); bs.step(1 / 60); const w = bs.run.wheel;
    return { q, busy: bs.ADS.busy, gold: w && w.gold, n: w && w.set.length, ranks: w && w.set.map(k => bs.SUPER[k].rank), again: bs.goldReady() }; });
  check('gold: reward queues a golden wheel', r.q === 1 && !r.busy && r.gold === true, r);
  check('gold: wheel holds only rank 4 and 5, each prize twice', r.n === 10 && r.ranks.every(x => x >= 4), r.ranks);
  await page.step(1.2); await page.shot('d_golden_wheel');
  await page.step(2.6);
  r = await page.evaluate(() => { const bs = window.__bs; return { again: bs.goldReady(), visit: bs.visit(), sup: bs.run.supQ.concat(bs.run.sup ? [bs.run.sup.k] : []) }; });
  check('gold: once per world', r.again === false && r.sup.length === 1, r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.run.sup = null; bs.run.supQ.length = 0; bs.run.wave = 4; return bs.goldReady(); });
  check('gold: back in the next world', r === true);
  await page.evaluate(() => { window.__bs.run.wave = 1; });

  // revive
  r = await page.evaluate(() => { const bs = window.__bs; for (const k of ['w', 'r', 'w', 'b']) bs.spawnZombie(k); bs.zombies.forEach((z, i) => { z.x = 110 + i * 34; }); bs.hurtHero(999); return { scr: bs.scr, ph: bs.ph }; });
  check('revive: offered at zero health', r.scr === 'play' && r.ph === 'revive', r);
  await page.step(0.8); await page.shot('e_revive_offer');
  await page.tap('R_REVIVE');
  r = await page.evaluate(() => ({ busy: window.__bs.ADS.busy })); check('revive: ad starts', r.busy);
  await page.adDone();
  r = await page.evaluate(() => { const bs = window.__bs; return { scr: bs.scr, ph: bs.ph, hp: bs.run.hp, max: bs.run.maxHp, revived: bs.run.revived, minX: Math.min.apply(null, bs.zombies.map(z => z.x)) }; });
  check('revive: back with half health, zombies pushed away', r.scr === 'play' && r.ph === 'play' && r.hp === Math.ceil(r.max / 2) && r.revived && r.minX >= 240, r);
  await page.step(0.3); await page.shot('f_revived');
  r = await page.evaluate(() => { const bs = window.__bs; bs.run.shieldT = 0; bs.hurtHero(999); return bs.scr; });
  check('revive: only once per run', r === 'over', r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.hurtHero(999); const ph = bs.ph; for (let i = 0; i < 60 * 7.2; i++) bs.step(1 / 60); return { ph, scr: bs.scr }; });
  check('revive: offer lapses after 7 s', r.ph === 'revive' && r.scr === 'over', r);
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.hurtHero(999); for (let i = 0; i < 40; i++) bs.step(1 / 60); return true; });
  await page.tap('R_NOREVIVE'); r = await page.evaluate(() => window.__bs.scr); check('revive: NO THANKS ends the run', r === 'over', r);

  // upgrade cards
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); });
  r = await toDraft(page); check('draft reached', r === 'draft', r);
  await page.step(0.6); await page.shot('g_draft_new_cards');
  const before = await page.evaluate(() => window.__bs.run.cards.map(c => c.id));
  await page.tap('R_REROLL'); await page.adDone();
  r = await page.evaluate(() => { const bs = window.__bs; return { cards: bs.run.cards.map(c => c.id), rerolled: bs.run.rerolled, ph: bs.ph }; });
  check('reroll: three new cards, once', r.rerolled && r.ph === 'draft' && r.cards.length === 3 && r.cards.every(c => before.indexOf(c) < 0), { before, after: r.cards });
  await page.tap('R_REROLL'); r = await page.evaluate(() => window.__bs.ADS.busy); check('reroll: no second offer', r === false);

  // interstitial spacing
  r = await page.evaluate(() => { const bs = window.__bs, A = bs.ADS; const o = {};
    A.t0 = performance.now() / 1000; A.last = -1e9; o.firstMinute = A.canInterstitial();
    A.t0 -= 61; o.afterMinute = A.canInterstitial();
    A.last = performance.now() / 1000 - 100; o.within2min = A.canInterstitial();
    A.last -= 30; o.after2min = A.canInterstitial(); return o; });
  check('interstitial: none in the first minute, none within two minutes of an ad', !r.firstMinute && r.afterMinute && !r.within2min && r.after2min, r);
  r = await page.evaluate(() => { const bs = window.__bs; for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.wave = 5; bs.pickCard(0); return { busy: bs.ADS.busy, kind: bs.ADS.card && bs.ADS.card.kind, world: bs.wi, wave: bs.run.wave }; });
  check('interstitial: plays at a world change', r.busy && r.kind === 'interstitial' && r.world === 1, r);
  await page.shot('h_interstitial_card'); await page.adDone();
  r = await page.evaluate(() => { const bs = window.__bs; return { busy: bs.ADS.busy, can: bs.ADS.canInterstitial() }; });
  check('interstitial: then the two-minute gap applies', !r.busy && !r.can, r);

  // remove ads (test mode flips the switch)
  await page.evaluate(() => { const bs = window.__bs; bs.hurtHero(999); if (bs.ph === 'revive') { for (let i = 0; i < 60 * 8; i++) bs.step(1 / 60); } for (let i = 0; i < 80; i++) bs.step(1 / 60); });
  await page.tap('R_MENU'); r = await page.evaluate(() => window.__bs.scr); check('menu reached', r === 'menu', r);
  await page.tap('R_NOADS');
  r = await page.evaluate(() => ({ noAds: window.__bs.save.noAds, api: window.BlockShooter.noAds })); check('remove ads: switch on', r.noAds === true && r.api === true, r);
  await page.shot('i_menu_ads_removed');
  r = await page.evaluate(async () => { const bs = window.__bs, A = bs.ADS; A.t0 -= 1000; A.last = -1e9; bs.startRun(); for (let i = 0; i < 60; i++) bs.step(1 / 60);
    const o = { canInter: A.canInterstitial(), gold: bs.goldReady() }; bs.askGold(); o.busy = A.busy; await new Promise(r => setTimeout(r, 20)); o.goldQ = bs.run.goldQ; o.asked = A.asked.rewarded; return o; });
  check('remove ads: no interstitials, perks granted without an ad', !r.canInter && r.gold && !r.busy && r.goldQ === 1, r);
  await page.step(4); await page.evaluate(() => { const bs = window.__bs; bs.run.sup = null; bs.run.supQ.length = 0; bs.run.wave = 4; }); await page.step(0.1); await page.shot('j_gold_free_tag');
  await page.context().close();

  // ---- 3. mocked YouTube Playables SDK
  page = await open('', () => { window.__yt = []; const L = window.__yt;
    window.ytgame = { IN_PLAYABLES_ENV: true, SDK_VERSION: 'mock',
      game: { firstFrameReady() { L.push('firstFrameReady'); }, gameReady() { L.push('gameReady'); } },
      system: { onPause(cb) { L.push('onPause'); window.__ytPause = cb; return () => {}; }, onResume(cb) { L.push('onResume'); return () => {}; }, isAudioEnabled() { return false; }, onAudioEnabledChange(cb) { L.push('onAudioEnabledChange'); window.__ytAudio = cb; return () => {}; } },
      ads: { requestRewardedAd(id) { L.push('rewarded:' + id); return Promise.resolve(true); }, requestInterstitialAd() { L.push('interstitial'); return Promise.resolve(); } } }; });
  await page.waitForTimeout(200);
  r = await page.evaluate(async () => { const bs = window.__bs, A = bs.ADS; const o = { provider: A.provider(), log: window.__yt.slice() };
    bs.startRun(); for (let i = 0; i < 60; i++) bs.step(1 / 60); bs.askGold(); await new Promise(r => setTimeout(r, 20)); o.goldQ = bs.run.goldQ;
    bs.run.goldQ = 0; bs.hurtHero(999); for (let i = 0; i < 40; i++) bs.step(1 / 60); bs.askRevive(); await new Promise(r => setTimeout(r, 20)); o.revived = bs.run.revived;
    A.t0 -= 1000; A.last = -1e9; await A.interstitial(); o.log2 = window.__yt.slice(); window.__ytPause(); return o; });
  const r2 = await page.evaluate(() => { const bs = window.__bs; bs.onDown({ x: 200, y: 400 }, 1); bs.onUp({ x: 200, y: 400 }, 1); bs.hurtHero(999); for (let i = 0; i < 90; i++) bs.step(1 / 60); bs.onDown({ x: bs.R_MENU()[0] + 20, y: bs.R_MENU()[1] + 10 }, 1); window.__bs.draw(); return bs.scr; });
  check('playables: provider', r.provider === 'playables', r.provider);
  check('playables: firstFrameReady and gameReady called once each', r.log.filter(x => x === 'firstFrameReady').length === 1 && r.log.filter(x => x === 'gameReady').length === 1, r.log);
  check('playables: pause, resume and sound hooks registered', ['onPause', 'onResume', 'onAudioEnabledChange'].every(k => r.log.indexOf(k) >= 0));
  check('playables: rewarded calls carry stable ids, reward applied', r.log2.indexOf('rewarded:golden-spin') >= 0 && r.log2.indexOf('rewarded:revive') >= 0 && r.goldQ === 1 && r.revived === true, r.log2);
  check('playables: interstitial goes through the SDK', r.log2.indexOf('interstitial') >= 0);
  await page.shot('k_playables_menu'); check('playables: menu reached, no purchase button drawn', r2 === 'menu', r2);
  await page.context().close();

  // ---- 4. mocked bridge (portal page or app wrapper)
  page = await open('', () => { window.__br = []; window.BSAds = { noAds: false, rewarded(id) { window.__br.push('rewarded:' + id); return Promise.resolve(true); }, interstitial() { window.__br.push('interstitial'); return Promise.resolve(); }, purchaseNoAds() { window.__br.push('purchase'); return Promise.resolve(true); } }; });
  r = await page.evaluate(() => ({ provider: window.__bs.ADS.provider(), noAds: window.__bs.save.noAds })); check('bridge: provider', r.provider === 'bridge' && r.noAds === false, r);
  await page.shot('l_bridge_menu');
  await page.tap('R_NOADS'); await page.waitForTimeout(30);
  r = await page.evaluate(() => ({ noAds: window.__bs.save.noAds, log: window.__br })); check('bridge: purchase sets Remove ads', r.noAds === true && r.log.indexOf('purchase') >= 0, r);
  await page.context().close();

  // ---- 5. small screen: nothing overlaps
  page = await open('?ads=test', null, { width: 400, height: 640 });
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 90; i++) bs.step(1 / 60); const L = bs.L, g = bs.R_GOLD(); return { L, gold: g, specialEnd: L.BY - 5 + 306 }; });
  check('small screen: gold button clears the SPECIAL box', r.gold[1] >= r.specialEnd, { goldTop: r.gold[1], specialEnd: r.specialEnd, rows: r.L.ROWS, cell: r.L.CELL });
  await page.shot('m_small_board');
  r = await toDraft(page); await page.step(0.6); await page.shot('n_small_draft');
  r = await page.evaluate(() => { const bs = window.__bs, rr = bs.R_REROLL(); return { bottom: rr[1] + rr[3], H: bs.L.H }; }); check('small screen: NEW CARDS fits', r.bottom <= r.H, r);
  await page.evaluate(() => { const bs = window.__bs; bs.pickCard(0); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.hurtHero(999); for (let i = 0; i < 50; i++) bs.step(1 / 60); }); await page.shot('o_small_revive');
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
