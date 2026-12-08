// Essai complet de l'appli contre un faux ChatGPT local : storyboard puis 5 images automatiques.
// Lancement (Linux) : xvfb-run -a node test/manuel/e2e.js
const { _electron: electron } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path'); const os = require('os');
(async () => {
  const fake = path.join(__dirname, '..', 'fake');
  const srv = http.createServer((q, r) => { const u0 = q.url.split('?')[0]; const f = path.join(fake, u0 === '/' ? 'chat.html' : /^\/img-\d+\.png$/.test(u0) ? 'img.png' : u0); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8' }); const m = u0.match(/^\/img-(\d+)\.png$/); if (m) return r.end(Buffer.concat([fs.readFileSync(f), Buffer.from('distinct-' + m[1])])); fs.createReadStream(f).pipe(r); }).listen(0);
  const port = srv.address().port;
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-ud-')); const root = path.join(ud, 'partage');
  fs.writeFileSync(path.join(ud, 'reglages.json'), JSON.stringify({ root, pauseMin: 1, pauseMax: 2 }));
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', '..', 'node_modules', 'electron')), args: ['--no-sandbox', path.join(__dirname, '..', '..')], env: Object.assign({}, process.env, { BC_USERDATA: ud, BC_CHAT_URL: 'http://127.0.0.1:' + port + '/', BC_GROK_URL: 'about:blank', NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' }) });
  const w = await app.firstWindow();
  const errs = []; w.on('pageerror', e => errs.push(e.message)); if (process.env.LOGS) w.on('console', m => console.log('[page]', m.text().slice(0, 200))); w.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await w.setViewportSize({ width: 1500, height: 940 }).catch(() => {});
  await w.waitForTimeout(3500);
  await w.click('[data-act="newEp"]'); await w.waitForTimeout(500);
  await w.fill('#newTitle', 'Cookies géants'); await w.click('[data-kind="recette"]'); await w.waitForTimeout(800);
  console.log('épisode créé :', fs.readdirSync(root));
  await w.click('[data-act="toggleVo"]'); await w.waitForTimeout(400);
  // les propositions partent toutes seules (recette)
  await w.waitForSelector('.idea', { timeout: 120000 });
  console.log('propositions :', await w.$$eval('.idea', x => x.length), '· scènes de la 1re :', await w.$$eval('.idea >> nth=0 >> li', x => x.length).catch(() => '?'));
  await w.screenshot({ path: '/tmp/claude-0/e2e-ideas.png' });
  await w.click('[data-idea="1"]');
  await w.waitForSelector('.scene3d', { timeout: 120000 }).catch(async e => { await w.screenshot({ path: '/tmp/claude-0/e2e-fail.png' }); console.log('TOASTS', await w.evaluate(() => (document.querySelector('#toast')||{}).textContent)); throw e; });
  console.log('storyboard : ', await w.$$eval('.scene3d', x => x.length), 'scènes');
  await w.screenshot({ path: '/tmp/claude-0/e2e-sb.png' });
  await w.click('[data-act="hooks"]');
  await w.waitForSelector('[data-take]', { timeout: 90000 });
  await w.screenshot({ path: '/tmp/claude-0/e2e-hooks.png' });
  await w.click('[data-take="1"]'); await w.waitForTimeout(800);
  console.log('hook pris :', await w.$eval('[data-cf="image"][data-i="0"]', x => x.value.slice(0, 60)));
  console.log('module voix :', await w.evaluate(() => import('./vendor/kokoro.web.js').then(m => typeof m.KokoroTTS).catch(e => 'ERREUR ' + e.message)));
  await w.click('[data-act="validateSb"]'); await w.waitForTimeout(1000);
  const t0 = Date.now();
  for (;;) { const n = await w.$$eval('[data-keep]', x => x.length); if (n >= 5 || Date.now() - t0 > 200000) { console.log('images reçues :', n, 'en', Math.round((Date.now() - t0) / 1000), 's'); break; } await w.waitForTimeout(2000); }
  await w.screenshot({ path: '/tmp/claude-0/e2e-img.png' });
  await w.click('[data-keep]'); await w.waitForTimeout(1200);
  await w.fill('[data-imgfix="1"]', 'Coco sourit plus'); await w.click('[data-regen="1"]'); await w.waitForTimeout(2500);
  console.log('regen scène 2 : frame chargement =', await w.$$eval('.station', x => x[1] && x[1].querySelector('.frame.loading') ? 'oui' : 'non'));
  const epDir = path.join(root, fs.readdirSync(root).find(d => d.startsWith('Ep')));
  console.log('gardées :', fs.readdirSync(path.join(epDir, 'images')).filter(f => f.endsWith('.png')), '· à valider :', fs.readdirSync(path.join(epDir, 'images', 'a-valider')).length);
  const ep = JSON.parse(fs.readFileSync(path.join(epDir, 'episode.json'), 'utf8')); console.log('titre :', ep.title, '· clips :', ep.clips.length);
  console.log(errs.length ? 'ERREURS:\n' + errs.join('\n') : 'aucune erreur');
  await app.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
