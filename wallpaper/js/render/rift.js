// The sovereigns' arenas, and everything that happens in them. Each sovereign has a place of its own:
//   The Brass Meridian (the Regent): a sun-forge hall. Amber sky, a great clockwork sun, colonnades, brass floor.
//   The Umbral Canopy (Vesper): a moonlit silk forest. Indigo sky, a crescent moon, aurora, cocoons, a web-strung mere.
//   The Glacier Throne (Hrimgard): a cavern mouth of blue ice. A haloed white sun, pale peaks, prisms, a frozen lake.
//   The Hollow Between (Ouroth): the dark between worlds. A black sun and its spiral, drifting islands, obsidian slabs.
//   The Blighted Ossuary (Morbus): a mire under the ribs of something vast. A sick sun in smog, a sunken skull, bile.
// An arena's still plate is rasterised only on entry/resize; the renderer cross-fades the field into it. The actors,
// the living detail (gears, pendulum, fireflies), the spells and the summoned are drawn in world space every frame.
// `quiet` (reduced motion, or reduced flashes) holds every decorative movement still; warnings stay on screen.
import {createFrame, painterFor, hex, mix, clamp} from '../../../src/core/index.js';
import {LORDS, RISE, LOCK} from '../engine/rift.js';
const C = Object.fromEntries(Object.entries({ink:'#100d24', abyss:'#171330', plum:'#442650', wine:'#733657', rose:'#d56578', coral:'#ffad91', ivory:'#fff0c2', gold:'#efbc67', brass:'#ab704c', slate:'#34415b', steel:'#708899', sea:'#216475', jade:'#53bfb2', ice:'#c6fff1', violet:'#a790cc',
  // the Brass Meridian
  umber:'#2a1420', ember:'#8a3a26', amber:'#e89a4a', glare:'#ffd78a', arch:'#9a5632', column:'#5e2c24', shadow:'#2e1418', tile:'#b9783a', deep:'#3c1c1c', inlay:'#e8b860',
  // the Umbral Canopy
  night:'#070a1c', dusk:'#0d2440', haze:'#1f6a6a', thorn:'#0c2a38', bark:'#060d18', cap:'#1d5a5e', silk:'#8fb0a8', mere:'#134048', depth:'#050814', web:'#2a7a78',
  // the Glacier Throne
  polar:'#12294a', frostSky:'#3f7fb8', frostHaze:'#a9dcf2', rime:'#eefbff', berg:'#86bfe0', bergD:'#4d86b6', bergS:'#2f5f90', floe:'#c4e8f6', floeD:'#5b8fb8', crack:'#2a5a8a',
  // the Hollow Between
  null0:'#06030d', null1:'#170a2e', null2:'#3a1560', magenta:'#ff5ad2', orchid:'#b04adf', slab:'#231440', slabD:'#0a0616', rimlit:'#7a3fc0',
  // the Blighted Ossuary
  rot0:'#141f0d', rot1:'#3d6420', rot2:'#9cc040', bile:'#c8e04a', pus:'#e8e27a', bone:'#cfd0a0', boneD:'#7d8a52', mire:'#587a1e', mireD:'#10180a', olive:'#33441a', sludge:'#6b8a2a', flesh:'#8fae6a', fleshD:'#4f6a3a',
  dust:'#b8a890'}).map(([k,v]) => [k,hex(v)]));
const TAU = Math.PI * 2;
const lord = kind => LORDS.find(l => l.kind === kind);

/** What each arena is called, and the cast of light it throws on whoever fights in it. */
export const ARENAS = {
  regent: {name:lord('regent').arena, tint:[1,.93,.84]},
  moth: {name:lord('moth').arena, tint:[.86,.97,1]},
  frost: {name:lord('frost').arena, tint:[.9,.99,1.08]},
  serpent: {name:lord('serpent').arena, tint:[.93,.84,1.06]},
  plague: {name:lord('plague').arena, tint:[.94,1.02,.78]},
};
/** Each sovereign's colours on the gate, the bar and the things it sends: accent, the gate's outer rim, the motes in it; the shape of its seekers; its minions' bolts (trail, head) and globs (body, light, shade). */
const LOOK = {
  regent: {accent:C.gold, rim:C.brass, mote:C.violet, seeker:'orb', bolt:[C.coral,C.gold], lob:[C.jade,C.ice,C.sea]},
  moth: {accent:C.jade, rim:C.brass, mote:C.violet, seeker:'kite', bolt:[C.coral,C.gold], lob:[C.jade,C.ice,C.sea]},
  frost: {accent:C.rime, rim:C.bergD, mote:C.floe, seeker:'star', bolt:[C.frostHaze,C.berg], lob:[C.floe,C.rime,C.bergD]},
  serpent: {accent:C.magenta, rim:C.rimlit, mote:C.magenta, seeker:'nought', bolt:[C.orchid,C.magenta], lob:[C.orchid,C.ivory,C.null2]},
  plague: {accent:C.bile, rim:C.boneD, mote:C.bile, seeker:'drop', bolt:[C.sludge,C.bile], lob:[C.bile,C.pus,C.rot1]},
};
// where the Regent's sun and Vesper's moon hang, for a view `half` wide whose feet line is `feet` below the top
const sunAt = (half, feet) => [-half * .5, -feet + (feet - 13) * .34, clamp(feet * .2, 16, 30)];
const moonAt = (half, feet) => [half * .52, -feet + (feet - 13) * .3, clamp(feet * .17, 14, 26)];
// and Hrimgard's haloed sun, Ouroth's black one, and the sick one that hangs low over Morbus's mire
const haloAt = (half, feet) => [half * .44, -feet + (feet - 13) * .5, clamp(feet * .09, 7, 13)];
const voidAt = (half, feet) => [-half * .36, -feet + (feet - 13) * .36, clamp(feet * .12, 10, 18)];
const blightAt = (half, feet) => [-half * .62, -13 - clamp(feet * .16, 12, 24), clamp(feet * .13, 10, 18)];

// ------------------------------------------------------------------ the Brass Meridian
function meridian(f, p, L) {
  const {w,h,ox,oy} = f, top = oy, floor = -13, bottom = oy + h, x1 = ox + w;
  const skyAt = wy => { const k = clamp((wy - top) / (floor - top)); return k < .55 ? mix(C.umber, C.ember, k / .55) : mix(C.ember, C.amber, (k - .55) / .45); };
  for (let y = 0; y < h; y++) f.color.fill(skyAt(Math.min(y + oy, floor)), y*w, (y+1)*w);
  // motes of forge-dust hanging in the light
  for (let i = 0; i < 90; i++) {
    const x = ox + (i*149 + i*i*5) % w, y = top + (i*83 + i*i*3) % Math.max(1, floor - top - 6);
    p.px(x, y, i % 5 ? C.amber : C.glare);
  }
  // the clockwork sun: rays, a toothed rim, a pale face with spokes
  const [sx, sy, R] = sunAt(L.half, L.feet);
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16, a0 = a - .05, a1 = a + .05, far = R * (i % 2 ? 1.9 : 2.7);
    p.poly([[sx + Math.cos(a0)*(R+3), sy + Math.sin(a0)*(R+3)], [sx + Math.cos(a)*far, sy + Math.sin(a)*far], [sx + Math.cos(a1)*(R+3), sy + Math.sin(a1)*(R+3)]], C.glare, i % 2 ? .4 : .62);
  }
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + .13; p.circle(sx + Math.cos(a)*(R+1), sy + Math.sin(a)*(R+1), 2.6, C.brass); }
  p.circle(sx, sy, R, C.gold); p.circle(sx, sy, R - 3, d => (d < .62 ? C.ivory : C.glare));
  p.ring(sx, sy, R * .62, 1.4, C.brass);
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6; p.line(sx, sy, sx + Math.cos(a)*(R-4), sy + Math.sin(a)*(R-4), C.brass); }
  p.circle(sx, sy, 3.2, C.wine); p.circle(sx, sy, 1.4, C.gold);
  // a far colonnade of arches along the horizon, and a nearer one a storey taller
  for (let x = ox - 14, i = 0; x < x1 + 20; x += 30, i++) {
    p.rect(x, floor - 34, 5, 34, C.arch); p.rect(x - 1, floor - 36, 7, 2, C.arch);
    p.arc(x + 17.5, floor - 34, 13, 3, Math.PI, TAU, C.arch);
  }
  p.rect(ox, floor - 52, w, 3, C.arch);
  for (let x = ox - 30, i = 0; x < x1 + 40; x += 62, i++) {
    if (Math.abs(x + 4) < 34) continue; // the gate stands in the middle bay
    p.rect(x, floor - 62, 9, 62, C.column); p.rect(x - 2, floor - 65, 13, 4, C.column); p.rect(x - 2, floor - 4, 13, 4, C.column);
    p.line(x + 1, floor - 60, x + 1, floor - 5, C.arch);
    // banners between the columns: wine cloth, a gold sun
    const bx = x + 26;
    p.poly([[bx, floor - 60], [bx + 12, floor - 60], [bx + 12, floor - 30], [bx + 6, floor - 24], [bx, floor - 30]], C.wine);
    p.poly([[bx + 6, floor - 50], [bx + 9, floor - 46], [bx + 6, floor - 42], [bx + 3, floor - 46]], C.gold);
    p.line(bx - 2, floor - 61, bx + 14, floor - 61, C.brass);
  }
  // great gears half sunk behind the floor line
  for (const [gx, gr] of [[L.half * .7, 30], [-L.half * .86, 22], [L.half * .32, 14]]) {
    for (let i = 0; i < 14; i++) { const a = i * TAU / 14; p.circle(gx + Math.cos(a)*gr, floor + 5 + Math.sin(a)*gr, gr * .13, C.shadow); }
    p.circle(gx, floor + 5, gr, C.shadow); p.ring(gx, floor + 5, gr * .66, 2, C.column); p.circle(gx, floor + 5, gr * .2, C.column);
  }
  // chains from the vault
  for (let i = 0; i < 5; i++) {
    const x = ox + (i * 71 + 23) % w, len = 14 + (i * 17) % 24;
    for (let y = top; y < top + len; y += 3) p.px(x, y, C.shadow);
    p.rect(x - 1, top + len, 3, 3, C.brass);
  }
  // the floor: brass tiles to a vanishing point under the gate, gold inlay, a dais
  for (let y = 0; y < h; y++) { const wy = y + oy; if (wy >= floor) f.color.fill(mix(C.tile, C.deep, Math.pow(clamp((wy - floor) / (bottom - floor)), .75)), y*w, (y+1)*w); }
  for (let i = -14; i <= 14; i++) p.line(i * 12, floor, i * 80, bottom + 6, i % 2 ? C.brass : C.inlay, .7);
  for (const y of [floor, floor + 3, floor + 8, floor + 17, floor + 32, floor + 54]) p.line(ox, y, x1, y, C.inlay, .8);
  p.ellipse(0, 3, 74, 10, C.inlay); p.ellipse(0, 3, 71, 8.5, C.tile); p.ellipse(0, 3, 50, 6, C.brass, .55); p.ellipse(0, 3, 47, 5, C.tile);
  p.line(ox, floor - 1, x1, floor - 1, C.glare);
}

// ------------------------------------------------------------------ the Umbral Canopy
function canopy(f, p, L) {
  const {w,h,ox,oy} = f, top = oy, floor = -13, bottom = oy + h, x1 = ox + w;
  const skyAt = wy => { const k = clamp((wy - top) / (floor - top)); return k < .6 ? mix(C.night, C.dusk, k / .6) : mix(C.dusk, C.haze, (k - .6) / .4); };
  for (let y = 0; y < h; y++) f.color.fill(skyAt(Math.min(y + oy, floor)), y*w, (y+1)*w);
  for (let i = 0; i < 120; i++) {
    const x = ox + (i*137 + i*i*3) % w, y = top + (i*71 + i*i*7) % Math.max(1, floor - top - 26);
    p.px(x, y, i % 6 ? C.steel : C.ice);
    if (!(i % 13)) { p.px(x - 1, y, C.jade); p.px(x + 1, y, C.jade); p.px(x, y - 1, C.jade); p.px(x, y + 1, C.jade); }
  }
  // aurora: hanging curtains of jade and violet
  for (let j = 0; j < 3; j++) for (let x = ox; x < x1; x += 2) {
    const y = top + (floor - top) * (.2 + j * .09) + 9 * Math.sin(x * .021 + j * 1.7) + 4 * Math.sin(x * .05 + j), len = 7 + 5 * Math.sin(x * .09 + j * 2);
    for (let k = 0; k < len; k++) p.dot(x, y + k, j === 1 ? C.violet : C.jade, .34 * (1 - k / len));
  }
  // the crescent moon and its halo
  const [mx, my, R] = moonAt(L.half, L.feet);
  p.ring(mx, my, R + 7, 1.2, C.haze, .6); p.ring(mx, my, R + 3, 1, C.jade, .45);
  p.circle(mx, my, R, C.ice); p.circle(mx - 1, my - 1, R - 3, C.ivory, .5);
  for (let y = Math.floor(my - R); y <= my + R; y++) for (let x = Math.floor(mx - R * .2); x <= mx + R * 1.6; x++) if (Math.hypot(x - (mx + R * .48), y - (my - R * .16)) <= R * .88) p.px(x, y, skyAt(y));
  // the far thorn-wood on the horizon
  for (let x = ox - 8, i = 0; x < x1 + 10; x += 9, i++) { const k = 12 + (i * 37 % 23); p.poly([[x - 6, floor], [x - 1, floor - k], [x + 2, floor - k * .6], [x + 5, floor - k * .85], [x + 8, floor]], C.thorn); }
  // lantern mushrooms
  for (const [gx, gh, gr] of [[-L.half * .72, 34, 20], [L.half * .8, 26, 15], [-L.half * .3, 16, 10], [L.half * .3, 13, 8]]) {
    p.rect(gx - gr * .12, floor - gh, gr * .24, gh, C.cap);
    p.poly([[gx - gr, floor - gh], [gx - gr * .6, floor - gh - gr * .55], [gx, floor - gh - gr * .72], [gx + gr * .6, floor - gh - gr * .55], [gx + gr, floor - gh]], C.cap);
    p.line(gx - gr, floor - gh, gx + gr, floor - gh, C.jade);
    for (let i = 0; i < 4; i++) p.circle(gx - gr * .5 + i * gr * .34, floor - gh - gr * (.2 + (i % 2) * .22), Math.max(1, gr * .08), C.jade);
  }
  // the mere: dark water, the moon's road across it, a web of silk laid on it
  for (let y = 0; y < h; y++) { const wy = y + oy; if (wy >= floor) f.color.fill(mix(C.mere, C.depth, Math.pow(clamp((wy - floor) / (bottom - floor)), .7)), y*w, (y+1)*w); }
  for (let y = floor + 1, i = 0; y < bottom; y += 2, i++) { const half = 3 + i * .55; p.line(mx - half + (i % 3) * 2, y, mx + half - (i % 2) * 3, y, C.ice, .22); }
  for (let i = -13; i <= 13; i++) p.line(i * 13, floor, i * 84, bottom + 6, C.web, .55);
  for (const [rx, ry] of [[34, 5], [70, 10], [118, 17], [180, 27]]) for (let i = 0; i < 90; i++) { const a = i * TAU / 90; if (Math.sin(a) > -.2) p.px(Math.cos(a) * rx, 2 + Math.sin(a) * ry, C.web); }
  for (let i = 0; i < 9; i++) { const x = ox + (i * 113 + 40) % w, y = floor + 6 + (i * 29) % Math.max(1, bottom - floor - 10); p.ellipse(x, y, 9 + i % 4, 2, C.haze); p.ellipse(x, y, 5, 1, C.jade, .7); }
  p.line(ox, floor, x1, floor, C.haze);
  // the near wood: two great boles, boughs across the top, cocoons hung from them
  for (const d of [-1, 1]) {
    const e = d * (L.half + 5);
    p.poly([[e, top], [e - d * 26, top], [e - d * 16, top + 40], [e - d * 20, floor - 20], [e - d * 30, floor + 9], [e, floor + 12]], C.bark);
    p.poly([[e - d * 22, top], [e - d * 64, top], [e - d * 48, top + 9], [e - d * 26, top + 15]], C.bark);
    p.line(e - d * 17, top + 30, e - d * 21, floor - 22, C.thorn);
  }
  for (let x = ox - 6, i = 0; x < x1 + 12; x += 13, i++) p.circle(x, top - 2, 7 + (i * 7 % 6), C.bark);
  for (let i = 0; i < 7; i++) {
    const x = ox + 18 + (i * 97) % (w - 36), len = 16 + (i * 23) % 30;
    if (Math.abs(x) < 26) continue;
    p.line(x, top, x, top + len, C.web); p.ellipse(x, top + len + 5, 3.5, 5.5, C.silk); p.ellipse(x - 1, top + len + 4, 1.5, 3, C.ice, .6);
  }
}

