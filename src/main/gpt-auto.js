// Moteur repris de TED Manager (Annonce IA). Modifications : réponse écrite lue jusqu'à 30 000 caractères (storyboards) ;
// option c.accept(texte) pour reconnaître une réponse complète (JSON) même si l'attente normale échoue ;
// c.noFollowUp : pas de relance « Continue… » (une image par demande) ; esquisses floues ignorées ;
// c.chatUrl : rouvre une discussion existante (une discussion par épisode) au lieu d'en créer une nouvelle ;
// sélecteurs de la nouvelle interface ChatGPT (déc. 2026 : data-message-role, data-composer-submit, mobile-composer-prompt).
// Auto-Pilotematique de ChatGPT (page intégrée au studio, ton compte ChatGPT habituel).
// Pour chaque commande : nouvelle discussion (option), photos jointes, prompt collé, envoi,
// attente de la fin de génération, téléchargement des images et rangement sous le bon article.
// Rythme naturel : pause variable entre deux commandes, attente si ChatGPT signale une limite.
//
// « driver » = { evaluate(code) → valeur, cdp(méthode, paramètres) → résultat, navigate(url) }
// Dans l'appli : la page ChatGPT intégrée (webContents + debugger). Dans les tests : une page Chromium.

// Sélecteurs de l'interface ChatGPT, avec plusieurs variantes (l'interface change de temps en temps)
const PROVIDERS = {
  chatgpt: { label: 'ChatGPT', url: 'https://chatgpt.com/', referer: 'https://chatgpt.com/', sel: {
    composer: ['div#prompt-textarea[contenteditable="true"]', '.ProseMirror[contenteditable="true"]', '#prompt-textarea', 'textarea[data-mobile-composer-prompt]', '#mobile-composer-prompt', '[data-composer-editor-host] [contenteditable="true"]', 'div[contenteditable="true"][data-virtualkeyboard="true"]', 'form div[contenteditable="true"]', 'textarea'],
    fileInput: ['input[type="file"][multiple]', 'input[type="file"]'],
    send: ['[data-testid="send-button"]', '#composer-submit-button', 'button[data-composer-submit][aria-label*="Envoyer"]', 'button[data-composer-submit][aria-label*="Send"]', 'button[aria-label*="Envoyer"]', 'button[aria-label*="Send"]', 'form button[type="submit"]'],
    stop: ['[data-testid="stop-button"]', 'button[data-testid*="stop"]', 'button[data-composer-submit][aria-label*="Arrêter"]', 'button[data-composer-submit][aria-label*="Stop"]', 'button[aria-label*="Arrêter"]', 'button[aria-label*="Interrompre"]', 'button[aria-label*="Stop"]'],
    assistant: ['[data-message-author-role="assistant"]', '[data-turn="assistant"]', '.agent-turn', '[data-message-role="assistant"]'],
    user: ['[data-message-author-role="user"]', '[data-turn="user"]', '[data-testid="user-message"]', '[data-message-role="user"]'],
    uploading: ['[role="progressbar"]', '[class*="uploading"]', 'circle[class*="progress"]'] } },
  gemini: { label: 'Gemini', url: 'https://gemini.google.com/app', referer: 'https://gemini.google.com/', sel: {
    composer: ['rich-textarea .ql-editor[contenteditable="true"]', 'div.ql-editor[contenteditable="true"]', 'div[contenteditable="true"][role="textbox"]', 'textarea'],
    fileInput: ['input[type="file"][multiple]', 'input[type="file"]'],
    send: ['button.send-button', 'button[aria-label*="Envoyer"]', 'button[aria-label*="Send"]', 'button[mattooltip*="Envoyer"]'],
    stop: ['button[aria-label*="Arrêter"]', 'button[aria-label*="Stop"]', 'button.stop'],
    assistant: ['model-response', 'message-content', '[data-response-index]'],
    user: ['user-query', '.user-query-container'],
    uploading: ['[role="progressbar"]', 'mat-progress-spinner', '[class*="uploading"]', '[class*="loading-indicator"]'] } },
  grok: { label: 'Grok', url: 'https://grok.com/', referer: 'https://grok.com/', sel: {
    composer: ['textarea[aria-label]', 'div[contenteditable="true"].tiptap', 'div[contenteditable="true"]', 'textarea'],
    fileInput: ['input[type="file"][multiple]', 'input[type="file"]'],
    send: ['button[type="submit"][aria-label]', 'button[aria-label*="Envoyer"]', 'button[aria-label*="Submit"]', 'button[aria-label*="Send"]', 'form button[type="submit"]'],
    stop: ['button[aria-label*="Arrêter"]', 'button[aria-label*="Stop"]', 'button[aria-label*="Annuler"]'],
    assistant: ['.message-row.items-start', '[data-testid="assistant-message"]', 'div[class*="items-start"] .message-bubble'],
    user: ['.message-row.items-end', '[data-testid="user-message"]', 'div[class*="items-end"] .message-bubble'],
    uploading: ['[role="progressbar"]', '[class*="uploading"]', '[class*="animate-spin"]'] } }
};
const SEL = PROVIDERS.chatgpt.sel;
// Petit relevé de la page (nombre d'éléments par repère) pour comprendre un changement de ChatGPT
const DIAG_JS = `(() => { const n = (s) => { try { return document.querySelectorAll(s).length; } catch (_) { return -1; } };
  const roles = [...new Set([...document.querySelectorAll('[data-message-author-role]')].map(e => e.getAttribute('data-message-author-role')))].join('/');
  const turns = [...new Set([...document.querySelectorAll('[data-turn]')].map(e => e.tagName.toLowerCase() + '=' + e.getAttribute('data-turn')))].join('/');
  const tids = [...new Set([...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')).filter(t => /turn|message|stop|send|composer/i.test(t)).map(t => t.replace(/\\d+/g, '#')))].slice(0, 8).join('/');
  return 'roles=' + (roles || '0') + ' turns=' + (turns || '0') + ' testid=' + (tids || '0') + ' md=' + n('.markdown') + ' prose=' + n('[class*=prose]') + ' art=' + n('article'); })()`;
