// Tecnologie nel motore (Andrea 23/11, analisi: "le tecnologie nascono solo nel browser: legarle alle terre rare, con
// effetti veri"). Prima erano calcolate dal sito (web/js/tecnologie.js) e non cambiavano niente; ora vivono nello stato
// della partita (state.tech: { o: { a: ricerca accumulata, f: tecnologie scoperte } }), uguali su server e sito.
//
// Punteggio = sviluppo di partenza (regione d'origine, grandi potenze di oggi) + dimensione (popolazione, territori) +
// commercio + regime + ricerca accumulata. La ricerca cresce ogni anno; i minerali critici (terre rare, litio, cobalto:
// js/risorse.js) la accelerano: ce li ha ×1,5, li importa con una tratta ×1,2, senza ×0,75; governo instabile ×0,7.
// Effetti: forza +1% per tecnologia (massimo +10%); satelliti e costellazione di navigazione aiutano a intercettare
// missili e testate; senza missili balistici chi lancia sbaglia più spesso (server/interventi.js). Ogni scoperta di una
// potenza è una notizia (buona: va anche nel TG). Si accende con l'economia (settings.events.economy).
(function () {
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  const META = (window.GEO_DATA && window.GEO_DATA.meta) || {};
  const TECH = [
    { k: "radio", p: 0, it: "Radio e telegrafo", en: "Radio and telegraph" },
    { k: "aereo", p: 6, it: "Aviazione civile", en: "Civil aviation", fr: ["inaugura l'aviazione civile", "inaugurano l'aviazione civile"] },
    { k: "missili", p: 12, it: "Missili balistici", en: "Ballistic missiles", reg: { mil: 4, naz: 4, com: 2 }, fr: ["sviluppa i missili balistici", "sviluppano i missili balistici"] },
    { k: "satelliti", p: 17, it: "Comunicazioni via satellite", en: "Satellite communications", reg: { lib: 2, soc: 2 }, fr: ["lancia il primo satellite per le comunicazioni", "lanciano il primo satellite per le comunicazioni"] },
    { k: "nucleare", p: 22, it: "Energia nucleare", en: "Nuclear power", fr: ["accende la prima centrale nucleare", "accendono la prima centrale nucleare"] },
    { k: "internet", p: 27, it: "Rete globale", en: "Global network", reg: { lib: 3, soc: 2, con: 1 }, fr: ["accende la rete globale", "accendono la rete globale"] },
    { k: "gps", p: 32, it: "Costellazione di navigazione", en: "Navigation constellation", fr: ["completa la sua costellazione di navigazione", "completano la loro costellazione di navigazione"] },
    { k: "automazione", p: 37, live: true, it: "Automazione industriale", en: "Industrial automation" },
    { k: "stazione", p: 40, it: "Stazione orbitale", en: "Orbital station", reg: { com: 3, lib: 2 }, fr: ["porta in orbita una stazione spaziale", "portano in orbita una stazione spaziale"] },
    { k: "materiali", p: 46, live: true, it: "Materiali avanzati", en: "Advanced materials" },
    { k: "luna", p: 50, it: "Base lunare", en: "Lunar base", fr: ["costruisce una base sulla Luna", "costruiscono una base sulla Luna"] },
    { k: "calcolo", p: 56, live: true, it: "Calcolo quantistico", en: "Quantum computing" },
    { k: "fusione", p: 62, it: "Fusione nucleare", en: "Nuclear fusion", fr: ["accende il primo reattore a fusione", "accendono il primo reattore a fusione"] },
  ];
  // sviluppo di partenza per sottoregione (2026) e grandi potenze tecnologiche di oggi
  const BASE = { "Northern America": 16, "Western Europe": 15, "Northern Europe": 15, "Eastern Asia": 14, "Australia and New Zealand": 13, "Southern Europe": 12, "Eastern Europe": 11, "Western Asia": 9,
    "South-Eastern Asia": 8, "Southern Asia": 7, "Central Asia": 6, "Latin America and the Caribbean": 7, "South America": 8, "Central America": 6, Caribbean: 5, "Northern Africa": 6, Melanesia: 3, Micronesia: 3, Polynesia: 3,
    "Western Africa": 3, "Eastern Africa": 3, "Middle Africa": 3, "Southern Africa": 5 };
  const BIG = { USA: 6, CHN: 6, RUS: 5, JPN: 4, IND: 4, FRA: 3, GBR: 3, DEU: 3, KOR: 3, ISR: 3, ITA: 2, CAN: 2, BRA: 1, IRN: 1, PAK: 1, PRK: 1, TWN: 2, AUS: 1, ESP: 1, UKR: 1, TUR: 1, SAU: 1, ARE: 1 };
  const GRANDI = new Set(["satelliti", "nucleare", "stazione", "luna", "fusione"]); // scoperte che fanno notizia anche dai paesi piccoli
  let cache = { key: "", v: {} };
  const ideoDi = (g, o) => { try { return g.ideo(o) || "lib"; } catch (e) { return "lib"; } };

  Object.assign(G, {
    TECNO: TECH,
    // parte del punteggio che dipende da com'è l'impero adesso (si ricalcola: annessioni e crolli contano subito)
    tecStatico(o) {
      const st = this.state, f = this.founder ? this.founder(o) : o, m = META[f] || META[o] || {};
      const t = this.totals(o);
      return (BASE[m.sub] || 5) + (BIG[f] || 0) + Math.log10(Math.max(1e5, t.pop)) * 2.2 - 11 + Math.min(8, t.count * 0.25) + ({ lib: 1.5, soc: 1, con: 0.5, com: 1, mil: 0.5 }[ideoDi(this, o)] || 0);
    },
    tecPunti(o) {
      const st = this.state, key = st.round + "|" + (st.total || 0) + "|" + (st.fight || 0);
      if (cache.key !== key) cache = { key, v: {} };
      if (cache.v[o] != null) return cache.v[o];
      const x = st.tech && st.tech[o];
      // senza stato (partite vecchie, app sul PC): gli anni passati al posto della ricerca, come prima
      return (cache.v[o] = this.tecStatico(o) + (x ? x.a : Math.max(0, st.round || 0) * 0.09));
    },
    tecDi(o) {
      const p = this.tecPunti(o), id = ideoDi(this, o), x = this.state.tech && this.state.tech[o], f = (x && x.f) || [];
      return TECH.filter((t) => !t.live || this.settings.ricercaLenta).map((t) => {
        const soglia = this.settings.ricercaLenta && t.p > 32 ? 32 + (t.p - 32) * 1.25 : t.p;
        return { k: t.k, it: t.it, en: t.en, soglia, fatto: f.includes(t.k) || p + ((t.reg && t.reg[id]) || 0) >= soglia };
      });
    },
    tecHa(o, k) { return o != null && this.tecDi(o).some((t) => t.k === k && t.fatto); },
    // forza: +1% per tecnologia oltre la radio (massimo +10%)
    techMod(o) {
      const fatte = this.tecDi(o).filter((t) => t.fatto && t.k !== "radio");
      if (!this.settings.ricercaLenta) return 1 + Math.min(0.1, fatte.length * 0.0111);
      return 1 + Math.min(0.15, fatte.reduce((n, t) => n + (t.soglia > 32 ? 0.018 : 0.009), 0));
    },
    // velocità della ricerca per le terre rare
    tecRitmo(o) {
      const mie = this.risImpero ? this.risImpero(o) : new Set(), imp = this.risImport ? this.risImport(o) : new Set();
      let f = mie.has("minerali") ? 1.5 : imp.has("minerali") ? 1.2 : 0.75;
      // il commercio porta idee e tecnici: +2% per tratta aperta, al massimo +30%
      let rotte = 0; const e = this.state.eco; if (e && e.r) for (const r of e.r) if (this.state.owner[r.a] === o || this.state.owner[r.b] === o) rotte++;
      f *= 1 + Math.min(0.3, rotte * 0.02);
      if (this.pol && this.state.pol && this.state.pol[o] && this.state.pol[o].stab < 30) f *= 0.7;
      return f;
    },
    // fine anno: ricerca, scoperte, notizie
    rollTech(ev) {
      const st = this.state, T = st.tech || (st.tech = {}), vivi = new Set(this.owners());
      for (const o of Object.keys(T)) if (!vivi.has(o)) delete T[o];
      const nuove = [];
      for (const o of vivi) {
        const nuovo = !T[o];
        // impero nuovo: parte dalla ricerca di chi lo ha fondato (o dalla media degli anni passati)
        const lento = this.settings.ricercaLenta, base = lento ? 0.045 : 0.09;
        const x = T[o] || (T[o] = { a: Math.round(Math.max(0, st.round || 0) * (lento ? 0.03 : 0.07) * 10) / 10, f: null });
        x.a = Math.round((x.a + base * this.tecRitmo(o)) * 1000) / 1000;
        cache.key = ""; // la ricerca è cambiata
        const fatte = this.tecDi(o).filter((t) => t.fatto).map((t) => t.k);
        if (x.f == null || nuovo) { x.f = fatte; continue; } // all'inizio (o per un impero appena nato) niente notizie
        for (const k of fatte) if (!x.f.includes(k)) { x.f.push(k); nuove.push([o, k]); }
      }
      // notizia: le grandi potenze per le scoperte importanti; chiunque arrivi per primo al mondo a una delle ultime
      const primi = st.techPrimi || (st.techPrimi = {});
      for (const [o, k] of nuove) {
        const t = TECH.find((y) => y.k === k);
        if (!t || !t.fr) continue;
        const primo = !primi[k] && TECH.indexOf(t) >= 6;
        if (!primi[k]) primi[k] = o;
        const N = this.name(o), big = this.isSig(o), sog = this.sog ? this.sog(N) : N;
        const text = `${primo ? "Primo al mondo: " + sog : sog.charAt(0).toUpperCase() + sog.slice(1)} ${t.fr[this.plur && this.plur(N) ? 1 : 0]}`;
        const grossa = primo || (big && GRANDI.has(k));
        ev.push({ type: "scienza", o, ids: [], text, minor: !grossa, tech: k });
        if (grossa) this.chron(o, text, "scienza");
      }
    },
  });
})();
