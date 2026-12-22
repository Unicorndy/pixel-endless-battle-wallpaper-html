// The content registry. Everything that exists in the game (mobs, bosses, adventurer classes, villagers, buildings, items, dungeons,
// towns, abilities...) is a plain object with an id, held here by kind. Content arrives in packs; the base game is itself a pack, so
// a new pack can do anything the base game does. validate() explains every broken reference in words.

/**
 * What each kind must have, and which of its fields point at other content.
 * need: required fields. refs: { path: kind }; a path may step through arrays ("mobs[].id") and into maps ("cost{}": keys are ids).
 */
export const KINDS = {
  icons: { need: ["art"], refs: {} },
  models: { need: [], refs: {} },
  abilities: { need: ["name", "kind"], refs: { "status.id": "statuses", "summon.mob": "mobs" }, fx: ["fx.cast", "fx.travel", "fx.hit", "fx.area"] },
  statuses: { need: ["name"], refs: { form: "mobs" }, fx: ["fx"] },
  mobs: { need: ["name", "rig", "hp", "atk", "basic"], refs: { basic: "abilities", "abilities[]": "abilities", "gifts[].use": "abilities", "gifts[].status.id": "statuses" }, fx: ["gifts[].fx"] },
  champions: { need: ["name", "text", "color"], refs: { "gifts[].use": "abilities", "gifts[].status.id": "statuses" }, fx: ["fx", "gifts[].fx"] },
  bosses: { need: ["name", "rig", "hp", "atk", "basic"], refs: { basic: "abilities", "abilities[]": "abilities", "adds[].id": "mobs" } },
  classes: { need: ["name", "look", "hp", "atk", "basic"], refs: { basic: "abilities", "abilities[].id": "abilities", pet: "mobs" } },
  traits: { need: ["name", "text"], refs: {} },
  villagers: { need: ["name", "look"], refs: { basic: "abilities" } },
  items: { need: ["name", "slot", "tier", "price"], refs: { icon: "icons", "cost{}": "resources", boss: "bosses", "gifts[].use": "abilities", "gifts[].status.id": "statuses" }, fx: ["gifts[].fx"] },
  resources: { need: ["name", "icon"], refs: { icon: "icons" } },
  buildings: { need: ["name", "icon", "size", "category", "cost"], refs: { icon: "icons", "cost{}": "resources", category: "categories", villager: "villagers", model: "models", "produce{}": "resources", tower: "abilities" } },
  categories: { need: ["name", "icon"], refs: { icon: "icons" } },
  dungeons: { need: ["name", "levels", "floors", "mobs", "bosses", "theme", "entrance"], refs: { "mobs[].id": "mobs", "bosses[]": "bosses", theme: "themes", entrance: "models", "loot{}": "resources", "at{}": "towns" } },
  rooms: { need: ["name", "icon", "outcomes"], refs: { icon: "icons", "things[].m": "models", "dungeons[]": "dungeons", "skill.classes[]": "classes", "outcomes[].icon": "icons", "outcomes[].turn": "models", "outcomes[].foe.id": "mobs", "outcomes[].status.id": "statuses", "outcomes[].res{}": "resources" }, fx: ["outcomes[].fx", "outcomes[].hit"] },
  themes: { need: ["floor", "wall", "light"], refs: {} },
  towns: { need: ["name", "size", "sites", "start"], refs: { "sites{}": "dungeons", "start[].def": "buildings" } },
  ranks: { need: ["name", "claim"], refs: {} },
  perks: { need: ["name", "text", "branch", "bonus"], refs: { icon: "icons" } },
  powers: { need: ["name", "icon", "cost", "cooldown", "effects"], refs: { icon: "icons" }, fx: ["fx.area", "fx.hit"] },
  events: { need: ["title", "text", "choices"], refs: { who: "speakers" } },
  objectives: { need: ["text", "check"], refs: { who: "speakers" } },
  speakers: { need: ["name", "role", "art"], refs: {} },
  scenes: { need: ["on"], refs: { "lines[].who": "speakers", then: "scenes" } },
};

/** Read every value at a path like "mobs[].id" or "cost{}". */
function read(obj, path) {
  let here = [obj];
  for (const raw of path.split(".")) {
    const list = raw.endsWith("[]"), keys = raw.endsWith("{}"), name = raw.replace(/\[\]|\{\}/, "");
    const next = [];
    for (const o of here) { const v = o?.[name]; if (v === undefined || v === null) continue; if (list) next.push(...v); else if (keys) next.push(...Object.keys(v)); else next.push(v); }
    here = next;
  }
  return here;
}

export class Registry {
  constructor() { this.kinds = new Map(Object.keys(KINDS).map((k) => [k, new Map()])); this.packs = []; }

  /** Add a pack: { id, name, <kind>: [defs] | { id: def }, ... }. Later packs may replace earlier definitions by id. */
  add(pack) {
    for (const [kind, defs] of Object.entries(pack)) {
      if (["id", "name", "about", "version"].includes(kind)) continue;
      const map = this.kinds.get(kind);
      if (!map) throw new Error(`Pack "${pack.id}": "${kind}" is not a kind of content. Kinds: ${Object.keys(KINDS).join(", ")}`);
      for (const [key, def] of Array.isArray(defs) ? defs.map((d) => [d.id, d]) : Object.entries(defs)) {
        if (!key) throw new Error(`Pack "${pack.id}": an entry in ${kind} has no id (${JSON.stringify(def).slice(0, 80)})`);
        map.set(key, { ...def, id: key, pack: pack.id });
      }
    }
    this.packs.push({ id: pack.id, name: pack.name ?? pack.id });
    return this;
  }
  has(kind, id) { return this.kinds.get(kind).has(id); }
  /** The definition, or an error that says what was asked for. */
  get(kind, id) {
    const d = this.kinds.get(kind)?.get(id);
    if (!d) throw new Error(`No ${kind} called "${id}"`);
    return d;
  }
  find(kind, id) { return this.kinds.get(kind)?.get(id); }
  all(kind) { return [...this.kinds.get(kind).values()]; }

  /** Every problem in the content, as sentences. effects: a Set of known pixelfx ids (left out: effect ids aren't checked). */
  validate(effects = null) {
    const out = [];
    for (const [kind, rule] of Object.entries(KINDS)) for (const def of this.all(kind)) {
      const at = `${kind}/${def.id}`;
      for (const f of rule.need) if (def[f] === undefined) out.push(`${at} is missing "${f}"`);
      for (const [path, target] of Object.entries(rule.refs)) for (const id of read(def, path)) {
        if (typeof id !== "string") { out.push(`${at}: ${path} should name one of ${target}`); continue; }
        const ok = target === "resources" && id === "gold" ? true : this.has(target, id);
        if (!ok) out.push(`${at}: ${path} names "${id}", which is not in ${target}`);
      }
      if (effects) for (const path of rule.fx ?? []) for (const v of read(def, path)) {
        const id = typeof v === "string" ? v : v.id;
        if (id && !effects.has(id)) out.push(`${at}: ${path} names the pixelfx effect "${id}", which does not exist (see docs/CATALOG.md)`);
      }
    }
    return out;
  }
}
