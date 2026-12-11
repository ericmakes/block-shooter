// Usage: node wallet.js <site-dir> <out-dir>
// Checks the one coin total in the top bar (bank plus this run), the boost refresh paid from it, and HOME on the pause screen.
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
  async function open(bank, vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.addInitScript((bank) => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', JSON.stringify({ tut: 1, bank, goals: [{ id: 'k', n: 99999 }, { id: 'rows', n: 99999 }, { id: 'wave', n: 99999 }] })); } catch (e) {} }, bank);
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.step = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); bs.draw(); }, s);
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    page.tapAt = (x, y) => page.evaluate(([x, y]) => { const bs = window.__bs; bs.onDown({ x, y }, 1); bs.onUp({ x, y }, 1); }, [x, y]);
    return page;
  }
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('blockshooter.v1')).bank);
  const toDraft = (page) => page.evaluate(() => { const bs = window.__bs; bs.run.spawnList.length = 0; bs.zombies.length = 0; bs.run.waveTotal = Math.max(1, bs.run.waveTotal); for (let i = 0; i < 60 * 4 && bs.ph !== 'draft'; i++) bs.step(1 / 60); return bs.ph; });

  // ---- 1. the wallet
  let page = await open(500);
  let r = await page.evaluate(() => { const bs = window.__bs; const menu = bs.wallet(); bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); const at0 = bs.wallet(); bs.run.coins = 25; return { menu, at0, play: bs.wallet(), bank: bs.save.bank }; });
  check('wallet: a run starts at the banked total, not at 0, and adds what the run earns', r.menu === 500 && r.at0 === 500 && r.play === 525 && r.bank === 500, r);
  await page.shot('a_hud_total');

  // ---- 2. boost refresh out of the wallet
  r = await toDraft(page); check('draft reached', r === 'draft', r);
  await page.evaluate(() => { window.__bs.run.coins = 4; }); await page.step(0.6);
  const c0 = await page.evaluate(() => window.__bs.run.cards.map(c => c.id));
  await page.tap('R_REFRESH');
  r = await page.evaluate(() => { const bs = window.__bs; return { run: bs.run.coins, bank: bs.save.bank, wallet: bs.wallet(), cards: bs.run.cards.map(c => c.id) }; }); r.stored = await stored(page);
  check('refresh: the run\'s 4 coins go first, the other 6 come from the bank, and the bank is saved', r.run === 0 && r.bank === 494 && r.wallet === 494 && r.stored === 494 && r.cards.every(c => c0.indexOf(c) < 0), r);
  await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 3; bs.run.coins = 4; }); await page.step(0.6);
  const c1 = await page.evaluate(() => window.__bs.run.cards.map(c => c.id).join()); await page.tap('R_REFRESH');
  r = await page.evaluate(() => { const bs = window.__bs; return { run: bs.run.coins, bank: bs.save.bank, same: bs.run.cards.map(c => c.id).join() }; });
  check('refresh: refused when the whole wallet is under 10', r.run === 4 && r.bank === 3 && r.same === c1, r);

  // ---- 3. the end of a run does not count its coins twice
  r = await page.evaluate(() => { const bs = window.__bs; bs.save.bank = 100; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); bs.run.coins = 25; const before = bs.wallet(); bs.run.revived = true; bs.hurtHero(9999); for (let i = 0; i < 240 && bs.scr !== 'over'; i++) bs.step(1 / 60); return { before, scr: bs.scr, bank: bs.save.bank, wallet: bs.wallet(), run: bs.run.coins }; });
  check('results screen: the run\'s coins are in the bank once, and the total does not jump', r.before === 125 && r.scr === 'over' && r.bank === 125 && r.wallet === 125 && r.run === 25, r);
  await page.close();

  // ---- 4. HOME on the pause screen
  for (const [w, h, tag] of [[390, 844, 'tall'], [360, 640, 'short']]) {
    page = await open(100, { width: w, height: h });
    r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 60; i++) bs.step(1 / 60); bs.run.coins = 40; bs.setPaused(true); bs.draw();
      const hm = bs.R_HOME(), bz = bs.R_BUZZ(), H = bs.H; return { hm, bz, H, belowGoals: hm[1] >= H / 2 + 156 + 10, belowBuzz: hm[1] >= bz[1] + bz[3], cardBottom: H / 2 - 64 + 310, runs: bs.save.stat.runs }; });
    check(tag + ': HOME sits under the goals, inside the card, clear of the build label', r.belowGoals && r.belowBuzz && r.hm[1] + r.hm[3] + 18 <= r.cardBottom && r.cardBottom <= r.H - 28, r);
    const runs0 = r.runs;
    await page.shot('b_paused_' + tag);
    await page.tap('R_HOME');
    r = await page.evaluate(() => { const bs = window.__bs; return { arm: bs.homeArm, paused: bs.paused, scr: bs.scr, bank: bs.save.bank }; });
    check(tag + ': the first tap on HOME only asks', r.arm === true && r.paused === true && r.scr === 'play' && r.bank === 100, r);
    await page.shot('c_paused_ask_' + tag);
    const H = await page.evaluate(() => window.__bs.H);
    await page.tapAt(w / 2 > 195 ? 195 : w / 2, H / 2 - 14);
    r = await page.evaluate(() => { const bs = window.__bs; return { arm: bs.homeArm, paused: bs.paused, scr: bs.scr }; });
    check(tag + ': a tap anywhere else carries on with the run and forgets the question', r.arm === false && r.paused === false && r.scr === 'play', r);
    await page.evaluate(() => { const bs = window.__bs; bs.setPaused(true); }); await page.tap('R_HOME'); await page.tap('R_HOME');
    r = await page.evaluate(() => { const bs = window.__bs; return { scr: bs.scr, paused: bs.paused, arm: bs.homeArm, bank: bs.save.bank, wallet: bs.wallet(), runs: bs.save.stat.runs, quit: bs.run.quit, best: bs.save.best, wave: bs.run.wave }; }); r.stored = await stored(page);
    check(tag + ': the second tap ends the run, banks its 40 coins and opens the menu', r.scr === 'menu' && r.paused === false && r.arm === false && r.bank === 140 && r.wallet === 140 && r.stored === 140 && r.runs === runs0 + 1 && r.quit === true && r.best >= r.wave, r);
    await page.shot('d_menu_after_home_' + tag);
    r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); return { scr: bs.scr, wallet: bs.wallet(), run: bs.run.coins, quit: !!bs.run.quit }; });
    check(tag + ': the next run starts clean and shows the new total', r.scr === 'play' && r.wallet === 140 && r.run === 0 && r.quit === false, r);
    await page.close();
  }

  await browser.close(); srv.close();
  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  if (fails.length || errs.length) { console.log('FAILED: ' + fails.join('; ')); process.exit(1); }
  console.log('ALL CHECKS PASSED');
})();
