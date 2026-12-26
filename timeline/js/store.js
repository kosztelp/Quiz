/* Mentés a böngészőbe (IndexedDB) és képkicsinyítés. Az adatbázis neve régi, de a mentett kérdések miatt marad. */
(function (root) {
  'use strict';
  let dbp;
  function db() {
    return dbp || (dbp = new Promise((ok, bad) => {
      const r = indexedDB.open('mikor-volt', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => bad(r.error);
    }));
  }
  async function run(mode, fn) {
    const d = await db();
    return new Promise((ok, bad) => {
      const tx = d.transaction('kv', mode), req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => bad(tx.error);
    });
  }
  const get = k => run('readonly', s => s.get(k));
  const set = (k, v) => run('readwrite', s => s.put(v, k));
  const del = k => run('readwrite', s => s.delete(k));

  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('');
  const isImg = s => typeof s === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s);

  /* Kép kicsinyítése, hogy telefonon és hálózaton is gyors maradjon. */
  async function shrinkImage(file, max = 480) {
    const url = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.src = url;
      await im.decode();
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k));
      c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.8);
    } finally { URL.revokeObjectURL(url); }
  }

  const api = { get, set, del, uid, isImg, shrinkImage };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.MV = root.MV || {}).store = api;
})(typeof window !== 'undefined' ? window : globalThis);
