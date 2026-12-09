const SEED = () => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} };   // a returning player: the menu comes first
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2], out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  const errs = []; page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(SEED); await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready');
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  const g = () => page.evaluate(() => { const r = window.__bs.run, p = r.piece; return { scr: window.__bs.scr, x: p && p.x, y: p && p.y, rot: p && p.rot, placed: r.placed }; });
  const a = await g();
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); const b = await g();
  await page.screenshot({ path: path.join(out, 'desktop_play.png') });
  await page.keyboard.press('Space'); await page.waitForTimeout(200); const c = await g();
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(500); await page.keyboard.up('ArrowRight'); const d = await g();
  await page.keyboard.press('p'); await page.waitForTimeout(150); await page.screenshot({ path: path.join(out, 'desktop_pause.png') });
  const paused = await page.evaluate(() => { const y0 = window.__bs.run.piece.y; return new Promise(r => setTimeout(() => r(window.__bs.run.piece.y === y0), 1200)); });
  console.log(JSON.stringify({ a, b, c, d, pausedHolds: paused, errs }));
  await browser.close(); srv.close();
})();
