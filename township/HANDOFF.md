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

Fifth request, same day: raids never came in play, the music was not exciting, and characters drawn with Codex should pop up to explain quests, raids, goals and
missions. Done: raids keep a calendar (`raidClock` in `js/sim/delve.js`), six new pieces (`js/audio/music.js`), six characters (`js/packs/base/story.js`, `js/talk.js`,
`art/README.md`).

Sixth request, same day: the characters should follow the style of a sample picture (painted anime, glossy hair, gold filigree, crystals, dappled light). Done: all six redrawn, Liora now an elf.
Only the painting style was taken: they stay fully dressed. Words used: `art/README.md`.

Seventh request, same day: commit and push the above (done), then start on **"Deeper Dungeons"**. Done, all of it: side rooms (`js/packs/base/rooms.js`), champions, 21 relics
(`js/packs/base/relics.js`), the Sunken Temple and its Kraken, five monsters, four adventurers (Paladin, Druid, Beastmaster, Engineer), arena and museum, a party's question to the mayor,
boss entrances, heavier hits, slow motion, glow. *Not* asked for or approved yet, only offered: a quest board, sieges, wonders, an Endless Rift, a Clockwork Tower.

Eighth request, same day: sending the mayor somewhere meant opening the mayor's panel, which then covered the map; find a better way. And buildings should be movable. Done:
the mayor's face stays on the map (key F) and opens no panel; a press on open ground walks at any time; on small screens the other boxes step aside while a spot is chosen.
Buildings move from their own panel, or many at once with "Rearrange the town" (key X). `check.mjs hand handphone handside handtablet` does all of it with real presses and drags.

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
| Raids follow a calendar; threat only sets their size, their origin and how early they come | with threat alone, busy parties kept it low for ever: test towns saw 1 to 3 raids an hour, the first after 7 to 46 minutes. Now the first is on day 4, then one about every 3 days |
| What people say is content (`speakers`, `scenes`, and `who`/`say` on goals); who speaks when is `js/talk.js`, with no page in it | lines can be added like monsters, and are tested without a browser |
| Portraits are smooth paintings, three pixels to a unit, embedded (1.2 MB; the built file is 3.1 MB) | the user asked for the painted anime style after seeing pixel art portraits. The town stays pixel art. The game is still one file that fetches nothing |
| Side rooms, champions and relics are content packs too; one champion entry is a new version of every monster | the most variety for the least to write, and it can be added to like the rest |
| A party asks the mayor only while the page is listening (`sim.listening`) and decides for itself after a while | the game never stalls on a question, and towns played with no screen behave the same |
| A tournament bout is a real fight in a zone laid over the arena in town | no second set of rules, and it is seen where it happens |
| Moving a building is free and instant, the town hall included | the user wants to rearrange freely; a price would punish tidying up. Refused only during the fighting of a raid, and for an arena during its tournament |
| A plain press on open ground walks the mayor; a press on a building still opens it, unless the mayor's button is on | walking needs no button at all where there is ground, and the button makes the whole map a target |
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

In the base game: 33 monsters, 6 kinds of champion, 10 bosses, 15 classes, 13 villagers, 28 buildings, 19 goods, 21 relics, 7 dungeons, 6 kinds of side room, 3 towns, 6 ranks, 13 letters, 33 goals, 6 characters with 3 moods each and 54 scenes.

## Commands (from the repository root)

| Command | Does |
|---|---|
| `node township/tools/build.mjs` | writes the built file. **Run after every change** |
| `node --test township/tests/` | content, rules, saves, what people say, music, long games, build |
| `node township/tools/check.mjs [mouse dungeon touch shelf scroll swipe fingers sideways tablet talk talkphone talkside talktablet deeper deeperphone deeperside deepertablet impact hand handphone handside handtablet saves]` | plays the built page with real clicks and taps |
| `node township/tools/moments.mjs <dir> [name ...]` | writes saves in the middle of something: a side room, champions, a boss's entrance, a question, a tournament |
| `python3 township/tools/portraits.py` | turns `art/sheets` into the portraits the game embeds (needs Pillow; about 20 s) |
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

- Codex draws pictures without a sandbox of its own here only if told to use its picture tool and nothing else: `codex exec -s read-only -c 'approval_policy="never"'`. The picture lands in
  `~/.codex/generated_images/<session id>/`. The prompts are in `art/README.md`.
- The check scripts silence the characters (`guide: "off"`), except the four `talk` parts: a box that waits for the player stops the clock and would stall them.
- New music cannot be listened to here. It was measured instead: beats a second, loudness, tune notes against their chords, notes dropped for lack of voices.

- WebGL wipes the canvas after each frame: a picture for a save must be read in the same step it is drawn (`grab` in `app.js`).
- `#ui > * { pointer-events: none }` outranked `.panel`, so the wheel fell through panels to the map and nothing scrolled. Checks that scroll from script
  cannot see this: use real wheel and touch events over plain text, and leave over half a second between wheel turns.
- Browsers merge quick finger movements into one event, and Chrome drops a tap within about 0.1 s of a swipe. The first movement of a drag must
  count, and checks must pause like a person.
- Moving an element in the page resets its scrolling. `patch()` in `js/ui/dom.js` takes out what has gone first, so that an open panel stays put.
- A class name is shared by the whole page: a new `.tag` once moved the title's `p.tag`, and the speech box's `.who` threw every name in the fight view into the bottom left corner
  (in the version pushed as `8b92fbc`). Scope new styles to their panel; `check.mjs deeper` now looks at the names.
- At most two `check.mjs` commands at a time. With ten browsers open one page got no graphics ("Program:" and an empty message), which is the machine, not the game.
- A portrait forgets what it is not told: champions looked ordinary in the codex until `champ` was passed through `picture()` in `stage.js`.

- On a slow page the timer for a hold can run before the finger's lift is heard, so a quick tap was taken for a hold. `lift` in `app.js` now compares the events' own times with `HOLD`.
- `check.mjs` must let the view come to rest (`settle`) before it picks a spot to press, and choose one with nothing over it.

## Known limits and ideas

- Saves in the account were tested against a stand-in database, not yet by playing the online copy on two devices.
- Frame rate on a real graphics card has not been measured, only software drawing.
- Names that show when a mouse rests on an icon have no touch version.
- Not tried in Safari or Firefox, or on a real phone (phone layouts were checked in Chromium at phone sizes).
- Gold piled up late before the arena and museum (about 100,000 after 80 minutes); not measured again since. Wonders would be something grand to spend it on.
- The forge and rift bosses are beyond what a bot reaches in 80 minutes. They are covered by `duel.mjs`, not by long play.
- Ideas: weddings and families, trade routes between towns, hero quests.