// ------------------------------------------------------------------ the Glacier Throne
function glacier(f, p, L) {
  const {w,h,ox,oy} = f, top = oy, floor = -13, bottom = oy + h, x1 = ox + w, span = floor - top;
  const skyAt = wy => { const k = clamp((wy - top) / span); return k < .5 ? mix(C.polar, C.frostSky, k / .5) : mix(C.frostSky, C.frostHaze, (k - .5) / .5); };
  for (let y = 0; y < h; y++) f.color.fill(skyAt(Math.min(y + oy, floor)), y*w, (y+1)*w);
  // a low white sun behind ice haze, ringed by a halo with a sun dog either side and a pillar of light through it
  const [sx, sy, R] = haloAt(L.half, L.feet);
  p.ring(sx, sy, R * 2.6, 2, C.rime, .34); p.ring(sx, sy, R * 2.6 - 2, 1, C.frostHaze, .5);
  for (const d of [-1, 1]) { p.ellipse(sx + d * R * 2.6, sy, 3, 5, C.rime, .8); p.line(sx + d * (R * 2.6 + 3), sy, sx + d * (R * 2.6 + 12), sy, C.rime, .45); }
  p.line(sx, sy - R * 3.4, sx, sy + R * 3.4, C.rime, .22);
  p.circle(sx, sy, R + 3, C.frostHaze, .6); p.circle(sx, sy, R, C.rime);
  // snow hanging in the air
  for (let i = 0; i < 110; i++) { const x = ox + (i*151 + i*i*7) % w, y = top + (i*67 + i*i*5) % Math.max(1, span - 4); p.px(x, y, i % 4 ? C.rime : C.frostHaze); }
  // the far range: pale peaks, each with a lit face, a shadowed one and a cap of snow
  for (let x = ox - 20, i = 0; x < x1 + 30; x += 34, i++) {
    const k = 26 + (i * 41 % 30), px = x + (i * 13 % 9);
    p.poly([[px - 24, floor], [px, floor - k], [px + 26, floor]], C.berg);
    p.poly([[px, floor - k], [px + 26, floor], [px + 6, floor]], C.bergD);
    p.poly([[px - 5, floor - k * .78], [px, floor - k], [px + 6, floor - k * .74], [px + 1, floor - k * .66]], C.rime);
  }
  // the throne's flanks: great prisms of blue ice, leaning in
  for (const [gx, gh, gw, lean] of [[-L.half * 1.02, 100, 14, 5], [L.half * 1.03, 64, 13, -5], [-L.half * .8, 76, 15, 7], [-L.half * .56, 46, 10, 4], [L.half * .78, 88, 16, -8], [L.half * .52, 38, 9, -3]]) {
    const tx = gx + lean;
    p.poly([[gx - gw, floor + 2], [tx - gw * .5, floor - gh * .86], [tx, floor - gh], [tx + gw * .5, floor - gh * .84], [gx + gw, floor + 2]], C.bergS);
    p.poly([[gx - gw, floor + 2], [tx - gw * .5, floor - gh * .86], [tx, floor - gh], [gx - gw * .15, floor + 2]], C.berg);
    p.poly([[gx - gw * .7, floor + 2], [tx - gw * .3, floor - gh * .8], [tx - gw * .05, floor - gh * .9], [gx - gw * .4, floor + 2]], C.floe);
    p.line(tx, floor - gh, gx - gw * .15, floor + 2, C.rime);
  }
  // icicles along the cavern's lip
  for (let x = ox - 4, i = 0; x < x1 + 8; x += 7, i++) {
    const len = 5 + (i * 29 % 17) + (i % 5 === 0 ? 10 : 0);
    if (Math.abs(x) < 20 && len > 12) continue;
    p.poly([[x - 3, top], [x + 4, top], [x + .5, top + len]], i % 3 ? C.berg : C.floe); p.line(x - 2, top, x, top + len - 2, C.rime);
  }
  p.rect(ox, top, w, 3, C.bergS);
  // the floor: a frozen lake with the sun's road on it, long cracks, drifts of snow against the walls
  for (let y = 0; y < h; y++) { const wy = y + oy; if (wy >= floor) f.color.fill(mix(C.floe, C.floeD, Math.pow(clamp((wy - floor) / (bottom - floor)), .8)), y*w, (y+1)*w); }
  for (let y = floor + 2, i = 0; y < bottom; y += 3, i++) { const half = 4 + i * 1.4; p.line(sx - half, y, sx + half - (i % 2) * 3, y, C.rime, .5); }
  for (let i = 0; i < 9; i++) {
    let x = ox + (i * 131 + 30) % w, y = floor + 2;
    for (let k = 0; k < 7 && y < bottom; k++) { const nx = x + ((i * 7 + k * 11) % 23) - 11, ny = y + 3 + (k * 5 + i) % 6; p.line(x, y, nx, ny, C.crack, .8); if (k === 2) p.line(x, y, x + 9 - (i % 3) * 9, y + 5, C.crack, .6); x = nx; y = ny; }
  }
  for (const d of [-1, 1]) for (let i = 0; i < 4; i++) p.ellipse(d * (L.half - 6 - i * 26), floor + 3 + i * 9, 30 - i * 3, 4, C.rime);
  // the dais: a six-sided slab of clear ice
  p.poly([[-70, 3], [-46, -4], [46, -4], [70, 3], [46, 10], [-46, 10]], C.rime); p.poly([[-66, 3], [-44, -2], [44, -2], [66, 3], [44, 8], [-44, 8]], C.floe);
  p.line(-44, -2, -30, 8, C.berg); p.line(44, -2, 30, 8, C.berg); p.line(-66, 3, 66, 3, C.rime, .6);
  p.line(ox, floor, x1, floor, C.rime);
}

// ------------------------------------------------------------------ the Hollow Between
function hollow(f, p, L) {
  const {w,h,ox,oy} = f, top = oy, floor = -13, bottom = oy + h, x1 = ox + w, span = floor - top;
  const skyAt = wy => { const k = clamp((wy - top) / span); return k < .65 ? mix(C.null0, C.null1, k / .65) : mix(C.null1, C.null2, (k - .65) / .35); };
  for (let y = 0; y < h; y++) f.color.fill(skyAt(Math.min(y + oy, floor)), y*w, (y+1)*w);
  // thin cold stars, a few of them double
  for (let i = 0; i < 70; i++) { const x = ox + (i*173 + i*i*11) % w, y = top + (i*59 + i*i*13) % Math.max(1, span - 10); p.px(x, y, i % 7 ? C.violet : C.ivory); if (!(i % 11)) p.px(x + 2, y + 1, C.orchid); }
  // the black sun, and the spiral of light falling into it
  const [bx, by, R] = voidAt(L.half, L.feet);
  for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 150; i++) {
    const u = i / 150, a = arm * TAU / 3 + u * 5.4, d = R * (1.25 + u * 4.6);
    p.dot(bx + Math.cos(a) * d * 1.5, by + Math.sin(a) * d * .62, u < .3 ? C.magenta : arm === 1 ? C.orchid : C.rimlit, .75 * (1 - u * .7));
    if (i % 3 === 0) p.dot(bx + Math.cos(a) * d * 1.5 + 1, by + Math.sin(a) * d * .62 + 1, C.null2, .8);
  }
  for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + .3, far = R + 6 + (i * 7 % 9); p.line(bx + Math.cos(a) * (R + 3), by + Math.sin(a) * (R + 3), bx + Math.cos(a) * far, by + Math.sin(a) * far, C.magenta, .7); }
  p.ring(bx, by, R + 4, 2, C.orchid, .55); p.ring(bx, by, R + 2, 2, C.magenta); p.circle(bx, by, R, C.null0); p.ring(bx, by, R * .55, 1, C.null1);
  // a colossal coil arching through the dark behind the hall: something that swallowed its own tail
  for (const [cx, rr, a0, a1] of [[-L.half * .45, L.half * .62, Math.PI * 1.06, Math.PI * 1.9], [L.half * .7, L.half * .46, Math.PI * 1.1, Math.PI * 1.96]]) {
    p.arc(cx, floor + 6, rr, 9, a0, a1, C.slabD); p.arc(cx, floor + 6, rr, 2, a0, a1, C.rimlit);
    for (let i = 0; i <= 12; i++) { const a = a0 + (a1 - a0) * i / 12; p.line(cx + Math.cos(a) * (rr - 9), floor + 6 + Math.sin(a) * (rr - 9), cx + Math.cos(a) * (rr - 2), floor + 6 + Math.sin(a) * (rr - 2), C.null2); }
  }
  // islands of broken floor adrift above the horizon, each lit along its top
  for (const [gx, gy, gw] of [[-L.half * .74, floor - 40, 26], [L.half * .3, floor - 58, 16], [L.half * .86, floor - 28, 22], [-L.half * .2, floor - 74, 11], [-L.half * 1.0, floor - 70, 14]]) {
    p.poly([[gx - gw, gy], [gx + gw, gy], [gx + gw * .5, gy + gw * .5], [gx + gw * .1, gy + gw * 1.1], [gx - gw * .4, gy + gw * .55]], C.slabD);
    p.poly([[gx - gw, gy], [gx + gw, gy], [gx + gw * .7, gy - 3], [gx - gw * .6, gy - 4]], C.slab);
    p.line(gx - gw * .6, gy - 4, gx + gw * .7, gy - 3, bx < gx ? C.rimlit : C.orchid);
    for (let k = 0; k < 3; k++) p.px(gx - gw * .3 + k * 5, gy + gw * 1.1 + 4 + k * 4, C.rimlit);
  }
  // the floor: slabs of obsidian, light from below showing in the joints between them
  for (let y = 0; y < h; y++) { const wy = y + oy; if (wy >= floor) f.color.fill(mix(C.slab, C.slabD, Math.pow(clamp((wy - floor) / (bottom - floor)), .6)), y*w, (y+1)*w); }
  const rows = [floor, floor + 4, floor + 10, floor + 19, floor + 32, floor + 50, bottom + 8];
  for (let j = 0; j < rows.length - 1; j++) {
    const y0 = rows[j], y1 = rows[j + 1], step = 26 + j * 12;
    p.line(ox, y1, x1, y1, C.null0); p.line(ox, y1 + 1, x1, y1 + 1, C.rimlit, .5);
    for (let x = -Math.ceil(L.half / step + 1) * step + (j % 2) * step / 2; x < x1; x += step) {
      const lean = x * (.06 + j * .02);
      p.line(x + lean * .2, y0 + 1, x + lean, y1, C.null0); p.line(x + lean * .2 + 1, y0 + 1, x + lean + 1, y1, (Math.round(x / step) + j) % 3 ? C.null2 : C.magenta, .8);
    }
  }
  for (let i = 0; i < 26; i++) { const x = ox + (i * 97 + 11) % w, y = floor + 3 + (i * 31) % Math.max(1, bottom - floor - 4); p.px(x, y, i % 3 ? C.orchid : C.ivory); }
  // the dais: a ring of runes with no first and no last
  p.ellipse(0, 3, 72, 9.5, C.null0); p.ellipse(0, 3, 69, 8.5, C.rimlit, .9); p.ellipse(0, 3, 66, 7.5, C.slabD);
  for (let i = 0; i < 28; i++) { const a = i * TAU / 28; if (Math.sin(a) > -.35) p.px(Math.cos(a) * 58, 3 + Math.sin(a) * 6, i % 4 ? C.orchid : C.magenta); }
  p.line(ox, floor, x1, floor, C.orchid, .8);
}

// ------------------------------------------------------------------ the Blighted Ossuary
function ossuary(f, p, L) {
  const {w,h,ox,oy} = f, top = oy, floor = -13, bottom = oy + h, x1 = ox + w, span = floor - top;
  const skyAt = wy => { const k = clamp((wy - top) / span); return k < .55 ? mix(C.rot0, C.rot1, k / .55) : mix(C.rot1, C.rot2, (k - .55) / .45); };
  for (let y = 0; y < h; y++) f.color.fill(skyAt(Math.min(y + oy, floor)), y*w, (y+1)*w);
  // the sick sun low behind flat bands of smog
  const [sx, sy, R] = blightAt(L.half, L.feet);
  p.circle(sx, sy, R + 5, C.rot2, .5); p.circle(sx, sy, R, C.pus); p.circle(sx - R * .3, sy - R * .2, R * .28, C.sludge, .7); p.circle(sx + R * .35, sy + R * .3, R * .2, C.sludge, .7); p.circle(sx + R * .1, sy - R * .5, R * .13, C.sludge, .6);
  for (let j = 0; j < 6; j++) { const y = top + span * (.3 + j * .11), len = w * (.3 + (j * 37 % 40) / 100), x = ox + (j * 149) % Math.max(1, w - len); p.rect(x, y, len, 2 + j % 2, j % 2 ? C.rot0 : C.sludge, .5); p.rect(x + 9, y + 2 + j % 2, len * .6, 1, C.rot0, .4); }
  // far off: a field of stakes and little cairns of skulls
  for (let x = ox - 6, i = 0; x < x1 + 8; x += 11, i++) {
    const k = 5 + (i * 23 % 13);
    if (i % 3) { p.line(x, floor, x + (i % 2 ? 1 : -1), floor - k, C.olive); if (i % 2) p.line(x - 2, floor - k + 3, x + 3, floor - k + 2, C.olive); }
    else { p.circle(x, floor - 2, 3, C.boneD); p.px(x - 1, floor - 3, C.rot0); p.px(x + 1, floor - 3, C.rot0); }
  }
  // the ribs of something vast, meeting high over the hall, and its spine along the vault
  const peak = top + 5;
  for (let i = 0; i < 5; i++) for (const d of [-1, 1]) {
    const foot = d * (L.half * (1.04 - i * .17) + 6), crown = d * (10 + i * 5), bulge = d * (L.half * (.5 - i * .06) + 20), base = floor + 2;
    let px0 = foot, py0 = base;
    for (let k = 1; k <= 14; k++) {
      const u = k / 14, x = (1 - u) * (1 - u) * foot + 2 * (1 - u) * u * (foot + bulge * .55) + u * u * crown, y = (1 - u) * (1 - u) * base + 2 * (1 - u) * u * (peak + span * .2) + u * u * peak, wd = 6.5 - u * 3.5 - i * .5;
      p.beam(px0, py0, x, y, wd + 2, C.rot0); p.beam(px0, py0, x, y, wd, i % 2 ? C.boneD : C.bone);
      px0 = x; py0 = y;
    }
  }
  for (let x = -28, i = 0; x <= 28; x += 8, i++) { p.rect(x - 3, top, 6, 7 + (i % 2), C.boneD); p.rect(x - 2, top, 4, 6 + (i % 2), C.bone); p.px(x, top + 3, C.rot0); }
  // slime let down from the ribs
  for (let i = 0; i < 8; i++) { const x = ox + 14 + (i * 83) % (w - 28), len = 9 + (i * 19) % 26; if (Math.abs(x) < 24) continue; p.line(x, top + 6, x, top + 6 + len, C.sludge); p.circle(x, top + 7 + len, 1.6, C.bile); }
  // a skull the size of a house, sunk to its teeth in the mire
  const kx = L.half * .7, ky = floor - 4, kr = clamp(L.feet * .19, 16, 28);
  p.circle(kx, ky - kr * .55, kr + 1.5, C.rot0); p.circle(kx, ky - kr * .55, kr, C.bone); p.circle(kx + kr * .3, ky - kr * .45, kr * .78, C.boneD, .55);
  p.rect(kx - kr * .62, ky - kr * .2, kr * 1.24, kr * .5, C.bone); p.rect(kx - kr * .62, ky + kr * .28, kr * 1.24, 2, C.rot0);
  for (const d of [-1, 1]) { p.ellipse(kx + d * kr * .4, ky - kr * .62, kr * .25, kr * .3, C.rot0); p.px(kx + d * kr * .4, ky - kr * .6, C.bile); }
  p.poly([[kx - 2, ky - kr * .3], [kx + 2, ky - kr * .3], [kx, ky - kr * .05]], C.rot0);
  for (let i = -3; i <= 3; i++) p.line(kx + i * kr * .17, ky + kr * .1, kx + i * kr * .17, ky + kr * .28, C.rot0);
  // the floor: a mire of bile, pools standing in it, bones strewn about
  for (let y = 0; y < h; y++) { const wy = y + oy; if (wy >= floor) f.color.fill(mix(C.mire, C.mireD, Math.pow(clamp((wy - floor) / (bottom - floor)), .7)), y*w, (y+1)*w); }
  for (let i = 0; i < 11; i++) {
    const x = ox + (i * 127 + 50) % w, y = floor + 5 + (i * 37) % Math.max(1, bottom - floor - 8), rx = 12 + (i * 5) % 14;
    if (Math.abs(x) < 76 && y < 14) continue;
    p.ellipse(x, y, rx + 1.5, 3.4, C.mireD); p.ellipse(x, y, rx, 2.6, C.sludge); p.ellipse(x - rx * .2, y - .5, rx * .5, 1, C.bile, .8); p.px(x + rx * .4, y, C.pus);
  }
  for (let i = 0; i < 12; i++) {
    const x = ox + (i * 89 + 20) % w, y = floor + 4 + (i * 43) % Math.max(1, bottom - floor - 6);
    if (i % 3 === 0) { p.circle(x, y, 2.4, C.bone); p.px(x - 1, y, C.rot0); p.px(x + 1, y, C.rot0); } else { p.line(x - 4, y, x + 4, y - 1 + (i % 2) * 2, C.bone); p.px(x - 4, y - 1, C.bone); p.px(x + 4, y + (i % 2) * 2, C.bone); }
  }
  // the dais: bone packed into the mud
  p.ellipse(0, 3, 73, 10, C.mireD); p.ellipse(0, 3, 70, 8.6, C.boneD); p.ellipse(0, 3, 66, 7.4, C.olive);
  for (let i = 0; i < 22; i++) { const a = i * TAU / 22; if (Math.sin(a) > -.4) p.rect(Math.cos(a) * 68 - 1.5, 3 + Math.sin(a) * 8.6 - 1, 3, 2, i % 2 ? C.bone : C.boneD); }
  p.line(ox, floor, x1, floor, C.bile, .7);
}
const PLATES = {regent:meridian, moth:canopy, frost:glacier, serpent:hollow, plague:ossuary};

