// Tests du cœur : stockage partagé, prompts, lecture des réponses ChatGPT, montage FFmpeg.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store } = require('../src/main/store');
const P = require('../src/shared/prompts');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bc-test-'));

test('épisodes : création, numéro, dossier renommé avec le titre', () => {
  const s = new Store(tmp());
  const a = s.create({ kind: 'recette', title: 'Cookies' });
  const b = s.create({ kind: 'recette', title: 'Marbré' });
  const h = s.create({ kind: 'histoire', title: 'Le dernier service' });
  assert.equal(a.num, 1); assert.equal(b.num, 2); assert.equal(h.num, 1);
  assert.ok(fs.existsSync(path.join(s.root, 'Ep1 - Cookies', 'episode.json')));
  assert.ok(fs.existsSync(path.join(s.root, 'Hist1 - Le dernier service')));
  const a2 = s.save({ id: a.id, title: 'Cookies géants' });
  assert.ok(a2._dir.endsWith('Ep1 - Cookies géants'));
  assert.ok(!fs.existsSync(path.join(s.root, 'Ep1 - Cookies')));
  assert.equal(s.list().length, 3);
});

test('images : proposition → gardée → remplacée (l\'ancienne est archivée), suppression en corbeille', () => {
  const s = new Store(tmp());
  const e = s.create({ title: 'Test', clips: [{}, {}] });
  const c1 = s.addCandidate(e, 0, Buffer.from('png1'), '.png');
  const c2 = s.addCandidate(e, 0, Buffer.from('png2'), '.png');
  assert.equal(s.candidates(e, 0).length, 2);
  s.keep(e, 0, c1);
  assert.equal(fs.readFileSync(s.kept(e, 0), 'utf8'), 'png1');
  s.keep(e, 0, c2);
  assert.equal(fs.readFileSync(s.kept(e, 0), 'utf8'), 'png2');
  assert.equal(s.candidates(e, 0).length, 1); // l'ancienne gardée reste disponible
  s.discard(s.candidates(e, 0)[0]);
  assert.equal(s.candidates(e, 0).length, 0);
  assert.ok(fs.readdirSync(path.join(s.root, '_Corbeille', 'images')).length === 1);
});

test('références jointes : personnages, décor, puis image du clip précédent', () => {
  const s = new Store(tmp());
  const src = path.join(s.root, 'x.png'); fs.writeFileSync(src, 'x');
  s.addLibrary('personnages', src, 'Basil'); s.addLibrary('personnages', src, 'Coco'); s.addLibrary('decors', src, 'Cuisine');
  const e = s.create({ title: 'Refs', clips: [{}, {}] });
  assert.deepEqual(s.refsFor(e, 0).labels, ['référence de Basil', 'référence de Coco', 'le décor Cuisine']);
  s.keep(e, 0, s.addCandidate(e, 0, Buffer.from('a'), '.png'));
  assert.equal(s.refsFor(e, 1).labels.slice(-1)[0], 'l\'image du clip précédent');
});

test('prompt storyboard : drama à 0 s, nombre de clips, garçons, JSON', () => {
  const t = P.storyboardPrompt({ kind: 'recette', drama: 'catastrophe', tone: 'comique', intensity: 3, nClips: 10, title: 'Cookies' });
  assert.match(t, /60 secondes : 10 clips de 6 secondes/);
  assert.match(t, /Clip 1 \(0–6 s\) : LE HOOK/);
  assert.match(t, /Clip 10 \(54–60 s\) : RÉSOLUTION/);
  assert.match(t, /DEUX GARÇONS/);
  assert.match(t, /avec 10 scènes/);
  const img = P.imagePrompt({ title: 'Cookies', clips: [{ image: 'Basil rattrape le saladier.' }, { image: 'x', bubble: '🧈 120 g' }] }, 1, ['référence de Basil', 'l\'image du clip précédent']);
  assert.match(img, /^Génère cette image : x/); assert.match(img, /clip précédent/); assert.match(img, /🧈 120 g/); assert.match(img, /9:16/);
});

