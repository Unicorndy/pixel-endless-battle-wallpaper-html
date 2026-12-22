# Adding things to the game

Everything in the game is a plain object in a **pack**. You never touch the engine to add a monster, a boss, a shop, a villager, an
adventurer class, an item, a dungeon or a town.

**The quickest way:** copy what you need from `js/packs/example/index.js`. It has one of nearly everything and the tests keep it working.

## Three steps

1. Write a pack, for example `js/packs/harbour/index.js`:
   ```js
   export const harbour = {
     id: "harbour", name: "The harbour",
     mobs: { crab: { name: "Rock crab", rig: "spider", look: { body: "#d9653f", size: 0.8 }, hp: 40, atk: 8, def: 5, speed: 1.4, xp: 10, gold: 9, basic: "splat", text: "Sideways is a direction." } },
   };
   ```
2. Add it to the list in `js/packs/index.js`: `export const PACKS = [base, harbour];`
3. Check and build:
   ```
   node --test township/tests/content.test.js     # says in words what is misspelt or missing
   node township/tools/build.mjs
   ```

A later pack may replace something from an earlier one by using the same id. Old saves keep working when content is added or removed.

To see the example pack in the game without changing anything: `node township/tools/build.mjs --example /tmp/example.html`.

## A monster: `mobs`

| Field | Meaning |
|---|---|
| `rig` | the body: `biped blob quad flyer spider ghost golem tree eye serpent dragon cap mimic crab kraken turret` |
| `look` | colours and options for that body (below); `size` 1 is a person |
| `hp atk def` | at level 1. The dungeon's level scales them |
| `speed` | tiles a second. `keep`: how far a ranged fighter stays away. `fly`: height off the ground |
| `basic` | the ability used when nothing else is ready |
| `abilities` | other abilities by id |
| `xp gold` | for one kill at level 1 |
| `gifts` | what it does by itself (see "Champions and gifts") |
| `hidden` | `true`: never met as an enemy (a companion, a turret, a borrowed shape), so left out of the codex |

It appears once a dungeon lists it: `mobs: [{ id: "crab", w: 4, from: 2 }]` (`w` how common, `from` first floor).

**Looks.** Only `body` matters for most bodies; other colours are worked out if you leave them out.
- `biped`: `cloth trim skin hair hat weapon offhand beard ears cape robe apron armor coat tail fin`. A colour may be a list, and each person gets one.
  - Hats: `none bun cap straw helm hood wizard mitre horns feather wide wings top crown tricorn skull antlers fur crest goggles long`
  - Weapons: `sword dagger axe club mace warhammer wrench hammer pick hoe staff cane spear scythe bow gun lute fists claws`
- Others: `body dark belly legs mark wing horn fin core eye glow` as the body has them. See the base pack for examples of each.

## A boss: `bosses`

As a monster, plus `title`, `enrage` (below this share of health it speeds up) and `music` (`regent frost plague serpent moth`; left out: the usual
boss music). List it in a dungeon's `bosses`. With several, they take turns each time the dungeon is cleared. Give it `hp` of about 800 to 1,400
and `atk` 17 to 26, then run `node township/tools/duel.mjs <dungeon>` to see how long the fight lasts and who wins.

A boss is introduced from close by, with its name and `title` on the screen. Nothing needs to be set for that.

## An ability: `abilities`

```js
bubble: { name: "Bubble burst", kind: "area", range: 3, radius: 1.4, cd: 8, windup: 0.6, power: 1.2,
          status: { id: "slow", t: 3, p: 0.7 }, pri: 3, fx: { area: "nature/acid-splash" }, sfx: "bite" }
```
- `kind`: `melee shot area chain heal buff dash drain summon` (what each does is at the top of `js/packs/base/combat.js`)
- `power` multiplies the fighter's attack. `cd` and `windup` are seconds. Higher `pri` is tried first.
- `when`: `{ hpBelow, allyBelow, foes }` limits when it is used.
- `fx`: pixelfx effects from the repository's `docs/CATALOG.md`: `cast` on the caster, `travel` with the projectile, `hit` on each target, `area` once on the spot. An id, or `{ id, scale, y }`.
- `sfx`: `slash thud clang bow gun fire ice zap holy dark boom roar bite heal`
- `status`: `burn poison bleed frozen slow stun curse rage haste ward regen heroic charmed inked`, for `t` seconds with chance `p`. New ones go in `statuses`. A status with `form: "<mob>"` lends the fighter that mob's body and moves while it lasts (the druid's bear).
- `summon`: `{ mob, n, life, max, near }`. `life`: seconds it stays. `max`: how many one caster may have. `near: "foes"` puts it among the enemies.

