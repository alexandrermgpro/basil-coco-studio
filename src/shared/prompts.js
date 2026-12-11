// Basil et Coco Studio — tous les prompts (storyboard, images ChatGPT, vidéos Grok).
// Fichier partagé : chargé par l'appli (main) ET par l'interface (renderer).
(function (root) {
  'use strict';

  const CLIP_SEC = 6;

  const CHARACTERS = [
    'Basil : wombat orange caramel, carrure large, visage rond, museau court et large, tablier VERT, veste blanche, toque, logo BC. Un garçon, chef adulte.',
    'Coco : binturong brun sombre, museau clair, grandes moustaches, queue touffue, tablier ROUGE, veste blanche, toque, logo BC. Un garçon, chef adulte, comme Basil.'
  ];
  const GENDER = 'RÈGLE ABSOLUE : Basil et Coco sont DEUX GARÇONS (deux chefs masculins adultes). En français : « il », « ils », accords au masculin, jamais « elle » pour Coco. En anglais : « he / him / his », jamais « she / her ».';
  const DECOR = 'Cuisine récurrente : meubles vert olive, poignées en laiton, plans de travail en bois, suspensions noires, plantes retombantes, bocaux, robot pâtissier, four à gauche et fenêtre à droite. Les petites peluches en arrière-plan restent immobiles.';
  const STYLE = "Animation 3D cinématographique chaleureuse, façon film d'animation : fourrure détaillée, lumière dorée, cuisine accueillante, nourriture très appétissante.";

  const KINDS = {
    recette: { label: 'Recette', icon: '🍰', rule: "Une VRAIE recette, juste et refaisable : les étapes clés apparaissent dans l'ordre, chacune avec un geste précis et le bon ustensile. Le drama sert de fil rouge : il éclate dès la 1re seconde et se résout au moment où le plat est réussi." },
    astuce: { label: 'Astuce', icon: '💡', rule: "UNE astuce de cuisine utile, droit à l'essentiel. Pas de longue histoire : le hook montre un problème que tout le monde connaît (« ta mayonnaise tranche ? »), Basil apporte la solution, on la voit clairement, et le résultat parfait. Structure : problème → astuce → démonstration → résultat. C'est COCO qui donne les astuces de pâtisserie, et BASIL les astuces de cuisine en général." },
    histoire: { label: 'Histoire', icon: '📖', rule: "Une mini-histoire drôle et tendre dans l'univers de Basil et Coco, toujours liée à la cuisine. Un vrai arc : situation qui part en vrille dès la 1re seconde, escalade, retournement, chute gourmande ou drôle." }
  };

  const DRAMAS = {
    auto: { label: 'Au choix de ChatGPT', icon: '🎲', rule: 'Choisis toi-même le drama le plus fort et le plus visuel pour ce sujet.' },
    catastrophe: { label: 'Catastrophe', icon: '💥', rule: "Ça part en vrille dès la 1re image : un saladier qui bascule, la pâte qui déborde, un nuage de farine, le four qui fume. Le reste de la vidéo, c'est le sauvetage." },
    chrono: { label: 'Course contre la montre', icon: '⏱️', rule: "Un énorme minuteur ou une sonnette : il reste très peu de temps. Gestes rapides et précis, tension qui monte, service in extremis." },
    rivalite: { label: 'Duel Basil vs Coco', icon: '🥊', rule: "Basil et Coco s'affrontent (qui fait le mieux, le plus vite, le plus beau). Regards de défi, coups d'œil sur le plan de l'autre, chute drôle et réconciliation gourmande." },
    mystere: { label: 'Mystère', icon: '🔍', rule: "Un ingrédient, un plat ou un objet mystérieux qu'on ne comprend qu'à la fin : on montre des indices, la révélation est le dernier clip." },
    intrus: { label: 'Intrus / imprévu', icon: '🐦', rule: "Un intrus mignon (oiseau, souris, chat du voisin) ou un imprévu (panne, coupure de courant) vient tout compliquer. Jamais effrayant." },
    rate: { label: 'Recette ratée → réussie', icon: '😱', rule: "On commence par le résultat RATÉ (brûlé, effondré, liquide). Puis on refait correctement, en montrant le geste qui change tout, jusqu'au résultat parfait." }
  };

  // Les façons d'ouvrir la vidéo (clip 1, 0 → 6 s). Le pouce doit s'arrêter avant 1 seconde.
  const HOOKS = {
    auto: { label: 'Le plus fort', icon: '🎯', rule: 'Choisis le type de hook le plus fort pour ce sujet.' },
    chaos: { label: 'En plein chaos', icon: '🌪️', rule: "On arrive au pire moment, déjà en mouvement : quelque chose tombe, déborde, explose de farine. Aucun contexte, on comprendra après." },
    rate: { label: 'Le raté d\'abord', icon: '😱', rule: "On montre d'abord le résultat raté, bien visible (cookies plats, gâteau effondré) et la tête de Basil et Coco. Promesse implicite : on va voir comment réussir." },
    teaser: { label: 'Le résultat en teaser', icon: '🤤', rule: "Le plat final, ultra appétissant, en gros plan (coulant, croustillant, vapeur), puis une main l'emporte ou un incident l'interrompt : on veut savoir comment y arriver." },
    mystere: { label: 'Gros plan mystère', icon: '🔍', rule: "Un gros plan intrigant qu'on ne reconnaît pas tout de suite (texture, ingrédient, objet détourné), avec la réaction surprise de Basil ou Coco." },
    defi: { label: 'Le défi', icon: '⏱️', rule: "Un défi clair dès la 1re image : un minuteur énorme, une pile d'ingrédients absurde, Basil et Coco face à face prêts à s'affronter." },
    choix: { label: 'La question', icon: '❓', rule: "Deux options côte à côte (deux saladiers, deux gestes) et Basil et Coco qui ne sont pas d'accord : le spectateur veut savoir qui a raison." }
  };

  // Règles de narration communes (drama + recette en même temps)
  const STORY = [
    'NARRATION (le plus important) : aujourd\'hui les spectateurs partent à 2–3 s. Le clip 1 doit les faire rester.',
    '- 0–1 s : on est déjà en plein mouvement, émotion énorme sur un visage, image lisible sans le son. Aucune mise en place, aucun plan calme.',
    '- 2–3 s : un DEUXIÈME rebondissement dans le même clip (ça empire, un nouvel élément surgit, une réaction inattendue), au moment exact où les gens zappent.',
    '- 4–6 s : on ne résout RIEN. Le clip 1 se termine sur une question sans réponse (suspense, « oh non… », « c\'est quoi ça ? ») qui oblige à regarder la suite.',
    '- Il ouvre une question dans la tête du spectateur (« ils vont s\'en sortir ? », « c\'est quoi ça ? », « qui a raison ? »). La réponse n\'arrive qu\'au dernier clip.',
    '- Chaque clip suivant ajoute une petite relance (un imprévu, un regard, un geste risqué) ET fait avancer la recette d\'une étape visible.',
    '- Le dernier clip paie la promesse : la réponse à la question, un résultat irrésistible et une réaction qui donne envie de revoir la vidéo.',
    '- Basil et Coco ont chacun une réaction claire dans chaque clip : on suit des personnages, pas une démo.'
  ].join('\n');

  // Voix off anglaise (option) : environ 2,3 mots par seconde → 12 à 14 mots par clip de 6 s
  const VO_RULE = [
    'MODE VOIX OFF : une voix off en ANGLAIS raconte et explique, comme une amie qui parle à la caméra. Basil et Coco ne parlent pas : ils jouent la scène en mime.',
    '- Ton naturel et chaleureux, phrases courtes à l\'oral, contractions (it\'s, don\'t, here\'s), un brin d\'humour. Jamais de ton publicitaire.',
    '- 8 à 13 mots MAXIMUM par scène de 6 s (compte les mots avant de répondre) : la phrase doit tenir en 5 secondes, lue calmement. Si c\'est trop long, coupe.',
    '- Clip 1 : la voix pose le problème ou la promesse dès les premiers mots (« Your cookies keep spreading? Watch this. »).',
    '- Clips du milieu : la voix donne l\'astuce ou l\'étape clé, avec les quantités importantes.',
    '- Dernier clip : la réponse + une petite chute ou un appel (« Save this for later. »).'
  ].join('\n');

  // Narration propre aux astuces : simple, problème → solution
  const STORY_ASTUCE = [
    'NARRATION (astuce : aller à l\'essentiel) : les spectateurs partent à 2–3 s.',
    '- 0–2 s : le PROBLÈME que tout le monde connaît, montré en gros et sans ambiguïté (la mayonnaise qui tranche, l\'oignon qui fait pleurer), avec la réaction de Coco.',
    '- 2–6 s : celui qui a l\'astuce arrive avec l\'air de dire « j\'ai une astuce » (Coco pour la pâtisserie, Basil pour la cuisine en général) : on veut voir laquelle.',
    '- Ensuite : l\'astuce montrée clairement, geste par geste, puis le résultat parfait et la satisfaction.',
    '- Aucune scène inutile, aucun détour.'
  ].join('\n');

  // ---------- formats de réponse ÉCRITS (lisibles dans ChatGPT, et lus par l'appli) ----------
  function sceneFormat(vo, n) {
    return [
      '=== SCÈNE ' + (n || 1) + ' (' + tc((n || 1) - 1) + ') : titre court',
      'ACTION : ce qui se passe, en une phrase',
      'IMAGE : l\'image de départ, en français, 2 phrases courtes',
      'GROK : 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music.',
      'BULLE : emoji + chiffres, ou « aucune »',
      'BRUITAGE : le bruitage clé',
      vo ? 'VOIX : la phrase de voix off en anglais' : ''
    ].filter(Boolean).join('\n');
  }
  const LABELS = { 'TITRE': 'title', 'RÉSUMÉ': 'logline', 'RESUME': 'logline', 'ACTION': 'action', 'IMAGE': 'image', 'GROK': 'grok', 'BULLE': 'bubble', 'BRUITAGE': 'sfx', 'VOIX': 'vo', 'HOOK': 'hook', 'POURQUOI': 'why', 'TYPE': 'type', 'DRAMA': 'drama', 'CHANGEMENTS': 'changes', 'HISTOIRE': 'pitch' };
  function clean(t) { return String(t || '').replace(/\r/g, '').replace(/\*\*|__|`/g, '').replace(/^#+\s*/gm, ''); }
  /** Découpe une réponse écrite en blocs « === SCÈNE 1 … », « === PROPOSITION 2 … », « === HOOK 3 … ». */
  function parseBlocks(text) {
    const head = {}, blocks = []; let cur = null, field = null;
    for (let line of clean(text).split('\n')) {
      const raw = line; line = line.trim();
      const b = line.match(/^={2,}\s*(SC[ÈE]NE|PROPOSITION|HOOK|ID[ÉE]E)\s*(\d+)?\s*(\([^)]*\))?\s*[:\-–—]?\s*(.*?)\s*=*$/i);
      if (b) { cur = { kind: b[1].toUpperCase().replace('È', 'E').replace('É', 'E'), num: Number(b[2]) || blocks.length + 1, title: b[4] || '', f: {}, scenes: [] }; blocks.push(cur); field = null; continue; }
      const sc = line.match(/^[-•]?\s*SC[ÈE]NE\s*(\d+)\s*(\([^)]*\))?\s*:\s*(.*)$/i);
      if (sc && cur && cur.kind !== 'SCENE') { cur.scenes.push(sc[3]); field = null; continue; }
      const m = line.match(/^[-•]?\s*([A-ZÉÈÀÙÂÊÎÔÛÇ]+)\s*(\([^)]*\))?\s*:\s*(.*)$/);
      if (m && LABELS[m[1].toUpperCase()]) { field = LABELS[m[1].toUpperCase()]; (cur ? cur.f : head)[field] = m[3]; continue; }
      if (field && line) { const tgt = cur ? cur.f : head; tgt[field] = (tgt[field] ? tgt[field] + '\n' : '') + raw.trim(); }
    }
    return { head, blocks };
  }
  const none = (v) => /^(aucune?|néant|none|-|—|\/)?\.?$/i.test(String(v || '').trim()) ? '' : String(v || '').trim();
  function blockToClip(b) { const f = b.f; return normClip({ title: b.title || f.title, action: f.action, image: f.image, grok: f.grok, bubble: none(f.bubble), sfx: f.sfx, vo: f.vo }); }
  /** Storyboard : texte (« === SCÈNE … ») ou ancien JSON. */
  function parseStoryboard(text) {
    const { head, blocks } = parseBlocks(text);
    const clips = blocks.filter(b => b.kind === 'SCENE').map(blockToClip).filter(c => c.image || c.grok || c.action);
    if (clips.length) return { title: String(head.title || '').trim(), logline: String(head.logline || '').trim(), changes: String(head.changes || '').trim(), clips };
    const r = parseJson(text); return { title: r.title || '', logline: r.logline || '', changes: r.changes || '', clips: (r.clips || []).map(normClip) };
  }
  function parseProposals(text) {
    const { blocks } = parseBlocks(text);
    const L = blocks.filter(b => b.kind === 'PROPOSITION' || b.kind === 'IDEE').map(b => ({ title: b.title || b.f.title || '', hook: String(b.f.hook || '').trim(), pitch: String(b.f.pitch || '').trim(), why: String(b.f.why || '').trim(), drama: String(b.f.drama || '').trim().toLowerCase(), scenes: b.scenes })).filter(x => x.title && (x.hook || x.scenes.length));
    if (L.length) return L;
    const r = parseJson(text); return (r.ideas || []).map(x => ({ title: x.title, hook: x.hook, pitch: x.pitch, why: x.why, drama: x.drama, scenes: x.scenes || [] }));
  }
  function parseHooks(text) {
    const { blocks } = parseBlocks(text);
    const L = blocks.filter(b => b.kind === 'HOOK').map(b => Object.assign(blockToClip(b), { why: String(b.f.why || '').trim(), type: String(b.f.type || '').trim() })).filter(c => c.image);
    if (L.length) return L;
    return (parseJson(text).hooks || []).map(x => Object.assign(normClip(x), { why: x.why, type: x.type }));
  }
  function parseClip(text) {
    const { blocks } = parseBlocks(text); const b = blocks.find(x => x.kind === 'SCENE');
    if (b) return blockToClip(b);
    return normClip(parseJson(text));
  }
  // Les gabarits du prompt (« titre court », « … ») ne comptent pas comme une réponse
  const placeholder = (t) => /^(titre court|…|\.\.\.|ce qu'on voit.*|une ligne.*)$/i.test(String(t || '').trim());
  /** Isole la réponse : du DERNIER repère de format jusqu'à la fin (le texte peut venir de toute la page). */
  function cut(kind, text) {
    const t = clean(text); const marks = { proposals: /=== *PROPOSITION *1\b/gi, hooks: /=== *HOOK *1\b/gi, storyboard: /(TITRE *:|=== *SC[ÈE]NE *1\b)/gi, clip: /=== *SC[ÈE]NE *\d+/gi, publish: /=== *PUBLICATION\b/gi, search: /=== *ID[ÉE]E *1\b/gi }[kind];
    let out = t;
    if (marks) { let idx = -1, m; while ((m = marks.exec(t))) idx = m.index; if (idx >= 0) out = t.slice(idx); }
    return stripUi(out);
  }
  // Retire tout ce qui appartient à l'interface de ChatGPT (bas de page, boutons) : seul le texte de la réponse compte
  const UI_END = /\n\s*(ChatGPT peut (faire|commettre) des erreurs|ChatGPT can make mistakes|Demander à ChatGPT|Ask anything|Poser une question|Message ChatGPT|Envoyer un message à ChatGPT|Voulez-vous que je|Souhaites-tu que je|Do you want me to|Would you like me to|Tu veux que je)/i;
  const UI_LINE = /^\s*(Copier( le code| la réponse)?|Copy( code)?|Partager|Share|Modifier|Edit|Réessayer|Retry|Lire à voix haute|Bonne réponse|Mauvaise réponse|Plus d'actions|Vous avez dit\s*:?|ChatGPT a dit\s*:?|ChatGPT said\s*:?|You said\s*:?|Sources|Réflexion.*|Thought for.*|json|text|plaintext)\s*$/i;
  function stripUi(t) {
    t = String(t || ''); const e = t.search(UI_END); if (e > 0) t = t.slice(0, e);
    return t.split('\n').filter(l => !UI_LINE.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  /** La réponse est-elle complète ? (pour savoir quand la récupérer) */
  function complete(kind, text, n) {
    text = cut(kind, text);
    try {
      if (kind === 'storyboard') { const r = parseStoryboard(text); if (r.clips.some(c => placeholder(c.title) || /^l'image de départ, en français/i.test(c.image))) return false; return r.clips.length >= (n || 1) && !!r.clips[r.clips.length - 1].grok && /audio/i.test(r.clips[r.clips.length - 1].grok); }
      if (kind === 'proposals') { const L = parseProposals(text); return L.length >= (n || 3) && L[L.length - 1].scenes.length >= 3 && !L.some(x => placeholder(x.title) || x.scenes.some(placeholder)); }
      if (kind === 'hooks') { const L = parseHooks(text); return L.length >= 3 && !!L[2].grok && !L.some(x => /^…$/.test(x.image) || placeholder(x.title)); }
      if (kind === 'publish') { const r = parsePublish(text); return !!r.title && r.description.length >= 40 && (r.description.match(/#/g) || []).length >= 5 && !/^…$/.test(r.title); }
      if (kind === 'search') { const L = parseSearch(text); return L.length >= (n || 6) && !L.some(x => /^…$|^un titre court/i.test(x.title)); }
      if (kind === 'vo') return Object.keys(parseShortVo(text)).length >= (n || 1);
      if (kind === 'clip') { const c = parseClip(text); return !!(c.image && c.grok) && !/^l'image de départ, en français/i.test(c.image) && !/^0–2s: …/.test(c.grok); }
    } catch (_) {}
    return false;
  }

  const TONES = {
    comique: { label: 'Comique', rule: 'Ton comique : gags visuels, expressions exagérées mais mignonnes.' },
    suspense: { label: 'Suspense', rule: 'Ton suspense : tension, regards inquiets, révélation finale.' },
    tendre: { label: 'Tendre', rule: 'Ton tendre : complicité, entraide, fierté partagée.' },
    epique: { label: 'Épique', rule: 'Ton épique : mise en scène grandiose, ralentis gourmands, triomphe final.' }
  };

  // Voix off (Kokoro, gratuite, sur le PC). Notes de qualité du modèle : af_heart A, af_bella A-.
  const VOICES = {
    af_heart: { label: 'Heart', who: 'Femme, américaine, chaleureuse', best: true },
    af_bella: { label: 'Bella', who: 'Femme, américaine, pétillante', best: true },
    af_nicole: { label: 'Nicole', who: 'Femme, américaine, douce, proche du micro' },
    bf_emma: { label: 'Emma', who: 'Femme, britannique' },
    am_michael: { label: 'Michael', who: 'Homme, américain, posé' },
    am_puck: { label: 'Puck', who: 'Homme, américain, joueur' },
    am_fenrir: { label: 'Fenrir', who: 'Homme, américain, grave' }
  };

  const INTENSITY = ['', 'Drama léger : une petite galère vite résolue.', 'Drama marqué : une vraie galère, mais tout finit bien.', 'Drama maximal : énorme rebondissement, chaque clip relance la tension jusqu\'au dernier.'];

  // Durées : astuce 24 / 30 / 36 s ; recette et histoire au moins 1 minute (60 / 72 / 90 s)
  const DURATIONS = { astuce: [4, 5, 6], recette: [10, 12, 15], histoire: [10, 12, 15] };
  function durations(ep) { return DURATIONS[(ep && ep.kind) || 'recette'] || DURATIONS.recette; }
  function nClips(ep) { const L = durations(ep); const n = Number(ep && ep.nClips); return L.includes(n) ? n : (ep && ep.kind === 'astuce' ? 5 : L[0]); }
  function totalSec(ep) { return nClips(ep) * CLIP_SEC; }
  function tc(i) { const a = i * CLIP_SEC, b = a + CLIP_SEC; return a + '–' + b + ' s'; }

  /** Prompt complet envoyé à ChatGPT pour écrire le storyboard (réponse en JSON). */
  function storyboardPrompt(ep, opts) {
    opts = opts || {};
    const N = nClips(ep), kind = KINDS[ep.kind] || KINDS.recette, drama = DRAMAS[ep.drama] || DRAMAS.auto, tone = TONES[ep.tone] || TONES.comique;
    const intensity = INTENSITY[Number(ep.intensity) || 2] || INTENSITY[2];
    const hook = HOOKS[ep.hook] || HOOKS.auto; const vo = !!ep.voiceOver;
    const subject = [
      ep.title ? 'Sujet : ' + ep.title : '',
      ep.ingredients ? 'Ingrédients :\n' + ep.ingredients : '',
      ep.steps ? 'Étapes :\n' + ep.steps : '',
      ep.notes ? 'Idées et consignes de l\'équipe : ' + ep.notes : ''
    ].filter(Boolean).join('\n');
    const plan = [];
    for (let i = 0; i < N; i++) {
      let role;
      if (i === 0) role = 'LE HOOK. 0–1 s : déjà en plein drama, en mouvement. 2–3 s : ça empire ou un nouvel élément surgit. 4–6 s : aucune résolution, on finit sur une question. L\'image la plus forte et la plus lisible de toute la vidéo, compréhensible sans le son.';
      else if (i === N - 1) role = 'RÉSOLUTION + RÉCOMPENSE : le drama se résout, le résultat est ultra appétissant (texture, vapeur, brillance), réaction de fierté ou de plaisir. La dernière image donne envie de revoir la vidéo.';
      else if (i === N - 2 && N >= 4) role = 'PIC DE TENSION ou RETOURNEMENT : le moment où tout peut encore rater, puis le geste décisif.';
      else role = 'La tension continue ET la recette avance d\'une étape claire (un geste, un ustensile, un résultat visible).';
      plan.push('- Clip ' + (i + 1) + ' (' + tc(i) + ') : ' + role);
    }
    return [
      'Tu es le scénariste et réalisateur du studio « Basil et Coco ». Tu écris le storyboard d\'une vidéo verticale TikTok / Reels de ' + (N * CLIP_SEC) + ' secondes : ' + N + ' clips de ' + CLIP_SEC + ' secondes. Chaque clip = UNE image fixe (générée par ChatGPT) animée en 6 s par Grok (image → vidéo).',
      '',
      GENDER,
      'Personnages (les images de référence font autorité) :',
      CHARACTERS.map(c => '- ' + c).join('\n'),
      DECOR,
      'Style : ' + STYLE,
      '',
      'FORMAT : ' + kind.label.toUpperCase() + '. ' + kind.rule,
      'DRAMA : ' + drama.label + '. ' + drama.rule,
      'TYPE DE HOOK : ' + hook.label + '. ' + hook.rule,
      tone.rule + ' ' + intensity,
      vo ? VO_RULE : 'Aucune parole, aucun texte à l\'écran (sauf bulles de quantités) : tout se comprend par l\'image, les gestes et les expressions, pour un public international, enfants comme parents.',
      'Jamais méchant ni effrayant.',
      '',
      ep.kind === 'astuce' ? STORY_ASTUCE : STORY,
      ep.outline ? '\nSUIS EXACTEMENT CETTE HISTOIRE CHOISIE PAR L\'ÉQUIPE (une ligne par scène) :\n' + ep.outline : '',
      '',
      subject || 'Sujet : propose toi-même un sujet original et gourmand.',
      '',
      'STRUCTURE OBLIGATOIRE :',
      plan.join('\n'),
      '',
      'RÈGLES DE RÉALISATION (pour que Grok réussisse chaque clip) :',
      '- Un clip = un seul plan continu, UNE action principale simple, réalisable en 6 s. Pas de montage dans le clip.',
      '- Continuité stricte : l\'état de la préparation, la place des objets et des personnages à la fin d\'un clip = le début du clip suivant.',
      '- Chaque chef a deux bras et deux mains ; une main occupée ne fait rien d\'autre ; les objets sont tenus, la gravité est respectée ; aucun objet n\'apparaît ni ne disparaît pendant un plan ; pas de morphing.',
      '- Vocabulaire de cuisinier précis (« les jaunes d\'œufs », « monter les blancs en neige », « incorporer délicatement », « enfourner »…). Ne change jamais la recette et n\'ajoute aucun ingrédient.',
      '- Français impeccable dans les champs en français.',
      '',
      'Pour CHAQUE scène :',
      '- ACTION : une phrase : ce qui se passe et pourquoi c\'est captivant.',
      '- IMAGE : en FRANÇAIS, l\'image fixe de DÉPART de la scène, SIMPLE et précise, 2 phrases courtes maximum (40 mots max) : le cadrage, qui fait quoi avec quoi, l\'expression. Seulement l\'essentiel visible.',
      '- GROK : en ANGLAIS, le prompt vidéo prêt à coller dans Grok, LE PLUS SIMPLE POSSIBLE (35 à 60 mots), sur ce modèle : « 0–2s: [une action simple]. 2–4s: [une action simple]. 4–6s: [résultat]. Camera: locked (ou slow push-in pour un moment fort). Audio: [1 ou 2 bruitages], no dialogue, no music. » Ne décris PAS les personnages ni le décor (l\'image de référence suffit).' + (vo ? ' Termine Audio par : the characters do not speak.' : ''),
      ep.kind === 'recette'
        ? '- BULLE : bulle de quantité SANS MOT, emoji + chiffres (ex. 🧈 120 g, 🥚 × 2, 🔥 180 °C ⏱️ 12 min), au moment exact où l\'ingrédient est ajouté, quand on présente les ingrédients, ou pour une cuisson ; sinon « aucune ». Si une scène a une bulle, le prompt GROK dit aussi : the quantity bubble stays sharp and readable.'
        : '- BULLE : « aucune » (pas de quantités dans ce format' + (vo ? ', la voix off explique' : '') + '), sauf si c\'est vraiment indispensable.',
      '- BRUITAGE : le bruitage clé en quelques mots.',
      vo ? '- VOIX : la phrase de voix off en ANGLAIS pour cette scène, 8 à 13 mots MAXIMUM (elle doit tenir en 5 s). Jamais plus.' : '',
      '',
      opts.fix ? 'CORRECTIONS DEMANDÉES : ' + opts.fix : '',
      'Réponds en TEXTE (pas de JSON, pas de tableau), exactement dans ce format, avec ' + N + ' scènes :',
      'TITRE : le titre de la vidéo',
      'RÉSUMÉ : une phrase qui résume la vidéo',
      sceneFormat(vo, 1),
      '(puis === SCÈNE 2 …, jusqu\'à === SCÈNE ' + N + ')'
    ].filter(x => x !== '').join('\n');
  }

  /** Réécriture d'un seul clip. */
  function clipRewritePrompt(ep, i, instruction) {
    const N = (ep.clips || []).length || nClips(ep);
    const ctx = (ep.clips || []).map((c, k) => 'Clip ' + (k + 1) + ' (' + tc(k) + ') — ' + (c.title || '') + ' : ' + (c.action || '')).join('\n');
    return [
      'Tu es le réalisateur du studio « Basil et Coco ». ' + GENDER,
      'Personnages :', CHARACTERS.map(c => '- ' + c).join('\n'), DECOR,
      'Voici le storyboard actuel (' + N + ' clips de 6 s) :', ctx,
      '',
      'Scène ' + (i + 1) + ' actuelle :', (() => { const c = ep.clips[i] || {}; return 'ACTION : ' + (c.action || '') + '\nIMAGE : ' + (c.image || '') + '\nGROK : ' + (c.grok || '') + '\nBULLE : ' + (c.bubble || 'aucune') + '\nBRUITAGE : ' + (c.sfx || '') + (ep.voiceOver ? '\nVOIX : ' + (c.vo || '') : ''); })(),
      '',
      'Réécris UNIQUEMENT le clip ' + (i + 1) + (instruction ? ' en suivant cette consigne : ' + instruction : ' pour le rendre plus fort, plus clair et plus facile à générer') + '.',
      'Garde la continuité avec le clip précédent et le suivant. Mêmes règles : image de départ en 2 phrases courtes, prompt Grok en anglais de 35 à 60 mots sur le modèle « 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music. »',
      ep.voiceOver ? 'Mode voix off : garde la ligne VOIX (anglais naturel, 8 à 14 mots).' : '',
      'Réponds en TEXTE, exactement dans ce format (une seule scène) :',
      sceneFormat(ep.voiceOver, i + 1)
    ].filter(Boolean).join('\n');
  }

  /** Raccourcit les phrases de voix off trop longues (pour qu'elles tiennent dans leurs 6 s). */
  function shortenVoPrompt(ep, idx) {
    return [
      'Voix off anglaise de la vidéo « ' + (ep.title || '') + ' ». Ces phrases sont trop longues pour leur scène de 6 secondes.',
      'Réécris chacune en 8 à 12 mots MAXIMUM, en anglais naturel et chaleureux, même sens, même rôle dans l\'histoire.',
      idx.map(i => 'SCÈNE ' + (i + 1) + ' : ' + ((ep.clips || [])[i] || {}).vo).join('\n'),
      'Réponds en TEXTE, une ligne par scène, exactement ainsi :',
      idx.map(i => 'VOIX ' + (i + 1) + ' : …').join('\n')
    ].join('\n');
  }
  function parseShortVo(text) {
    const out = {}; for (const l of stripUi(clean(text)).split('\n')) { const m = l.match(/^\s*VOIX\s*(\d+)\s*:\s*(.+)$/i); if (m && !/^…$/.test(m[2].trim())) out[Number(m[1]) - 1] = m[2].trim(); }
    return out;
  }
  const voTooLong = (c) => String((c && c.vo) || '').split(/\s+/).filter(Boolean).length > 14;

  /** 3 hooks au choix pour le clip 1 (en gardant la suite du storyboard). */
  function hooksPrompt(ep) {
    const next = (ep.clips || [])[1];
    return [
      'Tu es le réalisateur du studio « Basil et Coco ». ' + GENDER,
      'Personnages :', CHARACTERS.map(c => '- ' + c).join('\n'), DECOR,
      'Vidéo « ' + (ep.title || '') + ' » (' + ((P_KIND(ep)).label) + '). Résumé : ' + (ep.logline || ''),
      next ? 'Le clip 2 commence ainsi : ' + (next.image || next.action || '') : '',
      'Propose 3 HOOKS DIFFÉRENTS pour le clip 1 (0–6 s), chacun d\'un type différent parmi : ' + Object.values(HOOKS).filter(h => h.label !== 'Le plus fort').map(h => h.label + ' (' + h.rule + ')').join(' ; '),
      STORY,
      'Chaque hook doit arrêter le pouce en moins d\'une seconde, relancer à 2–3 s (là où les gens zappent aujourd\'hui), ne rien résoudre et mener naturellement au clip 2.',
      'Mêmes règles : image de départ en 2 phrases courtes (français), prompt Grok en anglais de 35 à 60 mots sur le modèle « 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music. »' + (ep.voiceOver ? ' VOIX : la phrase de voix off anglaise (8 à 14 mots) qui pose le problème ou la promesse.' : ''),
      'Réponds en TEXTE, exactement dans ce format, 3 fois :',
      '=== HOOK 1 : titre court',
      'TYPE : le type de hook',
      'POURQUOI : pourquoi ça accroche, en une phrase',
      'ACTION : …', 'IMAGE : …', 'GROK : 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music.', 'BULLE : … ou « aucune »', 'BRUITAGE : …', ep.voiceOver ? 'VOIX : …' : ''
    ].filter(Boolean).join('\n');
  }
  function P_KIND(ep) { return KINDS[ep.kind] || KINDS.recette; }

  /** Relecture critique de tout le storyboard par ChatGPT. */
  function reviewPrompt(ep) {
    return [
      'Tu es le directeur artistique exigeant du studio « Basil et Coco ». ' + GENDER,
      'Relis ce storyboard de ' + (ep.clips || []).length + ' clips de 6 s et CORRIGE-LE directement :',
      '- le clip 1 doit plonger dans le drama à 0 s (aucune intro calme), relancer à 2–3 s et ne rien résoudre (les spectateurs partent à 2–3 s) ;',
      '- chaque clip : une seule action simple faisable en 6 s par Grok, mains et objets crédibles, continuité exacte avec le clip suivant ;',
      '- recette juste (aucun ingrédient ajouté, étapes dans l\'ordre), vocabulaire de cuisinier précis, français impeccable ;',
      '- SIMPLIFIE : image de départ en 2 phrases courtes max ; prompt Grok en anglais de 35 à 60 mots, modèle « 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music. », sans décrire les personnages ni le décor ;',
      '- le dernier clip récompense : résultat ultra appétissant + réaction, et répond à la question ouverte par le hook.',
      ep.voiceOver ? '- voix off : ligne VOIX en anglais naturel, 8 à 14 mots par scène ; dans le prompt Grok, les personnages ne parlent pas.' : '',
      '',
      (ep.clips || []).map((c, k) => '=== SCÈNE ' + (k + 1) + ' (' + tc(k) + ') : ' + (c.title || '') + '\nACTION : ' + (c.action || '') + '\nIMAGE : ' + (c.image || '') + '\nGROK : ' + (c.grok || '') + '\nBULLE : ' + (c.bubble || 'aucune') + '\nBRUITAGE : ' + (c.sfx || '') + (ep.voiceOver ? '\nVOIX : ' + (c.vo || '') : '')).join('\n\n'),
      '',
      'Réponds en TEXTE, exactement dans ce format, avec toutes les scènes corrigées :',
      'TITRE : …', 'RÉSUMÉ : …', 'CHANGEMENTS : ce que tu as corrigé, en une ou deux phrases',
      sceneFormat(ep.voiceOver, 1), '(puis === SCÈNE 2 …)'
    ].filter(Boolean).join('\n');
  }

  /** Idées de vidéos (pour être aiguillé) : chaque idée = un hook qui tabasse. */
  /** Propositions écrites : 3 histoires (ou 3 astuces), scène par scène, à partir de la recette. */
  // ---- Recherche d'idées (astuces, recettes, histoires) directement dans l'appli
  function searchPrompt(kind, query, seen) {
    const what = { astuce: 'ASTUCES DE CUISINE', recette: 'RECETTES', histoire: 'IDÉES D\'HISTOIRES drôles et tendres liées à la cuisine' }[kind] || 'IDÉES';
    const resume = { astuce: 'l\'astuce expliquée précisément en 1 à 2 phrases (quoi faire, combien de temps, pourquoi ça marche)', recette: 'la recette en 1 à 2 phrases (les ingrédients clés et le résultat qui donne envie)', histoire: 'l\'idée de départ en 1 à 2 phrases (le problème drôle ou touchant)' }[kind] || 'l\'idée en 1 à 2 phrases';
    return [
      'Tu aides le studio « Basil et Coco » (vidéos verticales de 30 s pour TikTok / Reels, public international, cuisine) à trouver quoi tourner.',
      'Cherche (tu peux utiliser le web) et propose 8 ' + what + (query ? ' sur ce thème : « ' + query + ' »' : ' qui marchent bien en ce moment sur TikTok et Instagram') + '.',
      kind === 'astuce' ? 'Chaque astuce doit être VRAIE, utile, surprenante, simple à montrer en images (un geste, un avant/après) et compréhensible sans parler.' : kind === 'recette' ? 'Chaque recette doit être vraie, faisable en vidéo courte et visuelle (textures, gestes, résultat appétissant).' : 'Chaque histoire doit être visuelle, drôle ou tendre, avec un problème clair dès la première seconde.',
      seen && seen.length ? 'Évite ces idées déjà proposées : ' + seen.join(' ; ') : '',
      '',
      'Réponds en TEXTE, exactement dans ce format, sans rien d\'autre :',
      '=== IDEE 1', 'TITRE : un titre court et accrocheur, en français', 'RESUME : ' + resume, 'POURQUOI : pourquoi ça fera réagir ou être partagé (1 phrase)',
      '=== IDEE 2', '(…même format jusqu\'à IDEE 8)'
    ].filter(x => x !== '').join('\n');
  }
  function parseSearch(text) {
    const out = []; const parts = String(text || '').split(/=== *ID[ÉE]E *\d+ *\n?/i).slice(1);
    for (const b of parts) {
      const g = (k, nxt) => { const m = b.match(new RegExp('(?:^|\\n)\\s*' + k + ' *:\\s*([\\s\\S]*?)(?=\\n\\s*(?:' + nxt + ') *:|$)', 'i')); return m ? m[1].trim().replace(/\s*\n\s*/g, ' ') : ''; };
      const it = { title: g('TITRE', 'RESUME|R[ÉE]SUM[ÉE]|POURQUOI'), summary: g('R[ÉE]SUM[ÉE]', 'POURQUOI|TITRE'), why: g('POURQUOI', 'TITRE|RESUME') };
      if (it.title && it.summary) out.push(it);
    }
    return out;
  }
  function ideasPrompt(ep, seen, refine, prev) {
    const N = nClips(ep), kind = KINDS[ep.kind] || KINDS.recette, astuce = ep.kind === 'astuce';
    const drama = DRAMAS[ep.drama] || DRAMAS.auto;
    const rec = [ep.ingredients ? 'Ingrédients : ' + ep.ingredients.split('\n').join(' ; ') : '', ep.steps ? (astuce ? 'L\'astuce : ' : 'Étapes / idée : ') + ep.steps.split('\n').join(' ; ') : ''].filter(Boolean).join('\n');
    return [
      'Tu es le showrunner du studio « Basil et Coco » (deux chefs animés : Basil le wombat, chef sérieux au tablier vert ; Coco le binturong, gourmand et maladroit, au tablier rouge). ' + GENDER,
      'Vidéo verticale de ' + (N * CLIP_SEC) + ' s = ' + N + ' scènes de 6 s, pour TikTok / Reels, public international.' + (ep.voiceOver ? ' Une voix off anglaise explique, Basil et Coco jouent en mime.' : ' Sans paroles.'),
      'Format : ' + kind.label.toUpperCase() + ' — ' + kind.rule,
      ep.title ? 'Sujet : ' + ep.title : 'Sujet : propose toi-même.',
      rec,
      ep.notes ? 'Indications de l\'équipe : ' + ep.notes : '',
      !astuce && ep.drama && ep.drama !== 'auto' ? 'Drama souhaité : ' + drama.label + ' (' + drama.rule + ')' : '',
      '',
      astuce
        ? 'Propose 3 façons DIFFÉRENTES de raconter cette astuce, simples et droit au but. Le HOOK expose le problème que tout le monde connaît (ex. « Ta mayonnaise tranche ? Basil a une astuce pour toi »), puis l\'astuce, la démonstration et le résultat. Coco donne les astuces de pâtisserie, Basil les astuces de cuisine en général.'
        : 'Propose 3 HISTOIRES DIFFÉRENTES tirées de CETTE recette (ses ingrédients, ses vrais pièges, les personnalités de Basil et Coco) : une réaliste et facile à tourner, une drôle et folle, une à suspense. Le drama éclate dès la 1re seconde, relance à 2–3 s (là où les gens zappent), et se résout en montrant le bon geste de la recette.',
      'Chaque scène tient en UNE ligne courte et concrète (ce qu\'on voit).',
      refine ? '' : (seen && seen.length ? 'Évite ces idées déjà proposées : ' + seen.join(' ; ') : ''),
      refine && prev && prev.length ? '\nTes propositions précédentes :\n' + prev.map((x, i) => (i + 1) + '. ' + x.title + ' — hook : ' + x.hook + ' — scènes : ' + (x.scenes || []).join(' / ')).join('\n') : '',
      refine ? '\nNOUVELLE CONSIGNE DE L\'ÉQUIPE (PRIORITAIRE, à respecter dans les 3 nouvelles propositions) : ' + refine : '',
      '',
      'Réponds en TEXTE (pas de JSON), exactement dans ce format, 3 fois :',
      '=== PROPOSITION 1 : titre court',
      'HOOK : ce qu\'on voit de 0 à 2 s, en une phrase',
      Array.from({ length: N }, (_, k) => 'SCÈNE ' + (k + 1) + ' : …').join('\n'),
      'POURQUOI : pourquoi les gens restent, en 10 mots max',
      astuce ? '' : 'DRAMA : catastrophe, chrono, rivalite, mystere, intrus ou rate'
    ].filter(Boolean).join('\n');
  }

  /** Prompt image (ChatGPT) d'un clip. refs = libellés des images jointes, dans l'ordre. */
  function imagePrompt(ep, i, refs) {
    const c = (ep.clips || [])[i] || {};
    const prev = i > 0 && refs && refs.some(r => /clip précédent/.test(r));
    return [
      'Génère cette image : ' + String(c.image || '').trim(),
      (refs && refs.length) ? 'Garde exactement Basil, Coco et la cuisine des images jointes.' + (prev ? ' Même état et même place des objets que l\'image du clip précédent.' : '') : '',
      'Basil et Coco sont deux garçons. Style 3D cinéma chaleureux. Format vertical 9:16.',
      c.bubble ? 'Une bulle ronde avec uniquement « ' + c.bubble + ' ».' : 'Aucun texte.'
    ].filter(Boolean).join('\n');
  }

  /** Prompt vidéo (Grok) d'un clip : celui du storyboard, sinon un prompt de secours. */
  function grokPrompt(ep, i) {
    const c = (ep.clips || [])[i] || {};
    if (String(c.grok || '').trim()) return String(c.grok).trim();
    return '0–6s: ' + (c.action || '') + ' Camera: locked. Audio: ' + (c.sfx || 'kitchen sounds') + ', no dialogue, no music.';
  }

  /** Montage par ChatGPT : les clips sont joints dans l'ordre, ChatGPT renvoie un lien de téléchargement. */
  function montagePrompt(ep, n, opts) {
    opts = opts || {};
    return [
      'Monte une vidéo à partir des ' + n + ' clips joints (« ' + (ep.title || 'Basil et Coco') + ' »). Utilise ton outil de code (Python + FFmpeg) et fais-le directement, sans me poser de question :',
      '1. Garde les clips EXACTEMENT dans l\'ordre où ils sont joints (clip 1, clip 2…), sans en couper le début ni la fin.',
      '2. EXPORT OBLIGATOIRE EN 1080p : vertical 1080×1920 (même si les clips sont en 720p, mets-les à l\'échelle en 1080×1920), 30 images/s, H.264 de bonne qualité (CRF 18 ou mieux) + AAC, compatible TikTok. Vérifie la résolution du fichier final avant de me le donner.',
      '3. Coupes franches entre les clips (pas de fondu), son des clips conservé.',
      (opts.voices && opts.voices.length) ? '4 bis. VOIX OFF : après les clips' + (opts.music ? ' et la musique' : '') + ', les fichiers audio joints suivants sont la voix off, un par clip, dans l\'ordre : ' + opts.voices.map(i => 'clip ' + (i + 1) + ' → démarre à ' + (i * CLIP_SEC + 0.25).toFixed(2) + ' s').join(', ') + '. Place chaque voix à son instant, à plein volume, et baisse le son des clips à environ 55 %' + (opts.music ? ' et la musique à environ 18 %' : '') + ' pour que la voix soit bien claire.' : '',
      opts.music ? '4. Le fichier audio joint est la musique : mixe-la sous le son des clips à environ 35 % du volume, avec un fondu de sortie de 1,5 s à la fin.' : '4. Pas de musique.',
      opts.fix ? '4 ter. CORRECTIONS DEMANDÉES (c\'est un nouveau montage, le précédent ne convenait pas) : ' + opts.fix : '',
      '5. Donne-moi le fichier final en 1080×1920 en LIEN DE TÉLÉCHARGEMENT (nom : ' + String(ep.title || 'montage').replace(/[^\w\- ]/g, '') + '.mp4), avec sa durée.'
    ].join('\n');
  }


  /** Titre + description + hashtags, prêts à copier-coller sur TikTok, Instagram, Facebook. */
  function publishPrompt(ep) {
    const k = P_KIND(ep);
    const story = (ep.clips || []).map((c, i) => (i + 1) + '. ' + (c.title || '') + ' — ' + (c.action || c.image || '')).join('\n');
    return [
      'Tu es le community manager du studio « Basil et Coco » (cuisine, deux personnages 3D : Basil l\'ours et Coco le raton laveur). ' + GENDER,
      'Vidéo verticale « ' + (ep.title || '') + ' » (' + k.label + '). Résumé : ' + (ep.logline || ''),
      story ? 'Les scènes :\n' + story : '',
      'Écris la publication pour TikTok, Instagram Reels et Facebook. Le TITRE, la DESCRIPTION et le texte de COUVERTURE doivent être écrits en ANGLAIS (le public est international) ; seules tes consignes sont en français.',
      '- TITRE (English) : une accroche de 40 à 70 caractères qui donne envie de regarder (curiosité, promesse ou petit drame), 1 ou 2 emojis maximum.',
      '- DESCRIPTION (English) : 3 à 5 lignes courtes. Ligne 1 = l\'accroche. Puis ce qu\'on va découvrir sans tout révéler. Termine par UNE question qui pousse à commenter (ex. un choix, un avis, « What about you? »), puis « Follow for more 🍪 ».',
      '- HASHTAGS : 12 à 15 hashtags COURTS et POPULAIRES, pensés pour être vus par un maximum de monde. Mélange : (1) les hashtags les plus utilisés du moment sur TikTok / Reels pour le public le plus large (ex. #fyp #foryou #viral #trending #foodtok #recipe #easyrecipes…), en te basant sur ce qui marche actuellement ; (2) quelques hashtags directement liés au sujet de CETTE vidéo (ex. pour des citrons : #lemon #citrus #lemonade…). Pas de hashtag long, rare ou trop spécifique que presque personne n\'utilise. Des hashtags français sont acceptés s\'ils sont très utilisés.',
      '- COUVERTURE (English) : le texte court (2 à 5 mots) écrit en gros au milieu de l\'image de couverture : l\'astuce, le nom du plat ou une question qui intrigue.',
      'Réponds en TEXTE, exactement dans ce format :',
      '=== PUBLICATION',
      'TITRE : …',
      'DESCRIPTION : …',
      'HASHTAGS : #… #… #…',
      'COUVERTURE : …'
    ].filter(Boolean).join('\n');
  }
  function parsePublish(text) {
    const t = cut('publish', text); const g = (a, b) => { const m = t.match(new RegExp(a + '\\s*:\\s*([\\s\\S]*?)' + (b ? '(?=\\n\\s*' + b + '\\s*:|$)' : '$'), 'i')); return m ? m[1].trim() : ''; };
    return { title: g('TITRE', 'DESCRIPTION').replace(/^["«]|["»]$/g, ''), description: (g('DESCRIPTION', 'HASHTAGS') + '\n\n' + g('HASHTAGS', 'COUVERTURE').replace(/\s*\n\s*/g, ' ')).trim(), hashtags: '', cover: g('COUVERTURE', '').split('\n')[0].replace(/^["«]|["»]$/g, '').trim() };
  }
  /** Couverture de la vidéo (image 9:16 qui donne envie de cliquer, avec un court texte au milieu). */
  function coverPrompt(ep, refs, hook) {
    const c = (ep.clips || [])[0] || {}; const last = (ep.clips || []).slice(-1)[0] || {};
    const by = {
      astuce: 'C\'est une ASTUCE : montre CLAIREMENT l\'astuce ou son résultat (le problème en petit, la solution bien visible), Basil ou Coco qui la présente avec une expression de « incroyable ! ».',
      recette: 'C\'est une RECETTE : montre le PLAT FINI en gros plan, appétissant, avec des textures qui font saliver (croustillant, fondant, coulant, vapeur, brillance), Basil et Coco gourmands derrière ou à côté.',
      histoire: 'C\'est une HISTOIRE : montre la scène la plus forte, celle qui donne envie de savoir la suite (surprise, catastrophe, regard inquiet), sans révéler la fin.'
    }[ep.kind] || 'Montre le moment le plus appétissant ou le plus surprenant de la vidéo.';
    return [
      'Génère l\'image de COUVERTURE d\'une vidéo TikTok / Reels intitulée « ' + (ep.title || '') + ' ».',
      by,
      'Elle doit donner envie de cliquer : couleurs vives et contrastées, sujet très lisible même en miniature, expressions marquées.',
      'TEXTE PRINCIPAL au MILIEU de l\'image : ' + (hook ? '« ' + hook + ' »' : 'une accroche de 2 à 5 mots, EN ANGLAIS') + '. EN ANGLAIS (jamais en français), en TRÈS GROSSES lettres majuscules 3D, immersives, en relief, qui occupent presque toute la largeur, aux couleurs vives et appétissantes en accord avec le sujet de la vidéo (ex. jaune citron pour un citron), avec contour sombre épais et ombre, parfaitement lisibles même en miniature sur un téléphone, sans aucune faute d\'orthographe, et qui donnent envie de cliquer.',
      'PETIT TEXTE EN HAUT de l\'image (nettement plus petit que le texte principal, dans une pastille ou bandeau) : « ' + ({ astuce: 'KITCHEN HACK', recette: 'RECIPE', histoire: 'STORY' }[ep.kind] || 'COOKING') + ' », pour qu\'on sache tout de suite de quel type de vidéo il s\'agit.',
      c.image ? 'Inspire-toi de ce moment : ' + String((ep.kind === 'recette' ? last.image : c.image) || '').trim() : '',
      (refs && refs.length) ? 'Garde exactement Basil, Coco et la cuisine des images jointes.' : '',
      'Basil et Coco sont deux garçons. Style 3D cinéma chaleureux. Format vertical 9:16. Les seuls textes de l\'image sont l\'accroche du milieu et le petit texte du haut, tous deux en anglais.'
    ].filter(Boolean).join('\n');
  }
  /** Lit le JSON d'une réponse ChatGPT (bloc de code ou texte brut). */
  function parseJson(text) {
    let t = String(text || '');
    const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) t = fence[1];
    t = t.replace(/^\s*(json|JSON)\s*\n/, '').replace(/Copier le code|Copy code/g, '');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('Pas de JSON dans la réponse');
    const raw = t.slice(a, b + 1);
    try { return JSON.parse(raw); }
    catch (e) { return JSON.parse(raw.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')); }
  }

  function normClip(c) {
    c = c || {};
    const s = (v) => String(v == null ? '' : v).trim();
    const o = { title: s(c.title), action: s(c.action), image: s(c.image), grok: s(c.grok), bubble: s(c.bubble), sfx: s(c.sfx) };
    if (c.vo != null) o.vo = s(c.vo);
    return o;
  }

  /** Petits contrôles automatiques d'un clip (affichés comme voyants). */
  function checkClip(ep, i) {
    const c = (ep.clips || [])[i] || {}; const warn = [];
    if (!c.image || c.image.length < 40) warn.push('Image trop vague');
    else if (c.image.split(/\s+/).length > 55) warn.push('Image trop détaillée (vise 2 phrases)');
    if (!c.grok) warn.push('Prompt Grok manquant');
    else {
      const w = c.grok.split(/\s+/).length;
      if (w > 75) warn.push('Prompt Grok trop long (' + w + ' mots, vise 35–60)');
      if (!/0\s*[–-]\s*\d/.test(c.grok)) warn.push('Pas de plages de secondes');
      if (!/audio/i.test(c.grok)) warn.push('Audio non précisé');
      if (/\b(she|her)\b/i.test(c.grok)) warn.push('« she/her » : Coco est un garçon');
    }
    if (/\belle\b/i.test(c.image || '') && /coco/i.test(c.image || '')) warn.push('« elle » : Coco est un garçon');
    if (i === 0 && /(présente|présentation|aligné|ingrédients alignés)/i.test(c.image + ' ' + c.action)) warn.push('Clip 1 trop calme : il doit ouvrir sur le drama');
    if (i === 0 && c.grok && !/2\s*[–-]\s*4\s*s/i.test(c.grok)) warn.push('Hook : pas de relance à 2–3 s');
    if (ep.voiceOver) {
      const v = String(c.vo || '').trim(); const n = v.split(/\s+/).filter(Boolean).length;
      if (!v) warn.push('Voix off manquante');
      else if (n > 14) warn.push('Voix off trop longue (' + n + ' mots, max 14)');
    }
    return warn;
  }

  const NO_SEARCH = 'IMPORTANT : ne fais AUCUNE recherche sur internet et n\'utilise aucun outil. Réponds tout de suite, directement, uniquement dans le format demandé, sans rien avant ni après.';
  const withNS = (f) => function () { return f.apply(null, arguments) + '\n\n' + NO_SEARCH; };
  const api = { searchPrompt, parseSearch, DURATIONS, durations, CLIP_SEC, CHARACTERS, GENDER, DECOR, STYLE, KINDS, DRAMAS, HOOKS, VOICES, TONES, hooksPrompt: withNS(hooksPrompt), INTENSITY, nClips, totalSec, tc, storyboardPrompt: withNS(storyboardPrompt), ideasPrompt: withNS(ideasPrompt), montagePrompt, publishPrompt: withNS(publishPrompt), parsePublish, coverPrompt, clipRewritePrompt: withNS(clipRewritePrompt), reviewPrompt: withNS(reviewPrompt), imagePrompt, grokPrompt, parseJson, normClip, checkClip, parseBlocks, parseStoryboard, parseProposals, parseHooks, parseClip, complete, cut, stripUi, shortenVoPrompt: withNS(shortenVoPrompt), parseShortVo, voTooLong };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BCPrompts = api;
})(typeof window !== 'undefined' ? window : globalThis);