export function makeRealm(frame, L, kind = 'regent') {
  const {w,h,ox,oy} = frame, sky = createFrame(w,h,ox,oy), p = painterFor(sky);
  (PLATES[kind] ?? meridian)(sky, p, L);
  return {kind, plate:sky.color, transition:new Uint32Array(w*h)};
}
export function realmBackground(cache, bg, a) {
  if (a === 1) return cache.plate;
  for(let i=0;i<bg.length;i++) cache.transition[i] = mix(bg[i],cache.plate[i],a);
  return cache.transition;
}

// the living detail of the three later halls (the first two are written out in drawAmbience)
const AMBIENCE = {
  // snow on the wind, glints on the ice, breath-fog along the floor
  frost(p, r, t, half, sky, top) {
    for (let i = 0; i < 26; i++) {
      const fall = (i * 37 + t * (16 + i % 5 * 5)) % Math.max(1, sky - 6), x = ((i * 71 + 13 + t * (10 + i % 3 * 6) + 5 * Math.sin(t * .9 + i)) % (2 * half) + 2 * half) % (2 * half) - half;
      p.px(x, top + 4 + fall, i % 3 ? C.rime : C.frostHaze); if (i % 4 === 0) p.px(x + 1, top + 5 + fall, C.rime);
    }
    for (let i = 0; i < 7; i++) {
      const x = ((i * 113 + 40) % (2 * half)) - half, y = -18 - (i * 23) % Math.max(1, sky * .55), on = Math.sin(t * 2.3 + i * 1.9);
      if (on > .55) { p.px(x, y, C.rime); p.px(x - 1, y, C.floe); p.px(x + 1, y, C.floe); p.px(x, y - 1, C.floe); p.px(x, y + 1, C.floe); p.glow(x + .5, y + .5, 5, C.frostHaze, .3 * r.veil); }
    }
    for (let i = 0; i < 5; i++) { const x = ((i * 97 + t * (7 + i * 2)) % (2 * half + 60)) - half - 30; p.ellipse(x, -14 + (i % 2) * 2, 20 + i * 3, 2, C.rime, .28); }
  },
  // motes spiralling into the black sun, islands riding a slow swell, sparks of nothing crossing the hall
  serpent(p, r, t, half, sky) {
    const [bx, by, R] = voidAt(half, sky);
    for (let i = 0; i < 16; i++) { const u = (i / 16 + t * .07) % 1, a = i * 2.4 + t * .5 + u * 4, d = R * (4.2 - u * 3.1); p.px(bx + Math.cos(a) * d * 1.5, by + Math.sin(a) * d * .62, u > .7 ? C.ivory : C.magenta); }
    p.ring(bx, by, R + 6 + Math.sin(t * 1.3) * 1.5, 1, C.magenta, .5); p.glow(bx, by, R * 2.4, C.orchid, .22 * r.veil);
    for (let i = 0; i < 3; i++) {
      const gx = (i - 1) * half * .62 + (i === 1 ? half * .16 : 0), gy = -sky * (.6 + i * .08) + 3 * Math.sin(t * .6 + i * 2.1), gw = 9 + i * 3;
      p.poly([[gx - gw, gy], [gx + gw, gy], [gx + gw * .3, gy + gw * .9], [gx - gw * .5, gy + gw * .5]], C.slabD); p.line(gx - gw, gy, gx + gw, gy, C.rimlit); p.px(gx - gw + 2, gy - 1, C.magenta);
      p.px(gx + (i - 1) * 2, gy + gw + ((t * 9 + i * 5) % 14), C.rimlit);
    }
    for (let i = 0; i < 6; i++) { const x = ((i * 67 + t * (30 + i * 9)) % (2 * half + 40)) - half - 20, y = -24 - (i * 31) % Math.max(1, sky - 50); p.line(x - 5, y + 1, x, y, C.orchid, .7); p.px(x, y, C.ivory); }
  },
  // bubbles swelling and bursting in the pools, flies, slime letting go of the ribs, gas creeping up
  plague(p, r, t, half, sky, top) {
    for (let i = 0; i < 7; i++) {
      const x = ((i * 127 + 50) % (2 * half)) - half, life = (t * (.5 + i % 3 * .2) + i * .37) % 1, rr = 1 + life * 3.2;
      if (Math.abs(x) < 20) continue;
      if (life < .85) { p.ring(x, -11 + (i % 3) * 2 - rr * .4, rr, 1, C.bile); p.px(x - rr * .4, -11 + (i % 3) * 2 - rr * .8, C.pus); }
      else for (const d of [-1, 0, 1]) p.px(x + d * (rr + 1), -13 + (i % 3) * 2 - (d ? 1 : 3), C.pus);
    }
    for (let i = 0; i < 12; i++) { const cx = ((i * 89 + 31) % (2 * half)) - half, cy = -22 - (i * 17) % Math.max(1, sky * .5); p.px(cx + Math.cos(t * (3 + i % 4) + i) * 5, cy + Math.sin(t * (4 + i % 3) + i * 2) * 3, i % 4 ? C.rot0 : C.olive); }
    for (let i = 0; i < 5; i++) {
      const x = ((i * 83 + 14) % Math.max(1, 2 * half - 28)) - half + 14, fall = (t * (.35 + i * .06) + i * .23) % 1;
      if (Math.abs(x) < 24) continue;
      p.line(x, top + 6, x, top + 10 + fall * 6, C.sludge); p.circle(x, top + 11 + fall * fall * (sky - 26), 1.5, C.bile);
    }
    for (let i = 0; i < 6; i++) { const rise = (i * 29 + t * (5 + i % 3 * 2)) % Math.max(1, sky * .6), x = (i - 2.5) * half * .34 + 6 * Math.sin(t * .4 + i); p.ellipse(x, -16 - rise, 7 + i % 3 * 2, 2.5, C.sludge, .22); }
  },
};

/** The arena's living detail, behind the gate: turning teeth, a pendulum and sparks; fireflies, spores and cocoons. */
export function drawAmbience(p, r, quiet) {
  const t = quiet ? 0 : r.time, half = r.half, sky = r.sky, top = -sky;
  p.fade = r.veil;
  if (r.boss.kind === 'regent') {
    const [sx, sy, R] = sunAt(half, sky);
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12 + t * .22, x = sx + Math.cos(a) * (R + 7), y = sy + Math.sin(a) * (R + 7);
      p.poly([[x, y - 2], [x + 2, y], [x, y + 2], [x - 2, y]], C.gold);
    }
    // the great pendulum
    const px = half * .46, len = sky * .46, a = .3 * Math.sin(t * 1.25), bx = px + Math.sin(a) * len, by = top + Math.cos(a) * len;
    p.line(px, top, bx, by, C.shadow); p.circle(bx, by, 5, C.brass); p.circle(bx, by, 3, C.gold); p.circle(bx - 1, by - 1, 1, C.ivory);
    for (let i = 0; i < 12; i++) {
      const x = ((i * 73 + 31) % (2 * half)) - half, rise = (i * 37 + t * (9 + i % 4 * 4)) % Math.max(1, sky - 24);
      p.px(x + 3 * Math.sin(t * .8 + i), -16 - rise, i % 3 ? C.gold : C.coral);
    }
  } else if (AMBIENCE[r.boss.kind]) AMBIENCE[r.boss.kind](p, r, t, half, sky, top);
  else {
    for (let i = 0; i < 14; i++) {
      const x = Math.sin(t * .23 + i * 2.1) * half * .92, y = -20 - ((i * 29) % Math.max(1, sky - 44)) + 5 * Math.sin(t * .8 + i * 1.3);
      p.px(x, y, C.ice); p.px(x + 1, y, C.jade); p.glow(x + .5, y + .5, 5, C.jade, .35 * r.veil);
    }
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * half * .58 + (i === 1 ? half * .2 : 0), len = sky * (.2 + i * .05), sway = 3 * Math.sin(t * .7 + i * 2);
      p.line(x, top, x + sway, top + len, C.web); p.ellipse(x + sway, top + len + 6, 4, 6.5, C.silk); p.ellipse(x + sway - 1, top + len + 4, 1.5, 3, C.ice);
    }
    for (let i = 0; i < 8; i++) {
      const fall = (i * 41 + t * (7 + i % 3 * 3)) % Math.max(1, sky - 20), x = ((i * 89 + 17) % (2 * half)) - half + 6 * Math.sin(t * .5 + i);
      p.px(x, top + 8 + fall, C.silk);
    }
  }
  p.fade = 1;
}

