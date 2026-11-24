// Alea Mundi — probabilità e quote di uno scontro del Live a 15 minuti (server/diretta.js, risolviClassica).
// Funzione pura, senza dipendenze: la usano l'API (blocco della quota alla conferma) e il sito (anteprima).
//
// Regole riprodotte esattamente: tre dadi a testa, punti = somma × forza × (1 + 5% per sostegno), arrotondati a due
// decimali come nel motore; vince chi ha più punti, a parità pareggio (nessuna conquista). La distribuzione della somma di
// tre dadi è esatta (216 casi per lato, 46.656 coppie), quindi le probabilità non sono stime.
//
// Quote (ipotesi del prototipo, da confermare con Andrea prima della pubblicazione):
//   - il pareggio restituisce la posta;
//   - quota lorda = (1 − P(pareggio)) / P(vittoria del lato), arrotondata per difetto al centesimo, minimo 1,01;
//     la puntata vincente restituisce posta × quota (posta compresa). Senza arrotondamento il gioco è equo (ritorno
//     atteso = posta), l'arrotondamento per difetto lascia al banco meno di un centesimo per moneta puntata.
//   - un lato che non può vincere (probabilità 0) non è puntabile: quota null.
(function (root) {
  "use strict";
  const SOSTEGNO = 5; // percentuale per sostegno, come P.SOSTEGNO_CLASSICO in server/diretta.js
  const SOSTEGNO_MAX = 3;

  // somma di tre dadi: valori 3..18 e numero di casi su 216
  const SOMME = (() => {
    const c = {};
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let d = 1; d <= 6; d++) c[a + b + d] = (c[a + b + d] || 0) + 1;
    return Object.entries(c).map(([s, n]) => [+s, n]);
  })();
  const punti = (n, m, s) => +(n * m * (1 + s * SOSTEGNO / 100)).toFixed(2); // identico a risolviClassica

  // quadro = { ma, md, sa?, sd? } (forze effettive dell'anteprima e sostegni confermati per lato)
  function probabilita({ ma, md, sa = 0, sd = 0 }) {
    if (!(ma > 0) || !(md > 0)) throw new Error("forze non valide");
    sa = Math.min(SOSTEGNO_MAX, Math.max(0, sa | 0)); sd = Math.min(SOSTEGNO_MAX, Math.max(0, sd | 0));
    let a = 0, d = 0, x = 0;
    for (const [s1, n1] of SOMME) {
      const ta = punti(s1, ma, sa);
      for (const [s2, n2] of SOMME) {
        const td = punti(s2, md, sd), n = n1 * n2;
        if (ta > td) a += n; else if (td > ta) d += n; else x += n;
      }
    }
    const tot = 216 * 216;
    return { a: a / tot, d: d / tot, pari: x / tot, casi: { a, d, pari: x, tot } };
  }

  const quota = (pVince, pPari) => (pVince > 0 ? Math.max(1.01, Math.floor(((1 - pPari) / pVince) * 100 + 1e-9) / 100) : null);

  // quadro dell'anteprima → probabilità, quote lorde e fattori da mostrare
  function quote(quadro) {
    const { ma, md } = quadro, sa = quadro.sa || 0, sd = quadro.sd || 0;
    const p = probabilita({ ma, md, sa, sd });
    const tondo = (v) => Math.round(v * 10000) / 10000;
    const fa = quadro.fattori?.a || {}, fd = quadro.fattori?.d || {};
    const fattori = [];
    fattori.push({ k: "forza", a: ma, d: md, testo: `Forza ${ma.toFixed(2)} contro ${md.toFixed(2)}` });
    if (fa.coalizione || fd.coalizione) fattori.push({ k: "coalizione", lato: fa.coalizione ? "a" : "d", testo: "Coalizione: +8% alla forza" });
    if (fa.colpi || fd.colpi) fattori.push({ k: "colpi", a: fa.colpi, d: fd.colpi, testo: "Colpito da missili: forza ridotta" });
    if (sa || sd) fattori.push({ k: "sostegni", a: sa, d: sd, testo: `Sostegni: +${sa * SOSTEGNO}% attacco, +${sd * SOSTEGNO}% difesa` });
    // punti attesi (media della somma 10,5 × forza): aiutano a capire chi parte avanti
    fattori.push({ k: "attesi", a: punti(10.5, ma, sa), d: punti(10.5, md, sd), testo: "Punti medi attesi" });
    return {
      prob: { a: tondo(p.a), d: tondo(p.d), pari: tondo(p.pari) },
      quote: { a: quota(p.a, p.pari), d: quota(p.d, p.pari) },
      pariRimborsa: true,
      fattori,
      casi: p.casi,
    };
  }

  // liquidazione di una puntata (per Codex e per i test): esito "a" | "d" | null (pareggio)
  function paga({ posta, lato, quota: q }, esito) {
    if (esito == null) return { stato: "rimborsata", importo: posta };
    if (esito === lato) return { stato: "vinta", importo: Math.floor(posta * q) };
    return { stato: "persa", importo: 0 };
  }

  // confronto con lo storico: righe pubblicate dalla diretta (DIR.pubblica: f.ma, f.md, tiro.vince, tiro.sostegno)
  // → numerosità, frequenze osservate e attese, scarto in deviazioni standard e punteggio di Brier
  function confronta(righe) {
    let n = 0, oss = { a: 0, d: 0, pari: 0 }, att = { a: 0, d: 0, pari: 0 }, var_ = { a: 0, d: 0, pari: 0 }, brier = 0;
    const fasce = {};
    for (const r of righe || []) {
      const f = r.f || r.scontro, t = r.tiro;
      if (!f || !t || !(f.ma > 0) || !(f.md > 0)) continue;
      const s = t.sostegno || {};
      const p = probabilita({ ma: f.ma, md: f.md, sa: s.a?.n || 0, sd: s.d?.n || 0 });
      const e = t.vince === "a" ? "a" : t.vince === "d" ? "d" : "pari";
      n++; oss[e]++;
      for (const k of ["a", "d", "pari"]) { att[k] += p[k]; var_[k] += p[k] * (1 - p[k]); brier += ((e === k ? 1 : 0) - p[k]) ** 2; }
      const fascia = (Math.floor(p.a * 10) / 10).toFixed(1);
      const x = (fasce[fascia] = fasce[fascia] || { n: 0, attesa: 0, vinte: 0 });
      x.n++; x.attesa += p.a; if (e === "a") x.vinte++;
    }
    const z = {};
    for (const k of ["a", "d", "pari"]) z[k] = var_[k] > 0 ? +((oss[k] - att[k]) / Math.sqrt(var_[k])).toFixed(2) : 0;
    for (const k in fasce) { fasce[k].attesa = +(fasce[k].attesa / fasce[k].n).toFixed(3); fasce[k].osservata = +(fasce[k].vinte / fasce[k].n).toFixed(3); }
    return {
      n, osservati: oss, attesi: Object.fromEntries(Object.entries(att).map(([k, v]) => [k, +v.toFixed(1)])), z,
      brier: n ? +(brier / n).toFixed(4) : null, fasce,
      // si corregge solo con uno scarto significativo su un campione ampio; altrimenti valgono le probabilità del motore
      correggere: n >= 500 && Object.values(z).some((v) => Math.abs(v) > 3),
    };
  }

  const api = { probabilita, quote, quota, paga, confronta, SOMME, SOSTEGNO };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_QUOTE = api;
})(typeof window !== "undefined" ? window : this);
