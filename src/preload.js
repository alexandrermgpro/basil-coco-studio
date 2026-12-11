// Pont sécurisé entre l'interface et l'appli (aucun accès direct au disque depuis l'interface).
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a).then(r => { if (r && r.ok === false) throw new Error(r.error); return r && 'data' in r ? r.data : r; });
const on = (ch) => (fn) => { const h = (_e, d) => fn(d); ipcRenderer.on(ch, h); return () => ipcRenderer.removeListener(ch, h); };
contextBridge.exposeInMainWorld('bc', {
  info: call('app:info'), setSettings: call('settings:set'), pickRoot: call('settings:pickRoot'),
  open: call('shell:open'), show: call('shell:show'),
  list: call('ep:list'), create: call('ep:create'), save: call('ep:save'), remove: call('ep:remove'), media: call('ep:media'),
  sbPrompt: call('sb:prompt'), ask: call('sb:ask'),
  genImages: call('img:generate'), genCover: call('cover:generate'), genVideos: call('video:generate'), stopVideos: call('video:stop'), keepVideo: call('video:keep'), grabVideo: call('video:grab'), recoverImages: call('img:recover'), grabImage: call('img:grab'), keep: call('img:keep'), discard: call('img:discard'), importImage: call('img:import'),
  gptPause: call('gpt:pause'), gptResume: call('gpt:resume'), gptStop: call('gpt:stop'), gptCancel: call('gpt:cancel'),
  dictate: call('dictate'), aiLogin: call('ai:login'), setCompat: call('app:compat'), retryRoot: call('root:retry'), gptLastText: call('gpt:lastText'), gptUrl: call('gpt:url'), onAiLogin: on('ai:login-closed'),
  grokTarget: call('grok:target'), importClip: call('clip:import'), removeClip: call('clip:remove'),
  pickMusic: call('montage:music'), keepMontage: call('montage:keep'), discardMontage: call('montage:discard'), runMontage: call('montage:run'), gptMontage: call('montage:chatgpt'),
  saveVo: call('vo:save'), importVo: call('vo:import'), studio: call('studio:get'), setStudio: call('studio:set'),
  lib: call('lib:list'), libAdd: call('lib:add'), libRemove: call('lib:remove'),
  installUpdate: () => ipcRenderer.invoke('update:install'), updateState: () => ipcRenderer.invoke('update:state'), checkUpdate: () => ipcRenderer.invoke('update:check'),
  onGpt: on('gpt:progress'), onVideoProgress: on('video:progress'), onVideoNew: on('video:new'), onVideoDone: on('video:done'), onGptDone: on('gpt:done'), onImage: on('images:new'), onGrokDownload: on('grok:download'),
  onMontage: on('montage:step'), onShared: on('shared:changed'), onUpdate: on('update'),
  isApp: true
});
