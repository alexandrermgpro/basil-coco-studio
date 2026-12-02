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
    astuce: { label: 'Astuce', icon: '💡', rule: "UNE astuce de cuisine utile et surprenante. Le drama, c'est le problème que l'astuce résout (coquille dans le bol, oignon qui fait pleurer, pâte qui colle…). Structure : galère spectaculaire → découverte de l'astuce → démonstration claire → résultat parfait." },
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
    '- 8 à 14 mots maximum par clip (6 s), pour laisser respirer l\'image.',
    '- Clip 1 : la voix pose le problème ou la promesse dès les premiers mots (« Your cookies keep spreading? Watch this. »).',
    '- Clips du milieu : la voix donne l\'astuce ou l\'étape clé, avec les quantités importantes.',
    '- Dernier clip : la réponse + une petite chute ou un appel (« Save this for later. »).'
  ].join('\n');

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

  function nClips(ep) { const n = Number(ep && ep.nClips) || 5; return Math.min(6, Math.max(3, n)); }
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
      STORY,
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
      'Pour CHAQUE clip, donne :',
      '- "title" : 3 à 6 mots, pour l\'équipe.',
      '- "action" : une phrase : ce qui se passe et pourquoi c\'est captivant.',
      '- "image" : en FRANÇAIS, l\'image fixe de DÉPART du clip, SIMPLE et précise, 2 phrases courtes maximum (40 mots max) : le cadrage, qui fait quoi avec quoi, l\'expression. Seulement l\'essentiel visible, pas de détails inutiles.',
      '- "grok" : en ANGLAIS, le prompt vidéo prêt à coller dans Grok, LE PLUS SIMPLE POSSIBLE (35 à 60 mots), exactement sur ce modèle :\n  « 0–2s: [une action simple]. 2–4s: [une action simple]. 4–6s: [résultat final]. Camera: locked (ou slow push-in pour un moment fort). Audio: [1 ou 2 bruitages], no dialogue, no music. »\n  Une phrase courte par plage, des verbes concrets. Ne décris PAS les personnages ni le décor (l\'image de référence suffit).',
      '- "bubble" : bulle de quantité SANS MOT, emoji + chiffres (ex. "🧈 120 g", "🥚 × 2", "🔥 180 °C ⏱️ 12 min"), seulement quand le clip ajoute un ingrédient dosé ou montre une cuisson ; sinon "".',
      '- "sfx" : le bruitage clé du clip en quelques mots.',
      vo ? '- "vo" : la phrase de voix off en ANGLAIS pour ce clip (8 à 14 mots). Dans "grok", termine Audio par : soft kitchen sounds only, the characters do not speak, no dialogue, no music.' : '',
      '',
      opts.fix ? 'CORRECTIONS DEMANDÉES : ' + opts.fix : '',
      'Réponds UNIQUEMENT avec un bloc de code JSON valide, sans texte autour :',
      '{"title":"","logline":"une phrase qui résume la vidéo","clips":[{"title":"","action":"","image":"","grok":"","bubble":"","sfx":""' + (vo ? ',"vo":""' : '') + '}]}',
      'Exactement ' + N + ' clips.'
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
      'Clip ' + (i + 1) + ' actuel :', JSON.stringify(ep.clips[i] || {}, null, 1),
      '',
      'Réécris UNIQUEMENT le clip ' + (i + 1) + (instruction ? ' en suivant cette consigne : ' + instruction : ' pour le rendre plus fort, plus clair et plus facile à générer') + '.',
      'Garde la continuité avec le clip précédent et le suivant. Mêmes règles : image de départ en 2 phrases courtes, prompt Grok en anglais de 35 à 60 mots sur le modèle « 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music. »',
      ep.voiceOver ? 'Mode voix off : garde un champ "vo" (anglais naturel, 8 à 14 mots).' : '',
      'Réponds UNIQUEMENT avec un bloc de code JSON : {"title":"","action":"","image":"","grok":"","bubble":"","sfx":""' + (ep.voiceOver ? ',"vo":""' : '') + '}'
    ].filter(Boolean).join('\n');
  }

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
      'Mêmes règles : image de départ en 2 phrases courtes (français), prompt Grok en anglais de 35 à 60 mots sur le modèle « 0–2s: … 2–4s: … 4–6s: … Camera: … Audio: …, no dialogue, no music. »' + (ep.voiceOver ? ' Ajoute "vo" : la phrase de voix off anglaise (8 à 14 mots) qui pose le problème ou la promesse.' : ''),
      'Réponds UNIQUEMENT avec un bloc de code JSON : {"hooks":[{"type":"","why":"pourquoi ça accroche, en une phrase","title":"","action":"","image":"","grok":"","bubble":"","sfx":""' + (ep.voiceOver ? ',"vo":""' : '') + '}]}'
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
      ep.voiceOver ? '- voix off : champ "vo" en anglais naturel, 8 à 14 mots par clip ; dans le prompt Grok, les personnages ne parlent pas.' : '',
      '',
      JSON.stringify({ title: ep.title, kind: ep.kind, drama: ep.drama, clips: ep.clips }, null, 1),
      '',
      'Réponds UNIQUEMENT avec un bloc de code JSON au même format : {"title":"","logline":"","clips":[{"title":"","action":"","image":"","grok":"","bubble":"","sfx":""' + (ep.voiceOver ? ',"vo":""' : '') + '}],"changes":"en une ou deux phrases, ce que tu as corrigé"}'
    ].filter(Boolean).join('\n');
  }

  /** Idées de vidéos (pour être aiguillé) : chaque idée = un hook qui tabasse. */
  function ideasPrompt(ep, seen) {
    const kind = KINDS[ep.kind] || KINDS.recette;
    const rec = [ep.ingredients ? 'Ingrédients : ' + ep.ingredients.split('\n').join(' ; ') : '', ep.steps ? 'Étapes / idée : ' + ep.steps.split('\n').join(' ; ') : ''].filter(Boolean).join('\n');
    return [
      'Tu es le showrunner du studio « Basil et Coco » (deux chefs animés : ' + CHARACTERS.map(c => c.split(':')[0]).join(' et ') + '). ' + GENDER,
      'Vidéos verticales de ' + totalSec(ep) + ' s (clips de 6 s) pour TikTok / Reels, public international, enfants et parents.' + (ep.voiceOver ? ' Une voix off anglaise raconte, Basil et Coco jouent en mime.' : ' Sans paroles.'),
      'Format : ' + kind.label.toUpperCase() + ' (' + kind.rule + ').',
      ep.title ? 'Sujet : ' + ep.title : 'Sujet : à toi de proposer des recettes gourmandes et populaires.',
      rec,
      ep.notes ? 'Indications de l\'équipe : ' + ep.notes : '',
      '',
      'Propose 8 idées de DRAMA tirées de CETTE recette précise : ses ingrédients, ses gestes, ses pièges réels (pâte qui colle, blancs qui retombent, caramel qui brûle, œuf qui ne veut pas se casser, four trop chaud…), et les personnalités de Basil (le chef sérieux) et Coco (le gourmand maladroit).',
      'Chaque idée a un HOOK DE FOU : une image de 0 à 2 s qui arrête le pouce en moins d\'une seconde, compréhensible sans le son, avec un mouvement et une émotion énormes. Pas de hook mou (« Basil et Coco présentent… » est interdit).',
      'Varie : 3 idées réalistes et faciles à tourner, 3 idées drôles et folles (situation absurde, lieu inattendu, objet détourné), 2 idées « suspense » qui gardent un mystère jusqu\'à la fin. Varie aussi les types de hook : ' + Object.keys(HOOKS).filter(k => k !== 'auto').join(', ') + '.',
      'Le drama doit servir la recette : en le résolvant, on montre le bon geste.',
      seen && seen.length ? 'Évite ces idées déjà proposées : ' + seen.join(' ; ') : '',
      'Réponds UNIQUEMENT avec un bloc de code JSON : {"ideas":[{"title":"titre court","hook":"ce qu\'on voit de 0 à 2 s, en une phrase","pitch":"le drama et sa résolution en une phrase","why":"pourquoi ça accroche, en 8 mots max","drama":"catastrophe|chrono|rivalite|mystere|intrus|rate","hookType":"' + Object.keys(HOOKS).filter(k => k !== 'auto').join('|') + '","tone":"comique|suspense|tendre|epique","level":"facile|fou|suspense"}]}'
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
      '5. Donne-moi le fichier final en 1080×1920 en LIEN DE TÉLÉCHARGEMENT (nom : ' + String(ep.title || 'montage').replace(/[^\w\- ]/g, '') + '.mp4), avec sa durée.'
    ].join('\n');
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
      else if (n > 16) warn.push('Voix off trop longue (' + n + ' mots, max 14)');
    }
    return warn;
  }

  const NO_SEARCH = 'IMPORTANT : ne fais AUCUNE recherche sur internet et n\'utilise aucun outil. Réponds tout de suite, directement, avec uniquement le bloc de code JSON demandé.';
  const withNS = (f) => function () { return f.apply(null, arguments) + '\n\n' + NO_SEARCH; };
  const api = { CLIP_SEC, CHARACTERS, GENDER, DECOR, STYLE, KINDS, DRAMAS, HOOKS, VOICES, TONES, hooksPrompt: withNS(hooksPrompt), INTENSITY, nClips, totalSec, tc, storyboardPrompt: withNS(storyboardPrompt), ideasPrompt: withNS(ideasPrompt), montagePrompt, clipRewritePrompt: withNS(clipRewritePrompt), reviewPrompt: withNS(reviewPrompt), imagePrompt, grokPrompt, parseJson, normClip, checkClip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BCPrompts = api;
})(typeof window !== 'undefined' ? window : globalThis);
