# Endless Township: handoff notes

Read this first in a new session. It records the request, the decisions and the state of the work.

## The request (2026-12-22)

Build an improved, *playable* successor to Endless Battle: an isometric RPG town builder. The player is the mayor. Villagers and
adventurers are NPCs. Adventurers go to dungeons, earn gold, and buy weapons, potions and rest in town; the mayor taxes them and
grows the village into a city. Whole town visible, 3D pixel art look, pixelfx for special effects. Mobs, bosses, villagers, shops,
stores, towns and adventurers must be easy to add later. C++ allowed "if easier"; a better method was welcome. Record what matters in
Markdown, because sessions are wiped.

Second request, same day: saved games, so the player can load the last saved point, and a way to see how the adventurers are fighting
in the dungeons. Both done: see "Saving and loading" and "Watching the fights" in `README.md`.

Third request, same day: panels could not scroll and hid what was at the bottom. Fixed; `check.mjs scroll swipe` guards it. The root
`README.md` now presents both games.

Fourth request, same day: turn the map by touch, and make sure touch can do everything the keys can. Done: twist or buttons to turn, buttons to
zoom, hold to walk the mayor, Quick save in the menu. `check.mjs fingers sideways tablet` does each key's work by touch at three sizes. **A new
key needs a touch way too**: add both, and a line in that check (`byTouch` in `tools/check.mjs`) and in the menu's two lists (`menu` in `js/ui/panels.js`).

## Decisions

| Decision | Why |
|---|---|
| JavaScript + own WebGL2 renderer, not C++ | pixelfx is 244 effects in JS; C++ would mean porting them. One HTML file runs anywhere |
| Real 3D geometry drawn at low resolution (about 640x360) with outlines and banded light | this *is* the 3D pixel art look, and zoom/rotation/shadows/night lights come free |
| Simulation (`js/sim`) never touches the DOM or the renderer | runs under Node, so balance and saves are tested headless |
| Everything that is "a thing in the game" is plain data in a content pack (`js/packs`) | adding a mob or shop is one object, checked by `validate()` |
| pixelfx effects are simulated once per variant and replayed from recorded frames | a live effect costs 0.5 to 9 ms a step; a replay costs a texture upload |
| New folder `township/`; the wallpaper is untouched | the old build keeps working |
| Saves: browser storage first, the claude.ai account (`db`, private per person) as a second home | works as a plain file with no internet, and the online copy survives a cleared browser |
| The fight window is a second small `Stage` drawn by the same renderer | no second WebGL context; it costs about 7% of a frame |

## State (updated 2026-12-22): playable and complete; built and tested

Built file: `Endless Township.html` in the repository root.

In git: `main` of https://github.com/Unicorndy/pixel-endless-battle-wallpaper-html, which is **public** and is also a live site (https://unicorndy.github.io/pixel-endless-battle-wallpaper-html/).
`index.html` there is Endless Battle; keep it, or the site's front page goes. Rules for that repository: commit with the owner's GitHub no-reply
address, never their email; leave out pixelfx's gallery, its font and its `.github` workflow, which would replace the live site with pixelfx's
gallery. `LICENSE` is the owner's; pixelfx's is `src/LICENSE`, and the builds read that one.

The user's private copy online: (the link is in the owner's own notes) (only they can open it). To update it, publish the
built file as `index.html` to that same artifact, not a new one. It declares the capabilities `db` and `user` (for saves); keep both, or the
saves there stop reaching the account.

| Read | For |
|---|---|
| `README.md` | how to play, controls |
| `docs/CONTENT.md` | adding mobs, bosses, shops, villagers, adventurers, items, dungeons, towns |
| `docs/DESIGN.md` | how the code is laid out, balance numbers |

In the base game: 26 monsters, 9 bosses, 11 classes, 13 villagers, 26 buildings, 19 items, 6 dungeons, 3 towns, 6 ranks, 10 letters, 24 goals.

## Commands (from the repository root)

| Command | Does |
|---|---|
| `node township/tools/build.mjs` | writes the built file. **Run after every change** |
| `node --test township/tests/` | content, rules, saves, long games, build |
| `node township/tools/check.mjs [mouse dungeon touch shelf scroll swipe fingers sideways tablet saves]` | plays the built page with real clicks and taps |
| `node township/tools/duel.mjs [dungeon ...]` | how long fights last, who wins |
| `node township/tools/bot.mjs 60 fernvale 5` | plays an hour with no screen, prints how the town fared |
| `node township/tools/grow.mjs 14 fernvale 5 /tmp/town.json roads` | writes a grown town's save |
| `node township/tools/shots.mjs <dir> <save.json> 1280x720 'name:run(1)'` | screenshots. Two or three a run at most: software drawing is slow |

`dev/look.js` draws a save with no interface. The tools use the headless Chromium named in `tools/browser.mjs`.

## Lessons that cost time

- Late towns once stalled because shops got walled in by new buildings. `cutOff`, `canReach` and `rescue` in `sim/town.js` prevent it.
- Adventurers used to outgrow the first dungeon and never beat its boss, so the town could not rise. `glory` in `delve.js` `suit` draws them back.
- A river through the middle ruins a town. `sim/map.js` bends it away.
- Bosses are kind `"mob"` with `boss: true`: look them up in `bosses`, not `mobs`.
- Do not use `gallery/fonts/PatchPixel-Regular.woff2` (all rights reserved). `js/ui/font.js` makes the game's own lettering.

- WebGL wipes the canvas after each frame: a picture for a save must be read in the same step it is drawn (`grab` in `app.js`).
- `#ui > * { pointer-events: none }` outranked `.panel`, so the wheel fell through panels to the map and nothing scrolled. Checks that scroll from script
  cannot see this: use real wheel and touch events over plain text, and leave over half a second between wheel turns.
- Browsers merge quick finger movements into one event, and Chrome drops a tap within about 0.1 s of a swipe. The first movement of a drag must
  count, and checks must pause like a person.
- Moving an element in the page resets its scrolling. `patch()` in `js/ui/dom.js` takes out what has gone first, so that an open panel stays put.
- A class name is shared by the whole page: a new `.tag` once moved the title's `p.tag`. Scope new styles to their panel.

## Known limits and ideas

- Saves in the account were tested against a stand-in database, not yet by playing the online copy on two devices.
- Frame rate on a real graphics card has not been measured, only software drawing.
- Names that show when a mouse rests on an icon have no touch version.
- Not tried in Safari or Firefox, or on a real phone (phone layouts were checked in Chromium at phone sizes).
- Gold piles up late (about 100,000 after 80 minutes): something grand to spend it on would help.
- The forge and rift bosses are beyond what a bot reaches in 80 minutes. They are covered by `duel.mjs`, not by long play.
- Ideas: weddings and families, trade routes between towns, hero quests, a museum for boss trophies.
