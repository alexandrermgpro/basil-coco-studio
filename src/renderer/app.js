/* Basil et Coco Studio — interface. */
(function () {
  'use strict';
  const P = window.BCPrompts;
  const bc = window.bc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Un fichier remplacé garde le même nom : on ajoute un numéro de version pour que l'aperçu se recharge
  const VER = {};
  const bump = (p) => { if (p) VER[p] = Date.now(); };
  const src = (p) => p ? (bc.fileUrl ? bc.fileUrl(p) : 'bcfile://f/?p=' + encodeURIComponent(p)) + (VER[p] ? '&v=' + VER[p] : '') : '';

  const TABS = [
    { k: 'episodes', t: 'Épisodes', ic: '🎬' },
    { k: 'storyboard', t: 'Storyboard', ic: '📝' },
    { k: 'images', t: 'Images', ic: '🖼️', sub: 'ChatGPT' },
    { k: 'videos', t: 'Vidéos', ic: '🎥', sub: 'Grok Imagine' },
    { k: 'montage', t: 'Montage', ic: '🎞️' },
    { k: 'library', t: 'Bibliothèque', ic: '🧸' },
    { k: 'settings', t: 'Réglages', ic: '⚙️' }
  ];

  const S = { eps: [], epId: null, view: 'episodes', sel: 0, media: null, lib: { personnages: [], decors: [] }, gpt: null, busy: {}, info: {}, ideas: [], dockOpen: false, ai: 'chatgpt', update: null, montageStep: '', music: null, grokTarget: null };
  try { const u = JSON.parse(localStorage.getItem('bc-ui') || '{}'); Object.assign(S, { epId: u.epId || null, view: u.view || 'episodes', sel: u.sel || 0, dockOpen: !!u.dockOpen, autoMode: !!u.autoMode }); } catch (_) {}
  const saveUI = () => { try { localStorage.setItem('bc-ui', JSON.stringify({ epId: S.epId, view: S.view, sel: S.sel, dockOpen: S.dockOpen, autoMode: S.autoMode })); } catch (_) {} };

  const ep = () => S.eps.find(e => e.id === S.epId) || null;
  let toastT;
  function toast(m) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = m; t.style.display = ''; t.style.animation = 'none'; void t.offsetWidth; t.style.animation = ''; clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 3200); }
  async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copié ✓'); } catch (_) { toast('Copie impossible'); } }
  const err = (e) => { if (e && e.message === 'Arrêté') return; toast('⚠️ ' + (e && e.message || e)); };

  // ------------------------------------------------------------------ données
  async function loadEps() { S.eps = await bc.list(); if (S.epId && !ep()) S.epId = null; }
  async function loadMedia() { S.media = ep() ? await bc.media(S.epId).catch(() => null) : null; }
  async function loadLib() { S.lib = await bc.lib().catch(() => ({ personnages: [], decors: [] })); }
  let saveT = null, pending = {};
  function patch(p, now) {
    const e = ep(); if (!e) return;
    Object.assign(e, p); Object.assign(pending, p);
    clearTimeout(saveT);
    const go = async () => { const body = Object.assign({ id: e.id }, pending); pending = {}; try { const saved = await bc.save(body); const k = S.eps.findIndex(x => x.id === saved.id); if (k >= 0) S.eps[k] = Object.assign(saved, pending); } catch (x) { err(x); } };
    if (now) return go(); saveT = setTimeout(go, 600);
  }
  function setClip(i, p) { const e = ep(); const clips = (e.clips || []).slice(); clips[i] = Object.assign({}, clips[i] || {}, p); patch({ clips }); }

  // ------------------------------------------------------------------ IA (ChatGPT dans le panneau)
  function wvId(ai) { const w = $('#wv-' + ai); try { return w && w.getWebContentsId ? w.getWebContentsId() : null; } catch (_) { return null; } }
  async function ask(prompt, label, kind, n) {
    const id = wvId('chatgpt'); if (!id) throw new Error('Le panneau ChatGPT n\'est pas prêt : ouvre-le et connecte-toi une fois.');
    // Double sécurité : en plus du moteur, on surveille la réponse affichée dans ChatGPT.
    // Dès qu'un JSON complet et stable apparaît (différent de la réponse précédente), on le prend.
    const pick = (o) => { o = o || {}; if (!kind) return o.last || ''; const a = P.cut(kind, o.last || ''), b = P.cut(kind, o.full || ''); return P.complete(kind, a, n) ? a : b; };
    const base = pick(await bc.gptLastText(id).catch(() => null));
    let done = false;
    const watch = new Promise((resolve) => {
      let prev = '', t0 = Date.now();
      const tick = async () => {
        if (done) return;
        const txt = pick(await bc.gptLastText(id).catch(() => null));
        let ok = kind ? P.complete(kind, txt, n) : false; if (!kind) { try { P.parseJson(txt); ok = true; } catch (_) {} }
        if (ok && txt !== base && txt === prev && Date.now() - t0 > 5000) return resolve(txt);
        prev = txt; setTimeout(tick, 2500);
      };
      setTimeout(tick, 4000);
    });
    const stop = new Promise((_, reject) => { S.cancelAsk = () => reject(new Error('Arrêté')); });
    try {
      const epNow = ep(); const r = await Promise.race([stop, bc.ask(id, prompt, label, kind, n, (epNow && epNow.chatUrl) || '').then(x => ({ x: kind ? P.cut(kind, x) : x, eng: true })), watch.then(x => ({ x, eng: false }))]);
      // Réponse trouvée par la surveillance : on libère ChatGPT (sinon le moteur continue d'attendre)
      // Une seule discussion ChatGPT par épisode : on retient son adresse pour les demandes suivantes
      try { const u = await bc.gptUrl(id); if (u && epNow && epNow.chatUrl !== u) patch({ chatUrl: u }, true); } catch (_) {}
      if (!r.eng && S.gpt && S.gpt.running && (S.gpt.total || 1) <= 1) bc.gptStop().catch(() => {});
      return r.x;
    } finally { done = true; S.cancelAsk = null; }
  }

  // ------------------------------------------------------------------ rendu général
  function render() {
    renderNav();
    const m = $('#main'); const v = S.view;
    const needEp = ['storyboard', 'images', 'videos', 'montage'].includes(v);
    let h;
    if (needEp && !ep()) h = vNoEp();
    else h = ({ episodes: vEpisodes, storyboard: vStoryboard, images: vImages, videos: vVideos, montage: vMontage, library: vLibrary, settings: vSettings }[v] || vEpisodes)();
    m.innerHTML = '<div class="view" data-v="' + v + '">' + h + '</div>';
    after();
    saveUI();
  }
  // Petit rendu sans animation d'entrée (mises à jour en direct)
  function soft() { const sc = $('#main').scrollTop; render(); const vw = $('.view'); if (vw) vw.style.animation = 'none'; $('#main').scrollTop = sc; }

  function renderNav() {
    const e = ep(); const n = e ? (e.clips || []).length : 0;
    const keptN = S.media ? S.media.clips.filter(c => c.kept).length : 0;
    const clipN = S.media ? S.media.clips.filter(c => c.clip).length : 0;
    const count = { storyboard: n ? String(n) : '', images: n ? keptN + '/' + n : '', videos: n ? clipN + '/' + n : '' };
    const ok = { images: n && keptN === n, videos: n && clipN === n };
    $('#nav').innerHTML =
      '<div class="brand" data-go="episodes" title="Accueil"><img src="../../assets/logo-512.png" alt="Basil et Coco Studio"></div>' +
      (e ? '<button class="epchip" data-go="episodes"><small>' + esc(tag(e)) + ' · ' + esc((P.KINDS[e.kind] || {}).label || '') + '</small><b>' + esc(e.title || 'Sans titre') + '</b></button>' : '') +
      TABS.map(t => '<button class="tab' + (S.view === t.k ? ' on' : '') + '" data-go="' + t.k + '"><span class="ic">' + t.ic + '</span><span>' + t.t + (t.sub ? '<br><span class="tiny muted" style="font-weight:600">' + t.sub + '</span>' : '') + '</span>' + (count[t.k] ? '<span class="n' + (ok[t.k] ? ' ok' : '') + '">' + count[t.k] + '</span>' : '') + '</button>').join('') +
      '<div class="sp"></div>' +
      (S.update ? '<div class="upd">' + (S.update.state === 'installing' ? '🔄 Installation…' : S.update.state === 'ready' ? '✨ <b>Mise à jour ' + esc(S.update.version) + ' prête</b><br><button class="btn sm green" data-act="installUpdate" style="margin-top:8px">Mettre à jour</button>' : '⬇️ Mise à jour ' + esc(S.update.version) + ' en téléchargement…' + (S.update.pct ? ' ' + S.update.pct + ' %' : '')) + '</div>' : '') +
      aiOrbHtml() +
      ((S.gpt && S.gpt.running) || Object.values(S.busy).some(Boolean) ? '<button class="btn sm red" data-act="stopAll" style="margin:4px 2px">■ Stopper ChatGPT</button>' : '') +
      '<button class="btn sm" data-act="checkUpdate" style="margin:4px 2px">🔄 Rechercher une mise à jour</button>' +
      '<div class="foot">v' + esc(S.info.version || '') + ' · ' + (bc.isApp ? 'Appli Windows' : 'Aperçu') + '</div>';
    updBar();
  }
  // Bouton ChatGPT & Grok (dans le menu, plus rien en bas à droite) avec l'état des connexions
  function aiOrbHtml() {
    const g = S.gpt && S.gpt.running; const c = S.conn || {};
    const dot = (k, n) => '<span class="cn ' + (c[k] === true ? 'ok' : c[k] === false ? 'no' : '') + '" title="' + n + (c[k] === true ? ' connecté' : c[k] === false ? ' : à connecter' : '') + '">' + n + '</span>';
    return '<button class="ai-orb side' + (g ? ' busy' : '') + (S.dockOpen ? ' on' : '') + '" id="aiOrb" data-act="toggleDock"><span class="o"></span><span class="col" style="gap:2px;align-items:flex-start"><span id="aiOrbTxt">' + (g ? 'ChatGPT · ' + esc(S.gpt.step || '') : (S.dockOpen ? 'Masquer ChatGPT & Grok' : 'Ouvrir ChatGPT & Grok')) + '</span><span class="row" style="gap:6px">' + dot('chatgpt', 'ChatGPT') + dot('grok', 'Grok') + '</span></span></button>';
  }

  // Grand bandeau en haut quand une mise à jour arrive (impossible à rater)
  function updBar() {
    let b = $('#updBar'); const u = S.update;
    if (!u || u.state === 'error') { if (b) b.remove(); if (u && u.state === 'error') toast('⚠️ Mise à jour : ' + (u.error || 'erreur')); return; }
    if (!b) { b = document.createElement('div'); b.id = 'updBar'; document.body.appendChild(b); }
    b.className = 'updbar' + (u.state === 'ready' ? ' ready' : '');
    b.innerHTML = u.state === 'installing' ? '<span class="e">🔄</span><span><b>Installation de la version ' + esc(u.version) + '…</b><br><span class="small">L\'appli se ferme et se relance toute seule dans quelques secondes.</span></span>' : u.state === 'ready'
      ? '<span class="e">✨</span><span><b>Nouvelle version ' + esc(u.version) + ' prête</b><br><span class="small">Un clic : l\'appli se met à jour et se relance (environ 20 secondes).</span></span><button class="btn gold big" data-act="installUpdate">Mettre à jour maintenant</button>'
      : '<span class="e">⬇️</span><span><b>Nouvelle version ' + esc(u.version) + ' en téléchargement…</b><br><span class="small">Tu peux continuer à travailler.</span></span><div class="prog" style="width:220px;margin:0"><i style="width:' + (u.pct || 3) + '%"></i></div><span class="small" style="font-weight:800">' + (u.pct || 0) + ' %</span>';
  }
  const tag = (e) => (e.kind === 'histoire' ? 'Hist' : e.kind === 'astuce' ? 'Astuce' : 'Ep') + (e.num || '');

  function vNoEp() { return '<div class="empty"><div style="font-size:48px">🎬</div><h2>Choisis un épisode</h2><p>Ouvre un épisode existant ou crée-en un nouveau.</p><button class="btn gold big" data-go="episodes">Voir les épisodes</button></div>'; }

  // ------------------------------------------------------------------ Épisodes
  function vEpisodes() {
    const cards = S.eps.map((e, k) => {
      const img = (S.thumbs || {})[e.id];
      return '<div class="epcard tilt" data-open="' + esc(e.id) + '" style="animation-delay:' + (k * 60) + 'ms">' +
        '<button class="epdel" data-delep="' + esc(e.id) + '" title="Supprimer cet épisode" aria-label="Supprimer cet épisode">✕</button>' +
        '<div class="bgimg" style="' + (img ? 'background-image:url(\'' + src(img) + '\')' : 'background:radial-gradient(circle at 50% 35%,rgba(243,192,79,.25),transparent 60%),#141a15') + '"></div>' +
        (img ? '' : '<div style="position:absolute;inset:0;display:grid;place-items:center;font-size:64px;opacity:.6">' + ((P.KINDS[e.kind] || {}).icon || '🍰') + '</div>') +
        '<div class="ct lift"><div class="row" style="gap:6px"><span class="pill">' + esc(tag(e)) + '</span><span class="pill drama">' + esc(((P.DRAMAS[e.drama] || {}).icon || '') + ' ' + ((P.DRAMAS[e.drama] || {}).label || '')) + '</span></div><b>' + esc(e.title || 'Sans titre') + '</b><span class="tiny muted">' + ((e.clips || []).length ? (e.clips.length + ' clips · ' + (e.clips.length * P.CLIP_SEC) + ' s') : 'Storyboard à écrire') + '</span></div></div>';
    }).join('');
    const warn = S.info.rootOk === false ? '<div class="glass pad row" style="border-color:var(--coco);justify-content:space-between;gap:14px"><div><b>⚠️ Dossier partagé introuvable</b><p class="small muted">' + esc(S.info.root || '') + ' — Google Drive pour ordinateur est-il lancé ? Attends qu\'il soit connecté, puis réessaie (ou change le dossier dans Réglages).</p></div><button class="btn gold" data-act="retryRoot">↻ Réessayer</button></div>' : '';
    return warn + '<div class="head"><div><div class="kicker">Studio</div><h1>Nos <span class="k">épisodes</span></h1><p>Recettes avec drama, astuces de cuisine et histoires : tout part du storyboard. Ce qui est créé ici apparaît aussi chez ton pote.</p></div></div>' +
      '<div class="epgrid"><div class="epcard new tilt" data-act="newEp"><div><div class="plus">+</div><b style="font-family:var(--f-display);font-size:1.3rem">Nouvel épisode</b><p class="small muted" style="margin-top:4px">Recette · Astuce · Histoire</p></div></div>' + cards + '</div>';
  }
  function newEpModal() {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="box glass pad col" style="gap:18px"><div><div class="kicker">Nouvel épisode</div><h2 style="font-size:1.8rem">Qu\'est-ce qu\'on tourne ?</h2></div><div class="kinds">' +
      Object.entries(P.KINDS).map(([k, x]) => '<button class="kind tilt" data-kind="' + k + '"><span class="e">' + x.icon + '</span><b>' + x.label + '</b><span class="small muted">' + esc(x.rule.split('.')[0]) + '.</span></button>').join('') +
      '</div><label class="f">Titre ou idée (facultatif)<input type="text" id="newTitle" placeholder="Ex. Cookies géants, l\'œuf qui ne veut pas se casser…"></label><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-x>Annuler</button></div></div>';
    document.body.appendChild(m); tiltAll(m);
    m.addEventListener('click', async (ev) => {
      if (ev.target === m || ev.target.closest('[data-x]')) return m.remove();
      const k = ev.target.closest('[data-kind]'); if (!k) return;
      try { const e = await bc.create({ kind: k.dataset.kind, title: $('#newTitle', m).value.trim() }); m.remove(); await loadEps(); S.epId = e.id; S.view = 'storyboard'; S.sel = 0; await loadMedia(); render(); toast(tag(e) + ' créé ✓'); }
      catch (x) { err(x); }
    });
    setTimeout(() => $('#newTitle', m).focus(), 50);
  }

  // ------------------------------------------------------------------ Storyboard
  function vStoryboard() {
    const e = ep(); const clips = e.clips || []; const N = clips.length || P.nClips(e);
    const verified = clips.filter(c => c.ok).length;
    const k = e.kind || 'recette';
    const waiting = S.busy.sb || S.busy.ideas || S.busy.hooks || S.busy.rw || S.busy.review;
    let h = (waiting ? '<div class="note" style="margin-bottom:14px;align-items:center">⏳ <span style="flex:1">ChatGPT travaille… Si sa réponse est déjà affichée dans le panneau et que rien ne bouge ici, récupère-la.</span><button class="btn sm gold" data-act="rescue">📥 Récupérer la réponse</button><button class="btn sm red" data-act="stopAll">■ Stopper</button></div>' : '') + '<div class="head"><div><div class="kicker">' + esc(tag(e)) + ' · Storyboard</div><h1><input type="text" id="epTitle" value="' + esc(e.title || '') + '" placeholder="Titre de l\'épisode" style="font:inherit;background:none;border:0;padding:0;width:min(640px,60vw);color:var(--ink)"></h1>' +
      '<p>' + (e.logline ? esc(e.logline) : (k === 'astuce' ? 'Écris l\'astuce, puis choisis une façon de la raconter : ChatGPT écrit les ' + N + ' scènes.' : 'Remplis la recette ou l\'idée : ChatGPT propose 3 histoires avec un drama, tu choisis, il écrit les ' + N + ' scènes.')) + '</p></div>' +
      '<div class="row"><span class="pill">⏱️ ' + (N * P.CLIP_SEC) + ' s · ' + N + ' scènes de ' + P.CLIP_SEC + ' s</span>' + (clips.length ? '<span class="pill ' + (verified === clips.length ? 'ok' : 'warn') + '">✓ ' + verified + '/' + clips.length + ' vérifiés</span>' : '') + '</div></div>';

    // ---- 1 · L'idée (repliée sous le storyboard quand il existe déjà)
    const astuce = k === 'astuce';
    const sr = S.search && S.search.epId === e.id ? S.search : { list: [], q: '', busy: false };
    const searchBox = '<div class="glass pad col" style="gap:10px"><div class="row" style="justify-content:space-between"><h3>🔎 Chercher ' + (astuce ? 'une astuce' : k === 'recette' ? 'une recette' : 'une histoire') + '</h3><span class="tiny muted">ChatGPT te propose 8 idées, tu choisis</span></div>' +
      '<div class="row" style="gap:8px;flex-wrap:nowrap"><input type="text" id="searchQ" style="flex:1;min-width:0" placeholder="' + (astuce ? 'Ex. astuces citron, œufs, pâtisserie… (vide = les plus virales du moment)' : k === 'recette' ? 'Ex. cookies, tarte aux pommes… (vide = les plus virales du moment)' : 'Ex. un gâteau qui s\'échappe… (vide = surprends-moi)') + '" value="' + esc(sr.q || '') + '"><button class="btn gold" data-act="search"' + (sr.busy ? ' disabled' : '') + '>' + (sr.busy ? '<span class="spin"></span> Recherche…' : '🔎 Chercher') + '</button></div>' +
      (sr.list.length ? '<div class="col" style="gap:8px">' + sr.list.map((x, i) => '<div class="glass pad col" style="gap:4px;background:rgba(255,255,255,.03)"><b>' + esc(x.title) + '</b><span class="small">' + esc(x.summary) + '</span>' + (x.why ? '<span class="tiny muted">⭐ ' + esc(x.why) + '</span>' : '') + '<div class="row"><button class="btn sm gold" data-act="searchPick" data-i="' + i + '">✓ Choisir cette idée</button></div></div>').join('') + '<div class="row"><button class="btn sm ghost" data-act="search" data-more="1"' + (sr.busy ? ' disabled' : '') + '>↻ 8 autres idées</button></div></div>' : '') + '</div>';
    const lab = (t) => '<span class="tiny muted" style="font-weight:800;letter-spacing:.06em">' + t + '</span>';
    let pitch = '<div class="pitch"><div class="glass pad col">' +
      '<div class="row" style="justify-content:space-between"><h3>1 · L\'idée</h3><div class="seg" id="kindSeg">' + Object.entries(P.KINDS).map(([kk, x]) => '<button data-kind="' + kk + '" class="' + (k === kk ? 'on' : '') + '">' + x.icon + ' ' + x.label + '</button>').join('') + '</div></div>' +
      (astuce ? '<p class="small muted">Astuce : droit à l\'essentiel. Le hook montre le problème (« ta mayonnaise tranche ? »), Basil apporte la solution.</p>'
        : '<div class="col" style="gap:8px">' + lab('LE DRAMA (FACULTATIF)') + '<div class="chips" id="dramaChips">' + Object.entries(P.DRAMAS).map(([kk, x]) => '<button class="chip' + ((e.drama || 'auto') === kk ? ' on' : '') + '" data-drama="' + kk + '" title="' + esc(x.rule) + '"><span class="e">' + x.icon + '</span>' + x.label + '</button>').join('') + '</div></div>') +
      '<div class="row" style="gap:22px">' +
      '<div class="col" style="gap:8px">' + lab('DURÉE') + '<div class="seg" id="nSeg">' + P.durations(e).map(n => '<button data-n="' + n + '" class="' + (P.nClips(e) === n ? 'on' : '') + '">' + (n * P.CLIP_SEC >= 60 ? (n * P.CLIP_SEC / 60).toFixed(n * P.CLIP_SEC % 60 ? 1 : 0).replace('.', ',') + ' min' : n * P.CLIP_SEC + ' s') + ' · ' + n + ' scènes</button>').join('') + '</div></div>' +
      '<div class="col" style="gap:8px">' + lab('VOIX OFF') + '<button class="chip' + (e.voiceOver ? ' on' : '') + '" data-act="toggleVo" title="ChatGPT écrit une phrase anglaise par scène ; la voix est fabriquée ensuite dans Montage">🎙️ ' + (e.voiceOver ? 'Voix off anglaise' : 'Sans voix') + '</button></div></div>' +
      refsPicker(e) +
      '<label class="f"><span>Consignes <span class="h">(facultatif)</span></span><textarea id="epNotes" rows="2" placeholder="' + (astuce ? 'Ex. pour les gens qui ratent toujours leur mayo' : 'Ex. Coco veut goûter la pâte crue, Basil l\'en empêche…') + '">' + esc(e.notes || '') + '</textarea></label>' +
      '<div class="row"><button class="btn gold big" data-act="ideas"' + (S.busy.ideas ? ' disabled' : '') + '>' + (S.busy.ideas ? '<span class="spin"></span> ChatGPT écrit 3 propositions…' : '✨ Écrire le storyboard · 3 propositions') + '</button>' +
      '<button class="btn ghost sm" data-act="copySbPrompt" title="Pour le coller toi-même dans ChatGPT">Copier le prompt</button><button class="btn ghost sm" data-act="pasteSb">Coller une réponse</button></div>' +
      '</div>';
    pitch += '<div class="glass pad col">';
    if (k === 'recette') {
      pitch += '<h3>🧾 La recette</h3><div class="grid2"><label class="f">Ingrédients<textarea id="epIng" rows="6" placeholder="200 g de farine&#10;2 œufs…">' + esc(e.ingredients || '') + '</textarea></label><label class="f">Étapes<textarea id="epSteps" rows="6" placeholder="Une étape par ligne">' + esc(e.steps || '') + '</textarea></label></div><p class="tiny muted">Vide ? ChatGPT propose une vraie recette de chef.</p>';
    } else {
      pitch += '<h3>' + (astuce ? '💡 L\'astuce' : '📖 L\'histoire') + '</h3><label class="f">' + (astuce ? 'L\'astuce, en une ou deux phrases' : 'L\'idée de départ') + '<textarea id="epSteps" rows="7" placeholder="' + (astuce ? 'Ex. Pour peler une tomate : 20 s dans l\'eau bouillante, puis dans l\'eau glacée, la peau s\'enlève toute seule.' : '') + '">' + esc(e.steps || '') + '</textarea></label>';
    }
    pitch += '</div></div>';
    pitch = searchBox + pitch;
    pitch += ideasBoard(e);

    // ---- frise + carrousel 3D
    if (!clips.length) { h += pitch; h += '<div class="empty" style="margin-top:22px"><div style="font-size:46px">🎞️</div><h3>3 · L\'histoire complète apparaîtra ici</h3><p>' + N + ' scènes de 6 s : ce qui se passe, la bulle' + (e.voiceOver ? ', la voix off et son moment' : '') + ', le prompt image (ChatGPT) et le prompt vidéo (Grok). Tout est modifiable.</p></div>'; return h; }
    // ---- l'histoire complète : toutes les scènes visibles d'un coup
    h += '<div class="row" style="margin:-6px 0 14px;gap:8px">' +
      autoSwitch() + '<button class="btn gold big" data-act="validateSb">' + (S.autoMode ? '🚀 Valider · tout lancer en auto' : '✅ Valider le storyboard · générer les ' + clips.length + ' images') + '</button>' +
      '<button class="btn" data-act="review"' + (S.busy.review ? ' disabled' : '') + '>' + (S.busy.review ? '<span class="spin"></span> Relecture…' : '🔎 Faire relire par ChatGPT') + '</button>' +
      '<button class="btn ghost" data-act="togglePitch">' + (S.pitchOpen ? '✕ Fermer l\'idée' : '✏️ Changer l\'idée / tout réécrire') + '</button></div>';
    if (S.pitchOpen) h += '<div style="margin-bottom:18px">' + pitch + '</div>';
    h += '<div class="timeline" id="timeline">' + clips.map((c, i) => '<a class="sg' + (i === 0 ? ' drama' : '') + '" href="#sc' + i + '" style="--fill:' + (c.ok ? 1 : 0) + '"><span>' + (i === 0 ? (k === 'astuce' ? '❓ PROBLÈME' : '💥 HOOK') : 'Scène ' + (i + 1)) + '</span></a>').join('') +
      clips.map((_, i) => '<span class="tk" style="left:' + (i / clips.length * 100) + '%">' + (i * P.CLIP_SEC) + 's</span>').join('') + '<span class="tk" style="left:100%">' + (clips.length * P.CLIP_SEC) + 's</span></div>';
    h += '<div class="script">' + clips.map((c, i) => sceneCard(e, c, i)).join('') + '</div>';
    h += '<div class="glass pad row" style="margin-top:18px;justify-content:space-between"><div><h3>Tout est bon ?</h3><p class="small muted">Un clic valide toutes les scènes (inutile de cocher OK une par une) et lance les ' + clips.length + ' images dans ChatGPT.</p></div><div class="row">' + autoSwitch() + '<button class="btn gold big" data-act="validateSb">' + (S.autoMode ? '🚀 Valider · tout lancer en auto' : '✅ Tout valider · générer les ' + clips.length + ' images') + '</button></div></div>';
    return h;
  }

  // Références de l'épisode (Bibliothèque) : par défaut tous les personnages et le 1er décor
  function refsPicker(e) {
    const P_ = S.lib.personnages || [], D = S.lib.decors || [];
    if (!P_.length && !D.length) return '<p class="tiny muted">🧸 Ajoute Basil, Coco et la cuisine dans Bibliothèque : ils seront joints à chaque image.</p>';
    const chars = e.chars && e.chars.length ? e.chars : P_.map(x => x.name); const decor = e.decor || (D[0] || {}).name;
    return '<div class="col" style="gap:8px"><span class="tiny muted" style="font-weight:800;letter-spacing:.06em">RÉFÉRENCES DE L\'ÉPISODE</span><div class="chips">' +
      P_.map(x => '<button class="chip refchip' + (chars.includes(x.name) ? ' on' : '') + '" data-refchar="' + esc(x.name) + '"><img src="' + src(x.file) + '" alt="">' + esc(x.name) + '</button>').join('') +
      D.map(x => '<button class="chip refchip' + (decor === x.name ? ' on' : '') + '" data-refdecor="' + esc(x.name) + '"><img src="' + src(x.file) + '" alt="">🏡 ' + esc(x.name) + '</button>').join('') + '</div></div>';
  }

  // Une scène complète : histoire, bulle, voix off (avec son moment), prompt image et prompt Grok
  function sceneCard(e, c, i) {
    const w = P.checkClip(e, i); const words = (c.grok || '').split(/\s+/).filter(Boolean).length; const astuce = e.kind === 'astuce';
    const t0 = i * P.CLIP_SEC; const vd = (e.voDur || {})[i];
    return '<section class="scene3d" id="sc' + i + '" style="animation-delay:' + Math.min(i, 8) * 70 + 'ms">' +
      '<div class="sc-side"><span class="sc-n">' + (i + 1) + '</span><span class="sc-t">' + P.tc(i) + '</span>' + (i === 0 ? '<span class="pill drama">' + (astuce ? 'PROBLÈME' : 'HOOK') + '</span>' : '') +
      '<label class="chip' + (c.ok ? ' on' : '') + '" style="padding:5px 10px;margin-top:auto"><input type="checkbox" data-ok="' + i + '" ' + (c.ok ? 'checked' : '') + ' style="accent-color:var(--basil)"> OK</label></div>' +
      '<div class="sc-main">' +
        '<input class="sc-title" type="text" data-cf="title" data-i="' + i + '" value="' + esc(c.title) + '" placeholder="Titre de la scène">' +
        '<textarea class="sc-action" data-cf="action" data-i="' + i + '" rows="2" placeholder="Ce qui se passe">' + esc(c.action) + '</textarea>' +
        '<div class="sc-tags"><label class="tag">💬<input type="text" data-cf="bubble" data-i="' + i + '" value="' + esc(c.bubble) + '" placeholder="' + (astuce ? 'pas de bulle' : 'bulle : 🧈 120 g') + '"></label>' +
        (e.voiceOver ? '<label class="tag vo">🎙️ <span class="tiny">' + (t0 + 0.25).toFixed(2).replace('.', ',') + ' s' + (vd ? ' → ' + (t0 + 0.25 + vd).toFixed(1).replace('.', ',') + ' s' : '') + '</span><input type="text" data-cf="vo" data-i="' + i + '" value="' + esc(c.vo || '') + '" placeholder="voix off en anglais"><button class="btn sm ghost" data-vo="' + i + '" title="Écouter">' + (S.busy['vo' + i] ? '<span class="spin"></span>' : '▶') + '</button></label>' : '') +
        '<label class="tag">🔊<input type="text" data-cf="sfx" data-i="' + i + '" value="' + esc(c.sfx) + '" placeholder="bruitage"></label></div>' +
        '<div class="sc-prompts"><label class="f"><span>🖼️ Image · ChatGPT <span class="h">(français)</span></span><textarea data-cf="image" data-i="' + i + '" rows="4">' + esc(c.image) + '</textarea></label>' +
        '<label class="f"><span>🎥 Vidéo · Grok <span class="h">(anglais, 6 s · ' + words + ' mots)</span></span><textarea class="mono" data-cf="grok" data-i="' + i + '" rows="4">' + esc(c.grok) + '</textarea></label></div>' +
        '<div class="row" style="gap:6px">' + (w.length ? w.map(x => '<span class="pill warn">⚠️ ' + esc(x) + '</span>').join('') : '<span class="pill ok">✓ rien à corriger</span>') + (P.voTooLong(c) ? '<button class="btn sm gold" data-act="shortVo"' + (S.busy.vo ? ' disabled' : '') + '>' + (S.busy.vo ? '<span class="spin"></span>' : '✂️') + ' Raccourcir la voix</button>' : '') + '<span style="flex:1"></span>' +
          (i === 0 ? '<button class="btn sm gold" data-act="hooks"' + (S.busy.hooks ? ' disabled' : '') + '>' + (S.busy.hooks ? '<span class="spin"></span>' : '🎣') + ' 3 autres ' + (astuce ? 'débuts' : 'hooks') + '</button>' : '') +
          '<input type="text" data-rwi="' + i + '" placeholder="Que changer ?" style="width:170px;padding:6px 10px"><button class="btn sm" data-rw="' + i + '"' + (S.busy.rw ? ' disabled' : '') + '>' + (S.busy.rw === i + 1 ? '<span class="spin"></span>' : '↻') + ' Réécrire</button>' +
          '<button class="btn sm ghost" data-cpimg="' + i + '">Copier image</button><button class="btn sm ghost" data-cpgrok="' + i + '">Copier Grok</button></div>' +
      '</div></section>';
  }

  // 2 · Les propositions écrites (gardées dans l'épisode, donc partagées avec ton pote)
  function ideasBoard(e) {
    const L = Array.isArray(e.ideas) ? e.ideas : []; const astuce = e.kind === 'astuce';
    if (!L.length && !S.busy.ideas) return '';
    return '<div class="glass pad col" style="margin-top:18px"><div class="row" style="justify-content:space-between"><div><h3>2 · Choisis une proposition</h3><p class="small muted">Chaque proposition raconte la vidéo scène par scène. Clique « Choisir » : ChatGPT écrit alors tous les prompts à partir de celle-ci.</p></div><div class="row"><button class="btn" data-act="ideas"' + (S.busy.ideas ? ' disabled' : '') + '>' + (S.busy.ideas ? '<span class="spin"></span> ChatGPT écrit…' : '💡 3 autres') + '</button>' + (L.length ? '<button class="btn ghost sm" data-act="ideasClear">Effacer</button>' : '') + '</div></div>' +
      (S.busy.ideas && !L.length ? '<div class="ideas">' + [0, 1, 2].map(() => '<div class="tile run" style="aspect-ratio:auto;min-height:260px"><div class="bars"><i></i><i></i><i></i></div></div>').join('') + '</div>' :
      '<div class="refine"><span>🎯</span><input type="text" id="refineTxt" placeholder="Affiner : ex. combine les deux, rouler le citron sur le plan de travail PUIS 15 s au micro-ondes" value="' + esc(S.refine || '') + '"><button class="btn gold" data-act="refine"' + (S.busy.ideas ? ' disabled' : '') + '>' + (S.busy.ideas ? '<span class="spin"></span>' : '↻') + ' 3 nouvelles propositions</button></div>' +
      '<div class="ideas">' + L.map((x, i) => { const on = e.ideaPick === i; const dr = P.DRAMAS[x.drama];
        return '<div class="idea tilt' + (on ? ' on' : '') + '" style="animation-delay:' + (i * 60) + 'ms">' + (dr && !astuce ? '<div class="row" style="gap:6px"><span class="pill drama">' + dr.icon + ' ' + esc(dr.label) + '</span></div>' : '') +
          '<b>' + esc(x.title) + '</b><span class="hk">🎬 Hook : ' + esc(x.hook) + '</span>' +
          '<ol class="scenes">' + (x.scenes || []).map((t, k) => '<li><span class="tc">' + (k * P.CLIP_SEC) + 's</span>' + esc(t) + '</li>').join('') + '</ol>' +
          (x.why ? '<span class="tiny" style="color:var(--gold);font-weight:800">⚡ ' + esc(x.why) + '</span>' : '') +
          '<button class="btn ' + (on ? 'green' : 'gold') + '" data-idea="' + i + '"' + (S.busy.sb ? ' disabled' : '') + '>' + (on && S.busy.sb ? '<span class="spin"></span> Écriture des prompts…' : on ? '✓ Choisie · réécrire les prompts' : 'Choisir et écrire les prompts') + '</button></div>'; }).join('') + '</div>') + '</div>';
  }

  function editor(e, i) {
    const c = (e.clips || [])[i]; if (!c) return '';
    const w = P.checkClip(e, i); const words = (c.grok || '').split(/\s+/).filter(Boolean).length;
    const refs = ['Basil', 'Coco', 'décor'].concat(i > 0 ? ['clip précédent'] : []);
    return '<div class="editor glass pad" id="editor">' +
      '<div class="col"><div class="row" style="justify-content:space-between"><h3>' + (i === 0 ? '💥 Hook · ' : 'Clip ' + (i + 1) + ' · ') + '<span class="muted" style="font-weight:600">' + P.tc(i) + '</span></h3><label class="chip' + (c.ok ? ' on' : '') + '" style="padding:6px 12px"><input type="checkbox" id="clipOk" ' + (c.ok ? 'checked' : '') + ' style="accent-color:var(--basil)"> Vérifié</label></div>' +
      '<div class="grid2" style="grid-template-columns:1fr 1fr"><label class="f">Titre<input type="text" data-cf="title" value="' + esc(c.title) + '"></label><label class="f">Bulle (emoji + chiffres)<input type="text" data-cf="bubble" value="' + esc(c.bubble) + '" placeholder="🧈 120 g"></label></div>' +
      '<label class="f">Ce qui se passe<input type="text" data-cf="action" value="' + esc(c.action) + '"></label>' +
      '<label class="f"><span>🖼️ Image de départ <span class="h">(français → ChatGPT)</span></span><textarea data-cf="image" rows="5">' + esc(c.image) + '</textarea></label>' +
      (w.length ? '<div class="warns">' + w.map(x => '<span class="pill warn">⚠️ ' + esc(x) + '</span>').join('') + '</div>' : '<span class="pill ok">✓ Aucun point à corriger</span>') +
      '</div><div class="col">' +
      '<label class="f"><span>🎥 Prompt Grok Imagine <span class="h">(anglais, 6 s)</span></span><textarea class="mono" data-cf="grok" rows="9">' + esc(c.grok) + '</textarea><span class="wc">' + words + ' mots</span></label>' +
      '<label class="f">🔊 Bruitage clé<input type="text" data-cf="sfx" value="' + esc(c.sfx) + '"></label>' +
      (e.voiceOver ? '<label class="f"><span>🎙️ Voix off <span class="h">(anglais, 8 à 14 mots)</span></span><div class="row" style="flex-wrap:nowrap"><input type="text" data-cf="vo" value="' + esc(c.vo || '') + '" placeholder="Your cookies keep spreading? Watch this."><button class="btn sm" data-vo="' + i + '" title="Générer et écouter">' + (S.busy['vo' + i] ? '<span class="spin"></span>' : '▶') + '</button></div></label>' : '') +
      (i === 0 ? '<button class="btn gold" data-act="hooks"' + (S.busy.hooks ? ' disabled' : '') + '>' + (S.busy.hooks ? '<span class="spin"></span> ChatGPT cherche 3 hooks…' : '🎣 3 hooks de fou au choix') + '</button>' : '') +
      '<div class="row"><input type="text" id="rwInstr" placeholder="' + (i === 0 ? 'Ex. hook encore plus choc, plus drôle…' : 'Ex. plus drôle, Coco fait tomber la farine…') + '" style="flex:1;min-width:180px"><button class="btn" data-act="rewrite"' + (S.busy.rw ? ' disabled' : '') + '>' + (S.busy.rw ? '<span class="spin"></span>' : '↻') + ' Réécrire ce clip</button></div>' +
      '<div class="chips">' + (i === 0 ? ['Plus simple', 'Hook plus choc', 'Plus drôle', 'Plus gourmand'] : ['Plus simple', 'Plus drôle', 'Plus clair']).map(x => '<button class="chip" data-quick="' + esc(x) + '" style="padding:5px 12px;font-size:.8rem">⚡ ' + x + '</button>').join('') + '</div>' +
      '<div class="row"><button class="btn sm" data-act="copyImg">Copier le prompt image</button><button class="btn sm" data-act="copyGrok">Copier le prompt Grok</button><button class="btn sm ghost" data-act="review"' + (S.busy.review ? ' disabled' : '') + '>' + (S.busy.review ? '<span class="spin"></span> Relecture…' : '🔎 Relire tout avec ChatGPT') + '</button></div>' +
      '<p class="tiny muted">Références jointes à l\'image : ' + refs.join(', ') + '.</p></div></div>';
  }

  function layoutFlow() {
    const cards = $$('#flow .card3d'); const s = S.sel;
    cards.forEach((c, i) => {
      const d = i - s, ad = Math.abs(d);
      c.classList.toggle('on', d === 0);
      c.style.transform = d === 0 ? 'translateZ(60px)' : 'translateX(' + (d * 215) + 'px) translateZ(' + (-140 - ad * 70) + 'px) rotateY(' + (d < 0 ? 42 : -42) + 'deg)';
      c.style.zIndex = String(50 - ad); c.style.opacity = ad > 3 ? '0' : String(1 - ad * 0.18); c.style.filter = d === 0 ? 'none' : 'brightness(' + (0.75 - ad * 0.08) + ')';
    });
  }

  // ------------------------------------------------------------------ Images (ChatGPT)
  function queueTiles(kind) {
    const g = S.gpt; if (!g || !g.queue || !g.queue.length) return '';
    const items = g.queue;
    const done = items.filter(q => q.state === 'faite').length;
    return '<div class="glass pad col" style="margin-bottom:18px"><div class="queue"><div><div class="live">' + (g.running ? '<span class="dot"></span>ChatGPT travaille' : '✓ File terminée') + ' <span class="muted small" style="font-weight:700">· ' + esc(g.step || '') + '</span></div>' +
      '<div class="prog"><i style="width:' + Math.round(done / items.length * 100) + '%"></i></div></div>' +
      '<div class="row">' + (g.running ? (g.paused ? '<button class="btn sm" data-act="gptResume">▶ Reprendre</button>' : '<button class="btn sm" data-act="gptPause">⏸ Pause</button>') + '<button class="btn sm red" data-act="gptStop">■ Arrêter</button>' : '') + '<button class="btn sm ghost" data-act="toggleDock">' + (S.dockOpen ? 'Masquer la page' : '👁 Voir la page ChatGPT') + '</button></div></div>' +
      '<div class="tiles">' + items.map((q, k) => {
        const st = q.state === 'faite' ? 'done' : q.state === 'en cours' ? 'run' : q.state === 'annulée' ? 'fail' : 'wait';
        const m = /^img-/.test(q.id) ? q.id.split('-') : null; const i = m ? Number(m[m.length - 2]) : -1;
        const im = st === 'done' && i >= 0 && S.media && S.media.clips[i] ? (S.media.clips[i].candidates.slice(-1)[0] || S.media.clips[i].kept) : null;
        return '<div class="tile ' + st + '">' + (im ? '<img src="' + src(im) + '" alt="">' : '') + '<span class="st pill ' + (st === 'done' ? 'ok' : st === 'run' ? 'warn' : '') + '">' + (st === 'done' ? '✓' : st === 'run' ? '⏳' : st === 'fail' ? '✕' : (k + 1)) + '</span>' + (st === 'run' ? '<div class="bars"><i></i><i></i><i></i></div>' : '') + '<span class="lab">' + esc(q.label || '') + '</span>' + (st === 'wait' && g.running ? '<button class="btn sm ghost" data-cancel="' + esc(q.id) + '" style="position:absolute;right:4px;top:4px;z-index:4;padding:2px 8px">✕</button>' : '') + '</div>';
      }).join('') + '</div></div>';
  }

  // Barre de progression + temps restant (approximatif)
  function etaBar(key, done, total, partial, perItemSec) {
    S.eta = S.eta || {}; const t = S.eta[key] = S.eta[key] || { t0: Date.now(), d0: done };
    const frac = total ? Math.min(1, (done + (partial || 0)) / total) : 0;
    const elapsed = (Date.now() - t.t0) / 1000; const made = (done - t.d0) + (partial || 0);
    const per = made >= 0.4 ? elapsed / made : perItemSec; const left = Math.max(0, (total - done - (partial || 0)) * per);
    const txt = left < 45 ? 'moins d\'1 min' : '~' + Math.round(left / 60) + ' min';
    return '<div style="flex-basis:100%"><div style="height:8px;border-radius:8px;background:rgba(255,255,255,.08);overflow:hidden"><i style="display:block;height:100%;width:' + Math.round(frac * 100) + '%;background:linear-gradient(90deg,var(--basil),var(--gold));transition:width .6s"></i></div><div class="small muted" style="margin-top:5px;font-weight:700">' + Math.round(frac * 100) + ' % · temps restant ' + txt + '</div></div>';
  }
  // Mise à jour « sur place » : seules les tuiles qui changent sont remplacées (le reste ne bouge pas, les vidéos en lecture continuent)
  function live() {
    const vw = $('.view'); if (!vw || (S.view !== 'images' && S.view !== 'videos')) return;
    const tmp = document.createElement('div'); tmp.innerHTML = S.view === 'images' ? vImages() : vVideos();
    const A = [...vw.children], B = [...tmp.children];
    if (A.length !== B.length) { return soft(); }
    const noAnim = (el) => { el.style.animation = 'none'; el.querySelectorAll('.station').forEach(x => x.style.animation = 'none'); return el; };
    for (let k = 0; k < A.length; k++) {
      const a = A[k], b = B[k];
      if (a.classList.contains('stations') && b.classList.contains('stations')) {
        if (a.children.length !== b.children.length) { a.replaceWith(noAnim(b)); continue; }
        [...b.children].forEach((nb, j) => {
          const na = a.children[j];
          if (na.dataset.sig !== nb.dataset.sig) { nb.style.animation = 'none'; na.replaceWith(nb); }
          else { const t1 = na.querySelector('.stepTxt'), t2 = nb.querySelector('.stepTxt'); if (t1 && t2 && t1.textContent !== t2.textContent) t1.textContent = t2.textContent; }
        });
      } else if (a.outerHTML !== b.outerHTML && !a.contains(document.activeElement)) { a.replaceWith(noAnim(b)); }
    }
  }

  function imgStatus() {
    const g = S.gpt; if (!g || !g.running) { if (S.eta) delete S.eta.img; return ''; }
    const items = g.queue || []; const done = items.filter(q => q.state === 'faite').length;
    return '<div class="glass pad" style="margin-bottom:18px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div class="live" style="flex:1;min-width:200px"><span class="dot"></span>ChatGPT travaille <span class="muted small" style="font-weight:700">· ' + done + '/' + items.length + ' · ' + esc(g.step || '') + '</span></div>' +
      (g.paused ? '<button class="btn sm" data-act="gptResume">▶ Reprendre</button>' : '<button class="btn sm" data-act="gptPause">⏸ Pause</button>') + '<button class="btn sm red" data-act="gptStop">■ Stopper</button><button class="btn sm ghost" data-act="toggleDock">' + (S.dockOpen ? 'Masquer la page' : '👁 Voir la page ChatGPT') + '</button>' + etaBar('img', done, items.length, 0, 70) + '</div>';
  }
  function vImages() {
    const e = ep(); const clips = e.clips || [];
    if (!clips.length) return '<div class="empty"><div style="font-size:46px">📝</div><h2>Écris d\'abord le storyboard</h2><button class="btn gold" data-go="storyboard">Aller au storyboard</button></div>';
    const M = i => (S.media && S.media.clips[i]) || { candidates: [] };
    const missing = clips.map((_, i) => i).filter(i => !M(i).kept && !M(i).candidates.length);
    const pending = clips.map((_, i) => i).filter(i => !M(i).kept && M(i).candidates.length);
    const allKept = clips.every((_, i) => M(i).kept);
    const busyIdx = i => S.gpt && S.gpt.running && (S.gpt.queue || []).some(q => q.state !== 'faite' && q.state !== 'annulée' && q.id.indexOf('img-' + e.id + '-' + i + '-') === 0);
    const libOk = S.lib.personnages.length > 0;
    let h = '<div class="head"><div><div class="kicker">' + esc(tag(e)) + ' · Images</div><h1>Les images <span class="k">ChatGPT</span></h1><p>Une image par scène, avec les références jointes. <b>✓ Garder</b> si elle est bonne. <b>↻ Régénérer</b> supprime l\'image et en redemande une : écris avant ce qu\'il faut changer, ChatGPT l\'ajoute au prompt.</p></div>' +
      '<div class="row">' + (missing.length && !(S.gpt && S.gpt.running) ? '<button class="btn" data-act="recoverImgs" title="Les images sont dans ChatGPT mais pas ici ? Récupère-les toutes d\'un coup">📥 Récupérer depuis ChatGPT</button>' : '') + (missing.length ? '<button class="btn gold big" data-act="genAll">🖼️ Générer ' + (missing.length === clips.length ? 'les ' + clips.length + ' images' : 'les ' + missing.length + ' manquantes') + '</button>' : '') + '</div></div>';
    if (!libOk) h += '<div class="note" style="margin-bottom:16px">🧸 <span>Ajoute les images de référence de Basil, Coco et du décor dans <b>Bibliothèque</b> : elles sont jointes à chaque demande pour que les personnages restent identiques.</span></div>';
    h += imgStatus();
    h += '<div class="stations big">' + clips.map((c, i) => {
      const m = M(i); const last = m.candidates[m.candidates.length - 1]; const show = m.kept || last; const running = busyIdx(i);
      return '<div class="station glass ' + (running ? 'is-run' : m.kept ? 'is-kept' : last ? 'is-pend' : '') + '" data-sig="' + esc([m.kept, last, running].join('|')) + '" style="animation-delay:' + (i * 70) + 'ms"><div class="top"><span class="pill' + (i === 0 ? ' drama' : '') + '">' + (i === 0 ? 'HOOK' : i + 1) + '</span><b>' + esc(c.title || 'Scène ' + (i + 1)) + '</b></div>' +
        '<div class="frame' + (m.kept ? ' kept' : '') + (running ? ' loading' : '') + '" ' + (show && !running ? 'data-zoom="' + esc(show) + '"' : '') + '>' +
          (running ? '<span>ChatGPT dessine…</span><button class="btn sm" data-grab="' + i + '" style="position:absolute;bottom:12px;left:50%;transform:translateX(-50%);z-index:3" title="L\'image est prête dans ChatGPT mais pas ici ? Clique.">📥 Récupérer l\'image</button>' : m.kept ? '<img src="' + src(m.kept) + '" alt=""><span class="badge pill ok">✓ gardée</span>' : last ? '<img src="' + src(last) + '" alt=""><span class="badge pill warn">à valider</span>' : '<span>Pas encore d\'image</span>') + '</div>' +
        (running ? '' : (last && !m.kept ? '<button class="btn gold" data-keep="' + i + '" data-f="' + esc(last) + '">✓ Garder</button>' : '') +
          '<input type="text" class="imgfix" data-imgfix="' + i + '" placeholder="Que changer ? (facultatif)" value="' + esc((S.imgFix || {})[i] || '') + '">' +
          '<div class="row"><button class="btn sm" data-regen="' + i + '">↻ ' + (show ? 'Régénérer' : 'Générer') + '</button><button class="btn sm ghost" data-imp="' + i + '">Importer</button><button class="btn sm ghost" data-cpimg="' + i + '">Copier le prompt</button></div>') + '</div>';
    }).join('') + '</div>';
    const ready = clips.every((_, i) => M(i).kept || M(i).candidates.length);
    h += '<div class="glass pad" style="margin-top:22px;display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div><b>' + (ready ? 'Toutes les scènes ont leur image.' : 'Il manque encore ' + (clips.length - clips.filter((_, i) => M(i).kept || M(i).candidates.length).length) + ' image(s).') + '</b>' + (pending.length && ready ? '<div class="small muted">' + pending.length + ' pas encore gardée(s) : elles seront gardées en validant.</div>' : '') + '</div>' +
      '<button class="btn gold big" data-act="validateImgs"' + (ready ? '' : ' disabled') + '>✅ Valider les images · générer les vidéos</button></div>';
    return h;
  }

  // ------------------------------------------------------------------ Vidéos (Grok Imagine)
  function vidStatus() {
    const g = S.vid; if (!g || !g.running) { if (S.eta) delete S.eta.vid; return ''; }
    return '<div class="glass pad" style="margin-bottom:18px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div class="live" style="flex:1;min-width:200px"><span class="dot"></span>Grok travaille <span class="muted small" style="font-weight:700">· ' + (g.done || 0) + '/' + (g.total || 0) + ' · ' + esc(g.step || '') + '</span></div>' +
      '<button class="btn sm red" data-act="stopVids">■ Stopper</button><button class="btn sm ghost" data-act="toggleDockGrok">' + (S.dockOpen && S.ai === 'grok' ? 'Masquer la page' : '👁 Voir la page Grok') + '</button>' + etaBar('vid', g.done || 0, g.total || 0, (g.pct || 0) / 100, 110) + '</div>';
  }
  function vVideos() {
    const e = ep(); const clips = e.clips || [];
    if (!clips.length) return vImages();
    const M = i => (S.media && S.media.clips[i]) || { candidates: [], clipCands: [] };
    const lastC = i => (M(i).clipCands || []).slice(-1)[0];
    const busy = i => S.vid && S.vid.running && (S.vid.queue || []).some(q => q.i === i && q.state !== 'faite' && q.state !== 'échec' && q.state !== 'annulée');
    const noImg = clips.map((_, i) => i).filter(i => !M(i).kept);
    const missing = clips.map((_, i) => i).filter(i => M(i).kept && !M(i).clip && !lastC(i) && !busy(i));
    let h = '<div class="head"><div><div class="kicker">' + esc(tag(e)) + ' · Vidéos</div><h1>Les clips <span class="k">Grok Imagine</span></h1><p>Un clip de 6 s par scène : l\'image de la scène sert de <b>Référence</b>, avec @Décor, @Coco et @Basil. <b>✓ Garder</b> ou <b>↻ Régénérer</b> (avec « Que changer ? » si besoin).</p></div>' +
      '<div class="row">' + (missing.length ? '<button class="btn gold big" data-act="genVids">🎬 Générer ' + (missing.length === clips.length ? 'les ' + clips.length + ' vidéos' : 'les ' + missing.length + ' manquantes') + '</button>' : '') + '</div></div>';
    if (noImg.length) h += '<div class="note" style="margin-bottom:16px">🖼️ <span>Il manque l\'image gardée pour ' + noImg.length + ' scène(s) : valide d\'abord les images.</span></div>';
    h += vidStatus();
    h += '<div class="stations big">' + clips.map((c, i) => {
      const m = M(i); const show = m.clip || lastC(i); const run = busy(i);
      return '<div class="station glass ' + (run ? 'is-run' : m.clip ? 'is-kept' : lastC(i) ? 'is-pend' : '') + '" data-sig="' + esc([m.clip, lastC(i), run, m.kept].join('|')) + '" style="animation-delay:' + (i * 70) + 'ms"><div class="top"><span class="pill' + (i === 0 ? ' drama' : '') + '">' + (i === 0 ? 'HOOK' : i + 1) + '</span><b>' + esc(c.title || 'Clip ' + (i + 1)) + '</b><span class="pill">' + P.tc(i) + '</span></div>' +
        '<div class="frame' + (m.clip ? ' kept' : '') + (run ? ' loading' : '') + '">' +
          (run ? (m.kept ? '<img src="' + src(m.kept) + '" alt="" style="opacity:.35">' : '') + '<span style="position:absolute;inset:auto 10px 14px;z-index:2;font-weight:700">⏳ Grok génère…<br><span class="small muted stepTxt">' + esc(((S.vid && S.vid.queue || []).find(q => q.i === i && q.state === 'en cours') ? (S.vid.step || '') : 'en attente dans la file')) + '</span></span>' : show ? '<video src="' + src(show) + '" controls loop playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover"></video><span class="badge pill ' + (m.clip ? 'ok' : 'warn') + '" style="pointer-events:none">' + (m.clip ? '✓ gardée' : 'à valider') + '</span>' : (m.kept ? '<img src="' + src(m.kept) + '" alt="" style="opacity:.55"><span class="badge pill">image de départ</span>' : '<span>Image à générer d\'abord</span>')) + '</div>' +
        (run ? '' : (lastC(i) && !m.clip ? '<button class="btn gold" data-vkeep="' + i + '" data-f="' + esc(lastC(i)) + '">✓ Garder</button>' : '') +
          '<input type="text" class="imgfix" data-vidfix="' + i + '" placeholder="Que changer ? (facultatif)" value="' + esc((S.vidFix || {})[i] || '') + '">' +
          '<div class="row"><button class="btn sm" data-vregen="' + i + '"' + (m.kept ? '' : ' disabled') + '>↻ ' + (show ? 'Régénérer' : 'Générer') + '</button><button class="btn sm ghost" data-impclip="' + i + '">Importer</button>' + (!show ? '<button class="btn sm ghost" data-vgrab="' + i + '" title="La vidéo est dans Grok mais pas ici ? Prends celle qui est affichée dans le panneau Grok">📥 Depuis Grok</button>' : '') + '<button class="btn sm ghost" data-cpgrok="' + i + '">Copier le prompt</button></div>') + '</div>';
    }).join('') + '</div>';
    const ready = clips.every((_, i) => M(i).clip || lastC(i));
    h += '<div class="glass pad" style="margin-top:22px;display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap"><div><b>' + (ready ? 'Toutes les scènes ont leur vidéo.' : 'Il manque encore ' + clips.filter((_, i) => !(M(i).clip || lastC(i))).length + ' vidéo(s).') + '</b></div>' +
      '<button class="btn gold big" data-act="validateVids"' + (ready ? '' : ' disabled') + '>✅ Valider les vidéos · passer au montage</button></div>';
    return h;
  }

  // ------------------------------------------------------------------ Montage
  function vMontage() {
    const e = ep(); const clips = e.clips || [];
    const have = S.media ? S.media.clips.filter((c, i) => i < clips.length && c.clip).length : 0;
    const ready = clips.length && have === clips.length;
    const last = S.media && S.media.montages && S.media.montages.slice(-1)[0];
    let h = '<div class="head"><div><div class="kicker">' + esc(tag(e)) + ' · Montage</div><h1>Le <span class="k">montage</span></h1><p>Les clips dans l\'ordre, au format TikTok 1080×1920. Deux façons : ChatGPT monte la vidéo et l\'appli récupère son lien de téléchargement, ou montage direct sur le PC (FFmpeg, plus rapide).</p></div></div>';
    h += '<div class="glass pad col"><div class="row" style="justify-content:space-between"><h3>🎞️ La bobine · ' + have + '/' + clips.length + ' clips · ' + (clips.length * P.CLIP_SEC) + ' s</h3>' + (ready ? '<span class="pill ok">✓ prête</span>' : '<span class="pill warn">il manque ' + (clips.length - have) + ' clip(s)</span>') + '</div>' +
      '<div class="reel">' + clips.map((c, i) => { const m = (S.media && S.media.clips[i]) || {}; return '<div class="r"><div class="frame' + (m.clip ? ' kept' : '') + '">' + (m.clip ? '<video src="' + src(m.clip) + '" muted loop preload="metadata" data-hover></video>' : m.kept ? '<img src="' + src(m.kept) + '" style="opacity:.4">' : '') + '</div>' + (i === 0 ? 'HOOK' : 'Clip ' + (i + 1)) + '</div>'; }).join('') + '</div>' +
      '<div class="row"><button class="btn" data-act="music">🎵 ' + (S.music ? esc(S.music.split(/[\\/]/).pop()) : 'Choisir une musique') + '</button>' + (S.music ? '<button class="btn sm ghost" data-act="noMusic">Sans musique</button>' : '') + '</div>' +
      '<div class="row"><button class="btn gold big" data-act="montageGpt"' + (!ready || S.busy.mtg ? ' disabled' : '') + '>🤖 Monter avec ChatGPT</button><button class="btn big" data-act="montageLocal"' + (!ready || S.busy.mtg ? ' disabled' : '') + '>⚡ Monter sur le PC</button>' + (S.busy.mtg ? '<span class="live"><span class="dot"></span>' + esc(S.montageStep || 'Montage…') + '</span>' : '') + '</div></div>';
    if (e.voiceOver) {
      const male = Object.entries(P.VOICES).sort((a, b) => (a[0][1] === 'm' ? -1 : 1) - (b[0][1] === 'm' ? -1 : 1));
      h += '<div class="glass pad col" style="margin-top:18px"><div class="row" style="justify-content:space-between"><div><h3>🎙️ Voix off anglaise</h3><p class="small muted">Gratuite et illimitée, fabriquée sur le PC (Kokoro). Choisis la voix (clique pour écouter un exemple) : elle reste la même pour toutes les vidéos et elle est partagée avec ton pote. <b>Les voix de toutes les phrases sont créées toutes seules au moment du montage.</b></p></div></div>' +
        '<div class="voices">' + male.map(([k, v]) => '<button class="voice' + (voiceOf() === k ? ' on' : '') + '" data-voice="' + k + '"><b>' + esc(v.label) + (v.best ? ' ⭐' : '') + '</b><span class="tiny muted">' + esc(v.who) + '</span></button>').join('') + '</div>' +
        '<div class="row"><label class="f" style="width:260px">Vitesse : ' + speedOf().toFixed(2) + '×<input type="range" id="voSpeed" min="0.85" max="1.2" step="0.05" value="' + speedOf() + '"></label></div>' +
        '<details><summary class="small muted" style="cursor:pointer">Voir les phrases, refaire ou importer une voix une par une</summary><div class="row" style="margin:8px 0"><button class="btn sm" data-act="voAll">🎙️ Générer toutes les voix maintenant</button></div><div class="col" style="gap:8px">' + clips.map((c, i) => { const m = (S.media && S.media.clips[i]) || {}; const dur = (e.voDur || {})[i];
          return '<div class="vo-row"><span class="n">' + (i * P.CLIP_SEC) + 's</span><span class="small">' + (c.vo ? '« ' + esc(c.vo) + ' »' : '<span class="muted">Pas de phrase (storyboard)</span>') + (dur ? ' <span class="pill ' + (dur > 5.8 ? 'bad' : 'ok') + '">' + dur + ' s</span>' : '') + '</span><span class="row">' + (m.vo ? '<span class="pill ok">✓</span>' : '') + '<button class="btn sm" data-vo="' + i + '">' + (S.busy['vo' + i] ? '<span class="spin"></span>' : '▶ ' + (m.vo ? 'Refaire' : 'Générer')) + '</button><button class="btn sm ghost" data-impvo="' + i + '" title="Importer un fichier audio (ElevenLabs…)">📥 Importer</button></span></div>'; }).join('') + '</div><p class="tiny muted">Voix faite sur ElevenLabs ? Télécharge un fichier par phrase et importe-le sur la bonne ligne : il est calé tout seul au montage.</p></details></div>';
    }
    const cand = S.media && S.media.montageCand; S.mix = S.mix || { music: 0.35, voice: 1.6, clips: 0.55 };
    if (cand) h += '<div class="glass pad col" style="margin-top:18px;border-color:rgba(243,192,79,.6)"><div class="row" style="justify-content:space-between"><h3>🎞️ Montage à valider</h3><span class="pill warn">pas encore dans le Drive</span></div><div class="player"><video src="' + src(cand) + '" controls></video><div class="col"><p class="muted small">Regarde-le en entier. S\'il te plaît : <b>Valider</b> le range dans le dossier partagé (Drive). Sinon <b>Refaire</b> avec ce que tu veux changer. Un montage refusé n\'arrive jamais dans le Drive.</p>' +
      '<button class="btn gold big" data-act="mtgKeep">✅ Valider · ranger dans le Drive</button>' +
      '<input type="text" class="imgfix" id="mtgFix" placeholder="Que changer ? (ex. voix plus forte, musique plus basse…)" value="' + esc(S.mtgFix || '') + '">' +
      '<div class="row"><label class="f" style="width:150px">Voix : ' + S.mix.voice.toFixed(1) + '×<input type="range" id="mixVoice" min="0.8" max="2.4" step="0.1" value="' + S.mix.voice + '"></label><label class="f" style="width:150px">Son des clips : ' + Math.round(S.mix.clips * 100) + ' %<input type="range" id="mixClips" min="0" max="1" step="0.05" value="' + S.mix.clips + '"></label>' + (S.music ? '<label class="f" style="width:150px">Musique : ' + Math.round(S.mix.music * 100) + ' %<input type="range" id="mixMusic" min="0.05" max="0.8" step="0.05" value="' + S.mix.music + '"></label>' : '') + '</div>' +
      '<div class="row"><button class="btn" data-act="mtgRedo" data-m="local"' + (S.busy.mtg ? ' disabled' : '') + '>↻ Refaire sur le PC (réglages ci-dessus)</button><button class="btn" data-act="mtgRedo" data-m="gpt"' + (S.busy.mtg ? ' disabled' : '') + '>↻ Refaire avec ChatGPT (avec ma consigne)</button></div></div></div></div>';
    if (last) h += '<div class="glass pad" style="margin-top:18px;border-color:rgba(98,214,122,.6)"><div class="row" style="justify-content:space-between"><span class="pill ok">✓ Validé · dans le dossier partagé (Drive)</span></div><div class="player"><video src="' + src(last) + '" controls></video><div class="col"><div class="kicker">Résultat</div><h2>' + esc(last.split(/[\\/]/).pop()) + '</h2><p class="muted">Rangé dans le dossier « montage » de l\'épisode, donc aussi dans ton Drive partagé.</p><div class="row"><button class="btn" data-showfile="' + esc(last) + '">📂 Ouvrir le dossier</button></div></div></div></div>';
    if (last || S.media && S.media.montageCand || S.busy.pub || (e.pub && e.pub.title)) h += pubBlock(e);
    return h;
  }


  // ------------------------------------------------------------------ Publication : titre, description, hashtags, couverture
  function pubBlock(e) {
    const pub = e.pub || {}; const cv = (S.media && S.media.cover) || { candidates: [] };
    const cShow = cv.kept || (cv.candidates || []).slice(-1)[0];
    const running = S.busy.pub; const cvWait = !!(S.busy.pub && !cShow); const covQ = !!(S.gpt && S.gpt.running && (S.gpt.queue || []).some(q => q.state !== 'faite' && q.state !== 'annulée' && String(q.id).indexOf('img-' + e.id + '-99-') === 0)); const covRun = !cShow && (cvWait || covQ);
    const field = (id, label, val, rows) => '<div class="col" style="gap:6px"><div class="row" style="justify-content:space-between"><b class="small">' + label + '</b><button class="btn sm ghost" data-cppub="' + id + '">Copier</button></div><textarea class="pubf" id="' + id + '" rows="' + rows + '">' + esc(val || '') + '</textarea></div>';
    let h = '<div class="glass pad col" style="margin-top:18px"><div class="row" style="justify-content:space-between"><div><h3>📣 Publication</h3><p class="small muted">Titre, description avec hashtags et couverture, prêts à copier-coller sur TikTok, Instagram et Facebook. Tout reste modifiable.</p></div>' +
      '<button class="btn gold" data-act="pubMake"' + (running ? ' disabled' : '') + '>' + (running ? '<span class="spin"></span> ChatGPT écrit…' : pub.title ? '↻ Réécrire titre + description' : '✨ Créer titre, description et couverture') + '</button></div>';
    if (pub.title || pub.description) {
      h += '<div class="pubgrid"><div class="col" style="gap:12px">' + field('pubTitle', '🏷️ Titre', pub.title, 2) + field('pubDesc', '📝 Description + hashtags', pub.description, 9) +
        '<button class="btn" data-cppub="all">📋 Tout copier (titre + description)</button></div>';
    } else h += '<div class="pubgrid"><div class="empty" style="min-height:120px">' + (running ? 'ChatGPT écrit le titre et la description…' : 'Pas encore de texte : il se crée tout seul quand tu cliques sur Monter.') + '</div>';
    h += '<div class="col" style="gap:8px;align-items:stretch"><b class="small">🖼️ Couverture</b><div class="frame' + (cv.kept ? ' kept' : '') + (covRun ? ' loading' : '') + '" style="min-height:260px;aspect-ratio:9/16;max-width:220px;margin:0 auto">' +
      (covRun ? '<span><span class="spin"></span> ' + (cvWait && !(e.pub && e.pub.title) ? 'La couverture arrive juste après le texte…' : 'ChatGPT dessine la couverture…') + '</span><div class="bars"><i></i><i></i><i></i></div>' : cShow ? '<img src="' + src(cShow) + '" alt="" data-zoom="' + esc(cShow) + '">' : '<span>Pas encore de couverture</span>') + '</div>' +
      (!covRun && cShow && !cv.kept ? '<button class="btn gold" data-ckeep="' + esc(cShow) + '">✓ Garder la couverture</button>' : '') +
      '<input type="text" class="imgfix" id="coverFix" placeholder="Que changer ? (facultatif)" value="' + esc(S.coverFix || '') + '">' +
      '<div class="row" style="justify-content:center"><button class="btn sm" data-act="coverRegen"' + (covRun ? ' disabled' : '') + '>↻ ' + (cShow ? 'Régénérer' : 'Générer') + '</button>' + (cShow ? '<button class="btn sm ghost" data-showfile="' + esc(cShow) + '">📂 Ouvrir</button>' : '') + '</div></div></div></div>';
    return h;
  }
  // Images présentes dans ChatGPT mais pas dans l'appli : on les récupère toutes, dans l'ordre
  async function recoverImgs(manual) {
    const e = ep(); const id = wvId('chatgpt'); if (!e || !id) return 0;
    try { const r = await bc.recoverImages(id, e.id); await loadMedia(); if (S.view === 'images') soft(); if (manual) toast(r.saved ? '📥 ' + r.saved + ' image(s) récupérée(s) depuis ChatGPT' : 'Rien de plus à récupérer (' + r.found + ' image(s) vue(s) dans ChatGPT)'); return r.saved || 0; }
    catch (x) { if (manual) toast('⚠️ ' + x.message); return 0; }
  }
  async function genPublication(force) {
    const e = ep(); if (!e) return; if (S.busy.pub) return;
    if (!wvId('chatgpt')) { S.dockOpen = true; S.ai = 'chatgpt'; dockSync(); return toast('Connecte-toi d\'abord à ChatGPT dans le panneau'); }
    S.busy.pub = true; if (S.view === 'montage') soft();
    try {
      if (force || !(e.pub && e.pub.title)) { const txt = await ask(P.publishPrompt(e), 'Publication', 'publish', 1); const r = P.parsePublish(txt); if (!r.title) throw new Error('Pas de titre dans la réponse de ChatGPT'); patch({ pub: r }, true); }
      // La couverture est indépendante : on ne la crée que s'il n'y en a aucune (au montage). « Réécrire » ne touche pas à une couverture existante.
      const cv = (S.media && S.media.cover) || { candidates: [] };
      if (!cv.kept && !(cv.candidates || []).length) await genCover(false);
    } catch (x) { err(x); }
    S.busy.pub = false; if (S.view === 'montage') soft();
  }
  async function genCover(again, fix) {
    const e = ep(); const id = wvId('chatgpt'); if (!id) return;
    try { await bc.genCover(id, e.id, !!again, fix || ''); } catch (x) { toast('⚠️ ' + x.message); }
  }

  // ------------------------------------------------------------------ Bibliothèque & réglages
  function vLibrary() {
    const sec = (kind, title, hint) => '<div class="glass pad col"><div class="row" style="justify-content:space-between"><div><h3>' + title + '</h3><p class="small muted">' + hint + '</p></div><button class="btn gold" data-libadd="' + kind + '">+ Ajouter</button></div>' +
      (S.lib[kind].length ? '<div class="libgrid">' + S.lib[kind].map((x, k) => '<div class="libitem tilt" style="animation-delay:' + (k * 60) + 'ms"><div class="im" style="background-image:url(\'' + src(x.file) + '\')"></div><div class="mt"><span>' + esc(x.name) + '</span><button class="btn sm ghost" data-librm="' + esc(x.file) + '" title="Retirer">✕</button></div></div>').join('') + '</div>' : '<div class="empty">Aucune image pour l\'instant.</div>') + '</div>';
    return '<div class="head"><div><div class="kicker">Références</div><h1>La <span class="k">bibliothèque</span></h1><p>Ces images sont jointes à chaque demande d\'image : ChatGPT reproduit exactement Basil, Coco et la cuisine. Le nom du fichier sert de nom (ex. « Basil », « Coco », « Cuisine »).</p></div></div><div class="col" style="gap:18px">' +
      sec('personnages', '🧸 Personnages', 'Basil et Coco, de face, en entier, fond simple.') + sec('decors', '🏡 Décors', 'La cuisine principale (le premier sert par défaut).') + '</div>';
  }
  function vSettings() {
    const st = S.info.settings || {};
    return '<div class="head"><div><div class="kicker">Réglages</div><h1>Le <span class="k">studio</span></h1></div></div><div class="col" style="gap:18px">' +
      '<div class="glass pad col"><h3>📁 Dossier partagé</h3><p class="small muted">Tout est rangé ici : épisodes, images, clips, montages. Mets-le dans <b>Google Drive pour ordinateur</b> (mode « flux » pour ne presque rien garder sur le PC) et partage-le avec ton pote : vous travaillez sur les mêmes épisodes, chacun de son côté, même si l\'autre a fermé l\'appli.</p>' +
      '<div class="row"><code style="background:rgba(0,0,0,.3);padding:8px 12px;border-radius:10px;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">' + esc(S.info.root || '') + '</code><button class="btn" data-act="pickRoot">Changer</button><button class="btn ghost" data-act="openRoot">Ouvrir</button></div></div>' +
      '<div class="glass pad col"><h3>🤖 Rythme de ChatGPT</h3><p class="small muted">Pause entre deux demandes, pour rester naturel et éviter les limites.</p><div class="row"><label class="f" style="width:160px">Minimum (s)<input type="number" min="2" id="pMin" value="' + esc(st.pauseMin || 8) + '"></label><label class="f" style="width:160px">Maximum (s)<input type="number" min="2" id="pMax" value="' + esc(st.pauseMax || 20) + '"></label></div></div>' +
      '<div class="glass pad col"><h3>🖥️ Mode compatibilité</h3><p class="small muted">À activer si une fenêtre reste <b>noire ou blanche</b> (connexion ChatGPT, Google…). L\'appli coupe l\'accélération graphique et redémarre. Un peu moins fluide, mais ça marche sur tous les PC.</p><div class="row"><span class="pill ' + (st.compat ? 'ok' : '') + '">' + (st.compat ? 'Activé' : 'Désactivé') + '</span><button class="btn sm" data-act="compat">' + (st.compat ? 'Désactiver et redémarrer' : 'Activer et redémarrer') + '</button></div></div>' +
      '<div class="glass pad col"><h3>✨ Mises à jour</h3><p class="small muted">L\'appli vérifie toute seule (au démarrage puis toutes les 30 min) et télécharge en arrière-plan. Quand c\'est prêt, un bouton apparaît en bas à gauche : un clic, l\'appli se ferme, se met à jour sans rien demander et se relance.</p><div class="row"><span class="pill">Version ' + esc(S.info.version || '') + '</span><button class="btn sm" data-act="checkUpdate">Vérifier maintenant</button></div></div></div>';
  }

  // ------------------------------------------------------------------ après rendu : effets
  function tiltAll(root) {
    $$('.tilt', root).forEach(el => {
      if (el._t) return; el._t = 1;
      el.addEventListener('mousemove', (ev) => { const r = el.getBoundingClientRect(); const x = (ev.clientX - r.left) / r.width - .5, y = (ev.clientY - r.top) / r.height - .5; el.style.transform = 'perspective(900px) rotateY(' + (x * 10) + 'deg) rotateX(' + (-y * 10) + 'deg) translateZ(6px)'; });
      el.addEventListener('mouseleave', () => { el.style.transform = ''; });
    });
  }
  function after() {
    tiltAll(document);
    if ($('#flow')) layoutFlow();
    // Propositions d'histoire lancées toutes seules (recette et histoire), une seule fois par épisode
    const e0 = ep();
    if (S.view === 'storyboard' && e0 && e0.kind !== 'astuce' && !(e0.clips || []).length && !(e0.ideas || []).length && !e0.autoIdeas && !S.busy.ideas && (e0.title || e0.steps || e0.ingredients) && wvId('chatgpt')) {
      patch({ autoIdeas: true }, true); setTimeout(() => { const b = $('[data-act="ideas"]'); if (b) b.click(); }, 400);
    }
    const pb = $('#pitchBox'); if (pb) pb.addEventListener('toggle', () => { S.pitchOpen = pb.open; });
    $$('video[data-hover]').forEach(v => { v.addEventListener('mouseenter', () => v.play().catch(() => {})); v.addEventListener('mouseleave', () => v.pause()); });
  }

  // ------------------------------------------------------------------ actions
  async function genStoryboard(fix) {
    const e = ep(); if (S.busy.sb) return; S.busy.sb = true; soft();
    try {
      const text = await ask(P.storyboardPrompt(e, { fix }), 'Storyboard · ' + (e.title || ''), 'storyboard', P.nClips(e));
      applyStoryboard(text);
    } catch (x) { err(x); }
    S.busy.sb = false; soft();
  }
  function applyStoryboard(text) {
    const r = P.parseStoryboard(text);
    if (!r.clips.length) throw new Error('Storyboard incomplet dans la réponse');
    const e = ep();
    patch({ clips: r.clips, logline: r.logline, title: e.title || r.title }, true);
    S.sel = 0; toast('Storyboard prêt : ' + r.clips.length + ' scènes ✓' + (r.changes ? ' · ' + r.changes : ''));
    if (ep().voiceOver && r.clips.some(P.voTooLong)) setTimeout(() => shortenVo(), 300);
  }
  // Voix off trop longues : ChatGPT les raccourcit tout seul (on ne touche qu'aux scènes concernées)
  async function shortenVo() {
    const e = ep(); const idx = (e.clips || []).map((c, i) => P.voTooLong(c) ? i : -1).filter(i => i >= 0);
    if (!idx.length || S.busy.vo) return; S.busy.vo = true; toast('🎙️ Voix off trop longue : ChatGPT la raccourcit…'); soft();
    try {
      const txt = await ask(P.shortenVoPrompt(e, idx), 'Voix off plus courtes', 'vo', idx.length);
      const m = P.parseShortVo(txt); const clips = (ep().clips || []).slice();
      for (const i of idx) if (m[i]) clips[i] = Object.assign({}, clips[i], { vo: m[i] });
      patch({ clips }, true); toast('🎙️ Voix off ajustées ✓');
    } catch (x) { err(x); }
    S.busy.vo = false; soft();
  }

  document.addEventListener('click', async (ev) => {
    const t = ev.target.closest('[data-go],[data-open],[data-act],[data-sel],[data-kind],[data-drama],[data-tone],[data-int],[data-n],[data-delep],[data-idea],[data-hook],[data-rw],[data-refchar],[data-refdecor],[data-vo],[data-impvo],[data-voice],[data-pickhook],[data-quick],[data-keep],[data-ckeep],[data-cppub],[data-vkeep],[data-vregen],[data-grab],[data-del],[data-redo],[data-regen],[data-imp],[data-cpimg],[data-zoom],[data-target],[data-cpgrok],[data-impclip],[data-delclip],[data-showimg],[data-libadd],[data-librm],[data-cancel],[data-showfile],[data-ai]');
    if (!t || t.closest('.modal')) return;
    const d = t.dataset; const e = ep();
    try {
      if (d.go) { S.view = d.go; if (['images', 'videos', 'montage', 'storyboard'].includes(d.go)) await loadMedia(); if (d.go === 'library' || d.go === 'images') await loadLib(); return render(); }
      if (d.delep) { ev.stopPropagation(); return confirmDelete(S.eps.find(x => x.id === d.delep)); }
      if (d.open) { S.epId = d.open; S.view = 'storyboard'; S.sel = 0; await loadMedia(); await loadLib(); return render(); }
      if (d.ai) { S.ai = d.ai; return dockSync(); }
      if (d.sel != null && !d.act) { S.sel = Number(d.sel); if (ev.target.closest('#flow')) { layoutFlow(); $('#editor').outerHTML = editor(e, S.sel); $$('#timeline .sg').forEach((x, k) => x.classList.toggle('on', k === S.sel)); saveUI(); return; } return soft(); }
      if (d.kind && e && S.view === 'storyboard') { patch({ kind: d.kind, nClips: P.nClips({ kind: d.kind, nClips: e.nClips }) }); return soft(); }
      if (d.drama) { patch({ drama: d.drama }); return soft(); }
      if (d.tone) { patch({ tone: d.tone }); return soft(); }
      if (d.int) { patch({ intensity: Number(d.int) }); return soft(); }
      if (d.n) { patch({ nClips: Number(d.n) }); return soft(); }
      if (d.idea != null) { const n = Number(d.idea); const x = e.ideas[n]; patch({ ideaPick: n, title: e.title ? e.title : x.title, drama: P.DRAMAS[x.drama] ? x.drama : e.drama, outline: 'Titre : ' + x.title + '\nHook (0–2 s) : ' + x.hook + '\n' + (x.scenes || []).map((t, k) => 'Scène ' + (k + 1) + ' (' + P.tc(k) + ') : ' + t).join('\n') }, true); return genStoryboard(); }
      if (d.hook) { patch({ hook: d.hook }); return soft(); }
      if (d.refchar) { const all = (S.lib.personnages || []).map(x => x.name); let cur = e.chars && e.chars.length ? e.chars.slice() : all.slice(); cur = cur.includes(d.refchar) ? cur.filter(x => x !== d.refchar) : cur.concat(d.refchar); patch({ chars: cur.length ? cur : all }); return soft(); }
      if (d.refdecor) { patch({ decor: d.refdecor }); return soft(); }
      if (d.rw != null) { S.sel = Number(d.rw); const inp = $('[data-rwi="' + d.rw + '"]'); return rewrite(inp ? inp.value : ''); }
      if (d.impvo != null) { const f = await bc.importVo(e.id, Number(d.impvo)); if (f) { markVo(Number(d.impvo)); await loadMedia(); toast('Voix du clip ' + (Number(d.impvo) + 1) + ' importée ✓'); soft(); } return; }
      if (d.vo != null) return speakClip(Number(d.vo), true);
      if (d.voice) { S.studio = await bc.setStudio({ voice: d.voice }); soft(); return previewVoice(d.voice); }
      if (d.quick) { $('#rwInstr').value = d.quick; return rewrite(); }
      if (d.keep != null) { const k = Number(d.keep); const others = ((S.media && S.media.clips[k]) || { candidates: [] }).candidates.filter(f => f !== d.f); await bc.keep(e.id, k, d.f); for (const f of others) { try { await bc.discard(f); } catch (_) {} } await loadMedia(); toast('Image gardée ✓'); return soft(); }
      if (d.del) { ev.stopPropagation(); await bc.discard(d.del); await loadMedia(); return soft(); }
      if (d.redo != null) { ev.stopPropagation(); await bc.discard(d.f); await loadMedia(); soft(); return genImgs([Number(d.redo)], true); }
      if (d.regen != null) return regenImg(Number(d.regen));
      if (d.ckeep) { const cv = (S.media && S.media.cover) || { candidates: [] }; const others = (cv.candidates || []).filter(f => f !== d.ckeep); await bc.keep(e.id, 99, d.ckeep); for (const f of others) { try { await bc.discard(f); } catch (_) {} } await loadMedia(); toast('Couverture gardée ✓'); return soft(); }
      if (d.cppub) { const p = e.pub || {}; return copy(d.cppub === 'all' ? [p.title, '', p.description].join('\n') : d.cppub === 'pubTitle' ? p.title : d.cppub === 'pubDesc' ? p.description : p.hashtags); }
      if (d.vkeep != null) { const k = Number(d.vkeep); const others = ((S.media && S.media.clips[k]) || { clipCands: [] }).clipCands.filter(f => f !== d.f); const kr = await bc.keepVideo(e.id, k, d.f); bump(kr); for (const f of others) { try { await bc.discard(f); } catch (_) {} } await loadMedia(); toast('Clip gardé ✓'); return soft(); }
      if (d.vregen != null) return regenVid(Number(d.vregen));
      if (d.grab != null) { ev.stopPropagation(); const id = wvId('chatgpt'); if (!id) return toast('Ouvre ChatGPT dans le panneau'); try { await bc.grabImage(id, e.id, Number(d.grab)); await loadMedia(); toast('Image récupérée ✓'); return soft(); } catch (x) { return toast(x.message); } }
      if (d.imp != null) { await bc.importImage(e.id, Number(d.imp)); await loadMedia(); return soft(); }
      if (d.cpimg != null) return copy(P.imagePrompt(e, Number(d.cpimg), ['Basil', 'Coco', 'le décor']));
      if (d.zoom && !ev.target.closest('button')) return lightbox(d.zoom);
      if (d.showimg) return lightbox(d.showimg);
      if (d.target != null) { S.grokTarget = { epId: e.id, i: Number(d.target) }; await bc.grokTarget(S.grokTarget); toast('Clip ' + (Number(d.target) + 1) + ' ciblé : télécharge la vidéo depuis Grok'); return soft(); }
      if (d.cpgrok != null) return copy(P.grokPrompt(e, Number(d.cpgrok)));
      if (d.vgrab != null) { const id = wvId('grok'); if (!id) return toast('Ouvre le panneau Grok d\'abord'); try { await bc.grabVideo(id, e.id, Number(d.vgrab)); await loadMedia(); soft(); toast('📥 Vidéo récupérée depuis Grok ✓'); } catch (x) { err(x); } return; }
      if (d.impclip != null) { const r = await bc.importClip(e.id, Number(d.impclip)); bump(r); const mm = S.media && S.media.clips[Number(d.impclip)]; if (mm && mm.clip) bump(mm.clip); await loadMedia(); const m2 = S.media && S.media.clips[Number(d.impclip)]; if (m2 && m2.clip) bump(m2.clip); return soft(); }
      if (d.delclip) { await bc.removeClip(d.delclip); await loadMedia(); return soft(); }
      if (d.libadd) { await bc.libAdd(d.libadd); await loadLib(); return soft(); }
      if (d.librm) { await bc.libRemove(d.librm); await loadLib(); return soft(); }
      if (d.cancel) { await bc.gptCancel(d.cancel); return; }
      if (d.showfile) return bc.show(d.showfile);
      switch (d.act) {
        case 'newEp': return newEpModal();
        case 'genSb': return genStoryboard();
        case 'search': {
          const q = (($('#searchQ') || {}).value || '').trim(); const more = d.more === '1';
          const cur = S.search && S.search.epId === e.id ? S.search : { epId: e.id, list: [], seen: [] };
          S.search = { epId: e.id, q, list: more ? cur.list : [], seen: cur.seen || [], busy: true }; soft();
          try {
            const L = P.parseSearch(await ask(P.searchPrompt(e.kind, q, S.search.seen.slice(-16)), 'Recherche d\'idées', 'search', 6)).slice(0, 8);
            if (!L.length) throw new Error('Aucune idée dans la réponse de ChatGPT');
            S.search = { epId: e.id, q, list: L, seen: S.search.seen.concat(L.map(x => x.title)), busy: false };
          } catch (x) { S.search.busy = false; err(x); }
          return soft();
        }
        case 'searchPick': {
          const it = (S.search && S.search.list || [])[Number(d.i)]; if (!it) return;
          const body = it.summary;
          if (e.kind === 'recette') await patch({ title: it.title, steps: body, ideas: [], ideaPick: null }, true); else await patch({ title: it.title, steps: body, ideas: [], ideaPick: null }, true);
          S.search = null; toast('Idée choisie ✓ · ChatGPT écrit le storyboard…'); soft();
          setTimeout(() => { const b = document.querySelector('[data-act="ideas"]'); if (b && !b.disabled) b.click(); }, 400); return;
        }
        case 'ideas': {
          if (S.busy.ideas) return;
          S.busy.ideas = true; soft();
          try { const L = P.parseProposals(await ask(P.ideasPrompt(e, (e.ideas || []).map(x => x.title)), 'Propositions', 'proposals', 3)).slice(0, 3); if (!L.length) throw new Error('Aucune proposition dans la réponse'); patch({ ideas: L, ideaPick: null }, true); }
          catch (x) { err(x); }
          S.busy.ideas = false; return soft();
        }
        case 'hooks': {
          S.busy.hooks = true; soft();
          try { const L = P.parseHooks(await ask(P.hooksPrompt(e), 'Hooks', 'hooks', 3)).slice(0, 3); if (!L.length) throw new Error('Aucun hook dans la réponse'); hooksModal(L); }
          catch (x) { err(x); }
          S.busy.hooks = false; return soft();
        }
        case 'voAll': return speakAll();
        case 'genVids': { const miss = (e.clips || []).map((_, i) => i).filter(i => S.media && S.media.clips[i] && S.media.clips[i].kept && !S.media.clips[i].clip && !(S.media.clips[i].clipCands || []).length); return genVids(miss, ''); }
        case 'stopVids': return bc.stopVideos();
        case 'toggleDockGrok': if (S.dockOpen && S.ai === 'grok') S.dockOpen = false; else { S.dockOpen = true; S.ai = 'grok'; } dockSync(); return soft();
        case 'validateVids': await keepAllClips(); patch({ vidValidated: true }, true); S.view = 'montage'; await loadMedia(); if (S.autoMode && wvId('chatgpt')) { toast('Vidéos validées ✓ · montage automatique'); return autoMontage(); } toast('Vidéos validées ✓ · place au montage'); return render();
        case 'validateImgs': await keepAllPending(); patch({ imgValidated: true }, true); S.view = 'videos'; await loadMedia(); toast('Images validées ✓ · place aux vidéos'); return render();
        case 'refine': {
          const r = ($('#refineTxt') || {}).value || ''; if (!r.trim()) return toast('Écris ce que tu veux changer');
          if (S.busy.ideas) return; S.refine = r; S.busy.ideas = true; soft();
          try { const L = P.parseProposals(await ask(P.ideasPrompt(e, [], r.trim(), e.ideas || []), 'Propositions affinées', 'proposals', 3)).slice(0, 3); if (!L.length) throw new Error('Aucune proposition dans la réponse'); patch({ ideas: L, ideaPick: null, notes: ((e.notes || '') + (e.notes ? '\n' : '') + r.trim()).slice(-600) }, true); S.refine = ''; }
          catch (x) { err(x); }
          S.busy.ideas = false; return soft();
        }
        case 'shortVo': return shortenVo();
        case 'rescue': return rescue();
        case 'toggleAuto': S.autoMode = !S.autoMode; saveUI(); return soft();
        case 'autoStop': return stopAuto();
        case 'autoClose': S.auto = null; renderAuto(); return;
        case 'stopAll': return stopAll();
        case 'ideasClear': patch({ ideas: [], ideaPick: null }); return soft();
        case 'togglePitch': S.pitchOpen = !S.pitchOpen; return soft();
        case 'validateSb': {
          patch({ sbValidated: true, clips: (e.clips || []).map(c => Object.assign({}, c, { ok: true })) }, true);
          S.view = 'images'; await loadMedia(); await loadLib(); render();
          if (S.autoMode) return startAuto();
          const miss = (e.clips || []).map((_, i) => i).filter(i => !(S.media && S.media.clips[i] && (S.media.clips[i].kept || S.media.clips[i].candidates.length)));
          if (miss.length) await genImgs(miss, false); return;
        }
        case 'toggleVo': patch({ voiceOver: !e.voiceOver }); return soft();
        case 'copySbPrompt': return copy(P.storyboardPrompt(e));
        case 'pasteSb': {
          const txt = await navigator.clipboard.readText().catch(() => '') || prompt('Colle la réponse de ChatGPT :') || '';
          if (txt) { applyStoryboard(txt); soft(); } return;
        }
        case 'prev': S.sel = Math.max(0, S.sel - 1); layoutFlow(); $('#editor').outerHTML = editor(e, S.sel); $$('#timeline .sg').forEach((x, k) => x.classList.toggle('on', k === S.sel)); return saveUI();
        case 'next': S.sel = Math.min((e.clips || []).length - 1, S.sel + 1); layoutFlow(); $('#editor').outerHTML = editor(e, S.sel); $$('#timeline .sg').forEach((x, k) => x.classList.toggle('on', k === S.sel)); return saveUI();
        case 'rewrite': return rewrite();
        case 'review': {
          S.busy.review = true; soft();
          try { applyStoryboard(await ask(P.reviewPrompt(e), 'Relecture', 'storyboard', (e.clips || []).length)); } catch (x) { err(x); }
          S.busy.review = false; return soft();
        }
        case 'copyImg': return copy(P.imagePrompt(e, S.sel, ['Basil', 'Coco', 'le décor']));
        case 'copyGrok': return copy(P.grokPrompt(e, S.sel));
        case 'genAll': { const miss = (e.clips || []).map((_, i) => i).filter(i => !(S.media && S.media.clips[i] && S.media.clips[i].kept)); return genImgs(miss, false); }
        case 'gptPause': return bc.gptPause();
        case 'gptResume': return bc.gptResume();
        case 'gptStop': return bc.gptStop();
        case 'toggleDock': S.dockOpen = !S.dockOpen; dockSync(); const o2 = $('#aiOrb'); if (o2) o2.outerHTML = aiOrbHtml(); return S.view === 'images' ? soft() : null;
        case 'openGrok': S.dockOpen = true; S.ai = 'grok'; return dockSync();
        case 'music': { const f = await bc.pickMusic(); if (f) { S.music = f; soft(); } return; }
        case 'noMusic': S.music = null; return soft();
        case 'mtgKeep': { await bc.keepMontage(e.id, S.media.montageCand); await loadMedia(); toast('Montage validé ✓ rangé dans le Drive'); return soft(); }
        case 'recoverImgs': return recoverImgs(true);
        case 'pubMake': return genPublication(true);
        case 'coverRegen': { const cv = (S.media && S.media.cover) || { candidates: [] }; const fix = ($('#coverFix') ? $('#coverFix').value : '').trim(); S.coverFix = ''; for (const f of (cv.candidates || []).concat(cv.kept ? [cv.kept] : [])) { try { await bc.discard(f); } catch (_) {} } await loadMedia(); soft(); return genCover(true, fix); }
        case 'mtgRedo': {
          const fix = ($('#mtgFix') ? $('#mtgFix').value : S.mtgFix || '').trim(); S.mtgFix = fix;
          const gptM = d.m === 'gpt'; S.busy.mtg = true; S.montageStep = 'Démarrage…'; soft();
          try {
            const o = { music: S.music, fix, voiceVolume: S.mix.voice, clipVolume: S.mix.clips, musicVolume: S.mix.music };
            if (!gptM && e.voiceOver) await autoVoices();
            const r = gptM ? await bc.gptMontage(wvId('chatgpt'), e.id, o) : await bc.runMontage(e.id, o);
            toast('Nouveau montage prêt ✓');
          } catch (x) { err(x); }
          S.busy.mtg = false; await loadMedia(); return soft();
        }
        case 'montageLocal': case 'montageGpt': {
          S.busy.mtg = true; S.montageStep = 'Démarrage…'; soft();
          if (d.act === 'montageLocal') genPublication(false); // titre, description et couverture se font pendant le montage
          try {
            if (e.voiceOver) await autoVoices();
            const r = d.act === 'montageGpt' ? await bc.gptMontage(wvId('chatgpt'), e.id, { music: S.music }) : await bc.runMontage(e.id, { music: S.music });
            toast('Vidéo prête ✓ ' + (r.duration ? Math.round(r.duration) + ' s' : '')); if (d.act === 'montageGpt') genPublication(false);
          } catch (x) { err(x); }
          S.busy.mtg = false; await loadMedia(); return soft();
        }
        case 'compat': { await bc.setCompat(!(S.info.settings || {}).compat); return; }
        case 'retryRoot': { const ok = await bc.retryRoot(); S.info = await bc.info(); await loadEps(); toast(ok ? 'Dossier retrouvé ✓' : 'Toujours introuvable : Drive est-il démarré ?'); return soft(); }
        case 'pickRoot': { const r = await bc.pickRoot(); if (r) { S.info = await bc.info(); await loadEps(); toast('Dossier changé ✓'); soft(); } return; }
        case 'openRoot': return bc.open(S.info.root);
        case 'installUpdate': toast('Mise à jour en cours, l\'appli va se relancer…'); return bc.installUpdate();
        case 'checkUpdate': { const r = bc.checkUpdate ? await bc.checkUpdate() : null; if (r && r.dev) return toast('Version de développement : pas de mise à jour automatique'); if (r && r.error) return toast('⚠️ ' + r.error); if (r && r.version && r.version !== S.info.version) { S.update = S.update || { state: 'download', version: r.version }; renderNav(); return toast('Version ' + r.version + ' trouvée : téléchargement…'); } return toast('Tu as la dernière version ✓ (' + S.info.version + ')'); }
      }
    } catch (x) { err(x); }
  });

  // Secours : récupère la réponse affichée dans ChatGPT et la range au bon endroit
  // ■ Stopper : arrête ChatGPT et tout ce qui attend une réponse
  async function stopAll() {
    try { await bc.gptStop(); } catch (_) {}
    if (S.cancelAsk) try { S.cancelAsk(); } catch (_) {}
    for (const k of Object.keys(S.busy)) S.busy[k] = false;
    toast('■ Arrêté'); soft();
  }

  async function rescue() {
    const id = wvId('chatgpt'); if (!id) return toast('Ouvre le panneau ChatGPT');
    const o = await bc.gptLastText(id) || {}; const txt = (o.last && o.last.length > 40 ? o.last + '\n' : '') + (o.full || '');
    try {
      if (S.busy.ideas || P.complete('proposals', txt, 1)) { const L = P.parseProposals(txt).slice(0, 3); if (L.length) { patch({ ideas: L, ideaPick: null }, true); S.busy.ideas = false; toast('Propositions récupérées ✓'); return soft(); } }
      if (S.busy.hooks) { const L = P.parseHooks(txt); if (L.length) { S.busy.hooks = false; hooksModal(L.slice(0, 3)); return soft(); } }
      if (S.busy.rw) { const c = P.parseClip(txt); if (c.image) { setClip(S.sel, Object.assign(c, { ok: false })); S.busy.rw = false; toast('Scène récupérée ✓'); return soft(); } }
      const r = P.parseStoryboard(txt); if (r.clips.length) { applyStoryboard(txt); S.busy.sb = false; S.busy.review = false; return soft(); }
    } catch (_) {}
    toast('⚠️ Pas encore de réponse complète dans ChatGPT');
  }

  async function rewrite(instr) {
    const e = ep(); const i = S.sel; S.busy.rw = i + 1; soft();
    try {
      const c = P.parseClip(await ask(P.clipRewritePrompt(e, i, instr != null ? instr : (($('#rwInstr') || {}).value || '')), 'Scène ' + (i + 1), 'clip', 1));
      setClip(i, Object.assign(c, { ok: false })); toast('Clip ' + (i + 1) + ' réécrit ✓');
    } catch (x) { err(x); }
    S.busy.rw = false; soft();
  }
  async function genImgs(indexes, again, fix) {
    const e = ep(); if (!indexes.length) return;
    const id = wvId('chatgpt'); if (!id) { S.dockOpen = true; dockSync(); return toast('Connecte-toi d\'abord à ChatGPT dans le panneau'); }
    const r = await bc.genImages(id, e.id, indexes, !!again, fix || '');
    toast(r.queued ? indexes.length + ' image(s) ajoutée(s) à la file' : 'ChatGPT démarre : ' + indexes.length + ' image(s)');
  }
  async function genVids(indexes, fix) {
    const e = ep(); if (!indexes.length) return;
    const id = wvId('grok'); if (!id) { S.dockOpen = true; S.ai = 'grok'; dockSync(); return toast('Ouvre le panneau Grok et connecte-toi d\'abord'); }
    try { const r = await bc.genVideos(id, e.id, indexes, fix || ''); toast(r.queued ? indexes.length + ' vidéo(s) ajoutée(s) à la file' : 'Grok démarre : ' + indexes.length + ' vidéo(s)'); } catch (x) { toast('⚠️ ' + x.message); }
  }
  async function regenVid(i) {
    const m = (S.media && S.media.clips[i]) || { clipCands: [] };
    const fix = ((S.vidFix || {})[i] || '').trim();
    for (const f of (m.clipCands || []).concat(m.clip ? [m.clip] : [])) { try { await bc.discard(f); } catch (_) {} }
    if (S.vidFix) delete S.vidFix[i];
    await loadMedia(); render();
    return genVids([i], fix);
  }
  async function keepAllClips() {
    const e = ep();
    for (let i = 0; i < (e.clips || []).length; i++) {
      const m = (S.media && S.media.clips[i]) || { clipCands: [] };
      if (!m.clip && (m.clipCands || []).length) { const last = m.clipCands[m.clipCands.length - 1]; bump(await bc.keepVideo(e.id, i, last)); for (const f of m.clipCands.slice(0, -1)) { try { await bc.discard(f); } catch (_) {} } }
    }
    await loadMedia();
  }

  // ------------------------------------------------------------------ MODE AUTO : storyboard validé → images → vidéos → montage
  function autoSwitch() {
    return '<button class="autosw' + (S.autoMode ? ' on' : '') + '" data-act="toggleAuto" title="Images, vidéos et montage s\'enchaînent tout seuls"><span class="knob"></span><span><b>🚀 Mode auto</b><small>' + (S.autoMode ? 'activé : images → vidéos, tu vérifies, puis montage auto' : 'désactivé : tu valides chaque étape') + '</small></span></button>';
  }
  const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));
  async function waitIdle(isRunning, label) {
    const a = S.auto; let t = 0;
    while (!isRunning() && t < 25 && a && !a.cancel) { await sleepMs(1000); t++; }   // le temps que ça démarre
    while (isRunning() && a && !a.cancel) await sleepMs(1500);
    await sleepMs(1200); // laisse arriver les derniers fichiers
  }
  function autoSet(stage, text) { if (!S.auto) return; S.auto.stage = stage; if (text !== undefined) S.auto.text = text; renderAuto(); }
  async function startAuto() {
    const e = ep(); if (!e) return;
    if (S.auto && S.auto.running) return toast('Le mode auto est déjà en cours');
    if (!wvId('chatgpt')) { S.dockOpen = true; S.ai = 'chatgpt'; dockSync(); return toast('Connecte-toi d\'abord à ChatGPT dans le panneau'); }
    if (!wvId('grok')) { S.dockOpen = true; S.ai = 'grok'; dockSync(); return toast('Connecte-toi d\'abord à Grok dans le panneau'); }
    S.auto = { epId: e.id, running: true, cancel: false, stage: 'images', text: 'Démarrage…', done: {} };
    renderAuto();
    const A = S.auto; const N = () => (ep().clips || []).length; const M = (i) => (S.media && S.media.clips[i]) || { candidates: [], clipCands: [] };
    const idx = () => Array.from({ length: N() }, (_, i) => i);
    try {
      // 1 · IMAGES (validées automatiquement)
      S.view = 'images'; render();
      for (let pass = 0; pass < 3 && !A.cancel; pass++) {
        await loadMedia(); const miss = idx().filter(i => !M(i).kept && !M(i).candidates.length);
        if (!miss.length) break;
        if (pass) { autoSet('images', 'Je récupère les images déjà dans ChatGPT…'); await recoverImgs(false); await loadMedia(); if (!idx().filter(i => !M(i).kept && !M(i).candidates.length).length) break; }
        autoSet('images', pass ? 'Images manquantes : nouvel essai…' : 'ChatGPT crée les images…');
        await genImgs(miss, false); await waitIdle(() => S.gpt && S.gpt.running); await loadMedia();
      }
      if (A.cancel) throw new Error('arrêté');
      await loadMedia(); if (idx().some(i => !M(i).kept && !M(i).candidates.length)) throw new Error('Il manque des images après 3 essais : regarde la page ChatGPT');
      await keepAllPending(); A.done.images = true; renderNav();
      // 2 · VIDÉOS (validées automatiquement)
      autoSet('videos', 'Grok crée les vidéos…'); S.view = 'videos'; await loadMedia(); render();
      for (let pass = 0; pass < 3 && !A.cancel; pass++) {
        await loadMedia(); const miss = idx().filter(i => M(i).kept && !M(i).clip && !(M(i).clipCands || []).length);
        if (!miss.length) break;
        autoSet('videos', pass ? 'Vidéos manquantes : nouvel essai…' : 'Grok crée les vidéos…');
        await genVids(miss, ''); await waitIdle(() => S.vid && S.vid.running); await loadMedia();
      }
      if (A.cancel) throw new Error('arrêté');
      await loadMedia(); if (idx().some(i => !M(i).clip && !(M(i).clipCands || []).length)) throw new Error('Il manque des vidéos après 3 essais : regarde la page Grok');
      // Les vidéos restent « à valider » : c'est toi qui les vérifies. Dès que tu valides, le montage part tout seul.
      A.running = false; A.stage = 'verif'; A.text = 'Vidéos prêtes : vérifie-les (Régénérer si besoin), puis clique « Valider » : le montage et la publication se lancent tout seuls.';
      S.view = 'videos'; await loadMedia(); render(); renderAuto(); toast('🎬 Vidéos prêtes : à toi de vérifier');
    } catch (x) {
      A.running = false; A.stage = A.cancel ? 'arrêté' : 'erreur'; A.text = A.cancel ? 'Arrêté. Ce qui est déjà fait est gardé.' : String(x.message || x); renderAuto();
    }
  }
  // Après validation des vidéos (mode auto) : voix, montage sur le PC, puis titre + description + couverture
  async function autoMontage() {
    const e = ep(); if (!e) return;
    if (S.auto && S.auto.running) return;
    S.auto = { epId: e.id, running: true, cancel: false, stage: 'montage', text: 'Montage en cours…', done: { images: true, videos: true } };
    const A = S.auto; renderAuto();
    try {
      S.view = 'montage'; S.busy.mtg = true; S.montageStep = 'Démarrage…'; await loadMedia(); render(); genPublication(false);
      try {
        if (ep().voiceOver) { autoSet('montage', 'Création des voix…'); await autoVoices(); }
        autoSet('montage', 'Assemblage de la vidéo…');
        await bc.runMontage(e.id, { music: S.music }); await loadMedia(); if (S.media && S.media.montageCand) await bc.keepMontage(e.id, S.media.montageCand);
      } finally { S.busy.mtg = false; }
      autoSet('montage', 'Titre, description et couverture…'); await waitIdle(() => S.busy.pub || (S.gpt && S.gpt.running)); await loadMedia();
      A.done.montage = true; A.running = false; A.stage = 'fini'; A.text = 'Ta vidéo est prête ✓';
      await loadMedia(); render(); renderAuto(); toast('🎉 Vidéo prête !');
    } catch (x) { A.running = false; A.stage = A.cancel ? 'arrêté' : 'erreur'; A.text = A.cancel ? 'Arrêté. Ce qui est déjà fait est gardé.' : String(x.message || x); renderAuto(); }
  }
  async function stopAuto() {
    if (!S.auto) return; S.auto.cancel = true; S.auto.text = 'Arrêt…'; renderAuto();
    try { await bc.gptStop(); } catch (_) {} try { await bc.stopVideos(); } catch (_) {}
  }
  function renderAuto() {
    let box = $('#autoBar'); const A = S.auto;
    if (!A) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'autoBar'; document.body.appendChild(box); }
    const steps = [['images', '🖼️', 'Images'], ['videos', '🎬', 'Vidéos'], ['montage', '🎞️', 'Montage']];
    const st = (k) => A.done[k] ? 'done' : (A.stage === k && A.running) || (A.stage === 'verif' && k === 'videos') ? 'run' : '';
    let sub = esc(A.text || '');
    if (A.running && A.stage === 'images' && S.gpt && S.gpt.running) sub = esc((S.gpt.step || A.text) + '');
    if (A.running && A.stage === 'videos' && S.vid && S.vid.running) sub = esc((S.vid.step || A.text) + '');
    let pct = 0; const nDone = ['images', 'videos', 'montage'].filter(k => A.done[k]).length; pct = Math.round(nDone / 3 * 100);
    if (A.running && A.stage === 'images' && S.gpt && S.gpt.queue && S.gpt.queue.length) pct += Math.round((S.gpt.queue.filter(q => q.state === 'faite').length / S.gpt.queue.length) * 33);
    if (A.running && A.stage === 'videos' && S.vid && S.vid.total) pct += Math.round((((S.vid.done || 0) + (S.vid.pct || 0) / 100) / S.vid.total) * 33);
    if (A.stage === 'fini') pct = 100;
    box.className = 'autobar ' + (A.stage === 'fini' ? 'ok' : A.stage === 'erreur' ? 'bad' : '');
    box.innerHTML = '<div class="ab-in"><div class="ab-t"><b>🚀 Mode auto</b><span class="ab-sub">' + sub + '</span></div>' +
      '<div class="ab-steps">' + steps.map(([k, ic, l], n) => (n ? '<i></i>' : '') + '<div class="ab-s ' + st(k) + '"><span>' + (A.done[k] ? '✓' : ic) + '</span>' + l + '</div>').join('') + '</div>' +
      '<div class="ab-bar"><i style="width:' + Math.min(100, pct) + '%"></i></div>' +
      (A.running ? '<button class="btn sm red" data-act="autoStop">■ Stopper</button>' : '<button class="btn sm" data-act="autoClose">' + (A.stage === 'fini' ? 'OK' : 'Fermer') + '</button>') + '</div>';
  }

  // Régénérer : l'ancienne image (gardée ou à valider) part à la corbeille, puis nouvelle demande avec la correction éventuelle
  async function regenImg(i) {
    const m = (S.media && S.media.clips[i]) || { candidates: [] };
    const fix = ((S.imgFix || {})[i] || '').trim();
    if (!wvId('chatgpt')) return genImgs([i], true, fix);
    for (const f of m.candidates.concat(m.kept ? [m.kept] : [])) { try { await bc.discard(f); } catch (_) {} }
    if (S.imgFix) delete S.imgFix[i];
    await loadMedia(); render();
    return genImgs([i], !!(m.kept || m.candidates.length), fix);
  }
  // Valider : les images encore « à valider » (la dernière de chaque scène) sont gardées
  async function keepAllPending() {
    const e = ep();
    for (let i = 0; i < (e.clips || []).length; i++) {
      const m = (S.media && S.media.clips[i]) || { candidates: [] };
      if (!m.kept && m.candidates.length) {
        const last = m.candidates[m.candidates.length - 1];
        await bc.keep(e.id, i, last);
        for (const f of m.candidates.slice(0, -1)) { try { await bc.discard(f); } catch (_) {} }
      }
    }
    await loadMedia();
  }
  // Suppression d'un épisode, toujours avec confirmation (il part dans _Corbeille, rien n'est effacé pour de bon)
  function confirmDelete(e) {
    if (!e) return;
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="box glass pad col" style="width:min(480px,92vw);gap:16px;text-align:center;align-items:center"><div style="font-size:46px">🗑️</div><h2>Supprimer cet épisode ?</h2><p><b>' + esc(tag(e) + ' · ' + (e.title || 'Sans titre')) + '</b></p><p class="small muted">Il disparaît de la liste, chez toi et chez ton pote. Son dossier (images, clips, montage) est rangé dans « _Corbeille » du dossier partagé, rien n\'est effacé pour de bon.</p><div class="row" style="justify-content:center"><button class="btn big" data-x>Non, garder</button><button class="btn red big" data-yes>Oui, supprimer</button></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click', async (ev) => {
      if (ev.target === m || ev.target.closest('[data-x]')) return m.remove();
      if (!ev.target.closest('[data-yes]')) return;
      m.remove();
      try { await bc.remove(e.id); if (S.epId === e.id) { S.epId = null; S.media = null; } await loadEps(); toast('Épisode supprimé (rangé dans _Corbeille)'); render(); } catch (x) { err(x); }
    });
  }

  function hooksModal(L) {
    const e = ep(); const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="box glass pad col" style="width:min(1100px,94vw);gap:16px"><div><div class="kicker">Clip 1 · 0 → 6 s</div><h2 style="font-size:1.8rem">Choisis ton hook</h2><p class="muted small">Il remplace le clip 1 actuel. Pense à relire le clip 2 pour la continuité.</p></div><div class="hookpick">' +
      L.map((x, i) => '<div class="idea tilt" style="animation-delay:' + (i * 90) + 'ms"><div class="row" style="gap:6px">' + (x.type ? '<span class="pill drama">' + esc(x.type) + '</span>' : '') + '</div><b>' + esc(x.title || 'Hook ' + (i + 1)) + '</b>' + (x.why ? '<span class="tiny" style="color:var(--gold);font-weight:800">⚡ ' + esc(x.why) + '</span>' : '') + '<span class="small">' + esc(x.image) + '</span><pre class="prompt">' + esc(x.grok) + '</pre>' + (x.vo ? '<span class="small" style="color:#ffd9b0">🎙️ « ' + esc(x.vo) + ' »</span>' : '') + '<button class="btn gold" data-take="' + i + '">Prendre ce hook</button></div>').join('') +
      '</div><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-x>Garder l\'actuel</button></div></div>';
    document.body.appendChild(m); tiltAll(m);
    m.addEventListener('click', (ev) => {
      if (ev.target === m || ev.target.closest('[data-x]')) return m.remove();
      const t = ev.target.closest('[data-take]'); if (!t) return;
      const c = P.normClip(L[Number(t.dataset.take)]); setClip(0, Object.assign(c, { ok: false })); m.remove(); S.sel = 0; toast('Nouveau hook en place ✓'); soft();
    });
  }

  // ------------------------------------------------------------------ voix off (Kokoro, gratuite, sur le PC)
  let ttsP = null;
  function tts() {
    if (!ttsP) ttsP = (async () => {
      toast('Chargement de la voix… (la 1re fois, ~90 Mo à télécharger)');
      const { KokoroTTS } = await import('./vendor/kokoro.web.js');
      return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' });
    })().catch(x => { ttsP = null; throw x; });
    return ttsP;
  }
  const voiceOf = () => (S.studio && S.studio.voice) || 'am_michael';
  const speedOf = () => Number(S.studio && S.studio.speed) || 1;
  async function synth(text) { const t = await tts(); const a = await t.generate(text, { voice: voiceOf(), speed: speedOf() }); return { blob: a.toBlob(), sec: a.audio.length / a.sampling_rate }; }
  function play(blob) { const u = URL.createObjectURL(blob); const a = new Audio(u); a.play().catch(() => {}); a.onended = () => URL.revokeObjectURL(u); }
  async function speakClip(i, listen) {
    const e = ep(); const text = String(((e.clips || [])[i] || {}).vo || '').trim(); if (!text) return toast('Écris d\'abord la phrase de voix off');
    S.busy['vo' + i] = true; soft();
    try {
      const r = await synth(text);
      await bc.saveVo(e.id, i, new Uint8Array(await r.blob.arrayBuffer()));
      const voDur = Object.assign({}, e.voDur || {}, { [i]: Math.round(r.sec * 10) / 10 }); patch({ voDur });
      markVo(i); if (listen) play(r.blob);
      if (r.sec > 5.8) toast('⚠️ Voix du clip ' + (i + 1) + ' : ' + r.sec.toFixed(1) + ' s, trop longue pour 6 s : raccourcis la phrase');
      await loadMedia();
    } catch (x) { err(x); }
    S.busy['vo' + i] = false; soft();
  }
  // Toutes les voix d'un coup, sans rien cliquer : refaites seulement si elles manquent ou si la phrase / la voix / la vitesse a changé
  function markVo(i) { const e = ep(); const t = String(((e.clips || [])[i] || {}).vo || '').trim(); patch({ voSig: Object.assign({}, e.voSig || {}, { [i]: [voiceOf(), speedOf(), t].join('|') }) }); }
  async function autoVoices() {
    const e = ep(); const clips = e.clips || []; const sig = (i) => [voiceOf(), speedOf(), String((clips[i] || {}).vo || '').trim()].join('|');
    const done = Object.assign({}, e.voSig || {}); let n = 0;
    for (let i = 0; i < clips.length; i++) {
      const text = String((clips[i] || {}).vo || '').trim(); if (!text) continue;
      const m = (S.media && S.media.clips[i]) || {};
      if (m.vo && done[i] === sig(i)) continue;
      if (m.vo && done[i] === undefined) { done[i] = sig(i); continue; } // voix importée ou faite avant : on la garde
      S.montageStep = 'Création des voix ' + (n + 1) + '…'; const l = $('.live'); if (l && l.lastChild) l.lastChild.textContent = S.montageStep;
      const r = await synth(text);
      await bc.saveVo(e.id, i, new Uint8Array(await r.blob.arrayBuffer()));
      done[i] = sig(i); n++;
    }
    patch({ voSig: done }); await loadMedia();
  }
  async function speakAll() { const n = (ep().clips || []).length; for (let i = 0; i < n; i++) await speakClip(i, false); toast('Voix off prêtes ✓'); }
  async function previewVoice(v) {
    try { const t = await tts(); const a = await t.generate('Okay, your cookies keep spreading flat? Here is the fix, watch this.', { voice: v, speed: speedOf() }); play(a.toBlob()); } catch (x) { err(x); }
  }

  function lightbox(f) {
    const m = document.createElement('div'); m.className = 'lightbox';
    m.innerHTML = /\.(mp4|mov|webm)$/i.test(f) ? '<video src="' + src(f) + '" controls autoplay></video>' : '<img src="' + src(f) + '" alt="">';
    m.onclick = (ev) => { if (ev.target === m || ev.target.tagName === 'IMG') m.remove(); };
    document.body.appendChild(m);
  }

  // saisie : enregistrement automatique
  document.addEventListener('input', (ev) => {
    const t = ev.target; if (t.id === 'refineTxt') { S.refine = t.value; return; } if (t.id === 'coverFix') { S.coverFix = t.value; return; } if (t.id === 'pubTitle' || t.id === 'pubDesc' || t.id === 'pubTags') { const q = Object.assign({}, (ep() || {}).pub || {}); q[t.id === 'pubTitle' ? 'title' : t.id === 'pubDesc' ? 'description' : 'hashtags'] = t.value; patch({ pub: q }); return; } if (t.id === 'mtgFix') { S.mtgFix = t.value; return; } if (t.id === 'mixVoice') { S.mix.voice = Number(t.value); return; } if (t.id === 'mixClips') { S.mix.clips = Number(t.value); return; } if (t.id === 'mixMusic') { S.mix.music = Number(t.value); return; } if (t.dataset && t.dataset.vidfix != null) { (S.vidFix = S.vidFix || {})[t.dataset.vidfix] = t.value; return; } if (t.dataset && t.dataset.imgfix != null) { (S.imgFix = S.imgFix || {})[t.dataset.imgfix] = t.value; return; } const e = ep(); if (!e) return;
    if (t.id === 'epTitle') patch({ title: t.value });
    else if (t.id === 'epNotes') patch({ notes: t.value });
    else if (t.id === 'epIng') patch({ ingredients: t.value });
    else if (t.id === 'epSteps') patch({ steps: t.value });
    else if (t.dataset.cf) {
      setClip(t.dataset.i != null ? Number(t.dataset.i) : S.sel, { [t.dataset.cf]: t.value });
      if (t.dataset.cf === 'grok') { const wc = t.parentElement.querySelector('.wc'); if (wc) wc.textContent = t.value.split(/\s+/).filter(Boolean).length + ' mots'; }
    }
  });
  document.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.id === 'clipOk') { setClip(S.sel, { ok: t.checked }); soft(); }
    if (t.dataset && t.dataset.ok != null) { setClip(Number(t.dataset.ok), { ok: t.checked }); soft(); }
    if (t.id === 'voSpeed') { S.studio = await bc.setStudio({ speed: Number(t.value) }); soft(); }
    if (t.id === 'pMin' || t.id === 'pMax') { S.info.settings = await bc.setSettings({ pauseMin: Number($('#pMin').value) || 8, pauseMax: Number($('#pMax').value) || 20 }); toast('Enregistré ✓'); }
  });
  document.addEventListener('keydown', (ev) => {
    if (S.view !== 'storyboard' || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
    if (ev.key === 'ArrowLeft') $('[data-act="prev"]') && $('[data-act="prev"]').click();
    if (ev.key === 'ArrowRight') $('[data-act="next"]') && $('[data-act="next"]').click();
  });

  // ------------------------------------------------------------------ dictée vocale (Windows + H)
  // Un micro apparaît dans chaque grand champ de texte : un clic, tu parles, Windows écrit.
  let micField = null;
  const mic = document.createElement('button'); mic.id = 'micBtn'; mic.type = 'button'; mic.title = 'Dicter (parle, Windows écrit)'; mic.textContent = '🎙️'; mic.hidden = true; document.body.appendChild(mic);
  document.addEventListener('focusin', (ev) => {
    const t = ev.target; if (!(t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && t.type === 'text'))) return;
    micField = t; const r = t.getBoundingClientRect(); mic.style.left = (r.right - 40) + 'px'; mic.style.top = (r.top + 6) + 'px'; mic.hidden = false;
  });
  document.addEventListener('focusout', () => setTimeout(() => { if (document.activeElement !== micField) mic.hidden = true; }, 250));
  $('#main').addEventListener('scroll', () => { mic.hidden = true; });
  mic.addEventListener('mousedown', (ev) => ev.preventDefault()); // garde le curseur dans le champ
  mic.addEventListener('click', async () => {
    if (!micField) return; micField.focus();
    try { await bc.dictate(); toast('🎙️ Parle : Windows écrit dans le champ. Re-clique 🎙️ (ou Windows + H) pour arrêter.'); }
    catch (x) { toast('🎙️ Dictée : clique dans le champ puis appuie sur Windows + H'); }
  });

  // ------------------------------------------------------------------ panneau ChatGPT / Grok
  const AI_URL = { chatgpt: 'https://chatgpt.com/', grok: 'https://grok.com/imagine' };
  function buildDock() {
    const v = $('#dockViews');
    for (const ai of ['chatgpt', 'grok']) {
      if (bc.isApp) {
        const w = document.createElement('webview');
        w.id = 'wv-' + ai; w.setAttribute('partition', 'persist:' + ai);
        w.setAttribute('useragent', navigator.userAgent.replace(/\s(Electron|basil-coco-studio|Basil et Coco Studio)\/\S+/gi, '')); w.setAttribute('src', (ai === 'chatgpt' ? S.info.chatUrl : S.info.grokUrl) || AI_URL[ai]); w.setAttribute('allowpopups', '');
        v.appendChild(w);
      } else {
        const d = document.createElement('div'); d.className = 'mockview'; d.id = 'wv-' + ai;
        d.innerHTML = '<div><div style="font-size:42px">' + (ai === 'grok' ? '🎥' : '🤖') + '</div><h3>' + (ai === 'grok' ? 'Grok Imagine' : 'ChatGPT') + '</h3><p class="small">Dans l\'appli, la vraie page s\'affiche ici, connectée à votre compte. Vous voyez chaque action en direct.</p></div>';
        v.appendChild(d);
      }
    }
    dockSync();
  }
  function dockSync() {
    $('#dock').classList.toggle('open', S.dockOpen);
    $$('#dockViews > *').forEach(w => w.classList.toggle('on', w.id === 'wv-' + S.ai));
    $$('#dock [data-ai]').forEach(b => b.classList.toggle('on', b.dataset.ai === S.ai));
    saveUI();
  }
  $('#dockClose').onclick = () => { S.dockOpen = false; dockSync(); renderNav(); if (S.view === 'images') soft(); };
  $('#dockLogin').onclick = () => { if (bc.aiLogin) bc.aiLogin(S.ai).then(() => toast('Connecte-toi dans la fenêtre qui s\'ouvre')).catch(err); };
  if (bc.onAiLogin) bc.onAiLogin(({ ai }) => { const w = $('#wv-' + ai); try { w.loadURL((ai === 'chatgpt' ? S.info.chatUrl : S.info.grokUrl) || AI_URL[ai]); } catch (_) {} toast((ai === 'grok' ? 'Grok' : 'ChatGPT') + ' rechargé ✓'); });
  $('#dockReload').onclick = () => { const w = $('#wv-' + S.ai); try { w.reload(); } catch (_) {} };
  // État de connexion : déduit de l'adresse de chaque page (page de connexion = pas connecté)
  S.conn = {};
  function connCheck(ai, url) {
    const u = String(url || '');
    const out = ai === 'grok' ? /accounts\.x\.ai|sign-?in|login/i.test(u) : /auth\.openai|\/auth\/|login/i.test(u);
    S.conn[ai] = !out && /^https:/.test(u); const o = $('#aiOrb'); if (o) o.outerHTML = aiOrbHtml();
  }

  // ------------------------------------------------------------------ événements de l'appli
  let mediaT;
  const refreshMedia = () => { clearTimeout(mediaT); mediaT = setTimeout(async () => { await loadMedia(); if (S.view === 'images' || S.view === 'videos') live(); else if (['montage', 'storyboard'].includes(S.view)) soft(); else renderNav(); renderNav(); }, 300); };
  bc.onGpt((st) => {
    S.gpt = st; if (S.auto && S.auto.running) renderAuto(); const orb = $('#aiOrb'); if (orb) orb.outerHTML = aiOrbHtml();
    if (S.view === 'images') live();
  });
  bc.onGptDone((r) => { if (r && r.failed && r.failed.length) toast('⚠️ ' + r.failed.length + ' demande(s) sans résultat : ' + r.failed[0].error); refreshMedia(); if (S.view === 'images' && !(S.auto && S.auto.running)) setTimeout(async () => { await loadMedia(); const e = ep(); const M = i => (S.media && S.media.clips[i]) || { candidates: [] }; if (e && (e.clips || []).some((_, i) => !M(i).kept && !M(i).candidates.length) && !(S.gpt && S.gpt.running)) recoverImgs(false); }, 2500); });
  bc.onImage(() => refreshMedia());
  if (bc.onVideoProgress) bc.onVideoProgress((st) => { const was = S.vid && S.vid.running; S.vid = st; if (S.auto && S.auto.running) renderAuto(); if (S.view === 'videos' && (st.running || was)) live(); });
  if (bc.onVideoNew) bc.onVideoNew(() => refreshMedia());
  if (bc.onVideoDone) bc.onVideoDone((r) => { if (r && r.failed && r.failed.length) toast('⚠️ ' + r.failed.length + ' vidéo(s) sans résultat : ' + r.failed[0].error); else if (r && r.error) toast('⚠️ ' + r.error); refreshMedia(); });
  bc.onGrokDownload((r) => { if (r.ok) { toast('Clip ' + (r.i + 1) + ' rangé ✓'); refreshMedia(); } else toast('⚠️ ' + r.error); });
  bc.onMontage((r) => { S.montageStep = r.step; const l = $('.live'); if (l && S.view === 'montage') l.lastChild.textContent = r.step; });
  bc.onShared(async () => { await loadEps(); refreshMedia(); });
  bc.onUpdate((u) => { S.update = u; renderNav(); });

  // ------------------------------------------------------------------ démarrage
  function particles() {
    const box = $('#particles'); const items = ['🧈', '🥚', '🍫', '🍪', '🌿', '🍓', '🧁', '🥐', '✨'];
    for (let k = 0; k < 22; k++) { const s = document.createElement('span'); s.textContent = items[k % items.length]; s.style.left = (Math.random() * 100) + '%'; s.style.animationDelay = (Math.random() * 4) + 's'; s.style.animationDuration = (3.5 + Math.random() * 3) + 's'; box.appendChild(s); }
  }
  async function boot() {
    particles();
    const t0 = Date.now();
    try { S.update = bc.updateState ? await bc.updateState().catch(() => null) : null; S.info = await bc.info(); S.studio = await bc.studio().catch(() => ({})); await loadEps(); await loadLib(); await loadMedia(); } catch (x) { err(x); }
    S.thumbs = {};
    for (const e of S.eps.slice(0, 24)) { try { const m = await bc.media(e.id); const f = m.clips.find(c => c.kept); if (f) S.thumbs[e.id] = f.kept; } catch (_) {} }
    buildDock();
    render();
    setTimeout(() => $('#splash').classList.add('out'), Math.max(0, 2600 - (Date.now() - t0)));
  }
  boot();
})();
