const SEED = () => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} };   // a returning player: the menu comes first
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
  await page.addInitScript(SEED); await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready');
  const r = await page.evaluate(async () => {
    const bs = window.__bs, sleep = ms => new Promise(r => setTimeout(r, ms)); bs.startRun(); await sleep(700);
    const L = bs.L, x = L.BX + 5 * L.CELL, y = L.BY + 6 * L.CELL, out = {};
    // fast flick: 110 px in about 60 ms
    bs.onDown({ x, y }, 1); for (let i = 1; i <= 5; i++) { await sleep(10); bs.onMove({ x, y: y + i * 22 }, 1); } bs.onUp({ x, y: y + 110 }, 1); out.flick = bs.run.placed;
    await sleep(500);
    // slow pull down, held, released: must not hard drop
    const p0 = bs.run.placed; bs.onDown({ x, y }, 1); for (let i = 1; i <= 8; i++) { await sleep(45); bs.onMove({ x, y: y + i * 12 }, 1); } await sleep(150); bs.onUp({ x, y: y + 96 }, 1); out.slow = bs.run.placed - p0;
    // sideways swipe that ends fast: must not hard drop or rotate
    const p1 = bs.run.placed, r0 = bs.run.piece.rot, x0 = bs.run.piece.x; bs.onDown({ x, y }, 1); for (let i = 1; i <= 5; i++) { await sleep(10); bs.onMove({ x: x - i * 20, y: y + i * 3 }, 1); } bs.onUp({ x: x - 100, y: y + 15 }, 1);
    out.side = { placed: bs.run.placed - p1, rot: bs.run.piece.rot - r0, dx: bs.run.piece.x - x0 };
    return out;
  });
  console.log(JSON.stringify(r)); await browser.close(); srv.close();
})();
