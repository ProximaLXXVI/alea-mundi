// Proiezione per la presentazione. Gli identificativi originali restano nella partita.
(function (root) {
  function id(meta, owner, territorio) {
    const m = meta[territorio];
    return m?.cat === "ind" && m.parent && owner[territorio] != null && owner[territorio] === owner[m.parent]
      ? m.parent : territorio;
  }
  function territori(meta, owner, ids = Object.keys(owner)) {
    return ids.filter((t) => owner[t] != null && id(meta, owner, t) === t);
  }
  function conteggi(meta, owner) {
    const out = {};
    for (const t of territori(meta, owner)) out[owner[t]] = (out[owner[t]] || 0) + 1;
    return out;
  }
  function gruppi(meta, owner, ids) {
    const out = new Map();
    for (const t of ids) {
      const voce = id(meta, owner, t);
      if (!out.has(voce)) out.set(voce, []);
      out.get(voce).push(t);
    }
    return out;
  }
  const lessici = new WeakMap();
  function testo(meta, owner, frase, soloRegioni = false) {
    if (typeof frase !== "string" || !frase) return soloRegioni ? undefined : frase;
    if (!lessici.has(meta)) {
      const voci = Object.entries(meta).filter(([, m]) => m.cat === "ind" && m.parent);
      const nomi = new Map(voci.map(([t, m]) => [m.n.toLowerCase(), t]));
      const parti = [...nomi.keys()].sort((a, b) => b.length - a.length)
        .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      lessici.set(meta, parti.length ? { nomi, re: new RegExp(`(?<![\\p{L}\\p{M}])(?:${parti.join("|")})(?![\\p{L}\\p{M}])`, "giu") } : null);
    }
    const lessico = lessici.get(meta);
    let trovata = false;
    const risultato = lessico ? frase.replace(lessico.re, (nome) => {
      trovata = true;
      const t = lessico.nomi.get(nome.toLowerCase()), visibile = id(meta, owner, t);
      return t === visibile ? nome : meta[visibile].n;
    }) : frase;
    return soloRegioni && !trovata ? undefined : risultato;
  }
  const api = { id, territori, conteggi, gruppi, testo };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_REGIONI_VISIBILI = api;
})(typeof window !== "undefined" ? window : this);
