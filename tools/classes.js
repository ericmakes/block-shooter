// Usage: node classes.js <site-dir> <out-dir>
// Checks the Turbo effects, the four zombie classes (HARD HAT, PLANK, HOTHEAD, BLINKER), the wave each first comes in,
// the fall speed by wave and the build label on the pause screen.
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
  async function open(opt) {
    opt = opt || {};
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: opt.calm ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await page.addInitScript((o) => { try { if (!localStorage.getItem('blockshooter.v1')) localStorage.setItem('blockshooter.v1', JSON.stringify(Object.assign({ tut: 1, goals: [{ id: 'k', n: 99999 }, { id: 'rows', n: 99999 }, { id: 'wave', n: 99999 }] }, o.extra || {}))); } catch (e) {} }, opt);
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.__bs && window.__bs.ready'); await page.waitForTimeout(250);
    await page.evaluate(() => { const bs = window.__bs; bs.manual = true; bs.startRun(); for (let i = 0; i < 30; i++) bs.step(1 / 60); });
    page.steps = (s) => page.evaluate((s) => { const bs = window.__bs; for (let i = 0; i < Math.round(s * 60); i++) bs.step(1 / 60); bs.draw(); }, s);
    page.shot = (n, clipLane) => page.evaluate(() => window.__bs.draw()).then(async () => { const o = { path: path.join(out, n + '.png') }; if (clipLane) { const L = await page.evaluate(() => { const bs = window.__bs, r = document.getElementById('c').getBoundingClientRect(), f = r.width / 400; return { x: r.left, y: r.top + bs.L.LT * f, w: r.width, h: (bs.L.LB - bs.L.LT) * f }; }); o.clip = { x: L.x, y: L.y, width: L.w, height: L.h }; } return page.screenshot(o); });
    // the colour of one point of the game canvas, given in game units
    page.px = (gx, gy) => page.evaluate(([gx, gy]) => { const bs = window.__bs; bs.draw(); const cv = document.getElementById('c'), f = cv.width / 400, d = cv.getContext('2d').getImageData(Math.round(gx * f), Math.round(gy * f), 1, 1).data; return [d[0], d[1], d[2]]; }, [gx, gy]);
    return page;
  }
  const rim = (page) => page.evaluate(() => { const L = window.__bs.L; return [L.BX + 9 * L.CELL / 2 + 60, L.BY + L.ROWS * L.CELL + 5]; });      // a point on the bottom rim of the board

  // ================= 1. Turbo
  let page = await open(), a, b;
  const pt = await rim(page);
  a = await page.px(pt[0], pt[1]);
  await page.evaluate(() => { const bs = window.__bs; bs.turboEarn(); }); b = await page.evaluate(() => { const bs = window.__bs; return { on: bs.turboOn(), at: bs.run.turboAt, t: bs.run.t, banner: bs.run.banner && bs.run.banner.s }; });
  check('earning Turbo marks the moment and raises the banner', b.on === true && Math.abs(b.at - b.t) < 1e-9 && b.banner === 'TURBO!', b);
  await page.steps(0.2); await page.shot('t_turbo_slam');
  await page.steps(0.5); await page.shot('t_turbo_slam2');
  await page.steps(1.6); const c = await page.px(pt[0], pt[1]); await page.shot('t_turbo_on');
  check('with Turbo on the rim of the board is lit (yellow, or white where a running light is passing); without it the rim is dark', a[0] < 120 && c[0] > 200 && c[1] > 150, { off: a, on: c });
  a = await page.evaluate(() => { const bs = window.__bs; bs.run.spawnList.length = 0; bs.zombies.length = 0; bs.run.waveTotal = Math.max(1, bs.run.waveTotal); for (let i = 0; i < 60 * 5 && bs.ph !== 'draft'; i++) bs.step(1 / 60); return { on: bs.turboOn(), ph: bs.ph }; });
  b = await page.px(pt[0], pt[1]);
  check('earned Turbo ends with the wave and the rim goes dark again', a.on === false && b[0] < 120, { a, rim: b });
  await page.context().close();

  page = await open({ extra: { shop: { turbo: 1 } } });
  a = await page.evaluate(() => { const bs = window.__bs; return { own: bs.turboOwned(), at: bs.run.turboAt }; }); b = await page.px(pt[0], pt[1]); await page.shot('t_turbo_owned');
  check('Turbo Mode from the shop: the run opens with the slam and the rim is lit', a.own === true && a.at === 0 && b[0] > 150 && b[1] > 110, { a, rim: b });
  await page.context().close();

  page = await open({ calm: true });
  await page.evaluate(() => window.__bs.turboEarn()); await page.steps(0.3); b = await page.px(pt[0], pt[1]); await page.shot('t_turbo_calm');
  check('reduced motion: Turbo still lights the rim, with nothing moving', b[0] > 200 && b[1] > 150, b);
  await page.context().close();

  // ================= 2. zombie classes
  page = await open();
  a = await page.evaluate(() => { const bs = window.__bs, o = { first: {}, intro: {}, early: 0 }; const cls = bs.CLASSES;
    for (let n = 1; n <= 26; n++) for (let i = 0; i < 40; i++) { const l = bs.horde(n, 3.5 + 1.7 * Math.min(n, 4) + 0.65 * Math.max(0, Math.min(n, 20) - 4), 99); for (const c of cls) { const k = l.filter(x => x === c).length; if (k) { if (!o.first[c]) o.first[c] = n; if (n < bs.ZTYPE[c].from) o.early++; } if (n === bs.ZTYPE[c].from && i === 0) o.intro[c] = l.slice(0, 2).join(''); if (n === bs.ZTYPE[c].from && k < 2) o.early += 100; } }
    o.from = cls.map(c => bs.ZTYPE[c].from); o.names = cls.map(c => bs.ZTYPE[c].cls); return o; });
  check('classes first come in waves 7, 9, 12 and 17, never earlier, and their first wave opens with two of them', JSON.stringify(a.from) === '[7,9,12,17]' && a.early === 0 && JSON.stringify(a.first) === '{"h":7,"s":9,"a":12,"p":17}' && a.intro.h === 'hh' && a.intro.s === 'ss' && a.intro.a === 'aa' && a.intro.p === 'pp', a);
  a = await page.evaluate(() => { const bs = window.__bs, o = []; for (const w of [6, 8, 11, 16, 12]) { bs.run.note = null; bs.run.wave = w; bs.startWave(); o.push([bs.run.wave, bs.run.note && bs.run.note.s, bs.run.note && bs.run.note.s2]); if (bs.ADS.busy) { bs.ADS.busy = false; bs.ADS.card = null; } } return o; });
  check('each class is announced, with its trick, the wave it first comes in; other waves announce nothing', JSON.stringify(a) === JSON.stringify([[7, 'NEW ZOMBIE: HARD HAT', 'Its hat takes the first hits'], [9, 'NEW ZOMBIE: PLANK', 'Its plank stops darts, not specials'], [12, 'NEW ZOMBIE: HOTHEAD', 'Hurt it and it charges'], [17, 'NEW ZOMBIE: BLINKER', 'Jumps ahead when first hit'], [13, null, null]]), a);
  await page.evaluate(() => { const bs = window.__bs; bs.run.note = null; bs.run.wave = 6; bs.startWave(); bs.zombies.length = 0; bs.run.spawnList.length = 0; for (const k of ['h', 'h']) bs.spawnZombie(k); bs.zombies.forEach((z, i) => { z.x = 250 + i * 60; }); bs.draw(); });
  await page.shot('z_intro_note', true);
  const one = (k, x) => page.evaluate(([k, x]) => { const bs = window.__bs; bs.zombies.length = 0; bs.run.spawnList.length = 0; bs.run.ammo = 0; bs.run.specials.length = 0; bs.spawnZombie(k); const z = bs.zombies[0]; z.x = x; z.sp = 0; return { hp: z.hp, arm: z.arm, shield: z.shield, gear0: z.gear0 }; }, [k, x]);
  const zs = () => page.evaluate(() => { const z = window.__bs.zombies[0]; return z ? { hp: z.hp, arm: z.arm, shield: z.shield, dead: z.dead, rage: z.rage, x: Math.round(z.x), blinked: z.blinked, pop: z.pop && z.pop.k, sp: z.sp } : null; });
  // HARD HAT
  a = await one('h', 260); await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 10, '#fff', true); }); b = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 20, '#ffcf40'); }); const b2 = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, z.arm + 7, '#fff', true); }); const b3 = await zs();
  check('HARD HAT: darts and specials alike wear the hat down first; when it is gone the rest of the hit reaches the zombie and the hat comes off', a.arm > 0 && b.arm === a.arm - 10 && b.hp === a.hp && b2.arm === a.arm - 30 && b2.hp === a.hp && b3.arm === 0 && b3.hp === a.hp - 7 && b3.pop === 'h', { a, b, b2, b3 });
  // PLANK
  a = await one('s', 260); await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 10, '#fff', true); }); b = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 15, '#ffcf40'); }); const p2 = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 500, '#fff', true); }); const p3 = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 9, '#fff', true); }); const p4 = await zs();
  check('PLANK: darts hit the plank and nothing behind it, a special goes round it, a dart that breaks it does not carry over, and the next dart hurts', a.shield > 0 && b.shield === a.shield - 10 && b.hp === a.hp && p2.shield === b.shield && p2.hp === a.hp - 15 && p3.shield === 0 && p3.hp === p2.hp && p3.pop === 's' && p4.hp === p2.hp - 9, { a, b, p2, p3, p4 });
  // HOTHEAD
  a = await one('a', 300); const sp0 = await page.evaluate(() => { const z = window.__bs.zombies[0]; z.sp = 11; return z.sp; });
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, Math.floor(z.maxHp * 0.4), '#fff', true); }); b = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, Math.ceil(z.maxHp * 0.15), '#fff', true); }); const h2 = await zs();
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 1, '#fff', true); }); const h3 = await zs();
  check('HOTHEAD: calm above half health, then it charges at 2.4 times its speed, once', b.rage === false && Math.abs(b.sp - sp0) < 1e-9 && h2.rage === true && Math.abs(h2.sp - sp0 * 2.4) < 1e-6 && Math.abs(h3.sp - h2.sp) < 1e-9, { sp0, b: b.sp, h2: h2.sp });
  await page.evaluate(() => { const bs = window.__bs; bs.zombies.length = 0; for (const k of ['h', 's', 'a', 'p', 'w']) bs.spawnZombie(k); bs.zombies.forEach((z, i) => { z.x = 120 + i * 58; z.sp = 0; z.row = 1; z.y = bs.zombies[0].y; }); const s = bs.zombies[1]; bs.damage(s, Math.round(s.shield * 0.6), '#fff', true); const h = bs.zombies[2]; bs.damage(h, Math.ceil(h.maxHp * 0.55), '#fff'); const hh = bs.zombies[0]; bs.damage(hh, 8, '#fff', true); });
  await page.steps(0.5); await page.shot('z_classes', true);
  // BLINKER
  a = await one('p', 320); await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 3, '#fff', true); }); await page.steps(0.1); b = await zs(); await page.steps(0.12); const k2 = await zs(); await page.shot('z_blink', true);
  await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 3, '#fff', true); }); await page.steps(0.4); const k3 = await zs();
  check('BLINKER: a moment after its first hit it jumps 85 ahead, and only once', b.x === 320 && k2.x === 235 && k3.x === 235 && k3.blinked === true, { b: b.x, k2: k2.x, k3: k3.x });
  a = await one('p', 150); const stop = await page.evaluate(() => { const bs = window.__bs, z = bs.zombies[0]; bs.damage(z, 3, '#fff', true); return bs.hero.x + 30 + z.h * 0.2; }); await page.steps(0.3); b = await zs();
  check('BLINKER close to the shooter: the jump stops short of the biting spot', b.x >= Math.floor(stop + 4) && b.x < 150, { x: b.x, stop });
  // pending darts count the hat and the plank
  a = await page.evaluate(() => { const bs = window.__bs; bs.zombies.length = 0; bs.spawnZombie('s'); const z = bs.zombies[0]; z.x = 300; z.sp = 0; z.pend = z.hp + 1; const t1 = bs.pickTarget(false) === z; z.pend = z.hp + z.shield + 1; const t2 = bs.pickTarget(false) === z; return { t1, t2 }; });
  check('darts already in flight count against plank and health together before the shooter looks elsewhere', a.t1 === true && a.t2 === false, a);
  // a full run through every class with the supers, to catch errors
  a = await page.evaluate(() => { const bs = window.__bs; bs.startRun(); const run = bs.run; let t = 0, seen = {};
    for (const w of [16]) { run.wave = w; bs.startWave(); }
    run.maxHp = run.hp = 1e9; run.ammo = 1e6;
    const sup = Object.keys(bs.SUPER); let si = 0, next = 2;
    while (t < 160 && bs.scr === 'play') { bs.step(1 / 60); t += 1 / 60; for (const z of bs.zombies) seen[z.k] = 1; if (bs.ph === 'draft') { if (run.phT > 0.4) bs.pickCard(0); continue; } if (t > next) { next = t + 2.5; run.supQ.push(sup[si++ % sup.length]); run.specials.push(1 + (si % 3)); } if (bs.ADS.busy) { bs.ADS.busy = false; bs.ADS.card = null; } }
    bs.draw(); return { seen: Object.keys(seen).sort().join(''), wave: run.wave, scr: bs.scr, supers: si }; });
  check('a long stretch of waves 17 on with every super and special fired: all eight kinds of zombie turn up and nothing breaks', 'ahpsbrwk'.split('').every(k => a.seen.indexOf(k) >= 0) && a.scr === 'play', a);
  await page.context().close();

  // ================= 3. fall speed and the build label
  page = await open();
  a = await page.evaluate(() => { const bs = window.__bs, o = []; for (const w of [1, 5, 10, 15, 20, 30]) { bs.run.wave = w; o.push(+bs.dropInterval().toFixed(3)); } bs.run.wave = 1; return o; });
  check('a shape takes 1.0 s a row in wave 1 and quickens every wave to 0.2 s from wave 20', JSON.stringify(a) === '[1,0.832,0.622,0.412,0.202,0.2]', a);
  await page.evaluate(() => { const bs = window.__bs; bs.setPaused ? bs.setPaused(true) : (bs.paused = true); bs.draw(); }); await page.shot('p_paused_build');
  a = await page.evaluate(() => window.__bs.BUILD);
  check('the build number is there to be shown', typeof a === 'number' && a >= 26, a);
  await page.context().close();

  console.log('console errors:', errs.length ? errs.slice(0, 6) : 'none');
  if (fails.length || errs.length) { console.log('FAILED: ' + fails.join(' | ')); process.exitCode = 1; } else console.log('ALL CHECKS PASSED');
  await browser.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
