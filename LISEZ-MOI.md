# Basil et Coco Studio (appli Windows)

Storyboard → images ChatGPT → clips Grok Imagine → montage. Le tout sans API payante. ChatGPT et Grok s'ouvrent **dans l'appli**, avec vos comptes habituels, et l'appli les pilote. C'est le même moteur que l'Annonce IA de TED Manager.

## Démarrage

1. Installe **Node.js LTS** (https://nodejs.org/fr) si ce n'est pas déjà fait.
2. Double-clique sur **`1-INSTALLER-ET-LANCER.bat`**.
3. Dans l'appli, ouvre le panneau **ChatGPT & Grok** (bouton en bas à droite) et connecte-toi une fois à ChatGPT puis à Grok. La connexion reste.
4. Dans **Réglages**, choisis le **dossier partagé**. Mets-le dans Google Drive pour ordinateur, en mode « flux » pour ne presque rien stocker sur le PC, et partage-le avec ton pote. Vous verrez tous les deux les mêmes épisodes, chacun de son côté, même si l'autre a fermé l'appli.
5. Dans **Bibliothèque**, ajoute les images de référence de Basil, de Coco et de la cuisine.

## Le flux

| Onglet | Ce qui se passe |
|---|---|
| **Épisodes** | Recette, Astuce ou Histoire. Un dossier par épisode (`Ep9 - Titre`, `Hist1 - …`, `Astuce3 - …`). |
| **Storyboard** | Tu choisis le drama du hook (0–6 s), le ton, l'intensité et la durée (24, 30 ou 36 s). ChatGPT écrit les clips de 6 s : image de départ (FR) et prompt Grok (EN). Les cartes sont en 3D et tout est modifiable. Tu peux aussi « Réécrire ce clip », « Relire tout » ou « Proposer des idées ». |
| **Images** | « Générer » : ChatGPT fait une image par clip, avec les références jointes et l'image du clip précédent pour la continuité. Pour chaque proposition : ✓ garder, ✕ supprimer (corbeille), ↻ en refaire une. |
| **Vidéos** | Pilotage automatique de Grok Imagine : **à brancher dès que tu donnes les étapes**. En attendant, clique « Cibler » sur un clip et télécharge la vidéo depuis Grok : elle se range toute seule dans ce clip. |
| **Montage** | « Monter avec ChatGPT » : les clips et la musique sont envoyés à ChatGPT, et l'appli récupère son lien de téléchargement. Ou « Monter sur le PC » avec FFmpeg, plus rapide. Format 1080×1920. |

Rien n'est jamais effacé définitivement : tout passe par `_Corbeille` dans le dossier partagé.

## Mises à jour automatiques

Les installateurs sont publiés dans le dépôt public `basil-coco-studio-releases`. L'appli vérifie au démarrage puis toutes les heures. Quand une version est prête, un bouton **Redémarrer** apparaît en bas à gauche.

Pour publier : augmente `version` dans `package.json` et pousse sur `main`. GitHub construit l'installateur Windows (`.github/workflows/release.yml`). Il faut un secret `RELEASES_TOKEN` dans le dépôt : un jeton GitHub avec le droit d'écrire dans `basil-coco-studio-releases`.

## Tests

- `npm test` : stockage, prompts, lecture des réponses de ChatGPT, montage FFmpeg.
- `xvfb-run -a node test/manuel/e2e.js` (Linux) : l'appli complète contre un faux ChatGPT local (storyboard puis 5 images).
