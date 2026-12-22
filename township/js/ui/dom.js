// The interface is a function of the game's state: panels describe themselves with h() a few times a second, and patch() changes only
// what differs, so buttons keep their hover and inputs keep their focus.

/** h("button.big", { onclick }, "Text", child, [children]) */
export function h(tag, props, ...kids) { if (props === null || typeof props !== "object" || Array.isArray(props) || props.tag) { kids.unshift(props); props = {}; } const [name, ...cls] = tag.split("."); const list = []; const push = (k) => { if (Array.isArray(k)) k.forEach(push); else if (k !== null && k !== undefined && k !== false && k !== true && k !== "") list.push(typeof k === "object" ? k : String(k)); }; kids.forEach(push); return { tag: name || "div", cls: cls.join(" "), props, kids: list }; }

const setProp = (el, k, v, was) => {
  if (k.startsWith("on")) { (el.__h ??= {})[k] = v; if (!was) el.addEventListener(k.slice(2), (e) => el.__h[k]?.(e)); } else if (k === "style") { if (v !== was) el.style.cssText = v ?? ""; } else if (k === "value") { if (document.activeElement !== el || el.type === "range") { if (el.value !== String(v)) el.value = v; } } else if (k === "checked" || k === "disabled" || k === "open") el[k] = !!v; else if (v === false || v === null || v === undefined) el.removeAttribute(k); else if (v !== was) el.setAttribute(k, v === true ? "" : v);
};
function make(v) { if (typeof v === "string") return document.createTextNode(v); const el = document.createElement(v.tag); el.__v = { tag: v.tag, props: {}, kids: [], key: v.props.key, cls: "" }; update(el, v); return el; }
function update(el, v) {
  const was = el.__v, cls = [v.cls, v.props.class].filter(Boolean).join(" "); if (cls !== was.cls) el.className = cls;
  for (const k in was.props) if (!(k in v.props) && k !== "key" && k !== "class") k.startsWith("on") ? (el.__h[k] = null) : k === "disabled" || k === "checked" ? (el[k] = false) : k === "style" ? (el.style.cssText = "") : el.removeAttribute(k);
  for (const k in v.props) if (k !== "key" && k !== "class" && k !== "value") setProp(el, k, v.props[k], was.props[k]); patch(el, v.kids); if ("value" in v.props) setProp(el, "value", v.props.value, was.props.value); el.__v = { tag: v.tag, props: v.props, key: v.props.key, cls };
}
/** Make el's children match the list. Children with the same key (or, lacking keys, the same place and tag) are kept.
 *  What has gone is taken out first, so what stays is not moved: moving a panel in the page would throw its scrolling back to the top. */
export function patch(el, kids) {
  const old = [...el.childNodes], byKey = new Map(); for (const n of old) if (n.__v?.key !== undefined) byKey.set(n.__v.key, n); let i = 0; const used = new Set();
  const next = kids.map((v) => {
    let n = null; if (typeof v !== "string" && v.props.key !== undefined) n = byKey.get(v.props.key); else { while (i < old.length && (used.has(old[i]) || old[i].__v?.key !== undefined)) i++; n = old[i]; }
    const fits = n && !used.has(n) && (typeof v === "string" ? n.nodeType === 3 : n.__v?.tag === v.tag); if (!fits) n = make(v); else if (typeof v === "string") { if (n.data !== v) n.data = v; } else update(n, v); used.add(n); if (!(typeof v !== "string" && v.props.key !== undefined) && fits) i++;
    return n;
  });
  for (const n of old) if (!used.has(n)) n.remove(); next.forEach((n, at) => { if (el.childNodes[at] !== n) el.insertBefore(n, el.childNodes[at] ?? null); });
}