test('lecture des réponses ChatGPT (bloc de code, texte autour, guillemets typographiques)', () => {
  const r = P.parseJson('Voici :\njson\nCopier le code\n{"title":"A","clips":[{"title":"B","grok":"0–2s — x"}]}\nBon tournage !');
  assert.equal(r.clips[0].title, 'B');
  const r2 = P.parseJson('```json\n{"clips":[{"title":"C",}]}\n```');
  assert.equal(r2.clips[0].title, 'C');
  assert.throws(() => P.parseJson('pas de json'));
});

test('voyants de vérification', () => {
  const ep = { clips: [{ image: 'Présentation des ingrédients alignés sur le plan de travail, Basil et Coco derrière, tout est calme et propre.', grok: 'She smiles. 0–6s — x. Audio: none.' }] };
  const w = P.checkClip(ep, 0);
  assert.ok(w.some(x => /Clip 1 trop calme/.test(x)));
  assert.ok(w.some(x => /she\/her/.test(x)));
});

test('montage FFmpeg : 3 clips (avec et sans son) → 1080×1920', { timeout: 180000 }, async () => {
  const montage = require('../src/main/montage');
  const dir = tmp();
  const { execFileSync } = require('child_process');
  const ff = montage.ffmpegPath();
  const mk = (f, color, audio) => execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=' + color + ':s=720x1280:d=2', ...(audio ? ['-f', 'lavfi', '-i', 'sine=d=2'] : []), '-shortest', '-pix_fmt', 'yuv420p', path.join(dir, f)]);
  mk('a.mp4', 'red', true); mk('b.mp4', 'green', false); mk('c.mp4', 'blue', true);
  const out = path.join(dir, 'out', 'final.mp4');
  const r = await montage.assemble({ clips: ['a.mp4', 'b.mp4', 'c.mp4'].map(f => path.join(dir, f)), out });
  assert.ok(fs.existsSync(out));
  assert.ok(r.duration > 5.5 && r.duration < 6.6, 'durée ' + r.duration);
  const info = await montage.probe(out).catch(() => ({}));
  assert.ok(info.audio);
  const meta = (() => { try { execFileSync(ff, ['-i', out]); } catch (e) { return String(e.stderr); } })();
  assert.match(meta, /1080x1920/);
});

test('montage avec voix off et musique : la durée reste celle des clips', { timeout: 180000 }, async () => {
  const montage = require('../src/main/montage');
  const { execFileSync } = require('child_process'); const ff = montage.ffmpegPath(); const dir = tmp();
  for (const c of ['a', 'b']) execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=720x1280:d=6', '-f', 'lavfi', '-i', 'sine=d=6', '-shortest', '-pix_fmt', 'yuv420p', path.join(dir, c + '.mp4')]);
  for (const v of ['v1', 'v2']) execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=f=300:d=3', path.join(dir, v + '.wav')]);
  execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=f=200:d=4', path.join(dir, 'm.mp3')]);
  const out = path.join(dir, 'o.mp4');
  const r = await montage.assemble({ clips: [path.join(dir, 'a.mp4'), path.join(dir, 'b.mp4')], out, music: path.join(dir, 'm.mp3'), voices: [{ file: path.join(dir, 'v1.wav'), start: 0.25 }, { file: path.join(dir, 'v2.wav'), start: 6.25 }] });
  assert.ok(r.duration > 11.5 && r.duration < 12.6, 'durée ' + r.duration);
  assert.ok(r.audio);
});

test('storyboard voix off + hooks : champs et règles de rétention', () => {
  const t = P.storyboardPrompt({ kind: 'astuce', voiceOver: true, hook: 'rate', nClips: 5 });
  assert.match(t, /partent à 2–3 s/); assert.match(t, /MODE VOIX OFF/); assert.match(t, /VOIX : /);
  assert.match(P.hooksPrompt({ clips: [{}, { image: 'x' }] }), /3 HOOKS DIFFÉRENTS/);
  assert.match(P.ideasPrompt({ title: 'Cookies' }), /3 HISTOIRES DIFFÉRENTES/); assert.match(P.ideasPrompt({ kind: 'astuce', title: 'Tomate' }), /3 façons DIFFÉRENTES/);
  assert.equal(P.normClip({ vo: ' Hi ' }).vo, 'Hi');
});

