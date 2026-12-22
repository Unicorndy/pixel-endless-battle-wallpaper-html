// Saved games: a list of { id, kind, game, name, town, rank, day, ... , at, pic } and, for each, the whole town packed small.
// They are kept in this browser, and also in the player's own Claude account when the page is open there (attach). Nothing here knows
// about the page or the game: storage and the account's database are handed in, so tests/saves.test.js can run it in Node.
//
//   kind: "mine"  saved by hand, under a name          "quick" the K key, one for each town
//         "day"   made at the start of each day, the last KEEP_DAYS of them for a town
//         "left"  where the player was when they loaded or founded something else, one for each town

const INDEX = "endless-township:saves", BODY = "endless-township:saves:", GONE = "endless-township:saves-gone";
export const KEEP_DAYS = 4;

// ---------------------------------------------------------------- packing: 230 KB of town becomes about 40
const toText = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function pack(text) { if (typeof CompressionStream === "undefined") return `j:${text}`; return `z:${toText(await through(new TextEncoder().encode(text), new CompressionStream("gzip")))}`; }
export async function unpack(body) { if (body.startsWith("j:")) return body.slice(2); if (!body.startsWith("z:")) throw new Error("This save can't be read"); return new TextDecoder().decode(await through(toBytes(body.slice(2)), new DecompressionStream("gzip"))); }

export class Saves {
  constructor(storage = null, now = () => Date.now()) { this.disk = storage; this.now = now; this.mem = new Map(); this.account = null; this.trouble = false; this.onChange = () => {}; this.chain = Promise.resolve(); this.metas = []; this.reread(); }

  // ---------------------------------------------------------------- this browser, or memory for what it will not keep
  read(k) { if (this.mem.has(k)) return this.mem.get(k); try { return this.disk?.getItem(k) ?? null; } catch { return null; } }
  readJson(k, or) { try { return JSON.parse(this.read(k)) ?? or; } catch { return or; } }
  /** True if the browser kept it. Otherwise it lives as long as the page does. */
  write(k, v) { try { if (this.disk) { this.disk.setItem(k, v); this.mem.delete(k); return true; } } catch { /* full, or off */ } this.mem.set(k, v); return false; }
  drop(k) { this.mem.delete(k); try { this.disk?.removeItem(k); } catch { /* storage is off */ } }
  /** The list as another tab may have left it, with what only this page holds (loose). */
  reread() { const loose = this.metas.filter((m) => m.loose), list = this.readJson(INDEX, []); this.metas = [...(Array.isArray(list) ? list : []).filter((m) => m?.id && m.kind && !loose.some((l) => l.id === m.id)), ...loose]; }
  /** A save the browser had no room for is not listed there: the one it was to replace still is, so the list never promises what is not kept. */
  index() { return this.write(INDEX, JSON.stringify(this.metas.map((m) => (m.loose ? m.was : m)).filter(Boolean))); }
  /** Try job until it works, giving up the oldest automatic saves one by one. A save made by hand is never given up. */
  squeeze(job, spare = null) { if (job()) return true; if (!this.disk) return false; for (const o of this.list().reverse()) if (o.kind === "day" && o.id !== spare && !o.loose) { this.forget(o.id); if (job()) return true; } return false; }

  /** Newest first. */
  list() { return [...this.metas].sort((a, b) => b.at - a.at); }
  find(id) { return this.metas.find((m) => m.id === id) ?? null; }
  newest(ok = () => true) { return this.list().find(ok) ?? null; }