## An adventurer class: `classes`

As a monster (always a `biped`), plus `role` (`front` or `back`), `rank` (the town rank that attracts them: 0 camp to 5 capital), `w` (how
common), `icon`, and abilities that unlock by level: `[{ id: "ambush", lvl: 2 }]`. `pet: "<mob>"` gives them a companion. `traits` are the quirks individual adventurers have.

## A villager: `villagers`

`{ name, look, lines: ["Fresh today."] }`. `{town}` in a line becomes the town's name. A building with `villager: "fishmonger"` dresses its
staff that way. Give a villager `w` and some newcomers without a job will look like that too.

## A shop or any other building: `buildings`

```js
fishmonger: {
  name: "Fishmonger", icon: "fish", category: "trade", size: [3, 2], cost: { gold: 130, timber: 12 }, rank: 0,
  workers: 1, villager: "fishmonger", craft: 14,
  services: [{ type: "shop", sells: ["boots", "potion"], time: 3, slots: 2 }],
  text: "Boots, soup and pearls.",
  kit: { walls: "plank", wall: "#9cc4cf", roof: "gable", roofColor: "#2d5fa8", h: 1.3, sign: "fish", props: ["awning:#4aa3e8", "barrels"] },
}
```

| Field | Meaning |
|---|---|
| `category` | the tab in the Build panel: `homes trade adventure works beauty`, or your own in `categories` |
| `size` | tiles, `[wide, deep]`; the door is in the middle of the front |
| `workers` | villagers needed. None there: it is shut |
| `craft` | seconds to make one item of tier 1 |
| `homes`, `beds` | room for villagers and for adventurers |
| `produce` | goods a day, `{ food: 20 }` |
| `beauty`, `max`, `unique`, `open` | how pretty; how many; only one; people walk on it (a farm, a market) |
| `tower`, `guards` | an ability it fires at raiders; guards it posts |

**Services**, and an example of each: `shop` (weaponsmith), `rest` (inn), `heal` (temple), `fun` (tavern), `train` (training yard), `guild`
(bigger parties, bounties), `revive` (temple), `trade` (market).

**A shop sells every item of the slots it names**, whichever pack the item is from.

Two buildings follow rules of their own: `shows: true` (relics nobody carries are on show, `js/sim/relics.js`) and `ring: true` (tournaments, `js/sim/arena.js`).

**The look needs no modelling.** `kit`:
- `walls`: `timber plank stone brick marble`. `roof`: `gable hip cone dome flat`. `h`: wall height. `sign`: an icon, carved in 3D
- `props`: `chimney dormer awning lanterns barrels crates bench tables flowers woodpile forge anvil dummy pots steps banners board columns crystal`; some take a colour, `"awning:#e2474b"`
- `base`, instead of a house: `hall temple tower watch farm market arena training lumber quarry herbs well lamp flowers oak bench fountain statue obelisk`
- `parts` and `marks`: your own shapes, as in `models` below

## An item: `items`

`{ name, slot, tier, price, cost: { ore: 4 }, icon, color }` and what it does: `atk def hp crit` for gear, `heal` (0 to 1) for potions.
- Slots so far: `weapon armor charm potion`. **A new word makes a new slot**; adventurers wear one item in each. A shop must sell it.
- Tiers go from 1 to 6. A shop of level n sells tiers up to 2n, so give each slot something at tier 1 or 2.
- New materials go in `resources`: `{ name, icon, start, color }`. They need a source: a building's `produce` or a dungeon's `loot`.

## A relic: `items` with `relic: true`

```js
old_claws_ring: { name: "Old Claw's Ring", slot: "charm", tier: 3, price: 900, relic: true, glow: true, boss: "oldclaw", atk: 6, def: 5,
                  gifts: [{ on: "low", below: 0.35, cd: 30, status: { id: "ward", t: 5 } }], does: "Wards its owner when they are badly hurt.", icon: "fish", color: "#d9653f" }
```
- There is one of each in a town, and no shop sells it. `boss`: only that boss carries it. `from`: a dungeon, or a list. Neither: any dungeon that reaches level `lvl`.
- `does` says in words what `gifts` do. `color` also lights whoever carries it.

