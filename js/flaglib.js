// Alea Mundi — raccolta di bandiere per nome di stato (IndexedDB, resta tra una partita e l'altra)
// Quando uno stato nato in partita prende un nome che ha già una bandiera nella raccolta, il gioco la usa da solo.
(function () {
  const GD = (window.GD = window.GD || {});
  const key = (n) => String(n || "").normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
  const lib = new Map(); // chiave → { n: nome, src }
  let db = null;
  const VECCHIO = "geo" + "dadi"; // nome del gioco prima del 17/11: la raccolta si copia una volta nel database nuovo
  const open = (nome = "aleamundi") => new Promise((res) => {
    try {
      const rq = indexedDB.open(nome, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("flags");
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch (e) { res(null); }
  });
  const tx = (mode, fn) => new Promise((res) => {
    if (!db) return res(false);
    try { const t = db.transaction("flags", mode); fn(t.objectStore("flags")); t.oncomplete = () => res(true); t.onerror = t.onabort = () => res(false); } catch (e) { res(false); }
  });

  async function migra() {
    const tutti = (d) => new Promise((res) => { const out = []; try { const rq = d.transaction("flags").objectStore("flags").openCursor(); rq.onsuccess = () => { const c = rq.result; if (!c) return res(out); out.push([c.key, c.value]); c.continue(); }; rq.onerror = () => res(out); } catch (e) { res(out); } });
    if ((await tutti(db)).length) return;
    const vecchio = await open(VECCHIO);
    if (!vecchio) return;
    const righe = await tutti(vecchio);
    vecchio.close();
    if (righe.length) await tx("readwrite", (s) => { for (const [k, v] of righe) s.put(v, k); });
    try { indexedDB.deleteDatabase(VECCHIO); } catch (e) { /* niente */ }
  }
  const ready = (async () => {
    db = await open();
    if (!db) return;
    await migra();
    await new Promise((res) => {
      try {
        const rq = db.transaction("flags").objectStore("flags").openCursor();
        rq.onsuccess = () => { const c = rq.result; if (!c) return res(); lib.set(c.key, c.value); c.continue(); };
        rq.onerror = () => res();
      } catch (e) { res(); }
    });
  })();

  // adatta l'immagine al formato 3:2 delle bandiere del gioco senza deformarla né tagliarla:
  // se è troppo larga o troppo alta, allunga i bordi (le fasce continuano) fino a 3:2
  function fitFlag(img, maxW = 900) {
    const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height, R = 1.5;
    const s = Math.min(1, maxW / Math.max(W0, H0 * R));
    const w = Math.round(W0 * s), h = Math.round(H0 * s);
    let cw = w, ch = h;
    if (Math.abs(w / h / R - 1) > 0.03) { if (w / h > R) ch = Math.round(w / R); else cw = Math.round(h * R); }
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    const ox = Math.floor((cw - w) / 2), oy = Math.floor((ch - h) / 2), ins = Math.min(4, Math.floor(Math.min(W0, H0) / 50));
    if (oy > 0) {
      x.drawImage(img, 0, ins, W0, 1, 0, 0, cw, oy + 1);
      x.drawImage(img, 0, H0 - 1 - ins, W0, 1, 0, oy + h - 1, cw, ch - oy - h + 1);
    }
    if (ox > 0) {
      x.drawImage(img, ins, 0, 1, H0, 0, 0, ox + 1, ch);
      x.drawImage(img, W0 - 1 - ins, 0, 1, H0, ox + w - 1, 0, cw - ox - w + 1, ch);
    }
    x.drawImage(img, ox, oy, w, h);
    let out = c.toDataURL("image/png");
    if (out.length > 500000) out = c.toDataURL("image/jpeg", 0.9);
    return out;
  }
  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const readFile = (file) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(null); r.readAsDataURL(file); });
  // file immagine → bandiera pronta (3:2); gli SVG restano vettoriali
  async function fileToFlag(file) {
    const url = await readFile(file);
    if (!url) return null;
    if (file.type === "image/svg+xml" && url.length < 400000) return url;
    const img = await loadImg(url);
    return img ? fitFlag(img) : null;
  }
  // raster già salvato con formato diverso da 3:2 → sistemato
  async function refit(src) {
    if (!/^data:image\/(png|jpe?g|webp)/.test(src)) return src;
    const img = await loadImg(src);
    if (!img || Math.abs(img.naturalWidth / img.naturalHeight / 1.5 - 1) <= 0.03) return src;
    return fitFlag(img);
  }
  // nome dal nome del file: toglie estensione, " (1)", "Bandiera di/del…"
  const nameFromFile = (fn) => fn.replace(/\.[a-z0-9]+$/i, "").replace(/\s*\(\d+\)$/, "").replace(/_/g, " ").replace(/^bandiera (dell[ao'] ?|del |dei |degli |delle |di |d')/i, "").trim();

  GD.flagLib = {
    key, ready, fitFlag, fileToFlag, refit, nameFromFile,
    size: () => lib.size,
    names: () => [...lib.values()].map((v) => v.n).sort((a, b) => a.localeCompare(b)),
    get: (n) => { const v = lib.get(key(n)); return v ? v.src : null; },
    async set(n, src) { const v = { n: String(n).trim(), src }; const ok = await tx("readwrite", (s) => s.put(v, key(n))); if (ok) lib.set(key(n), v); return ok; },
    async clear() { const ok = await tx("readwrite", (s) => s.clear()); if (ok) lib.clear(); return ok; },
    async del(n) { const k = key(n); if (!lib.has(k)) return false; const ok = await tx("readwrite", (s) => s.delete(k)); if (ok) lib.delete(k); return ok; },
  };
})();
