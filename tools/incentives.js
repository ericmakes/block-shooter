// Usage: node incentives.js <site-dir> <out-dir>
// Checks the three ad incentives: the free-coins pill in the shop (three a day, 50 / 75 / 125), the stamp card that starts
// again after a missed day unless it is kept with a rewarded ad (only where an ad can be shown), and the double-coins button.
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
  // opt.daily: {ago, stamps, keptAgo}  the stamp card as an earlier visit left it; opt.extra: other save fields
  async function open(query, opt, vp) {
    opt = opt || {};
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.addInitScript((o) => {
      const key = n => { const d = new Date(Date.now() - n * 864e5); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
      const s = Object.assign({ tut: 1, goals: [{ id: 'k', n: 99999 }, { id: 'rows', n: 99999 }, { id: 'wave', n: 99999 }] }, o.extra || {});
      if (o.daily) { s.daily = { day: o.daily.ago == null ? '' : key(o.daily.ago), stamps: o.daily.stamps, kept: o.daily.keptAgo == null ? '' : key(o.daily.keptAgo) }; s.life = { kills: 0, rows: 0, perfect: 0, stamps: o.daily.stamps }; }
      try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', JSON.stringify(s)); } catch (e) {}
    }, opt);
    await page.goto(`http://127.0.0.1:${srv.address().port}/${query || ''}`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
    await page.evaluate(() => { window.__bs.manual = true; });
    page.shot = (n) => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    page.tap = (rectExpr) => page.evaluate((e) => { const bs = window.__bs; let r = eval('bs.' + e); if (typeof r === 'function') r = r(); bs.onDown({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); bs.onUp({ x: r[0] + r[2] / 2, y: r[1] + r[3] / 2 }, 1); }, rectExpr);
    page.adDone = async () => { await page.evaluate(() => window.__bs.adTick(5)); await page.waitForTimeout(30); };
    page.st = () => page.evaluate(() => { const bs = window.__bs, a = bs.save.stat.ads; return { scr: bs.scr, panel: bs.menuPanel, bank: bs.save.bank, busy: bs.ADS.busy, kind: bs.ADS.card && bs.ADS.card.kind, left: bs.freeLeft(), next: bs.freeNext(), free: a['free-coins'] || null, keep: a['keep-card'] || null, rule: bs.cardRule(), risk: bs.cardAtRisk(), stamps: bs.save.daily.stamps, life: bs.save.life.stamps, kept: bs.save.daily.kept === bs.dayKey(), done: bs.dailyDone(), can: bs.ADS.canReward() }; });
    // play today's daily run to its end
    page.daily = () => page.evaluate(() => { const bs = window.__bs; const o = { daily: bs.run && bs.run.daily, at: bs.save.daily.stamps }; bs.run.revived = true; bs.hurtHero(9999); for (let i = 0; i < 200 && bs.scr !== 'over'; i++) bs.step(1 / 60); o.scr = bs.scr; o.stamp = bs.run.stamp; o.stamps = bs.save.daily.stamps; o.life = bs.save.life.stamps; return o; });
    return page;
  }

  // ================= 1. free coins in the shop
  let page = await open('?ads=test'), a, b;
  a = await page.st(); await page.tap('R_SHOP'); b = await page.st();
  check('shop, ads on: the pill offers 50, three left today, and opening the shop counts one offer', b.scr === 'shop' && b.left === 3 && b.next === 50 && b.free && b.free[0] === 1 && b.free[1] === 0 && a.bank === 0, b);
  await page.shot('q_free_50');
  await page.tap('R_FREE'); a = await page.st(); await page.adDone(); b = await page.st();
  check('a tap on the pill plays a rewarded ad, then pays 50', a.busy && a.kind === 'rewarded' && a.bank === 0 && !b.busy && b.bank === 50 && b.left === 2 && b.next === 75 && b.free[1] === 1, { during: a.bank, after: b.bank, next: b.next });
  await page.tap('R_FREE'); await page.adDone(); a = await page.st(); await page.tap('R_FREE'); await page.adDone(); b = await page.st();
  check('the second pays 75 and the third 125: 250 for the day', a.bank === 125 && a.next === 125 && b.bank === 250 && b.left === 0 && b.next === 0 && b.free[1] === 3, { second: a.bank, third: b.bank });
  await page.shot('q_free_tomorrow');
  await page.tap('R_FREE'); a = await page.st();
  check('a fourth tap the same day does nothing', !a.busy && a.bank === 250 && a.left === 0, a.bank);
  a = await page.evaluate(() => { const bs = window.__bs; bs.save.free.day = '2020-1-1'; return { left: bs.freeLeft(), next: bs.freeNext() }; });
  await page.tap('R_FREE'); await page.adDone(); b = await page.st();
  check('the next day the ladder starts again at 50', a.left === 3 && a.next === 50 && b.bank === 300 && b.left === 2, { a, bank: b.bank });
  a = await page.evaluate(() => { const bs = window.__bs, f = bs.R_FREE(), L = bs.L, over = (r, q) => r[0] < q[0] + q[2] && q[0] < r[0] + r[2] && r[1] < q[1] + q[3] && q[1] < r[1] + r[3]; const bank = [400 - 20 - 112, L.LB + 22, 112, 28]; let hitTab = false; for (let i = 0; i < 5; i++) if (over(f, bs.tabRect ? bs.tabRect(i) : [0, 0, 0, 0])) hitTab = true; return { f, overBank: over(f, bank), hitTab, left: f[0] }; });
  check('the pill sits clear of the coin count and of the tabs', !a.overBank && !a.hitTab && a.left >= 120, a);
  await page.context().close();

  page = await open('');
  await page.tap('R_SHOP'); a = await page.st(); await page.tap('R_FREE'); b = await page.st();
  check('no ads to show: no pill, a tap there does nothing, no offer counted', a.scr === 'shop' && !a.can && !b.busy && b.bank === 0 && !b.free, { can: a.can, bank: b.bank, free: b.free });
  await page.shot('q_free_none');
  await page.context().close();

  page = await open('', { extra: { noAds: true } });
  await page.tap('R_SHOP'); await page.tap('R_FREE'); a = await page.st();
  check('ads bought off: the pill pays at once with no ad', !a.busy && a.bank === 50 && a.left === 2, a.bank);
  await page.shot('q_free_adfree');
  await page.context().close();

  // ================= 2. the stamp card after a missed day
  page = await open('?ads=test', { daily: { ago: 3, stamps: 3 } });
  a = await page.st(); await page.shot('r_menu_at_risk'); await page.tap('R_QUICK(0)'); b = await page.st();
  check('three stamps, last one three days ago, ads on: the card is at risk and opening the panel counts one offer', a.rule && a.risk && a.stamps === 3 && b.panel === 'daily' && b.keep && b.keep[0] === 1 && b.keep[1] === 0, { risk: a.risk, keep: b.keep });
  await page.shot('r_card_at_risk');
  await page.tap('R_KEEP'); a = await page.st(); await page.adDone(); b = await page.st();
  check('KEEP MY CARD plays a rewarded ad, then the card is safe for today with its three stamps', a.busy && a.kind === 'rewarded' && !b.busy && !b.risk && b.kept && b.stamps === 3 && b.keep[1] === 1 && b.panel === 'daily', { risk: b.risk, stamps: b.stamps });
  await page.shot('r_card_kept');
  await page.tap('R_PANELGO'); a = await page.daily();
  check('the kept card carries on: the run gives stamp 4 of 7 for 35 coins', a.daily === true && a.at === 3 && a.scr === 'over' && a.stamp && a.stamp.n === 4 && a.stamp.coins === 35 && a.stamps === 4 && a.life === 4, a);
  await page.context().close();

  page = await open('?ads=test', { daily: { ago: 3, stamps: 3 } });
  await page.tap('R_QUICK(0)'); await page.tap('R_PANELGO'); a = await page.daily(); b = await page.st();
  check('not kept: PLAY starts the card again, the run gives stamp 1 of 7 for 20 coins, and the lifetime count for the award is untouched', a.daily === true && a.at === 0 && a.stamp && a.stamp.n === 1 && a.stamp.coins === 20 && a.stamps === 1 && a.life === 4 && b.keep[1] === 0, a);
  await page.context().close();

  for (const [name, d, want] of [['stamped yesterday', { ago: 1, stamps: 3 }, false], ['stamped today', { ago: 0, stamps: 3 }, false], ['a full card of seven, long ago', { ago: 9, stamps: 7 }, false], ['never stamped', { ago: null, stamps: 0 }, false], ['kept yesterday but not played since', { ago: 4, stamps: 3, keptAgo: 1 }, true], ['two days ago, one missed day', { ago: 2, stamps: 5 }, true]]) {
    page = await open('?ads=test', { daily: d }); a = await page.st();
    check('at risk? ' + name + ': ' + (want ? 'yes' : 'no'), a.risk === want && a.rule === true, { risk: a.risk });
    await page.context().close();
  }

  page = await open('', { daily: { ago: 3, stamps: 3 } });
  a = await page.st(); await page.tap('R_QUICK(0)'); await page.shot('r_card_no_ads'); await page.tap('R_KEEP'); b = await page.st(); await page.tap('R_PANELGO'); const c = await page.daily();
  check('no ads to show: a missed day costs nothing, no offer, and the run gives stamp 4', !a.rule && !a.risk && !b.busy && !b.keep && c.at === 3 && c.stamp && c.stamp.n === 4, { rule: a.rule, stamp: c.stamp });
  await page.context().close();

  page = await open('?ads=test', { daily: { ago: 3, stamps: 3 }, extra: { noAds: true } });
  a = await page.st(); await page.tap('R_QUICK(0)'); await page.tap('R_PANELGO'); b = await page.daily();
  check('ads bought off: a missed day costs nothing either', !a.rule && !a.risk && b.at === 3 && b.stamp && b.stamp.n === 4, { rule: a.rule, stamp: b.stamp });
  await page.context().close();

  page = await open('?ads=test');
  a = await page.evaluate(() => { const n = window.__bs.dayNum; return [n('2027-1-1') - n('2026-12-31'), n('2026-3-1') - n('2026-2-28'), n('2028-3-1') - n('2028-2-28'), isNaN(n('')), isNaN(n('x-y-z'))]; });
  check('day arithmetic: year end, end of February, a leap year, and no date at all', JSON.stringify(a) === '[1,1,2,true,true]', a);
  a = await page.evaluate(() => { const bs = window.__bs, k = bs.R_KEEP(), g = bs.R_PANELGO(), x = bs.R_PANELX ? null : null, p = bs.R_PANEL ? bs.R_PANEL() : null; return { keepBottom: k[1] + k[3], goTop: g[1], k }; });
  check('KEEP MY CARD sits clear above PLAY', a.keepBottom + 8 <= a.goTop, a);

  // ================= 3. the double-coins button and the stats page
  await page.evaluate(() => { const bs = window.__bs; bs.startRun(); for (let i = 0; i < 60; i++) bs.step(1 / 60); bs.run.coins = 356; bs.run.revived = true; bs.hurtHero(9999); for (let i = 0; i < 200 && !(bs.scr === 'over' && bs.run.overT > 1); i++) bs.step(1 / 60); });
  await page.shot('s_double_amount');
  a = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, coins: bs.run.coins }; });
  await page.tap('R_DOUBLE'); await page.adDone(); b = await page.evaluate(() => { const bs = window.__bs; return { bank: bs.save.bank, coins: bs.run.coins, doubled: bs.run.doubled }; });
  check('the double-coins button adds exactly the coins of the run', b.doubled === true && b.bank - a.bank === a.coins && b.coins === 2 * a.coins, { before: a, after: b });
  await page.context().close();

  page = await open('?ads=test', null, { width: 400, height: 640 });
  await page.evaluate(() => { window.__bs.statsOpen = true; }); await page.shot('s_stats_small');
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  if (fails.length || errs.length) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; } else console.log('ALL CHECKS PASSED');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
