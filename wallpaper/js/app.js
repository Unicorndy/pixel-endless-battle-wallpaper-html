import { World } from './engine/world.js';
import { themeOf } from './engine/rift.js';
import { Renderer } from './render/renderer.js';
import { computeViewport } from './render/viewport.js';
import { WEATHER_IDS, SEASONS } from './engine/biomes.js';
import { TRACKS, TRACK_IDS } from './audio/tracks.js';
import { AudioEngine } from './audio/engine.js';
import { readStats, formatCount } from './ui/stats.js';
import { campaignArchive } from './ui/archive.js';

// Sound is off until the user switches it on; everything else keeps the defaults it always had.
const defaults = { speed: 1, weatherEvery: 60, weatherMode: 'auto', dayLength: 360, timeMode: 'cycle', hud: true, flashes: true, shake: true, regrowth: true, music: false, sfx: false, volume: 80, musicVolume: 70, sfxVolume: 80, stats: true, polish: true, warfront: true, flair: true };
Object.assign(defaults, { track: TRACK_IDS[0], seasonMode: 'cycle' });
const WORLD_KEYS = ['speed', 'weatherEvery', 'weatherMode', 'dayLength', 'timeMode', 'seasonMode', 'regrowth', 'flair'];
// The storage key keeps the project's earlier name on purpose: it is never shown, and renaming it would discard saved settings.
const key = 'endless-fighting-settings-v1';
const byId = id => document.getElementById(id);
const clamp = (v, lo, hi, fallback) => Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(lo, Math.min(hi, Number(v))) : fallback;
let saved = {};
try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { /* privacy mode or corrupt settings */ }
if (typeof saved !== 'object') saved = {};
const state = {
  track: TRACK_IDS.includes(saved.track) ? saved.track : defaults.track,
  seasonMode: SEASONS.includes(saved.seasonMode) ? saved.seasonMode : 'cycle',
  speed: clamp(saved.speed, .5, 4, defaults.speed), weatherEvery: clamp(saved.weatherEvery, 15, 180, defaults.weatherEvery),
  dayLength: clamp(saved.dayLength, 60, 900, defaults.dayLength),
  weatherMode: ['auto', ...WEATHER_IDS].includes(saved.weatherMode) ? saved.weatherMode : defaults.weatherMode,
  timeMode: ['cycle','day','dusk','night','dawn'].includes(saved.timeMode) ? saved.timeMode : defaults.timeMode,
  ...Object.fromEntries(['volume','musicVolume','sfxVolume'].map(k => [k, clamp(saved[k], 0, 100, defaults[k])])),
  ...Object.fromEntries(['hud','flashes','shake','regrowth','music','sfx','stats','polish','warfront','flair'].map(k => [k, typeof saved[k] === 'boolean' ? saved[k] : defaults[k]]))
};
// The viewer's reduced-motion preference goes to the world too: it stills the sovereigns' earthquakes (see World.addShake).
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const worldSettings = () => ({ ...Object.fromEntries(WORLD_KEYS.map(k => [k, state[k]])), shake: Number(state.shake), reducedMotion: motion.matches });
const view = computeViewport(innerWidth, innerHeight, devicePixelRatio);
const world = new World({ seed: (Math.random() * 0xffffffff) >>> 0, w: view.w, h: view.h, settings: worldSettings() });
const renderer = new Renderer(world, { hud: state.hud, flashes: state.flashes, polish: state.polish, warfront: state.warfront, adaptive: true });
const audio = new AudioEngine();
const archive = campaignArchive(text => { byId('archive').textContent = text; });
renderer.opts.reducedMotion = motion.matches;
motion.addEventListener?.('change', () => { renderer.opts.reducedMotion = motion.matches; world.configure(worldSettings()); });
byId('weatherMode').add(new Option('Hurricane', 'hurricane'));
for (const t of TRACKS) byId('track').add(new Option(`${t.title} — ${t.about}`, t.id));
function showTrack(score) {
  state.track = byId('track').value = score.id;
  byId('trackName').textContent = audio.seq.score.title;
}
function nextTrack() { showTrack(audio.nextTrack()); save(); }
const canvas = byId('battle'), ctx = canvas.getContext('2d', { alpha: false });
const buffer = document.createElement('canvas'), bctx = buffer.getContext('2d');
let viewport = view, previous = null, hidden = false, uiAt = -1e9, startingSince = null, audioShown = null, statsBroken = false;
function save() { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* optional */ } }
function apply() {
  showTrack(audio.selectTrack(state.track));
  world.configure(worldSettings());
  renderer.opts.hud = state.hud; renderer.opts.flashes = state.flashes; renderer.opts.polish = state.polish; renderer.opts.warfront = state.warfront;
  audio.configure({ music: state.music, sfx: state.sfx, volume: state.volume / 100, musicVolume: state.musicVolume / 100, sfxVolume: state.sfxVolume / 100 });
  for (const k of Object.keys(defaults)) { const el = byId(k); if (el.type === 'checkbox') el.checked = state[k]; else el.value = state[k]; }
  byId('speedOut').textContent = `${state.speed}×`;
  byId('weatherOut').textContent = `~${state.weatherEvery}s`;
  byId('dayOut').textContent = `${Math.round(state.dayLength / 60 * 10) / 10} min`;
  byId('weatherEvery').disabled = state.weatherMode !== 'auto';
  for (const [out, k] of [['musicOut', 'musicVolume'], ['sfxOut', 'sfxVolume'], ['volumeOut', 'volume']]) byId(out).textContent = `${state[k]}%`;
  byId('volumeQuick').value = state.volume;
  for (const [btn, k] of [['musicBtn', 'music'], ['sfxBtn', 'sfx'], ['statsBtn', 'stats']]) byId(btn).setAttribute('aria-pressed', String(state[k]));
  byId('statsPanel').hidden = !state.stats;
  layoutHud(); showAudio(); showStats();
  save();
}
// The picture's own counters keep clear of the page's header, and step aside when the statistics card shows them.
function layoutHud() {
  const head = hidden ? 0 : document.querySelector('header').getBoundingClientRect().height;
  renderer.opts.hudInset = Math.max(0, Math.ceil((head - 14) * world.view.w / Math.max(1, innerWidth)));
  renderer.opts.tally = hidden || !state.stats;
  const card = byId('statsPanel').getBoundingClientRect();
  world.view.riftInset = Math.ceil(Math.max(head, card.right > innerWidth*.4 ? card.bottom : 0)*world.view.h/innerHeight);
  world.rift?.resize(world.view);
}
function resize() {
  viewport = computeViewport(innerWidth, innerHeight, devicePixelRatio);
  canvas.width = viewport.pw; canvas.height = viewport.ph; ctx.imageSmoothingEnabled = false;
  world.setView(viewport.w, viewport.h);
  layoutHud();
}
// ---- sound: the engine only ever starts from a user gesture (see audio/engine.js)
const NOTES = {
  locked: 'Sound is switched on — click anywhere or press a key to start it',
  unsupported: 'This browser has no Web Audio, so sound is unavailable',
  failed: 'Sound could not start. Switch it off and on to try again',
};
function showAudio() {
  let s = audio.status;
  // a start that hangs is a browser waiting for a gesture
  if (s === 'starting') { startingSince ??= performance.now(); if (performance.now() - startingSince > 1200) s = 'locked'; } else startingSince = null;
  const wanted = state.music || state.sfx, note = wanted ? NOTES[s] ?? '' : '';
  if (note === audioShown) return;
  audioShown = note;
  const el = byId('audioNote');
  el.hidden = !note; el.textContent = note; el.classList.toggle('bad', s === 'unsupported' || s === 'failed');
  byId('audioHint').textContent = s === 'unsupported' ? NOTES.unsupported + '.' : 'Sound stays off until you switch it on. It is silent while the battle is paused or the page is hidden.';
}
// Any click or key press may start sound the user has already asked for (a saved preference cannot start it alone).
function gesture() { if (audio.wanted && audio.status !== 'on' && audio.status !== 'paused') { audio.unlock(); showAudio(); } }
function toggle(k) { state[k] = !state[k]; apply(); gesture(); }
// ---- statistics: read from the world four times a second, written only where a value changed
const shown = new Map();
function put(id, text) { if (shown.get(id) !== text) { shown.set(id, text); byId(id).textContent = text; } }
function showStats() {
  if (!state.stats || hidden || statsBroken) return;
  try {
    const v = readStats(world), rows = byId('stRows');
    put('stFallen', formatCount(v.heroFalls)); put('stSlain', formatCount(v.hordeFalls));
    put('stState', v.paused ? 'PAUSED' : '');
    put('stDuel', `${v.duel.hero ?? '…'} ${world.rift ? '+' : 'vs'} ${v.duel.horde ?? '…'}`);
    const share = `${Math.round(v.fallenShare * 100)}%`;
    if (shown.get('bar') !== share) { shown.set('bar', share); byId('stBar').style.width = share; }
    for (const r of v.rows) {
      let dd = byId('st-' + r.id);
      if (!dd) {
        const dt = document.createElement('dt'); dt.textContent = r.label; dt.id = 'stl-' + r.id;
        dd = document.createElement('dd'); dd.id = 'st-' + r.id;
        if (r.minor) { dt.className = 'minor'; dd.className = 'minor'; }
        dd.append(document.createElement('span'), document.createElement('small'));
        rows.append(dt, dd);
      }
      const text = `${r.value}|${r.note ?? ''}|${r.show !== false}`;
      if (shown.get(dd.id) === text) continue;
      shown.set(dd.id, text);
      dd.firstChild.textContent = r.value; dd.lastChild.textContent = r.note ?? '';
      dd.hidden = byId('stl-' + r.id).hidden = r.show === false;
    }
  } catch (err) { statsBroken = true; byId('statsPanel').hidden = true; console.error('Statistics overlay stopped', err); }
}
function togglePause() { world.paused = !world.paused; previous = null; audio.setPaused(world.paused); byId('pause').textContent = world.paused ? 'RESUME' : 'PAUSE'; showStats(); }
function toggleHidden() { hidden = !hidden; byId('chrome').hidden = hidden; byId('restore').hidden = !hidden; layoutHud(); showStats(); }
function setPanel(open) { byId('panel').hidden = !open; byId('open').setAttribute('aria-expanded', String(open)); byId('chrome').classList.toggle('panel-open', open); }
async function fullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (e) { console.warn('Fullscreen unavailable', e); } }
for (const k of Object.keys(defaults)) byId(k).addEventListener('input', e => {
  state[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? Number(e.target.value) : e.target.value;
  if (k === 'track') { showTrack(audio.selectTrack(state.track)); save(); } else { apply(); gesture(); }
});
byId('volumeQuick').addEventListener('input', e => { state.volume = clamp(e.target.value, 0, 100, defaults.volume); apply(); gesture(); });
// A mouse click should not leave the button holding the keyboard (Space would then press it again instead of pausing);
// a click made from the keyboard (detail 0) keeps its focus.
for (const [btn, k] of [['musicBtn', 'music'], ['sfxBtn', 'sfx'], ['statsBtn', 'stats']]) byId(btn).onclick = e => { toggle(k); if (e.detail > 0) e.currentTarget.blur(); };
byId('open').onclick = () => setPanel(byId('panel').hidden);
byId('nextTrack').onclick = e => { nextTrack(); if (e.detail > 0) e.currentTarget.blur(); };
byId('close').onclick = () => { setPanel(false); byId('open').focus(); };
byId('pause').onclick = togglePause; byId('fullscreen').onclick = fullscreen;
byId('reset').onclick = () => { Object.assign(state, defaults); apply(); };
byId('restore').onclick = toggleHidden;
window.addEventListener('resize', resize);
const trackControl = el => el.closest?.('#nextTrack,#track');
window.addEventListener('pointerdown', e => { if (!trackControl(e.target)) gesture(); }, { passive: true });
document.addEventListener('visibilitychange', () => { previous = null; audio.setHidden(document.hidden); });
document.addEventListener('keydown', e => {
  if (!trackControl(e.target) && e.key.toLowerCase() !== 'n') gesture();
  // a focused control keeps the keys it uses itself: Space on buttons and boxes, everything in lists and text
  const tag = e.target.tagName, own = /^(INPUT|BUTTON)$/.test(tag);
  if (/^(SELECT|TEXTAREA)$/.test(tag) || e.target.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') { if (own) return; e.preventDefault(); togglePause(); }
  if (k === 'h') toggleHidden();
  if (k === 'f') fullscreen();
  if (k === 'm') toggle('music');
  if (k === 'n' && !e.repeat) nextTrack();
  if (k === 's') toggle('sfx');
  if (k === 't') toggle('stats');
  if (e.key === 'Escape' && !byId('panel').hidden) byId('close').click();
});
function frame(now) {
  try {
    const dt = previous === null ? 0 : Math.min(.1, (now - previous) / 1000); previous = now;
    if (!world.paused) world.advance(dt);
    // what just happened in the fight: the renderer adds light to it, the audio engine gives it a voice
    const events = world.drain();
    // each sovereign has a theme of its own; it replaces the duel score while they are on the field and never switches music on
    const musicOverride = themeOf(world.rift);
    if (musicOverride !== audio.riftMode) { audio.setRift(musicOverride); showTrack(audio.selected); }
    archive(world.stats);
    put('riftStatus',world.rift ? (world.rift.phase === 'exit' ? 'Rift sealed. The duel resumes.' : `Alliance against ${world.rift.boss.name} in ${world.rift.boss.arena}.`) : '');
    if (events.length) { renderer.notify(events); audio.handleEvents(events, world.view); }
    // the band plays harder for a general or the demon king, and for a sovereign brought below half strength
    const tier = world.fighters.horde?.cls.tier;
    audio.tick(world.rift ? (world.rift.enraged ? 1 : 0) : tier === 'king' || tier === 'general' ? 1 : 0);
    const pic = renderer.render(world.paused ? 0 : dt);
    if (buffer.width !== pic.w || buffer.height !== pic.h) { buffer.width = pic.w; buffer.height = pic.h; }
    bctx.putImageData(new ImageData(pic.rgba, pic.w, pic.h), 0, 0);
    const [sx, sy] = world.shakeOffset;
    ctx.drawImage(buffer, pic.margin + sx, pic.margin + sy, world.view.w, world.view.h, 0, 0, canvas.width, canvas.height);
    if (now - uiAt >= 250) {
      uiAt = now; showStats(); showAudio();
      const hp = byId('riftHealth'); hp.hidden = !world.rift;
      if (world.rift) { hp.max = world.rift.boss.maxHp; hp.value = world.rift.boss.hp; }
    }
    requestAnimationFrame(frame);
  } catch (err) { byId('error').hidden = false; byId('error').textContent = `Wallpaper stopped: ${err.message}`; console.error(err); }
}
resize(); apply(); audio.setHidden(document.hidden); requestAnimationFrame(frame);
// Expose read-only debugging state to browser test tooling; no network or privileged actions.
window.wallpaper = { world, renderer, state, audio };
