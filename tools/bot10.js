// Usage: node bot10.js <site-dir> <runs-per-config> <maxT> <configs-json>
// Balance passes for the streak and the help-only shape order: the same bot under different switches, side by side.
const SEED = () => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}'); } catch (e) {} };
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = path.resolve(process.argv[2]), RUNS = +process.argv[3] || 40, MAXT = +process.argv[4] || 1500, CFG = JSON.parse(process.argv[5]);
const BOT = fs.readFileSync(path.join(__dirname, 'test.js'), 'utf8').match(/const BOT = `([\s\S]*?)`;/)[1];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const W = 4, pages = [];
  for (let i = 0; i < W; i++) { const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await page.addInitScript(SEED); await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.evaluate(BOT); pages.push(page); }
  for (const c of CFG) {
    const jobs = []; let left = RUNS;
    const one = async (page) => { const out = []; while (left-- > 0) out.push(await page.evaluate(([c, maxT]) => { const bs = window.__bs; bs.STREAK_STEP = c.step; bs.STREAK_TAX = c.tax; bs.PERFECT_DARTS = c.perfect; bs.HELP_ON = !!c.help; bs.save.best = c.best || 0; bs.save.shop = c.shop || {}; for (const k in (c.tune || {})) bs[k] = c.tune[k]; bs.save.goals = []; const sr = bs.__sr || (bs.__sr = bs.startRun); bs.startRun = () => { sr(); if (c.boost) bs.run.specials.push(1, 2, 3); }; const r = window.botRun(2.4, 0.06, maxT); r.goal = bs.run.goalCoins; r.streak = bs.run.streakBest; r.total = bs.run.kills; if (c.boost && bs.run) { } return { wave: r.wave, t: r.t, over: r.over, won: r.won, coins: r.coins, goal: r.goal, kills: r.kills, lines: r.lines, placed: r.placed, jams: r.jams, streak: r.streak }; }, [c, MAXT])); return out; };
    for (const p of pages) jobs.push(one(p));
    const rs = [].concat(...await Promise.all(jobs)), w = rs.map(r => r.wave);
    console.log(`${c.name.padEnd(26)} n=${rs.length} wave median ${med(w)} mean ${mean(w).toFixed(2)} | died ${Math.round(100 * rs.filter(r => r.over).length / rs.length)}% | t ${Math.round(mean(rs.map(r => r.t)))}s kills ${Math.round(mean(rs.map(r => r.kills)))} lines ${Math.round(mean(rs.map(r => r.lines)))} jams ${mean(rs.map(r => r.jams)).toFixed(2)} best streak ${mean(rs.map(r => r.streak)).toFixed(1)} | finished ${(100 * rs.filter(r => r.won).length / rs.length).toFixed(1)}% | coins ${Math.round(mean(rs.map(r => r.coins)))} + goals ${Math.round(mean(rs.map(r => r.goal)))}`);
    if (c.dist) { const q = p => w.slice().sort((x, y) => x - y)[Math.min(w.length - 1, Math.floor(p * w.length))]; console.log('   wave reached, percentiles 10/25/50/75/90: ' + [0.1, 0.25, 0.5, 0.75, 0.9].map(q).join(' / ') + ' | share of runs clearing wave ' + [3, 5, 8, 10, 12, 15, 16, 20, 24].map(n => n + ': ' + Math.round(100 * w.filter(x => x > n).length / w.length) + '%').join(', ')); }
  }
  await browser.close(); srv.close();
})();
