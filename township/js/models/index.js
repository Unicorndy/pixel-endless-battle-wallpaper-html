// Every named model that isn't a building: name -> { make(seed) } giving { parts, marks }. A pack may add its own under `models`, either
// as { parts: [...], marks: [...] } (plain data, see docs/CONTENT.md) or as { make(seed) }.
import { entrances, props } from "./props.js";
export const models = Object.fromEntries(Object.entries({ ...props, ...entrances }).map(([id, make]) => [id, { make }]));