## Champions and gifts: `champions`

`{ name, text, w, color, tint, size, mul: { hp, atk, def, speed, haste }, fx, gifts }`. **Any** monster can turn up as any champion, so one entry is a
new version of every monster in the game. `tint` is how much of `color` it takes on.

Monsters, champions and relics share `gifts`, a list of `{ on, p, cd, ... }`:

| Part | Values |
|---|---|
| `on` | `hit` (they strike), `struck`, `kill`, `low` (health under `below`), `fight` (one begins), `die` |
| `p`, `cd` | chance, seconds between |
| what it does | `status: { id, t }`, `heal`, `leech`, `thorns` (shares), `use: "<ability>"`, `rise` (gets up again once), `split` (falls apart into smaller ones) |
| `who` | `self foe party foes`, with `radius` |

## A side room: `rooms`

What a party may find between two fights. The top of `js/packs/base/rooms.js` lists every field.

```js
rockpool: { name: "Rock pool", icon: "fish", w: 2, dungeons: ["seacave"], things: [{ m: "barrel", x: 3, z: 0, s: 1.4 }], at: [2, 0], stay: 1.2,
            outcomes: [{ w: 3, res: { pearls: 4 }, sfx: "coin", tone: "good", text: "{hero} came back with pearls" }, { w: 1, foe: { id: "crab", n: 2 }, tone: "bad", text: "{hero} was not alone in there" }] }
```
- `w` how often, `from` the first floor, `max` in one run, `dungeons` only in these.
- `things`: models standing there; the first is what the room is about. `foes`: a fight first. `npc`: somebody is there.
- One of `outcomes` is picked by weight. `skill: { classes, p }` with an outcome marked `skill: true`: those classes do better.
- To see it at once: "Looking at it", near the end.

## A dungeon: `dungeons`

```js
seacave: {
  name: "The Drowned Stair", levels: [3, 9], floors: 4, rooms: 2, theme: "tide", entrance: "seacave_mouth", icon: "fish",
  chart: { rank: 1, gold: 200 }, mobs: [{ id: "crab", w: 4 }], bosses: ["oldclaw"], loot: { ore: 2, pearls: 2 }, pace: 14,
  at: { fernvale: { angle: 92, r: 22.5 } }, text: "Two hundred steps.",
}
```
- `levels`: monsters on the first and last floor. `chart`: what opening it takes (left out: open from the start; also `bosses: 3`). `pace`: threat a day
- `at`: where it lies in existing towns. 0 degrees is lower right, 90 lower left. Keep `r` at 22 or more and 30 degrees or so from the others and from the gate (52)
- `theme`: a room style from `themes`, or your own: colours, torch light, and `props` scattered along the walls (names of `models`). `lava`, `water` or `floating` change what lies round the floor; `fx` is an effect that keeps coming up from it
- `entrance`: a model

## A town: `towns`

An island grown from a `seed`: `palette`, `hills`, `forest`, a `river` or `lake`, the `sites` of its dungeons, `gold` to start with and
`difficulty`. Copy `saltmere` from the example pack and change the numbers. Rivers bend around the middle by themselves. The tests
check that there is room to build and a way to every dungeon. It appears on the new-game screen.

## Models and icons

- `icons`: 12 rows of 12 letters; the letters are colours, listed in `js/packs/base/icons.js`.
- `models`: `{ parts: [{ p, at: [x, y, z], size: [w, h, d], c: "#colour", m: material }], marks: [...] }`. `at` is the middle of the part's base.
  - Shapes: `box gable hip cone cyl ball wedge dome`
  - Materials: `plain planks brick stone shingle thatch leaf rock window cloth metal glow tile bark water flower plaster lava dirt bone`
  - Marks: `{ kind: "light", at, color, r, k }`, `{ kind: "smoke", at }`

## The rest

