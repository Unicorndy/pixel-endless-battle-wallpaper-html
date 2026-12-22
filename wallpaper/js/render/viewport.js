// How many art pixels the scene gets, and how big each is on screen. Pixel art wants whole-number scaling, a fight
// needs a certain width to fit in, and a long-running wallpaper should not shade more pixels than it has to.

export const VIEW = { baseW: 320, baseH: 180, minW: 240, minH: 150, maxPixels: 230000 };

/**
 * cssW, cssH: the window in CSS pixels; dpr: device pixel ratio; quality: "auto" | "low" | "high".
 * Returns { w, h (art pixels), scale (device pixels per art pixel), pw, ph (device pixels to size the canvas to) }.
 */
export function computeViewport(cssW, cssH, dpr = 1, quality = "auto") {
  const ok = (v, d) => (Number.isFinite(v) && v > 0 ? v : d);
  cssW = ok(cssW, VIEW.baseW); cssH = ok(cssH, VIEW.baseH); dpr = Math.min(4, ok(dpr, 1));
  const pw = Math.max(1, Math.round(cssW * dpr)), ph = Math.max(1, Math.round(cssH * dpr));
  const k = quality === "low" ? 0.75 : quality === "high" ? 1.3 : 1, bw = VIEW.baseW * k, bh = VIEW.baseH * k;
  // the biggest whole scale at which the base scene still fits
  let scale = Math.max(1, Math.floor(Math.min(pw / bw, ph / bh)));
  let w = Math.ceil(pw / scale), h = Math.ceil(ph / scale);
  // tall or huge windows: bigger pixels rather than more of them
  while (w * h > VIEW.maxPixels * k) { scale++; w = Math.ceil(pw / scale); h = Math.ceil(ph / scale); }
  // tiny windows: the fight still needs room, so pixels may shrink below one device pixel
  if (w < VIEW.minW || h < VIEW.minH) {
    scale = Math.min(pw / VIEW.minW, ph / VIEW.minH);
    w = Math.max(VIEW.minW, Math.ceil(pw / scale)); h = Math.max(VIEW.minH, Math.ceil(ph / scale));
  }
  return { w, h, scale, pw, ph };
}
