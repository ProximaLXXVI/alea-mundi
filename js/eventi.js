// Eventi del mondo (Andrea 25/11: "voglio più eventi nel mondo"). Calamità con probabilità legate alla geografia vera e
// scoperte del 2107. Si accende con l'economia (settings.events.economy), come risorse e tecnologie; stesso file su
// server e sito. Al massimo una calamità e una scoperta per turno (un turno = un anno del mondo).
//
// Calamità:
//   - terremoto (7%): territori sulle faglie (peso alto: anello di fuoco, Himalaya, Anatolia; medio: Mediterraneo,
//     Asia centrale, Ande del nord). Forza −12% per 2 turni, stabilità −6. Una volta su cinque è fortissimo: −20% e le
//     tratte del territorio colpito si fermano per un turno.
//   - tsunami: dopo il 35% dei terremoti fortissimi in un territorio con porti (più un 1% da solo sulle coste a rischio).
//     Colpisce i territori con porti entro ~1.500 km: −15% per un turno, rotte navali di quei porti ferme.
//   - alluvione (8%): monsoni e grandi fiumi; doppia probabilità dove nello stesso anno è passato un ciclone.
//     Forza −8% per un turno e i cereali di quel territorio non contano per un turno.
// Scoperte (positive):
//   - nuovo materiale (5%): più probabile con tante tecnologie e minerali critici. Forza +5% per 5 turni, ricerca +1,5.
//   - tecnologia del 2107 (4%): solo le 5 potenze più avanzate (ricerca ≥ 30). Effetti permanenti (state.fut):
//     scudo orbitale (difesa dai missili, server/interventi.js), desalinizzazione a fusione (vale acqua dolce),
//     agricoltura verticale (vale cereali), medicina rigenerativa (epidemie dimezzate, js/economia.js),
//     ascensore spaziale (forza +8%), IA di governo (stabilità +10 subito, poi +1 l'anno).
(function () {
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  const META = (window.GEO_DATA && window.GEO_DATA.meta) || {}, CEN = window.GD_CENTRI || {};
  const rnd = (n) => Math.floor(Math.random() * n), any = (l) => l[rnd(l.length)];
  const rad = Math.PI / 180;
  const kmLL = (p, q) => {
    const s = Math.sin(((q[1] - p[1]) * rad) / 2) ** 2 + Math.cos(p[1] * rad) * Math.cos(q[1] * rad) * Math.sin(((q[0] - p[0]) * rad) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(s));
  };
  const pesi = (alto, medio) => { const o = {}; for (const id of medio.split(" ")) o[id] = 1.5; for (const id of alto.split(" ")) o[id] = 3; return o; };
  // faglie: placche che si scontrano (ordine di grandezza dei terremoti forti dell'ultimo secolo)
  const FAGLIE = pesi("JPN IDN CHL PER PHL TUR IRN NPL NZL ECU MEX PNG VUT SLB TWN GTM",
    "ITA GRC CHN PAK AFG IND USA COL HTI SLV CRI NIC HND ALB MKD MNE BIH ROU MMR KGZ TJK DZA MAR ARM GEO AZE ISL PRT TON FJI BGD JOR SYR ISR LBN CAN RUS BTN");
  // dove un terremoto può alzare uno tsunami da solo (fosse oceaniche)
  const FOSSE = "JPN IDN CHL PER PHL ECU MEX PNG VUT SLB TWN NZL TON FJI USA LKA IND THA".split(" ");
  // monsoni e grandi fiumi (Gange e Brahmaputra, Indo, Yangtze, Mekong, Irrawaddy, Niger, Amazzonia, Reno e Danubio)
  const FIUMI = pesi("BGD IND PAK CHN VNM MMR", "THA NGA BRA DEU LAO KHM NPL IDN PHL SDN SDS NER TCD MOZ COD COL PER ARG USA ITA ROU POL CZE HUN SRB AUT FRA GBR");
  const MATERIALI = [
    { it: "un superconduttore a temperatura ambiente", en: "a room-temperature superconductor" },
    { it: "il grafene strutturale", en: "structural graphene" },
    { it: "l'idrogeno metallico stabile", en: "stable metallic hydrogen" },
    { it: "un metamateriale che piega la luce", en: "a light-bending metamaterial" },
    { it: "una lega autoriparante", en: "a self-healing alloy" },
    { it: "l'elio-3 dalle miniere lunari", en: "helium-3 from lunar mines", luna: true },
  ];
  const FUTURO = [
    { k: "scudo", it: "Scudo orbitale", en: "Orbital shield", fr: "in orbita lo scudo contro i missili" },
    { k: "desal", it: "Desalinizzazione a fusione", en: "Fusion desalination", fr: "il mare diventa acqua dolce grazie alla fusione" },
    { k: "agri", it: "Agricoltura verticale", en: "Vertical farming", fr: "le città si nutrono con le serre a grattacielo" },
    { k: "medicina", it: "Medicina rigenerativa", en: "Regenerative medicine", fr: "organi e tessuti ricresciuti in laboratorio, le epidemie fanno meno paura" },
    { k: "ascensore", it: "Ascensore spaziale", en: "Space elevator", fr: "inaugurato il primo ascensore spaziale" },
    { k: "ia", it: "IA di governo", en: "Governing AI", fr: "l'amministrazione passa a un'intelligenza artificiale" },
  ];
  const pick = (ids, w) => {
    let tot = 0; const ws = ids.map((x) => { const v = Math.max(0, w(x)); tot += v; return v; });
    if (!tot) return null;
    let z = Math.random() * tot;
    for (let i = 0; i < ids.length; i++) { z -= ws[i]; if (z <= 0) return ids[i]; }
    return ids[ids.length - 1];
  };

  Object.assign(G, {
    FUTURO,
    futHa(o, k) { const f = o != null && this.state.fut && this.state.fut[o]; return !!(f && f.includes(k)); },
    // risorse che una tecnologia del 2107 sostituisce (js/risorse.js, risImpero)
    futRis(o) { const out = []; if (this.futHa(o, "desal")) out.push("acqua"); if (this.futHa(o, "agri")) out.push("cereali"); return out; },
    futMod(o) { return this.futHa(o, "ascensore") ? 1.08 : 1; },
    // territorio con i cereali fermi per un'alluvione
    risFerma(id, k) { const f = this.state.ferme && this.state.ferme[id]; return k === "cereali" && f != null && f > this.state.round; },

    rollEventi(ev) {
      const st = this.state, own = st.owner, r = st.round;
      st.mods = st.mods || {};
      if (st.ferme) for (const id of Object.keys(st.ferme)) if (st.ferme[id] <= r) delete st.ferme[id];
      if (st.fut) for (const o of Object.keys(st.fut)) if (!this.ownedBy(o).length) delete st.fut[o];
      if (st.fut) for (const o in st.fut) if (this.futHa(o, "ia") && this.pol) this.pol(o).stab = Math.min(100, this.pol(o).stab + 1);
      const vivi = Object.keys(own).filter((id) => own[id] != null);
      const mod = (o, m, label, durata) => {
        st.mods[o] = (st.mods[o] || []).filter((x) => x.label !== label);
        st.mods[o].push({ m, until: r + durata, label });
      };
      const stab = (o, d) => { if (this.pol) this.pol(o).stab = Math.max(0, this.pol(o).stab - d); };
      const ferma = (ids, soloMare) => {
        const e = st.eco, set = new Set(ids);
        if (!e || !e.r) return;
        for (const t of e.r) if ((set.has(t.a) || set.has(t.b)) && (!soloMare || t.k === "mare") && !(t.x && t.x.until >= r)) t.x = { k: "calamita", until: r + 1 };
      };
      const grande = (o) => this.isSig(o);
      const nome = (id) => this.origName(id);
      const conPorti = (id) => !!(window.GD_PORTI && window.GD_PORTI[id] && window.GD_PORTI[id].length);
      const tsunami = (epi, dopo) => {
        const c = CEN[epi];
        if (!c) return;
        const colpiti = vivi.filter((id) => conPorti(id) && (id === epi || window.GD_PORTI[id].some((p) => kmLL(p, c) < 1500)));
        if (!colpiti.length) return;
        const imperi = [...new Set(colpiti.map((id) => own[id]))];
        for (const o of imperi) { mod(o, 0.85, "Tsunami", 1); stab(o, 4); }
        ferma(colpiti, true);
        const dove = colpiti.slice(0, 3).map(nome).join(", ");
        const text = `${dopo ? "Tsunami dopo il terremoto" : "Tsunami"}: onde sulle coste di ${dove}${colpiti.length > 3 ? ` e altri ${colpiti.length - 3} territori` : ""}, porti chiusi`;
        const o = imperi.sort((a, b) => this.ownedBy(b).length - this.ownedBy(a).length)[0];
        ev.push({ type: "crisis", o, ids: colpiti, text, minor: !imperi.some(grande) });
        if (imperi.some(grande)) this.chron(o, text, "crisis");
      };

      // ---------- calamità (al massimo una per turno) ----------
      const x = Math.random();
      if (x < 0.07) {
        const id = pick(vivi, (i) => FAGLIE[i] || 0);
        if (id) {
          const o = own[id], forte = Math.random() < 0.2;
          mod(o, forte ? 0.8 : 0.88, "Terremoto", 2);
          stab(o, forte ? 10 : 6);
          if (forte) ferma([id], false);
          const mag = forte ? (8 + Math.random() * 1.2).toFixed(1) : (6.5 + Math.random() * 1.4).toFixed(1);
          const text = forte ? `Terremoto devastante di magnitudo ${mag} ${this.prep("in", nome(id))}: città distrutte, tratte ferme` : `Terremoto di magnitudo ${mag} ${this.prep("in", nome(id))}: crolli e vittime`;
          ev.push({ type: "crisis", o, ids: [id], text, minor: !forte && !grande(o) });
          if (forte && grande(o)) this.chron(o, text, "crisis");
          if (forte && conPorti(id) && Math.random() < 0.35) tsunami(id, true);
        }
      } else if (x < 0.08) {
        const id = any(vivi.filter((i) => FOSSE.includes(i) && conPorti(i)));
        if (id) tsunami(id, false);
      } else if (x < 0.16) {
        const cicl = (i) => (st.mods[own[i]] || []).some((m) => m.label === "Ciclone" && m.until > r) ? 2 : 1;
        const id = pick(vivi, (i) => (FIUMI[i] || 0) * cicl(i));
        if (id) {
          const o = own[id];
          mod(o, 0.92, "Alluvione", 1);
          stab(o, 3);
          if (this.risorse && this.risorse(id).includes("cereali")) (st.ferme = st.ferme || {})[id] = r + 1;
          const text = `Alluvione ${this.prep("in", nome(id))}: fiumi esondati, raccolti perduti`;
          ev.push({ type: "crisis", o, ids: [id], text, minor: !grande(o) });
        }
      }

      // ---------- scoperte (al massimo una per turno) ----------
      const imperi = this.owners();
      const y = Math.random();
      if (y < 0.05 && this.tecPunti) {
        // nuovo materiale: dove la ricerca è avanti e ci sono minerali critici
        const o = pick(imperi, (q) => Math.max(0, this.tecPunti(q) - 15) ** 1.5 * (this.risImpero && this.risImpero(q).has("minerali") ? 1.5 : 1));
        if (o != null) {
          const scelte = MATERIALI.filter((m) => !m.luna || (this.tecHa && this.tecHa(o, "luna")));
          const m = any(scelte);
          mod(o, 1.05, "Nuovo materiale", 5);
          if (st.tech && st.tech[o]) st.tech[o].a = Math.round((st.tech[o].a + 1.5) * 1000) / 1000;
          const text = `Nuovo materiale ${this.prep("in", this.name(o))}: i laboratori scoprono ${m.it}`;
          ev.push({ type: "scoperta", o, ids: [], text, minor: !grande(o) });
          if (grande(o)) this.chron(o, text, "scoperta");
        }
      } else if (y < 0.09 && this.tecPunti) {
        // tecnologia del 2107: solo le 5 potenze più avanzate (ricerca ≥ 30). Prima era "chi ha la fusione o il calcolo
        // quantistico", ma nelle simulazioni nessuno arriva alla fusione (soglia 62, massimo ~43 a fine partita)
        const top = imperi.filter((q) => this.tecPunti(q) >= 30).sort((a, b) => this.tecPunti(b) - this.tecPunti(a)).slice(0, 5);
        const ok = top.filter((q) => FUTURO.some((t) => !this.futHa(q, t.k)));
        if (ok.length) {
          const o = any(ok), t = any(FUTURO.filter((f) => !this.futHa(o, f.k)));
          st.fut = st.fut || {};
          (st.fut[o] = st.fut[o] || []).push(t.k);
          if (t.k === "ia" && this.pol) this.pol(o).stab = Math.min(100, this.pol(o).stab + 10);
          const text = `${t.it} ${this.prep("in", this.name(o))}: ${t.fr}`;
          ev.push({ type: "scienza", o, ids: [], text, minor: false, fut: t.k });
          this.chron(o, text, "scienza");
        }
      }
    },
  });
})();
