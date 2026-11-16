// Interventi degli spettatori (Andrea 13/11: "le persone possano influire sull'andamento di guerre, paesi, tratte, imperi").
// Si pagano con i punti (pronostici; in futuro anche donazioni). Solo azioni predefinite, effetto limitato e a tempo,
// annunciate in onda all'inizio dell'episodio. Stesso file per il server (Node), le funzioni Cloudflare e il sito.
(function (root) {
  "use strict";
  // costo in punti, effetto, testo per la scelta sul sito
  const TIPI = {
    sostegno: { costo: 30, m: 1.15, round: 5, it: "Sostegno a un impero: forza +15% per 5 round", en: "Back an empire: strength +15% for 5 rounds" },
    crisi: { costo: 30, m: 0.85, round: 5, it: "Disordini in un impero: forza −15% per 5 round", en: "Stir unrest in an empire: strength −15% for 5 rounds" },
    sabotaggio: { costo: 20, round: 5, it: "Sabotaggio di una tratta commerciale per 5 round", en: "Sabotage a trade route for 5 rounds" },
    tregua: { costo: 40, due: 1, it: "Tregua imposta tra due imperi in guerra", en: "Impose a truce between two empires at war" },
    // 14/11 (scelte di Andrea): mercato nero, fuga di notizie, opposizione, aiuti, mercenari, mediazione
    contrabbando: { costo: 25, due: 1, it: "Finanzia il contrabbando tra due imperi nemici (mercato nero)", en: "Fund smuggling between two enemy empires (black market)" },
    denuncia: { costo: 20, it: "Denuncia una rete di contrabbando", en: "Expose a smuggling ring" },
    fuga: { costo: 40, it: "Fuga di notizie: svela i piani di un leader conquistatore", en: "Leak: expose a conqueror's war plans" },
    opposizione: { costo: 30, it: "Finanzia l'opposizione: governo più debole", en: "Fund the opposition: weaker government" },
    aiuti: { costo: 20, it: "Aiuti umanitari a un impero colpito da una calamità", en: "Humanitarian aid to an empire hit by a disaster" },
    mercenari: { costo: 25, it: "Mercenari: forza +25% nel prossimo scontro", en: "Mercenaries: strength +25% in the next battle" },
    mediazione: { costo: 35, due: 1, it: "Mediazione di pace tra due imperi in guerra (i leader possono rifiutare)", en: "Peace mediation between two empires at war (leaders may refuse)" },
  };
  // disponibilità dei leader ad accettare una mediazione, per carattere (js/potenze.js)
  const ACCETTA = { paci: 0.9, prud: 0.75, opp: 0.55, para: 0.3, conq: 0.1 };
  const NEGATIVI = new Set(["Epidemia", "Carestia", "Crisi economica", "Terremoto", "Scandalo di Stato", "Ammutinamento nell'esercito", "Crollo della valuta", "Siccità", "Blocco navale", "Embargo", "Dirottamento", "Sabotaggio"]);
  const MAX_EPISODIO = 5; // interventi eseguiti al massimo in un episodio
  const MAX_BERSAGLIO = 2; // sullo stesso impero al massimo 2 interventi a episodio

  // Reazione del mondo (Andrea 16/11): nei casi estremi, quando tanti spettatori spingono o colpiscono lo stesso impero
  // in poco tempo, il mondo reagisce da solo. Dichiarata nelle regole e annunciata in onda: mai finti spettatori.
  // Forte a inizio stagione (90%), più debole verso la fine (40% dal settimo giorno): il finale lo decidono di più gli spettatori.
  const REAZIONE = { FINESTRA: 6, SOGLIA: 5, PAUSA: 12, P0: 0.9, P1: 0.4, GIORNI: 7, TURNI_GIORNO: 48, DURATA: 6 };
  const FAVORE = new Set(["sostegno", "mercenari", "aiuti"]), CONTRO = new Set(["crisi", "opposizione", "sabotaggio", "fuga"]);
  // probabilità che il mondo reagisca, dal giorno della stagione (turno 1 = primo giorno)
  function probReazione(round) {
    const R = REAZIONE, giorno = Math.floor(Math.max(0, round - 1) / R.TURNI_GIORNO); // 0 = primo giorno
    return R.P0 - (R.P0 - R.P1) * Math.min(1, giorno / (R.GIORNI - 1));
  }
  // spinte degli spettatori sullo stesso impero negli ultimi turni: se sono tante e tutte dalla stessa parte, il mondo reagisce
  function reazioni(G, eventi) {
    const st = G.state, r = st.round, R = REAZIONE, pre = "Il mondo reagisce: ";
    if (!st.press) return;
    st.reaz = st.reaz || {};
    for (const o of Object.keys(st.press)) {
      const lst = (st.press[o] = st.press[o].filter((x) => x.r > r - R.FINESTRA));
      if (!lst.length || !G.ownedBy(o).length) { delete st.press[o]; continue; }
      const pro = lst.filter((x) => x.s > 0).length, contro = lst.length - pro;
      const verso = pro >= R.SOGLIA && !contro ? 1 : contro >= R.SOGLIA && !pro ? -1 : 0;
      if (!verso || st.reaz[o] > r - R.PAUSA) continue;
      st.reaz[o] = r; delete st.press[o]; // una sola prova per ondata
      if (Math.random() >= probReazione(r)) continue;
      const n = G.name(o);
      st.mods = st.mods || {};
      if (verso < 0) {
        (st.mods[o] = st.mods[o] || []).push({ m: 1.2, until: r + R.DURATA - 1, label: "Solidarietà internazionale" });
        if (G.pol) G.pol(o).stab = Math.min(100, G.pol(o).stab + 15);
        eventi.push({ type: "reazione", o, ids: G.ownedBy(o), text: `${pre}ondata di solidarietà per ${G.sog(n)}: forza +20% per ${R.DURATA} round` });
      } else {
        const extra = [];
        if (G.ownedBy(o).length >= 3 && G.forceCoalition && G.forceCoalition(o, extra)) {
          eventi.push({ type: "reazione", o, ids: G.ownedBy(o), text: `${pre}troppo potere ${G.prep("a", n)}, i vicini si coalizzano` });
          for (const e of extra) eventi.push(e);
        } else {
          (st.mods[o] = st.mods[o] || []).push({ m: 0.85, until: r + R.DURATA - 1, label: "Diffidenza internazionale" });
          eventi.push({ type: "reazione", o, ids: G.ownedBy(o), text: `${pre}diffidenza internazionale verso ${G.sog(n)}: forza −15% per ${R.DURATA} round` });
        }
      }
    }
  }

  // applica la coda (in ordine di arrivo) allo stato del motore. Restituisce gli eventi da mandare in onda, gli interventi
  // eseguiti e quelli scartati (bersaglio non più valido: i punti tornano). Quelli oltre i limiti restano in coda.
  function applica(G, coda) {
    const st = G.state, own = st.owner, r = st.round, eventi = [], eseguiti = [], scartati = [], colpiti = {};
    const pre = "Intervento degli spettatori: ";
    const pieno = (o) => (colpiti[o] || 0) >= MAX_BERSAGLIO;
    const segna = (o, tipo) => {
      const v = FAVORE.has(tipo) ? 1 : CONTRO.has(tipo) ? -1 : 0;
      if (!v || o == null) return;
      st.press = st.press || {};
      (st.press[o] = st.press[o] || []).push({ r, s: v });
    };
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
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: iv.tipo === "sostegno" ? `${pre}sostegno ${G.prep("a", n)}: forza +15% per 5 round` : `${pre}disordini ${G.prep("in", n)}: forza −15% per 5 round` };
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
      else if (iv.tipo === "contrabbando") {
        const x = own[iv.a], y = own[iv.b];
        if (x != null && y != null && x !== y && G.blackOpen && G.atWar(x, y)) {
          o = x;
          if (pieno(x)) aspetta = true;
          else {
            const t = G.blackOpen(x, y, 30, null, true);
            if (t) ev = { type: "viewer", o, ids: [t.a, t.h, t.b], route: t.id, text: `${pre}contrabbando tra ${G.name(x)} e ${G.name(y)} via ${G.name(t.hn)}` };
          }
        }
      } else if (iv.tipo === "denuncia") {
        const t = st.eco && st.eco.r.find((x) => x.k === "nero" && String(x.id) === String(iv.a));
        if (t && G.routeLive(t)) {
          o = t.oa;
          if (pieno(o)) aspetta = true;
          else {
            st.eco.r = st.eco.r.filter((x) => x !== t);
            ev = { type: "viewer", o, ids: [t.a, t.h, t.b], text: `${pre}denunciata la rete di contrabbando tra ${G.name(t.oa)} e ${G.name(t.ob)} via ${G.name(t.hn)}` };
          }
        }
      } else if (iv.tipo === "fuga") {
        o = own[iv.a];
        const l = o != null && st.lead && st.lead[o];
        if (l && l.c === "conq" && G.ownedBy(o).length >= 6 && G.forceCoalition) {
          if (pieno(o)) aspetta = true;
          else {
            ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}fuga di notizie: svelati i piani di guerra di ${l.n} (${G.name(o)})` };
            const extra = [];
            G.forceCoalition(o, extra);
            eventi.push(ev); eseguiti.push(iv.n); colpiti[o] = (colpiti[o] || 0) + 1; segna(o, iv.tipo);
            for (const e of extra) eventi.push(e);
            continue;
          }
        } else o = null;
      } else if (iv.tipo === "opposizione") {
        o = own[iv.a];
        if (o != null && pieno(o)) aspetta = true;
        else if (o != null && G.pol) {
          const p = G.pol(o);
          p.stab = Math.max(0, p.stab - 20);
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}finanziata l'opposizione ${G.prep("in", G.name(o))}: governo più debole` };
        }
      } else if (iv.tipo === "aiuti") {
        o = own[iv.a];
        const bad = o != null && (st.mods[o] || []).filter((m) => m.m < 1 && NEGATIVI.has(m.label));
        if (bad && bad.length) {
          if (pieno(o)) aspetta = true;
          else {
            st.mods[o] = st.mods[o].filter((m) => !bad.includes(m));
            if (!st.mods[o].length) delete st.mods[o];
            if (G.pol) G.pol(o).stab = Math.min(100, G.pol(o).stab + 8);
            ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}aiuti umanitari ${G.prep("a", G.name(o))}: superata la crisi` };
          }
        } else o = null;
      } else if (iv.tipo === "mercenari") {
        o = own[iv.a];
        if (o != null && pieno(o)) aspetta = true;
        else if (o != null) {
          st.merc = st.merc || {};
          st.merc[o] = r + 4;
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}mercenari al soldo ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)}: forza +25% nel prossimo scontro` };
        }
      } else if (iv.tipo === "mediazione") {
        const x = own[iv.a], y = own[iv.b];
        if (x != null && y != null && x !== y && G.atWar(x, y)) {
          o = x;
          if (pieno(x)) aspetta = true;
          else {
            const acc = (q) => (st.lead && st.lead[q] ? ACCETTA[st.lead[q].c] || 0.5 : 0.5);
            const ax = acc(x), ay = acc(y);
            if (Math.random() < Math.sqrt(ax * ay)) {
              G.setRel(x, y, { t: "peace", until: r + (G.ts ? G.ts(30) : 30) });
              ev = { type: "viewer", o, ids: [...G.ownedBy(x), ...G.ownedBy(y)], text: `${pre}mediazione riuscita, pace tra ${G.name(x)} e ${G.name(y)}` };
            } else {
              const no = ax <= ay ? x : y, si = no === x ? y : x;
              ev = { type: "viewer", o, ids: [...G.ownedBy(x), ...G.ownedBy(y)], text: `${pre}mediazione fallita, ${G.name(no)} rifiuta la pace con ${G.name(si)}` };
            }
          }
        }
      }
      if (aspetta) continue; // stesso impero già colpito due volte: resta in coda per il prossimo episodio
      if (!ev) { scartati.push(iv.n); continue; }
      colpiti[o] = (colpiti[o] || 0) + 1;
      eventi.push(ev);
      eseguiti.push(iv.n);
      segna(o, iv.tipo);
    }
    reazioni(G, eventi);
    return { eventi, eseguiti, scartati };
  }
  // ---- azioni a tempo (Andrea 16/11): partono subito, colpiscono dopo alcuni turni; nel frattempo chiunque spende punti
  // per la difesa o per rinforzare l'attacco. All'impatto: probabilità = attacco / (attacco + difesa), poi la fortuna.
  const ATTACCHI = {
    missile: { costo: 40, turni: 4, base: 20, m: 0.8, durata: 3, stab: 10, it: "Missile su un territorio: colpisce tra circa 2 ore, si può intercettare", en: "Missile on a territory: hits in about 2 hours, can be intercepted" },
  };
  const MAX_ATTACCHI = 10, MAX_SU_BERSAGLIO = 3, RINFORZO = [5, 100]; // attivi al massimo; punti per ogni rinforzo o difesa
  // lista = attacchi arrivati all'impatto [{ n, tipo, a, nome, att, dif }] (att = costo + rinforzi, dif = difese degli spettatori)
  function risolviAttacchi(G, lista) {
    const st = G.state, own = st.owner, r = st.round, eventi = [], risolti = [];
    for (const x of lista || []) {
      const T = ATTACCHI[x.tipo], o = T ? own[x.a] : null;
      if (!T || o == null) { risolti.push({ n: x.n, esito: "scartato" }); continue; }
      const att = Math.max(1, +x.att || T.costo), dif = T.base + Math.max(0, +x.dif || 0);
      const p = att / (att + dif), colpito = Math.random() < p, chi = String(x.nome || "uno spettatore").slice(0, 40), dove = G.origName ? G.origName(x.a) : x.a;
      if (colpito) {
        st.mods = st.mods || {};
        (st.mods[o] = st.mods[o] || []).push({ m: T.m, until: r + T.durata - 1, label: "Colpito da un missile" });
        if (G.pol) G.pol(o).stab = Math.max(0, G.pol(o).stab - T.stab);
        st.press = st.press || {}; (st.press[o] = st.press[o] || []).push({ r, s: -1 }); // conta per la reazione del mondo
        eventi.push({ type: "attacco", o, ids: [x.a], text: `Impatto: il missile di ${chi} colpisce ${dove} (${G.name(o)}): forza −20% per ${T.durata} round` });
      } else eventi.push({ type: "difesa", o, ids: [x.a], text: `Intercettato: la contraerea ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)} abbatte il missile di ${chi} su ${dove}` });
      risolti.push({ n: x.n, esito: colpito ? "colpito" : "intercettato", p: Math.round(p * 100) });
    }
    reazioni(G, eventi);
    return { eventi, risolti };
  }
  const api = { TIPI, MAX_EPISODIO, MAX_BERSAGLIO, REAZIONE, probReazione, applica, ATTACCHI, MAX_ATTACCHI, MAX_SU_BERSAGLIO, RINFORZO, risolviAttacchi };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_INTERVENTI = api;
})(typeof window !== "undefined" ? window : this);
