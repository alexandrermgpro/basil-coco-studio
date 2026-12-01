// Aperçu sans l'appli : fausses données pour voir l'interface (non inclus dans l'installateur).
(function () {
  const M = (f) => '../../preview/media/' + f;
  const clips = [
    { title: 'Le saladier s\'envole', action: 'Coco glisse sur une flaque de lait : le saladier de pâte à cookies part dans les airs, Basil plonge pour le rattraper.', image: 'Plan large de la cuisine. Coco, en plein dérapage sur une petite flaque de lait, bras en l\'air, yeux écarquillés ; le grand saladier en verre rempli de pâte à cookies est suspendu en l\'air au-dessus du plan de travail. Basil, à droite, plonge les deux bras tendus vers le saladier, bouche grande ouverte. Pépites de chocolat qui volent autour.', grok: '6-second vertical 9:16 animation from the reference image. Keep the exact characters, outfits, kitchen and lighting.\n0–2s — The glass bowl of cookie dough keeps rising slowly in the air; chocolate chips float around it. Coco slides on the milk puddle, arms up.\n2–4s — Basil dives forward and catches the bowl with both hands just above the counter.\n4–6s — Basil freezes, bowl safe against his chest; Coco steadies himself on the counter with one hand and exhales in relief.\nExactly two arms and two hands per chef. The bowl never breaks.\nCamera: locked, slight push-in at 4s.\nAudio: sliding squeak, whoosh, soft catch thump, quiet kitchen ambience. No dialogue, no music.', bubble: '', sfx: 'glissade, whoosh', ok: true },
    { title: 'Le beurre et les sucres', action: 'Encore essoufflé, Basil verse le beurre fondu sur les deux sucres pendant que Coco fouette.', image: 'Plan rapproché sur le plan de travail. Basil verse en filet le beurre fondu doré d\'une petite casserole tenue de la main droite dans le saladier (même saladier en verre) contenant le sucre roux et le sucre blanc. Coco tient le fouet de la main droite, le saladier de la main gauche, encore un peu ébouriffé.', grok: '6-second vertical 9:16 animation from the reference image. Keep the exact characters, outfits, kitchen and lighting.\n0–2s — Basil finishes pouring the golden melted butter in a thin stream onto the brown and white sugar.\n2–4s — Basil sets the saucepan down; Coco starts whisking, left hand holding the bowl.\n4–6s — The mixture turns glossy and creamy; Coco nods, proud.\nTwo hands per chef. Same glass bowl as before.\nCamera: locked.\nAudio: butter stream, steady whisking. No dialogue, no music.', bubble: '🧈 120 g · 🟫 100 g · ⚪ 50 g', sfx: 'fouet', ok: true },
    { title: 'L\'œuf qui fait de la résistance', action: 'Coco casse l\'œuf : un bout de coquille tombe dans la pâte. Suspense.', image: 'Gros plan sur le saladier. Coco vient de casser un œuf au-dessus de la pâte : le jaune glisse, un petit morceau de coquille tombe en même temps. Basil, à côté, se penche, les sourcils levés.', grok: '6-second vertical 9:16 animation from the reference image.\n0–2s — The yolk slides into the creamy mixture; a tiny shell piece falls with it.\n2–4s — Coco freezes; Basil leans in, eyebrows up.\n4–6s — Basil scoops the shell out with a half eggshell in one clean move.\nCamera: locked close-up.\nAudio: egg crack, soft plop. No dialogue, no music.', bubble: '🥚 × 1', sfx: 'crac, plop', ok: false },
    { title: 'La farine, sans nuage', action: 'Basil tamise la farine avec la levure, doucement cette fois.', image: 'Plan rapproché : Basil tient un tamis au-dessus du saladier et tapote le bord de la main gauche ; une pluie fine de farine tombe. Coco protège son visage avec un torchon, l\'air méfiant.', grok: '', bubble: '🌾 200 g · 🧂 5 g', sfx: 'tamis', ok: false },
    { title: 'Les cookies géants', action: 'Les cookies sortent du four, dorés et fondants : Basil et Coco croquent en même temps.', image: 'Plaque de cookies géants dorés juste sortie du four, vapeur qui s\'élève, pépites de chocolat brillantes et fondantes. Basil et Coco derrière, chacun un cookie à la main, cassé en deux, le chocolat qui file.', grok: '6-second vertical 9:16 animation from the reference image.\n0–2s — Steam rises from the golden cookies; melted chocolate glistens.\n2–4s — Basil and Coco slowly pull their cookies apart; chocolate stretches.\n4–6s — They bite at the same time, close their eyes, then grin at each other.\nCamera: slow push-in on the cookies.\nAudio: soft crunch, warm ambience. No dialogue, no music.', bubble: '🔥 180 °C ⏱️ 11 min', sfx: 'croustillant', ok: true }
  ];
  const eps = [
    { id: 'e1', num: 9, kind: 'recette', title: 'Cookies géants (sauvetage)', drama: 'catastrophe', tone: 'comique', intensity: 3, nClips: 5, clips, logline: 'Le saladier de pâte à cookies s\'envole dès la 1re seconde : Basil le rattrape, et la recette continue jusqu\'aux cookies géants.', ingredients: '120 g de beurre fondu\n100 g de sucre roux\n50 g de sucre blanc\n1 œuf\n200 g de farine\n5 g de levure\n150 g de pépites de chocolat', steps: 'Mélanger le beurre fondu et les sucres\nAjouter l\'œuf\nTamiser farine et levure\nAjouter les pépites\nFormer de grosses boules\nCuire 11 min à 180 °C', updatedAt: '2026-12-01' },
    { id: 'e2', num: 3, kind: 'astuce', title: 'L\'œuf sans coquille', drama: 'rate', clips: [], updatedAt: '2026-11-30' },
    { id: 'e3', num: 1, kind: 'histoire', title: 'Le dernier service', drama: 'chrono', clips: clips.slice(0, 4), updatedAt: '2026-11-29' },
    { id: 'e4', num: 8, kind: 'recette', title: 'Pain d\'épices moelleux', drama: 'mystere', clips: clips.slice(0, 5), updatedAt: '2026-11-28' }
  ];
  const media = { clips: [
    { kept: M('f1.jpg'), candidates: [], clip: M('c1.mp4') },
    { kept: M('f2.jpg'), candidates: [M('g2.jpg')], clip: M('c2.mp4') },
    { kept: null, candidates: [M('f3.jpg'), M('g3.jpg')], clip: null },
    { kept: null, candidates: [], clip: null },
    { kept: M('f5.jpg'), candidates: [], clip: M('c5.mp4') }
  ], montages: [M('c4.mp4')], dir: 'C:\\Users\\Alex\\Google Drive\\Basil et Coco Studio\\Ep9 - Cookies géants' };
  const later = (v) => new Promise(r => setTimeout(() => r(v), 30));
  const noop = () => () => {};
  window.__mockGpt = null;
  window.bc = {
    fileUrl: (p) => p,
    info: () => later({ version: '0.1.0', root: 'C:\\Users\\Alex\\Google Drive\\Basil et Coco Studio', settings: { pauseMin: 8, pauseMax: 20 } }),
    list: () => later(eps), create: (d) => later(Object.assign({ id: 'n' + Date.now(), num: 10, clips: [] }, d)), save: (p) => later(Object.assign(eps.find(e => e.id === p.id), p)),
    media: (id) => later(id === 'e2' ? { clips: [], montages: [] } : id === 'e4' ? { clips: [{ kept: M('f6.jpg') }], montages: [] } : id === 'e3' ? { clips: [{ kept: M('f7.jpg') }], montages: [] } : media),
    lib: () => later({ personnages: [{ name: 'Basil', file: M('g4.jpg') }, { name: 'Coco', file: M('g5.jpg') }], decors: [{ name: 'Cuisine', file: M('f1.jpg') }] }),
    sbPrompt: () => later(''), ask: () => later('{}'), genImages: () => later({}), keep: () => later(), discard: () => later(), importImage: () => later(),
    gptPause: () => later(), gptResume: () => later(), gptStop: () => later(), gptCancel: () => later(),
    grokTarget: (t) => later(t), importClip: () => later(), removeClip: () => later(), pickMusic: () => later('Basil_and_Coco_30_secondes.mp3'), runMontage: () => later({}), gptMontage: () => later({}),
    studio: () => later({ voice: 'am_michael', speed: 1 }), setStudio: (s) => later(s), saveVo: () => later(),
    libAdd: () => later(), libRemove: () => later(), open: () => later(), show: () => later(), setSettings: (s) => later(s), pickRoot: () => later(null), installUpdate: () => later(),
    onGpt: (fn) => { window.__mockGpt = fn; return () => {}; }, onGptDone: noop, onImage: noop, onGrokDownload: noop, onMontage: noop, onShared: noop, onUpdate: (fn) => { window.__mockUpd = fn; return () => {}; },
    isApp: false
  };
})();
