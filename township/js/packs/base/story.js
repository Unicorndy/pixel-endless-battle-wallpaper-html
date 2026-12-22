// The people who speak to the mayor, and what they say when. The pictures come from art/sheets by way of tools/portraits.py.
import { portraits } from "./portraits.js";

// art: { w, h, calm, glad, alarm }: pictures, all of one size. face: the middle of the face in them, in units of w and h. small: stands in the middle on the title screen. voice: the sound of their talking (audio/sound.js). praise: what they say when a goal of theirs is met.
export const speakers = {
  steward: { name: "Elowen", role: "Your steward", art: portraits.steward, face: [100, 54], color: "#7fd89a", voice: "talkHigh", praise: ["Beautifully done, {mayor}!", "I have already underlined it twice in the ledger.", "That is exactly what I hoped you would do."] },
  captain: { name: "Captain Rowan", role: "Captain of the guard", art: portraits.captain, face: [98, 44], color: "#ff8a72", voice: "talkLow", praise: ["That's how it's done!", "The guard salutes you, {mayor}.", "Now we have something to shout about."] },
  priestess: { name: "Liora", role: "Keeper of the temple", art: portraits.priestess, face: [96, 55], color: "#9fd4ff", voice: "talkHigh", praise: ["You have a kind heart, {mayor}.", "The whole town feels lighter for it.", "Thank you. Truly."] },
  merchant: { name: "Lucian", role: "Travelling merchant", art: portraits.merchant, face: [96, 80], color: "#ffcf4a", voice: "talkMid", praise: ["Wonderful! I can hear the coins from here.", "A pleasure doing business near you.", "Marvellous. May I put my name on it?"] },
  guildmaster: { name: "Sable", role: "Guildmaster", art: portraits.guildmaster, face: [101, 50], color: "#a99cff", voice: "talkMid", praise: ["Ha! I had money on you.", "They will be telling that one in the tavern for years.", "Not bad, {mayor}. Not bad at all."] },
  mascot: { name: "Pip", role: "Town mascot, self-appointed", art: portraits.mascot, face: [105, 68], small: true, color: "#ffab5c", voice: "talkPip", praise: ["Yay! Yay! Yay!", "I helped! I mostly watched. But I helped!"] },
};

