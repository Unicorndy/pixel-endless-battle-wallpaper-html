# Endless Battle

An autonomous pixel-art battle wallpaper built with [PixelFX](https://github.com/patch-gg/pixelfx). Heroes and monsters fight successive duels: when one falls, a new fighter takes their place. Every ten normal defeats, a dimensional gate opens and both sides join forces against a powerful neutral boss.

**Watch rather than play:** the combatants make their own decisions. The wallpaper runs locally in a browser without external assets or a server.

## Watch it

Download and open `Endless Battle.html` in a modern browser. Music and sound effects are off by default; use the MUSIC and SOUND controls to enable them. Browsers may require a click or key press before playing audio.

### Publish on GitHub Pages

1. Create a GitHub repository and upload `Endless Battle.html` as **`index.html`** at the repository root. Upload this `README.md` as well; retain the relevant `LICENSE` and `NOTICE.md` files for attribution.
2. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select the branch containing `index.html`, and choose `/ (root)`.
3. Save and wait for deployment. For a typical project repository, the site will be available at `https://<username>.github.io/<repository>/`. GitHub displays the actual URL on the Pages settings screen.

The HTML is self-contained: you do not need to upload the source folders for the wallpaper to run. Upload them if you also want visitors to browse, build, or modify the source. No live demo URL is included until the site is deployed.

## Features

- **Endless duels:** heroes and horde fighters rotate into the fight; the survivor keeps their remaining health. Ordinary deaths and replacements no longer trigger a battlefield change or full-screen transition. Boss gate transitions remain, and the battlefield changes when a boss is defeated.
- **Five dimensional bosses:** the Meridian Regent, Vesper the Star Eater, Hrimgard the Frost Titan, Ouroth the Void Serpent, and Morbus the Plague Colossus. Each has its own arena, resistances, attacks, summoned minions, and synthesized theme.
- **Expanding roster:** includes ninja, necromancer, gunslinger and valkyrie heroes, and minotaur, gargoyle, elder treant, vampire lord and gorgon queen enemies.
- **A war beyond the duel:** distant armies, banners, siege engines and projectiles provide atmospheric background action without affecting combat. Toggle it under Settings.
- **PixelFX showcase:** all 244 catalog effects are included in the build and mapped to appropriate event categories. Shuffled selections add variety to attacks, impacts, spells, arrivals, deaths, weather and wildlife. Effects are decorative and can be disabled under Settings for performance. Inclusion and mapping do not mean every effect has been visually inspected in a live game.
- **Evolving scenery:** changing battlefields, seasons, day and night, weather, destructible props, fantasy skies and distant landmarks.
- **Synthesized audio:** five selectable battle scores, five boss themes and combat effects, generated locally with the Web Audio API.
- **Settings and statistics:** adjust speed, weather, display, motion and sound; show live battle statistics or hide the interface. Preferences are stored locally where the browser permits.

## Controls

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

From the repository root, with Node.js 18 or later and npm installed:

```sh
npm ci
node --test wallpaper/tests/
node wallpaper/tools/build-standalone.mjs
```

The build writes `Endless Battle.html` at the repository root. To serve the modular development version instead:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
# Open http://127.0.0.1:8000/wallpaper/
```

Serve the repository root because the development version imports modules from `src/`. The standalone HTML does not need this server. Browser restrictions may affect persistence of local settings on `file://` pages.

### Verification and limitations

- The local Node test suite passed **180 tests** with no failures or skips on December 4, 2026. Re-run it after making changes. The boss-arena dissolve test isolates the transition by disabling showcase effects; it does not verify the combined appearance with those effects enabled.
- The rebuilt standalone file was opened offline in a browser with no reported page errors or external resource requests.
- The separate `--rift` browser-check mode encountered a failure on the Void Serpent's collapse spell and then crashed; it needs repair before it can validate all boss encounters in the built file. Passing unit tests is not a substitute for that end-to-end check.
- Boss themes and mobile/Safari behavior have not been independently verified by listening or testing on those devices. A browser wallpaper is not automatically an operating-system live wallpaper; that requires a separate host.

## Skills and methodology

This project was developed iteratively with AI coding agents and human direction. The PixelFX catalog and local source provide the rendering foundation; the wallpaper adds its own simulation, character art, battlefield layers, audio, controls and build process.

- **PixelFX skill and library:** reference for the effects catalog, rendering APIs and workflows for composing pixel-art animations.
- **Claude Code:** implementation and iterative fixes, including character rendering, boss encounters, battlefield presentation and effects integration. Claude Code was run with the Fable 5.2 model and high-effort settings for several development tasks.
- **Codex / GPT:** used for parts of the implementation and iteration alongside Claude Code.
- **Testing and browser QA:** automated Node tests exercise simulation, rendering and audio behavior; browser checks supplement them with offline loading and interface checks. Test-driven development was requested during feature work, but the project history does not establish a strict red-green cycle for every feature.
- **Hermes Agent:** coordinated the work, ran checks and delivered the standalone artifact.

The development sequence was broadly: build the autonomous duel and procedural scenes; add sound, music and statistics; introduce dimensional bosses and arenas; expand the roster and distant battle; integrate the PixelFX effect catalog; then repair regressions, run tests and bundle the result. Automated checks provide useful evidence, not a guarantee that every visual and audio combination has been manually reviewed.

## Repository layout

```text
Endless Battle.html       Standalone build; publish a copy as index.html
wallpaper/                Wallpaper source, tests and build tools
  js/engine/              Combat, effects and world simulation
  js/render/              Character, battlefield and effects rendering
  js/audio/               Music and sound synthesis
  tests/                  Automated tests
  tools/                  Standalone builder and browser checks
src/                      PixelFX source modules
LICENSE, NOTICE.md        License and attribution information
```

The more detailed [Endless Battle](wallpaper/README.md) guide is available when the source is included, but parts of its boss and browser-check documentation describe an earlier two-boss version and may be out of date.

## Credits and license

Built using [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx). See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for license terms and third-party attribution. Preserve those notices when redistributing the build.
