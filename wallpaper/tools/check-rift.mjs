// Browser checks for the sovereign encounters, run by browser-check.mjs --rift against the built single file.
//
// The simulation is only ever advanced through its normal fixed-step API: no forced damage, no spawned or cast
// anything, no edited counters, no renderer mocks. To get a still picture of a chosen moment the world is stepped until
// the moment comes and then paused. What the encounter does is observed (World.emit is tee'd into a log), never changed.
// Random numbers are pinned, so a run is repeatable and the first sovereign is always the same one.
const THEMES = { regent: 'Crown Circuit', moth: 'Nightwing Velocity', frost: 'Glacier Ascendant', serpent: 'Ouroboros Drive', plague: 'Miasma Machine' };
const SPELLS = { regent: ['pillars', 'quake', 'prism'], moth: ['tide', 'meteors', 'nova'], frost: ['breath', 'icefall', 'glacier'], serpent: ['collapse', 'fangs', 'gaze'], plague: ['miasma', 'burst', 'spew'] };
const MINIONS = { regent: ['sunlance', 'drone', 'warden', 'censer'], moth: ['mothling', 'leech', 'weaver', 'puff'] };
// how many zones must be down before the "impact" picture is taken: the second wave of the tide, three meteors, a lance mid-sweep
const LANDED = { tide: 2, meteors: 3, prism: 3 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function checkRift(browser, url, check) {
  const p = await browser.page('Math.random = () => 0.3125');
  await p.goto(url);
  const W = 'wallpaper';
  await p.evaluate(`(() => { const w = ${W}.world, emit = w.emit.bind(w);
    window.__rift = { hits: {}, minions: {}, spells: {}, max: { minions: 0, shots: 0, bolts: 0, zones: 0, fx: 0, particles: 0 }, steps: 0 };
    w.emit = (type, data = {}) => { if (type === 'hit' && String(data.move).startsWith('rift-')) { const h = __rift.hits[data.move.slice(5)] ??= { hero: 0, horde: 0 }; h[data.side] += data.dmg; } return emit(type, data); }; })()`);
  /** Step the real world until `condition` (an expression over w and r) holds, then hold it there. */
  const seek = async (condition, { steps = 60000, hold = true } = {}) => {
    const out = await p.evaluate(`(() => {
      const w = ${W}.world, L = window.__rift, M = L.max, ok = () => { const r = w.rift; return !!(${condition}); };
      w.paused = false; let n = 0;
      for (; n < ${steps} && !ok(); n++) {
        w.advance(1/60); const r = w.rift; if (!r) continue;
        for (const m of r.minions) L.minions[m.kind] = (L.minions[m.kind] ?? 0) + 1;
        if (r.sigil) L.spells[r.sigil.kind] = (L.spells[r.sigil.kind] ?? 0) + 1;
        M.minions = Math.max(M.minions, r.minions.length); M.shots = Math.max(M.shots, r.shots.length); M.bolts = Math.max(M.bolts, r.bolts.length); M.zones = Math.max(M.zones, r.sigil?.zones.length ?? 0);
        if (n % 30 === 0) { const c = w.census(); M.fx = Math.max(M.fx, c.fx); M.particles = Math.max(M.particles, c.particles); }
      }
      L.steps += n; const r = w.rift, found = ok();
      if (${hold}) { w.paused = true; ${W}.audio.setPaused(true); }
      return { found, steps: n, stats: { ...w.stats }, battle: w.battleTime, boss: r?.boss.kind ?? null, bossHp: r ? r.boss.hp / r.boss.maxHp : null, phase: r?.phase ?? null,
        spell: r?.sigil?.kind ?? null, zones: r?.sigil?.zones.map(z => [Math.round(z.x), z.at, z.fired]) ?? null, minions: r?.minions.map(m => m.kind) ?? [], bolts: r?.bolts.map(b => b.kind) ?? [],
        shake: w.shakeOffset, hp: w.both().map(f => [f.side, f.cls.name, Math.round(f.hp)]) };
    })()`);
    if (hold) await sleep(350); // let the page paint the held moment
    return out;
  };
  const resume = () => p.evaluate(`(${W}.world.paused = false, ${W}.audio.setPaused(false), true)`);
  const state = (expr) => p.evaluate(`(() => { const w = ${W}.world, r = w.rift, a = ${W}.audio; return ${expr}; })()`);
  const damage = () => p.evaluate('JSON.parse(JSON.stringify(__rift.hits))');
  const total = (h) => (h ? h.hero + h.horde : 0);
  const seen = [];

  /** One whole encounter: the arena, each spell warned and landed, the minions, then (optionally) more. */
  async function encounter(n, { during = async () => {} } = {}) {
    const opened = await seek(`r && (r.phase !== 'entry' || r.entry > .48)`, { steps: 200000 });
    if (!opened.found) throw Error('the simulation never opened gate ' + n);
    const kind = opened.boss, t0 = opened.battle, falls0 = opened.stats.allyFalls; seen.push(kind);
    check(`gate ${n}: ${opened.stats.rounds} unassisted duel defeats opened it, on ${kind === 'regent' ? 'the Meridian Regent' : 'Vesper'}`, opened.stats.rounds === 10 * n && opened.stats.bosses === n - 1);
    const realm = await state(`(() => { const pl = ${W}.renderer.realm.plate; let s = 0; for (const c of pl) s += (c & 255) - ((c >>> 16) & 255); return { kind: ${W}.renderer.realm.kind, warmth: s / pl.length, arena: r.boss.arena, title: document.getElementById('trackName').textContent, score: a.seq.score.id, status: document.getElementById('riftStatus').textContent }; })()`);
    check(`${kind}: its own arena is painted (${realm.arena}: ${realm.warmth > 0 ? 'warm' : 'cold'}, red minus blue ${realm.warmth.toFixed(0)})`, realm.kind === kind && (kind === 'regent' ? realm.warmth > 15 : realm.warmth < -15) && realm.status.includes(realm.arena));
    check(`${kind}: its own theme is on the stand (${realm.title})`, realm.score === 'rift-' + kind && realm.title === THEMES[kind]);
    await p.shot(`${kind}-1-gate-opens.png`);
    await during('opened', kind);
    const arena = await seek(`r?.phase === 'fight' && r.age > 1.2`);
    await p.shot(`${kind}-2-arena.png`);
    await during('arena', kind);
    // every spell of this sovereign, in the order it casts them: the warning, then the landing
    for (const spell of SPELLS[kind]) {
      const warn = await seek(`!r || (r.sigil?.kind === '${spell}' && !r.sigil.zones[0].fired && r.sigil.age > r.sigil.zones[0].at * .8)`);
      if (!warn.spell) { check(`${kind}: ${spell} was cast before the gate was sealed`, false); continue; }
      const before = total((await damage())[spell]); await p.shot(`${kind}-3-${spell}-warning.png`);
      const hit = await seek(`!r || !r.sigil || (r.sigil.kind === '${spell}' && r.sigil.zones.filter(z => z.fired).length >= ${LANDED[spell] ?? 1} && r.sigil.age > r.sigil.zones.filter(z => z.fired).at(-1).at + .1)`);
      await p.shot(`${kind}-4-${spell}-impact.png`);
      const after = total((await damage())[spell]);
      console.log(`  ${kind} ${spell}: warned at ${JSON.stringify(warn.hp)}, landed at ${JSON.stringify(hit.hp)}, ${after - before} hit points taken by this cast so far, shake ${JSON.stringify(hit.shake)}`);
      check(`${kind}: ${spell} is telegraphed, then lands (${hit.zones?.filter(z => z[2]).length ?? 0} of ${hit.zones?.length ?? 0} zones down at the picture)`, warn.spell === spell && hit.spell === spell && hit.zones.some(z => z[2]) && warn.zones.every(z => !z[2]));
      if (spell === 'quake') check('regent: the earthquake throws the whole picture (shake on, motion allowed)', hit.shake.some(Boolean) && hit.shake.every(v => Math.abs(v) <= 5), JSON.stringify(hit.shake));
    }
    await during('spells', kind);
    // the summoned: three or more together if the allies let that happen within half a minute, else whoever is out
    let pack = await seek(`!r || (r.phase === 'fight' && r.minions.length >= 3 && r.minions.every(m => m.age > .8))`, { steps: 1800 });
    if (!pack.found) pack = await seek(`!r || (r.phase === 'fight' && r.minions.length >= 1 && r.minions.every(m => m.age > .8))`, { steps: 1800 });
    if (pack.boss && pack.minions.length) { await p.shot(`${kind}-5-minions.png`); console.log(`  ${kind} minions on the field: ${pack.minions.join(', ')}`); }
    check(`${kind}: summoned minions are on the field with the allies`, !!pack.boss && pack.minions.length >= 1, pack.minions.join(', '));
    const shot = await seek(`!r || r.bolts.length > 0`, { steps: 2400 });
    if (shot.boss && shot.bolts.length) { await p.shot(`${kind}-6-missile.png`); console.log(`  ${kind} missile in the air: ${shot.bolts.join(', ')}`); }
    // paused means held: nothing in the encounter moves while the page keeps drawing
    const frozen = `JSON.stringify(r ? [r.time, r.boss.hp, r.sigil?.age ?? null, r.minions.map(m => [m.x, m.hp, m.wind]), r.shots.map(q => q.x), r.bolts.map(b => b.x), w.shakeOffset, w.both().map(f => f.hp)] : null)`;
    const held = await state(frozen); await sleep(600);
    check(`${kind}: paused, the sovereign, its minions and missiles hold still`, held !== 'null' && held === await state(frozen));
    await during('fight', kind);
    const sealed = await seek(`w.stats.bosses === ${n} && !r`, { steps: 120000 });
    const hits = await damage(), log = await p.evaluate('JSON.parse(JSON.stringify(__rift))');
    for (const spell of SPELLS[kind]) check(`${kind}: ${spell} took real hit points (heroes ${hits[spell]?.hero ?? 0}, horde ${hits[spell]?.horde ?? 0})`, total(hits[spell]) > 0);
    const kinds = MINIONS[kind].filter(k => log.minions[k]);
    check(`${kind}: all four minion kinds took the field (${kinds.join(', ')})`, kinds.length === 4);
    const bit = MINIONS[kind].filter(k => total(hits[k]) > 0);
    check(`${kind}: minions wounded both factions (${MINIONS[kind].map(k => `${k} ${hits[k]?.hero ?? 0}/${hits[k]?.horde ?? 0}`).join(', ')} heroes/horde)`, bit.length >= 3 && MINIONS[kind].reduce((s, k) => s + (hits[k]?.hero ?? 0), 0) > 0 && MINIONS[kind].reduce((s, k) => s + (hits[k]?.horde ?? 0), 0) > 0);
    check(`${kind}: the gate was sealed by the fight itself after ${Math.round(sealed.battle - t0)} battle seconds, ${sealed.stats.allyFalls - falls0} allies lost`, sealed.found && sealed.battle - t0 < 420);
    return { kind, sealed };
  }

  // ---------------------------------------------------------------- the first sovereign: silent until asked, then its theme alone
  const first = await encounter(1, {
    async during(when, kind) {
      if (when === 'opened') {
        check('the gate opens silently: no AudioContext while music is off', await state(`a.ctx === null && !${W}.state.music`));
        await p.key('n'); await p.click('#musicBtn');
        check('choosing a duel score and switching music on in a held encounter wakes nothing', await state(`document.getElementById('track').value === 'steel' && a.voices.music === 0 && !a.running && a.seq.score.id === 'rift-${kind}'`));
        // the tool held the world by itself, so the page's own pause key (a real key press) is what lets it run again
        await p.key(' ', 'Space', 32); await sleep(900);
        check(`${THEMES[kind]} plays alone once the battle runs`, await state(`a.seq.score.id === 'rift-${kind}' && a.voices.music > 0 && a.voices.sfx === 0 && a.fading.size === 0 && !a.error && a.status === 'on'`));
        const sample = await p.evaluate(`new Promise(done => {
          const a = ${W}.audio, tap = a.ctx.createAnalyser(), samples = new Float32Array(512); a.master.connect(tap);
          let frames = 0, peak = 0, voices = 0; const start = performance.now();
          function measure(now) {
            frames++; tap.getFloatTimeDomainData(samples); for (const v of samples) peak = Math.max(peak, Math.abs(v)); voices = Math.max(voices, a.voices.music);
            if (now - start < 2500) requestAnimationFrame(measure); else { a.master.disconnect(tap); done({ fps: frames * 1000 / (now - start), peak, voices }); }
          } requestAnimationFrame(measure); })`);
        check('the theme reaches the master bus and the picture keeps animating', sample.peak > .001 && sample.peak < 1 && sample.fps > 20 && sample.voices <= 48, `peak sample ${sample.peak.toFixed(3)}, ${sample.fps.toFixed(0)} frames a second, up to ${sample.voices} music sources`);
      }
      if (when === 'spells' && kind === 'regent') await quakeSettings();
      if (when === 'fight') { await p.key('n'); check('NEXT TRACK during the fight changes only what is queued', await state(`document.getElementById('track').value === 'blades' && a.seq.score.id === 'rift-${kind}'`)); }
    },
  });
  await resume(); await sleep(700);
  check('sealed: the queued duel score takes the stand back, music still on', await state(`${W}.state.music && a.riftMode === false && a.seq.score.id === 'blades' && document.getElementById('trackName').textContent === 'Dance of Blades' && a.voices.music > 0 && a.fading.size === 0 && !a.error`));

  // the Regent's earthquake against the two things that must still it (run during whichever encounter is the Regent's)
  async function quakeSettings() {
    const next = (n) => seek(`!r || (r.sigil?.kind === 'quake' && r.sigil.zones[0].fired && r.sigil.age > r.sigil.zones[0].at + .1)`);
    await p.click('#open'); await p.click('#shake'); await p.click('#close');
    let before = total((await damage()).quake), q = await next();
    check('Screen shake off: the earthquake still wounds, the picture stays put', q.spell === 'quake' && total((await damage()).quake) > before && q.shake.every(v => v === 0) && await state(`${W}.state.shake === false`), JSON.stringify(q.shake));
    await p.shot('regent-7-quake-shake-off.png');
    await p.click('#open'); await p.click('#shake'); await p.click('#close');
    await p.media([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await seek(`!r || !r.sigil`);
    before = total((await damage()).quake); q = await next();
    check('reduced motion requested: the earthquake still wounds, the picture stays put', q.spell === 'quake' && total((await damage()).quake) > before && q.shake.every(v => v === 0) && await state(`${W}.state.shake === true && w.settings.reducedMotion === true`), JSON.stringify(q.shake));
    await p.shot('regent-8-quake-reduced-motion.png');
    await p.media([]);
    check('motion allowed again', await state(`w.settings.reducedMotion === false`));
  }

  // ---------------------------------------------------------------- the second sovereign: the handover, live
  // Music is playing. Run the last duel before the gate in real time (at 4x) and watch the fader as the gate opens.
  const eve = await seek(`w.stats.rounds >= 19`, { steps: 200000 });
  await p.evaluate(`(() => { const e = document.getElementById('speed'); e.value = 4; e.dispatchEvent(new Event('input')); })()`);
  await resume();
  const hand = await p.evaluate(`new Promise(done => {
    const a = ${W}.audio, log = { min: 1, fading: 0, at: 0, before: a.seq.score.id, live: 0 }, t0 = performance.now();
    function watch(now) {
      if (a.ctx) { log.min = Math.min(log.min, a.musicIn.gain.value); log.fading = Math.max(log.fading, a.fading.size); }
      if (a.riftMode && !log.at) { log.at = now; log.live = a.voices.music; }
      if ((log.at && now - log.at > 500) || now - t0 > 150000) done({ ...log, after: a.seq.score.id, left: a.fading.size, voices: a.voices.music, status: a.status, waited: Math.round(now - t0) }); else requestAnimationFrame(watch);
    } requestAnimationFrame(watch); })`);
  await p.evaluate(`(() => { const e = document.getElementById('speed'); e.value = 1; e.dispatchEvent(new Event('input')); })()`);
  check('live handover: the duel score is faded out under the second theme, and nothing of it is left', eve.found && hand.before === 'blades' && hand.after.startsWith('rift-') && hand.fading > 0 && hand.min < .3 && hand.left === 0 && hand.voices > 0 && hand.status === 'on',
    `fader fell to ${hand.min.toFixed(2)}, ${hand.fading} notes faded, then ${hand.voices} sources of ${hand.after}`);
  const second = await encounter(2, {
    async during(when, kind) {
      if (when === 'opened') {
        await resume();
        const fps = await p.evaluate(`new Promise(done => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : done(n / 3); }; requestAnimationFrame(f); })`);
        check('the second arena keeps animating in real time with its theme playing', fps > 20 && await state(`a.voices.music > 0 && a.voices.music <= 48 && !a.error`), `${fps.toFixed(0)} frames a second`);
      }
      if (when === 'arena') { await p.click('#musicBtn'); check('music switched off mid-encounter stops the theme at once', await state(`!${W}.state.music && a.voices.music === 0 && a.fading.size === 0 && a.seq.score.id === 'rift-${kind}'`)); }
      if (when === 'spells' && kind === 'regent') await quakeSettings();
      if (when === 'fight') { await p.size(390, 844); await p.shot(`${kind}-9-portrait.png`); await p.size(1280, 720); }
    },
  });
  await resume(); await sleep(500);
  check('a second, different sovereign is fought and sealed without music ever switching itself back on', first.kind !== second.kind && await state(`!${W}.state.music && a.voices.music === 0 && a.riftMode === false && a.seq.score.id === ${W}.state.track`));
  const log = await p.evaluate('JSON.parse(JSON.stringify(__rift))');
  check('everything the encounters owned stayed inside its cap', log.max.minions <= 4 && log.max.shots <= 8 && log.max.bolts <= 6 && log.max.zones <= 6 && log.max.fx <= 30 && log.max.particles <= 1035, JSON.stringify(log.max));
  console.log(`  ${log.steps} simulation steps were run in all; damage by source (hit points): ${JSON.stringify(log.hits)}`);

  // ---------------------------------------------------------------- how loud the themes are (rendered, not heard)
  const levels = await p.evaluate(`(async () => {
    const Engine = ${W}.audio.constructor, out = {};
    async function render(setup, seconds) {
      const sr = 44100, off = new OfflineAudioContext(2, Math.ceil(sr * seconds), sr), eng = new Engine({ AudioContextCtor: function () { return off; }, maxMusicVoices: 1e4 });
      eng.configure({ music: true, volume: .8, musicVolume: .7 }); eng.unlock();
      Object.defineProperty(eng, 'running', { get: () => true }); setup(eng); eng.tick(1);
      for (let t = .2; t < seconds - .05; t += .2) off.suspend(t).then(() => { eng.tick(1); off.resume(); });
      // (rendering runs faster than real time and the engine hears of ended notes late, so its live count is not meaningful
      // here: the voice clamp is lifted for this measurement only. The clamp itself is tested under Node.)
      const buf = await off.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), win = sr * 3;
      let peak = 0, sum = 0, loud = 0, acc = 0;
      for (let i = 0; i < L.length; i++) { const e = (L[i] * L[i] + R[i] * R[i]) / 2; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += e; acc += e; if ((i + 1) % win === 0) { loud = Math.max(loud, acc / win); acc = 0; } }
      const dB = v => +(10 * Math.log10(Math.max(v, 1e-12))).toFixed(1);
      return { peak: +peak.toFixed(3), rms: dB(sum / L.length), loudest: dB(loud), error: eng.error };
    }
    for (const id of ['field', 'steel', 'blades', 'court', 'banners']) out[id] = await render(e => e.selectTrack(id), 45);
    for (const kind of ['regent', 'moth']) out['rift-' + kind] = await render(e => e.setRift(kind), 67);
    return out; })()`);
  const duel = ['field', 'steel', 'blades', 'court', 'banners'].map(id => levels[id]), top = Math.max(...duel.map(l => l.loudest)), low = Math.min(...duel.map(l => l.loudest));
  console.log('  rendered levels at default volumes (dB RMS whole piece / loudest 3 s, peak sample):');
  for (const [id, l] of Object.entries(levels)) console.log(`    ${id.padEnd(12)} ${String(l.rms).padStart(6)} / ${String(l.loudest).padStart(6)} dB   peak ${l.peak}${l.error ? '  ERROR ' + l.error : ''}`);
  for (const kind of ['regent', 'moth']) {
    const l = levels['rift-' + kind];
    check(`${THEMES[kind]} renders without clipping, at a level in line with the duel scores`, !l.error && l.peak < .98 && l.loudest <= top + 3 && l.loudest >= low - 3, `loudest 3 s ${l.loudest} dB against ${low} to ${top} dB for the duel scores, peak ${l.peak}`);
  }

  // ---------------------------------------------------------------- what is kept, and what the page asked the network for
  const expected = await p.evaluate("`${wallpaper.world.stats.rounds} duels · ${wallpaper.world.stats.bosses} sealed · ${wallpaper.world.stats.allyFalls} allies lost`");
  await sleep(600);
  check('archive committed actual campaign counts', await p.evaluate('document.querySelector("#archive")?.textContent') === expected, expected);
  await p.reload(); await sleep(500);
  check('settings and archive survive a reload; the next campaign starts fresh and silent', await p.evaluate(`document.querySelector('#archive')?.textContent === ${JSON.stringify(expected)} && wallpaper.world.stats.rounds === 0 && wallpaper.state.track === 'blades' && wallpaper.state.shake === true && wallpaper.state.music === false && !wallpaper.audio.ctx && !wallpaper.world.rift`));
  check('offline file, no auxiliary requests, exceptions or console errors', p.log.requests.length > 0 && p.log.requests.every(u => u === url) && !p.log.exceptions.length && !p.log.errors.length, JSON.stringify(p.log).slice(0, 400));
}
