// Interventi degli spettatori (Andrea 13/11: "le persone possano influire sull'andamento di guerre, paesi, tratte, imperi").
// Si pagano con i punti (pronostici; in futuro anche donazioni). Solo azioni predefinite, effetto limitato e a tempo,
// annunciate in onda all'inizio dell'episodio. Stesso file per il server (Node), le funzioni Cloudflare e il sito.
(function (root) {
  "use strict";
  // costo in punti, effetto, testo per la scelta sul sito
  const TIPI = {
    sostegno: { costo: 30, m: 1.15, round: 3, it: "Sostegno a un impero: forza +15% per 3 round", en: "Back an empire: strength +15% for 3 rounds" },
    crisi: { costo: 30, m: 0.85, round: 3, it: "Disordini in un impero: forza −15% per 3 round", en: "Stir unrest in an empire: strength −15% for 3 rounds" },
    sabotaggio: { costo: 20, round: 3, it: "Sabotaggio di una tratta commerciale per 3 round", en: "Sabotage a trade route for 3 rounds" },
    tregua: { costo: 40, it: "Tregua imposta tra due imperi in guerra", en: "Impose a truce between two empires at war" },
  };
  const MAX_EPISODIO = 5; // interventi eseguiti al massimo in un episodio
  const MAX_BERSAGLIO = 2; // sullo stesso impero al massimo 2 interventi a episodio

  // applica la coda (in ordine di arrivo) allo stato del motore. Restituisce gli eventi da mandare in onda, gli interventi
  // eseguiti e quelli scartati (bersaglio non più valido: i punti tornano). Quelli oltre i limiti restano in coda.
  function applica(G, coda) {
    const st = G.state, own = st.owner, r = st.round, eventi = [], eseguiti = [], scartati = [], colpiti = {};
    const pre = "Intervento degli spettatori: ";
    const pieno = (o) => (colpiti[o] || 0) >= MAX_BERSAGLIO;
    for (const iv of coda || []) {
      if (eseguiti.length >= MAX_EPISODIO) break;
      const T = TIPI[iv.tipo];
      let o = null, ev = null, aspetta = false;
      if (!T) { /* tipo sconosciuto: scartato */ }
      else if (iv.tipo === "sostegno" || iv.tipo === "crisi") {
        o = own[iv.a];
        if (o != null && pieno(o)) aspetta = true;
        else if (o != null) {
          st.mods = st.mods || {};
          (st.mods[o] = st.mods[o] || []).push({ m: T.m, until: r + T.round - 1, label: iv.tipo === "sostegno" ? "Sostegno degli spettatori" : "Disordini fomentati" });
          const n = G.name(o);
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: iv.tipo === "sostegno" ? `${pre}sostegno ${G.prep("a", n)}: forza +15% per 3 round` : `${pre}disordini ${G.prep("in", n)}: forza −15% per 3 round` };
        }
      } else if (iv.tipo === "sabotaggio") {
        const t = st.eco && st.eco.r.find((x) => String(x.id) === String(iv.a));
        if (t && (!G.routeLive || G.routeLive(t))) {
          o = own[t.a];
          if (pieno(o)) aspetta = true;
          else {
            t.x = { k: "sabotaggio", by: null, until: r + T.round - 1 };
            ev = { type: "viewer", o, ids: [t.a, t.b], route: t.id, text: `${pre}sabotata la tratta ${G.routeName(t)}` };
          }
        }
      } else if (iv.tipo === "tregua") {
        const x = own[iv.a], y = own[iv.b];
        if (x != null && y != null && x !== y && G.atWar(x, y)) {
          o = x;
          if (pieno(x)) aspetta = true;
          else {
            G.setRel(x, y, { t: "truce", until: r + (G.ts ? G.ts(6) : 6) });
            ev = { type: "viewer", o, ids: [...G.ownedBy(x), ...G.ownedBy(y)], text: `${pre}tregua imposta tra ${G.name(x)} e ${G.name(y)}` };
          }
        }
      }
      if (aspetta) continue; // stesso impero già colpito due volte: resta in coda per il prossimo episodio
      if (!ev) { scartati.push(iv.n); continue; }
      colpiti[o] = (colpiti[o] || 0) + 1;
      eventi.push(ev);
      eseguiti.push(iv.n);
    }
    return { eventi, eseguiti, scartati };
  }
  const api = { TIPI, MAX_EPISODIO, MAX_BERSAGLIO, applica };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_INTERVENTI = api;
})(typeof window !== "undefined" ? window : this);