// Premier élément VISIBLE de la liste (ChatGPT garde parfois une zone de saisie cachée à côté de la vraie), sinon le premier trouvé
const q = (list) => `((() => { const L = ${JSON.stringify(list)}; const vis = (e) => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none');
  for (const s of L) { const e = [...document.querySelectorAll(s)].find(vis); if (e) return e; }
  for (const s of L) { const e = document.querySelector(s); if (e) return e; } return null; })())`;

// État de la page : génération en cours ?, nombre de réponses, images de la dernière réponse, limite atteinte ?
const stateJs = (SEL) => `(() => {
  const vis = (e) => !!(e && (e.offsetParent !== null || e.getClientRects().length));
  const stop = ${q(SEL.stop)};
  const send = ${q(SEL.send)};
  let msgs = [...document.querySelectorAll(${JSON.stringify(SEL.assistant.join(','))})];
  // Repères absents (page modifiée) : les blocs de texte mis en forme ne viennent que des réponses
  if (!msgs.length) msgs = [...document.querySelectorAll('main .markdown, main [class*="markdown"]')].filter(e => !e.parentElement || !e.parentElement.closest('.markdown, [class*="markdown"]'));
  const last = msgs[msgs.length - 1];
  // Images générées : toutes les grandes images placées APRÈS ton dernier message (ChatGPT ne les met pas toujours dans la bulle de réponse)
  const users = document.querySelectorAll(${JSON.stringify(SEL.user.join(','))});
  const lastUser = users[users.length - 1] || null;
  const after = (e) => !lastUser || (lastUser.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING && !lastUser.contains(e));
  const root = document.querySelector('main') || document.body;
  const seen = new Set();
  const imgs = [...root.querySelectorAll('img')].filter(i => {
    const w = Math.max(i.naturalWidth || 0, i.getBoundingClientRect().width || 0);
    const src = i.currentSrc || i.src || '';
    // jamais tes propres photos (référence, face, dos) : elles sont dans tes messages ou dans la zone d'envoi
    if (w < 200 || !src || /avatar|icon|logo|profil/i.test((i.alt || '') + src) || !after(i) || i.closest('form, nav, header')) return false;
    if (i.closest(${JSON.stringify(SEL.user.join(','))})) return false;
    if (/^(blob:|data:)/.test(src) && !/g[ée]n[ée]r/i.test(i.alt || '')) return false;
    // esquisse en cours (image floue qui se précise) : pas encore l'image finale
    const bl = String(getComputedStyle(i).filter || '').match(/blur[(]([0-9.]+)/); if (bl && Number(bl[1]) > 0.5) return false;
    if (Number(getComputedStyle(i).opacity) < 0.2) return false;
    const key = (() => { try { const u = new URL(src, location.href); const keep = []; u.searchParams.forEach((v, k) => { if (!/^(sig|signature|ts|se|sp|sv|sr|st|sks|skt|ske|skoid|sktid|skv|expires|token|rscd|rsct|rscc|rscl|rsce|x-amz-[a-z-]+)$/i.test(k)) keep.push(k + '=' + v); }); keep.sort(); return u.origin + u.pathname + (keep.length ? '?' + keep.join('&') : ''); } catch (_) { return src.split('?')[0]; } })(); if (seen.has(key)) return false; seen.add(key); return true;
  }).map(i => ({ src: i.currentSrc || i.src, done: i.complete && i.naturalWidth > 0 }));
  const body = (document.body ? document.body.innerText : '').slice(-3000);
  const limit = /(limite (d'utilisation|de g[ée]n[ée]ration|atteinte)|you('ve| have) (hit|reached) (the|your) limit|r[ée]essaie(z)? (plus tard|dans)|try again (later|in))/i.test(body);
  const wait = (body.match(/(?:dans|in)\\s+(\\d+)\\s*(min|minutes|h|heures?|hours?)/i) || []);
  let uploading = false;
  for (const s of ${JSON.stringify(SEL.uploading)}) { const e = document.querySelector(s); if (vis(e)) { uploading = true; break; } }
  return {
    ready: !!${q(SEL.composer)},
    generating: vis(stop),
    sendEnabled: !!(send && !send.disabled && send.getAttribute('aria-disabled') !== 'true'),
    uploading,
    assistantCount: msgs.length,
    userCount: users.length,
    images: imgs,
    text: last ? (last.innerText || '').slice(0, 30000) : '',
    tail: (() => { const m = document.querySelector('main'); const t = m ? (m.innerText || '') : ''; const i = t.lastIndexOf('TITRE'); return i >= 0 ? t.slice(i, i + 6000) : ''; })(),
    limit, waitMin: wait[1] ? Number(wait[1]) * (/h/i.test(wait[2]) ? 60 : 1) : null
  };
})()`;

