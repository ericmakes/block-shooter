// Usage: node darts.js <site-dir> <out-dir>
// Checks the quiet charge for free darts: a crate of darts brings extra zombies worth half of what the darts can stop.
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

  // ---- control: a wave with no free darts is its plain size
  const cost = `(() => { const bs = window.__bs; return bs.run.spawnList.reduce((a, k) => a + bs.ZTYPE[k].cost, 0); })()`;
  let page = await open('');
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); });
  let r = await page.evaluate(`({ cost: ${cost}, n: window.__bs.run.spawnList.length, debt: window.__bs.run.debt, ammo: window.__bs.run.ammo })`);
  check('wave 1, no free darts: plain size', Math.abs(r.cost - 5.2) <= 0.5 && r.debt === 0 && r.ammo === 0, r);
  await page.step(0.5); await toDraft(page); await page.step(0.5);
  r = await page.evaluate(() => { const bs = window.__bs; bs.run.cards[0] = bs.UPG.find(u => u.id === 'push'); bs.pickCard(0); return { wave: bs.run.wave, ph: bs.ph }; });
  r = Object.assign(r, await page.evaluate(`({ cost: ${cost}, n: window.__bs.run.spawnList.length })`));
  check('wave 2 after an ordinary card: plain size', r.wave === 2 && Math.abs(r.cost - 6.9) <= 0.5, r);
  await page.context().close();

  // ---- the Supply Crate card: 30 darts now, and the next wave is bigger by half their worth, with nothing said
  page = await open('');
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); }); await page.step(0.5); await toDraft(page); await page.step(0.5);
  r = await page.evaluate(() => { const bs = window.__bs, a0 = bs.run.ammo; bs.run.cards[0] = bs.UPG.find(u => u.id === 'crate'); const want = bs.dartTax(30, 2); bs.pickCard(0);
    return { wave: bs.run.wave, got: bs.run.ammo - a0, want: +want.toFixed(2), debt: bs.run.debt, banner: bs.run.banner && bs.run.banner.s, total: bs.run.waveTotal }; });
  r = Object.assign(r, await page.evaluate(`({ cost: ${cost}, n: window.__bs.run.spawnList.length })`));
  check('crate card: 30 darts handed over', r.got === 30, r);
  check('crate card: the next wave is bigger by half the darts\' worth', r.wave === 2 && Math.abs(r.cost - (6.9 + r.want)) <= 0.5 && r.want > 3 && r.want < 3.7 && r.total === r.n && r.debt === 0, r);
  check('crate card: the banner says nothing about it', r.banner === 'WAVE 2', r.banner);

  // ---- the Dart Crate wheel prize in the middle of a wave: the extra zombies join that wave
  r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; bs.spawnZombie('w'); bs.zombies[bs.zombies.length - 1].x = 300; run.spawnT = 99;
    const n0 = run.spawnList.length, c0 = run.spawnList.reduce((a, k) => a + bs.ZTYPE[k].cost, 0), t0 = run.waveTotal, want = bs.dartTax(40, run.wave); run.supQ.push('crate');
    for (let i = 0; i < 180 && run.spawnList.length === n0; i++) { run.spawnT = 99; bs.step(1 / 60); }
    return { added: run.spawnList.length - n0, cost: run.spawnList.reduce((a, k) => a + bs.ZTYPE[k].cost, 0) - c0, total: run.waveTotal - t0, want: +want.toFixed(2), banner: run.banner && run.banner.s, ph: bs.ph }; });
  check('wheel prize mid-wave: extra zombies join the wave under way', r.added >= 3 && Math.abs(r.cost - r.want) <= 0.5 && r.total === r.added, r);
  check('wheel prize mid-wave: no banner about it', !r.banner || /^(WAVE \d+|DART CRATE.*)$/.test(r.banner), r.banner);
  await page.shot('a_crate_midwave');

  // ---- between waves the debt waits for the next wave
  await toDraft(page); await page.step(0.5);
  r = await page.evaluate(() => { const bs = window.__bs; bs.freeDarts(40); const debt = bs.run.debt, n = bs.run.wave + 1, want = bs.dartTax(40, n); bs.run.cards[0] = bs.UPG.find(u => u.id === 'push'); bs.pickCard(0);
    return { debt, wave: bs.run.wave, want: +want.toFixed(2), base: 3.5 + 1.7 * n, after: bs.run.debt }; });
  r = Object.assign(r, await page.evaluate(`({ cost: ${cost} })`));
  check('free darts between waves: charged to the next wave, once', r.debt === 40 && r.after === 0 && Math.abs(r.cost - (r.base + r.want)) <= 0.5, r);
  await page.context().close();

  // ---- stronger darts are charged more, later waves less per dart
  page = await open('');
  r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const a = bs.dartTax(30, 1); bs.run.dmg *= 2; const b = bs.dartTax(30, 1), c = bs.dartTax(30, 10); return { a, b, c, tax: bs.DART_TAX }; });
  check('charge: half the darts\' worth in walkers, scaling with dart strength and wave', r.tax === 0.5 && Math.abs(r.a - 3.75) < 1e-9 && Math.abs(r.b - 7.5) < 1e-9 && r.c < r.b, r);
  await page.context().close();

  // ---- starting darts bought in the shop are not charged
  page = await open('');
  r = await page.evaluate(() => { const bs = window.__bs; bs.save.shop.darts = 2; bs.startRun(); return { ammo: bs.run.ammo, debt: bs.run.debt }; });
  r = Object.assign(r, await page.evaluate(`({ cost: ${cost} })`));
  check('shop starting darts: 20 darts, wave 1 its plain size', r.ammo === 20 && r.debt === 0 && Math.abs(r.cost - 5.2) <= 0.5, r);
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  await browser.close(); srv.close();
})();