// The three later sovereigns, on the same 100-unit grid (feet at 0, crown near -100). poly/oval/gem are the grid's
// own shapes; t is 0 when motion is reduced; casting rises 0..1..0 through a spell.
const SOVEREIGNS = {
  // Hrimgard: a top-heavy giant of blue ice. Boulder shoulders set with crystals, fists that hang to its knees, a small
  // crowned head sunk between them, legs like pillars. To cast it hauls both fists up over its head.
  frost({poly, gem, t, walk, casting, r}) {
    const lift = r.sigil ? casting * 30 : Math.max(0, 1 - r.volleyIn) * 5, hv = Math.sin(t * 1.6) * 1.2;
    for (const d of [-1, 1]) {
      const stride = d * walk * 5;
      poly([[5,-37],[21,-39],[23,-14],[28,-4],[28,0],[7,0],[8,-16]], C.ink, d, stride);
      poly([[8,-36],[19,-37],[20,-15],[11,-13]], C.bergS, d, stride); poly([[13,-35],[18,-36],[19,-18],[15,-17]], C.bergD, d, stride);
      poly([[9,-12],[22,-13],[26,-2],[9,-2]], C.berg, d, stride); poly([[11,-11],[20,-11],[22,-7],[11,-7]], C.floe, d, stride);
      // the arm: shoulder, elbow, fist
      const ex = 45 + lift * .1, ey = -52 + hv - lift * .55, fx = 43 + lift * .05, fy = -22 + hv - lift * 2.3;
      poly([[31,-80+hv],[47,-78+hv],[ex+8,ey],[ex-8,ey]], C.ink, d); poly([[34,-78+hv],[44,-76+hv],[ex+5,ey],[ex-5,ey]], C.bergD, d);
      poly([[ex-8,ey],[ex+8,ey],[fx+9,fy],[fx-9,fy]], C.ink, d); poly([[ex-5,ey],[ex+5,ey],[fx+6,fy],[fx-6,fy]], C.bergS, d);
      poly([[fx-11,fy-6],[fx+11,fy-6],[fx+11,fy+10],[fx-11,fy+10]], C.ink, d);
      poly([[fx-9,fy-4],[fx+9,fy-4],[fx+9,fy+8],[fx-9,fy+8]], C.berg, d); poly([[fx-7,fy-3],[fx+5,fy-3],[fx+4,fy+1],[fx-7,fy+2]], C.floe, d);
      for (let i = 0; i < 3; i++) poly([[fx-7+i*5,fy+8],[fx-3+i*5,fy+8],[fx-5+i*5,fy+13]], C.rime, d);
      // the shoulder, and what grows out of it
      poly([[19,-87+hv],[34,-93+hv],[49,-87+hv],[52,-74+hv],[42,-65+hv],[23,-67+hv]], C.ink, d);
      poly([[22,-85+hv],[34,-90+hv],[47,-85+hv],[49,-75+hv],[41,-68+hv],[25,-70+hv]], C.bergD, d);
      poly([[26,-85+hv],[34,-88+hv],[44,-84+hv],[36,-79+hv]], C.frostHaze, d);
      poly([[29,-89+hv],[35,-105+hv],[40,-88+hv]], C.ink, d); poly([[31,-89+hv],[35,-102+hv],[38,-89+hv]], C.berg, d); poly([[33,-90+hv],[35,-100+hv],[36,-90+hv]], C.rime, d);
      poly([[40,-87+hv],[49,-98+hv],[49,-83+hv]], C.ink, d); poly([[42,-87+hv],[48,-95+hv],[48,-85+hv]], C.floeD, d);
      poly([[22,-87+hv],[25,-96+hv],[30,-89+hv]], C.bergS, d);
    }
    // the trunk: an inverted wedge with a frozen heart
    poly([[-27,-85+hv],[27,-85+hv],[23,-58],[15,-33],[-15,-33],[-23,-58]], C.ink);
    poly([[-24,-83+hv],[24,-83+hv],[20,-58],[13,-36],[-13,-36],[-20,-58]], C.bergS);
    for (const d of [-1, 1]) { poly([[2,-81+hv],[22,-81+hv],[18,-62],[2,-58]], C.bergD, d); poly([[4,-79+hv],[18,-79+hv],[15,-68],[4,-66]], C.berg, d); poly([[2,-54],[15,-57],[11,-40],[2,-40]], C.floeD, d); }
    gem(0, -62, 6.5, 8.5, C.ink); gem(0, -62, 5, 7, casting > .3 ? C.rime : C.frostSky); gem(0, -63, 2, 3, C.rime);
    poly([[-14,-36],[14,-36],[12,-30],[0,-26],[-12,-30]], C.polar); for (const d of [-1, 1]) gem(d * 7, -32, 2, 2, C.floe);
    // the head, a beard of icicles, a crown
    poly([[-11,-98+hv],[11,-98+hv],[13,-86+hv],[8,-75+hv],[-8,-75+hv],[-13,-86+hv]], C.ink);
    poly([[-9,-96+hv],[9,-96+hv],[11,-86+hv],[6,-78+hv],[-6,-78+hv],[-11,-86+hv]], C.berg);
    poly([[-8,-92+hv],[8,-92+hv],[7,-87+hv],[-7,-87+hv]], C.polar); for (const d of [-1, 1]) gem(d * 4, -89.5 + hv, 2, 1.5, casting > .3 ? C.ivory : C.rime);
    poly([[-7,-79+hv],[-4,-66+hv],[-1,-79+hv]], C.rime); poly([[1,-79+hv],[4,-68+hv],[7,-79+hv]], C.floe); poly([[-3,-79+hv],[0,-62+hv],[3,-79+hv]], C.frostHaze);
    for (let i = -1; i <= 1; i++) { poly([[i*6-4,-97+hv],[i*6,-106-(i?0:3)+hv],[i*6+4,-97+hv]], C.ink); poly([[i*6-2.5,-97+hv],[i*6,-104-(i?0:3)+hv],[i*6+2.5,-97+hv]], i ? C.floe : C.rime); }
  },
  // Ouroth: a serpent wound into a ring with its tail in its mouth; the hall shows through the middle of it. A hooded
  // head rides the top of the ring. To cast it lets the tail go, rears and spreads its hood, and a spark hangs in the ring.
  serpent({poly, oval, gem, t, casting, r}) {
    const cy = -42, RX = 34, RY = 34, N = 36, crawl = Math.floor(t * 5), stir = r.sigil ? casting : Math.max(0, 1 - r.volleyIn) * .25;
    const at = i => { const u = i / (N - 1), a = -Math.PI / 2 + (.075 + stir * .07 + u * (.9 - stir * .07)) * TAU; return [Math.cos(a) * RX, cy + Math.sin(a) * RY, 3 + 6.5 * u, a]; };
    for (let i = 0; i < N; i++) { const [x, y, w] = at(i); oval(x, y, w + 1.3, w + 1.3, C.ink); }
    for (let i = 0; i < N; i += 2) { const [x, y, w, a] = at(i); gem(x + Math.cos(a) * (w + 2.5), y + Math.sin(a) * (w + 2.5), 2.2, 2.2, C.ink); gem(x + Math.cos(a) * (w + 2), y + Math.sin(a) * (w + 2), 1.4, 1.4, C.rimlit); }
    for (let i = 0; i < N; i++) { const [x, y, w] = at(i); oval(x, y, w, w, (i + crawl) % 4 < 2 ? C.rimlit : C.null2); }
    for (let i = 0; i < N; i++) {
      const [x, y, w, a] = at(i);
      oval(x - Math.cos(a) * w * .45, y - Math.sin(a) * w * .45, w * .42, w * .42, (i + crawl) % 4 < 2 ? C.null2 : C.slab);
      if ((i + crawl) % 4 === 2) gem(x + Math.cos(a) * w * .4, y + Math.sin(a) * w * .4, 1.3, 1.3, C.magenta);
    }
    if (stir > .05) { gem(0, cy, 4 * stir, 9 * stir, C.magenta); gem(0, cy, 2 * stir, 5 * stir, C.ivory); }
    // the head: a hood seen from the front, horned, slit-eyed
    const hy = -82 - stir * 8 + Math.sin(t * 1.3) * .8, fl = stir * 8;
    for (const d of [-1, 1]) { poly([[5,hy-13],[11,hy-22],[13,hy-10]], C.ink, d); poly([[7,hy-13],[11,hy-20],[11.5,hy-12]], C.rimlit, d); }
    poly([[-5,hy-16],[5,hy-16],[14+fl,hy-9],[18+fl,hy+1],[13+fl*.6,hy+12],[5,hy+17],[-5,hy+17],[-13-fl*.6,hy+12],[-18-fl,hy+1],[-14-fl,hy-9]], C.ink);
    poly([[-4,hy-14],[4,hy-14],[12+fl,hy-8],[16+fl,hy+1],[11+fl*.6,hy+10],[4,hy+15],[-4,hy+15],[-11-fl*.6,hy+10],[-16-fl,hy+1],[-12-fl,hy-8]], C.null2);
    for (const d of [-1, 1]) { poly([[6,hy-6],[13+fl,hy],[9+fl*.6,hy+8],[5,hy+4]], C.orchid, d); poly([[7,hy-4],[11+fl,hy],[8+fl*.6,hy+5]], C.magenta, d); }
    poly([[-6,hy-12],[6,hy-12],[7,hy-1],[4,hy+8],[-4,hy+8],[-7,hy-1]], C.slab); poly([[-3,hy-11],[3,hy-11],[4,hy-5],[-4,hy-5]], C.null1);
    for (const d of [-1, 1]) { gem(d * 3.5, hy - 2.5, 2.2, 2.8, C.ivory); gem(d * 3.5, hy - 2.5, .8, 2.6, stir > .3 ? C.magenta : C.null0); }
    poly([[-4,hy+8],[4,hy+8],[3,hy+12+stir*4],[-3,hy+12+stir*4]], stir > .3 ? C.magenta : C.null0);
    for (const d of [-1, 1]) poly([[2,hy+8],[3.5,hy+8],[2.8,hy+12+stir*2]], C.ivory, d);
  },
  // Morbus: a bloated mound of a thing, widest where it meets the floor. A small skull on a heap of shoulders, a split
  // belly showing ribs, boils that swell and sag, three chimneys of bone leaking gas. To cast it throws both arms wide.
  plague({poly, oval, gem, t, casting, r}) {
    const sag = Math.sin(t * 1.1) * 1.2, lift = r.sigil ? casting : Math.max(0, 1 - r.volleyIn) * .15;
    for (const [x, h, lean] of [[-25, 31, -7], [-10, 23, -2], [23, 35, 8]]) {
      poly([[x-4.5,-56],[x+4.5,-56],[x+lean+3.5,-57-h],[x+lean-3.5,-57-h]], C.ink); poly([[x-3,-56],[x+3,-56],[x+lean+2,-56-h],[x+lean-2,-56-h]], C.boneD);
      poly([[x-3,-56],[x-.5,-56],[x+lean-.3,-56-h],[x+lean-2,-56-h]], C.bone);
      for (let i = 0; i < 2; i++) { const up = ((t * 5 + i * 5 + x) % 10 + 10) % 10; oval(x + lean + Math.sin(t * .9 + x + i) * 2, -60 - h - up * .6, 3.4 - up * .2, 2.2 - up * .1, i ? C.sludge : C.rot2); }
    }
    // arms: they hang down its sides; thrown wide and high to cast
    for (const d of [-1, 1]) {
      const hx = 45 + 8 * lift, hyy = -26 - 48 * lift + sag;
      poly([[24,-58],[38,-50],[hx+6,hyy],[hx-6,hyy]], C.ink, d); poly([[27,-56],[36,-50],[hx+4,hyy],[hx-4,hyy]], C.fleshD, d);
      poly([[hx-8,hyy-2],[hx+8,hyy-2],[hx+8,hyy+10],[hx-8,hyy+10]], C.ink, d); poly([[hx-6,hyy],[hx+6,hyy],[hx+6,hyy+8],[hx-6,hyy+8]], C.flesh, d);
      for (let i = 0; i < 3; i++) poly([[hx-6+i*4.5,hyy+8],[hx-3+i*4.5,hyy+8],[hx-4.5+i*4.5,hyy+14]], C.bone, d);
    }
    // the mound
    poly([[-50,0],[-51,-12],[-46,-30],[-37,-48],[-25,-61],[-10,-68],[10,-68],[25,-61],[37,-48],[46,-30],[51,-12],[50,0]], C.ink);
    poly([[-48,0],[-49,-12],[-44,-29],[-35,-47],[-24,-59],[-10,-66],[10,-66],[24,-59],[35,-47],[44,-29],[49,-12],[48,0]], C.fleshD);
    for (const d of [-1, 1]) { poly([[30,-50],[41,-30],[46,-12],[44,0],[34,0],[36,-20]], C.olive, d); poly([[12,-64],[23,-58],[30,-46],[20,-50]], C.flesh, d); }
    oval(0, -28 + sag, 30, 23, C.flesh); oval(-6, -36 + sag, 16, 11, C.rot2);
    poly([[-3,-47+sag],[3,-47+sag],[8,-28+sag],[3,-9+sag],[-3,-9+sag],[-8,-28+sag]], C.rot0);
    for (let i = 0; i < 4; i++) for (const d of [-1, 1]) poly([[1,-41+i*8+sag],[6-Math.abs(i-1.5),-42+i*8+sag],[6-Math.abs(i-1.5),-40+i*8+sag],[1,-39+i*8+sag]], C.bone, d);
    for (const [bx, by, br, ph] of [[-26,-24,4.5,0],[21,-40,3.5,1.7],[30,-14,5,3.1],[-17,-52,3,4.4],[-36,-9,3.5,5.2],[14,-12,3,2.3]]) {
      const s = br + Math.sin(t * 2 + ph) * .9; oval(bx, by, s + 1, s + 1, C.rot1); oval(bx, by, s, s, C.bile); oval(bx - s * .3, by - s * .3, s * .35, s * .35, C.pus);
    }
    for (let i = 0; i < 4; i++) { const fall = ((t * (5 + i) + i * 3) % 9 + 9) % 9; gem(-33 + i * 22, -8 + fall, 1.2, 2, C.bile); }
    for (let i = -3; i <= 3; i++) oval(i * 14, -2, 8, 3, i % 2 ? C.olive : C.rot1);
    // a collar of rot and the skull that sits in it
    oval(0, -66, 17, 6.5, C.ink); oval(0, -66, 15.5, 5, C.olive); oval(-4, -67, 8, 2.5, C.mire);
    oval(0, -77, 10, 10.5, C.ink); oval(0, -77, 8.5, 9, C.bone); oval(-2, -80, 4.5, 4, C.pus);
    for (const d of [-1, 1]) { oval(d * 3.6, -77, 2.4, 2.8, C.rot0); gem(d * 3.6, -77, 1, 1.2, lift > .3 ? C.ivory : C.bile); }
    gem(0, -73, 1.1, 1.6, C.rot0);
    poly([[-5.5,-70+lift*4],[5.5,-70+lift*4],[4,-65+lift*5],[-4,-65+lift*5]], C.ink); poly([[-4.5,-70+lift*4],[4.5,-70+lift*4],[3,-66.5+lift*5],[-3,-66.5+lift*5]], C.boneD);
    if (lift > .3) poly([[-3,-70.5],[3,-70.5],[2.5,-70+lift*4],[-2.5,-70+lift*4]], C.bile);
  },
};

/** The sovereign itself, standing in its gate. A local 100-unit drawing grid: upright plates keep crisp edges at every viewport size. */
export function drawSovereign(p, r, quiet) {
  const u = clamp((r.entry-.20)/.80), walk = Math.sin(u*Math.PI*4)*(1-u), t = quiet ? 0 : r.time;
  const k = r.height/100 * (.36+.64*u), x0 = (1-u)*13, y0 = -(1-u)*r.height*.36 - Math.abs(walk)*4 + Math.sin(t*1.4)*.8;
  const poly = (pts,col,side=1,dy=0) => p.poly(pts.map(([x,y]) => [x0+side*x*k,y0+(y+dy)*k]),col);
  const oval = (x,y,rx,ry,col) => p.ellipse(x0+x*k,y0+y*k,rx*k,ry*k,col);
  const gem = (x,y,rx,ry,col) => poly([[x,y-ry],[x+rx,y],[x,y+ry],[x-rx,y]],col);
  // casting: arms or wings lift through the spell and settle as it ends
  const casting = r.sigil ? Math.sin(Math.PI*clamp(r.sigil.age/r.sigil.end)) : 0;
  p.fade = clamp(u*4)*r.veil;
  if (r.boss.kind === 'regent') {
    // An articulated brass colossus, with a split mantle, sun-mask and tapered tower crown.
    const raise = r.sigil ? casting*9 : Math.max(0,1-r.volleyIn)*4;
    for (const d of [-1,1]) {
      const stride = d*walk*5;
      poly([[4,-42],[17,-42],[19,-23],[16,-6],[22,-3],[22,0],[6,0],[7,-20]],C.ink,d,stride);
      poly([[8,-30],[17,-32],[14,-9],[9,-6]],C.steel,d,stride);
      poly([[10,-78],[26,-71],[23,-46],[30,-9],[13,-17],[7,-12]],C.wine,d);
      poly([[17,-66],[20,-69],[20,-46],[26,-17],[22,-20]],C.rose,d);
      poly([[8,-75],[19,-83],[27,-84],[32,-74],[26,-64],[17,-67]],C.brass,d);
      poly([[10,-75],[21,-81],[28,-80],[30,-76],[19,-73]],C.gold,d);
      poly([[14,-76],[22,-80],[26,-80],[21,-78]],C.ivory,d);
      poly([[22,-66],[29,-69],[31,-52],[37+raise,-39-raise],[28+raise,-34-raise],[22,-48]],C.slate,d);
      poly([[26,-59],[31,-60],[36+raise,-43-raise],[31+raise,-41-raise]],C.steel,d);
      for(let i=0;i<3;i++) poly([[26+i*3+raise,-41],[29+i*3+raise,-42],[30+i*3+raise,-35],[27+i*3+raise,-32]],C.brass,d,-raise);
      for(let i=0;i<3;i++) gem(d*(17+i*1.5),-44+i*8,1.5,2,C.gold);
    }
    poly([[-17,-71],[-9,-78],[9,-78],[17,-71],[13,-51],[0,-44],[-13,-51]],C.slate);
    for(let i=0;i<4;i++) for (const d of [-1,1]) poly([[1,-72+i*6],[15-i,-76+i*6],[13-i,-70+i*6],[1,-67+i*6]], i%2?C.brass:C.gold,d);
    poly([[-9,-49],[9,-49],[11,-27],[0,-15],[-11,-27]],C.wine); gem(0,-36,5,10,C.gold); gem(0,-36,3,6,C.sea);
    gem(0,-65,6,8,C.ink); gem(0,-65,4,6,C.jade); gem(0,-66,2,3,C.ice);
    poly([[-11,-98],[-5,-89],[0,-100],[5,-89],[11,-98],[9,-79],[0,-72],[-9,-79]],C.brass);
    poly([[-8,-90],[0,-93],[8,-90],[6,-79],[0,-75],[-6,-79]],C.gold);
    poly([[-7,-86],[0,-84],[7,-86],[4,-81],[0,-79],[-4,-81]],C.ink); gem(0,-83,4,2,C.ice);
  } else if (SOVEREIGNS[r.boss.kind]) SOVEREIGNS[r.boss.kind]({poly, oval, gem, t, walk, casting, r});
  else {
    // Swallowtails, ocelli, fur collar, antennae and six jointed legs (not a reskinned rig).
    const flutter = Math.sin(t*2.2)*3+casting*10;
    for(const d of [-1,1]) {
      poly([[3,-64],[26,-85],[47,-98+flutter],[46,-75],[40,-60],[24,-51],[7,-48]],C.ink,d);
      poly([[7,-61],[29,-84],[44,-93+flutter],[40,-73],[33,-62],[20,-54]],C.sea,d);
      poly([[14,-62],[32,-84],[42,-90+flutter],[26,-69]],C.jade,d);
      poly([[7,-50],[28,-60],[41,-60],[33,-44],[25,-40],[30,-18],[20,-30],[12,-43]],C.ink,d);
      poly([[11,-49],[29,-56],[36,-57],[28,-46],[22,-43],[25,-28],[17,-41]],C.wine,d);
      oval(d*31,-72,7,8,C.brass); oval(d*31,-72,5,6,C.ink); oval(d*31,-73,2.5,3,C.coral);
      gem(d*32,-74,1.5,2,C.ivory);
      for(let i=0;i<4;i++) {
        gem(d*(16+i*5),-60-i*4,1.5,2,C.ice);
        gem(d*(16+i*3),-48-i,1,2,C.coral);
      }
      for(let i=0;i<3;i++) {
        const y=-47+i*6, tip=(i===0? -16 : -2) + d*walk*3;
        poly([[3,y],[18+i*2,y-6],[29-i*5,tip],[17+i*2,y-2],[5,y+4]],i%2?C.brass:C.steel,d);
      }
      poly([[2,-70],[6,-83],[17,-92],[12,-83],[8,-82],[4,-70]],C.gold,d);
    }
    oval(0,-45,7,19,C.ink); for(let i=0;i<5;i++) oval(0,-55+i*6,7-i*.65,3,i%2?C.brass:C.jade);
    poly([[-9,-63],[-6,-70],[-2,-69],[0,-74],[4,-69],[8,-70],[10,-63],[4,-55],[0,-58],[-5,-55]],C.ivory);
    oval(0,-68,6,6,C.slate); oval(-3,-68,2,3,C.coral); oval(3,-68,2,3,C.coral);
  }
  p.fade = 1;
}

