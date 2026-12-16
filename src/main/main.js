// Basil et Coco Studio — appli Windows.
// ChatGPT et Grok s'ouvrent DANS l'appli (vos comptes habituels, connexion gardée) et sont pilotés
// par le moteur de TED Manager (gpt-auto.js). Aucune API payante.
'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, session, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { Store } = require('./store');
const { GptAutomation, PROVIDERS } = require('./gpt-auto');
const { GrokAutomation } = require('./grok-auto');
const P = require('../shared/prompts');
const montage = require('./montage');

const GPT_PARTITION = 'persist:chatgpt';
const GROK_PARTITION = 'persist:grok';
const ICON = path.join(__dirname, '..', '..', 'assets', 'icon.png');

let win = null;
let store = null;
const settingsFile = () => path.join(app.getPath('userData'), 'reglages.json');
let settings = {};
function loadSettings() {
  try { settings = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch (_) { settings = {}; }
  if (!settings.root) settings.root = path.join(app.getPath('documents'), 'Basil et Coco Studio');
  if (settings.compat === undefined) settings.compat = true; // mode compatibilité activé par défaut
  if (!settings.pauseMin) settings.pauseMin = 8;
  if (!settings.pauseMax) settings.pauseMax = 20;
}
function saveSettings() { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); }
const send = (ch, payload) => { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); };

// Tests automatiques : dossier de réglages à part
if (process.env.BC_USERDATA) app.setPath('userData', process.env.BC_USERDATA);
// Mode compatibilité (écrans noirs ou blancs sur certains PC) : coupe l'accélération graphique, avant le démarrage
try { let cp = true; try { cp = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')).compat !== false; } catch (_) {} if (cp) { app.disableHardwareAcceleration(); app.commandLine.appendSwitch('disable-gpu'); app.commandLine.appendSwitch('disable-gpu-compositing'); } } catch (_) {}
// Une seule instance de l'appli
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { try { if (!win || win.isDestroyed()) { if (app.isReady()) createWindow(); return; } if (win.isMinimized()) win.restore(); win.show(); win.focus(); } catch (_) {} });

// Fichiers du dossier partagé affichés dans l'interface : bcfile://…
protocol.registerSchemesAsPrivileged([{ scheme: 'bcfile', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true } }]);

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 940, minWidth: 1180, minHeight: 720,
    backgroundColor: '#0f1210', title: 'Basil et Coco Studio', icon: ICON, show: false,
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true }
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, input) => { if (input.key === 'F12') win.webContents.toggleDevTools(); });
  // Vues ChatGPT / Grok : aucune capacité Node, uniquement nos deux sessions
  win.webContents.on('will-attach-webview', (event, wp, params) => {
    delete wp.preload; wp.nodeIntegration = false; wp.contextIsolation = true;
    if (![GPT_PARTITION, GROK_PARTITION].includes(params.partition)) event.preventDefault();
  });
  win.webContents.on('did-attach-webview', (_e, wc) => {
    try { wc.setBackgroundThrottling(false); } catch (_) {}
    try { wc.setUserAgent(app.userAgentFallback); } catch (_) {}
    googleFriendly(wc);
    // Le panneau est étroit : on « dézoome » ChatGPT et Grok pour qu'ils gardent leur présentation ordinateur
    // (la présentation mobile change les boutons et cache des éléments derrière des voiles gris).
    const zoom = () => { try { wc.setZoomFactor(0.5); } catch (_) {} };
    wc.on('did-finish-load', zoom); wc.on('did-navigate', zoom); zoom();
    // Les fenêtres de connexion (Google, X, Apple) : même traitement
    wc.on('did-create-window', (w) => { try { w.webContents.setUserAgent(app.userAgentFallback); googleFriendly(w.webContents); } catch (_) {} });
    wc.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\/(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com|auth\.openai\.com|auth0\.openai\.com|chatgpt\.com|([a-z0-9-]+\.)?x\.ai|([a-z0-9-]+\.)?grok\.com|(www\.)?x\.com|twitter\.com)/.test(url)) {
        // Les fenêtres surgissantes d'un panneau s'affichent parfois en noir : on ouvre la connexion dans le panneau lui-même
        if (/^https:\/\/accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com/.test(url)) { setTimeout(() => { try { wc.loadURL(url); } catch (_) {} }, 0); return { action: 'deny' }; }
        return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true } };
      }
      if (/^https?:/.test(url)) wc.loadURL(url);
      return { action: 'deny' };
    });
  });
}

// ---------------------------------------------------------------- Connexion Google
// Google refuse « Se connecter avec Google » dans les applis (« Ce navigateur ou cette application ne sont peut-être
// pas sécurisés »). Sur les pages de connexion Google uniquement, on se présente comme Firefox, que Google accepte.
const FIREFOX_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const isGoogleLogin = (u) => /^https:\/\/accounts\.google\.[a-z.]+\//.test(u || '');
function googleFriendly(wc) {
  const sync = (u) => { try { wc.setUserAgent(isGoogleLogin(u) ? FIREFOX_UA : app.userAgentFallback); } catch (_) {} };
  wc.on('did-start-navigation', (_e, url, inPlace, isMain) => { if (isMain !== false) sync(url); });
  wc.on('will-redirect', (_e, url) => sync(url));
}
// Connexion dans une vraie fenêtre (même session que le panneau) : la connexion Google y passe mieux
// que dans le panneau intégré. À la fermeture, le panneau est rechargé et reste connecté.
function loginWindow(ai) {
  const partition = ai === 'grok' ? GROK_PARTITION : GPT_PARTITION;
  const url = ai === 'grok' ? 'https://accounts.x.ai/sign-in?redirect=grok-com' : 'https://chatgpt.com/auth/login';
  const w = new BrowserWindow({ width: 560, height: 780, parent: win, title: 'Connexion ' + (ai === 'grok' ? 'Grok' : 'ChatGPT'), autoHideMenuBar: true, icon: ICON,
    webPreferences: { partition, contextIsolation: true, sandbox: true } });
  const ua = (u) => /^https:\/\/accounts\.google\./.test(u || '') ? FIREFOX_UA : app.userAgentFallback;
  w.webContents.setUserAgent(ua(url));
  googleFriendly(w.webContents);
  w.webContents.setWindowOpenHandler(() => ({ action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 720, autoHideMenuBar: true, parent: w } }));
  w.webContents.on('did-create-window', (c) => { c.webContents.setUserAgent(app.userAgentFallback); googleFriendly(c.webContents); });
  // Connexion réussie (retour sur grok.com ou chatgpt.com) : on ferme la fenêtre tout seul
  w.webContents.on('did-navigate', (_e, u) => {
    if ((ai === 'grok' && /^https:\/\/grok\.com\/(?!sign)/.test(u)) || (ai === 'chatgpt' && /^https:\/\/chatgpt\.com\/($|\?|c\/|g\/)/.test(u))) setTimeout(() => { if (!w.isDestroyed()) w.close(); }, 1500);
  });
  w.on('closed', () => send('ai:login-closed', { ai }));
  w.loadURL(url);
  return true;
}

