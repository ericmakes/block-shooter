// Usage: node turbo.js <site-dir> <outdir>
// Build 34: every place that names Turbo says what it is (no waiting: blocks can be dropped while he fires), and the words fit
// on every screen shape. Build 35: the words that explain it at the moment it is unlocked are shown the first time a player
// unlocks it, and not again. The words drawn in a frame are read by listening to the canvas's fillText.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = path.resolve(process.argv[2]), out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
let fails = 0; const ok = (c, name, extra) => { console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails++; };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  const open = async (opt) => { opt = opt || {};
    const page = await (await browser.newContext({ viewport: { width: opt.w || 390, height: opt.h || 844 }, deviceScaleFactor: 2, reducedMotion: opt.calm ? 'reduce' : 'no-preference' })).newPage();
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
    await page.addInitScript(o => { try { localStorage.setItem('blockshooter.v1', JSON.stringify(Object.assign({ tut: 1, bank: 100, goals: [{ id: 'k', n: 99999 }, { id: 'rows', n: 99999 }, { id: 'wave', n: 99999 }] }, o.extra || {}))); } catch (e) {}
      // every string drawn, with where it sits in game units (the game is 400 wide)
      const ft = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, x, y) { if (window.__rec) { const m = this.getTransform(), f = this.canvas.width / 400, w = this.measureText(s).width * Math.hypot(m.a, m.b) / f, cx = (m.a * x + m.c * y + m.e) / f, cy = (m.b * x + m.d * y + m.f) / f, al = this.textAlign;
        window.__rec.push({ s: String(s), l: al === 'left' ? cx : al === 'right' ? cx - w : cx - w / 2, r: al === 'left' ? cx + w : al === 'right' ? cx : cx + w / 2, y: cy }); } return ft.apply(this, arguments); }; }, opt);
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(300);
    await page.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.startRun(); for (let i = 0; i < 40; i++) bs.step(1 / 60);
      window.frame = () => { window.__rec = []; bs.draw(); const t = window.__rec; window.__rec = null; return t; };
      window.steps = s => { for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); }; });
    page.shot = n => page.evaluate(() => window.__bs.draw()).then(() => page.screenshot({ path: path.join(out, n + '.png') }));
    return page; };
  const has = (t, s) => t.some(x => x.s === s), get = (t, s) => t.find(x => x.s === s);

  // ---- the board waits: what Turbo is, and how it is earned
  { const page = await open();
    let r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; run.streak = 4; run.ammo = 14; window.steps(0.3); return { t: window.frame(), volley: bs.volley(), move: bs.tryMove(1), on: bs.turboOn() }; });
    ok(r.volley && !r.move && !r.on && has(r.t, 'FIRING') && has(r.t, 'the board waits'), 'while he fires the board waits, and the screen says so: FIRING, "the board waits"');
    ok(has(r.t, 'TURBO = NO WAITING') && has(r.t, 'earn it at streak x10'), 'under it: what Turbo is (TURBO = NO WAITING) and how it is earned (earn it at streak x10)');
    ok(has(r.t, 'x4 / 10'), 'the streak count on the rim shows what it is counting up to: x4 / 10');
    await page.shot('1_waiting');
    r = await page.evaluate(() => { const bs = window.__bs; bs.run.streak = 13; return window.frame(); });
    ok(has(r, 'earn it at streak x20') && has(r, 'x13 / 20'), 'past ten the next one is named: streak x20');

    // ---- earned
    r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; const seen0 = bs.save.turboSeen; run.streak = 10; bs.turboEarn(); const b = run.banner && [run.banner.s, run.banner.s2]; window.steps(0.45); return { b, t: window.frame(), volley: bs.volley(), on: bs.turboOn(), seen0, seen: bs.save.turboSeen, stored: JSON.parse(localStorage.getItem('blockshooter.v1')).turboSeen, tip: run.turboTip }; });
    ok(!r.seen0 && r.seen === 1 && r.stored === 1 && r.tip === true, 'the first unlock is remembered in the save', { before: r.seen0 || 0, after: r.seen });
    ok(r.on && !r.volley && r.b[0] === 'TURBO!' && r.b[1] === 'no waiting this wave' && has(r.t, 'no waiting this wave'), 'earned for the first time: the banner over the lane reads TURBO! with "no waiting this wave" under it', r.b);
    ok(has(r.t, 'TURBO!') && has(r.t, 'NO WAITING') && has(r.t, 'drop blocks while he fires'), 'the slam on the board: TURBO!, NO WAITING, "drop blocks while he fires"');
    ok(has(r.t, 'TURBO  no waiting this wave'), 'the bar across the board: "TURBO  no waiting this wave"');
    ok(!has(r.t, 'TURBO = NO WAITING') && !has(r.t, 'the board waits') && has(r.t, 'x10'), 'the hint and "the board waits" are gone, and the rim shows the bare count');
    await page.shot('2_earned');
    r = await page.evaluate(() => { window.steps(2.2); return window.frame(); });
    ok(has(r, 'TURBO  no waiting this wave') && !has(r, 'NO WAITING') && !has(r, 'no waiting this wave'), 'two seconds on the slam and the banner are gone; the bar still says it');
    await page.shot('3_on');

    // ---- unlocked again: TURBO! alone, no explainer
    r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; run.turbo = 0; run.ammo = 14; window.steps(0.2); const wait = window.frame(); run.streak = 20; bs.turboEarn(); const b = run.banner && [run.banner.s, run.banner.s2]; window.steps(0.45); return { wait, b, t: window.frame(), on: bs.turboOn(), tip: run.turboTip, n: window.frame().filter(x => x.s === 'TURBO!').length }; });
    ok(has(r.wait, 'TURBO = NO WAITING') && has(r.wait, 'earn it at streak x20'), 'Turbo over: the hint under FIRING is back, as before');
    ok(r.on && r.tip === false && r.b[0] === 'TURBO!' && r.b[1] === undefined && r.n === 2 && !has(r.t, 'NO WAITING') && !has(r.t, 'drop blocks while he fires') && !has(r.t, 'no waiting this wave'), 'unlocked a second time: TURBO! on the banner and the slam, and no explainer', r.b);
    ok(has(r.t, 'TURBO  no waiting this wave'), 'the bar still reads "TURBO  no waiting this wave"');
    await page.shot('3b_again');
    r = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); window.steps(0.5); const run = bs.run; run.streak = 10; bs.turboEarn(); window.steps(0.45); return { t: window.frame(), tip: run.turboTip }; });
    ok(r.tip === false && has(r.t, 'TURBO!') && !has(r.t, 'NO WAITING') && !has(r.t, 'no waiting this wave'), 'a new run in the same save: still no explainer');

    // ---- the shop card
    r = await page.evaluate(() => { const bs = window.__bs; bs.scr = 'shop'; bs.shopTab = 0; window.steps(0.1); const i = bs.SHOP.findIndex(x => x.id === 'turbo'), rc = bs.shopRect(i), t = window.frame().filter(x => x.l >= rc[0] && x.r <= rc[0] + rc[2] + 1 && x.y > rc[1] + 32 && x.y < rc[1] + rc[3] - 38);
      return { desc: bs.SHOP[i].desc(1), lines: t.map(x => x.s) }; });
    ok(r.desc === 'No waiting while he shoots, in every wave' && r.lines.join(' ') === r.desc && r.lines.length === 2, 'the shop card: "No waiting while he shoots, in every wave", on two lines', r.lines);
    await page.shot('4_shop'); await page.close(); }

  // ---- a later visit, with the unlock already in the save: no explainer
  { const page = await open({ extra: { turboSeen: 1 } });
    const r = await page.evaluate(() => { const bs = window.__bs, run = bs.run; run.streak = 10; bs.turboEarn(); const b = run.banner && [run.banner.s, run.banner.s2]; window.steps(0.45); return { b, t: window.frame() }; });
    ok(r.b[0] === 'TURBO!' && r.b[1] === undefined && has(r.t, 'TURBO!') && !has(r.t, 'NO WAITING') && !has(r.t, 'drop blocks while he fires') && has(r.t, 'TURBO  no waiting this wave'), 'a later visit by a player who has unlocked it before: TURBO! alone');
    await page.close(); }

  // ---- Turbo Mode owned: the same words, without "this wave"
  { const page = await open({ extra: { shop: { turbo: 1 } } });
    const r = await page.evaluate(() => { const bs = window.__bs; const a = window.frame(), seen = bs.save.turboSeen; bs.run.ammo = 9; window.steps(2.5); const b = window.frame(), volley = bs.volley(); bs.startRun(); window.steps(0.5); return { a, b, volley, seen, c: window.frame(), tip: bs.run.turboTip }; });
    ok(r.seen === 1 && has(r.a, 'TURBO!') && has(r.a, 'NO WAITING') && has(r.a, 'drop blocks while he fires') && has(r.a, 'TURBO  no waiting'), 'Turbo Mode owned, first run: the run opens with the slam and the explainer, and the bar reads "TURBO  no waiting"');
    ok(r.tip === false && has(r.c, 'TURBO!') && !has(r.c, 'NO WAITING') && !has(r.c, 'drop blocks while he fires') && has(r.c, 'TURBO  no waiting'), 'Turbo Mode owned, the next run: the slam reads TURBO! alone');
    ok(!r.volley && has(r.b, 'TURBO  no waiting') && !has(r.b, 'TURBO  no waiting this wave') && !has(r.b, 'the board waits'), 'it stays for the run: never "this wave", never "the board waits"');
    await page.shot('5_owned'); await page.close(); }

  // ---- reduced motion: no slam, the words still there
  { const page = await open({ calm: true });
    const r = await page.evaluate(() => { const bs = window.__bs; bs.run.ammo = 9; bs.turboEarn(); window.steps(0.3); return window.frame(); });
    ok(has(r, 'no waiting this wave') && has(r, 'TURBO  no waiting this wave') && !has(r, 'NO WAITING'), 'reduced motion: no slam, but the banner and the bar say it');
    await page.close(); }

  // ---- the words fit: inside the board (hint, bar, slam words), inside the card (shop), on four screen shapes
  for (const [w, h] of [[390, 844], [360, 640], [320, 568], [1280, 720], [820, 1180]]) {
    const page = await open({ w, h });
    const r = await page.evaluate(() => { const bs = window.__bs, run = bs.run, L = bs.L, o = { bx: [L.BX, L.BX + bs.COLS * L.CELL], by: [L.BY, L.BY + L.ROWS * L.CELL] };
      run.streak = 148; run.ammo = 14; window.steps(0.3); o.wait = window.frame().filter(x => ['FIRING', 'the board waits', 'TURBO = NO WAITING', 'earn it at streak x150', 'x148 / 150'].includes(x.s));
      bs.turboEarn(); window.steps(0.45); o.on = window.frame().filter(x => ['NO WAITING', 'drop blocks while he fires', 'TURBO  no waiting this wave'].includes(x.s));
      bs.scr = 'shop'; bs.shopTab = 0; window.steps(0.1); const i = bs.SHOP.findIndex(x => x.id === 'turbo'), rc = bs.shopRect(i); o.card = rc; o.shop = window.frame().filter(x => /No waiting while|shoots, in every|in every wave/.test(x.s)); return o; });
    const inB = x => x.l >= r.bx[0] + 2 && x.r <= r.bx[1] - 2 && x.y > r.by[0] - 14 && x.y < r.by[1], inC = x => x.l >= r.card[0] + 50 && x.r <= r.card[0] + r.card[2] - 4 && x.y + 7 < r.card[1] + r.card[3] - 36;
    ok(r.wait.length === 5 && r.wait.every(inB) && r.on.length === 3 && r.on.every(inB), w + 'x' + h + ': the hint, the rim count, the slam words and the bar all sit inside the board', { board: r.bx.map(Math.round), widest: Math.round(Math.max(...r.wait.concat(r.on).map(x => x.r - x.l))) });
    ok(r.shop.length === 2 && r.shop.every(inC), w + 'x' + h + ': the shop card\'s two lines sit inside the card, clear of the price', { lines: r.shop.map(x => x.s), bottom: Math.round(Math.max(...r.shop.map(x => x.y)) + 7), price: Math.round(r.card[1] + r.card[3] - 36) });
    if (w === 1280 || w === 320) { await page.evaluate(() => { const bs = window.__bs; bs.scr = 'play'; }); await page.shot('fit_' + w + '_on'); await page.evaluate(() => { const bs = window.__bs; bs.scr = 'shop'; }); await page.shot('fit_' + w + '_shop'); }
    await page.close(); }

  ok(errs.length === 0, 'no console errors', errs.slice(0, 3));
  console.log(fails ? fails + ' FAILED' : 'all passed'); await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
