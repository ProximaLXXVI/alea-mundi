// Risorse strategiche (Andrea 23/11: "vorrei che i territori siano strategici, ci devono essere quindi delle risorse").
// Sei risorse, assegnate ai territori secondo i principali produttori reali (ordine di grandezza, non statistica):
// petrolio, gas, cereali, uranio, minerali critici (terre rare, litio, cobalto), acqua dolce abbondante.
// Effetti nel motore (stesso file su server e sito):
//   - forza: +3% per ogni tipo di risorsa posseduto (massimo +15%), nel moltiplicatore come il commercio
//   - guerre: chi non ha una risorsa punta di più ai vicini che ce l'hanno (×1,6) e nel casus belli compare la corsa
//     alla risorsa ("Corsa al petrolio: Iraq")
//   - nucleare: per lanciare una testata serve uranio (proprio o di un alleato) (server/interventi.js)
//   - scoperte: ogni tanto si trova un giacimento nuovo (notizia positiva, anche nel TG); le scoperte vivono in state.ris
// Sul sito: vista "Risorse" del globo (web/js/globo.js) e risorse nella scheda del paese.
(function () {
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  const META = (window.GEO_DATA && window.GEO_DATA.meta) || {};
  const TIPI = {
    petrolio: { it: "petrolio", en: "oil", col: "#2b2b2b" },
    gas: { it: "gas", en: "gas", col: "#4cc9f0" },
    cereali: { it: "cereali", en: "grain", col: "#f2c14e" },
    uranio: { it: "uranio", en: "uranium", col: "#7bd88f" },
    minerali: { it: "minerali critici", en: "critical minerals", col: "#b388ff" },
    acqua: { it: "acqua dolce", en: "fresh water", col: "#5fa8ff" },
  };
  const DATI = {
    petrolio: "SAU USA RUS CAN IRQ IRN ARE KWT BRA CHN NOR MEX KAZ QAT NGA DZA LBY AGO VEN OMN AZE COL GBR EGY ECU IDN MYS GAB COG TTO BRN SDS",
    gas: "RUS USA IRN QAT CAN CHN AUS NOR SAU DZA TKM MYS IDN EGY UZB ARE NGA AZE NLD OMN ARG TTO MOZ",
    cereali: "CHN IND RUS USA FRA CAN UKR PAK DEU ARG AUS TUR KAZ GBR POL IRN ROU EGY BRA HUN ITA ESP UZB THA VNM BGD IDN MMR",
    uranio: "KAZ NAM CAN AUS UZB RUS NER CHN UKR ZAF USA MNG",
    minerali: "CHN MMR USA AUS THA MDG IND RUS VNM BRA GRL COD CHL ARG BOL ZMB PER",
    acqua: "BRA RUS CAN USA CHN COL IDN PER IND COD VEN BGD MMR NOR SWE FIN",
  };
  const RIS = {};
  for (const k in DATI) for (const id of DATI[k].split(" ")) (RIS[id] = RIS[id] || []).push(k);
  // dove si possono scoprire giacimenti nuovi: aree con geologia adatta (sottoregioni di Natural Earth)
  const DOVE = {
    petrolio: ["Western Asia", "Northern Africa", "Western Africa", "Middle Africa", "South America", "Central Asia", "Northern America", "South-Eastern Asia", "Eastern Europe"],
    gas: ["Western Asia", "Northern Africa", "Central Asia", "Eastern Europe", "Eastern Africa", "South-Eastern Asia", "Northern Europe"],
    cereali: ["Eastern Europe", "Southern Europe", "Western Europe", "South America", "Southern Asia", "Eastern Africa"],
    uranio: ["Western Africa", "Southern Africa", "Central Asia", "Eastern Asia", "Australia and New Zealand"],
    minerali: ["Middle Africa", "Southern Africa", "Eastern Africa", "South America", "South-Eastern Asia", "Eastern Asia"],
    acqua: ["Northern Europe", "Middle Africa", "South America", "South-Eastern Asia"],
  };
  const rnd = (n) => Math.floor(Math.random() * n);
  const FRASI = {
    petrolio: ["Corsa al petrolio", "Guerra per il petrolio", "Mire sui pozzi di petrolio"], gas: ["Corsa al gas", "Guerra per il gas", "Mire sui gasdotti"],
    cereali: ["Corsa al grano", "Guerra per i granai", "Fame di terre fertili"], uranio: ["Corsa all'uranio", "Guerra per le miniere di uranio"],
    minerali: ["Corsa alle terre rare", "Guerra per il litio", "Mire sulle miniere di cobalto"], acqua: ["Guerra per l'acqua", "Corsa alle sorgenti", "Mire sui fiumi"],
  };

  Object.assign(G, {
    RISORSE: TIPI,
    // risorse di un territorio: quelle reali più le scoperte fatte in partita
    risorse(id) {
      const s = this.state && this.state.ris && this.state.ris[id];
      const base = RIS[id] || [];
      return s ? [...new Set([...base, ...s])] : base;
    },
    risImpero(o) {
      const out = new Set();
      for (const id of this.ownedBy(o)) for (const k of this.risorse(id)) if (!(this.risFerma && this.risFerma(id, k))) out.add(k); // alluvione (js/eventi.js)
      if (this.futRis) for (const k of this.futRis(o)) out.add(k); // desalinizzazione, agricoltura verticale (js/eventi.js)
      return out;
    },
    // ha la risorsa (anche tramite un alleato, se conAlleati)
    haRisorsa(o, k, conAlleati) {
      if (this.risImpero(o).has(k)) return true;
      if (this.risImport && this.risImport(o).has(k)) return true; // arriva da una tratta (js/economia.js)
      if (!conAlleati || !this.state.dip) return false;
      for (const key in this.state.dip) {
        const x = this.state.dip[key];
        if (x.t !== "ally") continue;
        const i = key.indexOf("|"), a = key.slice(0, i), b = key.slice(i + 1), q = a === String(o) ? b : b === String(o) ? a : null;
        if (q != null && this.ownedBy(q).length && this.risImpero(q).has(k)) return true;
      }
      return false;
    },
    // moltiplicatore di forza: +3% per tipo posseduto, +1,5% per tipo importato con le tratte (massimo +15%);
    // merce rara (prezzo mondiale ≥ 140): chi la produce +3%, chi ne resta senza −3% (js/economia.js)
    risMod(o) {
      const mie = this.risImpero(o), imp = this.risImport ? this.risImport(o) : new Set();
      let m = 1 + Math.min(0.15, mie.size * 0.03 + [...imp].filter((k) => !mie.has(k)).length * 0.015);
      if (this.prezzo) for (const k in TIPI) if (this.prezzo(k) >= 140) m += mie.has(k) ? 0.03 : imp.has(k) ? 0 : -0.03;
      return Math.max(0.9, Math.min(1.2, m));
    },
    // risorse che ha o riceve (le guerre per una risorsa importata sono meno probabili, finché la tratta è aperta)
    risHa(o) { const s = new Set(this.risImpero(o)); if (this.risImport) for (const k of this.risImport(o)) s.add(k); return s; },
    // peso di un fronte per la scelta della guerra: i vicini con risorse che mancano attirano di più
    risW(o, ed) {
      const mie = this.risHa(o);
      return ed.some(([, d]) => this.risorse(d).some((k) => !mie.has(k))) ? 1.6 : 1;
    },
    // peso del territorio da attaccare sul fronte scelto
    risT(o, d) { const mie = this.risHa(o); return this.risorse(d).some((k) => !mie.has(k)) ? 2 : 1; },
    // casus belli: corsa a una risorsa che manca (metà delle volte, se c'è)
    risWhy(o, q, ed) {
      const mie = this.risHa(o);
      for (const [, d] of ed) {
        const k = this.risorse(d).find((x) => !mie.has(x));
        if (k && Math.random() < 0.5) return `${FRASI[k][rnd(FRASI[k].length)]}: ${this.origName(d)}`;
      }
      return null;
    },
    // spedizioni degli spettatori (Andrea 23/11, feedback di Manuel: "missioni per estrarre risorse"): in un territorio
    // con la geologia adatta (DOVE) si cerca una risorsa che non c'è ancora; 55% di trovarla
    cercabili(id) { const m = META[id]; if (!m || this.state.owner[id] == null) return []; return Object.keys(DOVE).filter((k) => DOVE[k].includes(m.sub || m.subregion) && !this.risorse(id).includes(k)); },
    prospezione(id) {
      const c = this.cercabili(id);
      if (!c.length || Math.random() >= 0.55) return null;
      const k = c[rnd(c.length)], st = this.state;
      st.ris = st.ris || {};
      (st.ris[id] = st.ris[id] || []).push(k);
      return k;
    },
    testoScoperta(id, k) {
      const nome = this.origName(id), IN = this.prep("in", nome);
      return k === "acqua" ? `Scoperta ${IN}: un'enorme falda di acqua dolce`
        : k === "minerali" ? `Scoperta ${IN}: un giacimento di terre rare e litio`
        : k === "cereali" ? `${nome}: una nuova rete di irrigazione trasforma le campagne, raccolti record di grano`
        : k === "uranio" ? `Scoperta ${IN}: una miniera di uranio`
        : `Scoperta ${IN}: un nuovo giacimento di ${TIPI[k].it}`;
    },
    // a fine turno: a volte (4%) si scopre un giacimento nuovo in un territorio adatto
    rollRisorse(ev) {
      const st = this.state, own = st.owner;
      if (Math.random() >= 0.04) return;
      const k = Object.keys(DOVE)[rnd(6)], ids = Object.keys(own).filter((id) => own[id] != null && META[id] && DOVE[k].includes(META[id].sub || META[id].subregion) && !this.risorse(id).includes(k));
      if (!ids.length) return;
      const id = ids[rnd(ids.length)], o = own[id];
      st.ris = st.ris || {};
      (st.ris[id] = st.ris[id] || []).push(k);
      const nome = this.origName(id), n = TIPI[k].it;
      const IN = this.prep("in", nome);
      const text = k === "acqua" ? `Scoperta ${IN}: un'enorme falda di acqua dolce`
        : k === "minerali" ? `Scoperta ${IN}: un giacimento di terre rare e litio`
        : k === "cereali" ? `${nome}: una nuova rete di irrigazione trasforma le campagne, raccolti record di grano`
        : k === "uranio" ? `Scoperta ${IN}: una miniera di uranio`
        : `Scoperta ${IN}: un nuovo giacimento di ${n}`;
      ev.push({ type: "scoperta", o, ids: [id], text, minor: !this.isSig(o) });
      if (this.chron) this.chron(o, text, "scoperta");
    },
  });
})();
