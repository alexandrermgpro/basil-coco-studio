// Pilote Grok Imagine (sans API) : références @Décor/@Coco/@Basil + image de la scène en « Référence »,
// 720p · 6 s · 9:16, prompt, envoi, attente de la vidéo, récupération. Une commande après l'autre, sans pause inutile.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// petit « clic complet » (survol, appui, relâche, clic) : c'est ce que les menus de Grok attendent
const HELPERS = `
const sl = (ms) => new Promise(r => setTimeout(r, ms));
const fire = (el, cx, cy) => { for (const t of ['pointerover','pointerenter','mouseover','pointerdown','mousedown','pointerup','mouseup','click']) { const C = t.startsWith('pointer') ? PointerEvent : MouseEvent; el.dispatchEvent(new C(t, { bubbles: true, cancelable: true, composed: true, view: window, clientX: cx, clientY: cy, button: 0, buttons: t.endsWith('down') ? 1 : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true })); } };
const click = (el) => { const r = el.getBoundingClientRect(); fire(el, r.x + r.width / 2, r.y + r.height / 2); };
const leaf = (n) => [...document.querySelectorAll('*')].find(x => x.children.length === 0 && (x.textContent || '').trim() === n);
const ed = () => document.querySelector('.ProseMirror');
const form = () => { const e = ed(); return e && (e.closest('form') || e.parentElement.parentElement.parentElement); };
const btn = (label) => [...(form() || document).querySelectorAll('button')].find(b => b.getAttribute('aria-label') === label);
const thumbs = () => [...(form() || document).querySelectorAll('img')].filter(i => { const r = i.getBoundingClientRect(); return r.width > 30 && r.width < 140 && !i.closest('[role=menu]'); }).length;
`;
const run = (body) => `(async () => { ${HELPERS} ${body} })()`;

class GrokAutomation {
  constructor({ driver, saveVideo, onProgress = () => {} }) {
    Object.assign(this, { driver, saveVideo, onProgress });
    this.state = { running: false, stopped: false, step: '', done: 0, total: 0, queue: [] };
    this._queue = [];
  }
  _emit(p) { Object.assign(this.state, p); try { this.onProgress({ ...this.state, queue: this._queue.map(q => ({ id: q.id, i: q.i, state: q.state, label: q.label })) }); } catch (_) {} }
  stop() { this.state.stopped = true; this._emit({ step: 'arrêt…' }); }
  enqueue(items) { if (!this.state.running || this.state.stopped) return false; this._queue.push(...items.map(c => ({ ...c, state: 'attente' }))); this.state.total = this._queue.length; this._emit({}); return true; }
  async _ev(code) { return this.driver.evaluate(run(code)); }
  _chk() { if (this.state.stopped) throw new Error('arrêté'); }

