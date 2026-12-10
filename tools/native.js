// Usage: node native.js <site-dir> <out-dir>
// Checks what a native wrapper (Capacitor) relies on: the game keeps inside the safe area, vibration goes through the
// wrapper's Haptics plugin, and analytics runs inside an app although its page is served from "localhost".
// The wrapper is imitated by a stand-in window.Capacitor; nothing here runs on a phone.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2], out = process.argv[3] || '.';
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
const SAVE = '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}';

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  async function open(opt) {
    opt = opt || {};
    const c = await browser.newContext({ viewport: opt.viewport || { width: 393, height: 852 }, deviceScaleFactor: 2 });
    const calls = [];
    await c.route(/mixpanel\.com/, route => { let events = null; try { const m = /^data=(.*)$/.exec(route.request().postData() || ''); events = JSON.parse(Buffer.from(decodeURIComponent(m[1]), 'base64').toString('utf8')); } catch (e) {} calls.push(events); route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"status":1}' }); });
    await c.addInitScript((o) => {
      try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', o.save); } catch (e) {}
      if (o.insets) window.__insets = o.insets;
      if (o.mp) window.__mpTest = o.mp;
      if (o.cap) {
        window.__hap = [];
        const cap = { isNativePlatform: () => true, getPlatform: () => o.cap.os || 'ios' };
        if (o.cap.plugins) cap.Plugins = { Haptics: { impact: x => { window.__hap.push(['Plugins', 'impact', x]); return Promise.resolve(); } } };
        else cap.nativePromise = (pl, m, x) => { window.__hap.push([pl, m, x]); return Promise.resolve(); };
        window.Capacitor = cap;
      }
    }, { save: SAVE, insets: opt.insets || null, mp: opt.mp || null, cap: opt.cap || null });
    const page = await c.newPage();
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.goto(`http://127.0.0.1:${port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(300);
    return { c, page, calls };
  }
  const box = page => page.evaluate(() => { const r = document.getElementById('c').getBoundingClientRect(), bs = window.__bs; return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, H: bs.H, scale: bs.scale, safe: bs.SAFE, iw: innerWidth, ih: innerHeight, native: bs.NATIVE() }; });

  // ================= 1. safe area
  let x = await open(); let a = await box(x.page);
  check('no insets: the game fills the window as before', a.safe.t === 0 && a.safe.b === 0 && Math.abs(a.w - 393) <= 1 && a.t >= -0.5 && a.b <= 852.5 && a.H === Math.round(Math.min(900, Math.max(640, 400 * 852 / 393))) && a.native === false, { H: a.H, w: a.w, t: a.t, b: a.b });
  await x.page.screenshot({ path: path.join(out, 'native_plain.png') });
  await x.c.close();

  x = await open({ insets: { t: 59, b: 34, l: 0, r: 0 } }); a = await box(x.page);
  const wantH = Math.round(Math.min(900, Math.max(640, 400 * (852 - 93) / 393)));
  check('notch and home bar (59 above, 34 below): the game sits between them', a.t >= 59 - 0.5 && a.b <= 852 - 34 + 0.5 && a.H === wantH && Math.abs((a.l + a.r) / 2 - 393 / 2) <= 1, { t: a.t, b: a.b, H: a.H, wantH });
  await x.page.evaluate(() => { window.__bs.startRun(); for (let i = 0; i < 20; i++) window.__bs.step(1 / 60); window.__bs.draw(); });
  await x.page.screenshot({ path: path.join(out, 'native_notch.png') });
  // a tap lands where it is aimed: the pause button, by its place on the canvas
  const tap = await x.page.evaluate(() => { const bs = window.__bs, r = document.getElementById('c').getBoundingClientRect(); return { x: r.left + 35 / 400 * r.width, y: r.top + 25 / bs.H * r.height }; });
  await x.page.mouse.click(tap.x, tap.y); await x.page.waitForTimeout(120);
  const paused = await x.page.evaluate(() => window.__bs.paused);
  check('a tap on the pause button still lands on it', paused === true, { tap, paused });
  await x.c.close();

  x = await open({ insets: { t: 0, b: 21, l: 59, r: 59 }, viewport: { width: 852, height: 393 } }); a = await box(x.page);
  check('sideways with insets left and right: the game keeps clear of both', a.l >= 59 - 0.5 && a.r <= 852 - 59 + 0.5 && a.b <= 393 - 21 + 0.5, { l: a.l, r: a.r, b: a.b });
  await x.c.close();

  // The real route, with no stand-in values: the browser itself reports the insets through env(), and it does so after
  // the page has loaded and without a resize event, as a wrapper's web view does.
  x = await open(); a = await box(x.page);
  const before = { t: a.safe.t, b: a.safe.b, top: a.t };
  await x.page.evaluate(() => { window.__resizes = 0; addEventListener('resize', () => window.__resizes++); });
  const cdp = await x.c.newCDPSession(x.page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } });
  await x.page.waitForTimeout(900);
  a = await box(x.page);
  const late = await x.page.evaluate(() => ({ resizes: window.__resizes, band: document.body.style.background, pad: getComputedStyle(document.getElementById('sa')).paddingTop }));
  check('insets that arrive late through env(), with no resize event: the game moves between them by itself', before.t === 0 && before.top <= 0.5 && late.resizes === 0 && late.pad === '59px' && a.safe.t === 59 && a.safe.b === 34 && a.t >= 59 - 0.5 && a.b <= 852 - 34 + 0.5 && a.H === wantH, { before, safe: a.safe, t: a.t, b: a.b, H: a.H, resizes: late.resizes, pad: late.pad });
  check('the bands over the notch and the home bar take the cabinet colour', /rgb\(91, 96, 146\)|#5b6092/i.test(late.band), late.band);
  await x.page.evaluate(() => { window.__bs.startRun(); for (let i = 0; i < 20; i++) window.__bs.step(1 / 60); window.__bs.draw(); });
  await x.page.screenshot({ path: path.join(out, 'native_env.png') });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
  await x.page.waitForTimeout(900);
  a = await box(x.page);
  const back = await x.page.evaluate(() => document.body.style.background);
  check('insets taken away again: the game fills the window again and the page goes back to the dark surround', a.safe.t === 0 && a.safe.b === 0 && a.t <= 0.5 && /rgb\(53, 53, 65\)|#353541/i.test(back), { safe: a.safe, t: a.t, back });
  await x.c.close();

  // ================= 2. vibration through the wrapper
  x = await open({ cap: { os: 'ios' } });
  a = await x.page.evaluate(() => { const bs = window.__bs; bs.save.haptic = true; const can = bs.canBuzz(); bs.buzz(20); bs.buzz(40); bs.buzz([20, 30, 20, 30, 40]); bs.save.haptic = false; bs.buzz(20); bs.save.haptic = true; return { can, native: bs.NATIVE(), hap: window.__hap }; });
  check('wrapper: a short buzz is a light tap, a longer one medium, a pattern heavy; the switch still stops it', a.can === true && a.native === true && JSON.stringify(a.hap) === JSON.stringify([['Haptics', 'impact', { style: 'LIGHT' }], ['Haptics', 'impact', { style: 'MEDIUM' }], ['Haptics', 'impact', { style: 'HEAVY' }]]), a.hap);
  await x.c.close();
  x = await open({ cap: { os: 'ios', plugins: true } });
  a = await x.page.evaluate(() => { const bs = window.__bs; bs.save.haptic = true; bs.buzz(20); return window.__hap; });
  check('wrapper with the plugin listed under Capacitor.Plugins: that one is used', JSON.stringify(a) === JSON.stringify([['Plugins', 'impact', { style: 'LIGHT' }]]), a);
  await x.c.close();

  // ================= 3. analytics inside an app
  x = await open({ cap: { os: 'ios' }, mp: { token: 'TESTTOKEN' } });
  await x.page.waitForTimeout(300);
  const ev = [].concat(...x.calls.filter(Boolean));
  const s = ev.find(e => e.event === 'Session Start');
  check('inside an app analytics runs although the page is on localhost; events say env app, platform ios', !!s && s.properties.env === 'app' && s.properties.platform === 'ios', s && { env: s.properties.env, platform: s.properties.platform, host: s.properties.host });
  await x.c.close();
  x = await open({ mp: { token: 'TESTTOKEN' } }); await x.page.waitForTimeout(300);
  check('the same page outside an app stays silent', x.calls.length === 0, x.calls.length);
  await x.c.close();

  const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  check('head: viewport-fit=cover', /<meta name="viewport" content="[^"]*viewport-fit=cover">/.test(html));

  await browser.close(); srv.close();
  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  process.exit(fails.length ? 1 : 0);
})();
