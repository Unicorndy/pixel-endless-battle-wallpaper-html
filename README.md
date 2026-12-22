# Endless Battle and Endless Township

Two pixel-art games made with [PixelFX](https://github.com/patch-gg/pixelfx). Each is a single HTML file: download it, open it in a browser, and it runs with no internet and nothing to install.

| | [Endless Township](#endless-township) | [Endless Battle](#endless-battle) |
| --- | --- | --- |
| What it is | A town-building RPG that you **play** | An animated wallpaper that you **watch** |
| You are | the mayor | the audience |
| Play online | [Endless Township](https://unicorndy.github.io/pixel-endless-battle-wallpaper-html/Endless%20Township.html) | [Endless Battle](https://unicorndy.github.io/pixel-endless-battle-wallpaper-html/) |
| Or download | `Endless Township.html` | `Endless Battle.html` |
| Source | [`township/`](township/) | [`wallpaper/`](wallpaper/) |
| Guide | [township/README.md](township/README.md) | [wallpaper/README.md](wallpaper/README.md) |

Endless Battle came first. Endless Township is its playable successor and shares its music engine. They are separate: either one runs without the other.

## Endless Township

![The town of Fernvale at night, with a small live picture of a party fighting a boss](township/screenshots/town.png)

You are the mayor of a village on a floating island with seven dungeons around it. Adventurers come for the dungeons, and they need beds, swords and potions. Build the shops, tax the trade, and grow the village into a city.

- **Build a town** seen from above at an angle, in 3D pixel art: 28 buildings, with villagers who staff them and pay house tax.
- **Live off adventurers.** 15 classes rest, shop and train in town, then form parties and go into the dungeons by themselves.
- **Watch the fights** in a small live picture over the town, or full size with every hero's actions, damage and health.
- **Beat bosses to grow.** 33 monsters and 10 bosses, any monster also as one of 6 kinds of champion. Dungeons that nobody visits send raids against the town.
- **Every trip is different.** Treasure, traps, shrines, lost travellers, a pedlar and champions' dens lie between the fights, and a party may ask you whether to push on, rest or turn back.
- **Relics, a museum and an arena.** 21 named weapons, armours and charms with powers of their own. Show them to visitors, or lend them to a hero. Tournaments fill the ring in the middle of town.
- **Saved games:** as many as you like, a quick save, and the start of each of the last four days kept automatically.
- **People who explain it.** Elowen the steward, Captain Rowan, Sable, Lucian, Liora and Pip come up to tell you about goals, raids, dungeons and shops, in portraits with three moods each. They can be asked again, or silenced.
- **Raids.** Raiders come every few days, and every third raid has a warlord. Call them out yourself for a bigger prize.
- **Easy to add to.** Monsters, bosses, shops, villagers, adventurers, items, dungeons, towns and what people say are plain data: see [township/docs/CONTENT.md](township/docs/CONTENT.md).

It needs a browser with WebGL 2, which any recent Chrome, Edge, Firefox or Safari has. The main keys: **B** build, **G** roads, **H** heroes, **J** dungeons, **T** town, **M** mayor, **F** find and walk the mayor, **X** rearrange the town, **V** watch a fight, **K** quick save, **L** saved games, **Space** pause. On a touch screen everything can be done with fingers: drag to look around, pinch to zoom, twist two fingers to turn the map, tap the ground to walk the mayor. The full list is in [its guide](township/README.md#controls).

Saves stay in the browser you play in, so clearing its data deletes them. It has been tested in Chromium only, at desktop and phone sizes; not yet in Firefox or Safari, or on a real phone.

## Endless Battle

![A ranger faces an ember slime in an autumn wood while it rains](wallpaper/screenshots/verification/3-controls-hidden-1280x720.png)

An autonomous pixel-art battle wallpaper built with [PixelFX](https://github.com/patch-gg/pixelfx). Heroes and monsters fight successive duels: when one falls, a new fighter takes their place. Every ten normal defeats, a dimensional gate opens and both sides join forces against a powerful neutral boss.

**Watch rather than play:** the combatants make their own decisions. The wallpaper runs locally in a browser without external assets or a server.

### Watch it

Download and open `Endless Battle.html` in a modern browser. Music and sound effects are off by default; use the MUSIC and SOUND controls to enable them. Browsers may require a click or key press before playing audio.

#### Publish on GitHub Pages

1. Create a GitHub repository and upload `Endless Battle.html` as **`index.html`** at the repository root. Upload this `README.md` as well; retain `src/LICENSE` and `NOTICE.md` for attribution.
2. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select the branch containing `index.html`, and choose `/ (root)`.
3. Save and wait for deployment. For a typical project repository, the site will be available at `https://<username>.github.io/<repository>/`. GitHub displays the actual URL on the Pages settings screen.

To offer both games, upload `Endless Township.html` beside it; it is then at `https://<username>.github.io/<repository>/Endless%20Township.html`.

The HTML is self-contained: you do not need to upload the source folders for the wallpaper to run. Upload them if you also want visitors to browse, build, or modify the source. This repository's own site is <https://unicorndy.github.io/pixel-endless-battle-wallpaper-html/>; its `index.html` is a copy of `Endless Battle.html`.

### Features

- **Endless duels:** heroes and horde fighters rotate into the fight; the survivor keeps their remaining health. Ordinary deaths and replacements no longer trigger a battlefield change or full-screen transition. Boss gate transitions remain, and the battlefield changes when a boss is defeated.
- **Five dimensional bosses:** the Meridian Regent, Vesper the Star Eater, Hrimgard the Frost Titan, Ouroth the Void Serpent, and Morbus the Plague Colossus. Each has its own arena, resistances, attacks, summoned minions, and synthesized theme.
- **Expanding roster:** includes ninja, necromancer, gunslinger and valkyrie heroes, and minotaur, gargoyle, elder treant, vampire lord and gorgon queen enemies.
- **A war beyond the duel:** distant armies, banners, siege engines and projectiles provide atmospheric background action without affecting combat. Toggle it under Settings.
- **PixelFX showcase:** all 244 catalog effects are included in the build and mapped to appropriate event categories. Shuffled selections add variety to attacks, impacts, spells, arrivals, deaths, weather and wildlife. Effects are decorative and can be disabled under Settings for performance. Inclusion and mapping do not mean every effect has been visually inspected in a live game.
- **Evolving scenery:** changing battlefields, seasons, day and night, weather, destructible props, fantasy skies and distant landmarks.
- **Synthesized audio:** five selectable battle scores, five boss themes and combat effects, generated locally with the Web Audio API.
- **Settings and statistics:** adjust speed, weather, display, motion and sound; show live battle statistics or hide the interface. Preferences are stored locally where the browser permits.

### Controls

| Action | Shortcut |
| --- | --- |
| Pause / resume | `Space` |
| Music on / off | `M` |
| Sound effects on / off | `S` |
| Next battle track | `N` |
| Statistics on / off | `T` |
| Hide / show controls | `H` |
| Fullscreen | `F` |

Settings also provides controls for screen shake, flashes, distant armies and showcase effects. Reduced-flash settings do not guarantee a flash-free experience; pause or stop viewing if sensitive to flashing imagery. Performance varies by device, and the extra effects can be switched off.

## Build and test from source

From the repository root, with Node.js 22 or later (tested with 26) and npm installed:

```sh
npm ci

# Endless Township
node --test township/tests/
node township/tools/build.mjs              # writes Endless Township.html
node township/tools/check.mjs              # plays the built game in a headless Chromium

# Endless Battle
node --test wallpaper/tests/               # takes 3 to 4 minutes
node wallpaper/tools/build-standalone.mjs  # writes Endless Battle.html
```

Both builds are written to the repository root. Both games use `src/`, and Township also uses `wallpaper/js/audio/`, so test both after a change there. To serve the development version of Endless Battle instead:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# Open http://127.0.0.1:8000/wallpaper/
```

Serve the repository root because the development version imports modules from `src/`. The standalone HTML does not need this server. Browser restrictions may affect persistence of local settings on `file://` pages.

### Verification and limitations of Endless Battle

- The local Node test suite passed all **183 tests** on December 22, 2026, and the built file matched its source. Re-run it after making changes. The boss-arena dissolve test isolates the transition by disabling showcase effects; it does not verify the combined appearance with those effects enabled.
- The rebuilt standalone file was opened offline in a browser with no reported page errors or external resource requests.
- The separate `--rift` browser-check mode encountered a failure on the Void Serpent's collapse spell and then crashed; it needs repair before it can validate all boss encounters in the built file. Passing unit tests is not a substitute for that end-to-end check.
- Boss themes and mobile/Safari behavior have not been independently verified by listening or testing on those devices. A browser wallpaper is not automatically an operating-system live wallpaper; that requires a separate host.

## Skills and methodology

Both games were developed iteratively with AI coding agents and human direction. The PixelFX catalog and local source provide the rendering foundation; each game adds its own simulation, art, audio, controls and build process.

Endless Township was built with Claude Code (Opus 5.6). Its characters were drawn with OpenAI's image generator, through Codex. For Endless Battle:

- **PixelFX skill and library:** reference for the effects catalog, rendering APIs and workflows for composing pixel-art animations.
- **Claude Code:** implementation and iterative fixes, including character rendering, boss encounters, battlefield presentation and effects integration. Claude Code was run with the Fable 5.2 model and high-effort settings for several development tasks.
- **Codex / GPT:** used for parts of the implementation and iteration alongside Claude Code.
- **Testing and browser QA:** automated Node tests exercise simulation, rendering and audio behavior; browser checks supplement them with offline loading and interface checks. Test-driven development was requested during feature work, but the project history does not establish a strict red-green cycle for every feature.
- **Hermes Agent:** coordinated the work, ran checks and delivered the standalone artifact.

Its development sequence was broadly: build the autonomous duel and procedural scenes; add sound, music and statistics; introduce dimensional bosses and arenas; expand the roster and distant battle; integrate the PixelFX effect catalog; then repair regressions, run tests and bundle the result. Automated checks provide useful evidence, not a guarantee that every visual and audio combination has been manually reviewed.

## Repository layout

```text
Endless Township.html     Endless Township, built: open it to play
Endless Battle.html       Endless Battle, built: open it to watch
index.html                The live site: a copy of Endless Battle.html
township/                 Township source, tests, build tools and guides
  js/sim/                 The town, its people, dungeons and fights
  js/packs/               Content: monsters, shops, heroes, towns...
  js/render/, js/models/  3D pixel-art drawing
  js/ui/                  Panels, saved games, the fight view
  docs/, HANDOFF.md       How to add content, design, state of the work
wallpaper/                Wallpaper source, tests and build tools
  js/engine/              Combat, effects and world simulation
  js/render/              Character, battlefield and effects rendering
  js/audio/               Music and sound synthesis (Township uses it too)
  tests/                  Automated tests
  tools/                  Standalone builder and browser checks
src/                      PixelFX source modules, with PixelFX's own license
tools/, docs/             PixelFX's tools, effect catalog and authoring guide
LICENSE                   This repository's license
src/LICENSE, NOTICE.md    PixelFX's MIT license and attributions
```

The more detailed [Endless Battle](wallpaper/README.md) guide is available when the source is included, but parts of its boss and browser-check documentation describe an earlier two-boss version and may be out of date.

## Credits and license

Built using [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx). This repository's license is [LICENSE](LICENSE). PixelFX, in `src/`, `tools/` and `docs/`, is under its own MIT license: see [src/LICENSE](src/LICENSE) and [NOTICE.md](NOTICE.md). Preserve those notices when redistributing the build.
