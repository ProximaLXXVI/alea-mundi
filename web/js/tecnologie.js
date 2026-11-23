// Tecnologie dei paesi (Andrea 22/11: "i paesi scoprono tecnologie, tipo la comunicazione via satellite, e il mondo si
// sviluppa anche con oggetti 3D, per esempio i satelliti").
// Calcolate dallo stato della partita, uguali per tutti gli spettatori e senza toccare il server: punteggio = sviluppo
// di partenza della regione d'origine + anni passati + dimensione (popolazione, territori) + commercio + spinta del
// regime (i regimi militari corrono sui missili, i liberali sulle comunicazioni). Ogni soglia superata = una scoperta.
// Sul globo: satelliti in orbita (uno o più per impero con lo spazio), stazioni orbitali più avanti.
// API: GD_TECH.di(o) → [{ k, it, en, fatto }] · GD_TECH.livello(o) → 0..1 · GD_TECH.orbite() → satelliti da disegnare
(function () {
  "use strict";
  const TECH = [
    { k: "radio", p: 0, it: "Radio e telegrafo", en: "Radio and telegraph" },
    { k: "aereo", p: 6, it: "Aviazione civile", en: "Civil aviation" },
    { k: "missili", p: 12, it: "Missili balistici", en: "Ballistic missiles", reg: { mil: 4, naz: 4, com: 2 } },
    { k: "satelliti", p: 17, it: "Comunicazioni via satellite", en: "Satellite communications", reg: { lib: 2, soc: 2 } },
    { k: "nucleare", p: 22, it: "Energia nucleare", en: "Nuclear power" },
    { k: "internet", p: 27, it: "Rete globale", en: "Global network", reg: { lib: 3, soc: 2, con: 1 } },
    { k: "gps", p: 32, it: "Costellazione di navigazione", en: "Navigation constellation" },
    { k: "stazione", p: 40, it: "Stazione orbitale", en: "Orbital station", reg: { com: 3, lib: 2 } },
    { k: "luna", p: 50, it: "Base lunare", en: "Lunar base" },
    { k: "fusione", p: 62, it: "Fusione nucleare", en: "Nuclear fusion" },
  ];
  // sviluppo di partenza per sottoregione (2026): conta solo per la classifica tra paesi, non per i nomi
  const BASE = { "Northern America": 16, "Western Europe": 15, "Northern Europe": 15, "Eastern Asia": 14, "Australia and New Zealand": 13, "Southern Europe": 12, "Eastern Europe": 11, "Western Asia": 9,
    "South-Eastern Asia": 8, "Southern Asia": 7, "Central Asia": 6, "Latin America and the Caribbean": 7, "South America": 8, "Central America": 6, Caribbean: 5, "Northern Africa": 6, Melanesia: 3, Micronesia: 3, Polynesia: 3,
    "Western Africa": 3, "Eastern Africa": 3, "Middle Africa": 3, "Southern Africa": 5 };
  const BIG = { USA: 6, CHN: 6, RUS: 5, JPN: 4, IND: 4, FRA: 3, GBR: 3, DEU: 3, KOR: 3, ISR: 3, ITA: 2, CAN: 2, BRA: 1, IRN: 1, PAK: 1, PRK: 1, TWN: 2, AUS: 1, ESP: 1, UKR: 1, TUR: 1, SAU: 1, ARE: 1 };
  const G = () => window.GD && window.GD.game;
  const META = () => (window.GEO_DATA && window.GEO_DATA.meta) || {};
  let cache = { key: "", v: {} };
  function punteggio(o) {
    const g = G(), st = g.state, key = st.round + "|" + (st.fight || 0);
    if (cache.key !== key) cache = { key, v: {} };
    if (cache.v[o] != null) return cache.v[o];
    const M = META(), f = g.founder ? g.founder(o) : o, m = M[f] || M[o] || {};
    const t = g.totals(o), anni = Math.max(0, st.round || 0);
    let ideo = "lib"; try { ideo = g.ideo(o); } catch (e) { /* niente */ }
    let rotte = 0; const e = st.eco; if (e && e.r) for (const r of e.r) if (st.owner[r.a] === o || st.owner[r.b] === o) rotte++;
    const p = (BASE[m.sub] || 5) + (BIG[f] || 0) + anni * 0.09 + Math.log10(Math.max(1e5, t.pop)) * 2.2 - 11 + Math.min(8, t.count * 0.25) + Math.min(5, rotte * 0.4) + ({ lib: 1.5, soc: 1, con: 0.5, com: 1, mil: 0.5 }[ideo] || 0);
    return (cache.v[o] = p);
  }
  function di(o) {
    if (G().tecDi) return G().tecDi(o); // nel motore (js/tecnica.js, 23/11): ricerca accumulata e terre rare
    const p = punteggio(o); let ideo = "lib"; try { ideo = G().ideo(o); } catch (e) { /* niente */ }
    return TECH.map((t) => ({ k: t.k, it: t.it, en: t.en, soglia: t.p, fatto: p + ((t.reg && t.reg[ideo]) || 0) >= t.p }));
  }
  const livello = (o) => Math.max(0, Math.min(1, (G().tecPunti ? G().tecPunti(o) : punteggio(o)) / 60));
  const ha = (o, k) => di(o).some((t) => t.k === k && t.fatto);
  // satelliti: imperi con le comunicazioni via satellite (al massimo 28 in tutto, i più avanzati prima)
  function orbite() {
    const g = G(); if (!g || !g.state || !g.state.owner) return [];
    const imp = [...new Set(Object.values(g.state.owner))].map((o) => ({ o, p: punteggio(o) })).filter((x) => ha(x.o, "satelliti")).sort((a, b) => b.p - a.p);
    const out = [];
    for (const { o, p } of imp) {
      const n = Math.min(4, 1 + Math.floor(((G().tecPunti ? G().tecPunti(o) : p) - 17) / 8));
      let s = 0; for (let i = 0; i < o.length; i++) s = (s * 31 + o.charCodeAt(i)) >>> 0;
      for (let j = 0; j < n && out.length < 28; j++) {
        const h = (k) => { const x = Math.sin(s * 0.0001 + j * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
        out.push({ o, inc: 15 + h(1) * 80, nodo: h(2) * 360, fase: h(3) * 360, alt: 0.1 + h(4) * 0.14, vel: 0.9 + h(5) * 0.8, tipo: "sat" });
      }
      if (ha(o, "stazione") && out.length < 30) out.push({ o, inc: 51.6, nodo: (s % 360), fase: (s * 7) % 360, alt: 0.09, vel: 1.1, tipo: "stazione" });
    }
    return out;
  }
  window.GD_TECH = { di, livello, ha, orbite, TECH };
})();