// on: the moment. when: { key: value } that must match it (first, great, called, id, rank...). Each is told once in a town, unless again: true.
// hold: the game waits until it is read. key: told even to players who asked for the main moments only. any: one of several, by chance.
// {mayor} {town} {dungeon} {boss} {title} {hero} {rank} {n} {item} {champ} {foe} are filled in. touch: the wording for players using fingers.
// act: a button. do: goal, goals, panel, build, road, raid, cup, watch or sound (G.act in app.js). then: another scene to follow with.
// Scenes are looked through in order, and the first that fits is told: put the particular before the general.
export const scenes = {
  // ---- the first minutes
  welcome: { on: "start", hold: true, key: true, then: "look", lines: [
    { who: "steward", mood: "glad", text: "Welcome, {mayor}! I'm Elowen, your steward. {town} is one hall, one fire and a great many hopes. I look after the hopes." },
    { who: "steward", text: "Here is how a town grows. Adventurers go down into the dungeons and come back with gold. They spend it in your shops, and you keep a share." },
    { who: "steward", text: "So they need a town worth coming back to. Cottages bring villagers, and villagers run the shops. Shall we start with two?", act: { label: "Build a cottage", do: "goal", id: "o_home" } },
  ] },
  look: { on: "-", lines: [{ who: "mascot", mood: "glad", text: "Hi! I'm Pip! Drag to look around, use the wheel to zoom, and press Q or E to spin the whole island. Click the ground and you walk there!", touch: "Hi! I'm Pip! Drag to look around, pinch to zoom, and twist two fingers to spin the whole island. Tap the ground and you walk there!" }] },
  back: { on: "back", key: true, lines: [
    { who: "steward", mood: "glad", text: "There you are, {mayor}! I'm Elowen, your steward. I'll be telling you what the town needs, and the others will speak up for themselves." },
    { who: "steward", text: "Lost track of what to do next? Press my face beside the goals and I'll go through them with you.", act: { label: "What now?", do: "goals" } },
  ] },

  // ---- raids
  soon_first: { on: "raid:soon", when: { first: true }, key: true, lines: [
    { who: "captain", text: "Captain Rowan, at your service. My scouts have counted torches near {dungeon}. We'll have a raid on our hands within the day." },
    { who: "captain", text: "Every adventurer in town will fight beside us. A watchtower would help more than I do, and it eats less.", act: { label: "See the watchtower", do: "build", id: "watchtower" } },
  ] },
  soon_great: { on: "raid:soon", when: { great: true }, again: true, key: true, lines: [{ who: "captain", mood: "alarm", text: "Bad news from {dungeon}. They have a warlord now, and a proper army. Save your influence, {mayor}. We'll need your powers." }] },
  warn_called: { on: "raid:warn", when: { called: true }, again: true, key: true, any: [
    [{ who: "captain", mood: "glad", text: "You blew the horn at them? On purpose? I like you, {mayor}. Here they come!", act: { label: "Show me", do: "raid" } }],
    [{ who: "captain", mood: "alarm", text: "{dungeon} has answered! Half as much again for the spoils, if we live to count them.", act: { label: "Show me", do: "raid" } }],
  ] },
  warn_first: { on: "raid:warn", when: { first: true }, hold: true, key: true, lines: [
    { who: "captain", mood: "alarm", text: "Raiders from {dungeon}! Don't panic, {mayor}. I tried it once and it doesn't help." },
    { who: "captain", text: "The town fights by itself, but you can turn it. Your powers are at the bottom of the screen: Rally makes everyone in the circle hit harder. Click the ground to walk into the fight yourself.", touch: "The town fights by itself, but you can turn it. Your powers are at the bottom of the screen: Rally makes everyone in the circle hit harder. Tap the ground to walk into the fight yourself." },
    { who: "captain", mood: "alarm", text: "Beat every last one and the spoils are ours. To the gates!", act: { label: "Show me", do: "raid" } },
  ] },
  warn_great: { on: "raid:warn", when: { great: true }, again: true, key: true, any: [
    [{ who: "captain", mood: "alarm", text: "This is the great raid! See the big one at the front? That's the warlord. Everything you have, on that one!", act: { label: "Show me", do: "raid" } }],
    [{ who: "captain", mood: "alarm", text: "A warlord marches out of {dungeon}! Ring every bell we own, and borrow some!", act: { label: "Show me", do: "raid" } }],
  ] },
  warn: { on: "raid:warn", again: true, key: true, any: [
    [{ who: "captain", mood: "alarm", text: "Raiders from {dungeon}! Shutters down, swords up!", act: { label: "Show me", do: "raid" } }],
    [{ who: "captain", mood: "alarm", text: "I count more torches than last time. Good. I was getting bored.", act: { label: "Show me", do: "raid" } }],
    [{ who: "captain", mood: "alarm", text: "{dungeon} is on the move again. To arms!", act: { label: "Show me", do: "raid" } }],
    [{ who: "mascot", mood: "alarm", text: "Lots of feet! Lots and lots of feet, coming from {dungeon}! Captain! CAPTAIN!", act: { label: "Show me", do: "raid" } }],
  ] },
  won_first: { on: "raid:won", when: { first: true }, key: true, lines: [
    { who: "captain", mood: "glad", text: "They're running! Did you see that? {town} stood its ground, and the spoils are ours." },
    { who: "captain", text: "They'll be back every few days. The more threat a dungeon gathers, the more of them come, so keep parties going down there." },
    { who: "captain", text: "And if you can't wait, open Dungeons and call them out yourself. It pays half as much again.", act: { label: "Dungeons", do: "panel", id: "dungeons" } },
  ] },
  won_great: { on: "raid:won", when: { great: true }, again: true, key: true, lines: [{ who: "captain", mood: "glad", text: "The warlord is down! I have never been so tired or so happy. Drinks are on you, {mayor}." }] },
  won: { on: "raid:won", again: true, any: [
    [{ who: "captain", mood: "glad", text: "And stay out! That's {n} raids beaten now. I'm painting them on the gate." }],
    [{ who: "steward", mood: "glad", text: "We held! I counted the spoils twice, once for the ledger and once for fun." }],
    [{ who: "mascot", mood: "glad", text: "We won! I bit one! On the boot! It was very brave of me!" }],
  ] },
  lost: { on: "raid:lost", again: true, key: true, lines: [
    { who: "captain", mood: "alarm", text: "They took what they wanted and left. We were too few, {mayor}. More beds bring more swords, and towers never sleep." },
    { who: "steward", text: "Anything in ruins can be mended: press the building, then Repair." },
  ] },

  // ---- dungeons
  run_first: { on: "run", key: true, lines: [
    { who: "guildmaster", text: "I'm Sable. I'll be your guildmaster, once you build me a guild. The first party has just gone down into {dungeon}." },
    { who: "guildmaster", mood: "glad", text: "You can watch them fight, room by room, and use your powers down there too. They pretend not to notice. They notice.", act: { label: "Watch them", do: "watch" } },
  ] },
  boss_first: { on: "boss", key: true, lines: [{ who: "guildmaster", mood: "alarm", text: "They've reached the bottom, {mayor}. {boss}, {title}, is awake. This is the fight they'll sing about, one way or the other.", act: { label: "Watch", do: "watch" } }] },
  beaten_first: { on: "run:cleared", key: true, lines: [{ who: "guildmaster", mood: "glad", text: "{boss} is beaten! The dungeon settles deeper and stronger after this, so the next visit is worth more. Somebody buy that party a drink." }] },
  run_lost: { on: "run:lost", lines: [{ who: "guildmaster", mood: "alarm", text: "Nobody walked out of {dungeon}. Better blades and full potion bags would have changed that. Let's look at your shops.", act: { label: "Shops", do: "build", id: "apothecary" } }] },
  carried: { on: "fallen", when: { by: "luck" }, lines: [
    { who: "priestess", mood: "alarm", text: "{mayor}? I'm Liora. {hero} was carried home barely breathing. This time it was luck. It isn't always." },
    { who: "priestess", text: "Build me a temple when the town is a hamlet, and I promise I will call back everyone who falls.", act: { label: "See the temple", do: "build", id: "temple" } },
  ] },
  grave: { on: "fallen", when: { by: "grave" }, key: true, lines: [{ who: "priestess", mood: "alarm", text: "{hero} isn't coming back, {mayor}. I lit a lantern for them. With a temple here, I could have done more than that.", act: { label: "See the temple", do: "build", id: "temple" } }] },

  // ---- running the town
  sale: { on: "sale", lines: [
    { who: "merchant", mood: "glad", text: "Your first sale! Lucian, travelling merchant, enchanted to meet you. Part of every coin spent here is yours." },
    { who: "merchant", text: "You set the taxes in Town. Too much and they sulk, too little and you do. Fifteen percent is a friendly number.", act: { label: "See the taxes", do: "panel", id: "town" } },
  ] },
  letter: { on: "letter", lines: [{ who: "steward", text: "A letter for you! Somebody always wants something. Read it when you have a moment: every answer costs a little and changes a little.", act: { label: "Read it", do: "panel", id: "letter" } }] },
  ready: { on: "rank:ready", again: true, key: true, lines: [{ who: "steward", mood: "glad", text: "{mayor}, it's time! {town} is ready to become a {rank}. I have been practising the speech in the cupboard.", act: { label: "Do it", do: "panel", id: "town" } }] },
  rank_top: { on: "rank", when: { rank: 5 }, key: true, lines: [{ who: "steward", mood: "glad", text: "The capital. {mayor}, when I came here there was a hall and a fire. Look at it now. Just look." }, { who: "mascot", mood: "glad", text: "I always knew! I told EVERYONE! Can I have a statue?" }] },
  rank: { on: "rank", again: true, key: true, lines: [{ who: "steward", mood: "glad", text: "{town} is a {rank}! {n}" }] },
  hungry: { on: "hungry", lines: [{ who: "steward", mood: "alarm", text: "The larder is nearly empty, {mayor}. Hungry villagers grumble, then they pack. A farm would settle it.", act: { label: "Build a farm", do: "build", id: "farm" } }] },
  perk: { on: "perk", lines: [{ who: "steward", mood: "glad", text: "You're getting good at this! You've earned a perk point. Spend it under Mayor: trade, building or valour.", act: { label: "Choose a perk", do: "panel", id: "mayor" } }] },

  // ---- Pip's advice, one a day
  // ---- deeper: what a party meets on the way (told while it is being watched), champions, relics, the arena
  ask_first: { on: "ask", key: true, lines: [
    { who: "guildmaster", text: "They have stopped, {mayor}, and they want to know what you think. Push on, and your trust makes them fight harder for a while. Rest, and they heal, if nothing finds the fire. Turning back is no shame." },
    { who: "guildmaster", text: "Say nothing and they decide for themselves. If you would rather they never asked, there is a box for it in the menu." },
  ] },
  champion_first: { on: "champion", lines: [{ who: "guildmaster", mood: "alarm", text: "That is no ordinary {foe}, {mayor}. A {champ} one. We call them champions: harder to kill, and they pay like four of the others.", act: { label: "Watch", do: "watch" } }] },
  champion_beaten: { on: "champion:beaten", lines: [{ who: "captain", mood: "glad", text: "They brought the champion down! Every monster has a version like that somewhere, {mayor}. The deeper you go, the more of them have heard of us." }] },
  relic_first: { on: "relic", key: true, lines: [
    { who: "guildmaster", mood: "glad", text: "{hero} has found {item}! That is a relic, {mayor}. There is one of it in the world, and it does things by itself. Look at the colour of it." },
    { who: "priestess", text: "It stays with {hero} for as long as it is of use. What nobody carries we keep safe, and one day we could show it. A museum, perhaps, when {town} is a town." },
  ] },
  relic_kept: { on: "relic:kept", lines: [{ who: "priestess", text: "They brought {item} home in a blanket. Nobody down there could use it, so I have put it away safely. Not under my bed." }] },
  room_treasure: { on: "room:treasure", lines: [{ who: "mascot", mood: "glad", text: "A chest! A CHEST! Open it, open it, open it! Sable says some of them bite, but I think Sable is just jealous." }] },
  room_trap: { on: "room:trap", lines: [{ who: "guildmaster", text: "Mind the floor. Rogues, rangers, monks and engineers see such things coming. Everybody else finds out." }] },
  room_shrine: { on: "room:shrine", lines: [{ who: "priestess", text: "That shrine is older than {town}, and it still listens. Whatever it gives them lasts the whole way down." }] },
  room_rescue: { on: "room:rescue", lines: [{ who: "captain", mood: "alarm", text: "Somebody is locked up down there! Clear the room and get that cage open. They'll come home with our people, and like as not they'll stay." }] },
  room_pedlar: { on: "room:pedlar", lines: [{ who: "merchant", mood: "glad", text: "Is that... it is. My cousin! Potions at the bottom of the world, at very nearly fair prices. He charges your sales tax, {mayor}. I saw to it." }] },
  room_den: { on: "room:den", lines: [{ who: "guildmaster", mood: "alarm", text: "A champion's den. Gold at the back, trouble at the front. It is always that way round." }] },
  cup_first: { on: "cup:call", key: true, lines: [{ who: "captain", mood: "glad", text: "Tournament day! They all want to know who is best, and the whole town has come to find out. Whoever is nearly down yields, so nobody gets hurt. Much.", act: { label: "Watch", do: "cup" } }] },
  cup_won: { on: "cup:won", lines: [{ who: "captain", mood: "glad", text: "{hero} takes the cup! There's another every few days. In the arena you set the price of a seat, and you can put up a purse to hold one at once. A big purse draws a big crowd." }] },
  tip_codex: { on: "tip", lines: [{ who: "mascot", text: "There is a book of all the monsters! And one page for the swords with names, and where they are hiding. I drew in it a bit.", act: { label: "Codex", do: "panel", id: "codex" } }] },
  tip_sound: { on: "tip", when: { silent: true }, lines: [{ who: "mascot", text: "It's so quiet! Did you know we have a band? They have DRUMS. Can we turn them on? Please?", act: { label: "Music on", do: "sound" } }] },
  tip_move: { on: "tip", lines: [{ who: "mascot", text: "Did you know you can pick a house up and put it down somewhere else? With the people still in it! They think it's great. It doesn't cost a thing.", act: { label: "Rearrange", do: "move" } }] },
  tip_walk: { on: "tip", lines: [{ who: "mascot", text: "Lost yourself between the roofs? I do that all the time. Press your own face, down in the corner, and I'll find you!", act: { label: "Find me", do: "walk" } }] },
  tip_road: { on: "tip", lines: [{ who: "mascot", text: "Everyone walks faster on a road! Even me, and my legs are this long. Lay some between the hall, the shops and the gates.", act: { label: "Lay a road", do: "road" } }] },
  tip_bounty: { on: "tip", lines: [{ who: "guildmaster", text: "Want my people in one dungeon and not another? Post a bounty. Nothing sharpens courage like a round number.", act: { label: "Dungeons", do: "panel", id: "dungeons" } }] },
  tip_beauty: { on: "tip", lines: [{ who: "priestess", text: "Gardens and lamps are not a luxury, {mayor}. People stay where it is lovely, and they grumble less about the taxes.", act: { label: "Something pretty", do: "build", id: "garden" } }] },
  tip_save: { on: "tip", lines: [{ who: "mascot", text: "I buried a copy of the town in the garden! That's a joke. It saves itself. But you can keep your own copies too, look!", act: { label: "Saved games", do: "panel", id: "saves" } }] },
  tip_goods: { on: "tip", lines: [{ who: "merchant", text: "Raise a shop to the next level and it sells finer goods. Finer goods, finer prices. I weep with joy just saying it." }] },
  tip_speed: { on: "tip", lines: [{ who: "mascot", text: "If you press the 2x and 4x buttons everybody runs! It's very funny! You can also stop time, but then nobody plays with me." }] },

  // ---- asked for: the face beside a panel's name
  help_museum: { on: "help:museum", again: true, lines: [
    { who: "priestess", text: "A relic goes to whoever it helps most. The ones nobody carries are on show here, and visitors pay each morning to see them. The bosses' heads are the draw, I'm afraid." },
    { who: "priestess", text: "You can lend a relic to somebody in town, or call one back. They hand it over. They do sigh, though." },
  ] },
  help_arena: { on: "help:arena", again: true, lines: [
    { who: "captain", text: "Four fight, two by two, and then the winners. It costs you nothing, and the tickets are yours. Fighters learn from every bout, so I'd call it training if nobody were cheering." },
    { who: "captain", text: "Cheap seats fill up and people go home happy. Dear seats bring more gold until they bring nobody. A purse draws a bigger crowd, but it comes out of the treasury." },
  ] },
  help_build: { on: "help:build", again: true, lines: [
    { who: "steward", text: "Everything you can put up is here, sorted by what it's for. Homes bring villagers, inns bring adventurers, trade brings gold." },
    { who: "steward", text: "Pick one, choose a green spot, and it's done. Shops and camps need workers, so keep a cottage ahead of them." },
  ] },
  help_heroes: { on: "help:heroes", again: true, lines: [
    { who: "guildmaster", text: "These are your adventurers. They choose their own fights, buy their own gear and spend their own money. Yours, mostly, by the end of the night." },
    { who: "guildmaster", text: "Good beds, good beer and fair taxes keep them. Need somebody today? Hire from the list, once we have a guild." },
  ] },
  help_dungeons: { on: "help:dungeons", again: true, lines: [
    { who: "guildmaster", text: "Every dungeon has its own creatures, its own treasure and its own boss at the bottom. Parties pick one that suits their level." },
    { who: "guildmaster", mood: "alarm", text: "Watch the threat. It climbs on its own and falls each time a room is cleared. High threat means more raiders at your gates." },
    { who: "captain", text: "Raiders come every few days in any case, and every third raid has a warlord. If you feel ready, call them out: beating them then pays half as much again." },
  ] },
  help_town: { on: "help:town", again: true, lines: [
    { who: "steward", text: "The town book! At the top is what we need for our next rank. Each rank brings more land, new buildings and braver visitors." },
    { who: "merchant", text: "Below are the taxes, my favourite chapter. And the accounts, my favourite ending." },
  ] },
  help_mayor: { on: "help:mayor", again: true, lines: [
    { who: "steward", text: "This page is about you, {mayor}. Meeting goals, winning raids and growing the town all make you better at your job." },
    { who: "steward", text: "Each level brings a perk point, and some bring a new power. Powers cost influence, which comes back with time." },
  ] },
};