- `events` (letters): `{ title, who, text, icon, w, when: { rank, day, gold, built }, choices: [{ label, need, effects, then }] }`. Effects: `gold`, any resource, `renown mood influence threat`, `hero: { cls, levels }`.
- `objectives` (goals, in order): `{ id, text, who, say, check, reward }`. `who` (a speaker) explains the goal with `say` when it comes up, and praises the player when it is met. Checks: `built stat rank boss bossIn charted beauty heroLevel all`.
- `perks`: `bonus` keys are `shop taxMood craft build produce beauty atk hp xp`.
- `powers`: effects `damage heal status mood festival`; `who: "friends" | "foes"`.
- `ranks`: `claim` (radius of the town's land), `visitors`, `need`.

## Somebody who speaks: `speakers` and `scenes`

```js
speakers: { mudge: { name: "Mudge", role: "Harbour cat", art: portraits.mudge, face: [105, 68], color: "#6db8f2", voice: "talkPip", praise: ["Fish for everyone!"] } },
scenes: { oldclaw_wakes: { on: "boss", when: { boss: "oldclaw" }, key: true, lines: [{ who: "mudge", mood: "alarm", text: "That is {boss}, {mayor}.", act: { label: "Watch", do: "watch" } }] } },
```

- **A new face:** draw a sheet as `art/README.md` says, save it as `art/sheets/mudge.png`, run `python3 township/tools/portraits.py`, and use `portraits.mudge`. `face` is the middle of the face in the portrait, in units: a portrait is about 160 units wide and 200 high (the `w` and `h` the tool prints), whatever its number of pixels.
- `act.do`, the button under a line: `goal goals panel build road walk move raid cup watch sound`.
- `voice`: `talkHigh talkMid talkLow talkPip`. Moods: `calm glad alarm`. `small: true` stands in the middle of the title screen.
- A scene is told when its moment `on` comes and everything in `when` matches, once in each town unless `again: true`. The first scene in the list that fits wins, so put the particular before the general.

| `on` | `when` may ask for |
|---|---|
| `start`, `back` | |
| `raid:soon`, `raid:warn`, `raid:won`, `raid:lost` | `first great called d` |
| `run`, `run:lost` / `boss`, `run:cleared` | `d` / `boss` |
| `fallen` | `by`: `temple luck grave` |
| `rank`, `rank:ready` | `rank` |
| `champion`, `champion:beaten` | `champ foe d` |
| `room:<id>`, `ask` (a party asks what to do), `relic`, `relic:kept` | |
| `cup:call`, `cup:won` | |
| `sale`, `letter`, `hungry`, `perk`, `tip` (one a day) | `silent` (sound is off) |
| `help:build`, `help:heroes`, `help:dungeons`, `help:town`, `help:mayor`, `help:museum`, `help:arena` | asked for with the face on that panel |

- `lines` are told in order; `any: [[...], [...]]` picks one version. At most 215 letters a line. Words filled in: `{mayor} {town} {dungeon} {boss} {title} {hero} {rank} {n} {item} {champ} {foe}`. `touch` is the wording for fingers.
- `hold: true` stops the clock until it is read (use it rarely). `key: true` is told even to players who chose "Main moments".
- `act.do`: `goal goals panel build road raid watch cup sound`, with `id` where it needs one. `then`: a scene to follow.

## Looking at it

`node township/tools/moments.mjs <folder>` writes saves in the middle of something: `treasure trap shrine rescue pedlar den champions boss kraken ask town cup`. Then
`node township/tools/shots.mjs <pictures> <folder>/den.json 1280x720 'name:G.watch("run1"); run(2)'` takes a picture. For a new room or boss, add a line to `moments` in that file:
`rockpool: room("rockpool", "seacave", OLD, 9)`.

## Something no field can do

New *behaviour* (a new kind of ability, service or check) is a small addition to the engine:

| New | Where |
|---|---|
| kind of ability | `land()` in `js/sim/combat.js` |
| service in a building | `choose()` and `finishVisit()` in `js/sim/people.js` |
| goal check, letter effect, power effect | `js/sim/progress.js` |
| body | a function in `RIGS`, `js/render/rigs.js` (or `creatures.js` for the odd ones) |
| what a gift can do | `spark()` in `js/sim/combat.js` |
| what a side room can do | `resolve()` in `js/sim/delve.js` |
| kind of content | `KINDS` in `js/core/registry.js` |
