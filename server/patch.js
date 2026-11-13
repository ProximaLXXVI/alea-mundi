// Differenze tra due stati della partita: per ogni scontro l'episodio salva solo cosa è cambiato.
// Stesso file per il server (Node) e per il sito (browser): window.GD_PATCH.
(function (root) {
  const J = JSON.stringify;
  const clone = (v) => (v === undefined ? undefined : JSON.parse(J(v)));
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  const same = (a, b) => J(a) === J(b);
  const MAXN = 60; // elementi nuovi cercati in testa/coda alle liste (log, news, chron, hist)

  function diffArray(a, b) {
    // in testa (unshift, con eventuale taglio in fondo): b = nuovi + a[0..]
    for (let n = 0; n <= Math.min(MAXN, b.length); n++) {
      const keep = b.length - n;
      if (keep <= a.length && same(b.slice(n), a.slice(0, keep))) return n === 0 && keep === a.length ? null : { u: clone(b.slice(0, n)), k: keep };
    }
    // in coda (push, con eventuale taglio in testa): b = a[m..] + nuovi
    for (let n = 0; n <= Math.min(MAXN, b.length); n++) {
      const keep = b.length - n, m = a.length - keep;
      if (m >= 0 && same(b.slice(0, keep), a.slice(m))) return { p: clone(b.slice(keep)), m };
    }
    return { s: clone(b) };
  }

  function diffObj(a, b) {
    // una chiave tolta e rimessa cambia posizione: in quel caso si salva l oggetto intero (ricostruzione identica)
    // ordine che avrebbe l oggetto ricostruito: chiavi rimaste nell ordine di prima, poi quelle nuove
    const atteso = [...Object.keys(a).filter((k) => k in b), ...Object.keys(b).filter((k) => !(k in a))];
    if (J(atteso) !== J(Object.keys(b))) return { s: clone(b) };
    const o = {}, x = [];
    for (const k in b) if (!(k in a) || !same(a[k], b[k])) o[k] = clone(b[k]);
    for (const k in a) if (!(k in b)) x.push(k);
    if (!Object.keys(o).length && !x.length) return null;
    const d = {};
    if (Object.keys(o).length) d.o = o;
    if (x.length) d.x = x;
    return d;
  }

  // patch = { chiave: {s: valore} | {x: 1} | {o: {...}, x: [...]} | {u: [...], k} | {p: [...], m} }
  function diff(a, b) {
    const out = {};
    for (const k in b) {
      if (!(k in a)) { out[k] = { s: clone(b[k]) }; continue; }
      if (same(a[k], b[k])) continue;
      let d;
      if (Array.isArray(a[k]) && Array.isArray(b[k])) d = diffArray(a[k], b[k]);
      else if (isObj(a[k]) && isObj(b[k])) d = diffObj(a[k], b[k]);
      else d = { s: clone(b[k]) };
      if (d) out[k] = d;
    }
    for (const k in a) if (!(k in b)) out[k] = { x: 1 };
    return out;
  }

  // applica la patch allo stato (lo modifica e lo restituisce)
  function apply(st, patch) {
    for (const k in patch) {
      const d = patch[k];
      if (d.x === 1) { delete st[k]; continue; }
      if ("s" in d) { st[k] = clone(d.s); continue; }
      if (d.u) { st[k] = clone(d.u).concat(st[k].slice(0, d.k)); continue; }
      if (d.p) { st[k] = st[k].slice(d.m).concat(clone(d.p)); continue; }
      if (d.o) for (const s in d.o) st[k][s] = clone(d.o[s]);
      if (d.x) for (const s of d.x) delete st[k][s];
    }
    return st;
  }

  const api = { diff, apply, clone };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_PATCH = api;
})(typeof window !== "undefined" ? window : this);