const STATE_JS = stateJs(SEL);
/** Identité d'une image : adresse sans les paramètres qui changent (signature, date), mais en gardant l'identifiant du fichier. */
function imgKey(src) { try { const u = new URL(String(src || '')); const keep = []; u.searchParams.forEach((v, k) => { if (!/^(sig|signature|ts|se|sp|sv|sr|st|sks|skt|ske|skoid|sktid|skv|expires|token|rscd|rsct|rscc|rscl|rsce|x-amz-[a-z-]+)$/i.test(k)) keep.push(k + '=' + v); }); keep.sort(); return u.origin + u.pathname + (keep.length ? '?' + keep.join('&') : ''); } catch (_) { return String(src || '').split('?')[0]; } }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

class GptAutomation {
  constructor({ driver, saveImage, onProgress = () => {}, onText = () => {}, now = () => Date.now(), timing = {}, provider = 'chatgpt' }) {
    Object.assign(this, { driver, saveImage, onProgress, onText, now });
    this.provider = PROVIDERS[provider] ? provider : 'chatgpt';
    this.sel = PROVIDERS[this.provider].sel;
    this.stateCode = stateJs(this.sel);
    this.name = PROVIDERS[this.provider].label;
    this.t = {
      pauseMin: 12000, pauseMax: 30000,      // entre deux commandes
      startTimeout: 120000,                   // la génération doit démarrer dans les 2 min
      genTimeout: 12 * 60000,                 // une commande ne dépasse pas 12 min
      stableMs: 10000,                        // toutes les images stables pendant 10 s = terminé
      poll: 1500, limitWaitMin: 15,
      ...timing
    };
    this.state = { running: false, paused: false, stopped: false, index: 0, total: 0, step: 'idle', error: null, done: [] };
  }

  _emit(patch) {
    Object.assign(this.state, patch);
    // File d'attente visible : faites, en cours, à venir (annulables)
    const q = this._queue || [];
    const cur = this.state.index;
    this.state.queue = q.map((c, k) => ({ id: c.id, label: c.label, articleId: c.articleId, text: !!c.articleText, state: c.cancelled ? 'annulée' : k < cur ? 'faite' : k === cur && this.state.running ? 'en cours' : 'en attente' }));
    this.onProgress({ ...this.state });
  }
  /** Annule une commande pas encore commencée. */
  cancel(id) {
    const q = this._queue || [];
    const k = q.findIndex(c => c.id === id);
    if (k < 0 || k <= this.state.index) return false;
    q[k].cancelled = true;
    this._emit({});
    return true;
  }
  pause() { this._emit({ paused: true }); }
  resume() { this._emit({ paused: false }); }
  /** La commande en cours est terminée à la main (image récupérée) : on passe tout de suite à la suivante. */
  skipCurrent() { this._skip = true; }
  stop() { this._emit({ stopped: true, paused: false }); }

  async _waitWhilePaused() { while (this.state.paused && !this.state.stopped) await sleep(500); }
  async _sleep(ms) { const end = this.now() + ms; while (this.now() < end && !this.state.stopped) { await this._waitWhilePaused(); await sleep(Math.min(500, ms)); } }
  async _state() { return this.driver.evaluate(this.stateCode); }

  async _waitFor(pred, timeout, label) {
    const end = this.now() + timeout;
    for (;;) {
      if (this.state.stopped) throw new Error('arrêté');
      if (this._skip) throw new Error('image récupérée à la main');
      const s = await this._state();
      if (pred(s)) return s;
      if (this.now() > end) {
        // Diagnostic : quels repères la page utilise vraiment (pour adapter TED si ChatGPT a changé sa page)
        let diag = '';
        try { diag = await this.driver.evaluate(DIAG_JS); } catch (_) {}
        throw new Error(`${this.name} ne répond pas (${label})${diag ? ' · page : ' + diag : ''}`);
      }
      await sleep(this.t.poll);
    }
  }

