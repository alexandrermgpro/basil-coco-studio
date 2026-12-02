// Montage automatique avec FFmpeg (gratuit, sur le PC) : clips dans l'ordre, 1080×1920, 30 i/s,
// son des clips gardé, musique optionnelle mixée en dessous avec fondu final.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

function ffmpegPath() {
  if (process.env.BC_FFMPEG) return process.env.BC_FFMPEG;
  try { return require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked'); } catch (_) { return 'ffmpeg'; }
}

function run(args, onLine) {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegPath(), ['-hide_banner', '-y', ...args], { windowsHide: true });
    let err = '';
    p.stderr.on('data', d => { const s = d.toString(); err += s; if (err.length > 200000) err = err.slice(-100000); if (onLine) onLine(s); });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve(err) : reject(new Error('FFmpeg a échoué : ' + err.split('\n').filter(Boolean).slice(-3).join(' | '))));
  });
}

async function probe(file) {
  const out = await run(['-i', file, '-f', 'null', '-t', '0.01', '-']).catch(e => String(e.message));
  const d = out.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  return { audio: /Stream #.*Audio:/.test(out), duration: d ? (+d[1]) * 3600 + (+d[2]) * 60 + parseFloat(d[3]) : 0 };
}

/**
 * clips : chemins dans l'ordre. out : fichier final. music : chemin optionnel.
 * onStep(texte) : progression.
 */
async function assemble({ clips, out, music, voices, musicVolume = 0.35, clipVolume, voiceVolume = 1.6, onStep = () => {} }) {
  if (!clips.length) throw new Error('Aucun clip à monter');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-montage-'));
  try {
    const norm = [];
    for (let i = 0; i < clips.length; i++) {
      onStep('Préparation du clip ' + (i + 1) + '/' + clips.length);
      const info = await probe(clips[i]);
      const f = path.join(tmp, 'n' + i + '.mp4');
      const vf = 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30,format=yuv420p';
      const args = info.audio
        ? ['-i', clips[i], '-vf', vf, '-af', 'aresample=48000,aformat=channel_layouts=stereo', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', f]
        : ['-i', clips[i], '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-vf', vf, '-map', '0:v', '-map', '1:a', '-shortest', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', f];
      await run(args);
      norm.push(f);
    }
    onStep('Assemblage');
    const list = path.join(tmp, 'list.txt');
    fs.writeFileSync(list, norm.map(f => "file '" + f.replace(/'/g, "'\\''") + "'").join('\n'));
    const joined = path.join(tmp, 'joined.mp4');
    await run(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', joined]);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const vos = (voices || []).filter(v => v && v.file && fs.existsSync(v.file));
    const hasMusic = music && fs.existsSync(music);
    if (hasMusic || vos.length) {
      onStep(vos.length ? 'Ajout de la voix off' + (hasMusic ? ' et de la musique' : '') : 'Ajout de la musique');
      const { duration } = await probe(joined);
      const D = duration.toFixed(2), fadeStart = Math.max(0, duration - 1.5).toFixed(2);
      const args = ['-i', joined]; const f = []; const mix = [];
      // Avec une voix off, le son des clips et la musique passent en dessous
      f.push('[0:a]volume=' + (clipVolume != null ? clipVolume : (vos.length ? 0.55 : 1)) + '[a0]'); mix.push('[a0]');
      let k = 1;
      if (hasMusic) { args.push('-stream_loop', '-1', '-i', music); f.push(`[${k}:a]volume=${vos.length ? Math.min(musicVolume, 0.3) : musicVolume},atrim=0:${D},afade=t=out:st=${fadeStart}:d=1.5[m]`); mix.push('[m]'); k++; }
      for (const v of vos) { args.push('-i', v.file); const ms = Math.round((v.start || 0) * 1000); f.push(`[${k}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms},volume=${voiceVolume}[v${k}]`); mix.push(`[v${k}]`); k++; }
      f.push(mix.join('') + `amix=inputs=${mix.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]`);
      await run(args.concat(['-filter_complex', f.join(';'), '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]));
    } else fs.copyFileSync(joined, out);
    onStep('Terminé');
    return { file: out, ...(await probe(out)) };
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
  }
}

/** Convertit n'importe quel fichier audio (mp3 d'ElevenLabs…) en WAV pour le montage. */
async function toWav(src, out) { await run(['-i', src, '-ac', '2', '-ar', '48000', out]); return out; }

module.exports = { assemble, probe, ffmpegPath, toWav };