function googleHeaders(partition) {
  session.fromPartition(partition).webRequest.onBeforeSendHeaders({ urls: ['https://accounts.google.com/*', 'https://accounts.google.fr/*'] }, (d, cb) => {
    const h = Object.assign({}, d.requestHeaders); h['User-Agent'] = FIREFOX_UA;
    for (const k of Object.keys(h)) if (/^sec-ch-ua/i.test(k)) delete h[k];
    cb({ requestHeaders: h });
  });
}

// ---------------------------------------------------------------- Téléchargements Grok → bon clip
// Quand une vidéo est téléchargée depuis la page Grok, elle est rangée toute seule dans le clip « cible ».
let grokTarget = null; // { epId, i }
function watchGrokDownloads() {
  session.fromPartition(GROK_PARTITION).on('will-download', (_e, item) => {
    const name = item.getFilename() || 'clip.mp4';
    const tmp = path.join(app.getPath('temp'), 'bc-' + Date.now() + '-' + name.replace(/[^\w.-]/g, '_'));
    item.setSavePath(tmp);
    item.once('done', (_ev, state) => {
      if (state !== 'completed') return send('grok:download', { ok: false, error: 'Téléchargement interrompu' });
      if (!/\.(mp4|mov|webm)$/i.test(tmp)) return send('grok:download', { ok: false, error: 'Ce n\'est pas une vidéo : ' + name });
      const t = grokTarget; if (!t) return send('grok:download', { ok: false, error: 'Choisis d\'abord le clip à remplir', tmp });
      try { const ep = store.find(t.epId); const f = store.setClip(ep, t.i, tmp); send('grok:download', { ok: true, epId: t.epId, i: t.i, file: f }); }
      catch (e) { send('grok:download', { ok: false, error: e.message }); }
      finally { try { fs.unlinkSync(tmp); } catch (_) {} }
    });
  });
}

// ---------------------------------------------------------------- Téléchargements ChatGPT (montage) → dossier montage
let gptDownload = null; // { epId, resolve, reject, timer }
let imgCapture = null; // { url, resolve, reject, timer } : téléchargement d'une image générée par le navigateur lui-même
function watchGptDownloads() {
  session.fromPartition(GPT_PARTITION).on('will-download', (_e, item) => {
    if (imgCapture && (!imgCapture.url || item.getURL() === imgCapture.url || item.getURLChain().includes(imgCapture.url))) {
      const c = imgCapture; imgCapture = null; clearTimeout(c.timer);
      const tmp = path.join(app.getPath('temp'), 'bc-img-' + Date.now() + '.bin'); item.setSavePath(tmp);
      item.once('done', (_ev, state) => {
        if (state !== 'completed') return c.reject(new Error('téléchargement interrompu'));
        try { const buf = fs.readFileSync(tmp); fs.unlinkSync(tmp); c.resolve({ mime: item.getMimeType() || 'image/png', buffer: buf }); } catch (e) { c.reject(e); }
      });
      return;
    }
    const t = gptDownload; if (!t) return; // téléchargement normal : rien d'automatique
    const ep = store.find(t.epId); const name = item.getFilename() || 'montage.mp4';
    const dst = path.join(montCandDir(ep), store.dirName(ep) + ' ChatGPT ' + Date.now().toString(36) + (path.extname(name) || '.mp4'));
    item.setSavePath(dst);
    send('montage:step', { epId: t.epId, step: 'Téléchargement de la vidéo de ChatGPT…' });
    item.once('done', (_ev, state) => {
      gptDownload = null; clearTimeout(t.timer);
      if (state === 'completed') t.resolve({ file: dst }); else t.reject(new Error('Téléchargement interrompu'));
    });
  });
}
// Clique le lien de téléchargement de la dernière réponse de ChatGPT
const CLICK_LAST_LINK = `(() => {
  const msgs = [...document.querySelectorAll('[data-message-author-role="assistant"], [data-turn="assistant"]')];
  const last = msgs[msgs.length - 1]; if (!last) return 'aucune réponse';
  const links = [...last.querySelectorAll('a, button')].filter(a => /\.(mp4|mov)|t[ée]l[ée]charg|download/i.test((a.getAttribute('href') || '') + ' ' + (a.textContent || '')));
  const a = links[links.length - 1]; if (!a) return 'aucun lien';
  a.click(); return 'ok';
})()`;

