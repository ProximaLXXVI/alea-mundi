// Interventi degli spettatori (Andrea 13/11: "le persone possano influire sull'andamento di guerre, paesi, tratte, imperi").
// Si pagano con i punti (pronostici; in futuro anche donazioni). Solo azioni predefinite, effetto limitato e a tempo,
// annunciate in onda all'inizio dell'episodio. Stesso file per il server (Node), le funzioni Cloudflare e il sito.
(function (root) {
  "use strict";
  // costo in punti, effetto, testo per la scelta sul sito
  // Andrea 23/11: tre mosse ai dadi per deviare o proteggere il volo.
  const MOSSE_VOLO = { prudente: [1, 1, 1, 1, 1, 1], bilanciata: [0, 0, 0, 3, 3, 3], audace: [-1, -1, -1, -1, 5, 5] };
  const mosseVolo = (mosse) => Array.isArray(mosse) && mosse.length === 3 && mosse.every((m) => typeof m === "string" && Object.hasOwn(MOSSE_VOLO, m));
  const idVolo = (v) => [v.r, v.da, v.a].join(":");
  // Andrea 23/11: i candidati sono uguali per tutti per tutto il turno.
  function candidatiPronostico(u) {
    return Object.entries(u?.quote || {}).sort(([a, x], [b, y]) => y.t - x.t || a.localeCompare(b))
      .slice(0, 5).map(([o, q]) => ({ o, n: q.n || o }));
  }
  const PREMIO_CONFINE = 100;
  function confiniDifesa(G) {
    const mappa = Object.create(null);
    for (const o of G.owners()) {
      const b = G.capital(o);
      const fronti = G.frontier(o).filter(([a, d]) => G.isLand(a, d) && G.atWar(o, G.state.owner[d]));
      const scelto = fronti.find(([a]) => a !== b) || fronti[0];
      if (scelto) mappa[o] = scelto[0];
    }
    return mappa;
  }
  function valutaDifese(G) {
    const st = G.state, esiti = [];
    if (!st.difeseSpettatori) return esiti;
    st.difeseSpettatori = st.difeseSpettatori.filter((m) => {
      const tenuto = st.owner[m.a] === m.o;
      if (tenuto && st.round < m.fine && !st.over) return true;
      esiti.push([m.n, tenuto && st.round >= m.fine ? "riuscita" : "fallita"]);
      return false;
    });
    if (!st.difeseSpettatori.length) delete st.difeseSpettatori;
    return esiti;
  }
  const TIPI = {
    escalation: { costo: 120, tre: 1, due: 1, it: "Allarga il conflitto", en: "Escalate the conflict" },
    deviazione: { costo: 90, volo: 1, it: "Deviazione del volo", en: "Flight diversion" },
    protezione: { costo: 60, volo: 1, it: "Protezione del volo", en: "Flight protection" },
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
    // 18/11 (Andrea: "un utente può avviare una guerra o dei negoziati tra due paesi"): si scelgono i due paesi sul globo.
    // Spingono, non comandano: decidono i leader secondo il carattere.
    mediazione: { costo: 35, due: 1, libera: 1, it: "Negoziati tra due imperi: se sono in guerra si tratta la pace, altrimenti un'alleanza (i leader possono rifiutare)", en: "Talks between two empires: peace if they are at war, otherwise an alliance (leaders may refuse)" },
    incidente: { costo: 45, due: 1, libera: 1, male: 1, it: "Incidente di confine tra due imperi: possono finire in guerra (dipende dai leader)", en: "Border incident between two empires: they may go to war (up to their leaders)" },
    // ---- azioni bonus (Andrea 17/11): costano molto di più e fanno molto più danno o bene; sempre a coppie ----
    epidemia: { costo: 500, bonus: 1, male: 1, it: "Fai partire un'epidemia: viaggerà lungo le tratte", en: "Start an epidemic: it will travel along the trade routes" },
    vaccino: { costo: 400, bonus: 1, it: "Vaccino: l'impero guarisce subito e resta immune", en: "Vaccine: the empire recovers at once and stays immune" },
    golpe: { costo: 600, bonus: 1, male: 1, it: "Colpo di stato: cade il governo, arriva un regime nuovo", en: "Coup: the government falls, a new regime takes over" },
    ricostruzione: { costo: 900, bonus: 1, m: 1.3, round: 10, it: "Piano di ricostruzione: forza +30% e stabilità per 10 round", en: "Reconstruction plan: strength +30% and stability for 10 rounds" },
    guerracivile: { costo: 800, bonus: 1, male: 1, it: "Guerra civile: l'impero si spacca in due", en: "Civil war: the empire splits in two" },
    alleanza: { costo: 700, bonus: 1, due: 1, libera: 1, it: "Alleanza imposta tra due imperi a tua scelta (se erano in guerra, la guerra finisce)", en: "Forced alliance between two empires of your choice (ending any war between them)" },
    // 23/11 (feedback di Manuel: "missioni per estrarre risorse mentre aspetti"): si sceglie un territorio sul globo
    spedizione: { costo: 100, premio: 250, it: "Spedizione: cerca un giacimento in un territorio (55% se la geologia è adatta). Se lo trova: +250 punti e la risorsa resta al paese", en: "Expedition: search a territory for a deposit (55% if the geology fits). If found: +250 points and the resource stays with the country" },
    blocco: { costo: 400, bonus: 1, male: 1, round: 5, it: "Blocco totale: chiuse tutte le tratte dell'impero per 5 round", en: "Total blockade: all the empire's trade routes closed for 5 rounds" },
    scudo: { costo: 800, bonus: 1, round: 10, it: "Scudo antimissile: missili e testate su questo impero quasi sempre intercettati per 10 round", en: "Missile shield: missiles and warheads on this empire almost always intercepted for 10 rounds" },
    // 01/12 (Andrea): solo nel Live, dalla scheda del paese. Sostegno con importo a scelta (scaglioni nascosti: l'utente vede
    // solo la forza che sale) e guerra immediata tra due confinanti, che non si può fermare; poi 5 round di attesa sui due paesi.
    potenziamento: { costo: 10, min: 10, max: 10000, round: 5, live: 1, it: "Sostieni un paese: più monete, più forza per 5 round", en: "Back a country: more coins, more strength for 5 rounds" },
    guerra: { costo: 100, due: 1, male: 1, live: 1, attesa: 5, it: "Guerra forzata: due paesi confinanti entrano subito in guerra", en: "Forced war: two neighbouring countries go to war at once" },
    ispettori: { costo: 600, bonus: 1, round: 10, it: "Ispettori internazionali: per 10 round questo impero non può lanciare testate nucleari", en: "International inspectors: for 10 rounds this empire cannot launch nuclear warheads" },
  };
  // scaglioni del sostegno a un paese (Andrea 01/12): 10 gradini di forza in base alle monete. Non si mostrano all'utente.
  const SCAGLIONI = [[10, 0.02], [25, 0.04], [50, 0.06], [75, 0.08], [100, 0.1], [150, 0.13], [200, 0.16], [300, 0.2], [400, 0.25], [500, 0.3], [750, 0.35], [1000, 0.4]]; // Andrea 06/12: si sale fino a 1000 monete (+40%)
  function bonusSostegno(monete) {
    const m = Math.floor(Number(monete) || 0);
    let b = 0;
    for (const [soglia, x] of SCAGLIONI) if (m >= soglia) b = x;
    return b;
  }
  // scommesse sul vincitore della stagione (Andrea 01/12): il totale puntato su un paese ne aumenta la forza per il resto
  // della stagione, fino a +30% (curva nascosta). Rinnovato a ogni turno del mondo dai totali del D1.
  const ETICHETTA_SCOMMESSE = "Fiducia degli scommettitori";
  function bonusScommesse(totale) {
    const x = Math.max(0, Number(totale) || 0);
    return Math.round((0.3 * x) / (x + 3000) * 100) / 100;
  }
  function applicaScommesse(G, totali) {
    const st = G.state, r = st.round;
    if (!totali || typeof totali !== "object") return;
    st.mods = st.mods || {};
    for (const o of Object.keys(st.mods)) st.mods[o] = st.mods[o].filter((x) => x.label !== ETICHETTA_SCOMMESSE);
    for (const [o, tot] of Object.entries(totali)) {
      const b = bonusScommesse(tot);
      if (!b || !G.ownedBy(o).length) continue;
      (st.mods[o] = st.mods[o] || []).push({ m: 1 + b, until: r + 1, label: ETICHETTA_SCOMMESSE });
    }
  }
  const monetePotenziamento = (m) => Number.isSafeInteger(m) && m >= TIPI.potenziamento.min && m <= TIPI.potenziamento.max;
  // disponibilità dei leader ad accettare una mediazione, per carattere (js/potenze.js)
  const ACCETTA = { paci: 0.9, prud: 0.75, opp: 0.55, para: 0.3, conq: 0.1 };
  // voglia di guerra dopo un incidente di confine, per carattere
  const GUERRA = { conq: 0.9, para: 0.75, opp: 0.5, prud: 0.25, paci: 0.05 };
  const NEGATIVI = new Set(["Epidemia", "Carestia", "Crisi economica", "Terremoto", "Tsunami", "Alluvione", "Scandalo di Stato", "Ammutinamento nell'esercito", "Crollo della valuta", "Siccità", "Blocco navale", "Embargo", "Dirottamento", "Sabotaggio"]);
  const MAX_EPISODIO = 10; // interventi eseguiti al massimo in un episodio (22/11: da 5 a 10, ognuno ne può fare 3)
  const MAX_GIOCATORE = 3; // interventi in attesa per ogni spettatore (Andrea 22/11: 3 a episodio; prima 1)
  const MAX_BERSAGLIO = 2; // sullo stesso impero al massimo 2 interventi a episodio

  // Reazione del mondo (Andrea 16/11): nei casi estremi, quando tanti spettatori spingono o colpiscono lo stesso impero
  // in poco tempo, il mondo reagisce da solo. Dichiarata nelle regole e annunciata in onda: mai finti spettatori.
  // Forte a inizio stagione (90%), più debole verso la fine (40% dal settimo giorno): il finale lo decidono di più gli spettatori.
  const REAZIONE = { FINESTRA: 6, SOGLIA: 5, PAUSA: 12, P0: 0.9, P1: 0.4, GIORNI: 7, TURNI_GIORNO: 48, DURATA: 6 };
  const FAVORE = new Set(["sostegno", "mercenari", "aiuti", "vaccino", "ricostruzione", "scudo"]), CONTRO = new Set(["crisi", "opposizione", "sabotaggio", "fuga", "epidemia", "golpe", "guerracivile", "blocco", "incidente"]);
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

  // ---------- reazioni dei paesi coinvolti (Andrea 23/11: "reazioni da parte dei paesi coinvolti negli eventi
  // dell'utente, così da tenerlo attaccato e permettergli di modificare il mondo attivamente") ----------
  // Dopo ogni azione su un impero, spesso (65%) il suo leader risponde secondo il carattere:
  //   contro di lui · conquistatore / paranoico: accusa un vicino e gli dichiara guerra o apre una crisi di confine;
  //     opportunista: cerca un alleato; prudente: stato d'emergenza (stabilità +10, forza −5%); pacifista: appello al mondo
  //     (forza +10%)
  //   a suo favore · conquistatore: forte del sostegno minaccia il vicino più debole (crisi o guerra); paranoico: i vicini
  //     si riarmano (crisi); gli altri ringraziano (stabilità +5)
  // Una crisi (state.crisi: due imperi, 3 turni) è una scelta nuova per gli spettatori: "Spingi alla guerra" (incidente:
  // guerra sicura) o "Calma le acque" (negoziati: pace sicura). Se nessuno interviene, alla scadenza metà delle volte
  // degenera in guerra. L'esito torna a chi ha agito (esiti → functions/api → avviso sul sito).
  const CRISI = { TURNI: 3, MAX: 4, REAZIONE: 0.65 };
  function vicini(G, o) {
    const own = G.state.owner, out = new Set();
    for (const id of G.ownedBy(o)) for (const d of G.adj[id] || []) {
      const q = own[d];
      if (q != null && q !== o) out.add(q);
    }
    return [...out];
  }
  function apriCrisi(G, a, b) {
    const st = G.state, r = st.round;
    if (crisiTra(G, a, b)) return;
    st.crisi = st.crisi || [];
    st.crisi.push({ a, b, da: r, until: r + CRISI.TURNI });
    if (st.crisi.length > CRISI.MAX) st.crisi.shift();
  }
  function crisiTra(G, x, y) { return (G.state.crisi || []).find((c) => (c.a === x && c.b === y) || (c.a === y && c.b === x)); }
  function chiudiCrisi(G, c) {
    G.state.crisi = G.state.crisi.filter((z) => z !== c);
    if (!G.state.crisi.length) delete G.state.crisi;
  }
  // Reazione del leader di o (verso -1 contro, +1 a favore).
  function reagisci(G, o, verso, chi) {
    const st = G.state, r = st.round;
    if (o == null || !G.ownedBy(o).length || Math.random() >= CRISI.REAZIONE) return null;
    const l = st.lead && st.lead[o], c = l ? l.c : "opp", n = G.name(o), N = (q) => G.name(q);
    const capo = l && G.gov?.(o) !== "Z" ? `${l.n}, ${CARN[c] || "il leader"} ${G.pa ? G.pa("di", n) : "di " + n}` : `il governo ${G.pa ? G.pa("di", n) : "di " + n}`;
    const pre = `Reazione all'azione di ${chi}: `, ids = G.ownedBy(o);
    // Andrea 23/11: le reazioni spontanee rispettano i trattati e le crisi già aperte.
    const vic = vicini(G, o).filter((q) => !G.rel(o, q) && !crisiTra(G, o, q));
    const ostile = vic.slice().sort((a, b) => (G.rival && G.rival(o, b) ? 1 : 0) - (G.rival && G.rival(o, a) ? 1 : 0) || G.ownedBy(b).length - G.ownedBy(a).length)[0];
    st.mods = st.mods || {};
    if (verso < 0) {
      if ((c === "conq" || c === "para") && ostile != null) {
        if (Math.random() < (c === "conq" ? 0.45 : 0.3)) {
          G.setRel(o, ostile, { t: "war", n: 0, s: {} });
          return { type: "war", o, ids: [...ids, ...G.ownedBy(ostile)], text: `${pre}${capo} accusa ${G.sog(N(ostile))} e dichiara guerra` };
        }
        apriCrisi(G, o, ostile);
        return { type: "crisi", o, ids: [...ids, ...G.ownedBy(ostile)], crisi: [o, ostile], text: `${pre}${capo} accusa ${G.sog(N(ostile))}: alta tensione al confine` };
      }
      if (c === "opp") {
        const amico = vic.filter((q) => G.compat(G.ideo(o), G.ideo(q))).sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length)[0];
        if (amico != null) {
          G.setRel(o, amico, { t: "ally", until: r + (G.ts ? G.ts(30) : 30) });
          return { type: "ally", o, ids: [...ids, ...G.ownedBy(amico)], text: `${pre}${capo} cerca protezione: alleanza con ${G.sog(N(amico))}` };
        }
      }
      if (c === "paci") {
        (st.mods[o] = st.mods[o] || []).push({ m: 1.1, until: r + 2, label: "Aiuti internazionali" });
        return { type: "reazione", o, ids, text: `${pre}${capo} lancia un appello al mondo: arrivano aiuti, forza +10% per 3 round` };
      }
      if (G.pol) G.pol(o).stab = Math.min(100, G.pol(o).stab + 10);
      (st.mods[o] = st.mods[o] || []).push({ m: 0.95, until: r + 1, label: "Stato d'emergenza" });
      return { type: "reazione", o, ids, text: `${pre}${capo} proclama lo stato d'emergenza: stabilità +10, forza −5% per 2 round` };
    }
    // a favore
    if (c === "conq" && vic.length) {
      const debole = vic.slice().sort((a, b) => G.ownedBy(a).length - G.ownedBy(b).length)[0];
      if (debole != null) {
        if (Math.random() < 0.35) {
          G.setRel(o, debole, { t: "war", n: 0, s: {} });
          return { type: "war", o, ids: [...ids, ...G.ownedBy(debole)], text: `${pre}forte del sostegno, ${capo} attacca ${G.sog(N(debole))}` };
        }
        apriCrisi(G, o, debole);
        return { type: "crisi", o, ids: [...ids, ...G.ownedBy(debole)], crisi: [o, debole], text: `${pre}forte del sostegno, ${capo} minaccia ${G.sog(N(debole))}` };
      }
    }
    if ((c === "para" || G.ownedBy(o).length >= 8) && ostile != null) {
      (st.mods[ostile] = st.mods[ostile] || []).push({ m: 1.08, until: r + 2, label: "Riarmo" });
      apriCrisi(G, ostile, o);
      return { type: "crisi", o: ostile, ids: [...G.ownedBy(ostile), ...ids], crisi: [ostile, o], text: `${pre}${G.sog(N(ostile))} ${G.plur(N(ostile)) ? "si riarmano" : "si riarma"} in risposta al rafforzamento ${G.pa ? G.pa("di", n) : "di " + n}` };
    }
    if (G.pol) G.pol(o).stab = Math.min(100, G.pol(o).stab + 5);
    return { type: "reazione", o, ids, minor: true, text: `${pre}${capo} ringrazia: stabilità +5` };
  }
  // crisi scadute: metà delle volte degenerano in guerra
  function scadenzeCrisi(G, eventi) {
    const st = G.state, r = st.round;
    if (!st.crisi) return;
    for (const c of st.crisi.slice()) {
      if (!G.ownedBy(c.a).length || !G.ownedBy(c.b).length || G.rel(c.a, c.b) || !vicini(G, c.a).includes(c.b)) { chiudiCrisi(G, c); continue; }
      if (c.until > r) continue;
      chiudiCrisi(G, c);
      if (Math.random() < 0.5) {
        G.setRel(c.a, c.b, { t: "war", n: 0, s: {} });
        eventi.push({ type: "war", o: c.a, ids: [...G.ownedBy(c.a), ...G.ownedBy(c.b)], text: `La tensione tra ${G.name(c.a)} e ${G.name(c.b)} degenera: è guerra` });
      } else eventi.push({ type: "reazione", o: c.a, ids: [], minor: true, text: `Si sgonfia la crisi tra ${G.name(c.a)} e ${G.name(c.b)}` });
    }
  }

  // Andrea 23/11: da una crisi aperta due imperi che confinano con il bersaglio possono schierarsi insieme.
  function frontiContro(G, a, b) {
    return G.frontier(a).filter(([da, d]) => G.state.owner[d] === b && G.isLand(da, d));
  }
  function puoAllargare(G, a, b, c) {
    if (!a || !b || !c || new Set([a, b, c]).size !== 3) return false;
    const crisi = crisiTra(G, a, b), rapporto = G.rel(a, c);
    if (!crisi || crisi.until <= G.state.round || G.rel(a, b) || G.rel(c, b) || (rapporto && rapporto.t !== "ally")) return false;
    return frontiContro(G, a, b).length > 0 && frontiContro(G, c, b).length > 0;
  }
  function opzioniEscalation(G) {
    const opzioni = [];
    for (const crisi of G.state.crisi || []) {
      for (const [a, b] of [[crisi.a, crisi.b], [crisi.b, crisi.a]]) {
        if (!G.ownedBy(a).length || !G.ownedBy(b).length) continue;
        for (const c of vicini(G, b)) {
          if (puoAllargare(G, a, b, c)) opzioni.push({ a: G.capital(a), b: G.capital(b), c: G.capital(c) });
        }
      }
    }
    return opzioni;
  }

  // Andrea 23/11: si risolvono prima le protezioni, poi le deviazioni sulla stessa tratta.
  function risolviVoli(G, coda, eseguiti, scartati, esiti, eventi) {
    const st = G.state, risultati = [];
    for (const iv of coda) {
      if (!TIPI[iv.tipo]?.volo) continue;
      const v = (st.viaggi || []).find((x) => x.r === st.round && idVolo(x) === iv.volo?.id);
      const dest = iv.b == null ? null : st.owner[iv.b];
      if (!v || !G.ownedBy(v.o).length || v.a !== iv.a || !mosseVolo(iv.volo.mosse) ||
          (iv.tipo === "deviazione" && (!v.alternative?.includes(iv.b) || dest == null || G.atWar(v.o, dest)))) {
        scartati.push(iv.n);
        continue;
      }
      risultati.push({ iv, v });
    }
    risultati.sort((a, b) => Number(b.iv.tipo === "protezione") - Number(a.iv.tipo === "protezione"));
    for (const { iv, v } of risultati) {
      if (v.dest) { scartati.push(iv.n); continue; }
      const score = Math.max(0, iv.volo.mosse.reduce((n, m) => n + MOSSE_VOLO[m][Math.floor(Math.random() * 6)], 0));
      const dov = G.origName(v.a);
      let text;
      if (iv.tipo === "protezione") {
        v.scorta = Math.min(300, (v.scorta || 0) + 35 + score * 10);
        text = `Volo presidenziale verso ${dov}: scorta rinforzata (${score} ai dadi)`;
      } else {
        const p = Math.min(0.85, 0.35 + score * 0.055) / (1 + (v.scorta || 0) / 180);
        if (Math.random() < p) {
          v.dest = iv.b;
          text = `Volo presidenziale deviato da ${dov} verso ${G.origName(v.dest)} (${score} ai dadi)`;
        } else text = `Deviazione fallita: il volo presidenziale resta diretto a ${dov} (${score} ai dadi)`;
      }
      eseguiti.push(iv.n);
      esiti.push({ n: iv.n, it: text });
      eventi.push({ type: "reazione", o: v.o, ids: [v.da, v.a, v.dest].filter(Boolean), text, minor: iv.tipo === "protezione" });
      if (v.dest && G.chron) G.chron(v.o, text, "leak");
    }
  }

  // applica la coda (in ordine di arrivo) allo stato del motore. Restituisce gli eventi da mandare in onda, gli interventi
  // eseguiti e quelli scartati (bersaglio non più valido: i punti tornano). Quelli oltre i limiti restano in coda.
  function applica(G, coda) {
    const st = G.state, own = st.owner, r = st.round, eventi = [], eseguiti = [], scartati = [], colpiti = {}, premi = [], esiti = [];
    scadenzeCrisi(G, eventi);
    risolviVoli(G, coda, eseguiti, scartati, esiti, eventi);
    const pre = "Intervento degli spettatori: ";
    let inPiano = false; // azione di un piano coordinato: niente limite per impero
    const pieno = (o) => !inPiano && (colpiti[o] || 0) >= MAX_BERSAGLIO;
    const piani = {}; // piano → { o, tipi: [] } delle azioni partite
    const segna = (o, tipo) => {
      const v = FAVORE.has(tipo) ? 1 : CONTRO.has(tipo) ? -1 : 0;
      if (!v || o == null) return;
      st.press = st.press || {};
      (st.press[o] = st.press[o] || []).push({ r, s: v });
    };
    for (const iv of coda || []) {
      if (eseguiti.length >= MAX_EPISODIO && !iv.piano) break;
      inPiano = !!iv.piano;
      const T = TIPI[iv.tipo];
      if (T?.volo) continue;
      if (iv.missione && (iv.tipo !== "sostegno" || own[iv.a] !== iv.b)) { scartati.push(iv.n); continue; }
      let o = null, ev = null, aspetta = false;
      if (!T) { /* tipo sconosciuto: scartato */ }
      else if (T.tre) {
        const a = own[iv.a], b = own[iv.b], c = own[iv.c];
        if (st.guerratre?.r !== r && puoAllargare(G, a, b, c)) {
          o = b;
          for (const q of [a, c]) {
            const crisi = crisiTra(G, q, b);
            if (crisi) chiudiCrisi(G, crisi);
            G.setRel(q, b, { t: "war", n: 0, s: {} });
          }
          if (!G.rel(a, c)) G.setRel(a, c, { t: "ally", until: r + (G.ts ? G.ts(20) : 20) });
          st.guerratre = { r, a, b, c };
          const text = `Intervento degli spettatori: ${G.name(a)} e ${G.name(c)} dichiarano guerra ${G.pa("a", G.name(b))}`;
          ev = { type: "war", o: b, ids: [iv.a, iv.b, iv.c], text };
          if (G.chron) G.chron(b, text, "war");
        }
      }
      else if (iv.tipo === "spedizione") {
        o = own[iv.a];
        if (o != null && G.cercabili && G.cercabili(iv.a).length) {
          const k = G.prospezione(iv.a), IN = G.prep("in", G.origName(iv.a));
          if (k) { const t = G.testoScoperta(iv.a, k); ev = { type: "scoperta", o, ids: [iv.a], text: `Spedizione degli spettatori. ${t}` }; if (G.chron) G.chron(o, t, "scoperta"); premi.push({ n: iv.n, punti: T.premio }); }
          else ev = { type: "viewer", o, ids: [iv.a], minor: true, text: `Spedizione degli spettatori ${IN}: niente di utile, si torna a mani vuote` };
        }
      }
      else if (iv.k != null && (iv.tipo === "potenziamento" || iv.tipo === "crisi")) {
        // La diretta applica l'effetto sulle cinque battaglie a partire dallo slot k.
        // Il bollettino registra l'azione per storico e accrediti.
        o = iv.oa;
        if (o != null && G.ownedBy(o).length) {
          const nome = G.name(o), bonus = Math.round(bonusSostegno(iv.monete) * 100);
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: iv.tipo === "potenziamento" ?
            `${pre}sostegno ${G.prep("a", nome)}: forza +${bonus}% per 5 round` :
            `${pre}disordini ${G.prep("in", nome)}: forza −${bonus}% per 5 round` };
        }
      }
      else if (iv.tipo === "potenziamento") {
        // sostegno pagato a monete: niente limite per impero né reazioni dei leader, effetto per 5 round
        o = own[iv.a];
        const bonus = bonusSostegno(iv.monete);
        if (o != null && bonus) {
          st.mods = st.mods || {};
          (st.mods[o] = st.mods[o] || []).push({ m: 1 + bonus, until: r + T.round - 1, label: "Sostegno degli spettatori" });
          const n = G.name(o);
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}sostegno ${G.prep("a", n)}: forza +${Math.round(bonus * 100)}% per ${T.round} round` };
        }
      }
      else if (iv.tipo === "guerra") {
        // guerra forzata: immediata e sicura, i leader non decidono. Ostilità al massimo, crisi aperte chiuse.
        const x = own[iv.a], y = own[iv.b];
        if (x != null && y != null && x !== y) {
          o = y;
          const ids = [...G.ownedBy(x), ...G.ownedBy(y)];
          const cr = crisiTra(G, x, y);
          if (cr) chiudiCrisi(G, cr);
          // "forzata": per 5 round nessuna pace, tregua o spegnimento della guerra (js/game.js setRel e diplomazia)
          const guerra = G.atWar(x, y) ? G.rel(x, y) : G.setRel(x, y, { t: "war", n: 0, s: {} });
          if (guerra) guerra.forzata = r + T.attesa - 1;
          if (G.cambiaOstilita) G.cambiaOstilita(x, y, 100);
          ev = { type: "war", o, ids, text: `${pre}guerra forzata tra ${G.name(x)} e ${G.name(y)}` };
          if (G.chron) G.chron(y, ev.text, "war");
        }
      }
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
        if (l && l.c === "conq" && G.gov?.(o) !== "Z" && G.ownedBy(o).length >= 6 && G.forceCoalition) {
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
          const sorteggio = G.settings.ricercaLenta;
          if (sorteggio) (st.mods[o] ||= []).push({ m: 1.25, until: r + 1, label: "Mercenari" });
          else { (st.merc ||= {})[o] = r + 4; }
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}mercenari al soldo ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)}: forza +25% ${sorteggio ? "fino al prossimo aggiornamento" : "nel prossimo scontro"}` };
        }
      } else if (iv.tipo === "mediazione") {
        const x = own[iv.a], y = own[iv.b];
        if (x != null && y != null && x !== y) {
          o = x;
          if (pieno(x)) aspetta = true;
          else {
            const acc = (q) => (st.lead && st.lead[q] ? ACCETTA[st.lead[q].c] || 0.5 : 0.5);
            const ax = acc(x), ay = acc(y), ids = [...G.ownedBy(x), ...G.ownedBy(y)], no = ax <= ay ? x : y, si = no === x ? y : x;
            const rl = G.rel ? G.rel(x, y) : null;
            const cr = crisiTra(G, x, y);
            if (cr && !G.atWar(x, y)) {
              chiudiCrisi(G, cr);
              G.setRel(x, y, { t: "peace", until: r + (G.ts ? G.ts(20) : 20) });
              ev = { type: "peace", o, ids, text: `${pre}la crisi tra ${G.name(x)} e ${G.name(y)} rientra: firmano un patto di non aggressione` };
            } else if (G.atWar(x, y)) {
              if (Math.random() < Math.sqrt(ax * ay)) {
                G.setRel(x, y, { t: "peace", until: r + (G.ts ? G.ts(30) : 30) });
                ev = { type: "viewer", o, ids, text: `${pre}negoziati riusciti, pace tra ${G.name(x)} e ${G.name(y)}` };
              } else ev = { type: "viewer", o, ids, text: `${pre}negoziati falliti, ${G.name(no)} rifiuta la pace con ${G.name(si)}` };
            } else if (rl && rl.t === "ally") ev = { type: "viewer", o, ids, text: `${pre}${G.name(x)} e ${G.name(y)} rinnovano la loro alleanza` };
            else if (Math.random() < ax * ay) { // un'alleanza è più difficile della pace
              G.setRel(x, y, { t: "ally", until: r + (G.ts ? G.ts(30) : 30) });
              ev = { type: "ally", o, ids, text: `${pre}negoziati riusciti, alleanza tra ${G.name(x)} e ${G.name(y)}` };
            } else ev = { type: "viewer", o, ids, text: `${pre}negoziati falliti, ${G.name(no)} non vuole allearsi con ${G.name(si)}` };
          }
        }
      } else if (iv.tipo === "incidente") {
        // incidente di confine: il leader più bellicoso dei due decide se farne una guerra
        const x = own[iv.a], y = own[iv.b];
        if (x != null && y != null && x !== y) {
          o = y;
          if (pieno(y)) aspetta = true;
          else {
            const car = (q) => (st.lead && st.lead[q] ? st.lead[q].c : "opp"), gx = GUERRA[car(x)] || 0.5, gy = GUERRA[car(y)] || 0.5;
            const chi = gx >= gy ? x : y, altro = chi === x ? y : x, ids = [...G.ownedBy(x), ...G.ownedBy(y)];
            const l = G.gov?.(chi) === "Z" ? null : st.lead?.[chi], capo = l ? `${l.n}, ${CARN[l.c] || "il leader"} ${G.pa ? G.pa("di", G.name(chi)) : "di " + G.name(chi)}` : `il governo ${G.pa ? G.pa("di", G.name(chi)) : "di " + G.name(chi)}`;
            const cr = crisiTra(G, x, y);
            if (G.atWar(x, y)) ev = { type: "war", o, ids, text: `${pre}incidente di confine tra ${G.name(x)} e ${G.name(y)}: la guerra si inasprisce` };
            else if (cr || Math.random() < Math.max(gx, gy)) {
              if (cr) chiudiCrisi(G, cr);
              G.setRel(chi, altro, { t: "war", n: 0, s: {} });
              ev = { type: "war", o, ids, text: `${pre}incidente di confine tra ${G.name(x)} e ${G.name(y)}: ${capo} dichiara guerra` };
            } else {
              if (G.pol) for (const q of [x, y]) G.pol(q).stab = Math.max(0, G.pol(q).stab - 5);
              ev = { type: "viewer", o, ids, text: `${pre}incidente di confine tra ${G.name(x)} e ${G.name(y)}: ${capo} sceglie di non rispondere` };
            }
          }
        }
      }
      else if (T.bonus) {
        // azioni bonus: bersaglio = un territorio dell'impero (la capitale nella lista del sito)
        o = own[iv.a];
        const n = o != null ? G.name(o) : "";
        if (o != null && pieno(o)) aspetta = true;
        else if (o != null && iv.tipo === "epidemia") { const m = G.startEpidemia && G.startEpidemia(o); if (m) ev = { type: "epidemia", o, ids: G.ownedBy(o), text: `${pre}${m} esplode ${G.prep("in", n)}` }; }
        else if (o != null && iv.tipo === "vaccino") { if (G.curaEpidemia && G.curaEpidemia(o)) ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}arriva il vaccino ${G.prep("in", n)}: epidemia finita` }; }
        else if (o != null && iv.tipo === "golpe") { const x = G.regimeChange && G.regimeChange(o, true, "Colpo di stato"); if (x) ev = { type: "coup", o, ids: G.ownedBy(o), text: pre + x.text.charAt(0).toLowerCase() + x.text.slice(1) }; }
        else if (o != null && iv.tipo === "ricostruzione") {
          st.mods = st.mods || {};
          (st.mods[o] = st.mods[o] || []).push({ m: T.m, until: r + T.round - 1, label: "Piano di ricostruzione" });
          if (G.pol) G.pol(o).stab = Math.min(100, G.pol(o).stab + 20);
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}piano di ricostruzione per ${G.sog ? G.sog(n) : n}: forza +30% per ${T.round} round` };
        } else if (o != null && iv.tipo === "guerracivile" && G.civilWar) {
          const agg = {}; for (const id in own) (agg[own[id]] = agg[own[id]] || []).push(id);
          if ((agg[o] || []).length >= 4) { const e = G.civilWar(o, agg); if (e) { e.text = pre + e.text.charAt(0).toLowerCase() + e.text.slice(1); ev = e; } }
        } else if (o != null && iv.tipo === "alleanza" && G.setRel && iv.b) {
          const q = own[iv.b];
          if (q != null && q !== o) { G.setRel(o, q, { t: "ally", until: r + (G.ts ? G.ts(30) : 30) }); ev = { type: "ally", o, ids: [...G.ownedBy(o), ...G.ownedBy(q)], text: `${pre}alleanza imposta tra ${G.name(o)} e ${G.name(q)}` }; }
        } else if (o != null && iv.tipo === "alleanza" && G.setRel) {
          const vic = new Set();
          for (const id of G.ownedBy(o)) for (const d of G.adj[id] || []) if (own[d] != null && own[d] !== o) vic.add(own[d]);
          const pop = (q) => G.ownedBy(q).length;
          const q = [...vic].filter((q) => !G.atWar(o, q)).sort((a, b) => pop(b) - pop(a))[0];
          if (q != null) { G.setRel(o, q, { t: "ally", until: r + (G.ts ? G.ts(30) : 30) }); ev = { type: "ally", o, ids: [...G.ownedBy(o), ...G.ownedBy(q)], text: `${pre}alleanza imposta tra ${G.name(o)} e ${G.name(q)}` }; }
        } else if (o != null && iv.tipo === "blocco" && st.eco) {
          let k = 0;
          for (const t of st.eco.r) if (t.k !== "nero" && (own[t.a] === o || own[t.b] === o)) { t.x = { k: "blocco", by: null, until: r + T.round - 1 }; k++; }
          if (k) ev = { type: "blockade", o, ids: G.ownedBy(o), text: `${pre}blocco totale ${G.pa ? G.pa("di", n) : "di " + n}: chiuse ${k} tratte per ${T.round} round` };
        } else if (o != null && iv.tipo === "scudo") {
          st.scudo = st.scudo || {}; st.scudo[o] = r + T.round - 1;
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}scudo antimissile a protezione ${G.pa ? G.pa("di", n) : "di " + n} per ${T.round} round` };
        } else if (o != null && iv.tipo === "ispettori") {
          st.ispez = st.ispez || {}; st.ispez[o] = r + T.round - 1;
          ev = { type: "viewer", o, ids: G.ownedBy(o), text: `${pre}ispettori internazionali ${G.prep("in", n)}: niente testate nucleari per ${T.round} round` };
        }
      }
      if (aspetta) continue; // stesso impero già colpito due volte: resta in coda per il prossimo episodio
      if (!ev) { scartati.push(iv.n); continue; }
      colpiti[o] = (colpiti[o] || 0) + 1;
      eventi.push(ev);
      eseguiti.push(iv.n);
      if (iv.missione && iv.tipo === "sostegno") {
        (st.difeseSpettatori ||= []).push({ n: iv.n, a: iv.a, o, fine: r + 2 });
      }
      if (iv.piano && o != null) { const p = (piani[iv.piano] = piani[iv.piano] || { o, tipi: [] }); p.tipi.push(iv.tipo); }
      segna(o, iv.tipo);
      const verso = FAVORE.has(iv.tipo) ? 1 : CONTRO.has(iv.tipo) && iv.tipo !== "incidente" ? -1 : 0;
      const rz = verso && !iv.piano ? reagisci(G, o, verso, String(iv.nome || "uno spettatore").slice(0, 40)) : null;
      if (rz) {
        eventi.push(rz);
        // Andrea 23/11: il TG legge la cronaca e valuta la potenza più popolosa della coppia.
        if (rz.crisi) {
          const [a, b] = rz.crisi;
          G.chron(G.totals(a).pop >= G.totals(b).pop ? a : b, rz.text, rz.type);
        }
      }
      if (!iv.piano) esiti.push({ n: iv.n, it: (rz || ev).text });
    }
    reazioni(G, eventi);
    // effetto in più dei piani coordinati
    for (const k in piani) {
      const p = piani[k];
      if (p.tipi.length < 2 || !G.ownedBy(p.o).length) continue;
      const fav = PIANO.FAVORE.includes(p.tipi[0]), d = 5 * p.tipi.length;
      if (G.pol) G.pol(p.o).stab = Math.max(0, Math.min(100, G.pol(p.o).stab + (fav ? d : -d)));
      const BREVE = { sostegno: "sostegno", ricostruzione: "ricostruzione", scudo: "scudo antimissile", ispettori: "ispettori", crisi: "disordini", epidemia: "epidemia", golpe: "colpo di stato", guerracivile: "guerra civile", blocco: "blocco totale" };
      const nomi = p.tipi.map((t) => BREVE[t] || t).join(", ");
      eventi.push({ type: "viewer", o: p.o, ids: G.ownedBy(p.o), text: fav ? `Piano coordinato degli spettatori a favore ${G.pa ? G.pa("di", G.name(p.o)) : "di " + G.name(p.o)} (${nomi}): stabilità +${d}` : `Piano coordinato degli spettatori contro ${G.sog ? G.sog(G.name(p.o)) : G.name(p.o)} (${nomi}): il governo vacilla, stabilità −${d}` });
    }
    return { eventi, eseguiti, scartati, premi, esiti };
  }
  // ---- azioni a tempo (Andrea 16/11): partono subito, colpiscono dopo alcuni turni; nel frattempo chiunque spende punti
  // per la difesa o per rinforzare l'attacco. All'impatto: probabilità = attacco / (attacco + difesa), poi la fortuna.
  const ATTACCHI = {
    // 18/11 (Andrea): si sceglie da dove parte e dove arriva; colpisce entro mezz'ora; chi lancia decide secondo il carattere
    missile: { costo: 40, turni: 1, base: 20, m: 0.8, durata: 3, stab: 10, da: 1, ostilita: { colpito: 30, intercettato: 10 }, it: "Missile: scegli chi lancia e il bersaglio. Il leader decide se lanciare al prossimo aggiornamento del mondo. Il missile si può intercettare", en: "Missile: pick the launcher and the target. The leader decides whether to fire at the next world update. The missile can be intercepted" },
    // nucleare (azione bonus): programma finanziato anche a quote (rinforzi); al turno dopo (22/11, Andrea: tolta l'attesa di
    // 3 ore "così vediamo subito l'animazione") il leader di un impero nemico decide se premere il bottone, secondo il
    // carattere; chi lancia si ritrova il mondo contro
    // attentato all'aereo presidenziale (Andrea 23/11: "rarissimi movimenti segnalati dei presidenti, fuga di notizie, con
    // token far ammazzare il presidente"): solo su un volo trapelato (pianificaViaggi), la scorta difende
    attentato: { costo: 1000, turni: 1, base: 600, bonus: 1, da: 1, viaggio: 1, it: "Attentato all'aereo presidenziale: se riesce il presidente muore e il paese cade nel caos (nuovo regime, forza −25% per 5 round, a volte guerra civile). La scorta lo difende", en: "Attack on the presidential plane: if it succeeds the president dies and the country falls into chaos (new regime, strength −25% for 5 rounds, sometimes civil war). The escort defends it" },
    nucleare: { costo: 1500, turni: 1, base: 300, m: 0.5, durata: 8, stab: 30, bonus: 1, da: 1, ostilita: { colpito: 65, intercettato: 20 }, it: "Programma nucleare: scegli chi lancia e il bersaglio. Serve uranio (suo o di un alleato). Al prossimo aggiornamento del mondo il leader decide se lanciare (un pacifista può rifiutare). Chi lancia si ritrova il mondo contro", en: "Nuclear programme: pick the launcher and the target. It needs uranium (its own or an ally's). At the next world update the leader decides whether to launch (a pacifist may refuse). Whoever launches turns the world against them" },
  };
  // probabilità che un leader prema il bottone, per carattere (js/potenze.js)
  const LANCIA = { conq: 0.95, para: 0.85, opp: 0.65, prud: 0.35, paci: 0.08 };
  const LANCIA_M = { conq: 0.97, para: 0.9, opp: 0.8, prud: 0.55, paci: 0.2 }; // un missile si lancia più volentieri
  const CARN = { conq: "il conquistatore", para: "il paranoico", opp: "l'opportunista", prud: "il prudente", paci: "il pacifista" };
  const CONTRAEREA = TIPI.scudo.costo;
  const MAX_ATTACCHI = 10, MAX_SU_BERSAGLIO = 3, RINFORZO = [5, 100]; // attivi al massimo; punti per ogni rinforzo o difesa
  function reazioneNucleare(G, aggressore, bersaglio, eventi) {
    if (G.ownedBy(aggressore).length >= 2 && G.forceCoalition?.(aggressore, eventi)) return;
    const vicino = G.POT?.pattoDifensivo && vicini(G, bersaglio).find(o => o !== aggressore && !G.atWar(o, bersaglio) &&
      G.rel(o, aggressore)?.t !== "ally" && G.compat(G.ideo(o), G.ideo(bersaglio)) && !G.alleatiDifesa?.(bersaglio).includes(o));
    const patto = vicino == null ? null : G.POT?.pattoDifensivo([bersaglio, vicino], 8);
    if (patto?.ok) { eventi.push(patto.evento); return; }
    const mods = (G.state.mods ||= {});
    (mods[aggressore] ||= []).push({ m: 0.8, until: G.state.round + 9, label: "Isolamento internazionale" });
    eventi.push({ type: "reazione", o: aggressore, ids: G.ownedBy(aggressore),
      text: `Sanzioni internazionali: ${G.name(aggressore)} perde il 20% di forza per 10 round` });
  }
  // lista = attacchi arrivati all'impatto [{ n, tipo, a, nome, att, dif }] (att = costo + rinforzi, dif = difese degli spettatori)
  function risolviAttacchi(G, lista) {
    const st = G.state, own = st.owner, r = st.round, eventi = [], risolti = [];
    for (const x of lista || []) {
      const T = ATTACCHI[x.tipo], o = T ? own[x.a] : null;
      if (!T || o == null) { risolti.push({ n: x.n, esito: "scartato" }); continue; }
      const scudo = st.scudo && st.scudo[o] >= r ? (x.tipo === "nucleare" ? 6000 : 400) : 0; // scudo antimissile degli spettatori
      // tecnologie (js/tecnica.js, 23/11): satelliti +25% e costellazione di navigazione +25% alla difesa di base
      const tec = G.tecHa && G.ecoOn && G.ecoOn() ? (G.tecHa(o, "satelliti") ? 0.25 : 0) + (G.tecHa(o, "gps") ? 0.25 : 0) + (G.futHa && G.futHa(o, "scudo") ? 0.35 : 0) : 0; // scudo orbitale (js/eventi.js)
      const att = Math.max(1, +x.att || T.costo), dif = T.base * (1 + tec) + Math.max(0, +x.dif || 0) + scudo;
      let p = att / (att + dif);
      const chi = String(x.nome || "uno spettatore").slice(0, 40), dove = G.origName ? G.origName(x.a) : x.a;
      const tiro = Math.random();
      let colpito = tiro < p;
      const car = (q) => (st.lead && st.lead[q] ? st.lead[q].c : "opp");
      const capoDi = (q) => { const l = G.gov?.(q) === "Z" ? null : st.lead?.[q]; return l ? `${l.n}, ${CARN[l.c] || "il leader"} ${G.pa ? G.pa("di", G.name(q)) : "di " + G.name(q)}` : `il governo ${G.pa ? G.pa("di", G.name(q)) : "di " + G.name(q)}`; };
      // chi lancia l'ha scelto lo spettatore (18/11): se non esiste più o è lo stesso impero del bersaglio, niente lancio (punti restituiti)
      const qs = x.da != null ? own[x.da] : undefined;
      // territorio da cui parte il lancio, per l'animazione sul sito (Andrea 22/11): quello scelto, altrimenti uno di chi lancia
      const daQ = (q) => (x.da != null && own[x.da] === q ? x.da : G.ownedBy(q)[0]);
      if (x.tipo === "attentato") {
        // il volo deve essere uno di quelli trapelati (stato.viaggi); il presidente è di chi viaggia, non di chi ospita
        const v = (st.viaggi || []).find((y) => String(y.a) === String(x.a) && String(y.da) === String(x.da));
        if (!v || !G.ownedBy(v.o).length || G.gov?.(v.o) === "Z") { eventi.push({ type: "difesa", o, ids: [x.a], text: `Attentato annullato: il volo presidenziale verso ${dove} non c'era più` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "fermo" }); continue; }
        // La protezione si risolve prima dell'attentato. Se il volo è deviato, il bersaglio originario viene meno.
        if (v.dest) { risolti.push({ n: x.n, tipo: x.tipo, esito: "fermo" }); continue; }
        if (v.scorta) { p = att / (att + dif + v.scorta); colpito = tiro < p; }
        const q = v.o, capo = v.capo ? `${v.capo}, presidente ${G.pa ? G.pa("di", G.name(q)) : "di " + G.name(q)}` : capoDi(q), di = G.pa ? G.pa("di", G.name(q)) : "di " + G.name(q);
        if (!colpito) {
          eventi.push({ type: "difesa", o: q, ids: [x.da, x.a], text: `Attentato sventato: la scorta ${di} abbatte gli aggressori e ${capo} arriva illeso a destinazione (${dove}). L'operazione era finanziata da ${chi}`, abbattuto: { da: x.da, a: x.a, ok: 0 } });
          risolti.push({ n: x.n, tipo: x.tipo, esito: "intercettato", p: Math.round(p * 100) });
          continue;
        }
        st.mods = st.mods || {};
        (st.mods[q] = st.mods[q] || []).push({ m: 0.75, until: r + 4, label: "Presidente ucciso" });
        if (G.pol) G.pol(q).stab = Math.max(0, G.pol(q).stab - 40);
        const rc = G.regimeChange ? G.regimeChange(q, true, "Attentato") : null;
        const testo = `Attentato: l'aereo di ${capo} è stato abbattuto in volo (destinazione ${dove}). Il paese è nel caos: forza −25% per 5 round` + (rc && rc.text ? `. ${rc.text}` : "");
        eventi.push({ type: "attentato", o: q, ids: G.ownedBy(q), text: testo, abbattuto: { da: x.da, a: x.a, ok: 1 } });
        if (G.chron) G.chron(q, testo, "attentato");
        // a volte il paese si spacca
        if (Math.random() < 0.15 && G.civilWar) { const agg = {}; for (const id in own) (agg[own[id]] = agg[own[id]] || []).push(id); if ((agg[q] || []).length >= 4) { const e = G.civilWar(q, agg); if (e) eventi.push(e); } }
        st.viaggi = (st.viaggi || []).filter((y) => y !== v);
        risolti.push({ n: x.n, tipo: x.tipo, esito: "colpito", p: Math.round(p * 100) });
        continue;
      }
      if (x.da != null && (qs == null || qs === o)) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Lancio annullato: chi doveva lanciare su ${dove} non può più farlo` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "fermo" }); continue; }
      if (x.tipo === "nucleare" && qs != null && st.ispez && st.ispez[qs] >= r) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Programma nucleare fermo: gli ispettori internazionali bloccano ${G.sog ? G.sog(G.name(qs)) : G.name(qs)}` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "fermo" }); continue; }
      if (x.tipo === "missile" && qs != null) {
        const capo = capoDi(qs), dove2 = G.name(o) === dove ? dove : `${dove} (${G.name(o)})`;
        if (G.tecHa && G.ecoOn && G.ecoOn() && !G.tecHa(qs, "missili")) colpito = Math.random() < p * 0.5; // senza missili balistici: mira peggiore
        if (Math.random() >= (LANCIA_M[car(qs)] || 0.6)) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Missile rimasto a terra: ${capo} si rifiuta di colpire ${dove2}` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "rifiutato" }); continue; }
        if (G.setRel && !G.atWar(qs, o)) G.setRel(qs, o, { t: "war", n: 0, s: {} }); // il lancio è un atto di guerra
        G.cambiaOstilita(qs, o, T.ostilita[colpito ? "colpito" : "intercettato"]);
        if (colpito) {
          st.mods = st.mods || {};
          (st.mods[o] = st.mods[o] || []).push({ m: T.m, until: r + T.durata - 1, label: "Colpito da un missile" });
          if (G.pol) G.pol(o).stab = Math.max(0, G.pol(o).stab - T.stab);
          st.press = st.press || {}; (st.press[o] = st.press[o] || []).push({ r, s: -1 });
          eventi.push({ type: "attacco", o, ids: [x.a], text: `Impatto: ${capo} lancia un missile su ${dove2}, finanziato da ${chi}: forza −20% per ${T.durata} round. È guerra`, lancio: { da: x.da, k: "missile", ok: 1 } });
        } else eventi.push({ type: "difesa", o, ids: [x.a], text: `Intercettato: ${capo} lancia un missile su ${dove2}, ma la contraerea lo abbatte. È guerra`, lancio: { da: x.da, k: "missile", ok: 0 } });
        risolti.push({ n: x.n, tipo: x.tipo, esito: colpito ? "colpito" : "intercettato", p: Math.round(p * 100) });
        continue;
      }
      if (x.tipo === "nucleare") {
        // chi lancia: il nemico in guerra con il bersaglio più propenso a farlo (niente ispettori); se nessuno è in guerra,
        // il vicino più ostile. Poi decide il suo leader.
        const nemici = [];
        for (const k in st.dip || {}) { const v = st.dip[k]; if (v.t !== "war") continue; const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1); const q = a === o ? b : b === o ? a : null; if (q != null && G.ownedBy(q).length && !(st.ispez && st.ispez[q] >= r)) nemici.push(q); }
        if (!nemici.length) for (const id of G.ownedBy(o)) for (const d of G.adj[id] || []) { const q = own[d]; if (q != null && q !== o && !nemici.includes(q) && !(st.ispez && st.ispez[q] >= r) && !(G.rel && G.rel(o, q) && G.rel(o, q).t === "ally")) nemici.push(q); }
        const q = qs != null ? qs : nemici.sort((a, b) => (LANCIA[car(b)] || 0.5) - (LANCIA[car(a)] || 0.5))[0];
        if (q == null) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Programma nucleare fermo: nessun nemico ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)} può lanciare la testata finanziata da ${chi}` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "fermo" }); continue; }
        // risorse (Andrea 23/11): senza uranio, proprio o di un alleato, la testata non si costruisce (punti restituiti)
        if (G.haRisorsa && G.ecoOn && G.ecoOn() && !G.haRisorsa(q, "uranio", true)) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Programma nucleare fermo: ${G.sog ? G.sog(G.name(q)) : G.name(q)} non ha uranio, né alleati che glielo diano` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "fermo" }); continue; }
        const capo = capoDi(q);
        if (Math.random() >= (LANCIA[car(q)] || 0.5)) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Il bottone resta intatto: ${capo} si rifiuta di lanciare la testata su ${dove}` }); risolti.push({ n: x.n, tipo: x.tipo, esito: "rifiutato" }); continue; }
        if (G.setRel && !G.atWar(q, o)) G.setRel(q, o, { t: "war", n: 0, s: {} });
        G.cambiaOstilita(q, o, T.ostilita[colpito ? "colpito" : "intercettato"]);
        if (!colpito) { eventi.push({ type: "difesa", o, ids: [x.a], text: `Testata intercettata: ${capo} lancia su ${dove}, ma la difesa ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)} la abbatte in volo`, lancio: { da: daQ(q), k: "nucleare", ok: 0 } }); risolti.push({ n: x.n, tipo: x.tipo, esito: "intercettato", p: Math.round(p * 100) }); continue; }
        st.mods = st.mods || {};
        (st.mods[o] = st.mods[o] || []).push({ m: T.m, until: r + T.durata - 1, label: "Attacco nucleare" });
        if (G.pol) G.pol(o).stab = Math.max(0, G.pol(o).stab - T.stab);
        const testo = `Attacco nucleare: ${capo} colpisce ${G.name(o) === dove ? dove : `${dove} (${G.name(o)})`}. Forza dimezzata per ${T.durata} round`;
        eventi.push({ type: "nucleare", o, ids: [x.a], text: testo, lancio: { da: daQ(q), k: "nucleare", ok: 1 } });
        if (G.chron) G.chron(q, testo, "nucleare");
        reazioneNucleare(G, q, o, eventi);
        risolti.push({ n: x.n, tipo: x.tipo, esito: "colpito", p: Math.round(p * 100) });
        continue;
      }
      if (colpito) {
        st.mods = st.mods || {};
        (st.mods[o] = st.mods[o] || []).push({ m: T.m, until: r + T.durata - 1, label: "Colpito da un missile" });
        if (G.pol) G.pol(o).stab = Math.max(0, G.pol(o).stab - T.stab);
        st.press = st.press || {}; (st.press[o] = st.press[o] || []).push({ r, s: -1 }); // conta per la reazione del mondo
        eventi.push({ type: "attacco", o, ids: [x.a], text: `Impatto: il missile di ${chi} colpisce ${dove} (${G.name(o)}): forza −20% per ${T.durata} round`, lancio: { k: "missile", ok: 1 } });
      } else eventi.push({ type: "difesa", o, ids: [x.a], text: `Intercettato: la contraerea ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)} abbatte il missile di ${chi} su ${dove}`, lancio: { k: "missile", ok: 0 } });
      risolti.push({ n: x.n, tipo: x.tipo, esito: colpito ? "colpito" : "intercettato", p: Math.round(p * 100) });
    }
    reazioni(G, eventi);
    return { eventi, risolti };
  }
  // ---- viaggi dei presidenti (Andrea 23/11): raramente un presidente vola (da un alleato, al fronte, in un suo
  // territorio) e la notizia trapela. Il volo avviene durante il turno appena pubblicato (parte/arriva, orari veri); chi
  // vuole può organizzare un attentato (azione a tempo "attentato"), che si risolve al turno dopo.
  const VIAGGIO_P = 0.2;
  function pianificaViaggi(G, ora) {
    const st = G.state, own = st.owner, r = st.round, out = [];
    st.viaggi = (st.viaggi || []).filter((v) => v.r >= r - 2 && G.gov?.(v.o) !== "Z");
    for (const v of st.viaggi) {
      if (!v.dest || v.r !== r - 1 || !G.ownedBy(v.o).length || own[v.dest] == null) continue;
      // La nuova tratta sostituisce la destinazione. Il rientro mostra il tragitto di ritorno.
      const da = v.dest === v.da ? v.a : v.da;
      out.push({ r, o: v.o, da, a: v.dest, capo: v.capo, scopo: "deviazione", parte: ora.toISOString(), arriva: new Date(ora.getTime() + 7 * 60e3).toISOString() });
    }
    if (out.length || Math.random() >= VIAGGIO_P) return out;
    const owners = (G.owners ? G.owners() : []).filter((o) => G.gov?.(o) !== "Z" && G.ownedBy(o).length && G.capital && G.capital(o) != null);
    if (!owners.length) return out;
    let tot = 0; const pesi = owners.map((o) => (tot += Math.sqrt(G.ownedBy(o).length)));
    const x0 = Math.random() * tot, o = owners[pesi.findIndex((w) => w >= x0)];
    const cap = G.capital(o), mete = [];
    for (const q of G.allies ? G.allies(o) : []) { const c = G.capital && G.capital(q); if (c != null && own[c] === q) mete.push({ a: c, scopo: "alleato", q }); }
    const nemici = new Set(G.wars ? G.wars(o).map(String) : []);
    for (const id of G.ownedBy(o)) if (id !== cap && (G.adj[id] || []).some((d) => nemici.has(String(own[d])))) mete.push({ a: id, scopo: "fronte" });
    for (const id of G.ownedBy(o)) if (id !== cap && mete.length < 40) mete.push({ a: id, scopo: "visita" });
    if (!mete.length) return out;
    const pref = mete.filter((m) => m.scopo !== "visita"), pool = pref.length && Math.random() < 0.7 ? pref : mete, m = pool[Math.floor(Math.random() * pool.length)];
    const capo = st.lead && st.lead[o] ? st.lead[o].n : null;
    const parte = new Date(ora.getTime() + (300 + Math.random() * 900) * 1000), arriva = new Date(parte.getTime() + (420 + Math.random() * 480) * 1000);
    const v = { r, o, da: cap, a: m.a, scopo: m.scopo, capo: capo || undefined, ospite: m.q != null ? m.q : undefined, parte: parte.toISOString(), arriva: arriva.toISOString() };
    // Possibili mete già valide per quel presidente, più il rientro alla capitale.
    v.alternative = [...new Set([...pref, ...mete].map((x) => x.a).filter((a) => a !== m.a && a !== cap))].slice(0, 2);
    v.alternative.push(cap);
    st.viaggi.push({ r, o, da: cap, a: m.a, capo: v.capo, alternative: v.alternative });
    out.push(v);
    const chi = capo ? `${capo}, presidente ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)}` : `Il presidente ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)}`;
    const dove = G.origName ? G.origName(m.a) : m.a;
    const perche = m.scopo === "alleato" ? "per un vertice con l'alleato" : m.scopo === "fronte" ? "per visitare le truppe al fronte" : "per una visita ufficiale";
    if (G.chron) G.chron(o, `Fuga di notizie: ${chi} partirà in aereo con destinazione ${dove}, ${perche}`, "leak");
    return out;
  }
  // ---- piani coordinati (Andrea 23/11: "agire sul mondo in diversi modi contemporaneamente", finanziabili a quote) ----
  // 2-4 azioni sullo stesso impero, tutte a favore o tutte contro; sconto 10/15/20%; chi crea paga almeno il 20%, il resto
  // lo mettono gli altri entro 2 turni (altrimenti punti resi). Pagato, le azioni vanno in coda insieme (campo piano) e
  // nello stesso episodio, senza il limite di 2 per impero; se ne partono almeno 2 c'è l'effetto in più (stabilità ±5
  // per azione) e la notizia del piano.
  const PIANO = { FAVORE: ["sostegno", "ricostruzione", "scudo", "ispettori"], CONTRO: ["crisi", "epidemia", "golpe", "guerracivile", "blocco"], SCONTO: { 2: 0.1, 3: 0.15, 4: 0.2 }, MIN_QUOTA: 0.2, TURNI: 2 };
  function costoPiano(tipi) {
    const ok = Array.isArray(tipi) && tipi.length >= 2 && tipi.length <= 4 && new Set(tipi).size === tipi.length && (tipi.every((t) => PIANO.FAVORE.includes(t)) || tipi.every((t) => PIANO.CONTRO.includes(t)));
    if (!ok) return null;
    const pieno = tipi.reduce((a, t) => a + TIPI[t].costo, 0);
    return { pieno, costo: Math.round(pieno * (1 - PIANO.SCONTO[tipi.length])), sconto: PIANO.SCONTO[tipi.length], favore: PIANO.FAVORE.includes(tipi[0]) };
  }
  const COSTO_FRONTE_LIVE = 20;
  const api = { MOSSE_VOLO, mosseVolo, idVolo, opzioniEscalation, candidatiPronostico, confiniDifesa, valutaDifese, PREMIO_CONFINE, PIANO, costoPiano, pianificaViaggi, TIPI, SCAGLIONI, bonusSostegno, monetePotenziamento, bonusScommesse, applicaScommesse, ETICHETTA_SCOMMESSE, MAX_EPISODIO, MAX_GIOCATORE, MAX_BERSAGLIO, REAZIONE, probReazione, applica, ATTACCHI, CONTRAEREA, MAX_ATTACCHI, MAX_SU_BERSAGLIO, RINFORZO, risolviAttacchi, reazioneNucleare, COSTO_FRONTE_LIVE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GD_INTERVENTI = api;
})(typeof window !== "undefined" ? window : this);