  async _open() {
    // Page grise ou blanche (Grok qui ne s'affiche pas) : on recharge jusqu'à 3 fois avant d'abandonner
    for (let tryN = 0; tryN < 3; tryN++) {
      this._chk();
      await this.driver.navigate('https://grok.com/imagine');
      for (let k = 0; k < 44; k++) {
        this._chk();
        if (await this._ev(`return !!ed() && !!btn('Valider')`).catch(() => false)) { await this._clearOverlays(); return; }
        if (k === 20) await this._clearOverlays();
        await sleep(500);
      }
      this._emit({ step: 'Grok ne s\'affiche pas : nouvel essai ' + (tryN + 2) + '/3…' });
      await sleep(1500);
    }
    const diag = await this._ev(`return (document.body ? document.body.innerText : '').replace(/\\s+/g, ' ').slice(0, 160)`).catch(() => '');
    throw new Error('Grok ne s\'affiche pas' + (diag ? ' (page : « ' + diag + ' »)' : '') + '. Vérifie que tu es connecté dans le panneau Grok.');
  }
  // Fenêtres surgissantes qui grisent la page (bannière, nouveautés, cookies) : on les ferme sans rien accepter de payant
  async _clearOverlays() {
    for (let k = 0; k < 3; k++) {
      const r = await this._ev(`
        const dlg = document.querySelector('[role=dialog], [role=alertdialog]');
        if (!dlg) return '';
        const txt = (dlg.innerText || '').replace(/\\s+/g, ' ').slice(0, 140);
        if (/limite|limit|upgrade|abonn|subscribe|quota/i.test(txt)) return 'LIMIT:' + txt;
        const close = [...dlg.querySelectorAll('button')].find(b => /fermer|close|plus tard|later|ignorer|skip|non merci|no thanks|refuser|reject|décliner|decline/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.innerText || '')));
        if (close) click(close); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return 'closed:' + txt;`).catch(() => '');
      if (!r) return;
      if (String(r).startsWith('LIMIT:')) throw new Error('Grok affiche une limite : « ' + String(r).slice(6) + ' »');
      await sleep(700);
    }
  }
  async _settings() {
    const r = await this._ev(`
      const out = {};
      if (!btn('Résolution vidéo')) { const v = btn('Vidéo'); if (v) { click(v); await sl(700); } }
      const closeMenus = async () => { for (let k = 0; k < 8 && document.querySelector('[role=menu]'); k++) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sl(250); } };
      const pick = async (label, want) => {
        const b = btn(label); if (!b) return 'absent'; if ((b.innerText || '').trim() === want) return 'ok';
        for (let t = 0; t < 3; t++) {
          await closeMenus(); click(b);
          let items = []; for (let k = 0; k < 8 && !items.length; k++) { await sl(200); items = [...document.querySelectorAll('[role=menuitemradio]')]; }
          const it = items.find(e => (e.innerText || '').trim().split('\\n')[0] === want);
          if (it) { click(it); await sl(500); await closeMenus(); if ((b.innerText || '').trim() === want) return 'ok'; }
        }
        await closeMenus(); return 'non pris';
      };
      out.res = await pick('Résolution vidéo', '720p'); out.dur = await pick('Durée de la vidéo', '6s'); out.asp = await pick('Proportions', '9:16');
      return out;`);
    return r;
  }
  async _refs(names) {
    const r = await this._ev(`
      const names = ${JSON.stringify(names)}; const out = [];
      click(btn('Importer')); await sl(700);
      const tab = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'Références'); if (!tab) return ['onglet Références introuvable'];
      click(tab); await sl(900);
      for (const n of names) {
        if ((ed().innerText || '').indexOf(n.replace('@', '')) >= 0) { out.push(n + ' déjà'); continue; }
        const l = leaf('@' + n.replace('@', '')); if (!l) { out.push(n + ' introuvable'); continue; }
        const r = l.getBoundingClientRect(); const cx = r.x + r.width / 2, cy = r.y - 30; fire(document.elementFromPoint(cx, cy) || l, cx, cy); await sl(650);
        out.push(n + ((ed().innerText || '').indexOf(n.replace('@', '')) >= 0 ? ' ok' : ' non pris'));
      }
      return out;`);
    await this.driver.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
    await this.driver.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }).catch(() => {});
    await sleep(300);
    return r;
  }
  async _upload(file) {
    const before = await this._ev(`return thumbs()`);
    await this.driver.cdp('DOM.enable', {}).catch(() => {});
    const { root } = await this.driver.cdp('DOM.getDocument', { depth: 1 });
    const { nodeIds } = await this.driver.cdp('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'input[type=file]' });
    if (!nodeIds || !nodeIds.length) throw new Error('Zone d\'import de Grok introuvable');
    await this.driver.cdp('DOM.setFileInputFiles', { files: [file], nodeId: nodeIds[0] });
    for (let k = 0; k < 40; k++) { this._chk(); if ((await this._ev(`return thumbs()`)) > before) { await sleep(600); return true; } await sleep(500); }
    throw new Error('L\'image de la scène n\'a pas été prise par Grok');
  }
  async _setReference() { return 'ok'; } // vérifié sur Grok : l'image importée est « Référence » par défaut
  async _prompt(text) {
    const want = String(text || '').replace(/\s*\n+\s*/g, ' ').trim();
    const probe = want.slice(0, 24);
    const has = () => this._ev(`return (ed().innerText || '').indexOf(${JSON.stringify(probe)}) >= 0`).catch(() => false);
    try { await this.driver.focus && this.driver.focus(); } catch (_) {}
    const W = JSON.stringify(want);
    const methods = [
      // 1) collage (vérifié sur Grok)
      `const e = ed(); e.focus(); const s = getSelection(); s.selectAllChildren(e); s.collapseToEnd(); const dt = new DataTransfer(); dt.setData('text/plain', ${W}); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return 1`,
      // 2) saisie directe
      `const e = ed(); e.focus(); const s = getSelection(); s.selectAllChildren(e); s.collapseToEnd(); document.execCommand('insertText', false, ${W}); return 1`
    ];
    for (const m of methods) { await this._ev(m).catch(() => {}); await sleep(700); if (await has()) return; }
    await this._ev(`const e = ed(); e.focus(); const s = getSelection(); s.selectAllChildren(e); s.collapseToEnd(); return 1`).catch(() => {});
    await this.driver.cdp('Input.insertText', { text: want }).catch(() => {});
    await sleep(700);
    if (await has()) return;
    throw new Error('Le prompt n\'a pas pu être écrit dans Grok');
  }
  async _sendAndWait(c) {
    const url0 = await this._ev(`return location.href`);
    // vidéos déjà présentes avant l'envoi : une vidéo nouvelle est forcément la nôtre, même si son adresse ne contient pas l'identifiant
    const before = await this._ev(`return [...document.querySelectorAll('video')].map(x => x.currentSrc || x.src || '').filter(Boolean)`).catch(() => []);
    const want = String(c.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    await this._ev(`click(btn('Valider')); return 1`);
    let postId = ''; let reclicked = false;
    // UNE seule demande par vidéo : on ne re-clique jamais « Valider » tant que Grok peut encore être en train de la prendre en compte
    for (let k = 0; k < 90; k++) {
      this._chk();
      const u = await this._ev(`return location.href`); const m = u.match(/imagine\/post\/([0-9a-f-]+)/);
      if (m && u !== url0) { postId = m[1]; break; }
      if (k % 4 === 3 && await this._rateLimited()) { const er = new Error('Grok demande de ralentir (trop de demandes)'); er.rate = true; throw er; }
      // Re-clic unique, seulement après 30 s, si le texte est toujours dans la zone de saisie et qu'aucune génération n'a démarré
      if (!reclicked && k === 60) {
        const still = await this._ev(`const t = (ed() && ed().innerText || '').replace(/\\s+/g, ' '); const gen = /Génération en cours|Generating/i.test(document.body.innerText || ''); return !gen && t.indexOf(${JSON.stringify(want)}) >= 0`).catch(() => false);
        if (still) { reclicked = true; await this._ev(`click(btn('Valider')); return 1`).catch(() => {}); }
      }
      await sleep(500);
    }
    if (!postId) throw new Error('Grok n\'a pas pris la demande (envoi sans effet)');
    c._sent = true;
    this._emit({ step: 'Grok génère la vidéo…' });
    const t0 = Date.now(); const end = t0 + 8 * 60000; let looseN = 0;
    while (Date.now() < end) {
      this._chk();
      const late = Date.now() - t0 > 120000;
      const s = await this._ev(`
        const late = ${late};
        const body = document.body.innerText || '';
        const old = ${JSON.stringify(before)};
        const vids = [...document.querySelectorAll('video')];
        const v = vids.find(x => (x.currentSrc || x.src || '').indexOf(${JSON.stringify(postId)}) >= 0 && x.videoWidth > 0 && x.duration > 1) || (late ? vids.find(x => { const u = x.currentSrc || x.src || ''; return /^https?:/.test(u) && old.indexOf(u) < 0 && x.videoWidth > 0 && x.duration > 1; }) : null);
        const loose = vids.find(x => { const u = x.currentSrc || x.src || ''; return /^https?:/.test(u) && (u.indexOf(${JSON.stringify(postId)}) >= 0 || old.indexOf(u) < 0); });
        const gen = /Génération en cours|Generating/i.test(body);
        const bad = /(contenu mod[ée]r[ée]|content moderated|ne peut pas|impossible de g[ée]n[ée]rer|r[ée]essayer plus tard|try again later)/i.test(body.slice(0, 4000));
        const pct = (body.match(/Génération en cours\\s*(\\d+)%/) || [])[1] || '';
        return { src: v ? (v.currentSrc || v.src) : '', loose: loose ? (loose.currentSrc || loose.src) : '', gen, bad: !v && !gen && bad, pct };`);
      if (s.src && !s.gen) return s.src;
      // la vidéo existe mais la page ne l'a pas encore « chargée » (onglet masqué) : après 20 s sans génération, on prend son adresse telle quelle
      if (!s.src && s.loose && !s.gen) { looseN++; if (looseN >= 14) return s.loose; } else looseN = 0;
      if (!s.src && !s.gen && await this._rateLimited()) { const er = new Error('Grok demande de ralentir (trop de demandes)'); er.rate = true; throw er; }
      if (s.bad) throw new Error('Grok a refusé ou échoué cette vidéo (modération ou erreur)');
      if (s.pct) this._emit({ step: 'Grok génère la vidéo… ' + s.pct + ' %', pct: Number(s.pct) });
      await sleep(1500);
    }
    throw new Error('Grok met trop de temps (plus de 8 min)');
  }

  async _rateLimited() {
    // On ne regarde que les messages (bulles, alertes, fenêtres), jamais le reste de la page
    return !!(await this._ev(`const t = [...document.querySelectorAll('[data-sonner-toast], [role=status], [role=alert], [role=alertdialog], [role=dialog], [class*=toast]')].map(e => e.innerText || '').join(' ').slice(0, 3000); return /trop de (demandes|requêtes|générations)|too many (requests|generations)|rate limit|ralentis|slow down|limite de (débit|taux)/i.test(t)`).catch(() => false));
  }
  /** Pause qui reste arrêtable et qui affiche le compte à rebours */
  async _wait(sec, label) {
    for (let r = sec; r > 0 && !this.state.stopped; r -= 2) { this._emit({ step: label + ' · ' + r + ' s' }); await sleep(2000); }
  }
  async run(items) {
    this._queue = items.map(c => ({ ...c, state: 'attente' }));
    this.state = { running: true, stopped: false, step: 'démarrage', done: 0, total: this._queue.length, queue: [] };
    this._emit({});
    try { await this.driver.cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (_) {}
    const report = { ok: 0, failed: [] };
    try {
      for (let k = 0; k < this._queue.length && !this.state.stopped; k++) {
        const c = this._queue[k]; c.state = 'en cours'; this._emit({ step: c.label + ' · ouverture de Grok', done: k, pct: 0 });
        let lastErr = null; let rateTries = 0;
        for (let attempt = 0; attempt < 2 && !this.state.stopped; attempt++) {
          c._sent = false;
          try {
            await this._open();
            this._emit({ step: c.label + ' · réglages' }); await this._settings();
            this._emit({ step: c.label + ' · références' }); await this._refs(c.refs || ['@Décor', '@Coco', '@Basil']);
            if (c.image) { this._emit({ step: c.label + ' · image de la scène' }); await this._upload(c.image); await this._setReference(); }
            this._emit({ step: c.label + ' · prompt' }); await this._prompt(c.prompt);
            const src = await this._sendAndWait(c);
            this._emit({ step: c.label + ' · récupération' });
            const video = await this.driver.fetchVideo(src);
            await this.saveVideo(c, video);
            this._ev(`document.querySelectorAll('video,audio').forEach(v => { v.muted = true; try { v.pause(); } catch (_) {} }); return 1`).catch(() => {});
            c.state = 'faite'; report.ok++; lastErr = null; break;
          } catch (e) {
            lastErr = e; if (this.state.stopped) break;
            if (c._sent && !e.rate) { this._emit({ step: c.label + ' · ' + e.message }); break; } // une génération a déjà démarré : pas de 2e demande (doublons, mauvais ordre)
            // Grok demande de ralentir : on attend de plus en plus longtemps, sans compter ça comme un échec
            if (e.rate && rateTries < 4) { rateTries++; attempt--; await this._wait(60 * rateTries, c.label + ' · Grok demande de ralentir : pause'); continue; }
            this._emit({ step: c.label + ' · ' + e.message + ' · nouvel essai' }); await sleep(2000);
          }
        }
        if (c.state === 'faite' && k < this._queue.length - 1 && !this.state.stopped) await this._wait(4 + Math.floor(Math.random() * 4), 'Vidéo ' + (k + 1) + ' reçue ✓ · petite pause avant la suivante');
        if (lastErr && c.state !== 'faite') { c.state = this.state.stopped ? 'annulée' : 'échec'; report.failed.push({ id: c.id, i: c.i, error: lastErr.message }); }
        this._emit({ done: k + 1 });
      }
    } finally { this._emit({ running: false, step: this.state.stopped ? 'arrêté' : 'terminé' }); }
    return report;
  }
}
module.exports = { GrokAutomation };
