// Economia e tratte commerciali (Alea Mundi, fase 2). Si accende con settings.events.economy (spenta di base:
// l'app sul PC non cambia). Aggiunge metodi a GD.game; lo stato vive in state.eco, così la registrazione degli
// episodi (stato iniziale + differenze) lo porta al sito senza altro lavoro.
//
// Tratte: navali (porti lontani), terrestri (valichi tra vicini), aeree (capitali delle potenze lontane).
// Valore = popolazione dei due capi × tipo. Chi commercia è più forte in battaglia (fino a +10%).
// Eventi sulle tratte: blocco navale (chi è in guerra con un capo e ha una costa vicina), dirottamenti, pirateria,
// sabotaggi, embarghi tra regimi ostili, calamità, portacontainer incagliata. Dirottamenti e blocchi lasciano un
// motivo di guerra (rappresaglia) che il motore usa nella scelta del bersaglio e nel casus belli.
(function () {
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  const META = window.GEO_DATA.meta, CEN = window.GD_CENTRI || {};
  const rnd = (n) => Math.floor(Math.random() * n), any = (l) => l[rnd(l.length)];
  const R = 6371, rad = Math.PI / 180;
  const km = (a, b) => {
    const p = CEN[a], q = CEN[b];
    if (!p || !q) return 0;
    const s = Math.sin(((q[1] - p[1]) * rad) / 2) ** 2 + Math.cos(p[1] * rad) * Math.cos(q[1] * rad) * Math.sin(((q[0] - p[0]) * rad) / 2) ** 2;
    return Math.round(2 * R * Math.asin(Math.sqrt(s)));
  };
  const kmLL = (p, q) => {
    const s = Math.sin(((q[1] - p[1]) * rad) / 2) ** 2 + Math.cos(p[1] * rad) * Math.cos(q[1] * rad) * Math.sin(((q[0] - p[0]) * rad) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  };
  // aeroporto di un territorio (js/porti.js: grandi città), altrimenti il centro geografico
  // aeroporti di un territorio (uno o più), il primo è il principale
  const airs = (id) => { const x = window.GD_AEROPORTI && window.GD_AEROPORTI[id]; return x ? (Array.isArray(x[0]) ? x : [x]) : CEN[id] ? [CEN[id]] : []; };
  const hub = (id) => airs(id)[0];
  const nPorti = (id) => (window.GD_PORTI && window.GD_PORTI[id] ? window.GD_PORTI[id].length : 0);
  // scali di un territorio per tipo: più porti, aeroporti o confini lunghi = più tratte possibili (max 5)
  const nStaz = (id) => { const x = window.GD_STAZIONI && window.GD_STAZIONI[id]; return x ? (Array.isArray(x[0]) ? x.length : 1) : 0; };
  const scali = (id) => Math.max(nPorti(id), airs(id).length, nStaz(id), 1); // porti, aeroporti, stazioni (js/porti.js)
  const kmAir = (a, b) => (hub(a) && hub(b) ? Math.round(kmLL(hub(a), hub(b))) : 0);
  // peso economico per area (circa il reddito per abitante rispetto alla media mondiale): il commercio segue
  // l'economia, non solo la popolazione (prima India–Pakistan valeva più di Germania–Francia)
  const ECO = { "Northern America": 10, "Western Europe": 8, "Northern Europe": 8, "Australia and New Zealand": 8, "Southern Europe": 5, "Eastern Asia": 3.5,
    "Western Asia": 3, "Eastern Europe": 2.5, "South America": 1.6, "Caribbean": 1.3, "Central America": 1.2, "South-Eastern Asia": 1.3, "Southern Africa": 1,
    "Polynesia": 1, "Northern Africa": 0.8, "Central Asia": 0.8, "Micronesia": 0.8, "Melanesia": 0.6, "Southern Asia": 0.4,
    "Western Africa": 0.3, "Eastern Africa": 0.3, "Middle Africa": 0.3 };
  const mass = (id) => (META[id].pop || 0) * (ECO[META[id].sub] || 1);
  const PESO_COMMERCIO = { O: 1.2, S: 1.45, H: 1.2, B: 0.65, P: 0.75 };
  const ECOLAB = new Set(["Blocco navale", "Dirottamento", "Sabotaggio", "Embargo"]);
  const pick = (list, w) => {
    let tot = 0; const ws = list.map((x) => { const v = Math.max(0, w(x)); tot += v; return v; });
    if (!tot) return null;
    let x = Math.random() * tot;
    for (let i = 0; i < list.length; i++) { x -= ws[i]; if (x <= 0) return list[i]; }
    return list[list.length - 1];
  };
  const FATT = { mare: 0.6, terra: 0.5, aria: 0.35 };
  // nomi delle epidemie: inventati, mai legati a un luogo o a un popolo
  const MALI = ["la febbre grigia", "la tosse nera", "l'influenza rossa", "il morbo del sonno", "la febbre delle paludi", "la peste bianca", "il virus Kappa", "la febbre emorragica", "il morbo azzurro", "l'influenza del Nord"];
  const NOME = { mare: "rotta navale", terra: "corridoio", aria: "tratta aerea" };

  // ---------- merci e stretti (Andrea 23/11, analisi: "le rotte portano le risorse") ----------
  // Ogni tratta di mare o di terra porta una risorsa da chi ce l'ha a chi gli manca (petroliere, treni cisterna, navi
  // del grano): chi la riceve la conta come sua a metà (forza +1,5%, uranio per il nucleare). Le navi passano dagli
  // stretti veri: quando chi li controlla è in guerra a volte li chiude, le tratte che ci passano si fermano e il
  // prezzo mondiale della merce sale (chi la produce si arricchisce, chi resta senza perde forza).
  const MERCI = { petrolio: 3, gas: 2, cereali: 2.2, minerali: 1.4, uranio: 0.5 };
  const STRETTI = {
    hormuz: { it: "lo stretto di Hormuz", en: "Strait of Hormuz", c: [56.4, 26.6], chi: ["IRN", "OMN"] },
    suez: { it: "il canale di Suez", en: "Suez Canal", c: [32.4, 30.4], chi: ["EGY"] },
    bab: { it: "lo stretto di Bab el-Mandeb", en: "Bab-el-Mandeb Strait", c: [43.4, 12.6], chi: ["YEM", "DJI", "ERI"] },
    malacca: { it: "lo stretto di Malacca", en: "Strait of Malacca", c: [100.6, 2.9], chi: ["MYS", "IDN", "SGP"] },
    panama: { it: "il canale di Panama", en: "Panama Canal", c: [-79.7, 9.1], chi: ["PAN"] },
    bosforo: { it: "il Bosforo", en: "Bosphorus", c: [29.05, 41.12], chi: ["TUR"] },
    gibilterra: { it: "lo stretto di Gibilterra", en: "Strait of Gibraltar", c: [-5.6, 35.95], chi: ["ESP", "MAR"] },
  };
  // zone di mare dei porti (lon, lat): bastano per sapere da quali stretti passa una nave
  const Z = {
    golfo: ([x, y]) => x > 47 && x < 56.6 && y > 23.5 && y < 30.6,
    nero: ([x, y]) => x > 27.4 && x < 42 && y > 40.6 && y < 47.5 && !(x < 29.6 && y < 41.3),
    rosso: ([x, y]) => x > 32 && x < 43.6 && y > 12.4 && y < 30,
  };
  Z.medit = (p) => p[0] > -5.5 && p[0] < 36.5 && p[1] > 30 && p[1] < 46 && !Z.nero(p) && !(p[0] < 0 && p[1] > 42.5);
  Z.ovestEu = (p) => Z.medit(p) || Z.nero(p) || (p[0] > -30 && p[0] < 32 && p[1] > 35);
  Z.est = (p) => !Z.rosso(p) && p[0] >= 38 && p[0] <= 180 && (p[1] < 30 || p[0] > 95);
  Z.asiaE = (p) => p[0] >= 100 && p[0] <= 180 && p[1] > -9;
  Z.ind = (p) => p[0] > -30 && p[0] < 98;
  Z.pacAm = ([x, y]) => (x < -76.5 && x > -100 && y < 9) || (x <= -110 && x > -170);
  Z.amAtl = ([x, y]) => x > -100 && x < -30 && !(x < -76.5 && y < 9);
  const per = (a, b, f, g) => (f(a) && g(b)) || (f(b) && g(a));
  const PASSA = {
    hormuz: (a, b) => Z.golfo(a) !== Z.golfo(b),
    suez: (a, b) => per(a, b, Z.ovestEu, (p) => Z.rosso(p) || Z.est(p)),
    bab: (a, b) => per(a, b, (p) => Z.ovestEu(p) || Z.rosso(p), Z.est),
    malacca: (a, b) => per(a, b, Z.ind, Z.asiaE),
    panama: (a, b) => per(a, b, (p) => Z.amAtl(p) || Z.ovestEu(p), Z.pacAm) || per(a, b, Z.amAtl, (p) => p[0] >= 110),
    bosforo: (a, b) => Z.nero(a) !== Z.nero(b),
    gibilterra: (a, b) => per(a, b, (p) => Z.medit(p) || Z.nero(p), (p) => !Z.medit(p) && !Z.nero(p) && !Z.rosso(p) && !Z.est(p)),
  };
  const porto = (id, i) => { const P = window.GD_PORTI && window.GD_PORTI[id]; return P ? P[i != null && P[i] ? i : 0] : CEN[id]; };
  const viaStretti = {};

  // ---------- cicloni nel motore (Andrea 23/11: "troppi e poco realistici"; analisi: "il motore non li conosce") ----------
  // Ogni turno è un anno del mondo: in ogni bacino il 12% delle volte nasce un ciclone (al massimo 1 nel mondo) con un nome, che segue la traiettoria
  // tipica (ovest-nordovest, poi curva verso nordest; al contrario a sud). Il globo lo disegna nei mesi della sua stagione
  // (web/js/rotte.js, stessi numeri: G.cicloni). Quando tocca terra colpisce i territori vicini alla fine del percorso.
  const BACINI = [
    { c: [138, 17], m: [5, 6, 7, 8, 9, 10], dx: -1.2, dy: 0.7, it: "tifone", en: "typhoon" }, // Pacifico ovest
    { c: [-62, 19], m: [7, 8, 9], dx: -1.4, dy: 0.6, it: "uragano", en: "hurricane" }, // Caraibi e Atlantico
    { c: [89, 15], m: [4, 9, 10], dx: -0.4, dy: 0.8, it: "ciclone", en: "cyclone" }, // golfo del Bengala
    { c: [-108, 15], m: [6, 7, 8], dx: -1.1, dy: 0.4, it: "uragano", en: "hurricane" }, // Pacifico est
    { c: [62, -16], m: [0, 1, 2], dx: -1, dy: -0.6, it: "ciclone", en: "cyclone" }, // oceano Indiano sud
  ];
  const NOMI_C = ["Ana", "Bruno", "Clara", "Dario", "Elena", "Fabio", "Greta", "Igor", "Livia", "Marco", "Nadia", "Oscar", "Paola", "Rocco", "Sara", "Teo", "Vera", "Zeno"];
  const hh = (a, b, c) => { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x); };
  function cicloni(round) {
    const out = [];
    BACINI.forEach((B, i) => {
      const sem = hh(i, round || 0, 7);
      if (sem > 0.12) return;
      const s = B.c[1] < 0 ? -1 : 1, q = (k) => hh(i, round || 0, k);
      // ogni ciclone diverso: nasce in un punto un po' diverso, va più o meno veloce, curva prima o dopo (o non curva)
      const x0 = B.c[0] + (q(9) - 0.5) * 12, y0 = B.c[1] + (q(12) - 0.5) * 6, v = 0.7 + q(13) * 0.7, k = 0.4 + q(14) * 0.5, ri = q(15) < 0.25 ? 0.2 : 1;
      // posizione a una frazione f del percorso (0 = nascita, 1 = fine)
      const pos = (f) => { const g = Math.min(f, k), cv = Math.max(0, f - k); return [x0 + B.dx * g * 14 * v + Math.abs(B.dx) * cv * 18 * v * ri, y0 + B.dy * g * 10 * v + s * cv * 16 * v]; };
      out.push({ i, sem, mesi: B.m, tipo: B.it, tipoEn: B.en, nome: NOMI_C[Math.floor(hh(i, round || 0, 11) * NOMI_C.length)], r: 2.6 + hh(i, round || 0, 3) * 0.9, sud: s < 0, seme: i, pos });
    });
    return out.sort((a, b) => a.sem - b.sem).slice(0, 1); // al massimo 1 nel mondo (circa uno ogni 2 turni)
  }

  Object.assign(G, {
    cicloni,
    STRETTI, MERCI,
    // stretti da cui passa una rotta navale (calcolati una volta per tratta)
    stretti(t) {
      if (t.k !== "mare") return [];
      const key = t.a + t.pa + "|" + t.b + t.pb;
      if (viaStretti[key]) return viaStretti[key];
      const a = porto(t.a, t.pa), b = porto(t.b, t.pb);
      return (viaStretti[key] = a && b ? Object.keys(PASSA).filter((k) => PASSA[k](a, b)) : []);
    },
    strettoChiuso(t) { const c = this.state.eco && this.state.eco.chiusi; if (!c || t.k !== "mare") return null; for (const k of this.stretti(t)) if (c[k] && c[k].until >= this.state.round) return k; return null; },
    // la merce della tratta: una risorsa che un capo ha e l'altro no (aerei: niente, portano persone e merci varie)
    carico(t) {
      t.m = null;
      if (t.k === "aria" || t.k === "nero" || !this.risImpero) return;
      const own = this.state.owner, ra = this.risImpero(own[t.a]), rb = this.risImpero(own[t.b]), c = [];
      for (const k in MERCI) { if (ra.has(k) && !rb.has(k)) c.push([k, "a"]); if (rb.has(k) && !ra.has(k)) c.push([k, "b"]); }
      const x = pick(c, ([k]) => MERCI[k] * (t.k === "terra" && k === "uranio" ? 0.3 : 1));
      if (x) { t.m = x[0]; t.da = x[1]; }
    },
    // risorse che un impero riceve dalle tratte aperte
    risImport(o) {
      const out = new Set(), e = this.state.eco;
      if (!e || !this.ecoOn || !this.ecoOn()) return out;
      const own = this.state.owner;
      for (const t of e.r) if (t.m && own[t.da === "a" ? t.b : t.a] === o && this.routeLive(t) && this.routeState(t) === "ok") out.add(t.m);
      return out;
    },
    prezzo(k) { const e = this.state.eco; return (e && e.px && e.px[k]) || 100; },
    // a fine turno: i cicloni dell'anno che toccano terra (territori entro ~400 km dall'ultimo tratto del percorso)
    rollCicloni(ev) {
      const st = this.state, own = st.owner, r = st.round;
      st.mods = st.mods || {};
      for (const c of cicloni(r)) {
        const punti = [0.7, 0.8, 0.9, 1].map(c.pos), colpiti = [];
        for (const id in own) {
          if (own[id] == null || !CEN[id]) continue;
          if (punti.some((q) => kmLL(q, CEN[id]) < 400)) colpiti.push(id);
        }
        if (!colpiti.length) continue; // si spegne in mare
        const imperi = [...new Set(colpiti.map((id) => own[id]))];
        for (const o of imperi) {
          st.mods[o] = (st.mods[o] || []).filter((x) => x.label !== "Ciclone");
          st.mods[o].push({ m: 0.9, until: r + 1, label: "Ciclone" });
          if (this.pol) this.pol(o).stab = Math.max(0, this.pol(o).stab - 5);
        }
        const dove = colpiti.slice(0, 3).map((id) => this.origName(id)).join(", ");
        const text = `${c.tipo.charAt(0).toUpperCase() + c.tipo.slice(1)} ${c.nome} tocca terra: danni e allagamenti a ${dove}${colpiti.length > 3 ? ` e altri ${colpiti.length - 3} territori` : ""}`;
        const o = imperi.sort((a, b) => this.ownedBy(b).length - this.ownedBy(a).length)[0];
        ev.push({ type: "crisis", o, ids: colpiti, text, minor: !imperi.some((x) => this.isSig(x)) });
      }
    },

    // ---------- rifornimenti delle guerre (Andrea 23/11, analisi: "le rotte militari sono solo grafica") ----------
    // Per ogni guerra: dalla capitale al punto del fronte più vicino. Fronte lontano = rifornimenti lunghi: oltre 3.500 km
    // forza −4%, oltre 6.000 km −8% (con l'aviazione civile la metà: ponte aereo). Il globo disegna queste linee
    // (state.rif, le più importanti) e la scheda mostra il malus. Una guerra senza fronte di terra non ha linea.
    rollRifornimenti() {
      const st = this.state, own = st.owner, r = st.round, LAB = "Rifornimenti lontani";
      st.mods = st.mods || {};
      if (!st.dip) { delete st.rif; return; }
      const out = [], peggio = {};
      for (const k in st.dip) {
        if (st.dip[k].t !== "war") continue;
        const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
        if (!this.ownedBy(a).length || !this.ownedBy(b).length) continue;
        for (const [s, n] of [[a, b], [b, a]]) {
          const cap = this.capital(s), cc = cap && CEN[cap];
          if (!cc) continue;
          let best = null, bd = Infinity;
          for (const x of this.ownedBy(s)) {
            if (!CEN[x]) continue;
            for (const d of this.adj[x] || []) if (own[d] === n && CEN[d]) { const m = [(CEN[x][0] + CEN[d][0]) / 2, (CEN[x][1] + CEN[d][1]) / 2], dd = kmLL(cc, m); if (dd < bd) { bd = dd; best = m; } }
          }
          if (!best) continue;
          const km0 = Math.round(bd);
          out.push({ o: s, q: n, da: cap, a: [Math.round(best[0] * 100) / 100, Math.round(best[1] * 100) / 100], km: km0 });
          peggio[s] = Math.max(peggio[s] || 0, km0);
        }
      }
      // malus: si toglie quello vecchio e si rimette se la guerra lontana continua
      for (const o of Object.keys(st.mods)) if (st.mods[o].some((x) => x.label === LAB)) { st.mods[o] = st.mods[o].filter((x) => x.label !== LAB); if (!st.mods[o].length) delete st.mods[o]; }
      for (const o in peggio) {
        const km0 = peggio[o];
        if (km0 < 3500) continue;
        let m = km0 > 6000 ? 0.92 : 0.96;
        if (this.tecHa && this.tecHa(o, "aereo")) m = 1 - (1 - m) / 2;
        (st.mods[o] = st.mods[o] || []).push({ m, until: r, label: LAB });
      }
      // per il globo: prima le guerre delle grandi potenze, al massimo 24 linee
      st.rif = out.sort((x, y) => (this.isSig(y.o) ? 1 : 0) + (this.isSig(y.q) ? 1 : 0) - (this.isSig(x.o) ? 1 : 0) - (this.isSig(x.q) ? 1 : 0)).slice(0, 24);
    },
    ecoOn() { const E = this.ev(); return !!(E.on && E.economy); },
    eco() { const st = this.state; return st.eco || (st.eco = { r: [], seq: 1, of: {} }); },
    // stato di una tratta in questo round: "ok" | "guerra" (capi in guerra) | tipo del blocco ("blocco", "embargo"…)
    routeState(t) {
      const own = this.state.owner, a = own[t.a], b = own[t.b];
      if (t.x && t.x.until >= this.state.round) return t.x.k;
      if (t.k === "mare" && this.strettoChiuso(t)) return "stretto";
      if (t.k === "nero") return "ok"; // il contrabbando passa anche in guerra
      if (this.state.dip && this.atWar(a, b)) return "guerra";
      return "ok";
    },
    // nome di chi governa i due capi (se è lo stesso impero, i territori); prev: i padroni di prima (chiusure per conquista)
    routeName(t, prev) {
      const own = this.state.owner, oa = prev ? t.oa : own[t.a], ob = prev ? t.ob : own[t.b];
      if (oa == null || ob == null || oa === ob) return `${this.origName(t.a)}–${this.origName(t.b)}`;
      return `${this.name(oa)}–${this.name(ob)}`;
    },
    tradeOf(o) {
      if (!this.state.eco) return 0;
      const own = this.state.owner;
      let v = 0;
      for (const t of this.state.eco.r) if ((own[t.a] === o || own[t.b] === o || (t.k === "nero" && own[t.h] === o)) && this.routeLive(t) && this.routeState(t) === "ok") v += t.v;
      return v;
    },
    // la tratta è ancora tra gli imperi che l'hanno aperta? (dopo una conquista si decide a fine round se continua)
    routeLive(t) { const own = this.state.owner; return own[t.a] !== own[t.b] && (t.oa == null || (own[t.a] === t.oa && own[t.b] === t.ob)) && (t.k !== "nero" || own[t.h] === t.hn); },
    // forza in più per chi commercia: +1% ogni 10 di valore, al massimo +10%
    ecoMod(o) { return this.ecoOn() ? 1 + Math.min(0.1, Math.floor(this.tradeOf(o) / 10) / 100) : 1; },
    // rancore lasciato da dirottamenti e blocchi: o attacca q più volentieri (fattore per la scelta del bersaglio)
    ecoGrudge(o, q) {
      const e = this.state.eco, g = e && e.of && e.of[o + "|" + q];
      return g && g.until >= this.state.round ? 4 : 1;
    },
    ecoCasus(o, q) {
      const e = this.state.eco, g = e && e.of && e.of[o + "|" + q];
      if (!g || g.until < this.state.round) return null;
      const N = this.name(q);
      return { contrabbando: any([`Rappresaglia contro il contrabbando: ${N}`, `Porto franco nel mirino: ${N}`]), dirottamento: any([`Rappresaglia per il dirottamento: ${N}`, `Ritorsione per il cargo sequestrato: ${N}`]), blocco: any([`Rottura del blocco navale: ${N}`, `Rappresaglia per il blocco navale: ${N}`]), embargo: any([`Ritorsione contro l'embargo: ${N}`, `Guerra commerciale degenerata: ${N}`]) }[g.k] || null;
    },

    // quanto due imperi sono portati a commerciare (0 = mai): trattati, affinità dei governi, stabilità interna
    //   alleati ×4 · pace firmata ×1,5 (×2,5 nei 6 round dopo la firma: si riaprono i commerci) · armistizio ×0,3 · guerra 0
    //   governi affini ×1,4, ostili ×0,45 · governo instabile (stabilità < 30) ×0,6
    relF(a, b, nuova) {
      const st = this.state, r = st.dip ? this.rel(a, b) : null, P = window.GD_POLITICA;
      let f = 1;
      if (r) f *= r.t === "ally" ? 4 : r.t === "peace" ? (st.round - (r.since || 0) <= this.ts(15) ? 2.5 : 1.5) : r.t === "truce" ? 0.3 : r.t === "war" ? 0 : 1;
      if (P) f *= P.affine(this.gov(a), this.gov(b)) ? 1.4 : nuova ? 0.08 : 0.45;
      if (window.GD_LORE && st.pol && Math.min(this.pol(a).stab, this.pol(b).stab) < 30) f *= 0.6;
      return f;
    },
    // interdipendenza: chi commercia molto con un vicino lo attacca meno volentieri (fattore per la scelta del bersaglio)
    ecoBond(o, q) {
      const e = this.state.eco;
      if (!e || !this.ecoOn()) return 1;
      const own = this.state.owner;
      let v = 0;
      for (const t of e.r) if (t.k !== "nero" && ((own[t.a] === o && own[t.b] === q) || (own[t.a] === q && own[t.b] === o)) && this.routeLive(t) && this.routeState(t) === "ok") v += t.v;
      return v >= 60 ? 0.35 : v >= 25 ? 0.6 : 1;
    },
    // una nuova tratta: sceglie il tipo, poi una coppia di territori di imperi diversi secondo popolazione, distanza e relazioni
    newRoute(e, agg, only, kind) {
      const own = this.state.owner, st = this.state;
      const used = {}; for (const t of e.r) { used[t.a] = (used[t.a] || 0) + 1; used[t.b] = (used[t.b] || 0) + 1; }
      const busy = (id) => (used[id] || 0) >= Math.min(8, 1 + scali(id)); // rete fitta: fino a 8 tratte per territorio
      // due paesi grandi (≥ 30 M) possono avere due corridoi terrestri tra loro, con valichi diversi
      const dup = (a, b, kk) => { const n = e.r.filter((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a)).length; return n >= (kk === "terra" && pop(a) >= 30e6 && pop(b) >= 30e6 ? 2 : 1); };
      const pairOk = (a, b) => !only || (own[a] === only[0] && own[b] === only[1]) || (own[a] === only[1] && own[b] === only[0]);
      const ok = (a, b, kk) => own[a] !== own[b] && pairOk(a, b) && !busy(a) && !busy(b) && !dup(a, b, kk) && !(st.dip && this.atWar(own[a], own[b])) && CEN[a] && CEN[b];
      const pop = (id) => META[id].pop || 0;
      const rf = {}, RF = (a, b) => { const x = own[a], y = own[b], key = x < y ? x + "|" + y : y + "|" + x; return rf[key] != null ? rf[key] : (rf[key] = this.relF(x, y, true)); };
      const masse = {};
      const massa = (id) => (masse[id] ??= mass(id) * (PESO_COMMERCIO[this.gov(own[id])] || 1));
      // modello gravitazionale: peso economico dei due capi, relazioni tra i governi, distanza (più lontano, meno scambi)
      // e un premio per i paesi dello stesso continente
      const near = (a, b) => (META[a].cont === META[b].cont ? 1.4 : 1);
      const W = (kind) => ([a, b]) => Math.sqrt(massa(a) * massa(b)) * RF(a, b) * near(a, b) / (kind === "terra" ? 1 : 1 + (kind === "aria" ? kmAir(a, b) : km(a, b)) / 2500);
      const k = kind || pick(["mare", "terra", "aria"], (x) => ({ mare: 0.45, terra: 0.35, aria: 0.2 }[x]));
      let pair = null;
      if (k === "terra") {
        const c = [];
        for (const a in own) for (const b of META[a].land) if (a < b && own[b] != null && ok(a, b, "terra")) c.push([a, b]);
        pair = pick(c, W("terra"));
      } else if (k === "mare") {
        // porti veri (js/porti.js): solo i territori che ne hanno uno; senza l elenco, i territori costieri più popolosi
        const PORTI = window.GD_PORTI;
        const ports = Object.keys(own).filter((id) => (PORTI ? PORTI[id] : META[id].sea.length && pop(id) > 2e6)).sort((x, y) => pop(y) - pop(x)).slice(0, 170);
        const c = [];
        for (let i = 0; i < ports.length; i++) for (let j = i + 1; j < ports.length; j++) { const a = ports[i], b = ports[j]; if (ok(a, b) && km(a, b) > 800) c.push([a, b]); }
        pair = pick(c, W("mare"));
      } else {
        // aeroporti di tutti i territori abitati (prima solo le capitali degli imperi oltre 40 M: tanti paesi senza voli)
        const caps = Object.keys(own).filter((id) => META[id].pop >= 3e5 && agg[own[id]] && agg[own[id]].pop >= 2e6).sort((x, y) => pop(y) - pop(x)).slice(0, 150);
        const c = [];
        for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) { const a = caps[i], b = caps[j]; if (ok(a, b) && kmAir(a, b) > 1200) c.push([a, b]); }
        pair = pick(c, W("aria"));
      }
      if (!pair) return null;
      const [a, b] = pair;
      const rr = st.dip ? this.rel(own[a], own[b]) : null;
      // valore in miliardi l'anno: cresce meno che in proporzione con l'economia dei due capi (tetto 120)
      const v = Math.max(2, Math.min(120, Math.round(4 * Math.pow(Math.sqrt(massa(a) * massa(b)) / 1e6, 0.55) * FATT[k] * (rr && rr.t === "ally" ? 1.3 : 1))));
      const t = { id: e.seq++, k, a, b, v, r: st.round, oa: own[a], ob: own[b] };
      // scalo di ogni capo: porto o aeroporto meno usato dalle tratte già aperte (così si vedono più porti e aeroporti)
      const libero = (id, n, key) => { if (n < 2) return undefined; const c = new Array(n).fill(0); for (const u of e.r) if (u.k === k) { if (u.a === id && u[key + "a"] != null) c[u[key + "a"]]++; if (u.b === id && u[key + "b"] != null) c[u[key + "b"]]++; } const m = Math.min(...c), ok = c.map((x, i) => (x === m ? i : -1)).filter((i) => i >= 0); return ok[rnd(ok.length)]; };
      if (k === "mare") { const x = libero(a, nPorti(a), "p"), y = libero(b, nPorti(b), "p"); if (x != null) t.pa = x; if (y != null) t.pb = y; }
      if (k === "aria") { const x = libero(a, airs(a).length, "h"), y = libero(b, airs(b).length, "h"); if (x != null) t.ha = x; if (y != null) t.hb = y; }
      this.carico(t);
      e.r.push(t);
      return t;
    },

    // ---------- stretti e prezzi (a fine turno) ----------
    // ---------- rotte nelle zone di guerra (Andrea 24/11) ----------
    // "Piuttosto si cambia rotta o si chiude finché non terminano gli scontri; ciò porterebbe un paese coinvolto nella
    // tratta chiusa a schierarsi per far finire la guerra prima, dare supporto a qualcuno o addirittura conquistare".
    // Una rotta navale tra due imperi che NON sono in quella guerra, se passa su un fronte (territori confinanti di due
    // imperi in guerra), prima prova a girare al largo restando in mare (js/mare-rotta.js); se il giro è più lungo del
    // 60% o non c'è un passaggio, si chiude finché il fronte resta acceso, poi riapre. Chi ci perde di più a volte reagisce:
    // media un armistizio, si schiera con una delle due parti oppure, se è molto più forte, attacca la più debole.
    // Stato sulla tratta: t.zona = { a, b } (la guerra che la ferma) e t.x = { k: "zona", until } finché è chiusa.
    zoneGuerra(ev, agg, push) {
      const st = this.state, own = st.owner, r = st.round, e = this.eco(), ROTTA = window.GD_MARE_ROTTA;
      if (!st.dip || !ROTTA || !ROTTA.ready()) return;
      const N = (o) => this.name(o);
      // fronti accesi: punti a metà tra territori confinanti di due imperi in guerra (al massimo 6 per guerra)
      const fronti = [], viste = new Set();
      for (const o of Object.keys(agg)) for (const q of this.wars(o)) {
        const k = this.rkey(o, q);
        if (viste.has(k) || !agg[q]) continue;
        viste.add(k);
        let n = 0;
        for (const a of this.ownedBy(o)) {
          if (n >= 6 || !CEN[a]) continue;
          for (const d of this.adj[a] || []) if (own[d] === q && CEN[d] && n < 6) {
            const p = CEN[a], s = CEN[d], dl = ((s[0] - p[0] + 540) % 360) - 180;
            fronti.push({ c: [p[0] + dl / 2, (p[1] + s[1]) / 2], r: 2.2, a: o, b: q }); n++;
          }
        }
      }
      const vicino = (p, z) => kmLL(p, z.c) < z.r * 111;
      // il percorso abituale della nave: in memoria (non nello stato salvato), ricalcolato se cambiano i porti
      const cache = this._zonaPerc || (this._zonaPerc = new Map());
      const percorso = (t) => {
        const ck = [t.id, t.a, t.b, t.pa, t.pb].join("|");
        if (!cache.has(ck)) { if (cache.size > 600) cache.clear(); cache.set(ck, ROTTA.route(t.a, t.b, t.pa, t.pb)); }
        return cache.get(ck);
      };
      // un percorso attraversa una zona se un suo punto (ogni mezzo grado lungo i tratti dritti) ci cade dentro
      const attraversa = (pts, z) => {
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i - 1], q = pts[i], dl = ((q[0] - p[0] + 540) % 360) - 180, n = Math.max(1, Math.ceil(Math.max(Math.abs(dl), Math.abs(q[1] - p[1])) / 0.5));
          for (let j = 0; j <= n; j++) if (vicino([p[0] + (dl * j) / n, p[1] + ((q[1] - p[1]) * j) / n], z)) return true;
        }
        return false;
      };
      const perse = {}; // impero → { v, guerra: [a, b], t } valore fermo per colpa di quella guerra
      for (const t of e.r) {
        if (t.k !== "mare") continue;
        const oa = own[t.a], ob = own[t.b];
        let zone = [];
        const P = fronti.length ? percorso(t) : null;
        if (P) zone = fronti.filter((z) => z.a !== oa && z.a !== ob && z.b !== oa && z.b !== ob && !vicino(P.pts[0], z) && !vicino(P.pts[P.pts.length - 1], z) && attraversa(P.pts, z));
        const chiusa = t.x && t.x.k === "zona";
        if (!zone.length) {
          if (t.zona) {
            if (chiusa) delete t.x;
            const g = t.zona; delete t.zona; delete t.dev;
            if (chiusa) push(t, "trade", any([`Riapre la rotta navale ${this.routeName(t)}: finiti gli scontri tra ${N(g.a)} e ${N(g.b)}`, `Il fronte si spegne: torna a passare la rotta ${this.routeName(t)}`]), oa, true);
          }
          continue;
        }
        const g = { a: zone[0].a, b: zone[0].b };
        if (t.x && !chiusa) continue; // già ferma per altro (blocco, embargo, calamità)
        // giro al largo: solo per mare, al massimo il 60% più lungo
        const giro = ROTTA.route(t.a, t.b, t.pa, t.pb, zone.map((z) => ({ c: z.c, r: z.r * 1.05 })));
        if (giro && giro.d <= P.d * 1.6) {
          if (chiusa) delete t.x;
          if (!t.zona || chiusa) push(t, "trade", any([`Rotta ${this.routeName(t)} deviata al largo della guerra tra ${N(g.a)} e ${N(g.b)}`, `Le navi della rotta ${this.routeName(t)} cambiano strada: si combatte tra ${N(g.a)} e ${N(g.b)}`]), oa, true);
          t.zona = g; t.dev = 1;
          continue;
        }
        if (!chiusa) push(t, "tradeclose", any([`Rotta ${this.routeName(t)} chiusa: passa in mezzo alla guerra tra ${N(g.a)} e ${N(g.b)}`, `Niente navi sulla rotta ${this.routeName(t)} finché combattono ${N(g.a)} e ${N(g.b)}`]), oa, !(this.isSig(oa) || this.isSig(ob)));
        t.zona = g; delete t.dev;
        t.x = { k: "zona", by: g.a, until: r + 1 };
        for (const o of [oa, ob]) if (!perse[o] || perse[o].v < t.v) perse[o] = { v: Math.max(t.v, (perse[o] && perse[o].v) || 0), guerra: [g.a, g.b], t };
      }
      // reazione: al massimo una per round nel mondo, più probabile se la perdita è grande
      const cands = Object.keys(perse).filter((o) => agg[o] && perse[o].v >= 12);
      if (!cands.length || Math.random() >= 0.3) return;
      const T = cands.sort((x, y) => perse[y].v - perse[x].v)[0], { guerra: [A, B], t } = perse[T];
      if (!agg[A] || !agg[B] || !this.atWar(A, B) || this.atWar(T, A) || this.atWar(T, B)) return;
      const RN = this.routeName(t), forte = (x) => agg[T].pop >= 2 * agg[x].pop && agg[T].n >= 2 * agg[x].n;
      const conf = (x) => this.ownedBy(T).some((id) => (this.adj[id] || []).some((y) => own[y] === x));
      const debole = agg[A].pop <= agg[B].pop ? A : B;
      const ids = [...this.ownedBy(A), ...this.ownedBy(B)];
      // 1. conquista: molto più forte del belligerante più debole, ci confina e non ha trattati con lui
      if (forte(debole) && conf(debole) && !this.blocks(T, debole) && Math.random() < 0.5) {
        this.setRel(T, debole, { t: "war", n: 0, s: {} });
        const text = any([`${N(T)} dichiara guerra a ${this.sog(N(debole))}: la rotta ${RN} deve riaprire`, `Per riaprire la rotta ${RN}, ${N(T)} attacca ${this.sog(N(debole))}`]);
        ev.push({ type: "war", o: T, ids: [...this.ownedBy(T), ...this.ownedBy(debole)], route: t.id, text });
        if (this.chron) this.chron(T, text, "war");
        return;
      }
      // 2. si schiera: alleanza con la parte di governo compatibile, se non ha già troppi alleati
      const P = window.GD_POLITICA;
      const lato = [A, B].filter((x) => !this.rel(T, x) && this.allies(T).length < 3 && this.allies(x).length < 3 && (!P || P.affine(this.gov(T), this.gov(x))));
      if (lato.length && Math.random() < 0.5) {
        const x = lato.sort((p, q) => agg[q].pop - agg[p].pop)[0], y = x === A ? B : A;
        this.setRel(T, x, { t: "ally", until: r + this.ts(20 + rnd(20)) });
        const text = any([`${N(T)} si schiera con ${this.sog(N(x))} contro ${this.sog(N(y))}: vuole riaprire la rotta ${RN}`, `Rotta ${RN} chiusa: ${N(T)} sostiene ${this.sog(N(x))} nella guerra contro ${this.sog(N(y))}`]);
        ev.push({ type: "ally", o: T, ids: [...this.ownedBy(T), ...this.ownedBy(x)], route: t.id, text });
        if (this.chron) this.chron(T, text, "ally");
        return;
      }
      // 3. mediazione: armistizio tra i due (riapre la rotta al round dopo)
      this.setRel(A, B, { t: "truce", until: r + this.ts(6 + rnd(7)) });
      const text = any([`Mediazione ${this.prep("di", N(T))}: armistizio tra ${N(A)} e ${N(B)} per riaprire la rotta ${RN}`, `${N(T)} impone il cessate il fuoco a ${N(A)} e ${N(B)}: la rotta ${RN} riparte`]);
      ev.push({ type: "truce", o: T, ids, route: t.id, text });
      if (this.chron) this.chron(T, text, "truce");
    },
    rollStretti(ev) {
      const st = this.state, own = st.owner, r = st.round, e = this.eco();
      const ch = e.chiusi || (e.chiusi = {});
      const N = (o) => this.name(o);
      // riaperture
      for (const k of Object.keys(ch)) if (ch[k].until < r) {
        const by = ch[k].by;
        delete ch[k];
        ev.push({ type: "stretto", o: by, ids: [], text: `Riapre ${STRETTI[k].it}: le navi tornano a passare`, minor: false, stretto: k, riapre: true });
      }
      // chiusure: chi controlla lo stretto è in guerra (1,5% a turno), oppure un incidente (0,3%); al massimo due insieme,
      // e lo stesso stretto non richiude prima di 12 turni (circa una chiusura ogni 10 ore nel mondo live)
      const pausa = e.pausaS || (e.pausaS = {});
      if (Object.keys(ch).length < 2) for (const k of Object.keys(STRETTI).sort(() => Math.random() - 0.5)) {
        if (ch[k] || (pausa[k] || 0) > r) continue;
        const chi = STRETTI[k].chi.map((id) => own[id]).filter((o) => o != null && this.ownedBy(o).length);
        const guerra = st.dip ? chi.find((o) => this.wars(o).length) : null;
        if (Math.random() >= (guerra != null ? 0.015 : 0.003)) continue;
        const dur = 2 + rnd(2), by = guerra != null ? guerra : chi[0];
        ch[k] = { until: r + dur - 1, by, r };
        pausa[k] = r + 12;
        const navi = e.r.filter((t) => t.k === "mare" && this.stretti(t).includes(k)), merci = [...new Set(navi.map((t) => t.m).filter(Boolean))];
        const rotte = navi.length === 1 ? "Ferma una rotta" : `Ferme ${navi.length} rotte`;
        const cosa = merci.length ? ` ${rotte}: ${merci.slice(0, 3).map((m) => (this.RISORSE ? this.RISORSE[m].it : m)).join(", ")}` : navi.length ? ` ${rotte}` : "";
        const text = guerra != null
          ? any([`${N(by)} chiude ${STRETTI[k].it}: niente navi per la guerra.${cosa}`, `Guerra sul mare: ${N(by)} blocca ${STRETTI[k].it}.${cosa}`])
          : any([`Nave incagliata: bloccato ${STRETTI[k].it}.${cosa}`, `Traffico fermo per un incidente: bloccato ${STRETTI[k].it}.${cosa}`]);
        ev.push({ type: "stretto", o: by, ids: STRETTI[k].chi.filter((id) => own[id] != null), text, minor: false, stretto: k });
        if (this.chron && by != null) this.chron(by, text, "stretto");
        break;
      }
      // prezzi mondiali: salgono con la quota della merce ferma (tratte bloccate, stretti chiusi, guerre), scendono piano
      const px = e.px || (e.px = {}), alto = e.pxAlto || (e.pxAlto = {});
      for (const k in MERCI) {
        let tot = 0, fermo = 0;
        for (const t of e.r) if (t.m === k && this.routeLive(t)) { tot += t.v; const rs = this.routeState(t); if (rs !== "ok") fermo += t.v * (rs === "guerra" || rs === "calamita" ? 0.4 : 1); }
        const quota = fermo / (tot + 80), prima = px[k] || 100;
        const obiettivo = 100 + Math.min(180, quota * 220) + (Math.random() - 0.5) * 4;
        px[k] = Math.max(80, Math.round(prima * 0.5 + obiettivo * 0.5));
        const nome = this.RISORSE ? this.RISORSE[k].it : k, causa = Object.keys(ch).find((s) => e.r.some((t) => t.m === k && this.stretti(t).includes(s)));
        if (!alto[k] && px[k] >= (causa ? 135 : 150)) {
          alto[k] = 1;
          const prod = this.owners ? this.owners().filter((o) => this.risImpero && this.risImpero(o).has(k)).sort((a, b) => this.ownedBy(b).length - this.ownedBy(a).length)[0] : null;
          ev.push({ type: "prezzo", o: prod == null ? null : prod, ids: [], text: `Il prezzo ${{ petrolio: "del ", gas: "del ", cereali: "dei ", minerali: "dei ", uranio: "dell'" }[k]}${nome} vola: +${px[k] - 100}%${causa ? ` (${STRETTI[causa].it} chiuso)` : ""}`, minor: !causa && k !== "petrolio" && k !== "gas" && k !== "cereali", merce: k, sale: true });
          if (this.chron && prod != null && (causa || k === "petrolio" || k === "gas" || k === "cereali")) this.chron(prod, ev[ev.length - 1].text, "prezzo");
        } else if (alto[k] && px[k] < 115) {
          delete alto[k];
          ev.push({ type: "prezzo", o: null, ids: [], text: `${nome.charAt(0).toUpperCase() + nome.slice(1)}: il prezzo torna normale`, minor: true, merce: k });
        }
      }
    },

    // ---------- mercato nero (Andrea 14/11) ----------
    // due imperi divisi da guerra o embargo continuano a commerciare di nascosto passando da un paese neutrale (porto franco).
    // Rende poco (30% del valore), arricchisce anche il neutrale, può essere scoperta: sequestro e incidente diplomatico.
    // dry: controlla soltanto se il contrabbando è possibile (per l'elenco dei bersagli nel sito)
    blackOpen(oa, ob, v0, ev, forced, dry) {
      const st = this.state, own = st.owner, r = st.round, e = this.eco();
      if (oa == null || ob == null || oa === ob || !this.ownedBy(oa).length || !this.ownedBy(ob).length) return null;
      if (e.r.some((t) => t.k === "nero" && ((t.oa === oa && t.ob === ob) || (t.oa === ob && t.ob === oa)))) return null;
      if (!forced && e.r.filter((t) => t.k === "nero").length >= 4) return null;
      const side = (o) => { const s0 = new Set(); for (const id of this.ownedBy(o)) for (const y of this.adj[id] || []) s0.add(y); return s0; };
      const A = side(oa), B = side(ob), comuni = [], vicini = [];
      const neutral = (n) => n != null && n !== oa && n !== ob && !(st.dip && (this.atWar(n, oa) || this.atWar(n, ob)));
      // il territorio dell'impero o più vicino a h (con h confinante, se c'è)
      const near = (o, h) => { let best = null, d = Infinity; for (const id of this.ownedBy(o)) if (CEN[id]) { const k0 = km(id, h) * ((this.adj[id] || []).includes(h) ? 0.5 : 1); if (k0 < d) { d = k0; best = id; } } return [best, d]; };
      for (const h of new Set([...A, ...B])) {
        if (!neutral(own[h]) || !CEN[h]) continue;
        if (A.has(h) && B.has(h)) comuni.push(h);
        else if (near(A.has(h) ? ob : oa, h)[1] <= 1500) vicini.push(h); // confina con uno, l'altro è a meno di 1.500 km
      }
      const cand = comuni.length ? comuni : vicini;
      if (!cand.length) return null;
      if (dry) return true;
      const h = pick(cand, (x) => Math.sqrt(1 + (META[x].pop || 0) / 1e6) * (META[x].sea.length ? 1.5 : 1));
      const a = near(oa, h)[0], b = near(ob, h)[0];
      if (!a || !b) return null;
      const t = { id: e.seq++, k: "nero", a, b, h, hn: own[h], v: Math.max(2, Math.round((v0 || 20) * 0.3)), r, oa, ob, until: r + 8 + rnd(10) };
      e.r.push(t);
      const N = (o) => this.name(o);
      if (ev) ev.push({ type: "nero", o: own[h], ids: [a, h, b], route: t.id, minor: !forced && !(this.isSig(oa) || this.isSig(ob)), text: any([`Mercato nero: ${N(oa)} e ${N(ob)} commerciano di nascosto via ${N(own[h])}`, `Contrabbando via ${N(own[h])}: riprendono di nascosto i traffici tra ${N(oa)} e ${N(ob)}`]) });
      return t;
    },
    // fine round: tratte che nascono, si chiudono, eventi. Le notizie finiscono in ev come gli altri eventi.
    // ---------- epidemie (Andrea 17/11: "pestilenze") ----------
    // Nascono in un paese a caso (più probabile dove vive tanta gente) e viaggiano lungo le tratte commerciali aperte,
    // più di rado oltre un confine di terra. Chi è colpito ha forza −15% e perde stabilità finché guarisce (3–5 round),
    // poi resta immune per un po'. Al massimo due epidemie insieme. Si accende con settings.epidemie (sito e server).
    // Stato in state.epi: { seq, l: [{ id, m (indice del nome), c (paesi colpiti) }], inf: { o: { e, until } }, imm: { o: round } }
    rollEpidemie(ev) {
      const st = this.state, r = st.round, own = st.owner;
      const E = st.epi || (st.epi = { seq: 1, l: [], inf: {}, imm: {} });
      const vivi = new Set(this.owners()), LAB = "Epidemia";
      const big = (o) => this.ownedBy(o).length && this.isSig(o);
      const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
      const colpisci = (o, x) => {
        const med = this.futHa && this.futHa(o, "medicina"), dur = med ? 2 + rnd(2) : 3 + rnd(3); // medicina rigenerativa (js/eventi.js): dimezzata
        E.inf[o] = { e: x.id, until: r + dur };
        st.mods[o] = (st.mods[o] || []).filter((m) => m.label !== LAB);
        st.mods[o].push({ m: med ? 0.925 : 0.85, until: r + dur, label: LAB });
        if (st.pol && st.pol[o]) st.pol[o].stab = Math.max(0, st.pol[o].stab - (med ? 3 : 6));
        x.c++;
      };
      // guarigioni: immuni per 20 round
      for (const o of Object.keys(E.inf)) if (!vivi.has(o) || E.inf[o].until <= r) { delete E.inf[o]; if (vivi.has(o)) E.imm[o] = r + 20; }
      for (const o of Object.keys(E.imm)) if (E.imm[o] <= r || !vivi.has(o)) delete E.imm[o];
      const libero = (o) => o != null && vivi.has(o) && !E.inf[o] && !E.imm[o];
      // contagio: lungo le tratte aperte (30% a round per tratta), oltre il confine (5% per vicino)
      const nuovi = [];
      for (const o of Object.keys(E.inf)) {
        const x = E.l.find((y) => y.id === E.inf[o].e);
        if (!x || x.c >= 14) continue;
        for (const t of this.state.eco ? this.state.eco.r : []) {
          if (!this.routeLive(t) || this.routeState(t) !== "ok") continue;
          const q = own[t.a] === o ? own[t.b] : own[t.b] === o ? own[t.a] : null;
          if (!libero(q) || nuovi.some((n) => n.q === q) || Math.random() >= 0.3) continue;
          nuovi.push({ q, x, t });
        }
        if (Math.random() < 0.5) {
          const vic = new Set();
          for (const id of this.ownedBy(o)) for (const d of this.adj[id] || []) if (own[d] !== o) vic.add(own[d]);
          for (const q of vic) if (libero(q) && !nuovi.some((n) => n.q === q) && Math.random() < 0.1) nuovi.push({ q, x, t: null });
        }
      }
      const KIND = { mare: "la rotta navale", terra: "il corridoio", aria: "la tratta aerea", nero: "la rotta del contrabbando" };
      for (const n of nuovi.slice(0, 4)) {
        colpisci(n.q, n.x);
        const M = cap(MALI[n.x.m]), nq = this.name(n.q);
        const text = n.t ? `${M} arriva ${this.prep("in", nq)} lungo ${KIND[n.t.k] || "la tratta"} ${this.routeName(n.t)}` : `${M} si allarga ${this.prep("in", nq)}`;
        ev.push(Object.assign({ type: "epidemia", o: n.q, ids: this.ownedBy(n.q), text, minor: !big(n.q) }, n.t ? { route: n.t.id } : {}));
      }
      // fine: nessun paese ancora malato
      E.l = E.l.filter((x) => {
        if (Object.values(E.inf).some((v) => v.e === x.id)) return true;
        if (x.c >= 2) {
          const text = `Fine dell'epidemia: ${MALI[x.m]} ha colpito ${x.c} paesi`;
          ev.push({ type: "epidemia", o: x.o, ids: [], text, minor: x.c < 4 });
          if (x.c >= 4) this.chron(x.o, text, "epidemia");
        }
        return false;
      });
      // nuova epidemia: 6% a round (circa tre al giorno nel mondo live), al massimo due insieme
      if (E.l.length < 2 && Math.random() < 0.06) {
        const ids = Object.keys(own);
        let tot = 0; for (const id of ids) tot += Math.sqrt(META[id].pop || 1);
        let z = Math.random() * tot, id0 = ids[0];
        for (const id of ids) { z -= Math.sqrt(META[id].pop || 1); if (z <= 0) { id0 = id; break; } }
        const o = own[id0];
        if (libero(o)) {
          const usate = new Set(E.l.map((x) => x.m));
          const scelte = MALI.map((_, i) => i).filter((i) => !usate.has(i));
          const x = { id: E.seq++, m: any(scelte), c: 0, o };
          E.l.push(x);
          colpisci(o, x);
          const text = `Nuova epidemia ${this.prep("in", this.name(o))}: ${MALI[x.m]}`;
          ev.push({ type: "epidemia", o, ids: this.ownedBy(o), text, minor: false });
          if (big(o)) this.chron(o, text, "epidemia");
        }
      }
    },
    // epidemia fatta partire da fuori (azione bonus degli spettatori): dal paese scelto, poi viaggia come le altre
    startEpidemia(o) {
      const st = this.state, r = st.round;
      if (o == null || !this.ownedBy(o).length) return null;
      const E = st.epi || (st.epi = { seq: 1, l: [], inf: {}, imm: {} });
      if (E.inf[o]) return null; // già malato
      delete E.imm[o];
      const usate = new Set(E.l.map((x) => x.m)), scelte = MALI.map((_, i) => i).filter((i) => !usate.has(i));
      const x = { id: E.seq++, m: any(scelte.length ? scelte : MALI.map((_, i) => i)), c: 1, o };
      E.l.push(x);
      const dur = 4 + rnd(3);
      E.inf[o] = { e: x.id, until: r + dur };
      st.mods[o] = (st.mods[o] || []).filter((m) => m.label !== "Epidemia");
      st.mods[o].push({ m: 0.85, until: r + dur, label: "Epidemia" });
      if (st.pol && st.pol[o]) st.pol[o].stab = Math.max(0, st.pol[o].stab - 6);
      return MALI[x.m];
    },
    // vaccino: l'impero guarisce subito e resta immune per 20 round
    curaEpidemia(o) {
      const st = this.state, E = st.epi;
      if (o == null || !E || !E.inf[o]) return false;
      delete E.inf[o]; E.imm[o] = st.round + 20;
      if (st.mods[o]) { st.mods[o] = st.mods[o].filter((m) => m.label !== "Epidemia"); if (!st.mods[o].length) delete st.mods[o]; }
      return true;
    },
    rollTrade(ev) {
      this.rollCicloni(ev);
      this.rollRifornimenti();
      const st = this.state, own = st.owner, r = st.round, e = this.eco();
      e.of = e.of || {};
      for (const k of Object.keys(e.of)) if (e.of[k].until < r) delete e.of[k];
      const agg = {};
      for (const id in own) { const o = own[id]; (agg[o] = agg[o] || { pop: 0, n: 0 }).pop += META[id].pop; agg[o].n++; }
      const N = (o) => this.name(o), di = (o) => this.prep("di", N(o));
      const mod = (o, m, label, n) => { st.mods[o] = (st.mods[o] || []).filter((x) => !ECOLAB.has(x.label)); st.mods[o].push({ m, until: r + n, label }); };
      const big = (o) => o != null && this.ownedBy(o).length && this.isSig(o);
      const ev0 = ev.length;
      const push = (t, type, text, o, minor, extra) => ev.push(Object.assign({ type, o, ids: [t.a, t.b], route: t.id, text, minor: minor && !big(o) }, extra || {}));

      // 1. tratte diventate interne (stesso impero ai due capi) o vecchie: si chiudono senza notizia
      for (const t of e.r) if (t.oa == null) { t.oa = own[t.a]; t.ob = own[t.b]; } // tratte nate prima di questo controllo
      for (const t of e.r) if (t.m === undefined && t.k !== "nero") this.carico(t); // tratte nate prima delle merci (23/11)
      e.r = e.r.filter((t) => own[t.a] != null && own[t.b] != null && own[t.a] !== own[t.b] && !(r - t.r > 30 && Math.random() < 0.04));
      // le rotte nere finiscono quando scadono, cambiano i padroni, il neutrale entra in guerra o tornano i commerci legali
      const nemici = (x, y) => st.dip && (this.atWar(x, y) || e.r.some((u) => u.x && u.x.k === "embargo" && u.x.until >= r && ((own[u.a] === x && own[u.b] === y) || (own[u.a] === y && own[u.b] === x))) || (e.of && (e.of[x + "|" + y] || e.of[y + "|" + x])));
      e.r = e.r.filter((t) => t.k !== "nero" || (t.until >= r && own[t.a] === t.oa && own[t.b] === t.ob && own[t.h] === t.hn && nemici(t.oa, t.ob) && !(st.dip && (this.atWar(t.hn, t.oa) || this.atWar(t.hn, t.ob)))));
      for (const t of e.r) if (t.x && (t.x.until < r || (t.x.by != null && !this.ownedBy(t.x.by).length))) delete t.x;
      // 1a. un capo ha cambiato padrone: la tratta continua solo se i nuovi padroni vanno d'accordo, altrimenti chiude
      e.r = e.r.filter((t) => {
        if (t.k === "nero" || (own[t.a] === t.oa && own[t.b] === t.ob)) return true;
        const x = own[t.a], y = own[t.b];
        if (!(st.dip && this.atWar(x, y)) && Math.random() < Math.min(0.8, this.relF(x, y) / 3)) { t.oa = x; t.ob = y; return true; }
        const occ = x !== t.oa ? t.a : t.b;
        push(t, "tradeclose", any([`Conquista ${this.prep("di", this.origName(occ))}: chiusa la tratta ${this.routeName(t, true)}`, `Occupazione ${this.prep("di", this.origName(occ))}: sospesa la tratta ${this.routeName(t, true)}`]), own[occ], true);
        return false;
      });
      // 1b. relazioni che si guastano: una guerra che dura più di 4 round chiude la tratta per sempre;
      //     governi diventati ostili (non alleati) interrompono gli scambi (6% a round)
      const nero = this.settings.blackMarket, chiuse = [], P = window.GD_POLITICA;
      if (st.dip) e.r = e.r.filter((t) => {
        if (t.k === "nero") return true;
        const oa = own[t.a], ob = own[t.b], rl = this.rel(oa, ob);
        if (rl && rl.t === "war" && r - (rl.since || r) > 4) {
          push(t, "tradeclose", any([`Guerra prolungata: chiusa la tratta ${this.routeName(t)}`, `Commerci interrotti dalla guerra: ${NOME[t.k]} ${this.routeName(t)}`]), oa, true);
          chiuse.push([oa, ob, t.v]);
          return false;
        }
        if (P && !(rl && rl.t === "ally") && !P.affine(this.gov(oa), this.gov(ob)) && Math.random() < 0.06) {
          push(t, "tradeclose", any([`Rottura diplomatica: ${N(oa)} e ${N(ob)} chiudono la tratta ${this.routeName(t)}`, `Regimi ostili: soppressa la tratta ${this.routeName(t)}`]), oa, true);
          return false;
        }
        return true;
      });

      // 1c. dove un commercio ricco si chiude per la guerra, a volte nasce il mercato nero
      if (nero) for (const [oa, ob, v] of chiuse) if (v >= 15 && Math.random() < 0.3) this.blackOpen(oa, ob, v, ev, false);

      // 2. nuove tratte: obiettivo tra 10 e 36 secondo quanti imperi restano (il commercio è tra imperi diversi);
      //    finché sono poche ne nascono fino a 5 a round, poi 2
      const owners = Object.keys(agg).length;
      const target = Math.min(110, Math.max(30, Math.ceil(owners / 1.3))); // rete fitta (Andrea 17/11; prima 10–36)
      let made = 0;
      const linked = (a, b) => e.r.some((t) => (own[t.a] === a && own[t.b] === b) || (own[t.a] === b && own[t.b] === a));
      const pacts = [];
      if (st.dip) for (const k in st.dip) {
        const x = st.dip[k], i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
        if ((x.t === "ally" || x.t === "peace") && r - (x.since || 0) <= 1 && agg[a] && agg[b] && !linked(a, b)) pacts.push([a, b, x.t]);
      }
      for (const [a, b, tp] of pacts.slice(0, 2)) {
        let t = null;
        for (const kd of ["terra", "mare", "aria"].sort(() => Math.random() - 0.5)) if ((t = this.newRoute(e, agg, [a, b], kd))) break;
        if (!t) continue;
        made++;
        push(t, "trade", tp === "ally"
          ? any([`Accordo commerciale tra alleati: ${NOME[t.k]} ${this.routeName(t)}`, `L'alleanza si estende ai commerci: ${NOME[t.k]} ${this.routeName(t)}`])
          : any([`Riapertura dei commerci dopo la pace: ${NOME[t.k]} ${this.routeName(t)}`, `Normalizzazione dei rapporti: ${NOME[t.k]} ${this.routeName(t)}`]), big(own[t.a]) ? own[t.a] : own[t.b], t.v < 30);
      }
      const legali = () => e.r.filter((t) => t.k !== "nero").length;
      for (let i = 0; i < 10 && legali() < target && made < (legali() < target * 0.6 ? 7 : 3); i++) {
        const t = this.newRoute(e, agg);
        if (!t) continue;
        made++;
        const oa = own[t.a], ob = own[t.b], rl = st.dip ? this.rel(oa, ob) : null;
        if (rl && rl.t === "ally") { push(t, "trade", any([`Accordo commerciale tra alleati: ${NOME[t.k]} ${this.routeName(t)}`, `L'alleanza si estende ai commerci: ${NOME[t.k]} ${this.routeName(t)}`]), big(oa) ? oa : ob, t.v < 30); continue; }
        if (rl && rl.t === "peace" && r - (rl.since || 0) <= 6) { push(t, "trade", any([`Riapertura dei commerci dopo la pace: ${NOME[t.k]} ${this.routeName(t)}`, `Normalizzazione dei rapporti: ${NOME[t.k]} ${this.routeName(t)}`]), big(oa) ? oa : ob, t.v < 30); continue; }
        if (t.v >= 30) push(t, "trade", any({
          mare: [`Accordo commerciale: nuova rotta navale ${this.routeName(t)}`, `Aperta la rotta navale ${this.routeName(t)}`],
          terra: [`Aperto il corridoio commerciale ${this.routeName(t)}`, `Accordo doganale: corridoio ${this.routeName(t)}`],
          aria: [`Inaugurata la linea aerea ${this.routeName(t)}`, `Accordo aereo: nuova tratta ${this.routeName(t)}`],
        }[t.k]), big(oa) ? oa : ob, true);
      }

      // 2b. rotte che passano su un fronte di guerra altrui: giro al largo o chiusura, e reazione di chi ci perde
      this.zoneGuerra(ev, agg, push);

      // 3. eventi sulle tratte (al massimo 3 per round, una sola notizia per tratta)
      let n = 0;
      const enemiesNear = (t) => {
        // imperi in guerra con un capo che hanno una costa a meno di 900 km da uno dei due porti
        const out = [];
        if (!st.dip) return out;
        const PO = window.GD_PORTI || {};
        for (const [end, vic] of [[t.a, own[t.a]], [t.b, own[t.b]]]) for (const q of this.wars(vic)) {
          if (q === own[t.a] || q === own[t.b] || !agg[q] || agg[q].pop < 0.3 * agg[vic].pop) continue;
          const ports = PO[end] || (CEN[end] ? [CEN[end]] : []);
          if (this.ownedBy(q).some((x) => META[x].sea.length && CEN[x] && ports.some((p) => kmLL(p, CEN[x]) <= 900))) out.push([vic, q]);
        }
        return out;
      };
      for (const t of e.r.slice().sort(() => Math.random() - 0.5)) {
        if (n >= 3) break;
        if (this.routeState(t) !== "ok") continue;
        const oa = own[t.a], ob = own[t.b], RN = this.routeName(t);
        if (t.k === "nero") {
          // scoperta: sequestri, e chi è più forte se la prende con il porto franco (incidente diplomatico)
          if (Math.random() < 0.07) {
            const by = agg[oa] && agg[ob] && agg[oa].pop >= agg[ob].pop ? oa : ob;
            e.r = e.r.filter((u) => u !== t);
            e.of[by + "|" + t.hn] = { k: "contrabbando", until: r + 6 };
            push(t, "nero", any([`Scoperta la rete di contrabbando tra ${N(oa)} e ${N(ob)} via ${N(t.hn)}: sequestri e arresti`, `Contrabbando smascherato: ${N(by)} accusa ${this.sog(N(t.hn))} di fare da porto franco`]), by, !(this.isSig(oa) || this.isSig(ob)));
            n++;
          }
          continue;
        }
        // blocco navale: la guerra arriva sul mare
        if (t.k === "mare") {
          const en = enemiesNear(t);
          if (en.length && !(t.cool > r) && Math.random() < 0.35) {
            const [vic, by] = any(en);
            t.x = { k: "blocco", by, until: r + 2 };
            t.cool = r + 5; // dopo il blocco, qualche round di respiro sulla stessa rotta
            mod(vic, 0.9, "Blocco navale", 2);
            e.of[vic + "|" + by] = { k: "blocco", until: r + 6 };
            push(t, "blockade", any([`Blocco navale ${di(by)}: chiusa la rotta ${RN}`, `La flotta ${di(by)} blocca la rotta ${RN}`, `Porti assediati: ${N(by)} chiude la rotta ${RN}`]), vic, false, { by });
            n++; continue;
          }
        }
        if ((t.k === "mare" || t.k === "aria") && Math.random() < 0.018) {
          // dirottamento: pirati, oppure un vicino ostile (allora lascia un motivo di guerra)
          const vic = Math.random() < 0.5 ? oa : ob, oth = vic === oa ? ob : oa;
          const hostile = Object.keys(agg).filter((q) => q !== vic && q !== oth && st.dip && (this.atWar(vic, q) || (window.GD_LORE && !this.compat(this.ideo(vic), this.ideo(q)))) && (this.adj[this.home(vic)] || []).some((y) => own[y] === q));
          const by = hostile.length && Math.random() < 0.6 ? any(hostile) : null;
          t.x = { k: "dirottamento", until: r + 1 };
          mod(vic, 0.95, "Dirottamento", 2);
          if (by) e.of[vic + "|" + by] = { k: "dirottamento", until: r + 6 };
          const txt = t.k === "mare"
            ? (by ? any([`Mercantile dirottato sulla rotta ${RN}: accuse a ${N(by)}`, `Cargo sequestrato sulla rotta ${RN}: accuse a ${N(by)}`]) : any([`Pirati sequestrano un cargo sulla rotta ${RN}`, `Attacco pirata sulla rotta ${RN}`, `Petroliera dirottata sulla rotta ${RN}`]))
            : (by ? any([`Volo cargo dirottato sulla tratta ${RN}: accuse a ${N(by)}`]) : any([`Dirottamento aereo sulla tratta ${RN}`, `Volo cargo dirottato sulla tratta ${RN}`]));
          push(t, "hijack", txt, vic, !by, by ? { by } : null);
          n++; continue;
        }
        if (t.k === "terra" && Math.random() < 0.025) {
          t.x = { k: "sabotaggio", until: r + 2 };
          mod(oa, 0.95, "Sabotaggio", 2); mod(ob, 0.95, "Sabotaggio", 2);
          push(t, "sabotage", any([`Sabotaggio della ferrovia ${RN}`, `Attentato al valico di frontiera ${RN}`, `Oleodotto ${RN} sabotato`, `Ponte di confine distrutto: corridoio ${RN} chiuso`]), big(oa) ? oa : ob, true);
          n++; continue;
        }
        if (window.GD_LORE && !(st.dip && this.blocks(oa, ob)) && !this.compat(this.ideo(oa), this.ideo(ob)) && Math.random() < 0.02) {
          // embargo tra regimi ostili: chiude tutte le loro tratte
          const [by, vic] = agg[oa].pop >= agg[ob].pop ? [oa, ob] : [ob, oa];
          for (const u of e.r) if (((own[u.a] === by && own[u.b] === vic) || (own[u.a] === vic && own[u.b] === by)) && !(u.x && u.x.until >= r)) u.x = { k: "embargo", by, until: r + 3 };
          mod(vic, 0.9, "Embargo", 3);
          e.of[vic + "|" + by] = { k: "embargo", until: r + 5 };
          push(t, "embargo", any([`Embargo: ${N(by)} sospende i commerci con ${this.sog(N(vic))}`, `Sanzioni ${di(by)} contro ${this.sog(N(vic))}: tratte chiuse`]), by, false, { by });
          if (nero && Math.random() < 0.3) this.blackOpen(by, vic, t.v, ev, false);
          n++; continue;
        }
        if (t.k === "mare" && Math.random() < 0.02) {
          t.x = { k: "calamita", until: r + 1 };
          push(t, "storm", any([`Mare in burrasca sulla rotta ${RN}: traffico sospeso`, `Sciopero dei portuali: rotta ${RN} ferma`, `Attacco informatico ai porti: rotta ${RN} ferma`, `Portacontainer incagliata: rotta ${RN} bloccata`]), big(oa) ? oa : ob, true);
          n++; continue;
        }
      }
      this.rollStretti(ev);
      let main = 0;
      for (let i = ev0; i < ev.length; i++) if (["trade", "tradeclose", "storm", "hijack", "sabotage", "nero"].includes(ev[i].type) && !ev[i].minor && main++ >= 1) ev[i].minor = true;
      return ev;
    },
  });
})();