export function drawRift(p, r, quiet) {
  const h=r.height, t=quiet?0:r.time, a=r.entry, k=r.veil, look=LOOK[r.boss.kind]??LOOK.regent;
  const accent=look.accent, cy=-h*.54;
  const rx=h*(.025+.39*clamp(a*4)), ry=h*.5;
  drawAmbience(p,r,quiet);
  p.fade=k; p.ellipse(0,cy,rx,ry,C.abyss,.83);
  for(let j=0;j<2;j++) {
    let prev=null;
    for(let i=0;i<=72;i++) {
      const b=i*TAU/72, cs=Math.cos(b), sn=Math.sin(b), x=cs*(rx+j*5), y=cy+sn*(ry+j*3);
      if(prev && (!j || i%6!==0)) p.line(prev[0],prev[1],x,y,j?look.rim:look.mote);
      if(j && i%6===0) { const ang=b+t*.19, x1=Math.cos(ang)*(rx+7), y1=cy+Math.sin(ang)*(ry+5); p.poly([[x1,y1-2],[x1+2,y1],[x1,y1+2],[x1-2,y1]],accent); }
      prev=[x,y];
    }
  }
  for(let i=0;i<16;i++) { const b=i*2.4-t*.3, rad=.15+.74*((i/16+t*.09)%1); p.px(Math.cos(b)*rx*rad,cy+Math.sin(b)*ry*rad,look.mote); }
  if(r.phase==='entry') for(let j=0;j<3;j++) {
    const b=t*.8+j*TAU/3;
    for(let i=0;i<18;i++) {
      const u=i/18, v=(i+1)/18;
      p.line(Math.cos(b+u)*rx*(1-u*.6),cy+Math.sin(b+u)*ry*(1-u*.6),Math.cos(b+v)*rx*(1-v*.6),cy+Math.sin(b+v)*ry*(1-v*.6),accent,1-u);
    }
  }
  p.fade=1; drawSovereign(p,r,quiet);
}

