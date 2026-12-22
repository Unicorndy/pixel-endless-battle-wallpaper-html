# Endless Battle

An autonomous pixel-art battle built on the included PixelFX source. Adventurers and monsters fight in successive duels; fallen fighters leave a bounded pile and are replaced where they fell, with no change of scene or screen transition; the battlefield changes out of sight behind each sovereign's arena, and weather, seasons and time evolve. Attacks can damage and destroy props. It is an animated wallpaper, not a player-controlled game. The project was formerly called Endless Fighting Wallpaper.

## Run the single-file version

Open `Endless Battle.html` in a browser. It contains the code, styles, and required PixelFX modules, and works offline without a web server. Browser security settings can affect whether preferences persist on `file://` pages. The single-file build includes the upstream license and notices.

To rebuild it from source, run `npm ci` and `node wallpaper/tools/build-standalone.mjs` from the repository root.

## Run the development version

From the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/wallpaper/` on the same machine. Serve the repository root, not just this directory: the wallpaper imports local `src/` modules. Opening the HTML directly as a file is not supported. To access it from another device, use a server bound to an appropriate network interface and secure the network yourself. No external network services are used by the app.

Settings adjust combat speed, weather timing/mode, time of day, flashes, shake, HUD, scenery regrowth, sound, the statistics card and the extra light effects. Space pauses; H hides or shows all controls; F toggles fullscreen; M, S and T toggle music, sound effects and statistics. Settings persist in browser local storage when the browser allows it. Animation may slow on low-powered hardware or at high combat speeds.

## What to look for

### The tenth round: a gate opens

One normal duel round ends when **one combatant is defeated**. The survivor keeps their remaining HP. After rounds 10, 20, 30, and so on, the battlefield dissolves into the arena of a sovereign from elsewhere. Adventurer and horde take opposite flanks and turn their own roster of weapons and spells against it. The first sovereign is seeded; the next cannot be the one just defeated, so the two alternate.

| Sovereign | Its arena | HP | Physical / magical reduction | Area spells | Summons | Theme |
| --- | --- | ---: | --- | --- | --- | --- |
| The Meridian Regent, a crowned brass colossus | **The Brass Meridian**: a sun-forge hall under an amber sky. A clockwork sun with turning teeth, colonnades and banners, a swinging pendulum, half-sunk gears, a brass floor with a dais | 920 | 43% / 22% | Sunfall Pillars, Faultline, Meridian Lance | Sun Lancer, Orrery Drone, Gear Warden, Chime Censer | *Crown Circuit* |
| Vesper, Star Eater, an eye-winged moth | **The Umbral Canopy**: a moonlit silk forest. A crescent moon and aurora in an indigo sky, hanging cocoons, lantern mushrooms, fireflies, a dark mere strung with web | 840 | 21% / 48% | Umbral Tide, Starfall, Eclipse Nova | Mothling, Star Leech, Silk Weaver, Spore Puff | *Nightwing Velocity* |

The field cross-fades into the arena over about two seconds as the gate opens and back out over two and a half when it is sealed; nothing cuts or flashes. The battlefield that comes back is a different one: the land changes while the arena hides it, which is the only time it changes. The bar under the sovereign names the arena on the way in and the spell being woven during the fight.

Resistance reduces actual move damage after the attacker's power and critical roll. Physical moves use physical resistance; elemental moves use magical resistance. Both sovereigns also launch seekers that steer toward a living fighter's current position (follow their curved trails).

**Area spells.** One spell at a time, every 11.5 seconds (9.5 once the sovereign is below half strength), in a fixed rotation. Every spell first shows where it will land, for at least a second; when its moment comes, whoever of **either** faction is really standing inside the footprint is hurt, and nobody else. A fighter still arriving is spared. Nothing is a picture only.

| Spell | The warning | What lands |
| --- | --- | --- |
| **Sunfall Pillars** (Regent) | a rune ring under each ally and a thread of light from the vault | after 1.2 s a pillar on each mark (14), then echoes further out 0.4 s later. Step off the mark and it misses |
| **Faultline** (Regent) | fissures creep across the whole floor, glowing hotter, with a faint tremor | after 1.3 s an **earthquake**: everyone standing on the floor takes 13 (a fighter in mid-leap does not), the whole picture shakes for about a second, and the fallen and the rubble are thrown into the air. Below half strength an aftershock (6) follows |
| **Meridian Lance** (Regent) | chevrons along the floor show which way it will walk; an aiming ray from the crown | from 1.0 s a beam walks across the hall in six bays, 0.17 s apart, from the other side each time. Each fighter is struck once, as it reaches them (12) |
| **Umbral Tide** (Vesper) | a band along the floor with ripples running outward | a low wave from the gate: the near band at 1.15 s, the far band at 1.6 s (12). A leap clears it |
| **Starfall** (Vesper) | a ring on the floor for every meteor, and the meteors themselves coming down their slanting roads | a **meteor shower**: five rocks (six below half strength), one aimed at where each ally stood, the rest scattered, landing one after another 0.3 s apart from 1.0 s. Each is a real explosion 17 pixels wide (13), with debris and a crater |
| **Eclipse Nova** (Vesper) | a dark star gathers over each flank above the ring it will fill | the first bursts at 1.35 s, over whichever ally has most left to lose; the second at 2.0 s (15, radius 36) |

**Summons.** Every 17 seconds a wave of two arrives, taking the sovereign's roster of four in turn, with at most four on the field. They are neutral: each hunts one faction for two or three attacks and then turns on the other, and either faction can kill them. Every third move of an ally goes at a minion that is hunting them or is on their half of the arena. Each forms for half a second, and winds up visibly before every attack.

| Minion | HP | How it fights |
| --- | ---: | --- |
| Sun Lancer | 20 | couches its lance, then charges through its target: whoever it crosses is hurt (5) |
| Orrery Drone | 16 | hovers at range and fires a straight bolt. The bolt strikes the first fighter in its way, whichever side they are on (4) |
| Gear Warden | 34 | slow, shielded, turns 35% of physical damage; a heavy mace blow at arm's length (6) |
| Chime Censer | 22 | floats close and tolls: everyone inside a ring 26 pixels wide is hurt (5) |
| Mothling | 14 | fast and frail; quick bites (3) |
| Star Leech | 26 | rears and bites (4), healing itself by what it takes. It never heals the sovereign |
| Silk Weaver | 20 | let down on a thread; lobs a glob at a marked spot. Walk off the mark and it misses; walk onto it and you are hit (5) |
| Spore Puff | 18 | swells and breathes out a cloud 22 pixels wide: a little damage (2) and poison |

If an ally falls, the usual replacement takes that flank. The other ally can keep fighting alone; the boss is **not** healed. Fallen allies count in the side's defeat tally, but neither their deaths, the minions, nor the sovereign count as normal rounds. Victory disperses every remaining hazard, fades the arena back to the regular field, and releases the survivors to duel again. There are always ten new normal defeats between gates.

**Screen shake and motion.** Settings → *Screen shake (blows and earthquakes)* switches every shake on or off, at once, including one already under way. The earthquake moves the picture by at most five art pixels, which is exactly the spare picture painted round the screen, so no edge ever shows. If your system asks for reduced motion (`prefers-reduced-motion`), the earthquake and the other spell tremors do not move the picture at all, even with the setting on; the damage still happens and the warnings are still drawn. Reduced motion or reduced flashes also hold the decorative movement still (gears, pendulum, fireflies, the gate's orbit, the pulsing of a warning): warnings do not depend on motion to be read. No spell flashes the whole screen.

The gate, armour, wings, arenas, minions and segmented health bar are drawn locally. The boss scales down on short windows, and spells are laid out for the floor that is actually shown. The HUD switch hides health labels as before. Boss announcements and health also have a screen-reader representation, which names the arena. Pause freezes combat, spells, minions, missiles and the gate.

The distant mountain faces, nearer ridges and destructible foreground are separate layers. Saltwind Shore has a striped lighthouse with a sweeping beam; look for the watching eye in the Demon Citadel and a floating crystal above Glimmer Grove. Cinder Crater smokes between bursts of lava. Clear nights reveal cratered moons and stars; the dunes have twin suns. The bodies travel with the day clock, so locking the hour holds them in place. Clouds keep moving with the wind.

Weather → Hurricane lets you see the rotating bands, driving rain and lightning without waiting for a rare natural storm. Time of day → Night and Weather → Clear are useful for stargazing. Season → Turning seasons advances the year independently of victories; selecting a season eases toward it. Pause freezes the scene. Flashes and shake retain their separate controls.

The lancer’s forked standard, cryomancer’s orbiting shards, bombardier’s pack, ifrit’s flame crest and wraith’s torn hem follow their owners through the fight. Bones and brutes have different body outlines, not just different palettes.

### The war in the distance

Behind the duel two armies meet along the far edge of the field: massed ranks that march to a front which drifts with the fortunes of the day, standards that stream with the wind, siege engines (trebuchets against catapults) that winch, loose and are sometimes wrecked, a siege tower rolled up by the heroes and a war beast driven on by the horde, shot that arcs over the field with a tail of embers, and volleys of arrows. It is scenery only (`js/render/warfront.js`): it never touches the simulation, its random numbers or its statistics, so a battle plays out the same with it on or off. Settings → Display → *Distant armies and siege engines* (on by default) switches it.

### The newcomers

Nine classes have joined the roster, each with a costume and moves of its own:

| Class | Side | What to watch for |
| --- | --- | --- |
| Ninja | adventurer | Shuriken Fan, and a Shadow Step that crosses the field unseen and ends in a crossed cut |
| Necromancer | adventurer | Soul Drain, which gives back half of what it takes; Grave Call raises the dead under the foe |
| Gunslinger | adventurer | a Pistol Volley of three tracers, and one slow, heavy Dead Eye shot |
| Valkyrie | adventurer | a Valkyrie Dive out of the sky in a burst of feathers, and a Spear of Light |
| Minotaur | monster | a Goring Charge, head down, across whatever floor there is |
| Gargoyle | monster | a Stone Swoop that leaves the ground and comes down claws first |
| Elder Treant | monster | drawn by the wallpaper itself, like the golem and the drake: a Bough Slam, and a Root Snare that holds its foe |
| Vampire Lord | general | a Blood Feast that really feeds, a Bat Swarm, and a strike out of Mist Form |
| Gorgon Queen | general | a Petrifying Gaze that turns flesh to stone for a while |

The moves that cross the field measure the floor that is actually shown, so they work on a narrow window as well as a wide one; a Dash Strike shortens its run where there is no room for the whole of it.

### The effect showcase

All 244 PixelFX effects under `src/fx/` are bundled, and each belongs to at least one event of the battle (`js/engine/fxregistry.js`): blows, blocks, casts, deaths, arrivals, statuses, the weather in the sky and the opening and sealing of a gate each deal from a shuffled deck of the effects that suit them, so every effect in a deck comes round before any repeats. The showcase (`js/engine/flair.js`) is decoration: it has random numbers of its own and never changes the fight, and words and numbers are never mirrored. Screen transitions play only as a gate opens and as it is sealed: a fighter's death, and the arrival of whoever replaces them, get their own death and arrival effects but never a whole-screen transition or a change of battlefield. Screen transitions and the impact frame are left out when flashes are switched off or the system asks for reduced motion.

## Sound

Sound is **off until you switch it on**: the MUSIC and SOUND buttons in the header (or the same switches under Settings) each turn one on or off, and the header slider is the master volume. Music and effects have their own volume sliders under Settings. Nothing is downloaded or decoded: everything is synthesised with the Web Audio API.

- **NEXT TRACK** (or N) cycles through five original looping scores. The title is printed on the button; Settings → Battle score selects a piece directly. Try the cavalry gallop *Steel and Thunder*, the fiddle jig *Dance of Blades*, the bells and choir of *Court of the Demon King*, the fanfare *Banners at Dawn*, or the original march *The Field Never Empties*. Selection is saved separately from volume and never enables music or resumes a paused battle. Switching discards the old score’s scheduled notes without cutting off combat effects.
- **Effects** are mapped from the simulation's own events (`World.drain()`): blows, criticals, blocks, dodges, spells by element, status effects, arrivals, deaths, explosions, breaking scenery, falling trunks, thunder and changes of battlefield. The mapping is `js/audio/mapping.js`; the recipes are `js/audio/synth.js`.
- Browsers only allow sound after a click or key press. No `AudioContext` is created before then. If sound was left on in an earlier visit, the page says so and starts it on your first click or key press; it never starts by itself.
- **Sovereign themes.** Each sovereign has a dance piece of its own, original, written for this wallpaper and synthesised like everything else (a small rack of synthesisers and a drum machine is added to the band the first time one is needed): *Crown Circuit* for the Regent is house at 128 beats a minute in F minor: a four-on-the-floor kick, claps on two and four, open hats and an acid bass off the beat over a sub, supersaw stabs and lead, pads that pump with the kick. *Nightwing Velocity* for Vesper is drum and bass at 174 in C♯ minor: a half-time opening under bells, then a two-step break over a growling reese bass and an airy lead. Both are built the way dance music is: an intro, a build (a snare roll that quickens under a rising hiss while the kick falls away), a drop that lands on an impact, a breakdown, a second build and drop. They loop after 60 and 66 seconds. Below half strength the sovereign's theme gains a layer of percussion.
- A theme is only ever an **override** of the duel score, on the same sequencer. When the gate opens the duel score is faded out over a quarter of a second and every one of its notes is stopped before the first note of the theme sounds; when the gate is sealed the same happens the other way and the selected duel piece starts from its beginning. Two scores never sound together. A theme never switches music on, never wakes paused or hidden audio (a change made while paused, hidden or muted is silent and immediate), and switching music off stops it at once. The header names the active score; NEXT TRACK or Settings change the duel score queued for the return. Sound effects remain independent. (The earlier general encounter piece, *The Seventh Gate*, is kept in the code as the fallback for a sovereign without a theme; the wallpaper no longer plays it.)
- The encounter is heard through the effects too: each spell's casting by its element, the earthquake's long roll, every meteor's blast, the minions' voices as they arrive and die.
- Pausing, or hiding the page, suspends audio completely and it resumes where it stopped. Switching music or effects off stops their voices at once; with both off the audio context rests.
- Bows twang, claws rake and heavy blows thump. Monster arrivals and deaths have creature-specific voices, and four short bell motifs mark the changing seasons. Simultaneous voices are capped; the mix runs through a limiter with fixed headroom.
- If the browser has no Web Audio, or refuses it, the wallpaper says so and carries on silently.

## Statistics

The STATS button (or T) shows a compact card. Every number is read from the running simulation four times a second; nothing is estimated or invented, and everything holds still while paused. What each counter means is documented at the top of `js/ui/stats.js`:

| Shown | Source | Meaning |
| --- | --- | --- |
| Heroes fallen / Monsters slain | `stats.heroFalls`, `stats.hordeFalls` | fighters of each side that ran out of hit points; the bar is their share of all defeats |
| Battle time | `world.clock` | real seconds the battle has run, not counting pauses |
| Fighters entered | `stats.spawns` | fighters created, including the two that open the battle |
| Blows landed (crit) | `stats.hits`, `stats.crits` | blows that took hit points (blocked blows count, dodged ones and burn/poison ticks do not). A sovereign's spells, seekers and minions count each time they take hit points from a fighter |
| Blocked / dodged | `stats.blocks`, `stats.dodges` | moves caught on steel or shield, and moves slipped entirely |
| Explosions (bolts) | `stats.blasts`, `stats.bolts` | blasts from moves, powder barrels and lightning, and the sovereigns' earthquake, tide, nova and each meteor; bolts are the lightning strikes among them |
| Scenery destroyed (regrown) | `stats.propsBroken`, `stats.propsRegrown` | props broken, and how many grew back |
| Battlefields left | `stats.rotations` | changes of scene: one each time a gate is sealed (a death no longer changes the scene) |
| Demon kings felled | `stats.kings` | shown once there is one |
| Duels completed / Rifts sealed | `stats.rounds`, `stats.bosses` | normal duel defeats and defeated sovereigns in this run |

Settings → Battle → **Campaign archive** is the all-visits record of normal rounds, sovereigns defeated and allies lost inside rifts. It stores three cumulative counters in one IndexedDB record; it does not save or replay an in-progress battle. Reload starts a fresh ten-round clock, not an extra victory. The other card counters describe the current run. If the browser denies storage, live combat and session stats still work. Clearing site data clears the archive; RESET resets preferences, not victories. File storage availability and scope depend on the browser.

On narrow or short windows the card becomes a one-line strip under the header. While it is shown, the picture's own FALLEN / SLAIN counters are left out; without it they sit just below the header. H hides the card with everything else.

## Extra light effects

"Extra light effects and vignette" (on by default) adds a ring of light along the ground from each explosion and fall, a brief star of streaks on critical and heavy blows, a faint pool of team colour under each fighter, an occasional shooting star on clear nights, and a soft vignette that closes in while a boss is announced. They are drawn by the renderer only (`js/render/polish.js`), are capped and short-lived, never change the simulation, and cost well under a millisecond a frame.

## Tests

From the repository root, run `node --test wallpaper/tests/*.test.js`. The audio tests run the real mapping, score, sequencer and engine against a recording stand-in for Web Audio (`tests/helpers/fake-audio.js`), fed by events from real simulated battles; the statistics tests check every counter against the events of real battles. The headless renderer can produce a PNG with `node wallpaper/tools/shot.mjs output.png`.

The encounters have two files of their own, written before the code they test:

- `tests/arena.test.js` runs the real engine and the real painters: each sovereign's arena is its own picture (warm against cold, sky and floor both different) and the field cross-fades into and out of it without a frame-to-frame jump; each of the six spells shows its footprint before it lands (with and without motion), hurts exactly the fighters of either faction who are inside it at that moment, books one counted blow per fighter struck and leaves nothing behind after a hundred casts; the meteors come down one at a time and each landing is a real explosion; the earthquake moves the picture only when shake is on and motion is allowed, by no more than the spare margin, and throws what lies on the floor; each of the eight minions forms, winds up, attacks in its own way (a bolt that hits whoever steps into it, a glob that can be walked out of, a ring that catches both factions, a charge, a feeding bite), turns on both factions and can be killed; whole unassisted fights in which every spell, every minion and the seekers wound both factions; a long campaign against both sovereigns in which every cap holds, every fight ends, and the run replays exactly; pause holding a spell and every missile where it is.
- `tests/bossmusic.test.js` checks the two themes as scores (tempo, key, form, a four-on-the-floor house drop against a two-step drum and bass break, builds that roll and rise into a drop) and through the real sequencer, synthesiser and engine (they fit the voice clamp without dropping a note, calm or fierce, at safe levels), and the handover: the old score is faded and every note of it stopped before the new one's first, the chosen duel score comes back from its top, and a theme never switches music on, wakes a paused band or leaves a fade hanging.

`node wallpaper/tools/browser-check.mjs --chrome /path/to/chrome --out screenshots/` opens the built single file from disk in headless Chromium or Chrome and checks, with real clicks and key presses, that it loads with no requests or exceptions, that sound starts only from a gesture, that pause silences it, that settings survive a reload, and that the overlays do not collide at seven window sizes. It needs only Node and a Chromium-family browser.

Add `--rift` to verify the encounters in the **built file**, offline: for example `node wallpaper/tools/browser-check.mjs --rift --out wallpaper/screenshots/arenas`. It steps the real simulation through twenty duels and both sovereigns (nothing is forced, cast, spawned or edited; the encounter's events are only observed) and pauses it to photograph each arena, every spell's warning and landing, the minions and a missile in the air. It checks that each sovereign paints its own arena and plays its own theme, that every spell and the minions took real hit points from both factions, the earthquake's shake with the setting on, off, and with reduced motion emulated, the music handover live (the fader's dip as the second gate opens), mute and pause, the caps, and the rendered loudness of both themes against the five duel scores. The pictures in `screenshots/arenas/` are from such a run.

## Credits and limitations

An encounter owns at most eight seekers (eight trail samples each), four minions, six minion missiles and one spell of at most six zones; its blasts, dust and debris go through the same capped lists as the rest of the battle. Its counters and timers use the existing bounded fixed-step loop; there is no independent animation timer or audio player. In the sample runs a sovereign fight lasts about three minutes of battle time at normal speed and costs the allies nine to twelve fighters, much as before the spells and minions were added. Minions do not dodge or block, and the allies do not try to avoid a warning: an ally escapes a spell only by happening to move or leap at the right moment. A minion's attack is aimed at one faction but hurts whoever is really in its way.

Built using [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx), copyright and MIT terms in the repository's `src/LICENSE`; see `NOTICE.md` for upstream attributions. The wallpaper uses locally generated character art and scenery. The roster is finite, not every possible fantasy creature. Corpses and particles are capped to keep long-running memory usage bounded. Weather and day/night use real time independently of combat speed. Flashes may still occur in reduced mode; pause if sensitive to flashing images. The music and effects are synthesised, so they are simple by the standard of recorded audio, and their balance was set by measurement rather than by ear: nobody has listened to the two sovereign themes. They are dance music in their structure and instrumentation (which the tests check) and were rendered offline to compare their level with the duel scores; whether they sound good is for you to judge. Sound on mobile browsers and Safari is untested. This is a browser app; OS-level live wallpaper integration depends on a separate wallpaper host.
