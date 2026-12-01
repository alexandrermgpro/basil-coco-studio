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

  const TONES = {
    comique: { label: 'Comique', rule: 'Ton comique : gags visuels, expressions exagérées mais mignonnes.' },
    suspense: { label: 'Suspense', rule: 'Ton suspense : tension, regards inquiets, révélation finale.' },
    tendre: { label: 'Tendre', rule: 'Ton tendre : complicité, entraide, fierté partagée.' },
    epique: { label: 'Épique', rule: 'Ton épique : mise en scène grandiose, ralentis gourmands, triomphe final.' }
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
    const subject = [
      ep.title ? 'Sujet : ' + ep.title : '',
      ep.ingredients ? 'Ingrédients :\n' + ep.ingredients : '',
      ep.steps ? 'Étapes :\n' + ep.steps : '',
      ep.notes ? 'Idées et consignes de l\'équipe : ' + ep.notes : ''
    ].filter(Boolean).join('\n');
    const plan = [];
    for (let i = 0; i < N; i++) {
      let role;
      if (i === 0) role = 'LE DRAMA ÉCLATE. On est déjà en plein dedans à 0 s : pas d\'intro, pas de présentation des ingrédients, pas de plan calme. L\'image la plus forte et la plus lisible de toute la vidéo, compréhensible en 1 seconde sans le son.';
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
      tone.rule + ' ' + intensity,
      'Aucune parole, aucun texte à l\'écran (sauf bulles de quantités) : tout se comprend par l\'image, les gestes et les expressions, pour un public international, enfants comme parents. Jamais méchant ni effrayant.',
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
      '- "image" : en FRANÇAIS, l\'image fixe de DÉPART du clip, très précise (2 à 4 phrases) : qui est où, qui tient quoi et avec quelle main, ingrédients et ustensiles visibles et leur place, cadrage (plan large / plan rapproché / gros plan), expressions. Le geste est déjà commencé. Aucun texte dans l\'image.',
      '- "grok" : en ANGLAIS, le prompt vidéo prêt à coller dans Grok, court et essentiel (60 à 110 mots), structuré ainsi : « 6-second vertical 9:16 animation from the reference image. Keep the exact characters, outfits, kitchen and lighting. » puis « 0–2s — … », « 2–4s — … », « 4–6s — … » (qui fait quoi, avec quelle main, le mouvement précis, l\'état final), puis 1 ou 2 contraintes utiles à CE clip (mains, objets, continuité), puis « Camera: … » (fixe par défaut ; léger push-in seulement pour un moment fort ou gourmand) et « Audio: … » (bruitages réalistes de cuisine liés aux gestes, ambiance discrète ; no dialogue, no music).',
      '- "bubble" : bulle de quantité SANS MOT, emoji + chiffres (ex. "🧈 120 g", "🥚 × 2", "🔥 180 °C ⏱️ 12 min"), seulement quand le clip ajoute un ingrédient dosé ou montre une cuisson ; sinon "".',
      '- "sfx" : le bruitage clé du clip en quelques mots.',
      '',
      opts.fix ? 'CORRECTIONS DEMANDÉES : ' + opts.fix : '',
      'Réponds UNIQUEMENT avec un bloc de code JSON valide, sans texte autour :',
      '{"title":"","logline":"une phrase qui résume la vidéo","clips":[{"title":"","action":"","image":"","grok":"","bubble":"","sfx":""}]}',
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
      'Garde la continuité avec le clip précédent et le suivant. Mêmes règles : image de départ en français précise, prompt Grok en anglais 60 à 110 mots avec plages 0–2s / 2–4s / 4–6s, Camera, Audio (no dialogue, no music).',
      'Réponds UNIQUEMENT avec un bloc de code JSON : {"title":"","action":"","image":"","grok":"","bubble":"","sfx":""}'
    ].join('\n');
  }

  /** Relecture critique de tout le storyboard par ChatGPT. */
  function reviewPrompt(ep) {
    return [
      'Tu es le directeur artistique exigeant du studio « Basil et Coco ». ' + GENDER,
      'Relis ce storyboard de ' + (ep.clips || []).length + ' clips de 6 s et CORRIGE-LE directement :',
      '- le clip 1 doit plonger dans le drama à 0 s (aucune intro calme) ;',
      '- chaque clip : une seule action simple faisable en 6 s par Grok, mains et objets crédibles, continuité exacte avec le clip suivant ;',
      '- recette juste (aucun ingrédient ajouté, étapes dans l\'ordre), vocabulaire de cuisinier précis, français impeccable ;',
      '- prompts Grok en anglais, 60 à 110 mots, plages 0–2s / 2–4s / 4–6s, Camera, Audio (no dialogue, no music) ;',
      '- le dernier clip récompense : résultat ultra appétissant + réaction.',
      '',
      JSON.stringify({ title: ep.title, kind: ep.kind, drama: ep.drama, clips: ep.clips }, null, 1),
      '',
      'Réponds UNIQUEMENT avec un bloc de code JSON au même format : {"title":"","logline":"","clips":[{"title":"","action":"","image":"","grok":"","bubble":"","sfx":""}],"changes":"en une ou deux phrases, ce que tu as corrigé"}'
    ].join('\n');
  }

  /** Idées de vidéos (pour être aiguillé) : chaque idée = un hook qui tabasse. */
  function ideasPrompt(ep, seen) {
    const kind = KINDS[ep.kind] || KINDS.recette;
    return [
      'Tu es le showrunner du studio « Basil et Coco » (deux chefs animés : ' + CHARACTERS.map(c => c.split(':')[0]).join(' et ') + '). ' + GENDER,
      'Vidéos verticales sans paroles de ' + totalSec(ep) + ' s pour TikTok / Reels, public international, enfants et parents.',
      'Propose 6 idées de vidéos au format ' + kind.label.toUpperCase() + ' (' + kind.rule + ')' + (ep.title ? ', sur ce sujet : ' + ep.title : '') + (ep.notes ? '. Indications de l\'équipe : ' + ep.notes : '') + '.',
      'Chaque idée commence par un HOOK qui arrête le pouce en moins d\'une seconde : une image choc, drôle ou intrigante, en plein drama, compréhensible sans le son. Varie les dramas (catastrophe, course contre la montre, duel, mystère, intrus, raté → réussi) et les lieux quand c\'est drôle. Mélange idées simples et idées plus folles.',
      seen && seen.length ? 'Évite ces idées déjà proposées : ' + seen.join(' ; ') : '',
      'Réponds UNIQUEMENT avec un bloc de code JSON : {"ideas":[{"title":"titre court","hook":"la 1re image en une phrase","pitch":"l\'histoire en une phrase","drama":"catastrophe|chrono|rivalite|mystere|intrus|rate","tone":"comique|suspense|tendre|epique"}]}'
    ].filter(Boolean).join('\n');
  }

  /** Prompt image (ChatGPT) d'un clip. refs = libellés des images jointes, dans l'ordre. */
  function imagePrompt(ep, i, refs) {
    const c = (ep.clips || [])[i] || {};
    const N = (ep.clips || []).length;
    const refTxt = (refs && refs.length) ? 'Images jointes, dans l\'ordre : ' + refs.join(', ') + '. Reproduis EXACTEMENT Basil, Coco et la cuisine des références (visages, fourrure, couleurs, tabliers, toques, logos BC), sans changer aucun détail.' : 'Reproduis exactement Basil et Coco tels que décrits.';
    return [
      'Génère UNE image (pas de collage, pas de planche) : image de départ du clip ' + (i + 1) + '/' + N + ' de la vidéo « ' + (ep.title || 'Basil et Coco') + ' ».',
      String(c.image || '').trim(),
      refTxt,
      (i > 0 && refs && refs.some(r => /clip précédent/.test(r))) ? 'Continuité : même cuisine, mêmes ustensiles et ingrédients à la même place que dans l\'image du clip précédent, la préparation dans l\'état où elle était à la fin du clip précédent.' : '',
      GENDER.replace('RÈGLE ABSOLUE : ', ''),
      'Style : ' + STYLE + ' Expressions très lisibles, textures de nourriture bien visibles.',
      c.bubble ? 'Bulle ronde style dessin animé, nette et lisible, avec uniquement : « ' + c.bubble + ' » (emoji + chiffres, aucun mot).' : 'Aucun texte, aucune lettre, aucun logo ajouté dans l\'image.',
      'Format vertical 9:16, personnages entiers ou bien cadrés, visages jamais coupés.'
    ].filter(Boolean).join('\n');
  }

  /** Prompt vidéo (Grok) d'un clip : celui du storyboard, sinon un prompt de secours. */
  function grokPrompt(ep, i) {
    const c = (ep.clips || [])[i] || {};
    if (String(c.grok || '').trim()) return String(c.grok).trim();
    return '6-second vertical 9:16 animation from the reference image. Keep the exact characters, outfits, kitchen and lighting.\n0–6s — ' + (c.action || '') + '\nExactly two arms and two hands per chef. No morphing, no objects appearing or disappearing.\nCamera: locked.\nAudio: natural kitchen sounds' + (c.sfx ? ' (' + c.sfx + ')' : '') + ', quiet ambience. No dialogue, no music.';
  }

  /** Montage par ChatGPT : les clips sont joints dans l'ordre, ChatGPT renvoie un lien de téléchargement. */
  function montagePrompt(ep, n, opts) {
    opts = opts || {};
    return [
      'Monte une vidéo à partir des ' + n + ' clips joints (« ' + (ep.title || 'Basil et Coco') + ' »). Utilise ton outil de code (Python + FFmpeg) et fais-le directement, sans me poser de question :',
      '1. Garde les clips EXACTEMENT dans l\'ordre où ils sont joints (clip 1, clip 2…), sans en couper le début ni la fin.',
      '2. Format vertical 1080×1920, 30 images/s, H.264 + AAC, compatible TikTok.',
      '3. Coupes franches entre les clips (pas de fondu), son des clips conservé.',
      opts.music ? '4. Le fichier audio joint est la musique : mixe-la sous le son des clips à environ 35 % du volume, avec un fondu de sortie de 1,5 s à la fin.' : '4. Pas de musique.',
      '5. Donne-moi le fichier final en LIEN DE TÉLÉCHARGEMENT (nom : ' + String(ep.title || 'montage').replace(/[^\w\- ]/g, '') + '.mp4), avec sa durée.'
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
    return { title: s(c.title), action: s(c.action), image: s(c.image), grok: s(c.grok), bubble: s(c.bubble), sfx: s(c.sfx) };
  }

  /** Petits contrôles automatiques d'un clip (affichés comme voyants). */
  function checkClip(ep, i) {
    const c = (ep.clips || [])[i] || {}; const warn = [];
    if (!c.image || c.image.length < 60) warn.push('Image trop vague');
    if (!c.grok) warn.push('Prompt Grok manquant');
    else {
      const w = c.grok.split(/\s+/).length;
      if (w > 150) warn.push('Prompt Grok long (' + w + ' mots)');
      if (!/0\s*[–-]\s*\d/.test(c.grok)) warn.push('Pas de plages de secondes');
      if (!/audio/i.test(c.grok)) warn.push('Audio non précisé');
      if (/\b(she|her)\b/i.test(c.grok)) warn.push('« she/her » : Coco est un garçon');
    }
    if (/\belle\b/i.test(c.image || '') && /coco/i.test(c.image || '')) warn.push('« elle » : Coco est un garçon');
    if (i === 0 && /(présente|présentation|aligné|ingrédients alignés)/i.test(c.image + ' ' + c.action)) warn.push('Clip 1 trop calme : il doit ouvrir sur le drama');
    return warn;
  }

  const api = { CLIP_SEC, CHARACTERS, GENDER, DECOR, STYLE, KINDS, DRAMAS, TONES, INTENSITY, nClips, totalSec, tc, storyboardPrompt, ideasPrompt, montagePrompt, clipRewritePrompt, reviewPrompt, imagePrompt, grokPrompt, parseJson, normClip, checkClip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BCPrompts = api;
})(typeof window !== 'undefined' ? window : globalThis);