// ------------------------------------------------------------------ spells
// the footprint on the floor: an outlined ellipse `rx` wide that fills as the moment comes (fill 0..1)
// (a dark keyline under the coloured ring: it has to read on the bright brass floor and on the dark mere alike)
function mark(p, x, rx, col, fill = 0, y = 1) {
  const ry = Math.max(2, rx * .14), n = Math.max(44, Math.round(rx * 2.4));
  p.ellipse(x, y, rx, ry, C.ink, .3);
  if (fill > 0) p.ellipse(x, y, rx * fill, ry * fill, col, .42);
  for (let i = 0; i < n; i++) { const a = i * TAU / n; p.px(x + Math.cos(a) * rx, y + 1 + Math.sin(a) * ry, C.ink); }
  for (let i = 0; i < n; i++) { const a = i * TAU / n; p.px(x + Math.cos(a) * rx, y + Math.sin(a) * ry, col); }
  for (const d of [-1, 1]) { p.line(x + d * rx + 1, y - 2, x + d * rx + 1, y + 3, C.ink); p.line(x + d * rx, y - 3, x + d * rx, y + 3, col); }
}
const SPELL_ART = {
  // fissures creep out from under the Regent across the whole floor, glowing hotter; then the floor splits and heaves
  quake(p, r, s, t, quiet) {
    const z0 = s.zones[0], u = clamp(s.age / z0.at), reach = (r.half + 6) * (.25 + .75 * u);
    p.rect(-r.half, 0, r.half * 2, 1, C.ink, .35 + .3 * u); p.line(-r.half, -1, r.half, -1, C.coral, .35 + .55 * u);
    for (let i = 0; i < 10; i++) {
      const dir = i % 2 ? 1 : -1, y0 = 2 + (i % 4) * 2.6, len = reach * (.5 + .5 * ((i * 37) % 10) / 10);
      let px = dir * 5, py = y0;
      for (let k = 1; k <= 8; k++) {
        const nx = dir * (5 + len * k / 8), ny = y0 + (((i * 13 + k * 7) % 5) - 2) * 1.1;
        p.line(px, py + 1, nx, ny + 1, C.ink); p.line(px, py, nx, ny, k / 8 < u * .9 ? C.ivory : k / 8 < u * 1.3 ? C.coral : C.shadow);
        px = nx; py = ny;
      }
    }
    if (!quiet) for (let i = 0; i < 12; i++) { const x = ((i * 61 + 9) % (2 * r.half)) - r.half, hop = Math.abs(Math.sin(t * 9 + i)) * 3 * u; p.px(x, -hop, C.ivory); p.px(x, 1 - hop, C.ink); }
    for (const z of s.zones) {
      if (!z.fired) continue;
      const a = s.age - z.at, k = clamp(1 - a / .65), big = z.minor ? .5 : 1;
      if (k <= 0) continue;
      p.rect(-r.half, 1, r.half * 2, 3, C.ink, .9); p.rect(-r.half, 0, r.half * 2, 2, C.ivory, k);
      for (let i = -6; i <= 6; i++) {
        const x = i * (r.half / 6.4) + (i % 2 ? 3 : -2), lift = 9 * big * k * (i % 2 ? 1 : .6);
        p.poly([[x - 11, 3], [x - 6, -lift - 1], [x + 7, -lift * .6 - 1], [x + 11, 3]], C.ink);
        p.poly([[x - 9, 3], [x - 5, -lift], [x + 6, -lift * .6], [x + 9, 3]], i % 2 ? C.column : C.arch); p.line(x - 5, -lift, x + 6, -lift * .6, C.glare);
      }
      const run = a * (r.half + 20) / .55;
      for (const d of [-1, 1]) { p.poly([[d * run, 2], [d * (run - 12), -17 * big * k], [d * (run + 4), -10 * big * k], [d * (run + 11), 2]], C.ivory, .55 + .4 * k); p.line(d * (run - 12), -17 * big * k, d * (run + 11), 2, C.coral); }
      for (let i = 0; i < 9; i++) p.circle(((i * 83 + 20) % (2 * r.half)) - r.half, -5 - a * 34, 2 + 3 * k, C.dust, .5 * k);
    }
  },
  // a rune ring under each mark and a thread of light from the vault; then a column of gold comes down it
  pillars(p, r, s, t, quiet) {
    const top = -r.sky;
    for (const z of s.zones) {
      const u = clamp(s.age / z.at);
      if (!z.fired) {
        mark(p, z.x, z.radius, z.echo ? C.brass : C.gold, u);
        for (let y = top, i = 0; y < 0; y += 4, i++) if ((i + (quiet ? 0 : Math.floor(t * 6))) % 3 === 0 || u > .8) p.px(z.x, y, C.ivory);
        for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + (quiet ? 0 : t * 1.5); p.px(z.x + Math.cos(a) * z.radius * .6, 1 + Math.sin(a) * 2, C.ivory); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .55);
      if (k <= 0) continue;
      const wide = z.radius * (.5 + .5 * k);
      p.poly([[z.x - wide, 1], [z.x - wide * .55, top], [z.x + wide * .55, top], [z.x + wide, 1]], C.gold, .35 + .5 * k);
      p.rect(z.x - wide * .3, top, wide * .6, r.sky + 1, C.ivory, .5 + .5 * k);
      mark(p, z.x, z.radius, C.ivory, 1); p.glow(z.x, -30, 46, C.gold, .5 * k);
    }
  },
  // chevrons on the floor show the way the lance will walk; an aiming ray; then the lance, bay by bay
  prism(p, r, s) {
    const gem = [0, -r.height * .83], dir = Math.sign(s.zones[1].x - s.zones[0].x) || 1;
    for (const z of s.zones) {
      if (z.fired) continue;
      const u = clamp(s.age / z.at);
      p.line(z.x - z.radius, 1, z.x + z.radius, 1, C.gold, .35 + .65 * u);
      p.poly([[z.x - 3 * dir, -4], [z.x + 3 * dir, -1], [z.x - 3 * dir, 2]], u > .85 ? C.ivory : C.brass);
    }
    const next = s.zones.find(z => !z.fired);
    if (next) p.line(gem[0], gem[1], next.x, 0, C.coral, .35 + .4 * clamp(s.age / next.at));
    for (const z of s.zones) {
      if (!z.fired) continue;
      const a = s.age - z.at, k = clamp(1 - a / .32);
      if (k <= 0) continue;
      p.beam(gem[0], gem[1], z.x, 0, 3 + 8 * k, C.gold, .3 + .4 * k); p.beam(gem[0], gem[1], z.x, 0, 1.5 + 4 * k, C.ivory, .6 + .4 * k);
      mark(p, z.x, z.radius, C.ivory, 1); p.glow(z.x, -4, 22, C.gold, .6 * k);
      for (let i = 0; i < 5; i++) p.px(z.x + (i - 2) * 4, -2 - ((i * 7) % 5) - (1 - k) * 8, C.ivory);
    }
  },
  // a band along the floor with ripples running out; then the wave stands up and falls
  tide(p, r, s, t, quiet) {
    for (const z of s.zones) {
      const u = clamp(s.age / z.at), lo = z.inner ?? 0, span = Math.max(8, z.radius - lo);
      for (const d of [-1, 1]) {
        if (!z.fired) {
          p.line(d * lo, 1, d * z.radius, 1, C.jade, .4 + .6 * u); p.line(d * z.radius, -2, d * z.radius, 3, C.jade);
          p.poly([[d * lo, 2], [d * (lo + span * .5), -1 - 3 * u], [d * z.radius, 2]], C.sea, .5);
          for (let i = 0; i < 5; i++) { const x = lo + ((i * 31 + (quiet ? 0 : t * 30)) % span); p.px(d * x, -1 - (i % 2) - 2 * u, C.ice); p.px(d * (x + 1), -1, C.jade); }
          continue;
        }
        const a = s.age - z.at, k = clamp(1 - a / .55);
        if (k <= 0) continue;
        const x0 = d * lo, x1 = d * z.radius, mid = (x0 + x1) / 2, high = 6 + 22 * k;
        p.poly([[x0, 3], [x0 + (mid - x0) * .5, -high * .6 - 1], [mid, -high - 1], [mid + (x1 - mid) * .6, -high * .5 - 1], [x1, 3]], C.ink);
        p.poly([[x0, 2], [x0 + (mid - x0) * .5, -high * .6], [mid, -high], [mid + (x1 - mid) * .6, -high * .5], [x1, 2]], C.sea);
        p.poly([[x0 + (mid - x0) * .5, -high * .6], [mid, -high], [mid + (x1 - mid) * .6, -high * .5], [mid, -high * .62]], C.jade);
        p.line(x0 + (mid - x0) * .5, -high * .6, mid, -high, C.ice); p.line(mid, -high, mid + (x1 - mid) * .6, -high * .5, C.ice);
        for (let i = 0; i < 7; i++) p.px(x0 + (x1 - x0) * (i + .5) / 7, -high * (.45 + .4 * Math.abs(Math.sin(i * 1.9))) - 3, C.ivory);
      }
    }
  },
  // a ring on the floor for every rock; each comes down its own slanting road at its own moment; then fire and a crater
  meteors(p, r, s) {
    const top = -r.sky;
    for (const z of s.zones) {
      const v = clamp(s.age - (z.at - 1)); // 0 until one second before it lands
      if (!z.fired) {
        mark(p, z.x, z.radius, v > 0 ? C.coral : C.wine, clamp(s.age / z.at));
        if (v <= 0) continue;
        const e = v * v, x0 = z.x - (z.dir ?? 1) * r.sky * .5, y0 = top - 8, x = x0 + (z.x - x0) * e, y = y0 + (-3 - y0) * e;
        const tx = x - (z.x - x0) * .17, ty = y - (-3 - y0) * .17;
        p.beam(tx, ty, x, y, 5, C.wine, .7); p.beam((tx + x) / 2, (ty + y) / 2, x, y, 3.4, C.coral); p.beam((tx + 3 * x) / 4, (ty + 3 * y) / 4, x, y, 2, C.gold);
        p.circle(x, y, 4, C.coral); p.circle(x, y, 2.4, C.ivory); p.glow(x, y, 16, C.coral, .55);
        p.ellipse(z.x, 2, z.radius * .55 * v, 1.6, C.ink, .55);
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .45), ember = clamp(1 - a / 1.2);
      if (ember > 0) { p.ellipse(z.x, 2, z.radius * .8, 2.6, C.wine, .8 * ember); p.ellipse(z.x, 2, z.radius * .42, 1.6, C.coral, .8 * ember); }
      if (k > 0) {
        p.circle(z.x, -6, z.radius * (1.05 - .5 * k), C.coral, .8 * k); p.circle(z.x, -6, z.radius * .6 * (1 - k * .3), C.gold, .9 * k); p.circle(z.x, -6, z.radius * .28, C.ivory, k);
        p.glow(z.x, -6, z.radius * 2.2, C.coral, .6 * k);
      }
    }
  },
  // a dark star gathers over each flank, drawing motes in over the ring it will fill; then it bursts
  nova(p, r, s, t, quiet) {
    const oy = -34;
    for (const z of s.zones) {
      const u = clamp(s.age / z.at);
      if (!z.fired) {
        mark(p, z.x, z.radius, C.violet, u);
        p.line(0, -r.height * .5, z.x, oy, C.plum, .45);
        const rr = 3 + 7 * u;
        p.circle(z.x, oy, rr + 2, C.violet, .65); p.circle(z.x, oy, rr, C.ink); p.circle(z.x - rr * .3, oy - rr * .3, Math.max(1, rr * .25), C.ice);
        for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + (quiet ? 0 : t * 2), d = z.radius * .9 * (1 - ((u * 2 + i / 8) % 1)); p.px(z.x + Math.cos(a) * d, oy + Math.sin(a) * d * .6, C.jade); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .5);
      if (k <= 0) continue;
      const R = z.radius * (1 - k * .6);
      p.ring(z.x, oy + 12, R, 3 + 6 * k, C.violet, .45 + .45 * k); p.circle(z.x, oy + 12, R * .55, C.ink, .85 * k); p.ring(z.x, oy + 12, R * .62, 2, C.ice, k);
      mark(p, z.x, z.radius, C.ice, 1); p.glow(z.x, oy + 12, z.radius * 1.6, C.violet, .5 * k);
    }
  },
  // ---- the Frost Titan
  // a flank whitens under a cone of cold drawn from the titan's mouth; then the breath itself, and rime standing where it passed
  breath(p, r, s, t, quiet) {
    const mx = 0, my = -r.height * .84;
    for (const z of s.zones) {
      const x0 = z.x - z.radius, x1 = z.x + z.radius, u = clamp(s.age / z.at), n = Math.max(4, Math.round(z.radius / 6));
      if (!z.fired) {
        p.rect(x0, 0, x1 - x0, 2, C.ink, .4); p.line(x0, 0, x1, 0, C.frostHaze, .45 + .55 * u);
        for (const x of [x0, x1]) { p.line(x + 1, -3, x + 1, 3, C.ink); p.line(x, -4, x, 3, C.rime); p.line(mx, my, x, 0, C.frostHaze, .25 + .4 * u); }
        for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * (x1 - x0) / n, h = 1 + 5 * u * (i % 2 ? 1 : .6); p.line(x + 1, 1, x + 1, 1 - h, C.ink); p.line(x, 0, x, -h, i % 2 ? C.rime : C.floe); }
        if (!quiet) for (let i = 0; i < 8; i++) { const v = (i / 8 + t * .7) % 1, tx = x0 + (x1 - x0) * ((i * 5) % 8) / 7; p.px(mx + (tx - mx) * v, my * (1 - v), C.rime); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .6);
      if (k <= 0) continue;
      p.poly([[mx - 3, my], [mx + 3, my], [x1, 1], [x0, 1]], C.frostHaze, .3 + .45 * k);
      p.poly([[mx, my], [z.x + z.radius * .55, 1], [z.x - z.radius * .55, 1]], C.rime, .35 + .5 * k);
      p.rect(x0, 0, x1 - x0, 2, C.ink, .8); p.rect(x0, -1, x1 - x0, 2, C.rime, k);
      for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * (x1 - x0) / n, h = (4 + ((i * 7) % 5) * 2.2) * (.4 + .6 * k); p.poly([[x - 3, 2], [x, -h - 1], [x + 3, 2]], C.ink); p.poly([[x - 2, 2], [x, -h], [x + 2, 2]], i % 2 ? C.rime : C.floe); }
      p.glow(z.x, -8, z.radius * 1.2, C.frostHaze, .5 * k);
    }
  },
  // icicles grow on the vault over every bay, the outermost soonest; each row lets go in its turn and stands in the floor
  icefall(p, r, s) {
    const top = -r.sky;
    for (const z of s.zones) {
      const u = clamp(s.age / z.at);
      if (!z.fired) {
        mark(p, z.x, z.radius, u > .8 ? C.rime : C.berg, u);
        for (let i = -1; i <= 1; i++) { const x = z.x + i * z.radius * .6, len = (5 + 10 * u) * (i ? 1 : 1.35); p.poly([[x - 3, top], [x + 3, top], [x, top + len + 1]], C.ink); p.poly([[x - 2, top], [x + 2, top], [x, top + len]], i ? C.floe : C.rime); p.px(x, -5 - 3 * (i + 1), u > .6 ? C.rime : C.berg); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .5);
      if (k <= 0) continue;
      for (let i = -1; i <= 1; i++) {
        const x = z.x + i * z.radius * .6;
        p.line(x, top, x, -2, C.frostHaze, .6 * k);
        p.poly([[x - 4, 2], [x, -14 * k - 4], [x + 4, 2]], C.ink); p.poly([[x - 3, 2], [x, -14 * k - 3], [x + 3, 2]], i ? C.floe : C.rime);
        for (const d of [-1, 1]) p.px(x + d * (3 + (1 - k) * 9), -3 - k * 8, C.rime);
      }
      mark(p, z.x, z.radius, C.rime, 1); p.glow(z.x, -5, z.radius * 1.5, C.frostHaze, .5 * k);
    }
  },
  // the floor cracks under each mark and a blade of the glacier comes up through it; then, in the same place, again
  glacier(p, r, s) {
    for (const z of s.zones) {
      const u = clamp(s.age / z.at);
      if (!z.fired) {
        // one mark stands for the heave that is coming next there; the one after is warned of when that has come
        if (s.zones.some(o => o !== z && !o.fired && o.x === z.x && o.at < z.at)) continue;
        mark(p, z.x, z.radius, z.minor ? C.berg : C.floe, u);
        for (let i = 0; i < 5; i++) { const x = z.x + (i - 2) * z.radius * .36, bend = i % 2 ? 2 : -2, len = 1 + 2 * u; p.line(x, 2, x + bend, 2 + len, C.ink); p.line(x, 1, x + bend, 1 + len, u > .7 ? C.rime : C.crack); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .55), big = z.minor ? .65 : 1;
      if (k <= 0) continue;
      const h = (8 + 26 * k) * big, wd = z.radius * .5;
      for (const d of [-1, 1]) { p.poly([[z.x + d * wd * .4, 2], [z.x + d * z.radius * .8, -h * .5 - 1], [z.x + d * (z.radius + 1), 2]], C.ink); p.poly([[z.x + d * wd * .6, 2], [z.x + d * z.radius * .8, -h * .5], [z.x + d * z.radius, 2]], C.floeD); }
      p.poly([[z.x - wd - 1, 2], [z.x - 2, -h - 2], [z.x + wd + 1, 2]], C.ink);
      p.poly([[z.x - wd, 2], [z.x - 2, -h], [z.x + wd, 2]], C.berg); p.poly([[z.x - wd * .3, 2], [z.x - 2, -h], [z.x + wd * .2, 2]], C.rime);
      mark(p, z.x, z.radius, C.rime, 1); p.glow(z.x, -h * .5, z.radius * 1.6, C.frostHaze, .45 * k);
    }
  },
  // ---- the Void Serpent
  // the rim of the hall is marked off, and slides toward the gate; it falls away. The heart is marked all the while, and follows
  collapse(p, r, s, t, quiet) {
    for (const z of s.zones) {
      const lo = z.inner ?? 0, u = clamp(s.age / z.at), rim = z.inner !== undefined, span = Math.max(8, z.radius - lo);
      if (!z.fired) {
        for (const d of [-1, 1]) {
          p.rect(Math.min(d * lo, d * z.radius), 1, span, 1, C.ink, .45); p.line(d * lo, 0, d * z.radius, 0, rim ? C.magenta : C.orchid, .4 + .6 * u);
          p.line(d * z.radius + (rim ? 0 : d), -3, d * z.radius + (rim ? 0 : d), 3, C.ink); p.line(d * z.radius, -4, d * z.radius, 3, rim ? C.magenta : C.orchid);
          // chevrons that point the way it will drag whoever it catches: toward the gate
          const n = Math.max(2, Math.round(span / 16));
          for (let i = 0; i < n; i++) { const x = d * (lo + ((i + .5) / n * span + (quiet ? 0 : (1 - (t * .8) % 1) * span / n)) % span); p.poly([[x + 3 * d, -4], [x - 3 * d, -1], [x + 3 * d, 2]], u > .85 ? C.ivory : rim ? C.rimlit : C.null2); }
        }
        if (!rim) { p.ring(0, -14, 3 + 5 * u, 1, C.orchid); p.px(0, -14, C.ivory); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .6);
      if (k <= 0) continue;
      if (rim) for (const d of [-1, 1]) {
        p.rect(Math.min(d * lo, d * z.radius), 0, span, 3, C.null0, .5 + .5 * k);
        for (let i = 0; i < 5; i++) { const x = d * (lo + (i + .5) * span / 5), fall = (1 - k) * (8 + (i % 3) * 5), tilt = (i % 2 ? 2 : -2) * (1 - k); p.poly([[x - 6, 1 + fall + tilt], [x + 6, 1 + fall - tilt], [x + 5, 5 + fall - tilt], [x - 5, 5 + fall + tilt]], C.slab, k); p.line(x - 6, 1 + fall + tilt, x + 6, 1 + fall - tilt, C.rimlit, k); p.px(x, -3 - (1 - k) * 14, C.magenta); }
        p.line(d * lo, -1, d * z.radius, -1, C.magenta, k);
      } else {
        const R = z.radius * (.25 + .75 * k);
        p.ellipse(0, 1, z.radius, 3, C.null0, .5 + .5 * k); p.circle(0, -16, R * .5 + 2, C.null0, .9); p.ring(0, -16, R * .5 + 4, 2, C.magenta, .5 + .5 * k); p.ring(0, -16, R + 3, 1, C.orchid, k);
        for (let i = 0; i < 10; i++) { const b = i * TAU / 10 + a * 6; p.px(Math.cos(b) * R * 1.1, -16 + Math.sin(b) * R * .5, C.ivory); }
        mark(p, 0, z.radius, C.ivory, 1); p.glow(0, -16, z.radius * 1.4, C.orchid, .5 * k);
      }
    }
  },
  // six bays; over every other one a pair of fangs comes down out of the dark, and then over the bays between
  fangs(p, r, s) {
    const top = -r.sky, first = s.zones[0].at;
    for (const z of s.zones) {
      const u = clamp(s.age / z.at), late = z.at > first + .01;
      if (!z.fired) {
        p.rect(z.x - z.radius + 1, 1, z.radius * 2 - 2, 1, C.ink, .45); p.line(z.x - z.radius + 2, 0, z.x + z.radius - 2, 0, late ? C.rimlit : C.magenta, .4 + .6 * u);
        for (const d of [-1, 1]) { p.line(z.x + d * (z.radius - 2), -2, z.x + d * (z.radius - 2), 2, late ? C.rimlit : C.magenta); }
        const drop = (late ? 6 : 10) + 18 * u * u;
        for (const d of [-1, 1]) { const x = z.x + d * z.radius * .42; p.poly([[x - 4, top], [x + 4, top], [x - d, top + drop + 1]], C.ink); p.poly([[x - 3, top], [x + 3, top], [x - d, top + drop]], late ? C.orchid : C.ivory); p.px(x - d, -6, late ? C.rimlit : C.ivory); }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .4);
      if (k <= 0) continue;
      for (const d of [-1, 1]) {
        const x = z.x + d * z.radius * .42;
        p.poly([[x - 5, top], [x + 5, top], [x - d * 2, 2]], C.ink, .5 + .5 * k); p.poly([[x - 4, top], [x + 4, top], [x - d * 2, 1]], C.ivory, .45 + .55 * k); p.line(x + d * 3, top, x - d * 2, 1, C.orchid, k);
      }
      mark(p, z.x, z.radius, C.ivory, 1); p.glow(z.x, -6, z.radius * 1.5, C.magenta, .5 * k);
      for (let i = 0; i < 4; i++) p.px(z.x + (i - 1.5) * 5, -2 - (1 - k) * 10 - (i % 2) * 2, C.magenta);
    }
  },
  // an eye opens over each ally and follows them, its mark creeping along the floor; the pupil narrows; then it lashes down
  gaze(p, r, s, t, quiet) {
    const ey = -Math.min(r.height * .6, 64);
    for (const z of s.zones) {
      const u = clamp(s.age / z.at), locked = s.age >= z.at - LOCK;
      if (!z.fired) {
        mark(p, z.x, z.radius, locked ? C.ivory : C.orchid, u);
        const ry = 1 + 4.5 * clamp(u * 2.2);
        p.ellipse(z.x, ey, 10.5, ry + 1.5, C.ink); p.ellipse(z.x, ey, 9, ry, locked ? C.ivory : C.orchid);
        p.ellipse(z.x, ey, locked ? 1.3 : 3.2, Math.max(1, ry - 1), C.null0); p.px(z.x, ey, C.magenta);
        for (let y = ey + ry + 3, i = 0; y < -1; y += 4, i++) if (locked || (i + (quiet ? 0 : Math.floor(t * 5))) % 2 === 0) p.px(z.x, y, locked ? C.ivory : C.magenta);
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .45);
      if (k <= 0) continue;
      p.beam(z.x, ey, z.x, 0, 4 + 8 * k, C.orchid, .35 + .45 * k); p.beam(z.x, ey, z.x, 0, 1.5 + 4 * k, C.ivory, .6 + .4 * k);
      p.ellipse(z.x, ey, 10.5, 6.5, C.ink); p.ellipse(z.x, ey, 9, 5, C.magenta); p.ellipse(z.x, ey, 1.5, 4, C.ivory);
      mark(p, z.x, z.radius, C.ivory, 1); p.ring(z.x, -3, z.radius * (1 - k * .5), 2, C.magenta, k); p.glow(z.x, -6, z.radius * 1.8, C.orchid, .55 * k);
    }
  },
  // ---- the Plague Colossus
  // a cloud gathers over each flank and stays: every time it thickens, whoever is still inside it breathes it
  miasma(p, r, s, t, quiet) {
    const last = Math.max(...s.zones.map(z => z.at)), stay = clamp((last + .6 - s.age) / .5);
    for (const z of s.zones) {
      if (z.tick) continue;
      const u = clamp(s.age / z.at), thick = z.fired ? .75 * stay : .2 + .45 * u;
      if (stay > 0) mark(p, z.x, z.radius, z.fired ? C.pus : C.bile, z.fired ? 1 : u);
      for (let i = 0; i < 9; i++) {
        const dx = (((i * 5) % 9) - 4) / 4 * z.radius * .8 + (quiet ? 0 : Math.sin(t * .9 + i * 1.7) * 3), y = -5 - (i % 4) * 6 - (quiet ? 0 : Math.sin(t * .6 + i) * 1.5);
        p.ellipse(z.x + dx, y, 6 + (i % 3) * 2, 3 + (i % 2), i % 3 ? C.sludge : i % 2 ? C.rot1 : C.mire, thick);
      }
      for (const o of s.zones) {
        if (!o.fired || o.x !== z.x) continue;
        const k = clamp(1 - (s.age - o.at) / .4);
        if (k <= 0) continue;
        p.ring(z.x, -10, z.radius * (1 - k * .45), 2, C.bile, k); p.glow(z.x, -10, z.radius * 1.5, C.bile, .4 * k);
        for (let i = 0; i < 5; i++) p.px(z.x + (i - 2) * z.radius * .35, -18 - (1 - k) * 8 - (i % 2) * 3, C.pus);
      }
    }
  },
  // a mound swells under each ally; and whichever of its own the colossus has chosen swells where it walks. Then they go off
  burst(p, r, s, t, quiet) {
    for (const z of s.zones) {
      if (z.dud) continue;
      const u = clamp(s.age / z.at), hy = z.host ? z.host.cls.cy : -6;
      if (!z.fired) {
        mark(p, z.x, z.radius, z.host ? C.pus : C.bile, u);
        if (z.host) {
          const rr = 9 + 5 * u + (quiet ? 0 : Math.sin(t * 12) * u);
          p.ring(z.x, hy, rr + 1, 2, C.ink, .6); p.ring(z.x, hy, rr, 1, u > .75 ? C.ivory : C.bile);
          for (let i = 0; i < 4; i++) { const b = i * TAU / 4 + u * 3; p.px(z.x + Math.cos(b) * rr, hy + Math.sin(b) * rr, C.pus); }
        } else {
          const h = 2 + 9 * u, wd = z.radius * (.35 + .3 * u);
          p.poly([[z.x - wd - 1, 2], [z.x - wd * .6, -h * .7 - 1], [z.x, -h - 1], [z.x + wd * .6, -h * .7 - 1], [z.x + wd + 1, 2]], C.ink);
          p.poly([[z.x - wd, 2], [z.x - wd * .6, -h * .7], [z.x, -h], [z.x + wd * .6, -h * .7], [z.x + wd, 2]], C.fleshD);
          p.circle(z.x - wd * .3, -h * .5, 1 + 1.5 * u, C.bile); p.circle(z.x + wd * .35, -h * .35, 1 + u, C.pus);
        }
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .5);
      if (k <= 0) continue;
      const R = z.radius * (1.05 - .55 * k);
      p.circle(z.x, hy, R, C.rot1, .75 * k); p.circle(z.x, hy, R * .62, C.bile, .9 * k); p.circle(z.x, hy, R * .3, C.pus, k);
      for (let i = 0; i < 8; i++) { const b = i * TAU / 8 + .4, d = z.radius * (1.1 - k * .7); p.circle(z.x + Math.cos(b) * d, hy + Math.sin(b) * d * .6 - 2, 1.5, i % 2 ? C.bile : C.pus, k); }
      mark(p, z.x, z.radius, C.pus, 1); p.glow(z.x, hy, z.radius * 1.8, C.bile, .5 * k);
    }
  },
  // chevrons run out from the dais along the flank about to be soaked; then the stream, bay by bay; then the head turns
  spew(p, r, s) {
    const mx = 0, my = -r.height * .78;
    for (const z of s.zones) {
      const u = clamp(s.age / z.at), d = z.dir ?? 1;
      if (!z.fired) {
        p.rect(z.x - z.radius + 1, 1, z.radius * 2 - 2, 1, C.ink, .45); p.line(z.x - z.radius + 2, 0, z.x + z.radius - 2, 0, C.bile, .4 + .6 * u);
        p.poly([[z.x - 4 * d, -5], [z.x + 4 * d, -1], [z.x - 4 * d, 3]], C.ink); p.poly([[z.x - 3 * d, -4], [z.x + 3 * d, -1], [z.x - 3 * d, 2]], u > .85 ? C.pus : C.sludge);
        continue;
      }
      const a = s.age - z.at, k = clamp(1 - a / .35), wet = clamp(1 - a / 1.1);
      if (wet > 0) { p.ellipse(z.x, 2, z.radius * .9, 2.4, C.rot1, .8 * wet); p.ellipse(z.x, 2, z.radius * .5, 1.4, C.bile, .8 * wet); }
      if (k <= 0) continue;
      p.beam(mx, my, z.x, 0, 3 + 7 * k, C.sludge, .4 + .4 * k); p.beam(mx, my, z.x, 0, 1.5 + 3.5 * k, C.bile, .6 + .4 * k);
      for (let i = 0; i < 6; i++) p.circle(z.x + (i - 2.5) * z.radius * .3, -2 - k * (5 + (i * 3) % 5), 1.5, i % 2 ? C.pus : C.bile, k);
      mark(p, z.x, z.radius, C.pus, 1); p.glow(z.x, -4, z.radius * 1.4, C.bile, .5 * k);
    }
    const next = s.zones.find(z => !z.fired);
    if (next) p.line(mx, my, next.x, 0, C.bile, .3 + .4 * clamp(s.age / next.at));
  },
};

// ------------------------------------------------------------------ the summoned
// Each is drawn round (x, y) facing f (1 right, -1 left); w: 0..1 through its wind-up; t: seconds (0 when quiet).
// A minion is painted into a small scratch picture and set down with a dark keyline round its silhouette, so that a
// brass construct reads against the brass floor and a moth against the night. MINION_FAR draws what does not fit in
// the scratch picture (a spider's thread, a ring of light, the streaks behind a charge) straight onto the scene.
const MINION_ART = {
  // an ivory rider on one wheel behind a long couched lance
  sunlance(p, m, x, y, f, w, t) {
    const lean = -2 * w * f;
    p.circle(x + lean, y + 8, 4, C.brass); p.circle(x + lean, y + 8, 2, C.ink); p.px(x + lean + Math.round(Math.cos(t * 9) * 2), y + 8 + Math.round(Math.sin(t * 9) * 2), C.gold);
    p.poly([[x + lean - 4 * f, y - 4], [x + lean + 3 * f, y - 6], [x + lean + 6 * f, y - 1], [x + lean + 3 * f, y + 5], [x + lean - 4 * f, y + 4]], C.ivory);
    p.line(x + lean - 3 * f, y, x + lean + 4 * f, y - 1, C.gold);
    p.circle(x + lean + 2 * f, y - 9, 3, C.gold); p.line(x + lean + 1 * f, y - 9, x + lean + 4 * f, y - 9, C.ink);
    p.line(x + lean - 7 * f, y - 2, x + lean + (15 + 4 * w) * f, y - 3, w > 0 ? C.coral : C.steel);
    p.poly([[x + lean + (15 + 4 * w) * f, y - 5], [x + lean + (20 + 4 * w) * f, y - 3], [x + lean + (15 + 4 * w) * f, y - 1]], w > 0 ? C.ivory : C.ice);
    p.poly([[x + lean - 7 * f, y - 2], [x + lean - 12 * f, y - 6], [x + lean - 11 * f, y + 1]], C.rose);
  },
  // a ringed steel planet with one lens
  drone(p, m, x, y, f, w) {
    p.ellipse(x, y, 10, 2.6, C.brass); p.circle(x, y - 1, 5, C.steel); p.circle(x - 1.5, y - 2.5, 1.6, C.ice);
    p.line(x - 10, y, x - 4, y + 1, C.gold); p.line(x + 4, y + 1, x + 10, y, C.gold);
    p.circle(x + 3 * f, y, 2.2 + w, w > 0 ? C.coral : C.ink); p.px(x + 3 * f, y, w > 0 ? C.ivory : C.coral);
    p.line(x, y - 6, x, y - 9, C.brass); p.px(x, y - 10, w > 0 ? C.ivory : C.gold);
  },
  // a squat geared automaton behind a tower shield, with a mace
  warden(p, m, x, y, f, w) {
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + .3; p.rect(x + Math.cos(a) * 8 - 1.5, y + Math.sin(a) * 8 - 1.5, 3, 3, C.brass); }
    p.circle(x, y, 7, C.slate); p.circle(x, y, 4, C.steel); p.circle(x, y, 1.6, C.gold);
    p.rect(x - 5, y + 8, 3, 5, C.ink); p.rect(x + 2, y + 8, 3, 5, C.ink);
    p.rect(x - 3, y - 13, 6, 5, C.wine); p.line(x - 2, y - 11, x + 2, y - 11, C.ivory);
    p.rect(x + (f > 0 ? 6 : -10), y - 9, 4, 17, C.steel); p.rect(x + (f > 0 ? 7 : -9), y - 2, 2, 3, C.gold);
    const hx = x - 5 * f + 9 * f * w, hy = y - 8 - 9 * w;
    p.line(x - 4 * f, y - 2, hx, hy, C.ivory); p.circle(hx, hy, 3, w > 0 ? C.coral : C.gold);
  },
  // a bell hung in the air, its mouth alight; it swings before it tolls
  censer(p, m, x, y, f, w, t) {
    x += Math.sin(t * 14) * 2 * w;
    p.line(x - 3, y - 7, x, y - 15, C.brass); p.line(x + 3, y - 7, x, y - 15, C.brass); p.circle(x, y - 16, 1.5, C.gold);
    p.poly([[x - 7, y + 5], [x - 5, y - 4], [x, y - 8], [x + 5, y - 4], [x + 7, y + 5]], C.rose);
    p.line(x - 5, y - 1, x + 5, y - 1, C.gold); p.line(x - 3, y - 5, x + 3, y - 5, C.gold); p.ellipse(x, y + 5, 7, 2, C.ink);
    p.circle(x, y + 6, 2 + w * 1.5, w > 0 ? C.ivory : C.coral);
  },
  // a small moth of its mother's colours
  mothling(p, m, x, y, f, w, t) {
    const flap = w > 0 ? 7 : Math.sin(t * 16 + m.x) * 5;
    for (const d of [-1, 1]) {
      p.poly([[x + d, y - 2], [x + d * 9, y - 3 - flap], [x + d * 10, y + 2 - flap * .4], [x + d * 4, y + 3]], C.sea);
      p.poly([[x + d * 3, y - 1], [x + d * 8, y - 2 - flap * .8], [x + d * 6, y + 1]], C.jade);
      p.px(x + d * 7, y - 1 - Math.round(flap * .6), w > 0 ? C.ivory : C.coral);
      p.line(x + d, y - 4, x + d * 3, y - 8, C.gold);
    }
    p.ellipse(x, y, 2, 4.5, C.ivory); p.px(x - 1, y - 3, C.coral); p.px(x + 1, y - 3, C.coral);
  },
  // a fat starred grub with a round toothed mouth; it rears before it bites
  leech(p, m, x, y, f, w, t) {
    const crawl = Math.sin(t * 6 + m.x * .3);
    for (let i = 3; i >= 0; i--) {
      const sx = x - f * i * 5, sy = y + 3 - (i === 0 ? 7 * w : 0) + (i % 2 ? crawl : -crawl) * .8;
      p.circle(sx, sy, 5 - i * .7, i % 2 ? C.rose : C.wine); p.px(sx, sy - 2, C.ice);
    }
    const hx = x + f * 3, hy = y + 2 - 7 * w;
    p.circle(hx, hy, 3, C.ink); p.px(hx - 1, hy - 1, C.ivory); p.px(hx + 1, hy - 1, C.ivory); p.px(hx, hy + 2, C.ivory);
    if (w > 0) p.px(hx + f * 2, hy, C.coral);
  },
  // a spider let down on a thread, spinning a glob beneath it
  weaver(p, m, x, y, f, w) {
    for (const d of [-1, 1]) for (let i = 0; i < 3; i++) { const kx = x + d * (6 + i * 2), ky = y - 4 + i * 3; p.line(x + d * 2, y - 2 + i, kx, ky - 3, C.silk); p.line(kx, ky - 3, kx + d * 2, ky + 4, C.silk); }
    p.circle(x, y + 1, 5, C.plum); p.circle(x, y - 5, 3, C.wine); p.px(x - 1, y - 6, C.coral); p.px(x + 1, y - 6, C.coral);
    p.poly([[x - 2, y - 1], [x + 2, y - 1], [x, y + 1], [x + 2, y + 3], [x - 2, y + 3], [x, y + 1]], C.jade);
    if (w > 0) { p.circle(x, y + 8, 1 + 2.5 * w, C.jade); p.px(x, y + 8, C.ice); }
  },
  // a walking puffball; it swells before it breathes out
  puff(p, m, x, y, f, w) {
    const k = 1 + .35 * w;
    p.rect(x - 2, y + 2, 4, 6, C.silk); p.px(x - 3, y + 8, C.ink); p.px(x + 2, y + 8, C.ink);
    p.poly([[x - 9 * k, y + 2], [x - 6 * k, y - 5 * k], [x, y - 8 * k], [x + 6 * k, y - 5 * k], [x + 9 * k, y + 2]], C.haze);
    p.line(x - 9 * k, y + 2, x + 9 * k, y + 2, C.jade);
    for (let i = 0; i < 4; i++) p.circle(x - 5 * k + i * 3.4 * k, y - 2 - (i % 2) * 3 * k, 1.2, w > 0 ? C.ivory : C.ice);
    p.px(x - 2, y + 4, C.ink); p.px(x + 1, y + 4, C.ink);
  },
  // ---- the Frost Titan's
  // a lean wolf of rime, hackles up; it sinks back on its haunches before it springs
  rimewolf(p, m, x, y, f, w, t) {
    const X = x - 3 * w * f, Y = y + 2 * w, run = w > 0 ? 0 : Math.sin(t * 11 + m.x * .4) * 1.5;
    p.poly([[X - 7 * f, Y - 1], [X - 13 * f, Y - 5 - 2 * w], [X - 8 * f, Y + 2]], C.floe);
    for (const i of [-1, 1]) { p.line(X + i * 5, Y + 3, X + i * 5 + i * run, y + 8, C.bergS); p.line(X + i * 3, Y + 3, X + i * 3 - i * run, y + 8, C.berg); }
    p.ellipse(X, Y + 1, 8, 4, C.bergD); p.ellipse(X - f, Y, 6, 2.5, C.berg);
    for (let i = 0; i < 3; i++) p.poly([[X + (i * 3 - 4) * f, Y - 2], [X + (i * 3 - 3) * f, Y - 6 - 2 * w], [X + (i * 3 - 2) * f, Y - 2]], C.rime);
    p.poly([[X + 5 * f, Y - 4], [X + 12 * f, Y - 2], [X + 13 * f, Y + 1], [X + 7 * f, Y + 3]], C.berg);
    p.poly([[X + 6 * f, Y - 4], [X + 7 * f, Y - 9], [X + 9 * f, Y - 4]], C.rime);
    p.px(X + 10 * f, Y - 2, w > 0 ? C.ivory : C.polar); p.line(X + 10 * f, Y + 1, X + 13 * f, Y + 1 + (w > 0 ? 1 : 0), w > 0 ? C.rime : C.polar);
  },
  // a tall splinter of ice hung in the air, two lesser ones circling it; its heart whitens as it takes aim
  sentinel(p, m, x, y, f, w, t) {
    p.poly([[x, y - 12], [x + 5, y - 2], [x, y + 11], [x - 5, y - 2]], C.bergD); p.poly([[x, y - 12], [x + 5, y - 2], [x, y - 1]], C.berg); p.poly([[x, y - 10], [x - 3, y - 2], [x, y]], C.rime);
    p.circle(x + f, y - 1, 1.5 + w, w > 0 ? C.ivory : C.frostSky);
    for (const i of [0, 1]) { const a = t * 2.4 + i * Math.PI + .6, sx = x + Math.cos(a) * 10, sy = y + 3 + Math.sin(a) * 3; p.poly([[sx, sy - 4], [sx + 2, sy], [sx, sy + 4], [sx - 2, sy]], i ? C.floe : C.rime); }
    if (w > 0) p.line(x + 3 * f, y - 1, x + (6 + 3 * w) * f, y - 1, C.rime);
  },
  // a hunched ogre of packed ice with one great fist, which it hauls up over its head
  brute(p, m, x, y, f, w) {
    p.rect(x - 6, y + 7, 4, 6, C.bergS); p.rect(x + 2, y + 7, 4, 6, C.bergS);
    p.poly([[x - 9, y + 8], [x - 10, y - 3], [x - 5, y - 9], [x + 5, y - 9], [x + 10, y - 3], [x + 9, y + 8]], C.bergD); p.poly([[x - 6, y + 5], [x - 7, y - 3], [x - 3, y - 7], [x + 3, y - 7], [x + 2, y + 5]], C.berg);
    for (const i of [-1, 1]) p.poly([[x + i * 7 - 2, y - 7], [x + i * 8, y - 13], [x + i * 7 + 2, y - 7]], C.rime);
    p.rect(x - 3 + f, y - 14, 6, 6, C.floe); p.line(x - 2 + f, y - 12, x + 2 + f, y - 12, C.polar); p.px(x + 3 * f, y - 12, w > 0 ? C.ivory : C.rime); p.line(x - 1 + f, y - 9, x + 1 + f, y - 9, C.polar);
    const hx = x + (9 - 3 * w) * f, hy = y + 3 - 16 * w;
    p.line(x + 7 * f, y - 5, hx, hy, C.bergS); p.circle(hx, hy, 4, w > 0 ? C.rime : C.floeD); p.px(hx - 1, hy - 1, C.ivory);
    p.line(x - 8 * f, y - 4, x - 10 * f, y + 4, C.bergS); p.circle(x - 10 * f, y + 5, 2.5, C.floeD);
  },
  // a knot of snow turning on itself, flakes strung out round it; it draws them in before it lets go
  snowwisp(p, m, x, y, f, w, t) {
    const R = 5 + 1.5 * w, d = 11 - 4 * w;
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t * 3 + .3; p.px(x + Math.cos(a) * d, y + Math.sin(a) * d * .7, C.rime); p.px(x + Math.cos(a + .35) * (d - 2), y + Math.sin(a + .35) * (d - 2) * .7, C.frostHaze); }
    p.poly([[x - 3, y + R - 1], [x + Math.sin(t * 4) * 2, y + R + 6], [x + 3, y + R - 1]], C.floe);
    p.circle(x, y, R, C.frostHaze); p.circle(x - 1, y - 1, R - 2, C.rime);
    p.px(x - 2, y - 1, C.polar); p.px(x + 2, y - 1, C.polar); if (w > 0) p.line(x - 1, y + 2, x + 1, y + 2, C.polar);
  },
  // ---- the Void Serpent's
  // a blot of the dark on four thin legs, mostly mouth; the mouth opens before it feeds
  voidling(p, m, x, y, f, w, t) {
    const step = Math.sin(t * 9 + m.x * .4) * 1.5, Y = y - 2 * w;
    for (const i of [-1, 1]) { p.line(x + i * 3, y + 2, x + i * 7 + step * i, y + 8, C.rimlit); p.line(x + i, y + 3, x + i * 3 - step * i, y + 8, C.null2); }
    for (const i of [-1, 1]) p.poly([[x + i * 3, Y - 6], [x + i * 5, Y - 11], [x + i, Y - 7]], C.rimlit);
    p.circle(x, Y - 1, 6, C.null1); p.circle(x - 1, Y - 2, 4, C.null2);
    p.circle(x + 2 * f, Y - 3, 2.2, C.ivory); p.px(x + 3 * f, Y - 3, C.magenta);
    if (w > 0) { p.poly([[x + f, Y + 1], [x + 7 * f, Y - 1], [x + 6 * f, Y + 4]], C.magenta); p.px(x + 5 * f, Y + 1, C.ivory); } else p.line(x + 2 * f, Y + 2, x + 5 * f, Y + 2, C.magenta);
  },
  // a lidless eye afloat on a fringe of threads; the pupil closes to a slit as it fixes on something
  gazer(p, m, x, y, f, w, t) {
    for (let i = -2; i <= 2; i++) { const sway = Math.sin(t * 3 + i) * 1.5; p.line(x + i * 3, y + 6, x + i * 3 + sway, y + 12 + (i % 2 ? 0 : 2), i % 2 ? C.orchid : C.rimlit); }
    p.circle(x, y, 8, C.null2); p.circle(x, y, 6.5, C.ivory); p.poly([[x - 8, y - 2], [x, y - 9], [x + 8, y - 2], [x + 6, y - 5], [x, y - 7], [x - 6, y - 5]], C.slab);
    p.ellipse(x + 2 * f, y, w > 0 ? 1.4 : 3, 4, C.null0); p.px(x + 2 * f, y, w > 0 ? C.ivory : C.magenta); p.px(x + 2 * f - 1, y - 2, C.orchid);
    if (w > 0) p.ring(x + 2 * f, y, 4.5, 1, C.magenta);
  },
  // a snakelet in a coil; it draws its head back over the coil before it darts
  hatchling(p, m, x, y, f, w, t) {
    const slide = Math.sin(t * 8 + m.x * .3);
    p.line(x - 9 * f, y + 5, x - 13 * f, y + 4 + slide, C.null2);
    p.ellipse(x - 2 * f, y + 4, 8, 3, C.slab); p.ellipse(x - 2 * f, y + 4, 5, 1.5, C.null0); p.ellipse(x - 2 * f, y + 2, 6, 2.5, C.null2); p.line(x - 7 * f, y + 2, x + 3 * f, y + 2, C.rimlit);
    const hx = x + (6 - 7 * w) * f, hy = y - 5 - 3 * w;
    p.line(x + 2 * f, y + 1, hx - f, hy + 2, C.null2); p.line(x + 3 * f, y + 1, hx, hy + 2, C.rimlit);
    p.poly([[hx - 2 * f, hy - 2], [hx + 4 * f, hy - 1], [hx + 5 * f, hy + 1], [hx - 2 * f, hy + 3]], C.orchid); p.px(hx + f, hy, w > 0 ? C.ivory : C.magenta);
    if (w > 0) { p.px(hx + 5 * f, hy + 2, C.ivory); p.px(hx + 6 * f, hy + 1, C.magenta); }
  },
  // a bead of nothing with a ring tilted round it; the ring tightens and brightens before it lets go
  nullmote(p, m, x, y, f, w, t) {
    const R = 5 + w, a = t * 2.2, rx = 11 - 3 * w, bead = (front) => { for (let i = 0; i < 14; i++) { const b = i * TAU / 14 + a, sy = Math.sin(b) * 3.5; if (sy >= 0 === front) p.px(x + Math.cos(b) * rx, y + sy + Math.cos(b) * 2, w > 0 ? C.ivory : front ? C.magenta : C.orchid); } };
    bead(false);
    p.circle(x, y, R + 1, C.rimlit); p.circle(x, y, R, C.null0); p.px(x - 2, y - 2, C.magenta); if (w > 0) p.circle(x, y, 1.5 + w, C.magenta);
    bead(true);
  },
  // ---- the Plague Colossus's
  // a rat the size of a dog, scabbed and quick; it gathers itself before it bites
  rat(p, m, x, y, f, w, t) {
    const run = w > 0 ? 0 : Math.sin(t * 14 + m.x * .5) * 1.2, X = x - 2 * w * f;
    p.line(X - 6 * f, y + 1, X - 12 * f, y - 1 + run, C.flesh); p.line(X - 12 * f, y - 1 + run, X - 14 * f, y - 3, C.flesh);
    for (const i of [-1, 1]) p.line(X + i * 3, y + 3, X + i * 3 + run * i, y + 5, C.fleshD);
    p.ellipse(X, y, 6, 3.5 + w, C.olive); p.ellipse(X - f, y - 1, 4, 2, C.boneD); p.px(X - 2 * f, y - 1, C.bile);
    p.poly([[X + 4 * f, y - 3], [X + 10 * f, y], [X + 4 * f, y + 3]], C.fleshD); p.circle(X + 4 * f, y - 4, 1.6, C.flesh);
    p.px(X + 7 * f, y - 1, w > 0 ? C.ivory : C.coral); if (w > 0) p.px(X + 9 * f, y + 1, C.bone);
  },
  // a fly swollen tight with bile under a blur of wings; the belly sags lower as the glob comes
  bloatfly(p, m, x, y, f, w, t) {
    const flap = Math.sin(t * 30 + m.x) > 0 ? 1 : 0;
    for (const d of [-1, 1]) { p.poly([[x + d * 2, y - 4], [x + d * 10, y - 9 + flap * 5], [x + d * 11, y - 4 + flap * 4], [x + d * 4, y - 2]], C.silk); p.line(x + d * 2, y - 4, x + d * 10, y - 8 + flap * 5, C.bone); }
    for (let i = -1; i <= 1; i++) p.line(x + i * 3, y + 7 + w, x + i * 3 + (i || f), y + 10 + w, C.rot0);
    p.circle(x, y + 2 + w, 6 + w, C.rot1); p.circle(x, y + 2 + w, 4 + w, C.bile); p.px(x - 2, y, C.pus); p.line(x - 4, y + 4 + w, x + 4, y + 4 + w, C.rot1);
    p.circle(x + 4 * f, y - 4, 3, C.olive); p.px(x + 5 * f, y - 5, C.coral); p.px(x + 6 * f, y - 3, C.coral);
    if (w > 0) { p.circle(x, y + 11 + 2 * w, 1 + 2 * w, C.bile); p.px(x, y + 11 + 2 * w, C.pus); }
  },
  // something dead that got up: a sagging trunk, a skull, arms that drag; it reaches out before it takes hold
  shambler(p, m, x, y, f, w, t) {
    const sway = Math.sin(t * 2.5 + m.x * .2);
    p.rect(x - 5, y + 7, 3, 6, C.olive); p.rect(x + 2, y + 7, 3, 6, C.fleshD);
    p.line(x - 5 * f, y - 4, x - 7 * f, y + 5 - sway, C.flesh); p.px(x - 7 * f, y + 6 - sway, C.bone);
    p.poly([[x - 7 + f, y + 8], [x - 6 + 2 * f, y - 6], [x + 6 + 2 * f, y - 7], [x + 7 + f, y + 8]], C.fleshD); p.poly([[x - 3 + f, y + 7], [x - 2 + 2 * f, y - 4], [x + 3 + 2 * f, y - 4], [x + 3 + f, y + 7]], C.rot0);
    for (let i = 0; i < 3; i++) p.line(x - 2 + f, y - 2 + i * 3, x + 2 + f, y - 2 + i * 3, C.bone);
    p.circle(x + 3 * f, y - 10, 3.5, C.bone); p.px(x + 2 * f, y - 11, C.rot0); p.px(x + 4 * f, y - 11, w > 0 ? C.bile : C.rot0); p.line(x + 2 * f, y - 8, x + 5 * f, y - 8, C.boneD);
    const hx = x + (5 + 7 * w) * f, hy = y + 4 - 8 * w + sway * (1 - w);
    p.line(x + 5 * f, y - 4, hx, hy, C.flesh); p.line(x + 5 * f, y - 3, hx, hy + 1, C.fleshD); p.circle(hx, hy + 1, 1.8, w > 0 ? C.pus : C.flesh);
  },
  // a ragged crow with a beak of bone; it folds its wings up and tips forward before it stoops
  crow(p, m, x, y, f, w, t) {
    const flap = w > 0 ? 6 : Math.sin(t * 12 + m.x) * 5;
    for (const d of [-1, 1]) { p.poly([[x + d * 2, y - 1], [x + d * 11, y - 2 - flap], [x + d * 12, y + 2 - flap * .5], [x + d * 6, y + 3], [x + d * 3, y + 2]], C.olive); p.line(x + d * 3, y, x + d * 10, y - 1 - flap, C.sludge); p.px(x + d * 9, y + 3 - flap * .5, C.mireD); }
    p.poly([[x - 2, y + 5], [x, y + 10], [x + 2, y + 5]], C.rot1);
    p.ellipse(x, y + 1, 3.5, 5, C.rot1); p.circle(x + 2 * f, y - 4 + 2 * w, 3, C.olive);
    p.poly([[x + 4 * f, y - 5 + 2 * w], [x + 9 * f, y - 3 + 3 * w], [x + 4 * f, y - 2 + 2 * w]], C.bone); p.px(x + 3 * f, y - 5 + 2 * w, w > 0 ? C.ivory : C.bile);
  },
};
// the streaks behind a charge, and the ring a pulse sends out (and the small one that warns of it)
const streaks = col => (p, m, x, y, f) => { if (m.dash) for (let i = 1; i <= 3; i++) { p.line(x - (9 + i * 7) * f, y - 5 + i * 4, x - (18 + i * 7) * f, y - 5 + i * 4, C.ink); p.line(x - (8 + i * 7) * f, y - 6 + i * 4, x - (17 + i * 7) * f, y - 6 + i * 4, col); } };
const ringOut = (hi, lo) => (p, m, x, y, f, w) => {
  if (w > 0) p.ring(x, y, 9 + 4 * w, 1, hi, .7);
  if (m.pulse > 0) { const k = m.pulse / .45, R = m.range * (1 - k * .8); p.ring(x, y, R + 1, 4, C.ink, .5 * k); p.ring(x, y, R, 2, lo, k); p.ring(x, y, R - 4, 1, hi, k); }
};
const MINION_FAR = {
  rimewolf: streaks(C.rime), hatchling: streaks(C.magenta), crow: streaks(C.bile),
  snowwisp: ringOut(C.rime, C.frostHaze), nullmote: ringOut(C.ivory, C.magenta),
  sunlance(p, m, x, y, f) { if (m.dash) for (let i = 1; i <= 3; i++) { p.line(x - (9 + i * 7) * f, y - 5 + i * 4, x - (18 + i * 7) * f, y - 5 + i * 4, C.ink); p.line(x - (8 + i * 7) * f, y - 6 + i * 4, x - (17 + i * 7) * f, y - 6 + i * 4, C.ivory); } },
  censer(p, m, x, y, f, w) {
    if (w > 0) p.ring(x, y, 9 + 4 * w, 1, C.ivory, .7);
    if (m.pulse > 0) { const k = m.pulse / .45, R = m.range * (1 - k * .8); p.ring(x, y, R + 1, 4, C.ink, .5 * k); p.ring(x, y, R, 2, C.gold, k); p.ring(x, y, R - 4, 1, C.ivory, k); }
  },
  weaver(p, m, x, y, f, w, t, r) { p.line(x, -r.sky, x, y - 6, C.silk); },
  puff(p, m, x, y) { if (m.pulse > 0) { const q = m.pulse / .45, R = m.range * (1 - q * .7); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; p.circle(x + Math.cos(a) * R, y - 2 + Math.sin(a) * R * .35, 3.5 * q + 1, i % 2 ? C.jade : C.sea, .75 * q); } } },
};
// how the fliers bob (art pixels up or down at time t); the walkers keep their feet on the floor
const BOB = { drone: (t, m) => Math.sin(t * 2.6 + m.x * .1) * 2, censer: (t, m) => Math.sin(t * 2 + m.x * .1) * 1.5, mothling: (t, m) => Math.sin(t * 5 + m.x * .2) * 2.5, weaver: (t, m) => Math.sin(t * 1.7 + m.x * .1) * 2,
  sentinel: (t, m) => Math.sin(t * 2.2 + m.x * .1) * 2, snowwisp: (t, m) => Math.sin(t * 3.1 + m.x * .2) * 2.5, gazer: (t, m) => Math.sin(t * 1.9 + m.x * .1) * 2, nullmote: (t, m) => Math.sin(t * 1.5 + m.x * .1) * 1.5,
  bloatfly: (t, m) => Math.sin(t * 4.2 + m.x * .2) * 2, crow: (t, m) => Math.sin(t * 3.4 + m.x * .1) * 2.5 };
