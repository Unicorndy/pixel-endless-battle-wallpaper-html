// The base game, as one content pack.
import { icons } from "./icons.js";
import * as combat from "./combat.js";
import * as town from "./town.js";
import * as places from "./places.js";
import { scenes, speakers } from "./story.js";
import { champions, rooms } from "./rooms.js";
import { relics } from "./relics.js";
import { models } from "../../models/index.js";

const { names, ...placesContent } = places;
export { names };
export const base = { id: "base", name: "Endless Township", icons, models, ...combat, ...town, ...placesContent, items: { ...town.items, ...relics }, champions, rooms, speakers, scenes };
