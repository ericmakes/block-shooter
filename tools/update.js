// Usage: node update.js <site-dir> <outdir>
// Build 32: the page learns which build is live (version.json) and reloads itself outside a run; sheets and sounds carry the
// version of their set on the game's own site. Checked on 127.0.0.1 (everything off) and under the live host name (routed to the same files).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = path.resolve(process.argv[2]), out = process.argv[3];
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const SAVE = '{"tut":1,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}';
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8'), BUILD = +html.match(/\bBUILD = (\d+)/)[1], AV = (html.match(/\/\*AV\*\/'([0-9a-f]*)'\/\*AV\*\//) || [])[1];
const BOT = fs.readFileSync(path.join(__dirname, 'test.js'), 'utf8').match(/const BOT = `([\s\S]*?)`;/)[1];
const HOST = 'http://block-shooter-game.netlify.app';
let fails = 0; const ok = (c, name, extra) => { console.log((c ? 'ok   ' : 'FAIL ') + name + (extra !== undefined ? '  ' + JSON.stringify(extra) : '')); if (!c) fails++; };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  // a page under the live host name, served from the same folder; version.json answers with whatever build the test says is live
  const live = async (liveBuild, stub) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const st = { build: liveBuild, reqs: [] };
    await ctx.route('**/*', async route => { const u = new URL(route.request().url()); if (u.origin !== HOST) return route.abort(); st.reqs.push(u.pathname + u.search);
      if (u.pathname === '/version.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ build: st.build, assets: 'x' }) });
      const fp = path.join(site, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)); if (!fs.existsSync(fp)) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ body: fs.readFileSync(fp), contentType: MIME[path.extname(fp)] || 'application/octet-stream' }); });
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await page.addInitScript(([save, stub]) => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', save); } catch (e) {} window.__stub = stub; }, [SAVE, !!stub]);
    await page.goto(HOST + '/'); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(700);
    if (stub) await page.evaluate(() => { window.__rl = 0; window.__bs.UPD.reload = () => { window.__rl++; }; });
    return { ctx, page, st }; };

  // 1. away from the game's own site everything is off
  { const reqs = []; const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); page.on('request', r => reqs.push(r.url()));
    await page.addInitScript(save => { try { localStorage.setItem('blockshooter.v1', save); } catch (e) {} }, SAVE);
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(900);
    const r = await page.evaluate(async () => { const bs = window.__bs; return { on: bs.UPD.on(), stale: await bs.UPD.check(true), live: bs.UPD.live, a: bs.asset('assets/atlas.png'), build: bs.BUILD, av: bs.ASSET_V }; });
    ok(!r.on && !r.stale && r.live === 0 && !reqs.some(u => /version\.json/.test(u)), 'other hosts: no check, version.json never asked for', { on: r.on, live: r.live });
    ok(r.a === 'assets/atlas.png' && !reqs.some(u => /\?v=/.test(u)), 'other hosts: asset names left alone', r.a);
    const vj = JSON.parse(fs.readFileSync(path.join(site, 'version.json'), 'utf8'));
    ok(vj.build === r.build && vj.build === BUILD && vj.assets === r.av && /^[0-9a-f]{10}$/.test(r.av) && r.av === AV, 'version.json beside the page: this build and the version of its sheets', vj);
    ok((html.match(/loadImage\(asset\(/g) || []).length === 4 && (html.match(/fetch\(asset\(/g) || []).length === 1, 'every sheet, backdrop and sound is loaded through asset()');
    await ctx.close(); }

  // 2. on the live host, same build live: asks once at boot, nothing reloads, sheets carry ?v=
  { const { ctx, page, st } = await live(BUILD, true);
    const r = await page.evaluate(() => { const bs = window.__bs; return { on: bs.UPD.on(), live: bs.UPD.live, stale: bs.UPD.stale(), rl: window.__rl, a: bs.asset('assets/dance.png') }; });
    const vreq = st.reqs.filter(u => u.startsWith('/version.json')).length;
    ok(r.on && r.live === BUILD && !r.stale && r.rl === 0 && vreq === 1, 'live host, same build: asked once at boot, no reload', { live: r.live, asked: vreq });
    ok(r.a === 'assets/dance.png?v=' + AV && st.reqs.includes('/assets/atlas.png?v=' + AV) && st.reqs.includes('/assets/dance.png?v=' + AV) && st.reqs.some(u => /^\/assets\/bg_\w+\.png\?v=/.test(u)), 'live host: sheets and backdrops asked for with ?v=<set>', r.a);
    const t = await page.evaluate(async () => { const bs = window.__bs; await bs.UPD.check(); await bs.UPD.check(); return 1; });
    ok(st.reqs.filter(u => u.startsWith('/version.json')).length === 1, 'asking again within a minute does not hit the network');
    await page.evaluate(() => { window.__bs.UPD.at = -1e9; document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(400);
    ok(st.reqs.filter(u => u.startsWith('/version.json')).length === 2, 'coming back to the front asks again');
    // a newer build goes live while the menu is open
    st.build = BUILD + 1;
    const a = await page.evaluate(async () => { const bs = window.__bs; const s = await bs.UPD.check(true); let g = null; try { g = sessionStorage.getItem('bs.upd'); } catch (e) {} return { s, rl: window.__rl, g, live: bs.UPD.live }; });
    ok(a.s && a.rl === 1 && +a.g === BUILD + 1, 'newer build while on the menu: one reload, marked as tried', a);
    const b = await page.evaluate(async () => { const bs = window.__bs; await bs.UPD.check(true); bs.startRun(); return { rl: window.__rl, scr: bs.scr }; });
    ok(b.rl === 1 && b.scr === 'play', 'tried already for that build: no second reload, the game carries on', b);
    await ctx.close(); }

  // 3. a newer build goes live in the middle of a run: nothing until the run is over, then the reload at the menu; PLAY AGAIN reloads too
  { const { ctx, page, st } = await live(BUILD, true); await page.evaluate(BOT);
    const r = await page.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.startRun(); let t = 0; while (t < 30 && (!bs.run.placed || bs.run.t < 6)) { bs.step(1 / 60); t += 1 / 60; if (bs.run.piece && !bs.run.clearing && bs.run.holdT <= 0 && bs.run.ammo === 0) window.botPlace(0); } return { placed: bs.run.placed, t: bs.run.t, scr: bs.scr }; });
    st.build = BUILD + 1;
    const a = await page.evaluate(async () => { const bs = window.__bs; const s = await bs.UPD.check(true); return { s, rl: window.__rl, scr: bs.scr }; });
    ok(r.placed > 0 && a.s && a.rl === 0 && a.scr === 'play', 'newer build during a run: known, but the run is left alone', { placed: r.placed, rl: a.rl });
    await page.evaluate(() => { const bs = window.__bs; bs.manual = false; bs.quitRun(); }); await page.waitForFunction('window.__rl === 1', null, { timeout: 8000 }).catch(() => {});
    const c = await page.evaluate(() => ({ rl: window.__rl, scr: window.__bs.scr })); ok(c.rl === 1 && c.scr === 'menu', 'back on the menu: the reload happens', c);
    await ctx.close(); }
  { const { ctx, page, st } = await live(BUILD, true);
    st.build = BUILD + 2;
    const a = await page.evaluate(async () => { const bs = window.__bs; bs.manual = true; bs.startRun(); for (let i = 0; i < 400; i++) bs.step(1 / 60); bs.UPD.live = bs.BUILD + 2; const before = window.__rl; const runBefore = bs.run; bs.hurtHero(999); const scr1 = bs.scr; bs.startRun(); return { before, scr1, rl: window.__rl, same: bs.run === runBefore, scr: bs.scr }; });
    ok(a.before === 0 && a.scr1 === 'over' && a.rl === 1 && a.same && a.scr === 'over', 'results screen, PLAY AGAIN with a newer build live: reload, no run started on old files', a);
    await ctx.close(); }
  { const { ctx, page, st } = await live(BUILD, true);
    st.build = BUILD + 1;
    const a = await page.evaluate(async () => { const bs = window.__bs; bs.manual = true; bs.UPD.live = 0; bs.startRun(); bs.step(1 / 60); const s = await bs.UPD.check(true); return { s, rl: window.__rl, t: bs.run.t, placed: bs.run.placed }; });
    ok(a.s && a.rl === 1 && a.t < 5 && !a.placed, 'a run that has only just opened (a new player lands in one) is not protected', a);
    await ctx.close(); }

  // 4. for real: an old page boots while a newer build is live, reloads itself once and stops there
  { const { ctx, page, st } = await live(BUILD + 1, false); await page.waitForTimeout(1500); await page.waitForFunction('window.__bs && window.__bs.ready');
    const docs = st.reqs.filter(u => u === '/').length, g = await page.evaluate(() => { try { return sessionStorage.getItem('bs.upd'); } catch (e) { return null; } });
    ok(docs === 2 && +g === BUILD + 1, 'boot with a newer build live: the page reloads itself once (two page loads), then stays', { pageLoads: docs, tried: g });
    await ctx.close(); }

  console.log('console errors:', errs.length ? errs.slice(0, 5) : 'none'); if (errs.length) fails++;
  await browser.close(); srv.close(); console.log(fails ? 'FAILED: ' + fails : 'all update checks passed'); process.exit(fails ? 1 : 0);
})();
