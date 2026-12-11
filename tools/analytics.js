// Usage: node analytics.js <site-dir> <out-dir>
// Checks the analytics adapter: silent without a token, on a developer machine, for headless browsers, inside Playables and
// when the browser asks not to be tracked; the events and their properties; the request format of Mixpanel's /track
// endpoint; retries, the offline queue, the five-day limit and the opt-out. No request leaves the machine: every call to
// api.mixpanel.com is answered here.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const site = process.argv[2], out = process.argv[3] || '.';
const MIME = { '.html': 'text/html', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((req, res) => { const p = decodeURIComponent(req.url.split('?')[0]); const fp = path.join(site, p === '/' ? 'index.html' : p); if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }); fs.createReadStream(fp).pipe(res); });
const fails = [];
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
const SAVE = '{"tut":1,"bank":5000,"goals":[{"id":"k","n":99999},{"id":"rows","n":99999},{"id":"wave","n":99999}]}';
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ALLOWED = new Set(['token', 'distinct_id', '$device_id', 'time', '$insert_id', 'mp_lib', 'build', 'env', 'host', 'platform', '$os', '$screen_width', '$screen_height', 'lang', 'in_app', 'runs', 'days', 'best', 'bank', 'premium', 'no_ads',
  'new_player', 'mode', 'run_no', 'first', 'hp_lv', 'darts_lv', 'bonus_lv', 'turbo_owned', 'skin', 'world', 'wave', 'won', 'alive', 'secs', 'kills', 'rows', 'placed', 'coins', 'goal_coins', 'streak_best', 'perfects', 'max_rows', 'wheels', 'sp_used',
  'revived', 'boosted', 'new_best', 'quit', 'placement', 'ad_free', 'provider', 'kind', 'item', 'level', 'price', 'goal', 'target', 'award', 'prize', 'spin_no', 'wins']);

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--host-resolver-rules=MAP game.test 127.0.0.1, MAP block-shooter-game.netlify.app 127.0.0.1'] });
  const errs = [];
  // one browser context: its own storage, its own record of the calls to Mixpanel, and a switch for how those calls are answered
  async function ctx(opt) {
    opt = opt || {};
    const c = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: opt.ua });
    const calls = [], mode = { v: 'ok' };
    await c.route(/mixpanel\.com/, route => {
      const req = route.request(); let events = null;
      try { const m = /^data=(.*)$/.exec(req.postData() || ''); events = JSON.parse(Buffer.from(decodeURIComponent(m[1]), 'base64').toString('utf8')); } catch (e) {}
      calls.push({ url: req.url(), method: req.method(), type: req.headers()['content-type'], events, mode: mode.v });
      if (mode.v === 'fail') return route.abort();
      if (mode.v === '400') return route.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"status":0,"error":"bad"}' });
      route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"status":1}' });
    });
    const init = { save: opt.save === undefined ? SAVE : opt.save, mp: opt.mp || null, gpc: !!opt.gpc, yt: !!opt.yt };
    await c.addInitScript((o) => {
      try { if (o.save && !localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', o.save); } catch (e) {}
      if (o.mp) window.__mpTest = o.mp;
      if (o.gpc) { try { Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true }); } catch (e) {} }
      if (o.yt) window.ytgame = { IN_PLAYABLES_ENV: true, game: { firstFrameReady() {}, gameReady() {} }, ads: { requestRewardedAd() { return Promise.resolve(true); }, requestInterstitialAd() { return Promise.resolve(true); } } };
    }, init);
    const open = async (host) => {
      const page = await c.newPage();
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
      await page.goto(`http://${host || '127.0.0.1'}:${port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(400);
      return page;
    };
    return { c, calls, mode, open, events: () => [].concat(...calls.filter(x => x.events && x.mode === 'ok').map(x => x.events)) };
  }
  // play one short run by hand: start, an offer shown three times, a reward taken, a boost bought, then the shooter falls
  const playRun = page => page.evaluate(async () => {
    const bs = window.__bs; bs.manual = true; bs.startRun();
    for (let i = 0; i < 30; i++) bs.step(1 / 60);
    bs.statAd('new-cards', 0); bs.statAd('new-cards', 0); bs.statAd('new-cards', 0); bs.statAd('revive', 1);
    const bought = bs.buyShop(0);
    bs.run.revived = true; bs.hurtHero(9999);
    await new Promise(r => setTimeout(r, 300));
    return { scr: bs.scr, bought, q: bs.MP.q.length, on: bs.MP.on(), aid: typeof bs.save.aid, stored: localStorage.getItem('blockshooter.mpq') };
  });

  // ================= 1. silent by default
  let x = await ctx(); let page = await x.open(); let a = await playRun(page);
  check('no token: nothing is queued, stored or sent, and no id is made', a.scr === 'over' && a.on === false && a.q === 0 && a.aid === 'undefined' && !a.stored && x.calls.length === 0, { ...a, calls: x.calls.length });
  await x.c.close();

  x = await ctx({ mp: { token: 'TESTTOKEN' } }); page = await x.open(); a = await playRun(page);
  check('token on a developer machine (127.0.0.1): silent', a.on === false && a.q === 0 && x.calls.length === 0, { on: a.on, q: a.q, calls: x.calls.length });
  await x.c.close();

  x = await ctx({ mp: { token: 'TESTTOKEN' } }); page = await x.open('game.test'); a = await playRun(page);
  check('token on a real host but a headless browser: silent', a.on === false && x.calls.length === 0, { on: a.on, calls: x.calls.length });
  await x.c.close();

  x = await ctx({ mp: { token: 'TESTTOKEN' }, ua: PHONE, gpc: true }); page = await x.open('game.test'); a = await playRun(page);
  check('the browser asks not to be tracked: silent', a.on === false && x.calls.length === 0, { on: a.on, calls: x.calls.length });
  await x.c.close();

  x = await ctx({ mp: { token: 'TESTTOKEN' }, ua: PHONE, yt: true }); page = await x.open('game.test'); a = await playRun(page);
  check('inside YouTube Playables: silent', a.on === false && x.calls.length === 0, { on: a.on, calls: x.calls.length });
  await x.c.close();

  // ================= 2. a phone on a real host: the events and the request
  x = await ctx({ mp: { token: 'TESTTOKEN' }, ua: PHONE }); page = await x.open('game.test');
  let boot = x.events().map(e => e.event);
  check('boot: Session Start goes out at once', boot.length === 1 && boot[0] === 'Session Start', boot);
  a = await playRun(page);
  let ev = x.events(), names = ev.map(e => e.event);
  check('a run sends Run Start, one Ad Offer for three showings, Ad Taken, Shop Buy and Run End', a.on === true && a.bought === true && names.join(',') === 'Session Start,Run Start,Ad Offer,Ad Taken,Shop Buy,Run End', names);
  const c0 = x.calls[0];
  check('request: POST to /track with ip=1, form-encoded, base64 JSON array', x.calls.every(c => c.method === 'POST' && /^https:\/\/api\.mixpanel\.com\/track\?ip=1&verbose=1$/.test(c.url) && /application\/x-www-form-urlencoded/.test(c.type) && Array.isArray(c.events)), { url: c0.url, type: c0.type });
  const ids = new Set(ev.map(e => e.properties.$insert_id)), who = new Set(ev.map(e => e.properties.distinct_id));
  const nowMs = Date.now();
  check('every event: token, one anonymous id of 16+ characters, a time in ms, an insert id of its own', ev.every(e => e.properties.token === 'TESTTOKEN' && e.properties.$device_id === e.properties.distinct_id && Math.abs(nowMs - e.properties.time) < 120000) && ids.size === ev.length && who.size === 1 && [...who][0].length >= 16, { ids: ids.size, who: who.size, len: [...who][0].length });
  const bad = []; for (const e of ev) for (const k in e.properties) if (!ALLOWED.has(k)) bad.push(e.event + '.' + k);
  check('every property is on the known list: nothing personal is read', bad.length === 0, bad);
  const p0 = ev[0].properties;
  check('common properties: build, env other on a test host, web, iOS, screen', p0.build === (await page.evaluate(() => window.__bs.BUILD)) && p0.env === 'other' && p0.host === 'game.test' && p0.platform === 'web' && p0.$os === 'iOS' && p0.$screen_width === 390 && p0.mp_lib === 'bs', { build: p0.build, env: p0.env, host: p0.host, os: p0.$os });
  const rs = ev.find(e => e.event === 'Run Start').properties, re = ev.find(e => e.event === 'Run End').properties, ao = ev.find(e => e.event === 'Ad Offer').properties, sb = ev.find(e => e.event === 'Shop Buy').properties;
  check('Run Start: mode, run number, boost levels', rs.mode === 'normal' && rs.run_no === 1 && rs.hp_lv === 0 && rs.first === false && rs.skin === 'classic', rs.run_no);
  check('Run End: wave 1, not won, not alive, time and counts', re.wave === 1 && re.won === false && re.alive === false && re.run_no === 1 && re.secs >= 0 && re.mode === 'normal' && re.revived === true && typeof re.coins === 'number', { wave: re.wave, secs: re.secs });
  check('Ad Offer names its placement; Shop Buy its item, level and price', ao.placement === 'new-cards' && ao.wave === 1 && sb.kind === 'boost' && sb.item === 'hp' && sb.level === 1 && sb.price === 50, { ao: ao.placement, sb: sb.item });
  a = await page.evaluate(() => ({ q: window.__bs.MP.q.length, sent: window.__bs.MP.sent, stored: JSON.parse(localStorage.getItem('blockshooter.mpq') || '[]').length, aid: window.__bs.save.aid === JSON.parse(localStorage.getItem('blockshooter.v1')).aid }));
  check('after a good answer the queue is empty and the id is kept in the save', a.q === 0 && a.stored === 0 && a.sent === 6 && a.aid, a);

  // ================= 3. a win, goals, awards, spin, skins
  a = await page.evaluate(async () => {
    const bs = window.__bs; bs.startRun(); bs.run.wave = bs.END_WAVE; bs.zombies.length = 0; bs.run.spawnList.length = 0; let k = 0;
    while (!bs.run.won && k++ < 2400) { bs.zombies.length = 0; bs.step(1 / 60); }
    const won = bs.run.won; bs.save.bank = 9999; const skin = bs.tapSkin(1), move = bs.tapMove(3);
    bs.MP.flush(); await new Promise(r => setTimeout(r, 300)); return { won, skin, move };
  });
  names = x.events().map(e => e.event).slice(6);
  const win = x.events().find(e => e.event === 'Win'), buys = x.events().filter(e => e.event === 'Shop Buy').map(e => e.properties.kind + ':' + e.properties.item);
  check('reaching the end of the last wave sends Win; a skin and a move are Shop Buy', a.won >= 1 && !!win && win.properties.wins === 1 && buys.indexOf('skin:violet') >= 0 && buys.some(b => /^move:/.test(b)), { names, buys });

  // ================= 4. trouble on the line
  x.mode.v = 'fail';
  a = await page.evaluate(async () => {
    const bs = window.__bs, MP = bs.MP, o = { n: [] }; MP.track('Daily Spin', { prize: 10, spin_no: 1 });
    for (let i = 0; i < 4; i++) { MP.wait = 0; MP.flush(); await new Promise(r => setTimeout(r, 250)); o.n.push(MP.q.length); }
    return o;
  });
  check('a call that fails is tried again; after four failures the events are let go', a.n.join(',') === '1,1,1,0', a.n);
  x.mode.v = '400';
  a = await page.evaluate(async () => { const MP = window.__bs.MP; MP.wait = 0; MP.tries = 0; MP.track('Daily Spin', { prize: 10, spin_no: 2 }); MP.flush(); await new Promise(r => setTimeout(r, 250)); return { q: MP.q.length, tries: MP.tries }; });
  check('a 400 answer is not retried', a.q === 0 && a.tries === 0, a);
  x.mode.v = 'ok';
  await x.c.setOffline(true);
  a = await page.evaluate(async () => {
    const bs = window.__bs, MP = bs.MP; MP.wait = 0; MP.tries = 0; MP.track('Award Claim', { award: 'offline', coins: 1 });
    MP.q.push({ event: 'Run End', properties: { token: MP.tok, distinct_id: MP.id(), time: Date.now() - 6 * 86400e3, $insert_id: 'too-old' } }); MP.keep();
    for (let i = 0; i < 6; i++) { MP.flush(); await new Promise(r => setTimeout(r, 60)); }
    return { q: MP.q.length, tries: MP.tries, stored: JSON.parse(localStorage.getItem('blockshooter.mpq') || '[]').length };
  });
  check('without a connection nothing is tried or lost: the queue waits in storage', a.q === 2 && a.tries === 0 && a.stored === 2, a);
  const before = x.calls.length; await page.close(); await x.c.setOffline(false); page = await x.open('game.test');   // closed while still offline, so the page's last flush has nowhere to go
  const later = [].concat(...x.calls.slice(before).filter(c => c.events).map(c => c.events));
  check('next visit: the waiting event goes out with the new Session Start, the six-day-old one does not', later.some(e => e.event === 'Award Claim' && e.properties.award === 'offline') && later.some(e => e.event === 'Session Start') && !later.some(e => e.properties.$insert_id === 'too-old'), later.map(e => e.event));
  const sameId = new Set(x.events().map(e => e.properties.distinct_id)).size === 1;
  check('the same anonymous id on the next visit', sameId);

  // ================= 5. the switch
  a = await page.evaluate(async () => {
    const bs = window.__bs, MP = bs.MP; MP.track('Daily Spin', { prize: 10, spin_no: 3 }); const q1 = MP.q.length;
    window.BlockShooter.setTracking(false); const off = window.BlockShooter.tracking, q2 = MP.q.length; MP.track('Daily Spin', { prize: 10, spin_no: 4 }); const q3 = MP.q.length;
    const kept = JSON.parse(localStorage.getItem('blockshooter.v1')).noTrack; window.BlockShooter.setTracking(true);
    return { q1, off, q2, q3, kept, on: window.BlockShooter.tracking };
  });
  check('BlockShooter.setTracking(false) empties the queue, stops events and is remembered; true turns it back on', a.q1 === 1 && a.off === false && a.q2 === 0 && a.q3 === 0 && a.kept === true && a.on === true, a);

  // ================= 6. the live host
  a = await page.evaluate(() => { const bs = window.__bs, o = { hosts: bs.PROD_HOSTS.slice(), before: bs.MP.env() }; bs.PROD_HOSTS.push(location.hostname); o.after = bs.MP.env(); bs.PROD_HOSTS.pop(); return o; });
  check('events are marked env prod on the live host name and other elsewhere', a.hosts.join() === 'block-shooter-game.netlify.app' && a.before === 'other' && a.after === 'prod', a);
  await x.c.close();

  // ================= 7. the page head
  const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
  const tag = re2 => re2.test(html);
  check('head: preview card tags and icons', tag(/<meta property="og:title" content="Block Shooter">/) && tag(/<meta property="og:image" content="https:\/\/[^"]+\/og\.png">/) && tag(/<meta name="twitter:card" content="summary_large_image">/) && tag(/<link rel="apple-touch-icon" href="apple-touch-icon\.png">/) && tag(/<link rel="icon" type="image\/png" sizes="192x192" href="icon-192\.png">/));
  check('token slot in the build holds nothing or one project token (32 hex characters)', /const MP_TOKEN = \/\*MP\*\/'([0-9a-f]{32})?'\/\*MP\*\//.test(html));

  await browser.close(); srv.close();
  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  console.log(fails.length ? 'FAILED: ' + fails.join(' | ') : 'ALL CHECKS PASSED');
  process.exit(fails.length ? 1 : 0);
})();
