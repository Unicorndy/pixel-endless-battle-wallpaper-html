// All-time milestones are independent of the current world's ten-round clock. One
// read/modify/write transaction serialises competing tabs; snapshots are acknowledged
// only on commit. No per-round log or periodic writes when the battle is idle.
const keys = ['rounds','bosses','allyFalls'];
export function campaignArchive(report) {
  const zero = () => ({rounds:0,bosses:0,allyFalls:0});
  let db, busy = false, saved = zero(), loaded = false;
  function unavailable() { db?.close(); db = null; report('Archive unavailable in this browser'); }
  try {
    // the database keeps the project's earlier name on purpose: renaming it would abandon every visitor's record
    const req = indexedDB.open('endless-fighting-archive-v1',1);
    req.onupgradeneeded = () => req.result.createObjectStore('campaign');
    req.onsuccess = () => { db = req.result; db.onversionchange = unavailable; };
    req.onerror = unavailable;
  } catch { unavailable(); }
  return stats => {
    if (!db || busy || (loaded && keys.every(k => saved[k] === stats[k]))) return;
    const next = Object.fromEntries(keys.map(k => [k,stats[k]]));
    const changed = keys.some(k => next[k] !== saved[k]);
    try {
      const tx = db.transaction('campaign',changed ? 'readwrite' : 'readonly'), store = tx.objectStore('campaign');
      busy = true;
      const read = store.get('totals'); let totals;
      read.onsuccess = () => {
        totals = read.result ?? zero();
        for (const k of keys) totals[k] = (Number.isSafeInteger(totals[k]) && totals[k]>=0 ? totals[k] : 0) + next[k] - saved[k];
        if (changed) store.put(totals,'totals');
      };
      tx.oncomplete = () => {
        busy = false; loaded = true; saved = next;
        report(`${totals.rounds} duels · ${totals.bosses} sealed · ${totals.allyFalls} allies lost`);
      };
      tx.onabort = unavailable;
    } catch { unavailable(); }
  };
}