  async _attach(files) {
    if (!files.length) return;
    const r = await this.driver.cdp('Runtime.evaluate', { expression: q(this.sel.fileInput), returnByValue: false });
    const objectId = r?.result?.objectId;
    if (!objectId) throw new Error(`Interface ${this.name} non reconnue (bouton d'ajout de photos introuvable)`);
    await this.driver.cdp('DOM.setFileInputFiles', { files, objectId });
    // le temps que les photos s'envoient
    await sleep(1500);
    await this._waitFor(s => !s.uploading, 120000, 'envoi des photos');
  }

  /** Texte actuellement dans la zone de message. */
  _composerText() {
    return this.driver.evaluate(`(() => { const c = ${q(this.sel.composer)}; return c ? String(c.value !== undefined && c.tagName === 'TEXTAREA' ? c.value : c.innerText || '').trim() : ''; })()`);
  }

  /** Vide la zone de message (texte et, si demandé, photos jointes restées d'un essai raté). */
  /** Ajoute des commandes à la série en cours (ex. régénérations) : elles passent après les autres. */
  enqueue(items) {
    if (!this._queue || !this.state.running || this.state.stopped) return false;
    // déjà prévu (même article, même vue, pas encore fait) : pas ajouté une 2e fois (les « refaire » passent toujours)
    const key = (c) => c.articleId ? `${c.articleId}|${(c.slots || []).map(x => x.angle).join(',')}` : null;
    const pending = new Set(this._queue.filter((c, k) => k >= this.state.index && !c.cancelled).map(key).filter(Boolean));
    const add = items.filter(c => /^NOUVELLE DEMANDE/.test(c.prompt || '') || !pending.has(key(c)));
    this._lastSkipped = items.length - add.length;
    if (add.length) { this._queue.push(...add); this._emit({ total: this._queue.length }); }
    return true;
  }

  /** Nombre de photos jointes dans la zone de message (aperçus), -1 si inconnu. */
  _attachCount() {
    return this.driver.evaluate(`(() => { const c = ${q(this.sel.composer)}; const form = c && c.closest('form'); if (!form) return -1;
      const imgs = [...form.querySelectorAll('img')].filter(i => { const r = i.getBoundingClientRect(); return r.width >= 20 && r.width <= 260 && !i.closest('[contenteditable]'); });
      return imgs.length; })()`).catch(() => -1);
  }

  async _clearComposer({ attachments = false } = {}) {
    await this.driver.evaluate(`(() => {
      const c = ${q(this.sel.composer)};
      if (c) { c.focus(); if (c.tagName === 'TEXTAREA') { c.value = ''; c.dispatchEvent(new Event('input', { bubbles: true })); } else { const r = document.createRange(); r.selectNodeContents(c); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('delete'); } }
      if (${attachments ? 'true' : 'false'}) {
        const form = (c && c.closest('form')) || document;
        [...form.querySelectorAll('button[aria-label]')].filter(x => /(supprimer|retirer|remove|delete).*(fichier|file|image|pi[eè]ce|attachment|photo)|^(supprimer|retirer|remove)( le fichier| file)?$/i.test(x.getAttribute('aria-label') || '')).forEach(x => x.click());
      }
      return true; })()`).catch(() => {});
    await sleep(500);
  }

