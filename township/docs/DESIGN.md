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

## Side rooms, champions, relics, the arena
- A run is a chain of rooms (`goOn` in `delve.js`): after a won fight `sideRoom` may open one of `rooms`; its `outcomes` are applied there. `run.trail` is the list of rooms so far, `run.tale` what happened in them. Both are shown in the fight view and in the result.
- `crown(sim, m, kind)` turns a monster into a champion. `giftsOf` gathers what a fighter's nature, champion's mark and relics do; `spark` carries it out. A spark never sets off another.
- `askMayor` stops a party at the end of what it planned, badly hurt, or at a boss's door, but only while `sim.listening` is true: the page sets it (setting `ask`), tools and tests do not, so towns played by a bot decide for themselves. `decide(id, "on" | "rest" | "back")` answers; with no answer they choose.
- `S.relics[id]` says who holds a relic. `relics.js` hands it to whom it suits best; the museum can lend it and call it back.
- A bout is a real fight in the zone `"arena"`, whose places are those of the building in town, so the stage draws it in the town (`here(zone)`). Whoever is nearly down yields; nobody falls.

## Walking the mayor, moving buildings
- `G.tool` in `app.js` is what the next press on the map does: `null`, `{k:"build"}`, `{k:"road"}`, a power, `{k:"walk", to}` or `{k:"move", id, stay, rot, at}`. `stay` is "Rearrange": after one building the next can be taken. `dropTool`, `putBack` and `stopTool` end them.
- `walk(x, y)` in `app.js` decides where a press sends the mayor: a roof means that building's door, a dungeon its mouth. `moveMayor` in `sim.js` goes as near as anybody can get when the spot itself is walled in.
- `canMove` and `moveBuilding` in `sim/town.js` use the same rules as `canPlace`, which is told where the building stands now (`was`) so that it is not in its own way. The building keeps its id, so its goods, staff and guests stay with it; those on their way there plan again.
- The stage does not draw `ui.lifted` where it stands; the ghost shows it in the hand, and pale plates mark the old place.

## Watching fights
- `Lens` in `render/stage.js` is the small window. `app.js` draws it into the hole the interface leaves (`.lens`), every other frame.
- `ui/fight.js` has the window's frame, the party, the enemies, and `tell`, which turns an event into a line of the account.
- `deeds(run, hero)` in `delve.js` counts from `run.base`, the hero's lifetime totals when they went in.

## Picture
- Real 3D drawn at about 640 x 360 and enlarged without smoothing: shadows, then colour/normal/depth, then light with outlines and banding, then effects.
- Models have no textures: the shader draws brick, planks, shingles and so on at 16 dots to the tile.
- Glow: the light and effect passes also write what shines into a second picture; it is softened at half size and added at the end (`spill` in `renderer.js`), more at night. Setting `glow`.
- `weigh(e)` in `stage.js` stops the clock for a moment on a heavy blow, `tempo()` slows it when a boss falls, `entrance()` moves the camera to a boss and back. Setting `shake` ("Heavy hits") turns the first two off. The small window does none of it.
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
- With side rooms and champions (measured 2026-12-22, bots): in the first six minutes over 12 towns 34 adventurers fell (37 before), 7 of 116 runs were lost (4 of 115 before). In 24 minutes a town meets about 45 champions, one a run, finds 6 or 7 of the 21 relics, and brings home 6 to 9 travellers. The first side room comes after 1 to 3 minutes, the first relic after 2 to 6.
- The Kraken at its level: 46 s, won. The bosses met first are beaten after 8 to 13 minutes.
- Raids (`RAID` in `js/sim/delve.js`, in days): the first at 3.7, then every 2.5 to 3.5, sighted 0.8 ahead, at least 1.25 apart, or called out 0.6 after the last. Size is 60% for the first, then 90% plus threat / 220, and 35% more for a great raid. The warlord is 6 levels up with three times the health.
