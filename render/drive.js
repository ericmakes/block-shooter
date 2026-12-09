// Usage: node drive.js <job.json> <outdir>
// Serves the project root over HTTP, opens render/page.html in headless Chrome, runs each job, writes PNGs + meta.json.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const ROOT = process.env.RENDER_ROOT || path.resolve(__dirname, '..');   // folder that holds render/ and the asset packs
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  const fp = path.normalize(path.join(ROOT, p));
  if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});
(async () => {
  const [jobPath, outDir] = process.argv.slice(2);
  const jobs = JSON.parse(fs.readFileSync(jobPath, 'utf8'));
  fs.mkdirSync(outDir, { recursive: true });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const page = await browser.newPage();
  page.on('console', m => { if (m.type() === 'error') console.log('[page error]', m.text()); });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${port}/render/page.html`);
  await page.waitForFunction('window.READY === true', null, { timeout: 30000 });
  const metaAll = {};
  for (const job of jobs) {
    if (job.inspect) {
      const r = await page.evaluate(u => window.inspect(u), job.inspect);
      fs.writeFileSync(path.join(outDir, job.name + '.inspect.json'), JSON.stringify(r, null, 1));
      console.log('inspected', job.name); continue;
    }
    const r = await page.evaluate(c => c.model ? window.renderModel(c) : window.renderSet(c), job.cfg);
    for (const f of r) {
      const b = Buffer.from(f.png.split(',')[1], 'base64');
      fs.writeFileSync(path.join(outDir, `${job.name}_${f.meta.id}.png`), b);
      metaAll[`${job.name}_${f.meta.id}`] = f.meta;
    }
    console.log('rendered', job.name, r.length);
  }
  fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(metaAll, null, 1));
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
