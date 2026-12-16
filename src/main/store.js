// Stockage : tout est dans UN dossier (par défaut Documents/Basil et Coco Studio).
// Mets ce dossier dans Google Drive pour ordinateur : tout part dans le Drive tout seul et ton pote voit tout.
//   <racine>/Ep9 - Titre/episode.json      le storyboard et l'état
//   <racine>/Ep9 - Titre/images/clip-1.png  images gardées      (images/a-valider/ : propositions)
//   <racine>/Ep9 - Titre/clips/clip-1.mp4   clips Grok
//   <racine>/Ep9 - Titre/montage/…          vidéo finale
//   <racine>/_Bibliothèque/{personnages,decors}/  images de référence
'use strict';
const fs = require('fs');
const path = require('path');

const EP_FILE = 'episode.json';
const LIB = '_Bibliothèque';
const safe = (s) => String(s || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Sans titre';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const IMG = /\.(png|jpe?g|webp)$/i;

class Store {
  constructor(root) { this.setRoot(root); }
  setRoot(root) {
    this.root = root;
    // Dossier partagé indisponible (Google Drive pour ordinateur pas encore démarré, disque absent) : l'appli démarre quand même
    try {
      fs.mkdirSync(root, { recursive: true });
      for (const d of ['personnages', 'decors']) fs.mkdirSync(path.join(root, LIB, d), { recursive: true });
    } catch (_) { /* signalé dans l'appli : « dossier introuvable » */ }
  }

  epTag(ep) { return (ep.kind === 'histoire' ? 'Hist' : ep.kind === 'astuce' ? 'Astuce' : 'Ep') + (ep.num || '?'); }
  dirName(ep) { return safe(this.epTag(ep) + ' - ' + (ep.title || 'Sans titre')); }

  list() {
    const out = [];
    let dirs = []; try { dirs = fs.readdirSync(this.root, { withFileTypes: true }); } catch (_) { return out; }
    for (const d of dirs) {
      if (!d.isDirectory() || d.name.startsWith('_')) continue;
      const f = path.join(this.root, d.name, EP_FILE);
      try { const ep = JSON.parse(fs.readFileSync(f, 'utf8')); ep._dir = path.join(this.root, d.name); out.push(ep); } catch (_) {}
    }
    return out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  }
  find(id) { return this.list().find(e => e.id === id) || null; }

  nextNum(kind) {
    const same = this.list().filter(e => (e.kind === 'histoire') === (kind === 'histoire') && (e.kind === 'astuce') === (kind === 'astuce'));
    return same.reduce((m, e) => Math.max(m, Number(e.num) || 0), 0) + 1;
  }

  create(data) {
    const ep = Object.assign({ id: uid(), kind: 'recette', title: '', drama: 'auto', tone: 'comique', intensity: 2, clips: [], images: {}, videos: {}, createdAt: new Date().toISOString() }, data || {});
    if (!ep.num) ep.num = this.nextNum(ep.kind);
    return this._write(ep, null);
  }

  /** Enregistre (et renomme le dossier si le titre ou le numéro a changé). */
  save(patch) {
    const cur = this.find(patch.id);
    if (!cur) throw new Error('Épisode introuvable');
    const ep = Object.assign({}, cur, patch);
    return this._write(ep, cur._dir);
  }

  _write(ep, oldDir) {
    const dir = path.join(this.root, this.dirName(ep));
    if (oldDir && oldDir !== dir) {
      if (!fs.existsSync(dir)) { try { fs.renameSync(oldDir, dir); } catch (_) { return this._write(ep, null); } }
    }
    fs.mkdirSync(dir, { recursive: true });
    for (const d of ['images', 'images/a-valider', 'clips', 'montage']) fs.mkdirSync(path.join(dir, d), { recursive: true });
    const clean = Object.assign({}, ep, { updatedAt: new Date().toISOString() }); delete clean._dir;
    const tmp = path.join(dir, EP_FILE + '.tmp');
    fs.writeFileSync(tmp, JSON.stringify(clean, null, 2)); fs.renameSync(tmp, path.join(dir, EP_FILE));
    clean._dir = dir;
    try { this.writePublication(clean); } catch (_) {}
    return clean;
  }

  /** Fichiers prêts pour le téléphone, à la racine de l'épisode : texte à copier-coller et couverture */
  writePublication(ep) {
    const dir = ep._dir; if (!dir) return;
    const pub = ep.pub || {}; const f = path.join(dir, 'PUBLICATION - a copier-coller.txt');
    if (pub.title || pub.description) {
      const txt = ['TITRE', '', pub.title || '', '', '', 'DESCRIPTION + HASHTAGS', '', [pub.description || '', pub.hashtags || ''].filter(Boolean).join('\n\n'), ''].join('\n');
      if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== txt) fs.writeFileSync(f, txt);
    }
    const cv = this.kept(ep, 99);
    if (cv) { const dst = path.join(dir, 'COUVERTURE' + path.extname(cv)); try { if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(cv).size) fs.copyFileSync(cv, dst); } catch (_) {} }
  }

  remove(id) {
    const ep = this.find(id); if (!ep) return false;
    // jamais d'effacement définitif : le dossier part dans _Corbeille
    const bin = path.join(this.root, '_Corbeille'); fs.mkdirSync(bin, { recursive: true });
    fs.renameSync(ep._dir, path.join(bin, path.basename(ep._dir) + ' (' + uid() + ')'));
    return true;
  }

  // ---------- images d'un clip ----------
  candidatesDir(ep) { return path.join(ep._dir, 'images', 'a-valider'); }
  keptPath(ep, i, ext) { return path.join(ep._dir, 'images', 'clip-' + (i + 1) + (ext || '.png')); }
  kept(ep, i) {
    for (const e of ['.png', '.jpg', '.jpeg', '.webp']) { const p = this.keptPath(ep, i, e); if (fs.existsSync(p)) return p; }
    return null;
  }
  candidates(ep, i) {
    const d = this.candidatesDir(ep); if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d).filter(f => IMG.test(f) && f.startsWith('clip-' + (i + 1) + '-')).sort().map(f => path.join(d, f));
  }
  addCandidate(ep, i, buffer, ext) {
    const f = path.join(this.candidatesDir(ep), 'clip-' + (i + 1) + '-' + uid() + (ext || '.png'));
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buffer); return f;
  }
  keep(ep, i, file) {
    const ext = path.extname(file) || '.png';
    const old = this.kept(ep, i);
    if (old) { const arch = path.join(this.candidatesDir(ep), 'clip-' + (i + 1) + '-ancienne-' + uid() + path.extname(old)); fs.renameSync(old, arch); }
    const dst = this.keptPath(ep, i, ext); fs.renameSync(file, dst); return dst;
  }
  discard(file) {
    if (!file || !fs.existsSync(file)) return false;
    const bin = path.join(this.root, '_Corbeille', 'images'); fs.mkdirSync(bin, { recursive: true });
    fs.renameSync(file, path.join(bin, uid() + '-' + path.basename(file))); return true;
  }

  // ---------- clips vidéo ----------
  clipPath(ep, i, ext) { return path.join(ep._dir, 'clips', 'clip-' + (i + 1) + (ext || '.mp4')); }
  clip(ep, i) { for (const e of ['.mp4', '.mov', '.webm']) { const p = this.clipPath(ep, i, e); if (fs.existsSync(p)) return p; } return null; }
  setClip(ep, i, src) {
    const old = this.clip(ep, i); if (old) this.discard(old);
    const dst = this.clipPath(ep, i, path.extname(src).toLowerCase() || '.mp4');
    fs.copyFileSync(src, dst); return dst;
  }

  clipCandDir(ep) { return path.join(ep._dir, 'clips', 'a-valider'); }
  clipCandidates(ep, i) {
    const d = this.clipCandDir(ep); if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d).filter(f => /\.(mp4|mov|webm)$/i.test(f) && f.startsWith('clip-' + (i + 1) + '-')).sort().map(f => path.join(d, f));
  }
  addClipCandidate(ep, i, buffer) {
    const f = path.join(this.clipCandDir(ep), 'clip-' + (i + 1) + '-' + uid() + '.mp4');
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buffer); return f;
  }
  keepClip(ep, i, file) { const dst = this.setClip(ep, i, file); try { fs.unlinkSync(file); } catch (_) {} return dst; }

  // ---------- voix off ----------
  // Les voix restent sur le PC (pas dans le Drive) : dossier local, avec l'ancien emplacement en secours
  voPath(ep, i) { return path.join(this.localDir || ep._dir, 'voix', String(ep.id || 'ep'), 'clip-' + (i + 1) + '.wav'); }
  vo(ep, i) { const p = this.voPath(ep, i); if (fs.existsSync(p)) return p; const old = path.join(ep._dir, 'voix', 'clip-' + (i + 1) + '.wav'); return fs.existsSync(old) ? old : null; }
  setVo(ep, i, buffer) { const p = this.voPath(ep, i); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, buffer); return p; }

  // Réglages communs aux deux PC (la voix choisie, sa vitesse) : dans le dossier partagé
  studioFile() { return path.join(this.root, LIB, 'studio.json'); }
  studio() { try { return JSON.parse(fs.readFileSync(this.studioFile(), 'utf8')); } catch (_) { return {}; } }
  setStudio(patch) { const cur = Object.assign(this.studio(), patch || {}); fs.writeFileSync(this.studioFile(), JSON.stringify(cur, null, 2)); return cur; }

  // ---------- bibliothèque ----------
  library() {
    const out = {};
    for (const kind of ['personnages', 'decors']) {
      const d = path.join(this.root, LIB, kind);
      out[kind] = fs.existsSync(d) ? fs.readdirSync(d).filter(f => IMG.test(f)).sort().map(f => ({ name: path.basename(f, path.extname(f)), file: path.join(d, f) })) : [];
    }
    return out;
  }
  addLibrary(kind, src, name) {
    if (!['personnages', 'decors'].includes(kind)) throw new Error('Catégorie inconnue');
    const dst = path.join(this.root, LIB, kind, safe(name || path.basename(src, path.extname(src))) + path.extname(src).toLowerCase());
    fs.copyFileSync(src, dst); return dst;
  }
  removeLibrary(file) { return this.discard(file); }

  /** Images de référence jointes à chaque demande d'image : personnages + décor choisi (+ image du clip précédent). */
  refsFor(ep, i) {
    const lib = this.library(); const files = [], labels = [];
    const chars = (ep.chars && ep.chars.length) ? lib.personnages.filter(x => ep.chars.includes(x.name)) : lib.personnages;
    for (const c of chars.slice(0, 4)) { files.push(c.file); labels.push('référence de ' + c.name); }
    const decor = lib.decors.find(d => d.name === ep.decor) || lib.decors[0];
    if (decor) { files.push(decor.file); labels.push('le décor ' + decor.name); }
    if (i > 0) { const prev = this.kept(ep, i - 1); if (prev) { files.push(prev); labels.push('l\'image du clip précédent'); } }
    return { files, labels };
  }
}

module.exports = { Store, safe, uid };
