// Alea Mundi — probabilità e quote di uno scontro del Live a 15 minuti (server/diretta.js, risolviClassica).
// Funzione pura, senza dipendenze: la usano l'API (blocco della quota alla conferma) e il sito (anteprima).
//
// Regole riprodotte esattamente (Andrea 06/12): tre dadi a testa confrontati a coppie nell'ordine del lancio, chi ha il dado
// più alto prende la differenza; punti = punti delle coppie × forza × (1 + bonus del sostegno), arrotondati a due decimali
// come nel motore; vince chi ha più punti, a parità si rilanciano i dadi (Andrea 06/12: niente pareggi). Le probabilità contano tutti i 46.656
// lanci possibili, quindi non sono stime.
//
// Quote (ipotesi del prototipo, da confermare con Andrea prima della pubblicazione):
//   - il pareggio restituisce la posta;
//   - quota lorda = (1 − P(pareggio)) / P(vittoria del lato), arrotondata per difetto al centesimo, minimo 1,01;
//     la puntata vincente restituisce posta × quota (posta compresa). Senza arrotondamento il gioco è equo (ritorno
//     atteso = posta), l'arrotondamento per difetto lascia al banco meno di un centesimo per moneta puntata.
//   - un lato che non può vincere (probabilità 0) non è puntabile: quota null.
(function (root) {
  "use strict";
  // Andrea 26/11: sorpresa. Il più debole vince sempre almeno il 12% delle volte (colpo di fortuna, poi resiste senza
  // conquistare). Stessa regola in server/diretta.js (risolviClassica): prima del confronto dei dadi, con probabilità q
  // vince il più debole; q = (SORPRESA − p) / (1 − p), così la sua probabilità totale è esattamente SORPRESA.
  const SORPRESA = 0.12;
  const SOSTEGNO = 0.6; // percentuale di un sostegno da 20 monete, come P.SOSTEGNO_CLASSICO in server/diretta.js
  // sostegno cumulativo (Andrea 25/11): sa/sd sono le monete raccolte da ciascun lato; stessa formula di DIR.bonusSostegno
  const TETTO = 30, PER_MONETA = 0.03; // Andrea 06/12: tetto +30% (1000 monete) // Andrea 03/12: +0,03% a moneta, tetto +15%
  const bonus = (m) => (m > 0 ? +Math.min(TETTO, m * PER_MONETA).toFixed(1) : 0);

  // somma di tre dadi: valori 3..18 e numero di casi su 216
  // Andrea 06/12: punti a coppie (dado 1 contro 1, 2 contro 2, 3 contro 3, chi è più alto prende la differenza).
  // COPPIE = [punti A, punti D, casi] su tutti i 46.656 lanci; stessa tabella di server/diretta.js
  const COPPIE = (() => {
    const c = {};
    for (let i = 0; i < 46656; i++) {
      let x = i, pa = 0, pd = 0;
      for (let j = 0; j < 3; j++) { const a = x % 6; x = Math.floor(x / 6); const d = x % 6; x = Math.floor(x / 6); if (a > d) pa += a - d; else pd += d - a; }
      c[pa + "," + pd] = (c[pa + "," + pd] || 0) + 1;
    }
    return Object.entries(c).map(([k, n]) => [...k.split(",").map(Number), n]);
  })();
  const punti = (n, m, b) => +(n * m * (1 + b / 100)).toFixed(2); // identico a risolviClassica (b = bonus %)

  // quadro = { ma, md, sa?, sd? } (forze effettive dell'anteprima e sostegni confermati per lato)
  function probabilita({ ma, md, sa = 0, sd = 0 }) {
    if (!(ma > 0) || !(md > 0)) throw new Error("forze non valide");
    const ba = bonus(Math.max(0, sa | 0)), bd = bonus(Math.max(0, sd | 0));
    let a = 0, d = 0, x = 0;
    for (const [s1, s2, n] of COPPIE) {
      const ta = punti(s1, ma, ba), td = punti(s2, md, bd);
      if (ta > td) a += n; else if (td > ta) d += n; else x += n;
    }
    // Andrea 06/12: niente pareggi, a punti uguali si rilanciano i dadi (server/diretta.js): contano solo i lanci con un vincitore
    const tot = 46656, pa = a / (a + d || 1), pd = d / (a + d || 1), px = 0;
    const debole = pa < pd ? "a" : pd < pa ? "d" : null, pw = debole === "a" ? pa : pd;
    if (debole && pw < SORPRESA) {
      const q = (SORPRESA - pw) / (1 - pw), k = 1 - q;
      return { a: debole === "a" ? SORPRESA : pa * k, d: debole === "d" ? SORPRESA : pd * k, pari: px * k,
        sorpresa: { lato: debole, q }, naturali: { a: pa, d: pd, pari: px }, casi: { a, d, pari: x, tot } };
    }
    return { a: pa, d: pd, pari: px, casi: { a, d, pari: x, tot } };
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
    if (sa || sd) fattori.push({ k: "sostegni", a: bonus(sa), d: bonus(sd), testo: `Sostegni: +${bonus(sa)}% attacco, +${bonus(sd)}% difesa` });
    // punti attesi (media a coppie 35/12 ≈ 2,92 × forza): aiutano a capire chi parte avanti
    fattori.push({ k: "attesi", a: punti(35 / 12, ma, bonus(sa)), d: punti(35 / 12, md, bonus(sd)), testo: "Punti medi attesi" });
    return {
      prob: { a: tondo(p.a), d: tondo(p.d), pari: tondo(p.pari) },
      quote: { a: quota(p.a, p.pari), d: quota(p.d, p.pari) },
      pariRimborsa: true,
      sorpresa: p.sorpresa || null,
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
      const p = probabilita({ ma: f.ma, md: f.md, sa: s.a?.monete ?? (s.a?.n || 0) * 20, sd: s.d?.monete ?? (s.d?.n || 0) * 20 });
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

  const api = { probabilita, quote, quota, paga, confronta, bonus, COPPIE, SOSTEGNO, SORPRESA };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_QUOTE = api;
})(typeof window !== "undefined" ? window : this);
