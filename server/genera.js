// Gioca alcuni round sul motore e li registra come episodio: stato iniziale + ogni scontro e fine round con le sole differenze.
// Stesso file per il server (Node, partita pubblica) e per il sito (browser, modalità libera): window.GD_GENERA.
(function (root) {
  "use strict";
  // G = motore (GD.game) con lo stato già caricato; P = funzioni delle differenze (patch.js); round = quanti round giocare;
  // opt.pre() = cosa succede prima dei round (interventi degli spettatori): restituisce gli eventi da mandare in onda
  function genera(G, P, round, opt) {
    const s = G.settings;
    const inizio = P.clone(G.state);
    const passi = [];
    // ogni differenza parte dallo stato dopo il passo registrato prima (non da una copia fatta all'inizio del passo):
    // così entra anche quello che il motore cambia tra un passo e l'altro (scelta dello scontro, dati creati al primo uso
    // come state.pol). Prima la prima mezz'ora di una partita nuova non si ricostruiva (build/test-episodio.js, 23/11)
    let base = P.clone(G.state), base0 = base;
    const differenza = () => { const d = P.diff(base, G.state); base0 = base; base = P.clone(G.state); return d; };
    if (opt && opt.pre) {
      const eventi = opt.pre() || [];
      if (eventi.length) passi.push({ k: "spettatori", eventi, patch: differenza() });
    }
    const r0 = G.state.round;
    for (let r = 0; r < round && !G.state.over; r++) {
      // Andrea 23/11: i fronti spontanei restano occasionali, mentre l'offensiva a tre ha precedenza.
      const frontiSpontanei = s.frontiSimultanei && Math.random() < 1 / 3;
      let coppiaGiocata = false;
      while (G.state.fight < s.fightsPerRound && !G.state.over) {
        const puoiAccoppiare = s.frontiSimultanei && !coppiaGiocata && s.fightsPerRound - G.state.fight >= 2;
        const congiunti = s.frontiSimultanei ? frontiCongiunti(G) : null;
        const f = congiunti ? congiunti[0] : G.pickFight();
        if (!f && G.calmRound && G.calmRound()) break; // nessuno vuole rompere i trattati: round di pace
        if (!f) { G.state.over = { winner: G.owners()[0], round: G.state.round, total: G.state.total }; break; }
        const coppia = puoiAccoppiare && (congiunti ? congiunti.length === 2 && congiunti : frontiSpontanei && secondoFronte(G, f));
        if (coppia) {
          // Andrea 23/11: prepara posta e dadi sullo stesso mondo, poi registra una patch sola.
          const fronti = coppia.map((x) => ({ ...x, locale: true, posta: G.postaFronte(x) }));
          const lanci = fronti.map(lancia);
          const [primo, secondo] = fronti.map((x, i) => concludi(x, lanci[i]));
          passi.push({ ...primo, altroFronte: secondo, patch: differenza() });
          coppiaGiocata = true;
          continue;
        }
        const out = gioca(f);
        // secondo attacco (Andrea 22/11: "se un paese attacca, c'è la remota possibilità che faccia subito un secondo
        // attacco"): raramente chi ha appena attaccato incalza subito lo stesso nemico, se ci confina ancora; scontro in più
        // che non toglie posto agli altri del turno
        // Andrea 23/11: "se un paese attacca e vince può in alcune occasioni (non così frequente) attaccare nuovamente un
        // altro confine o altri paesi circostanti": solo dopo una vittoria con conquista
        const vinto = out.win === f.ao && out.taken && out.taken.length;
        if (!G.state.over && Math.random() < (vinto ? genera.BIS_VINTO : genera.BIS)) {
          const f2 = secondo(G, f, out, vinto);
          if (f2) { gioca(f2); G.state.fight = Math.max(0, G.state.fight - 1); }
        }
      }
      if (!G.state.over) {
        const eventi = G.endRound();
        opt?.dopoTurno?.();
        passi.push({ k: "fineRound", round: G.state.round - 1, eventi, patch: differenza() });
      }
    }
    // I pareggi si rilanciano, per entrambi i fronti valgono le regole normali dei dadi.
    function lancia(f) {
      const lanci = [];
      let res;
      for (;;) {
        res = G.roll(f);
        lanci.push(res);
        if (res.winner !== "tie") break;
        if (s.tieRule !== "reroll" || lanci.length >= 10) { res.winner = s.tieRule === "attacker" ? "a" : "d"; break; }
      }
      return lanci;
    }
    function concludi(f, lanci) {
      const out = G.apply(f, lanci.at(-1));
      return {
        k: "scontro",
        f: { a: f.a, d: f.d, ao: f.ao, do: f.do, breach: f.breach || undefined, why: f.why || undefined, bis: f.bis || undefined, altro: f.altro || undefined, locale: f.locale || undefined, posta: f.posta },
        lanci,
        out: { win: out.win, lose: out.lose, taken: out.taken, prev: out.prev, elim: out.elim, asc: out.asc, dip: out.dip, fall: out.fall || undefined, hold: out.hold },
      };
    }
    function gioca(f) {
      const passo = concludi(f, lancia(f));
      passi.push({ ...passo, patch: differenza() });
      return passo.out;
    }
    if (G.state.over) opt?.dopoTurno?.();
    // cambi dopo l'ultimo passo (fine della partita: contatori) dentro l'ultimo passo, così lo stato finale si ricostruisce
    if (passi.length && Object.keys(P.diff(base, G.state)).length) passi[passi.length - 1].patch = P.diff(base0, G.state);
    const ov = G.state.over;
    // tipo di finale (js/potenze.js): impero universale, pace universale, equilibrio delle potenze (podio)
    const fine = ov ? { vincitore: ov.winner, nome: G.name(ov.winner), blocco: G.bloccoDi?.(ov.winner)?.nome, round: ov.round, tipo: ov.kind || "impero", podio: ov.podio ? ov.podio.map((o) => ({ o, nome: G.name(o) })) : undefined } : null;
    const ultimo = passi[passi.length - 1];
    const r1 = G.state.over && ultimo?.k !== "fineRound" ? G.state.round : G.state.round - 1;
    return { inizio, passi, round: [r0, r1], fine };
  }
  // Due fronti con almeno un paese in comune e quattro territori distinti. I mercenari
  // valgono per un solo scontro: una battaglia che li usa conserva la risoluzione singola.
  const mercenari = (G, o) => (G.state.merc?.[o] || 0) >= G.state.round;
  function fronteLocale(G, f) {
    return !f.breach && G.atWar(f.ao, f.do) && G.isLand(f.a, f.d) &&
      G.capital(f.do) !== f.d && !mercenari(G, f.ao) && !mercenari(G, f.do);
  }
  const distinti = (f, g) => f.a !== g.a && f.a !== g.d && f.d !== g.a && f.d !== g.d;
  function frontiCongiunti(G) {
    const j = G.state.guerratre;
    if (!j || j.r !== G.state.round || G.state.fight !== 0) return null;
    const fronti = (o) => G.atWar(o, j.b) ? G.frontier(o).filter(([a, d]) => G.state.owner[d] === j.b && G.isLand(a, d))
      .map(([a, d]) => ({ a, d, ao: o, do: j.b })) : [];
    const primi = fronti(j.a), secondi = fronti(j.c), locali = secondi.filter((f) => fronteLocale(G, f));
    for (const f of primi.filter((f) => fronteLocale(G, f))) {
      const g = locali.find((x) => distinti(f, x));
      if (g) return [f, g];
    }
    // Se le due ali puntano allo stesso territorio, il secondo alleato sostiene lo stesso scontro con i suoi dadi.
    const comune = primi.find((f) => secondi.some((g) => g.d === f.d)) || primi[0] || secondi[0];
    return comune ? [comune] : null;
  }
  function secondoFronte(G, f) {
    if (!fronteLocale(G, f)) return null;
    const own = G.state.owner;
    const partecipanti = new Set([f.ao, f.do, ...G.wars(f.ao), ...G.wars(f.do)]);
    for (const o of partecipanti) {
      for (const [a, d] of G.frontier(o)) {
        const q = own[d];
        if (o !== f.ao && o !== f.do && q !== f.ao && q !== f.do) continue;
        const g = { a, d, ao: o, do: q };
        if (distinti(f, g) && fronteLocale(G, g)) return [f, g];
      }
    }
    return null;
  }
  genera.BIS = 0.04; // probabilità del secondo attacco subito dopo uno scontro non vinto (stesso nemico)
  genera.BIS_VINTO = 0.12; // dopo una vittoria con conquista: stesso nemico o un altro vicino
  // il secondo attacco: stesso attaccante contro lo stesso nemico, se ancora confinano; prima dal territorio appena preso
  // (si spinge più a fondo), altrimenti da un altro punto del confine
  function secondo(G, f, out, vinto) {
    const own = G.state.owner, o = f.ao;
    if (own[f.a] !== o && !(out.taken && out.taken.some((id) => own[id] === o))) return null;
    // dopo una vittoria, 6 volte su 10 si allarga a un altro vicino (non alleati né paesi con armistizio o pace in corso),
    // partendo dai territori appena presi se confinano con lui
    if (vinto && Math.random() < 0.6) {
      const r = G.state.round, presi = (out.taken || []).filter((id) => own[id] === o), vicino = [], altrove = [];
      const libero = (q) => { if (q == null || q === o || q === f.do) return false; const x = G.rel ? G.rel(o, q) : null; return !x || x.t === "war" || ((x.t === "truce" || x.t === "peace") && x.until != null && x.until < r); };
      for (const a in own) {
        if (own[a] !== o) continue;
        for (const d of G.adj[a] || []) if (libero(own[d])) (presi.includes(a) ? vicino : altrove).push([a, d]);
      }
      const pool = vicino.length ? vicino : altrove;
      if (pool.length) { const [a, d] = pool[Math.floor(Math.random() * pool.length)]; return { a, d, ao: o, do: own[d], bis: true, altro: true }; }
    }
    const q = f.do;
    const presi = (out.taken || []).filter((id) => own[id] === o), fronte = [], avanti = [];
    for (const a in own) {
      if (own[a] !== o) continue;
      for (const d of G.adj[a] || []) if (own[d] === q) (presi.includes(a) ? avanti : fronte).push([a, d]);
    }
    const scelta = avanti.length ? avanti : fronte;
    if (!scelta.length) return null;
    const [a, d] = scelta[Math.floor(Math.random() * scelta.length)];
    return { a, d, ao: o, do: q, bis: true };
  }
  // regole della partita pubblica (server) e della modalità libera (sito), uguali
  genera.regole = function (G) {
    const s = G.settings;
    s.imperiLive = false;
    s.events.economy = true; // tratte commerciali e loro eventi
    s.diceMode = "sum"; // punti = somma dei dadi × forza: la forza conta davvero
    s.defTake = "one"; // il difensore che vince prende solo il territorio da cui parte l'attacco
    s.allyDice = true;
    s.rivals = true; // rivalità storiche (nemici giurati)
    s.blackMarket = true; // mercato nero sulle rotte chiuse da guerre ed embarghi (js/economia.js, Andrea 14/11)
    s.endings = true; // leader con carattere, paura, coalizioni per affinità, pace universale ed equilibrio (js/potenze.js, Andrea 14/11)
    s.epidemie = true; // epidemie che viaggiano lungo le tratte (js/economia.js, Andrea 17/11)
    s.capitalFall = "real"; // perdere la capitale: territori recenti liberi, governo in esilio nel più popoloso dei fedeli // un dado in più per alleato vicino al fronte (max 2), contano i 3 migliori
  };
  // regole del mondo live (Andrea 16/11): un turno ogni 30 minuti con 5 scontri, stagione di circa una settimana.
  // Senza episodi a orario; le regole della partita a episodi (genera.regole) restano come sono finché il live non parte.
  genera.LIVE = { TURNI_GIORNO: 48, SCONTRI: 5, STALLO: 0.55, FINE_MAX: 400 }; // 400 turni ≈ 8,3 giorni: fine di sicurezza
  genera.regoleLive = function (G) {
    genera.regole(G);
    const s = G.settings, L = genera.LIVE;
    s.fightsPerRound = L.SCONTRI;
    s.frontiSimultanei = true;
    s.stallo = L.STALLO; // 55% delle vittorie dell'attaccante senza sfondamento (build/tara-live.js: mediana ~6,7 giorni)
    if (G.POT) G.POT.FINE_MAX = L.FINE_MAX;
  };
  genera.regoleDirettaClassica = function (G) {
    G.settings.fightsPerRound = 0;
    G.settings.frontiSimultanei = false;
    G.settings.ricercaLenta = true;
    G.settings.finaleRegionale = false;
  };
  // Live a 15 minuti (Andrea 24/11): uno scontro ogni 15 minuti in diretta; la stagione finisce con genera.chiudiLive15. Spenti gli altri finali (pace, equilibrio, controllo regionale, limite di turni) e la
  // guerra fredda, che firmerebbe patti di non aggressione permanenti tra le superpotenze (stallo).
  // Il resto dello stallo è coperto dalla diretta: se i patti bloccano tutti i confini, il sorteggio li rompe.
  genera.regoleLive15 = function (G) {
    genera.regoleLive(G);
    genera.regoleDirettaClassica(G);
    G.settings.imperiLive = true;
    // Andrea 01/12: la pace generale dura 10 turni (prima ~35: il Live restava fermo per 17 ore)
    if (G.POT) Object.assign(G.POT, { FINE_MAX: Infinity, PACE_N: Infinity, EQ_MIN: 2, PACE_GEN: genera.LIVE15.PACE_GEN });
  };
  // fine della stagione Live (Andrea 01/12): una stagione dura un'ora (prima 7 giorni). Vince subito chi tiene il 75%
  // dei territori (prima 60%); altrimenti allo scadere dell'ora
  // vince chi ne ha di più, con il podio dei primi tre. Resta la vittoria con tutto il mondo (chiudiSeUnico).
  // DURATA in ms; MARGINE: i turni del mondo partono ogni mezz'ora con qualche minuto di scarto, così la stagione
  // si chiude al secondo turno dopo l'inizio e non al terzo
  genera.LIVE15 = { DURATA: 60 * 60e3, MARGINE: 10 * 60e3, DOMINIO: 0.75, PACE_GEN: 10 };
  genera.chiudiLive15 = function (G, ora = Date.now()) {
    const unito = genera.chiudiSeUnico(G);
    if (unito) return unito;
    const st = G.state, L = genera.LIVE15;
    if (st.over) return null;
    const cnt = {};
    for (const id in st.owner) cnt[st.owner[id]] = (cnt[st.owner[id]] || 0) + 1;
    const T = Object.keys(st.owner).length;
    const rank = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (st.stats?.[b]?.w || 0) - (st.stats?.[a]?.w || 0));
    const primo = rank[0], podio = rank.slice(0, 3), N = (o) => G.name(o);
    let kind, text;
    if (cnt[primo] >= L.DOMINIO * T) {
      kind = "dominio";
      text = `${N(primo)} domina il mondo con ${cnt[primo]} territori su ${T}: la stagione è finita`;
    } else if (st.started && ora - st.started >= L.DURATA - L.MARGINE) {
      kind = "scadenza";
      text = `Fine della stagione: vince ${N(primo)} con ${cnt[primo]} territori, davanti a ${podio.slice(1).map((o) => `${N(o)} (${cnt[o]})`).join(" e ")}`;
    } else return null;
    st.over = { winner: primo, round: st.round, total: st.total, kind, podio };
    st.news.unshift({ r: st.round, at: st.total, text, o: primo, type: "end" });
    G.chron(primo, text, "end");
    return { type: "end", o: primo, ids: Object.keys(st.owner), minor: false, text };
  };
  // chi possiede tutti i territori giocabili vince subito: prima degli eventi del turno (una secessione non lo salva)
  genera.chiudiSeUnico = function (G) {
    const st = G.state, o = G.owners();
    if (st.over || o.length !== 1) return null;
    const text = `${G.name(o[0])} unisce il mondo: la stagione è finita`;
    st.over = { winner: o[0], round: st.round, total: st.total, kind: "impero", podio: [o[0]] };
    st.news.unshift({ r: st.round, at: st.total, text, o: o[0], type: "end" });
    G.chron(o[0], text, "end");
    return { type: "end", o: o[0], ids: Object.keys(st.owner), minor: false, text };
  };
  if (typeof module !== "undefined" && module.exports) module.exports = genera;
  else root.GD_GENERA = genera;
})(typeof window !== "undefined" ? window : this);