const CEL = 56, cel = createFrame(CEL, CEL, -CEL / 2, -CEL / 2);
function minion(p, r, m, t) {
  const y = Math.round(m.cls.cy + (BOB[m.kind]?.(t, m) ?? 0)), x = Math.round(m.x), f = m.face || 1, wind = m.wind > 0 ? clamp(1 - m.wind / m.windup, .15, 1) : 0;
  MINION_FAR[m.kind]?.(p, m, x, y, f, wind, t, r);
  cel.color.fill(0);
  MINION_ART[m.kind]?.(painterFor(cel), m, 0, 0, f, wind, t);
  const px = cel.color, at = (i, j) => (i >= 0 && j >= 0 && i < CEL && j < CEL ? px[j * CEL + i] : 0);
  for (let j = 0; j < CEL; j++) for (let i = 0; i < CEL; i++) {
    const c = px[j * CEL + i], sx = x + i - CEL / 2, sy = y + j - CEL / 2;
    if (c) p.put(sx, sy, m.flash > 0 ? mix(c, C.ivory, .6) : c);
    else if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) p.put(sx, sy, C.ink);
  }
  return y;
}

export function drawHazards(p,r,quiet) {
  const look=LOOK[r.boss.kind]??LOOK.regent, accent=look.accent, t=quiet?0:r.time;
  const s=r.sigil;
  if(s) SPELL_ART[s.kind]?.(p,r,s,t,quiet);
  for(const m of r.minions) {
    // forming: a ring on the floor and a body that thickens; struck: it pales for an instant
    const born=clamp(m.age/RISE);
    if(born<1) mark(p,m.x,7,accent,born);
    p.fade=.4+.6*born;
    const y=minion(p,r,m,t);
    // about to strike: a mark over its head; wounded: what it has left
    if(m.wind>0) { p.rect(m.x-1,y-21,3,6,C.ink); p.rect(m.x,y-20,1,3,C.ivory); p.px(m.x,y-16,C.ivory); }
    if(m.hp<m.maxHp) { p.rect(m.x-7,y-15,14,3,C.ink); p.rect(m.x-6,y-14,Math.max(1,Math.round(12*m.hp/m.maxHp)),1,m.hp<m.maxHp*.4?C.coral:accent); }
    p.fade=1;
  }
  for(const b of r.bolts) {
    if(b.kind==='lob') {
      mark(p,b.tx,b.radius,look.lob[0],clamp(b.t/b.T));
      p.circle(b.x,b.y,3.6,C.ink); p.circle(b.x,b.y,2.6,look.lob[0]); p.px(b.x-1,b.y-1,look.lob[1]); p.px(b.x+1,b.y+2,look.lob[2]);
    } else {
      const d=Math.hypot(b.vx,b.vy)||1;
      p.line(b.x-b.vx/d*8,b.y-b.vy/d*8+1,b.x,b.y+1,C.ink); p.line(b.x-b.vx/d*8,b.y-b.vy/d*8,b.x,b.y,look.bolt[0]);
      p.poly([[b.x-4,b.y],[b.x,b.y-4],[b.x+4,b.y],[b.x,b.y+4]],C.ink); p.poly([[b.x-3,b.y],[b.x,b.y-3],[b.x+3,b.y],[b.x,b.y+3]],look.bolt[1]); p.px(b.x,b.y,C.ivory);
    }
  }
  for(const q of r.shots) {
    let prev=q.trail[0]; for(const point of q.trail){p.line(...prev,...point,accent); prev=point;}
    if(prev) p.line(...prev,q.x,q.y,accent);
    // each sovereign's seekers have a shape of their own: orb, kite, star, nought, drop
    switch(look.seeker) {
      case 'kite': p.poly([[q.x-5,q.y],[q.x,q.y-5],[q.x+5,q.y],[q.x,q.y+5]],C.jade); break;
      case 'star': p.poly([[q.x-6,q.y],[q.x-1.5,q.y-1.5],[q.x,q.y-6],[q.x+1.5,q.y-1.5],[q.x+6,q.y],[q.x+1.5,q.y+1.5],[q.x,q.y+6],[q.x-1.5,q.y+1.5]],C.berg); break;
      case 'nought': p.circle(q.x,q.y,5,C.magenta); p.circle(q.x,q.y,3.5,C.null0); break;
      case 'drop': p.poly([[q.x,q.y-8],[q.x+4,q.y-1],[q.x-4,q.y-1]],C.rot1); p.circle(q.x,q.y,4,C.rot1); p.circle(q.x,q.y,3,C.bile); break;
      default: p.circle(q.x,q.y,4,C.brass);
    }
    p.circle(q.x,q.y,look.seeker==='nought'?1.2:2,C.ivory);
  }
}