// ---------------------------------------------------------------- ChatGPT automatique
let gpt = null;           // GptAutomation en cours
const montCandDir = (ep) => path.join(app.getPath('userData'), 'montages-a-valider', ep.id);
let grokAuto = null;      // GrokAutomation en cours
const textWaiters = new Map(); // id de commande → { resolve, reject }
function driverFor(wc, referer) {
  return {
    evaluate: (code) => wc.executeJavaScript(code, true),
    cdp: (m, p) => { if (!wc.debugger.isAttached()) wc.debugger.attach('1.3'); return wc.debugger.sendCommand(m, p); },
    navigate: (url) => wc.loadURL(url),
    fetchImage: async (src) => {
      // 1) requête directe avec ta session ChatGPT
      try {
        const r = await wc.session.fetch(src, { headers: { Referer: referer } });
        const mime = (r.headers.get('content-type') || '').split(';')[0];
        if (r.ok && /^image\//.test(mime)) { const buffer = Buffer.from(await r.arrayBuffer()); if (buffer.length > 1000) return { mime, buffer }; }
      } catch (_) {}
      // 2) comme un clic « Télécharger » : le navigateur récupère l'image lui-même
      return new Promise((resolve, reject) => {
        imgCapture = { url: src, resolve, reject, timer: setTimeout(() => { imgCapture = null; reject(new Error('image non récupérée')); }, 45000) };
        try { wc.downloadURL(src); } catch (e) { clearTimeout(imgCapture.timer); imgCapture = null; reject(e); }
      });
    },
    focus: () => { try { win.focus(); } catch (_) {} wc.focus(); }
  };
}
function gptWc(id) { const { webContents } = require('electron'); const wc = webContents.fromId(id); if (!wc) throw new Error('Ouvre le panneau ChatGPT de l\'appli (à droite).'); return wc; }

// Une même image ne doit jamais aller dans deux scènes : on compare le contenu avec les images des autres scènes
function dupScene(ep, i, buffer) {
  const crypto = require('crypto'); const h = (b) => crypto.createHash('sha1').update(b).digest('hex'); const me = h(buffer);
  for (let j = 0; j < (ep.clips || []).length; j++) {
    if (j === i) continue;
    const files = [store.kept(ep, j)].concat((store.candidates(ep, j) || []).filter(f => !/ancienne/.test(f)).slice(-1)).filter(Boolean);
    for (const f of files) { try { if (h(fs.readFileSync(f)) === me) return j; } catch (_) {} }
  }
  return -1;
}
function startGpt(wcId, queue, { startNewChat = true } = {}) {
  if (gpt && gpt.state.running && !gpt.state.stopped && gpt.enqueue(queue)) return { queued: true, commands: queue.length };
  const wc = gptWc(wcId);
  try { wc.setBackgroundThrottling(false); } catch (_) {}
  gpt = new GptAutomation({
    driver: driverFor(wc, PROVIDERS.chatgpt.referer), provider: 'chatgpt',
    timing: { pauseMin: 1500, pauseMax: 3000, idleMs: 120000, stableMs: 3000 },
    onProgress: (st) => send('gpt:progress', st),
    saveImage: async (slot, img) => {
      const ep = store.find(slot.epId); if (!ep) return;
      if (slot.i < 90) { const d = dupScene(ep, slot.i, img.buffer); if (d >= 0) throw new Error('cette image est celle de la scène ' + (d + 1) + ' : ignorée'); }
      const ext = img.mime.includes('png') ? '.png' : img.mime.includes('webp') ? '.webp' : '.jpg';
      const f = store.addCandidate(ep, slot.i, img.buffer, ext);
      // première image de l'épisode : on retient sa discussion ChatGPT, les suivantes y iront aussi
      try { const u = gptWc(wcId).getURL(); if (!ep.imgChatUrl && /chatgpt\.com\/(c|g\/[^/]+\/c)\//.test(u)) store.save({ id: ep.id, imgChatUrl: u }); } catch (_) {}
      send('images:new', { epId: ep.id, i: slot.i, file: f });
    },
    onText: (c, text, diag) => {
      const w = textWaiters.get(c.id); if (!w) return;
      textWaiters.delete(c.id);
      if (text) w.resolve(text); else w.reject(new Error('Réponse de ChatGPT non lue' + (diag ? ' (' + diag + ')' : '')));
    }
  });
  gpt.run(queue, { startNewChat, newChatUrl: process.env.BC_CHAT_URL || settings.chatUrl || 'https://chatgpt.com/' }).then(rep => {
    send('gpt:done', rep);
    for (const [id, w] of textWaiters) { if (queue.some(c => c.id === id)) { textWaiters.delete(id); w.reject(new Error('Pas de réponse (' + ((rep.failed.find(f => f.id === id) || {}).error || 'arrêté') + ')')); } }
  }).catch(e => send('gpt:done', { error: e.message }));
  return { queued: false, commands: queue.length };
}

/** Envoie un prompt texte à ChatGPT (nouvelle discussion) et renvoie la réponse écrite. */
function askChatGPT(wcId, prompt, label, kind, n, chatUrl) {
  const id = 'txt-' + Date.now().toString(36);
  return new Promise((resolve, reject) => {
    textWaiters.set(id, { resolve, reject });
    try { startGpt(wcId, [{ id, label: label || 'Storyboard', files: [], prompt, slots: [], expectText: true, newChat: true, chatUrl: chatUrl || '', accept: (t) => kind ? P.complete(kind, t, n) : (() => { try { P.parseJson(t); return true; } catch (_) { return false; } })() }], { startNewChat: true }); }
    catch (e) { textWaiters.delete(id); reject(e); }
  });
}

/** File d'images : une commande par clip (références + prompt), l'image arrive « à valider ». */
function imageQueue(ep, indexes, { again = false, fix = '' } = {}) {
  return indexes.map(i => ({
    id: 'img-' + ep.id + '-' + i + '-' + Date.now().toString(36),
    label: 'Clip ' + (i + 1) + ' · ' + ((ep.clips[i] || {}).title || ''),
    files: [], prompt: '',
    // préparé au moment de l'envoi : l'image du clip précédent, gardée entre-temps, sert de référence
    chatUrl: ep.imgChatUrl || '',
    prepare: async () => {
      const cur = store.find(ep.id) || ep; const r = store.refsFor(cur, i);
      const head = fix ? 'NOUVELLE DEMANDE — refais cette image en corrigeant ceci : ' + fix + '\n\n' : again ? 'NOUVELLE DEMANDE — refais cette image, différente de la précédente, en respectant parfaitement la description.\n\n' : '';
      return { files: r.files, prompt: head + P.imagePrompt(cur, i, r.labels) };
    },
    slots: [{ epId: ep.id, i }], expectText: false, noFollowUp: true
  }));
}

// Couverture : même mécanique que les images, dans l'emplacement 99
function coverQueue(ep, { again = false, fix = '' } = {}) {
  return [{
    id: 'img-' + ep.id + '-99-' + Date.now().toString(36), label: 'Couverture · ' + (ep.title || ''), files: [], prompt: '', chatUrl: '', newChat: true,
    prepare: async () => {
      const cur = store.find(ep.id) || ep; const r = store.refsFor(cur, 99); const hook = store.kept(cur, cur.kind === 'recette' ? Math.max(0, (cur.clips || []).length - 1) : 0);
      if (hook) { r.files.push(hook); r.labels.push('une image de la vidéo'); }
      const head = fix ? 'NOUVELLE DEMANDE — refais la couverture en corrigeant ceci : ' + fix + '\n\n' : again ? 'NOUVELLE DEMANDE — refais cette couverture, différente de la précédente.\n\n' : '';
      return { files: r.files, prompt: head + P.coverPrompt(cur, r.labels, (cur.pub && cur.pub.cover) || '') };
    },
    slots: [{ epId: ep.id, i: 99 }], expectText: false, noFollowUp: true
  }];
}

// ---------------------------------------------------------------- IPC
function handle(ch, fn) { ipcMain.handle(ch, async (_e, ...a) => { try { return { ok: true, data: await fn(...a) }; } catch (e) { return { ok: false, error: e.message || String(e) }; } }); }

function registerIpc() {
  handle('app:info', () => ({ version: app.getVersion(), root: settings.root, rootOk: (() => { try { return fs.existsSync(settings.root); } catch (_) { return false; } })(), settings, chatUrl: process.env.BC_CHAT_URL || settings.chatUrl || 'https://chatgpt.com/', grokUrl: process.env.BC_GROK_URL || 'https://grok.com/imagine' }));
  handle('settings:set', (patch) => { Object.assign(settings, patch || {}); saveSettings(); if (patch && patch.root) store.setRoot(settings.root); return settings; });
  handle('app:compat', (on) => { settings.compat = !!on; saveSettings(); setTimeout(() => { app.relaunch(); app.exit(0); }, 400); return true; });
  handle('root:retry', () => { store.setRoot(settings.root); try { for (const e of store.list()) store.writePublication(e); } catch (_) {} try { return fs.existsSync(settings.root); } catch (_) { return false; } });
  handle('settings:pickRoot', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Dossier partagé de Basil et Coco Studio', properties: ['openDirectory', 'createDirectory'], defaultPath: settings.root });
    if (r.canceled || !r.filePaths[0]) return null;
    settings.root = r.filePaths[0]; saveSettings(); store.setRoot(settings.root); return settings.root;
  });
  handle('shell:open', (p) => shell.openPath(p));
  handle('shell:show', (p) => shell.showItemInFolder(p));

  handle('ep:list', () => store.list());
  handle('ep:create', (d) => store.create(d));
  handle('ep:save', (p) => store.save(p));
  handle('ep:remove', (id) => store.remove(id));

  handle('ep:media', (id) => {
    const ep = store.find(id); if (!ep) throw new Error('Épisode introuvable');
    const n = Math.max((ep.clips || []).length, P.nClips(ep));
    const out = [];
    for (let i = 0; i < n; i++) out.push({ kept: store.kept(ep, i), candidates: store.candidates(ep, i), clip: store.clip(ep, i), clipCands: store.clipCandidates(ep, i), vo: store.vo(ep, i) });
    const mdir = path.join(ep._dir, 'montage');
    const montages = fs.existsSync(mdir) ? fs.readdirSync(mdir).filter(f => /\.mp4$/i.test(f)).map(f => path.join(mdir, f)) : [];
    const cdir = montCandDir(ep);
    const cands = fs.existsSync(cdir) ? fs.readdirSync(cdir).filter(f => /\.mp4$/i.test(f)).sort().map(f => path.join(cdir, f)) : [];
    return { cover: { kept: store.kept(ep, 99), candidates: store.candidates(ep, 99) }, clips: out, montages, montageCand: cands.slice(-1)[0] || null, dir: ep._dir };
  });

  // Storyboard : écrit, réécrit ou relu par ChatGPT
  handle('sb:prompt', (ep, kind, i, instr) => kind === 'clip' ? P.clipRewritePrompt(ep, i, instr) : kind === 'review' ? P.reviewPrompt(ep) : P.storyboardPrompt(ep, { fix: instr }));
  handle('sb:ask', async (wcId, prompt, label, kind, n, chatUrl) => askChatGPT(wcId, prompt, label, kind, n, chatUrl));
  // Adresse de la discussion ChatGPT ouverte (pour garder une seule discussion par épisode)
  handle('gpt:url', (wcId) => { const u = gptWc(wcId).getURL(); return /chatgpt\.com\/(c|g\/[^/]+\/c)\//.test(u) ? u : ''; });

  // Images
  handle('img:generate', (wcId, epId, indexes, again, fix) => { const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable'); return startGpt(wcId, imageQueue(ep, indexes, { again, fix: String(fix || '').slice(0, 400) }), { startNewChat: !(gpt && gpt.state.running) }); });
  handle('cover:generate', (wcId, epId, again, fix) => { const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable'); return startGpt(wcId, coverQueue(ep, { again, fix: String(fix || '').slice(0, 400) }), { startNewChat: true }); });
  // Récupère TOUTES les images générées visibles dans la discussion ChatGPT et les range, dans l'ordre, dans les scènes qui n'ont pas d'image
  handle('img:recover', async (wcId, epId) => {
    const wc = gptWc(wcId); const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    const list = await wc.executeJavaScript(`(() => {
      const root = document.querySelector('main') || document.body; const seen = new Set();
      return [...root.querySelectorAll('img')].filter(i => {
        const w = Math.max(i.naturalWidth || 0, i.getBoundingClientRect().width || 0);
        if (w < 200 || !i.complete || !i.naturalWidth) return false;
        if (i.closest('form, nav, header, [data-message-author-role="user"], [data-message-role="user"]')) return false;
        const bl = String(getComputedStyle(i).filter || '').match(/blur[(]([0-9.]+)/); if (bl && Number(bl[1]) > 0.5) return false;
        const src = i.currentSrc || i.src || ''; if (!src || /avatar|icon|logo|profil/i.test((i.alt || '') + src)) return false;
        if (/^(blob:|data:)/.test(src) && !/g[ée]n[ée]r/i.test(i.alt || '')) return false;
        let k = src; try { const u = new URL(src, location.href); const keep = []; u.searchParams.forEach((v, kk) => { if (!/^(sig|signature|ts|se|sp|sv|sr|st|sks|skt|ske|skoid|sktid|skv|expires|token|rscd|rsct|rscc|rscl|rsce|x-amz-[a-z-]+)$/i.test(kk)) keep.push(kk + '=' + v); }); keep.sort(); k = u.origin + u.pathname + (keep.length ? '?' + keep.join('&') : ''); } catch (_) {}
        if (seen.has(k)) return false; seen.add(k); return true;
      }).map(i => i.currentSrc || i.src);
    })()`);
    const N = (ep.clips || []).length; const L = list || [];
    if (!L.length) throw new Error('Aucune image terminée dans la page ChatGPT');
    const drv = driverFor(wc, PROVIDERS.chatgpt.referer); let n = 0;
    for (let i = 0; i < N; i++) {
      const cur = store.find(epId) || ep;
      if (store.kept(cur, i) || (store.candidates(cur, i) || []).length) continue;
      const src = L.length >= N ? L[L.length - N + i] : L[i]; if (!src) continue;
      try {
        let img = null; if (/^https?:/i.test(src)) img = await drv.fetchImage(src).catch(() => null);
        if (!img) { const data = await wc.executeJavaScript(`(async () => { const r = await fetch(${JSON.stringify(src)}, { credentials: 'include' }); const b = await r.blob(); return await new Promise(res => { const f = new FileReader(); f.onload = () => res({ type: b.type, url: f.result }); f.readAsDataURL(b); }); })()`); const m = String(data && data.url || '').match(/^data:([^;]+);base64,(.+)$/); if (m) img = { mime: m[1], buffer: Buffer.from(m[2], 'base64') }; }
        if (!img || img.buffer.length < 5000) continue;
        if (dupScene(cur, i, img.buffer) >= 0) continue;
        const ext = img.mime.includes('png') ? '.png' : img.mime.includes('webp') ? '.webp' : '.jpg';
        const f = store.addCandidate(cur, i, img.buffer, ext); send('images:new', { epId, i, file: f }); n++;
      } catch (_) {}
    }
    return { found: L.length, saved: n };
  });
  // Secours : prend la dernière image affichée dans ChatGPT et la met en prévisualisation de la scène
  handle('img:grab', async (wcId, epId, i) => {
    const wc = gptWc(wcId); const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    const list = await wc.executeJavaScript(`(() => {
      const root = document.querySelector('main') || document.body;
      return [...root.querySelectorAll('img')].filter(i => {
        const w = Math.max(i.naturalWidth || 0, i.getBoundingClientRect().width || 0);
        if (w < 200 || !i.complete || !i.naturalWidth) return false;
        if (i.closest('form, nav, header, [data-message-author-role="user"], [data-message-role="user"]')) return false;
        const bl = String(getComputedStyle(i).filter || '').match(/blur[(]([0-9.]+)/); if (bl && Number(bl[1]) > 0.5) return false;
        return !/avatar|icon|logo|profil/i.test((i.alt || '') + (i.currentSrc || i.src));
      }).map(i => i.currentSrc || i.src);
    })()`);
    if (!list || !list.length) throw new Error('Aucune image terminée dans la page ChatGPT');
    const src = list[list.length - 1];
    const drv = driverFor(wc, PROVIDERS.chatgpt.referer);
    let img = null;
    if (/^https?:/i.test(src)) img = await drv.fetchImage(src).catch(() => null);
    if (!img) {
      const data = await wc.executeJavaScript(`(async () => { const r = await fetch(${JSON.stringify(src)}, { credentials: 'include' }); const b = await r.blob(); return await new Promise(res => { const f = new FileReader(); f.onload = () => res({ type: b.type, url: f.result }); f.readAsDataURL(b); }); })()`);
      const m = String(data && data.url || '').match(/^data:([^;]+);base64,(.+)$/); if (!m) throw new Error('Image non récupérée');
      img = { mime: m[1], buffer: Buffer.from(m[2], 'base64') };
    }
    if (gpt && gpt._markSeen) gpt._markSeen(src);
    // la commande de cette scène attendait encore : on passe directement à la suivante
    if (gpt && gpt.state.running && gpt.skipCurrent) { const cur = (gpt._queue || [])[gpt.state.index]; if (cur && cur.id && cur.id.indexOf('img-' + epId + '-' + i + '-') === 0) gpt.skipCurrent(); }
    const ext = img.mime.includes('png') ? '.png' : img.mime.includes('webp') ? '.webp' : '.jpg';
    const f = store.addCandidate(ep, i, img.buffer, ext); send('images:new', { epId, i, file: f }); return f;
  });
  // ---- Grok Imagine automatique : une vidéo après l'autre, chacune arrive « à valider »
  handle('video:generate', (wcId, epId, indexes, fix) => {
    const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    const items = indexes.map(i => {
      const cur = store.find(epId) || ep; const img = store.kept(cur, i);
      if (!img) throw new Error('La scène ' + (i + 1) + ' n\'a pas d\'image gardée : valide d\'abord les images.');
      const f = String(fix || '').trim().slice(0, 400);
      return { id: 'vid-' + epId + '-' + i + '-' + Date.now().toString(36), i, epId, label: 'Clip ' + (i + 1), image: img,
        prompt: P.grokPrompt(cur, i) + (f ? ' CORRECTION À APPLIQUER : ' + f : ''), refs: ['@Décor', '@Coco', '@Basil'] };
    });
    if (grokAuto && grokAuto.state.running && !grokAuto.state.stopped && grokAuto.enqueue(items)) return { queued: true };
    const wc = gptWc(wcId); try { wc.setBackgroundThrottling(false); } catch (_) {}
    // le panneau Grok a planté (page grise) : on le recharge pour que la série continue
    if (!wc._bcCrash) { wc._bcCrash = true; wc.on('render-process-gone', () => { try { wc.reload(); } catch (_) {} }); wc.on('unresponsive', () => { try { wc.reload(); } catch (_) {} }); }
    const drv = driverFor(wc, 'https://grok.com/');
    drv.fetchVideo = async (src) => {
      const r = await wc.session.fetch(src, { headers: { Referer: 'https://grok.com/' } });
      if (!r.ok) throw new Error('téléchargement refusé (' + r.status + ')');
      const buffer = Buffer.from(await r.arrayBuffer()); if (buffer.length < 20000) throw new Error('vidéo vide'); return buffer;
    };
    grokAuto = new GrokAutomation({ driver: drv, onProgress: (st) => send('video:progress', st),
      saveVideo: async (c, buf) => { const e2 = store.find(c.epId); const f = store.addClipCandidate(e2, c.i, buf); send('video:new', { epId: c.epId, i: c.i, file: f }); } });
    grokAuto.run(items).then(rep => send('video:done', rep)).catch(e => send('video:done', { error: e.message }));
    return { queued: false };
  });
  // Secours : prend la vidéo actuellement affichée dans le panneau Grok et la range comme proposition de la scène i
  handle('video:grab', async (wcId, epId, i) => {
    const wc = gptWc(wcId); const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    const u = await wc.executeJavaScript(`(() => { const v = [...document.querySelectorAll('video')].map(x => ({ u: x.currentSrc || x.src || '', w: x.videoWidth || 0, d: x.duration || 0, vis: x.getBoundingClientRect().height })).filter(x => /^https?:/.test(x.u)); v.sort((a, b) => (b.w > 0) - (a.w > 0) || b.vis - a.vis); return v[0] ? v[0].u : ''; })()`);
    if (!u) throw new Error('Aucune vidéo affichée dans le panneau Grok : ouvre la vidéo terminée dans Grok, puis réessaie');
    const buf = await driverFor(wc, 'https://grok.com/').fetchVideo(u);
    if (!buf || buf.length < 20000) throw new Error('La vidéo trouvée est vide ou incomplète');
    const f = store.addClipCandidate(ep, i, buf); send('video:new', { epId, i, file: f }); return f;
  });
  handle('video:stop', () => grokAuto && grokAuto.stop());
  handle('video:keep', (epId, i, file) => { const ep = store.find(epId); return store.keepClip(ep, i, file); });
  handle('img:keep', (epId, i, file) => { const ep = store.find(epId); const r = store.keep(ep, i, file); if (i === 99) { try { store.writePublication(ep); } catch (_) {} } return r; });
  handle('img:discard', (file) => store.discard(file));
  handle('img:import', async (epId, i) => {
    const r = await dialog.showOpenDialog(win, { title: 'Image du clip ' + (i + 1), filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const ep = store.find(epId); return store.addCandidate(ep, i, fs.readFileSync(r.filePaths[0]), path.extname(r.filePaths[0]));
  });
  handle('gpt:pause', () => gpt && gpt.pause());
  handle('gpt:resume', () => gpt && gpt.resume());
  handle('gpt:stop', () => gpt && gpt.stop());
  handle('gpt:cancel', (id) => gpt && gpt.cancel(id));

  handle('ai:login', (ai) => loginWindow(ai));
  // Dictée : ouvre la saisie vocale de Windows (Windows + H) dans le champ sélectionné. Gratuit, en français.
  handle('dictate', () => new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return reject(new Error('Dictée disponible sous Windows'));
    const ps1 = path.join(app.getPath('temp'), 'bc-dictee.ps1');
    fs.writeFileSync(ps1, [
      '$sig = @"',
      '[DllImport("user32.dll")] public static extern void keybd_event(byte b, byte s, uint f, UIntPtr e);',
      '"@',
      '$k = Add-Type -MemberDefinition $sig -Name K -Namespace BC -PassThru',
      '$k::keybd_event(0x5B, 0, 0, [UIntPtr]::Zero)',
      '$k::keybd_event(0x48, 0, 0, [UIntPtr]::Zero)',
      'Start-Sleep -Milliseconds 60',
      '$k::keybd_event(0x48, 0, 2, [UIntPtr]::Zero)',
      '$k::keybd_event(0x5B, 0, 2, [UIntPtr]::Zero)'
    ].join('\r\n'));
    require('child_process').execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1], { windowsHide: true }, (e) => e ? reject(e) : resolve(true));
  }));
  // Secours : lit la dernière réponse de ChatGPT affichée dans le panneau
  // Lit la réponse de ChatGPT quelle que soit son interface : on prend le texte de toute la page
  // à partir du DERNIER repère de format (« === PROPOSITION 1 », « TITRE : », « === SCÈNE 1 », « === HOOK 1 »)
  handle('gpt:lastText', (wcId) => gptWc(wcId).executeJavaScript(`(() => {
    const full = (document.body.innerText || '').replace(/\\r/g, '');
    const m = [...document.querySelectorAll('[data-message-author-role="assistant"], [data-turn="assistant"], .agent-turn, [data-message-role="assistant"]')];
    const last = m.length ? m[m.length - 1].innerText : '';
    return JSON.stringify({ full: full.slice(-80000), last });
  })()`, true).then(j => { try { return JSON.parse(j); } catch (_) { return { full: '', last: '' }; } }));

  // Grok
  handle('grok:target', (t) => { grokTarget = t; return t; });
  handle('clip:import', async (epId, i, file) => {
    let src = file;
    if (!src) {
      const r = await dialog.showOpenDialog(win, { title: 'Clip ' + (i + 1), filters: [{ name: 'Vidéos', extensions: ['mp4', 'mov', 'webm'] }], properties: ['openFile'] });
      if (r.canceled || !r.filePaths[0]) return null; src = r.filePaths[0];
    }
    const ep = store.find(epId); return store.setClip(ep, i, src);
  });
  handle('clip:remove', (file) => store.discard(file));

  // Montage
  handle('montage:music', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Musique du montage', filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg'] }], properties: ['openFile'] });
    return r.canceled ? null : r.filePaths[0];
  });
  handle('montage:run', async (epId, opts) => {
    const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    const clips = []; const n = (ep.clips || []).length;
    for (let i = 0; i < n; i++) { const c = store.clip(ep, i); if (!c) throw new Error('Il manque le clip ' + (i + 1)); clips.push(c); }
    const cd0 = montCandDir(ep); if (fs.existsSync(cd0)) for (const f of fs.readdirSync(cd0)) { try { fs.unlinkSync(path.join(cd0, f)); } catch (_) {} } // un montage non validé est supprimé quand on en refait un
    const out = path.join(cd0, store.dirName(ep) + ' ' + Date.now().toString(36) + '.mp4');
    const voices = ep.voiceOver ? clips.map((_, i) => ({ file: store.vo(ep, i), start: i * P.CLIP_SEC + 0.25 })).filter(v => v.file) : [];
    if (ep.voiceOver && voices.length < clips.length) throw new Error('Il manque la voix off de ' + (clips.length - voices.length) + ' clip(s) : génère-les dans Montage → Voix off.');
    return montage.assemble({ clips, out, voices, music: opts && opts.music, musicVolume: (opts && opts.musicVolume) || (opts && opts.volume) || 0.35, clipVolume: opts && opts.clipVolume != null ? opts.clipVolume : undefined, voiceVolume: (opts && opts.voiceVolume) || 1.6, onStep: (s) => send('montage:step', { epId, step: s }) });
  });

  // Montage fait par ChatGPT : clips joints + consignes → lien de téléchargement récupéré tout seul
  handle('montage:chatgpt', async (wcId, epId, opts) => {
    const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    const clips = []; const n = (ep.clips || []).length;
    for (let i = 0; i < n; i++) { const c = store.clip(ep, i); if (!c) throw new Error('Il manque le clip ' + (i + 1)); clips.push(c); }
    const vos = ep.voiceOver ? clips.map((_, i) => store.vo(ep, i)).filter(Boolean) : [];
    const files = clips.concat(opts && opts.music ? [opts.music] : []).concat(vos);
    { const cd0 = montCandDir(ep); if (fs.existsSync(cd0)) for (const f of fs.readdirSync(cd0)) { try { fs.unlinkSync(path.join(cd0, f)); } catch (_) {} } }
    send('montage:step', { epId, step: 'Envoi des ' + n + ' clips à ChatGPT…' });
    const id = 'mtg-' + Date.now().toString(36);
    const text = await new Promise((resolve, reject) => {
      textWaiters.set(id, { resolve, reject });
      try { startGpt(wcId, [{ id, label: 'Montage · ' + (ep.title || ''), files, prompt: P.montagePrompt(ep, n, { music: !!(opts && opts.music), fix: String((opts && opts.fix) || '').slice(0, 500), voices: vos.length ? clips.map((_, i) => store.vo(ep, i) ? i : -1).filter(i => i >= 0) : [] }), slots: [], expectText: true, newChat: true }], { startNewChat: true }); }
      catch (e) { textWaiters.delete(id); reject(e); }
    });
    send('montage:step', { epId, step: 'ChatGPT a répondu, récupération du fichier…' });
    const got = new Promise((resolve, reject) => { gptDownload = { epId, resolve, reject, timer: setTimeout(() => { gptDownload = null; reject(new Error('ChatGPT n\'a pas donné de fichier téléchargeable (regarde sa réponse dans le panneau ChatGPT)')); }, 180000) }; });
    const r = await gptWc(wcId).executeJavaScript(CLICK_LAST_LINK, true).catch(e => e.message);
    if (r !== 'ok') { const t = gptDownload; gptDownload = null; if (t) clearTimeout(t.timer); throw new Error('Pas de lien de téléchargement dans la réponse de ChatGPT (' + r + ')'); }
    const res = await got;
    return Object.assign(res, await montage.probe(res.file).catch(() => ({})), { text: String(text).slice(0, 400) });
  });

  // Validation du montage : seul un montage validé est rangé dans le dossier partagé (Drive)
  handle('montage:keep', (epId, file) => {
    const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable');
    if (!path.resolve(file).startsWith(path.resolve(montCandDir(ep)))) throw new Error('Fichier non reconnu');
    const dir = path.join(ep._dir, 'montage'); fs.mkdirSync(dir, { recursive: true });
    const base = path.join(dir, store.dirName(ep)); let dst = base + '.mp4';
    if (fs.existsSync(dst)) fs.renameSync(dst, base + ' (ancien ' + Date.now().toString(36) + ').mp4');
    fs.copyFileSync(file, dst);
    try { store.writePublication(ep); } catch (_) {}
    for (const f of fs.readdirSync(montCandDir(ep))) { try { fs.unlinkSync(path.join(montCandDir(ep), f)); } catch (_) {} }
    return dst;
  });
  handle('montage:discard', (epId) => { const ep = store.find(epId); if (!ep) return false; const d = montCandDir(ep); if (fs.existsSync(d)) for (const f of fs.readdirSync(d)) { try { fs.unlinkSync(path.join(d, f)); } catch (_) {} } return true; });

  // Voix off
  // Voix faite ailleurs (ElevenLabs…) : importer un fichier pour un clip
  handle('vo:import', async (epId, i) => {
    const r = await dialog.showOpenDialog(win, { title: 'Voix off du clip ' + (i + 1), filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'm4a', 'aac', 'ogg'] }], properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const ep = store.find(epId); const out = store.voPath(ep, i); fs.mkdirSync(path.dirname(out), { recursive: true });
    await montage.toWav(r.filePaths[0], out); return out;
  });
  handle('vo:save', (epId, i, data) => { const ep = store.find(epId); if (!ep) throw new Error('Épisode introuvable'); return store.setVo(ep, i, Buffer.from(data)); });
  handle('studio:get', () => store.studio());
  handle('studio:set', (patch) => store.setStudio(patch));

  // Bibliothèque
  handle('lib:list', () => store.library());
  handle('lib:add', async (kind) => {
    const r = await dialog.showOpenDialog(win, { title: kind === 'decors' ? 'Ajouter un décor' : 'Ajouter un personnage', filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile', 'multiSelections'] });
    if (r.canceled) return [];
    return r.filePaths.map(f => store.addLibrary(kind, f));
  });
  handle('lib:remove', (file) => store.removeLibrary(file));
}

// Rafraîchit l'interface quand ton pote modifie quelque chose (dossier partagé synchronisé par Drive)
let lastSig = '';
function pollShared() {
  setInterval(() => {
    try {
      const mt = (d) => { try { return fs.statSync(d).mtimeMs; } catch (_) { return 0; } };
      const sig = store.list().map(e => e.id + e.updatedAt + ['images', 'images/a-valider', 'clips', 'voix', 'montage'].map(d => mt(path.join(e._dir, d))).join(',')).join('|');
      if (lastSig && sig !== lastSig) send('shared:changed', {});
      lastSig = sig;
    } catch (_) {}
  }, 5000);
}

// Mises à jour : téléchargées en arrière-plan, puis installées EN SILENCE (aucune fenêtre d'installateur)
// et l'appli redémarre toute seule.
let lastUpdate = null;
// Filet de sécurité : un petit script indépendant attend la fin de l'installateur, puis relance l'appli si elle n'est pas déjà revenue.
function relaunchHelper() {
  if (process.platform !== 'win32') return;
  try {
    const exe = process.execPath.replace(/'/g, "''");
    const ps = [
      "$exe='" + exe + "'",
      "Start-Sleep -Seconds 6",
      "for($i=0;$i -lt 60;$i++){ if(-not (Get-Process | Where-Object { $_.Name -like 'Basil-et-Coco*Setup*' })){ break }; Start-Sleep -Seconds 2 }",
      "Start-Sleep -Seconds 4",
      "if(-not (Get-Process -Name 'Basil et Coco Studio' -ErrorAction SilentlyContinue)){ Start-Process -FilePath $exe }"
    ].join('\r\n');
    const f = path.join(app.getPath('temp'), 'bc-relance.ps1'); fs.writeFileSync(f, '﻿' + ps);
    require('child_process').spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', f], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch (_) {}
}
function setupUpdater() {
  ipcMain.handle('update:state', () => lastUpdate);
  if (!app.isPackaged) { ipcMain.handle('update:install', () => null); ipcMain.handle('update:check', () => ({ dev: true })); return; }
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    const tell = (u) => { lastUpdate = u; send('update', u); };
    autoUpdater.on('update-available', (i) => tell({ state: 'download', version: i.version }));
    autoUpdater.on('download-progress', (p) => { if (lastUpdate && lastUpdate.state === 'download') tell({ state: 'download', version: lastUpdate.version, pct: Math.round(p.percent || 0) }); });
    autoUpdater.on('update-downloaded', (i) => tell({ state: 'ready', version: i.version }));
    autoUpdater.on('error', () => {});
    // true, true = installation silencieuse + relance automatique de l'appli
    // Comme TED : on range tout (ChatGPT/Grok détachés, fenêtres fermées), installation SILENCIEUSE,
    // relance automatique ; filet de sécurité : si l'appli est encore là après 15 s, on la ferme de force
    // pour que l'installateur puisse finir et relancer la nouvelle version.
    ipcMain.handle('update:install', () => {
      if (!lastUpdate || lastUpdate.state !== 'ready') return false;
      tell({ state: 'installing', version: lastUpdate.version });
      setTimeout(() => {
        try {
          const { webContents } = require('electron');
          for (const wc of webContents.getAllWebContents()) { try { if (wc.debugger.isAttached()) wc.debugger.detach(); } catch (_) {} }
          if (gpt) try { gpt.stop(); } catch (_) {}
          app.removeAllListeners('window-all-closed');
          for (const w of BrowserWindow.getAllWindows()) { try { w.removeAllListeners('close'); w.destroy(); } catch (_) {} }
        } catch (_) {}
        relaunchHelper();
        try { autoUpdater.quitAndInstall(true, true); } catch (e) { tell({ state: 'error', error: e.message }); return; }
        setTimeout(() => { try { app.exit(0); } catch (_) {} }, 6000);
      }, 500);
      return true;
    });
    ipcMain.handle('update:check', () => autoUpdater.checkForUpdates().then(r => ({ version: r && r.updateInfo && r.updateInfo.version })).catch(e => ({ error: e.message })));
    autoUpdater.checkForUpdates().catch(() => {});
    setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 30 * 60 * 1000);
  } catch (_) {}
}

app.whenReady().then(() => {
  // Navigateur Chrome standard partout (Grok, Google et X refusent parfois la connexion depuis une « appli »)
  app.userAgentFallback = app.userAgentFallback.replace(/\s(Electron|basil-coco-studio|Basil et Coco Studio)\/\S+/gi, '');
  loadSettings();
  store = new Store(settings.root); store.localDir = path.join(app.getPath('userData'), 'local');
  // Au démarrage : met à jour le fichier PUBLICATION et la couverture de tous les épisodes déjà faits
  setTimeout(() => { try { for (const e of store.list()) { try { store.writePublication(e); } catch (_) {} } } catch (_) {} }, 4000);
  protocol.handle('bcfile', (req) => {
    const u = new URL(req.url); const p = decodeURIComponent(u.searchParams.get('p') || '');
    if (!p || !(path.resolve(p).startsWith(path.resolve(settings.root)) || path.resolve(p).startsWith(path.resolve(path.join(app.getPath('userData'), 'montages-a-valider'))))) return new Response('interdit', { status: 403 });
    // Les vidéos ont besoin des requêtes « Range » (lecture, avance, pause) : on les gère nous-mêmes
    try {
      const st = fs.statSync(p); const size = st.size; const ext = path.extname(p).toLowerCase();
      const mime = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }[ext] || 'application/octet-stream';
      const range = req.headers.get('range'); const m = range && /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        let start = m[1] ? parseInt(m[1], 10) : 0; let end = m[2] ? parseInt(m[2], 10) : size - 1;
        if (!m[1] && m[2]) { start = Math.max(0, size - parseInt(m[2], 10)); end = size - 1; }
        end = Math.min(end, size - 1); if (start > end) return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
        const stream = fs.createReadStream(p, { start, end });
        return new Response(require('stream').Readable.toWeb(stream), { status: 206, headers: { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Length': String(end - start + 1), 'Content-Range': 'bytes ' + start + '-' + end + '/' + size } });
      }
      return new Response(require('stream').Readable.toWeb(fs.createReadStream(p)), { status: 200, headers: { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', 'Content-Length': String(size) } });
    } catch (e) { return new Response('introuvable', { status: 404 }); }
  });
  // Les pages ChatGPT et Grok restent muettes : on n'entend que les aperçus de l'appli
  app.on('web-contents-created', (_e, wc) => { if (wc.getType() === 'webview') { try { wc.setAudioMuted(true); } catch (_) {} wc.on('did-finish-load', () => { try { wc.setAudioMuted(true); wc.executeJavaScript("document.querySelectorAll('video,audio').forEach(v => { v.muted = true; v.pause && v.pause(); })").catch(() => {}); } catch (_) {} }); } });
  registerIpc();
  watchGrokDownloads();
  watchGptDownloads();
  googleHeaders(GPT_PARTITION); googleHeaders(GROK_PARTITION);
  createWindow();
  pollShared();
  setupUpdater();
});
app.on('window-all-closed', () => app.quit());
