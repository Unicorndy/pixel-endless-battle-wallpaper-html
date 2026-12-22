# How it fits together

```
packs (data) -> Registry -> Sim (state + rules, no screen) --events--> Stage (3D) + Sound + interface
                                   ^------------ commands (build, pave, tax, chart...) -----------'
```

| Folder | What | Rule |
|---|---|---|
| `js/packs/` | all content, as plain objects | no logic |
| `js/core/` | registry with `validate()`, random numbers, small maths | |
| `js/sim/` | the game: map, town, people, dungeons, fights, progress | never touches the page or the renderer; runs in Node |
| `js/models/` | buildings, props and rooms from a few words | makes part lists only |
| `js/render/` | WebGL2 renderer, bodies, pixelfx layer, scenes | reads the state, never changes it |
| `js/ui/` | panels, top bar, map labels, title | calls the simulation's commands |
| `js/audio/` | the wallpaper's audio engine with new scores | |
| `js/saves.js` | the list of saved games, packing, the copy in the account | knows neither page nor game; storage is handed in |
| `js/app.js` | input, clock, when to save, wiring | |

## Simulation
- `Sim.S` is plain JSON: a save is `JSON.stringify(S)`. Everything else is worked out from it (`town.layout`).
- Fixed steps of 0.1 s. A day is 120 s. Random numbers come from the state, so the same seed and orders give the same town.
- Zones: `"town"`, `"run<N>"` for a party's dungeon room, `"limbo"` for the fallen. `combat.js` fights the same way in all of them.
- Commands return `{ ok, why }`; `why` is shown to the player as it is.
- An adventurer picks the best-scoring thing to do (`choose` in `people.js`) and shows it as a thought.
- `suit` in `delve.js` picks their dungeon: depth, threat, bounty, company, and a pull towards a boss nobody has beaten yet.
- Buildings may never wall in a door or a dungeon (`cutOff` in `town.js`). Anyone walled in anyway is moved to the hall (`rescue`).

## Saves
- `endless-township:save` is the town being played, written whole and at once every 30 s and when the page closes. It is what "Continue" loads.
- `endless-township:saves` lists every other save (name, day, picture and so on); `endless-township:saves:<id>` holds each town, gzipped to about 30 KB.
- Kinds: `mine`, `quick` (`quick-<game>`), `day` (`day-<game>-<day>`), `left` (`left-<game>`). `S.game` tells towns apart.
- When the browser is full, the oldest `day` saves go first. A save made by hand is never dropped. What still does not fit lasts while the page is open, and the player is told.
- In the account: `data/users/<id>/<save>` for the list, `data/users/<id>/saves/bodies/<save>` for the towns. The newer copy wins; a deletion made offline is remembered (`saves-gone`) and carried out later; an unsure answer never deletes anything.

## Watching fights
- `Lens` in `render/stage.js` is the small window. `app.js` draws it into the hole the interface leaves (`.lens`), every other frame.
- `ui/fight.js` has the window's frame, the party, the enemies, and `tell`, which turns an event into a line of the account.
- `deeds(run, hero)` in `delve.js` counts from `run.base`, the hero's lifetime totals when they went in.

## Picture
- Real 3D drawn at about 640 x 360 and enlarged without smoothing: shadows, then colour/normal/depth, then light with outlines and banding, then effects.
- Models have no textures: the shader draws brick, planks, shingles and so on at 16 dots to the tile.
- A pixelfx effect is simulated once and recorded; every later use replays the recording. That is what makes dozens at once affordable.

## Who says what, and the music

- `js/talk.js` holds a queue of scenes. `hear()` in `app.js` turns events into moments (`talk.tell("raid:warn", e)`); `talk.watch()` looks once a second for things that have become true (a first sale, an empty larder).
- A raid warning goes to the front of the queue. Small talk waits while something is being built, or a panel is open on a small screen. What a town has been told is in its save (`S.heard`).
- `js/ui/talk.js` draws the box; between redraws `type()` adds letters. `style.css`: `--k` is how many screen pixels one unit of a portrait takes, 1 or 2. Portraits are smooth (`image-rendering: auto`), everything else in the interface is pixel art.
- `mood()` in `app.js` names the moment and `scoreFor()` in `audio/music.js` picks the piece. Pieces are laid out by `band()`: sections of chords, a tune, how full the band is. Notes marked `hi` play only when `stir()` is 0.5 or more.
- The wallpaper's audio engine is used as it is, with room for 80 voices instead of 48: the new pieces drop drums at 48.

## Numbers and balance
- Growth by level: `stats` in `combat.js`. Common monsters are scaled by `MOB` there. XP: `xpFor` in `people.js`.
- What the tools showed on 2026-12-22, for a bot playing at normal speed:

| | Fernvale | Highfrost | Sunmere |
|---|---|---|---|
| first boss beaten by | 16 min | 24 min | 24 min |
| Village by | 32 min | 24 min | 24 min |
| City by | 48 min | 64 min | 64 min |
| different bosses at 80 min | 4 | 4 | 3 |

- Boss fights at matching level last 16 to 80 s. A party three levels short loses to the first two bosses.
- Raids (`RAID` in `js/sim/delve.js`, in days): the first at 3.7, then every 2.5 to 3.5, sighted 0.8 ahead, at least 1.25 apart, or called out 0.6 after the last. Size is 60% for the first, then 90% plus threat / 220, and 35% more for a great raid. The warlord is 6 levels up with three times the health.