export function riftBar(p, r, L) {
  const b=r.boss, y=L.bottom-23, w=Math.min(182,L.w-38), x=-w/2, hp=Math.ceil(w*b.hp/b.maxHp);
  const accent=(LOOK[b.kind]??LOOK.regent).accent;
  p.rect(x-5,y-1,w+10,22,C.ink); p.line(x-4,y-1,-24,y-1,C.brass); p.line(24,y-1,-x+4,y-1,C.brass);
  // the line above the name says what is happening: the gate, the place, the spell being woven, the end
  const label=r.phase==='exit'?'RIFT SEALED':r.phase==='entry'?(r.entry<.5?'THE GATE OPENS':b.arena.toUpperCase()):r.sigil?r.sigil.name.toUpperCase():'RIFT SOVEREIGN';
  p.text(label,0,y-4,r.sigil&&r.phase==='fight'?C.coral:C.gold,{font:'mini',align:'center',outline:C.ink});
  p.text(b.name.toUpperCase(),0,y+3,C.ivory,{font:'big',align:'center'});
  p.rect(x-1,y+12,w+2,7,C.brass); p.rect(x,y+13,w,5,C.plum); p.rect(x,y+13,hp,5,accent); p.rect(x,y+13,hp,1,C.ivory);
  for(let i=1;i<10;i++)p.rect(x+w*i/10,y+16,1,2,C.ink);
}