test('réponses écrites : storyboard, propositions, hooks, scène', () => {
  const sb = '**TITRE :** Mayo sauvée\nRÉSUMÉ : La mayo tranche.\n\n=== SCÈNE 1 (0–6 s) : Catastrophe\nACTION : La mayo tranche.\nIMAGE : Gros plan sur le bol.\nGROK : 0–2s: oil splits.\n2–4s: Coco gasps. 4–6s: Basil arrives. Camera: locked. Audio: whisk, no dialogue, no music.\nBULLE : aucune\nBRUITAGE : fouet\nVOIX : Your mayo split?\n=== SCÈNE 2 (6–12 s) : Astuce\nACTION : a\nIMAGE : b\nGROK : 0–2s: a. Audio: x\nBULLE : 🥚 × 1\nBRUITAGE : y';
  const r = P.parseStoryboard(sb);
  assert.equal(r.title, 'Mayo sauvée'); assert.equal(r.clips.length, 2); assert.equal(r.clips[0].bubble, ''); assert.equal(r.clips[1].bubble, '🥚 × 1'); assert.match(r.clips[0].grok, /2–4s: Coco gasps/); assert.equal(r.clips[0].vo, 'Your mayo split?');
  assert.ok(P.complete('storyboard', sb, 2)); assert.ok(!P.complete('storyboard', sb, 3));
  const pr = [1, 2, 3].map(i => '=== PROPOSITION ' + i + ' : Idée ' + i + '\nHOOK : h\nSCÈNE 1 : a\nSCÈNE 2 : b\nSCÈNE 3 : c\nPOURQUOI : w\nDRAMA : catastrophe').join('\n\n');
  const L = P.parseProposals(pr); assert.equal(L.length, 3); assert.deepEqual(L[0].scenes, ['a', 'b', 'c']); assert.equal(L[0].drama, 'catastrophe'); assert.ok(P.complete('proposals', pr, 3));
  const hk = [1, 2, 3].map(i => '=== HOOK ' + i + ' : H' + i + '\nTYPE : chaos\nPOURQUOI : w\nACTION : a\nIMAGE : img\nGROK : 0–2s: x. Audio: y\nBULLE : aucune\nBRUITAGE : z').join('\n');
  assert.equal(P.parseHooks(hk).length, 3); assert.equal(P.parseHooks(hk)[1].title, 'H2');
  assert.equal(P.parseClip('=== SCÈNE 3 (12–18 s) : T\nACTION : a\nIMAGE : i\nGROK : g\nBULLE : aucune\nBRUITAGE : s').image, 'i');
  assert.equal(P.parseStoryboard('{"clips":[{"title":"J","image":"x"}]}').clips[0].title, 'J'); // ancien format JSON
});

test('texte de l\'interface ChatGPT retiré, voix off raccourcies', () => {
  const page = 'TITRE : Citron\nRÉSUMÉ : x\n=== SCÈNE 1 (0–6 s) : A\nACTION : a\nIMAGE : i\nGROK : 0–2s: a. Audio: b\nBULLE : aucune\nBRUITAGE : s\nVOIX : Coco wins!\nCopier\nPartager\n\nChatGPT peut faire des erreurs. Vérifiez les informations importantes.';
  assert.equal(P.parseStoryboard(P.cut('storyboard', page)).clips[0].vo, 'Coco wins!');
  assert.ok(P.voTooLong({ vo: 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen' }));
  assert.deepEqual(P.parseShortVo('SCÈNE 5 : trop long\nVOIX 5 : … \nVOIX 5 : Coco wins again!'), { 4: 'Coco wins again!' });
  assert.ok(P.complete('vo', 'VOIX 5 : Coco wins again!', 1));
});
