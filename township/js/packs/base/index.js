// The base game, as one content pack.
import { icons } from "./icons.js";
import * as combat from "./combat.js";
import * as town from "./town.js";
import * as places from "./places.js";
import { scenes, speakers } from "./story.js";
import { models } from "../../models/index.js";

const { names, ...placesContent } = places;
export { names };
export const base = { id: "base", name: "Endless Township", icons, models, ...combat, ...town, ...placesContent, speakers, scenes };