  /**
   * Écrit le prompt dans la zone de message SANS jamais appuyer sur Entrée
   * (Entrée enverrait le message avant la fin du texte). Plusieurs méthodes, vérifiées une par une.
   */
  async _type(text) {
    const want = String(text || '').trim();
    if (!want) return;
    if (this.driver.focus) { try { await this.driver.focus(); } catch (_) {} }
    // la page se comporte comme si elle avait le focus, même si tu travailles dans une autre fenêtre
    try { await this.driver.cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (_) {}
    const ok = await this.driver.evaluate(`(() => { const c = ${q(this.sel.composer)}; if (!c) return false; c.scrollIntoView({ block: 'center' }); c.focus(); return true; })()`);
    if (!ok) throw new Error(`Interface ${this.name} non reconnue (zone de message introuvable)`);
    await sleep(rnd(300, 700));
    const W = JSON.stringify(want);
    const enough = async () => { const got = await this._composerText(); return got.replace(/\s+/g, '').length >= want.replace(/\s+/g, '').length * 0.9; };
    const methods = [
      // 1) collage (comme Ctrl+V) : ChatGPT garde les retours à la ligne
      `(() => { const c = ${q(this.sel.composer)}; c.focus(); const dt = new DataTransfer(); dt.setData('text/plain', ${W});
         c.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); return true; })()`,
      // 2) saisie ligne par ligne, paragraphe entre les lignes
      `(() => { const c = ${q(this.sel.composer)}; c.focus();
         if (c.tagName === 'TEXTAREA') { c.value = ${W}; c.dispatchEvent(new Event('input', { bubbles: true })); return true; }
         ${W}.split('\\n').forEach((l, i) => { if (i) document.execCommand('insertParagraph'); if (l) document.execCommand('insertText', false, l); }); return true; })()`,
      // 3) paragraphes posés directement dans la zone de message
      `(() => { const c = ${q(this.sel.composer)}; const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
         c.innerHTML = ${W}.split('\\n').map(l => '<p>' + (l ? esc(l) : '<br>') + '</p>').join(''); c.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' })); return true; })()`
    ];
    for (const m of methods) {
      try { await this.driver.evaluate(m); } catch (_) {}
      await sleep(700);
      if (await enough()) return;
      await this._clearComposer();
    }
    // 4) dernier recours : frappe clavier du texte sur une seule ligne (aucune touche Entrée)
    await this.driver.evaluate(`(() => { const c = ${q(this.sel.composer)}; c.focus(); return true; })()`);
    await this.driver.cdp('Input.insertText', { text: want.replace(/\n+/g, ' ') });
    await sleep(700);
    if (await enough()) return;
    throw new Error(`Le prompt n'a pas pu être écrit dans ${this.name} (rien n'a été envoyé)`);
  }

  async _send(text) {
    // La page peut se redessiner juste après l'ouverture (projet, discussion) et effacer le texte : on le réécrit (3 fois max)
    let end = this.now() + 120000; const hardEnd = this.now() + 8 * 60000; let retype = 0, emptySince = 0, noBtnSince = 0, entered = 0;
    for (;;) {
      if (this.state.stopped) throw new Error('arrêté');
      const s = await this._state();
      if (s.sendEnabled && !s.uploading) break;
      const got = text ? await this._composerText().catch(() => '') : 'x';
      if (!got && !s.uploading) { emptySince = emptySince || this.now(); if (this.now() - emptySince > 2500 && retype < 3) { retype++; emptySince = 0; await this._type(text); continue; } }
      else emptySince = 0;
      // La réponse précédente est encore en cours (image en train de se dessiner) : on patiente, sans échouer
      if (s.generating && this.now() > end - 20000 && end < hardEnd) end = Math.min(hardEnd, this.now() + 60000);
      // Texte prêt mais pas de bouton Envoyer visible : on valide avec la touche Entrée (2 essais)
      if (got && !s.generating && !s.uploading && !s.sendEnabled) {
        noBtnSince = noBtnSince || this.now();
        if (this.now() - noBtnSince > 8000 && entered < 2) {
          entered++; noBtnSince = 0;
          await this.driver.evaluate(`(() => { const c = ${q(this.sel.composer)}; if (!c) return false; c.focus(); for (const t of ['keydown', 'keypress', 'keyup']) c.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); return true; })()`).catch(() => {});
          await sleep(2500);
          const after = await this._state().catch(() => ({}));
          if ((after.userCount || 0) > (s.userCount || 0) || after.generating) return;
        }
      } else noBtnSince = 0;
      if (this.now() > end) {
        const d = await this.driver.evaluate(`(() => { const b = ${q(this.sel.send)}; return { btn: !!b, dis: !!(b && (b.disabled || b.getAttribute('aria-disabled') === 'true')), n: document.querySelectorAll('[contenteditable="true"], textarea').length }; })()`).catch(() => ({}));
        throw new Error(`${this.name} ne répond pas (bouton Envoyer${d.btn === false ? ' introuvable' : d.dis ? ' grisé' : ''}, texte ${got ? 'présent' : 'absent'}, ${d.n ?? '?'} zone(s) de saisie)`);
      }
      await sleep(this.t.poll);
    }
    await sleep(rnd(600, 1600));
    // Clic sur Envoyer, puis on VÉRIFIE que le message est parti (sur la page d'un projet, un premier clic peut être ignoré
    // pendant que les photos finissent d'arriver) : jusqu'à 3 essais, bouton puis touche Entrée.
    const before = await this._state().catch(() => ({}));
    for (let attempt = 0; attempt < 3; attempt++) {
      const clicked = await this.driver.evaluate(attempt < 2
        ? `(() => { const b = ${q(this.sel.send)}; if (!b || b.disabled) return false; b.click(); return true; })()`
        : `(() => { const c = ${q(this.sel.composer)}; if (!c) return false; c.focus(); for (const t of ['keydown', 'keypress', 'keyup']) c.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })); return true; })()`).catch(() => false);
      if (!clicked && attempt === 0) throw new Error(`Interface ${this.name} non reconnue (bouton Envoyer)`);
      for (let k = 0; k < 16; k++) {
        await sleep(750);
        const s = await this._state().catch(() => ({}));
        const left = text ? await this._composerText().catch(() => '') : '';
        if ((s.userCount || 0) > (before.userCount || 0) || s.generating || (text && !left && !s.uploading)) return;
      }
      await sleep(1500);
    }
    throw new Error(`${this.name} n'a pas pris le message (Envoyer cliqué 3 fois)`);
  }

  /**
   * Attend la fin, en temps réel :
   *  - toutes les images attendues sont arrivées et ne bougent plus → terminé tout de suite
   *  - moins d'images que prévu mais plus rien ne bouge depuis 45 s → terminé avec ce qui est arrivé
   *  - aucune image demandée (texte seul) → terminé dès que la réponse est stable
   */
  /** Images NOUVELLES seulement : jamais une image déjà visible avant l'envoi, ni une déjà téléchargée. */
  _fresh(s, before) {
    const key = imgKey;
    const old = new Set([...(before.images || []).map(i => key(i.src)), ...(this._seen || [])]);
    const nb = (before.images || []).length;
    // une image placée APRÈS toutes celles d'avant l'envoi est forcément nouvelle, même si son adresse ressemble à une autre
    return { ...s, images: s.images.filter((i, idx) => idx >= nb || !old.has(key(i.src))) };
  }

  async _waitResult(before, expectImages, expectText = false) {
    const expected = typeof expectImages === 'number' ? expectImages : (expectImages ? 1 : 0);
    // ton message doit d'abord apparaître dans la discussion (sinon on confondrait avec les images précédentes)
    if (typeof before.userCount === 'number') await this._waitFor(s => s.userCount > before.userCount, 30000, 'envoi du message').catch(() => {});
    // Rédaction : la photo jointe n'est PAS une réponse — on attend que ChatGPT commence vraiment à écrire
    if (expectText && !expected) await this._waitFor(s => s.generating || s.assistantCount > before.assistantCount, this.t.startTimeout, 'début de génération');
    else await this._waitFor(s => s.generating || s.assistantCount > before.assistantCount || this._fresh(s, before).images.length > 0, this.t.startTimeout, 'début de génération');
    const end = this.now() + this.t.genTimeout;
    const idleMs = this.t.idleMs ?? 60000; // ChatGPT ne bouge plus depuis 1 min avec moins d'images que prévu
    let lastSig = '', stableSince = this.now(), lastCount = -1;
    for (;;) {
      if (this.state.stopped) throw new Error('arrêté');
      if (this._skip) throw new Error('image récupérée à la main');
      await this._waitWhilePaused();
      const s = this._fresh(await this._state(), before);
      if (s.limit && !s.generating) return { ...s, limit: true, waitMin: s.waitMin };
      const ready = s.images.filter(i => i.done).length;
      if (ready !== lastCount) { lastCount = ready; this._emit({ step: expected ? `génération : ${Math.min(ready, expected)}/${expected} image(s)` : 'génération', received: ready, expected }); }
      const sig = `${s.generating}|${s.assistantCount}|${s.images.map(i => i.src + i.done).join(',')}|${s.text.length}`;
      if (sig !== lastSig) { lastSig = sig; stableSince = this.now(); }
      const still = this.now() - stableSince;
      const allDone = s.images.every(i => i.done);
      if (!s.generating && allDone) {
        if (expected && ready >= expected && still >= this.t.stableMs) return s;
        if (!expected && expectText && !(s.assistantCount > before.assistantCount && String(s.text || '').trim().length > 20)) { /* réponse écrite pas encore là */ }
        else if (!expected && still >= Math.max(this.t.stableMs, 6000)) return s;
        if (expected && still >= idleMs) return s; // ChatGPT a fini avec moins d'images que prévu
      }
      if (this.now() > end) { if (ready) return s; throw new Error('Génération trop longue (plus de 12 min)'); }
      await sleep(this.t.poll);
    }
  }

  _markSeen(src) { (this._seen = this._seen || new Set()).add(imgKey(src)); }

  async _download(src) {
    this._markSeen(src);
    // image encore vide/noire (esquisse pas finie) : on réessaie quelques secondes plus tard
    for (let k = 0; k < 4; k++) {
      const r = await this._download1(src).catch(e => { if (k === 3) throw e; return null; });
      if (r && r.buffer.length > 25000) return r;
      if (k === 3 && r) return r;
      await sleep(3000);
    }
  }

  async _download1(src) {
    // 1) par l'appli, avec ta session (marche aussi quand l'image vient d'un autre serveur)
    if (this.driver.fetchImage && /^https?:/i.test(src)) {
      try { const r = await this.driver.fetchImage(src); if (r && r.buffer && r.buffer.length > 1000) return r; } catch (_) {}
    }
    // 2) depuis la page elle-même, renvoyée en base64
    const data = await this.driver.evaluate(`(async () => { const r = await fetch(${JSON.stringify(src)}, { credentials: 'include' }); const b = await r.blob(); return await new Promise(res => { const f = new FileReader(); f.onload = () => res({ type: b.type, url: f.result }); f.readAsDataURL(b); }); })()`);
    const m = String(data?.url || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('Téléchargement de l\'image impossible');
    return { mime: m[1], buffer: Buffer.from(m[2], 'base64') };
  }

  /**
   * queue : [{ id, articleId, files:[chemins], prompt, slots:[{articleId, angle}], newChat, expectText }]
   * Les images reçues sont rangées dans l'ordre des « slots ».
   */
  // startNewChat : une seule nouvelle discussion au début, puis toutes les commandes s'enchaînent dedans
  async run(queue, { newChatUrl = 'https://chatgpt.com/', startNewChat = true } = {}) {
    if (this.state.running) throw new Error('Une série est déjà en cours');
    this._queue = queue;
    this._emit({ running: true, paused: false, stopped: false, index: 0, total: queue.length, step: 'start', error: null, done: [] });
    const report = { ok: 0, failed: [], images: 0 };
    try {
      for (let i = 0; i < queue.length; i++) {
        if (this.state.stopped) break;
        await this._waitWhilePaused();
        const c = queue[i]; this._skip = false;
        if (c.cancelled) { this._emit({ index: i + 1 }); continue; }
        let attempt = 0;
        for (;;) {
          let sent = false; // une fois le message envoyé, on ne le renvoie JAMAIS (sauf limite ChatGPT)
          try {
            this._emit({ index: i, step: 'ouverture', current: c.label || c.articleId, received: 0, expected: (c.slots || []).length });
            const chatUrl = typeof c.chatUrl === 'function' ? c.chatUrl() : c.chatUrl;
            if (chatUrl && (attempt === 0 || !sent)) {
              // Conversation déjà connue (fiche mannequin) : on y retourne au lieu d'en ouvrir une nouvelle
              const here = await this.driver.evaluate('location.href').catch(() => '');
              if (String(here).split('?')[0] !== chatUrl) { await this.driver.navigate(chatUrl); await this._waitFor(s => s.ready, 45000, `ouverture de ${this.name}`); await sleep(rnd(3000, 4500)); }
              else await this._waitFor(s => s.ready && !s.generating, 60000, 'discussion prête');
            }
            else if ((i === 0 && attempt === 0 && startNewChat) || (c.newChat && attempt === 0 && i > 0)) { await this.driver.navigate(c.chatUrl || newChatUrl); await this._waitFor(s => s.ready, 45000, `ouverture de ${this.name}`); await sleep(rnd(3500, 5000)); }
            else await this._waitFor(s => s.ready && !s.generating, 60000, 'discussion prête');
            await this._clearComposer({ attachments: true }); // jamais de photos restées d'un essai précédent
            const before = await this._state();
            this._emit({ step: 'photos' });
            // commandes enchaînées (« Tout générer ») : fichiers et prompt calculés au moment de l'envoi (références produites juste avant)
            if (typeof c.prepare === 'function' && attempt === 0) { const pr = await c.prepare(); if (pr) { c.files = pr.files || c.files; c.prompt = pr.prompt || c.prompt; } }
            await this._attach(c.files || []);
            // Une commande = ses photos à elle, rien de plus : si la zone de message en contient davantage, on vide et on recommence
            const nAtt = await this._attachCount();
            if (nAtt > (c.files || []).length) { await this._clearComposer({ attachments: true }); await sleep(800); await this._attach(c.files || []); }
            this._emit({ step: 'prompt' });
            await this._type(c.prompt);
            await this._send(c.prompt);
            sent = true;
            this._emit({ step: 'génération' });
            const res = await this._waitResult(before, c.firstExpect || (c.slots || []).length, !!c.expectText);
            if (res.limit) {
              const min = res.waitMin || this.t.limitWaitMin;
              this._emit({ step: `limite ${this.name} : reprise dans ${min} min` });
              await this._sleep(min * 60000);
              if (++attempt > 3) throw new Error(`Limite ${this.name} : réessaie plus tard`);
              continue;
            }
            const slots = c.slots || [];
            // ChatGPT s'est arrêté avant la fin (ex. une seule image puis « je continue ? ») :
            // on lui demande la suite dans la même discussion, sans renvoyer les photos.
            const images = [...res.images];
            for (let f = 0; !c.noFollowUp && f < (c.followUps ? c.followUps.length + 1 : 1) && slots.length && images.length < slots.length && !this.state.stopped; f++) {
              const k = images.length, labels = c.viewLabels || [];
              this._emit({ step: `image ${k + 1}/${slots.length} demandée`, received: k, expected: slots.length });
              await sleep(rnd(1500, 3000));
              const b2 = await this._state();
              await this._type(c.followUps && c.followUps[k - 1] ? c.followUps[k - 1] : `Continue sans me poser de question, même vêtement et même mise en scène : génère maintenant ${slots.length - k > 1 ? `les ${slots.length - k} images restantes, séparées, l'une après l'autre` : 'la dernière image'} : ${slots.slice(k).map((sl, j) => `IMAGE ${k + j + 1}/${slots.length} = ${labels[k + j] || sl.angle}`).join(' ; ')}. Une seule vue par image, jamais de collage.`);
              await this._send();
              const r2 = await this._waitResult(b2, c.followUps ? 1 : slots.length - k);
              if (r2.limit) break;
              if (!r2.images.length) break;
              images.push(...r2.images.filter(x => !images.some(y => y.src === x.src)));
            }
            res.images = images;
            this._emit({ step: 'téléchargement', received: res.images.length, expected: slots.length });
            let n = 0;
            if (c.expectText && !slots.length) res.images = [];
            for (let k = 0; k < res.images.length && k < Math.max(slots.length, res.images.length); k++) {
              const slot = slots[k] || { articleId: c.articleId, angle: 'extra' };
              try {
                const img = await this._download(res.images[k].src);
                await this.saveImage(slot, img);
                n++;
              } catch (e) { this._emit({ step: `image ${k + 1} non téléchargée : ${e.message}` }); }
            }
            // Dernière photo d'un article : l'annonce écrite dans la même réponse → appliquée, la demande de secours n'est plus utile
            if (c.textAlso && /TITRE\s*:/i.test(res.text || '') && /DESCRIPTION\s*:/i.test(res.text || '')) {
              try { this.onText({ ...c, articleText: c.textAlso, expectText: true }, res.text); } catch (_) {}
              const nx = queue.slice(i + 1).find(x => x.articleText === c.textAlso && !x.cancelled); if (nx) nx.cancelled = true;
              this._emit({ step: 'photo + annonce reçues' });
            }
            if (c.expectText) {
              if (res.text) this.onText(c, res.text);
              else { let diag = ''; try { diag = await this.driver.evaluate(DIAG_JS); } catch (_) {} report.failed.push({ id: c.id, label: c.label, error: `réponse écrite non lue · page : ${diag}` }); this.onText(c, '', diag); }
            }
            report.ok++; report.images += n;
            this._emit({ index: i + 1, step: n ? `${n} image(s) rangée(s)` : 'aucune image reçue', received: 0, expected: 0 });
            this.state.done.push({ id: c.id, images: n });
            if (slots.length && n < slots.length) report.failed.push({ id: c.id, label: c.label, error: `${n}/${slots.length} image(s) reçue(s)` });
            break;
          } catch (e) {
            if (this.state.stopped) break;
            if (sent && c.expectText && !(c.slots || []).length) {
              // Rédaction : le message est parti, on lit la réponse écrite dès qu'elle est stable (jusqu'à 4 min)
              let txt = '', last = '', since = this.now();
              const until = this.now() + 240000;
              while (this.now() < until && !this.state.stopped) {
                const st = await this._state().catch(() => null);
                const t = c.accept ? String(st?.text || '') : String((st?.text && /TITRE|DESCRIPTION/i.test(st.text) ? st.text : st?.tail) || '');
                if (t !== last) { last = t; since = this.now(); }
                const okTxt = c.accept ? c.accept(t) : (t.length > 20 && /DESCRIPTION/i.test(t));
                if (okTxt && !st.generating && this.now() - since > 4000) { txt = t; break; }
                await sleep(1000);
              }
              if (txt) { this.onText(c, txt); report.ok++; this._emit({ index: i + 1, step: 'annonce rédigée' }); }
              else { let diag = ''; try { diag = await this.driver.evaluate(DIAG_JS); } catch (_) {} report.failed.push({ id: c.id, label: c.label, error: e.message }); try { this.onText(c, '', `erreur : ${e.message} · page : ${diag}`); } catch (_) {} }
              break;
            }
            if (sent) {
              // Message déjà parti : on récupère ce que ChatGPT a produit et on passe à l'article suivant
              let n = 0;
              try {
                const s2 = this._fresh(await this._state(), { images: [] });
                const slots = c.slots || [];
                for (let k = 0; k < s2.images.length && k < slots.length; k++) {
                  try { await this.saveImage(slots[k], await this._download(s2.images[k].src)); n++; } catch (_) {}
                }
              } catch (_) {}
              report.images += n;
              report.failed.push({ id: c.id, label: c.label, error: `${e.message} (${n} image(s) récupérée(s))` });
              if (c.expectText) { try { this.onText(c, '', 'erreur : ' + e.message); } catch (_) {} }
              this._emit({ index: i + 1, step: `${n} image(s) récupérée(s)`, received: 0, expected: 0 });
              break;
            }
            await this._clearComposer({ attachments: true });
            if (++attempt <= 1) { this._emit({ step: 'nouvel essai' }); await this._sleep(rnd(5000, 9000)); continue; }
            report.failed.push({ id: c.id, label: c.label, error: e.message });
            if (c.expectText) { try { this.onText(c, '', 'erreur : ' + e.message); } catch (_) {} }
            break;
          }
        }
        if (i < queue.length - 1 && !this.state.stopped) {
          this._emit({ step: 'pause' });
          await this._sleep(rnd(this.t.pauseMin, this.t.pauseMax));
        }
      }
    } finally {
      this._emit({ running: false, step: this.state.stopped ? 'arrêté' : 'terminé' });
    }
    return report;
  }
}

module.exports = { GptAutomation, STATE_JS, SEL, PROVIDERS, stateJs };