  /** Keep a town. meta: { id, kind, ... }; an old save with the same id is replaced. Returns { ok, why, sent }: sent resolves to true once it is in the account too. */
  async put(meta, text) {
    const m = { ...meta, at: meta.at ?? this.now() }, body = await pack(text), key = BODY + m.id; this.reread(); const old = this.find(m.id), was = old?.loose ? old.was : old, gone = this.readJson(GONE, []); if (gone.includes(m.id)) this.write(GONE, JSON.stringify(gone.filter((g) => g !== m.id)));
    this.metas = this.metas.filter((o) => o.id !== m.id); this.metas.push(m); const kept = this.squeeze(() => this.index() && this.write(key, body), m.id); if (!kept) { this.mem.set(key, body); m.loose = true; m.was = was ?? null; this.index(); } this.onChange();
    const sent = this.account ? this.queue(async () => { await this.send(m, body); await this.catchUp(); }).then((ok) => { this.onChange(); return ok; }) : Promise.resolve(false);
    return kept || (await sent) ? { ok: true, sent } : { ok: false, sent, why: "This browser would not keep the save. It lasts until you close the page: copy the town as text to be safe." };
  }
  /** Keep the start of a day, and let the oldest of that town go. */
  async checkpoint(meta, text, most = KEEP_DAYS) { const r = await this.put({ ...meta, kind: "day" }, text); for (const o of this.list().filter((m) => m.kind === "day" && m.game === meta.game).slice(most)) await this.remove(o.id); return r; }
  /** The town in a save, as text. */
  async text(id) {
    let body = this.read(BODY + id); if (body === null && this.account) { const snap = await this.account.bodies.doc(id).get(); body = snap.exists ? snap.data().body : null; }
    if (!body) throw new Error("That save is no longer there"); return unpack(body);
  }
  forget(id) { this.metas = this.metas.filter((m) => m.id !== id); this.drop(BODY + id); this.index(); }
  async remove(id) {
    this.reread(); const m = this.find(id); this.forget(id); this.onChange(); if (!m?.up && !this.account) return;
    this.write(GONE, JSON.stringify([...new Set([...this.readJson(GONE, []), id])])); if (this.account) { await this.queue(() => this.sweep()); this.onChange(); }
  }

  // ---------------------------------------------------------------- the player's account
  /** One thing at a time, and a failure never reaches the game: the browser's copy is still there. */
  queue(job) { const next = this.chain.then(async () => { try { await job(); this.trouble = false; return true; } catch { this.trouble = true; return false; } }); this.chain = next; return next; }
  async send(m, body) {
    const { up, loose, was, ...plain } = m; void up; void loose; void was; await this.account.bodies.doc(m.id).set({ body }); await this.account.metas.doc(m.id).set(JSON.parse(JSON.stringify(plain)));
    this.reread(); const now = this.find(m.id); if (!now || now.at !== m.at) return; now.up = this.account.id; if (now.loose) { delete now.loose; delete now.was; try { this.disk?.removeItem(BODY + m.id); } catch { /* storage is off */ } } this.index();
  }
  /** Send what was saved while the account was away. */
  async catchUp() { for (const m of [...this.metas]) { const body = m.up ? null : this.read(BODY + m.id); if (body) await this.send(m, body); } }
  async sweep() { for (const id of this.readJson(GONE, [])) { await this.account.metas.doc(id).delete(); await this.account.bodies.doc(id).delete(); this.write(GONE, JSON.stringify(this.readJson(GONE, []).filter((g) => g !== id))); } }
  /** Join the saves here with those in the account: the newer of two copies wins, and what was deleted on another device goes here too. */
  async attach(db, id) {
    const account = { id, metas: db.collection(`data/users/${id}`), bodies: db.collection(`data/users/${id}/saves/bodies`) };
    let snap; try { snap = await account.metas.get(); } catch { this.trouble = true; this.onChange(); return false; }
    this.reread(); this.account = account; const gone = new Set(this.readJson(GONE, [])), far = new Map(snap.docs.filter((d) => d.exists && d.data()?.kind && !gone.has(d.id)).map((d) => [d.id, d.data()])), sure = !snap.metadata?.fromCache;
    for (const m of [...this.metas]) { const f = far.get(m.id); if (f ? f.at > m.at : sure && m.up === id) this.forget(m.id); }
    for (const [k, f] of far) if (!this.find(k)) this.metas.push({ ...f, id: k, up: id });
    this.index(); this.onChange(); await this.queue(async () => { await this.sweep(); await this.catchUp(); }); this.onChange(); return true;
  }
}
