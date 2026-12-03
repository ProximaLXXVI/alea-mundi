// Istituzioni permanenti del Live. Lo stato viene riprodotto sul sito con le patch dell'episodio.
(function () {
  const G = window.GD.game, META = window.GEO_DATA.meta, P = window.GD_POLITICA;
  const cont = (id) => {
    const m = META[id];
    if (!m) return null;
    if (P.CONT[m.cont]) return m.cont;
    if (/ Africa$/.test(m.sub)) return "Africa";
    if (/ Asia$/.test(m.sub)) return "Asia";
    return "Oceania";
  };
  const amer = (c) => c === "North America" || c === "South America";
  const titoli = {
    "Europe|North America": ["Euro-Americano", "Euro-Americana"],
    "Europe|South America": ["Euro-Americano", "Euro-Americana"],
    "Asia|Europe": ["Eurasiatico", "Eurasiatica"],
    "Africa|Europe": ["Euro-Africano", "Euro-Africana"],
    "Africa|Asia": ["Afro-Asiatico", "Afro-Asiatica"],
    "Africa|Oceania": ["Afro-Oceaniano", "Afro-Oceaniana"],
    "Asia|North America": ["Asiatico-Americano", "Asiatico-Americana"],
    "Asia|South America": ["Asiatico-Americano", "Asiatico-Americana"],
    "Asia|Oceania": ["Asiatico-Oceaniano", "Asiatico-Oceaniana"],
    "Europe|Oceania": ["Euro-Oceaniano", "Euro-Oceaniana"],
    "North America|Oceania": ["Americano-Oceaniano", "Americano-Oceaniana"],
    "Oceania|South America": ["Americano-Oceaniano", "Americano-Oceaniana"],
    "North America|South America": ["Panamericano", "Panamericana"],
  };
  function estensione(ids) {
    const terre = {};
    for (const id of ids) (terre[cont(id)] ||= []).push(id);
    const aree = Object.keys(terre).sort((a, b) => terre[b].length - terre[a].length || a.localeCompare(b));
    if (aree.length < 2) return null;
    const [a, b] = aree;
    const primi = [a, b], subs = new Set(primi.flatMap((c) => terre[c].map((id) => META[id].sub)));
    if (primi.some(amer) && primi.some((c) => c === "Europe" || c === "Africa")) return ["Atlantico", "Atlantica", "dell'Atlantico"];
    if (primi.includes("Asia") && subs.has("Eastern Asia") && (primi.some(amer) || primi.includes("Oceania"))) return ["Pacifico", "Pacifica", "del Pacifico"];
    if (primi.includes("Asia") && subs.has("Southern Asia") && (subs.has("Eastern Africa") || primi.includes("Oceania"))) return ["Indiano", "Indiana", "dell'Oceano Indiano"];
    if (primi.includes("Africa") && subs.has("Eastern Africa") && primi.includes("Oceania")) return ["Indiano", "Indiana", "dell'Oceano Indiano"];
    const coppia = titoli[primi.sort().join("|")];
    return coppia ? [...coppia, null] : ["dei Due Continenti", "dei Due Continenti", null];
  }
  const famigliaTitoli = (g) => "HZS".includes(g) ? "fut" : P.govInfo(g).fam;
  // Classifica i porti del gioco, tenendo distinti i bacini chiusi e le coste dei territori su due oceani.
  const soloPacificoAmeriche = new Set("ALA CAL SLV NIC ECU PER CHL".split(" "));
  const atlanticoOltremare = new Set("SPM BMU MTQ GLP GUF VIR VGB CYM TCA SXM MAF FLK SHN".split(" "));
  // Sedi per cui l'aeroporto principale del gioco è in un'altra città.
  const sedi = {
    AUS: [149.13, -35.28], BRA: [-47.92, -15.87], CAN: [-75.70, 45.42], NGA: [7.49, 9.06],
    PAK: [73.05, 33.69], TZA: [35.75, -6.16], USA: [-77.04, 38.91], ZAF: [28.19, -25.75],
  };
  function bacino(id, [lon, lat]) {
    const c = cont(id);
    if (amer(c)) {
      if (id === "QUE") return lon > -68 ? "Atlantico" : null; // esclude i porti fluviali del San Lorenzo
      if (id === "COL") return lat < 7 ? "Pacifico" : "Atlantico";
      if (id === "PAN") return lat < 9.1 ? "Pacifico" : "Atlantico";
      if (id === "CRI") return lon < -84 ? "Pacifico" : "Atlantico";
      if (id === "GTM") return lat < 14.5 ? "Pacifico" : "Atlantico";
      if (id === "MEX") return lon < -100 ? "Pacifico" : "Atlantico";
      return soloPacificoAmeriche.has(id) || lon < -110 ? "Pacifico" : "Atlantico";
    }
    if (atlanticoOltremare.has(id) || c === "Europe" && lon >= -55 && lon < 12 && (lat > 46 || lon < -5.6)) return "Atlantico";
    if (c === "Africa") {
      if (lon < -5.5 || lat < 20 && lon < 20) return "Atlantico";
      if (lat < 13 && lon > 25) return "Indiano";
    }
    if (c === "Oceania") {
      if (id === "WAU" || id === "AUS" && lon < 142) return "Indiano";
      return "Pacifico";
    }
    if (id === "PYF" || c === "Asia" && lon > 104 && lat < 62 || id === "RUS" && lon > 125) return "Pacifico";
    if (c === "Asia" && (lon >= 60 && lon < 102 && lat < 26 || ["OMN", "YEM"].includes(id) && lat < 25)) return "Indiano";
    return null;
  }
  function affaccio(ids, cap, oceano) {
    const aeroporti = window.GD_AEROPORTI?.[cap];
    const sede = sedi[cap] || (Array.isArray(aeroporti?.[0]) ? aeroporti[0] : aeroporti) || window.GD_CENTRI?.[cap];
    if (!sede) return false;
    const posseduti = new Set(ids);
    const integrato = (id) => posseduti.has(META[id].parent) ? META[id].parent : id;
    const territori = new Set(ids.map(integrato)), litorali = new Set();
    let capitaleVicina = false;
    for (const id of ids) {
      const porti = (window.GD_PORTI?.[id] || []).filter((porto) => bacino(id, porto) === oceano);
      if (!porti.length) continue;
      litorali.add(integrato(id));
      if (porti.some((porto) => distanzaCoordinate(sede, porto) <= 350)) capitaleVicina = true;
    }
    return capitaleVicina && litorali.size >= Math.max(3, Math.ceil(territori.size / 4));
  }
  G.titoloEsteso = function (ids, gov, cap) {
    const area = estensione(ids);
    if (!area) return null;
    const [m, f, mare] = area, fam = famigliaTitoli(gov);
    if (gov === "S" || fam === "dem" && mare) {
      if (mare && affaccio(ids, cap, m)) return gov === "S" ? "Compagnia " + mare : "Commonwealth " + m;
      const sub = META[cap]?.sub;
      const luogo = sub === "Southern Europe" ? "dell'Europa Meridionale"
        : META[cap] ? P.SUB[sub] || P.CONT[cont(cap)] || this.identityPlace(cap) : f;
      return (gov === "S" ? "Compagnia " : "Comunità ") + luogo;
    }
    if (fam === "fut") return gov === "Z" ? "Rete " + f : "Direttorato " + m;
    if (fam === "mon") return "Impero " + m;
    if (fam === "aut") return "Stato Imperiale " + m;
    if (fam === "dem") return "Comunità " + f;
    return "Dominio " + m;
  };

  const rad = Math.PI / 180;
  function distanza(a, b) {
    const x = window.GD_CENTRI?.[a], y = window.GD_CENTRI?.[b];
    return x && y ? distanzaCoordinate(x, y) : 0;
  }
  function distanzaCoordinate(x, y) {
    const d = Math.sin((x[1] - y[1]) * rad / 2) ** 2 + Math.cos(x[1] * rad) * Math.cos(y[1] * rad) * Math.sin((x[0] - y[0]) * rad / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, d)));
  }
  const pop = (id) => META[id].pop || 0;
  const principale = (ids) => ids.reduce((a, b) => pop(b) > pop(a) ? b : a);
  const rischio = (a) => a >= 80 ? "alto" : a >= 55 ? "medio" : "basso";
  const plurale = (d) => d.nome.startsWith("Territori ");
  G.dominiDi = function (o, ids = this.ownedBy(o), cap = this.home(o)) {
    if (!cap || ids.length < 2 || !this.settings.imperiLive) return [];
    const vicini = this.connected(o, cap), continente = cont(cap), gruppi = {};
    for (const id of ids) {
      const area = cont(id);
      if (area !== continente && !vicini.has(id)) (gruppi[area] ||= []).push(id);
    }
    const gov = this.gov(o), fam = famigliaTitoli(gov);
    const forma = fam === "mon" ? "Vicereame" : fam === "fut" ? "Territori" : "Dominio";
    return Object.entries(gruppi).map(([area, membri]) => {
      const sede = principale(membri);
      return { area, ids: membri, cap: sede, nome: forma + " " + P.CONT[area], km: distanza(cap, sede), pop: membri.reduce((tot, id) => tot + pop(id), 0) };
    });
  };
  G.sovraestensione = function (o, ids) {
    if (!this.settings.imperiLive) return 0;
    const d = this.state.domini?.[o] || [];
    const aree = new Set(ids.map(cont)).size;
    return Math.min(20, d.reduce((s, x) => s + Math.min(5, 1 + x.ids.length / 4), 0) + Math.max(0, aree - 1) * 2);
  };
  G.forzaLontana = function () {
    const out = {};
    if (!this.settings.imperiLive) return out;
    for (const [o, domini] of Object.entries(this.state.domini || {})) {
      const cap = this.home(o);
      for (const d of domini) for (const id of d.ids) {
        if (this.state.owner[id] === o) out[id] = { o, m: +(1 - Math.min(0.13, 0.035 + distanza(cap, id) / 160000 + domini.length * 0.01)).toFixed(3) };
      }
    }
    return out;
  };
  G.frontiIndipendenza = function () {
    const st = this.state, fronti = [];
    for (const [k, rel] of Object.entries(st.dip || {})) {
      if (rel.t !== "war" || !(rel.indipendenza >= st.round) || !rel.exImpero) continue;
      const a = rel.exImpero, d = k.split("|").find((o) => o !== a);
      const origine = this.ownedBy(a), meta = this.ownedBy(d);
      if (!origine.length || !meta.length || origine.some((id) => [...(this.adj[id] || [])].some((x) => st.owner[x] === d))) continue;
      const costa = this.coastal();
      let migliore = Infinity, coppia;
      for (const ta of origine.filter((id) => costa.has(id))) for (const td of meta.filter((id) => costa.has(id))) {
        const km = distanza(ta, td);
        if (km < migliore) { migliore = km; coppia = { a, d, ta, td }; }
      }
      if (coppia) fronti.push(coppia);
    }
    return fronti;
  };

  function evento(type, o, ids, text, from) { return { type, o, ids, text, from, minor: false }; }
  const colori = ["#54d4ee", "#ffc360", "#c5a5ff", "#76dfa8", "#ff8e9f", "#a9cb6b", "#f3a5db", "#a7bfff"];
  function nomeBlocco(G, membri, ids) {
    if (membri.every((o) => ["ar", "mg"].includes(P.CULT[G.founder(o)]))) return "Lega Araba";
    const area = estensione(ids);
    if (area?.[0] === "Atlantico") return "Lega Atlantica";
    if (area?.[0] === "Pacifico") return "Patto del Pacifico";
    if (area?.[0] === "Indiano") return "Patto dell'Oceano Indiano";
    if (area?.[0] === "Eurasiatico") return "Unione Eurasiatica";
    const massa = new Map();
    for (const id of ids) massa.set(cont(id), (massa.get(cont(id)) || 0) + 1);
    const [primo] = [...massa].sort((a, b) => b[1] - a[1])[0];
    return "Lega " + P.CONT[primo];
  }
  G.bloccoDi = function (o) { return (this.state.blocchi || []).find((b) => b.membri.includes(o)); };
  function fondaBlocco(G, membri, agg, ev) {
    const st = G.state, blocchi = (st.blocchi ||= []);
    const capo = membri.slice().sort((a, b) => agg[b].length - agg[a].length || a.localeCompare(b))[0];
    const ids = membri.flatMap((o) => agg[o]), base = nomeBlocco(G, membri, ids);
    const nome = blocchi.some((b) => b.nome === base) ? base + " · " + G.name(capo) : base;
    const colore = colori.find((c) => !blocchi.some((b) => b.colore === c)) || colori[blocchi.length % colori.length];
    const b = { nome, capo, membri, colore, fam: P.govInfo(G.gov(capo)).fam };
    blocchi.push(b);
    ev.push(evento("blocco", capo, ids, `Nasce ${nome}: ${G.name(capo)} guida il patto di difesa`));
    return b;
  }
  function separa(G, o, d, motivo, ev) {
    const st = G.state, ids = d.ids.filter((id) => st.owner[id] === o);
    if (!ids.length) return;
    const cap = principale(ids);
    const associato = motivo === "autonomia" && P.govInfo(G.gov(o)).dem === 1;
    const gov = associato ? (ids.length >= 5 ? "F" : "R") : motivo === "crollo" ? "R" : "Y";
    const base = (gov === "Y" ? "Direttorato indipendente " : gov === "F" ? "Federazione autonoma " : "Repubblica indipendente ") + P.CONT[d.area];
    const nome = G.uniqueTitle(base, cap, new Set(G.owners().map((x) => G.name(x))), o + "|" + d.area, gov);
    const n = G.newNation("dominio", nome, null, cap);
    st.nations[n].gov = gov;
    for (const id of ids) { st.owner[id] = n; (st.since ||= {})[id] = st.round; }
    const ex = G.name(o);
    if (associato) {
      (st.associati ||= {})[n] = o;
      G.setRel(o, n, { t: "ally" });
      const blocco = G.bloccoDi(o);
      if (blocco) blocco.membri.push(n);
      else fondaBlocco(G, [o, n], { [o]: G.ownedBy(o), [n]: ids }, ev);
      ev.push(evento("associato", n, ids, `Nasce ${nome}: ${d.nome} ${plurale(d) ? "diventano" : "diventa"} stato associato ${G.prep("di", ex)}`, o));
    } else if (motivo === "autonomia") {
      G.setRel(o, n, { t: "war", n: 0, s: {}, indipendenza: st.round + 24, exImpero: o });
      G.cambiaOstilita(o, n, 100);
      ev.push(evento("indipendenza", n, ids, `Nasce ${nome}: ${d.nome} ${plurale(d) ? "si staccano" : "si stacca"} da ${ex}. Guerra d'indipendenza`, o));
    } else {
      ev.push(evento("indipendenza", n, ids, `Nasce ${nome}: ${d.nome} ${plurale(d) ? "si staccano" : "si stacca"} al crollo ${G.prep("di", ex)}`, o));
    }
  }
  G.crolloDomini = function (o, domini) {
    const ev = [];
    for (const d of domini) separa(this, o, d, "crollo", ev);
    return ev;
  };
  G.aggiornaDomini = function (ev, agg) {
    const st = this.state, prima = st.domini || {};
    st.domini = {};
    for (const [o, ids] of Object.entries(agg)) {
      const attuali = this.dominiDi(o, ids);
      if (!attuali.length) continue;
      const p = this.pol(o), leader = st.lead?.[o]?.c, risultati = st.stats[o] || {};
      const vittorie = risultati.w || 0, sconfitte = risultati.l || 0;
      const forza = ({ conq: 0.45, prud: 0.35, para: -0.25, paci: -0.15 })[leader] || 0;
      for (const d of attuali) {
        const vecchio = prima[o]?.find((x) => x.area === d.area && x.ids.some((id) => d.ids.includes(id)));
        const scarto = (d.ids.length === 1 && d.pop < 2e6 ? -1.35 : 0.25) + Math.min(1.1, d.km / 10000) + Math.min(1.75, d.pop / 120e6) + Math.min(1, d.ids.length / 9)
          + (50 - p.stab) / 40 - forza + 2.4 * (sconfitte - (vecchio?.sconfitte ?? sconfitte)) - 2 * (vittorie - (vecchio?.vittorie ?? vittorie));
        const autonomia = Math.max(0, Math.min(100, (vecchio?.autonomia || 0) + scarto));
        if (autonomia >= 100) { separa(this, o, d, "autonomia", ev); continue; }
        const richiesta = (vecchio?.richiesta && autonomia >= 55) || autonomia >= 80;
        if (richiesta && !vecchio?.richiesta) ev.push(evento("autonomia", o, d.ids, `${d.nome} ${plurale(d) ? "chiedono" : "chiede"} l'autonomia a ${this.name(o)}`));
        (st.domini[o] ||= []).push({ ...d, autonomia, rischio: rischio(autonomia), vittorie, sconfitte, richiesta });
      }
    }
  };
  G.aggiornaBlocchi = function (ev, agg, forma = true) {
    const st = this.state, fam = (o) => P.govInfo(this.gov(o)).fam;
    const associati = st.associati || {};
    for (const [a, o] of Object.entries(associati)) if (!agg[a] || !agg[o] || this.atWar(a, o)) delete associati[a];
    const blocchi = (st.blocchi ||= []);
    const sciolti = new Set();
    const guerra = (membri) => membri.some((o, i) => membri.slice(i + 1).some((x) => this.atWar(o, x)));
    for (const b of [...blocchi]) {
      const vivi = b.membri.filter((o) => agg[o]);
      const incompatibile = vivi.some((o) => fam(o) !== b.fam && !vivi.includes(associati[o]));
      if (!agg[b.capo] || vivi.length < 2 || incompatibile || guerra(vivi)) {
        blocchi.splice(blocchi.indexOf(b), 1);
        for (const o of vivi) sciolti.add(o);
        ev.push(evento("blocco", vivi[0] || b.capo, vivi.flatMap((o) => agg[o]), `Si scioglie ${b.nome}`));
      } else {
        b.membri = vivi;
        b.capo = vivi.slice().sort((a, x) => agg[x].length - agg[a].length || a.localeCompare(x))[0];
      }
    }
    if (!forma) return;
    const candidati = [];
    for (const [k, rel] of Object.entries(st.dip || {})) {
      const [a, b] = k.split("|");
      if (!agg[a] || !agg[b] || this.rel(a, b)?.t !== "ally") continue;
      if (sciolti.has(a) || sciolti.has(b)) continue;
      const protettore = associati[a] === b ? b : associati[b] === a ? a : null;
      if ((protettore && P.govInfo(this.gov(protettore)).dem === 1) || (fam(a) === fam(b) && (st.round - rel.since >= 30 || rel.rinnovi >= 3))) candidati.push([a, b]);
    }
    for (const [a, b] of candidati) {
      const x = this.bloccoDi(a), y = this.bloccoDi(b);
      if (!x && !y) { fondaBlocco(this, [a, b], agg, ev); continue; }
      if (x === y || (x && y)) continue;
      const blocco = x || y, nuovo = x ? b : a;
      if ((fam(nuovo) === blocco.fam || blocco.membri.includes(associati[nuovo])) && !guerra([...blocco.membri, nuovo])) {
        blocco.membri.push(nuovo);
        if (agg[nuovo].length > agg[blocco.capo].length) blocco.capo = nuovo;
      }
    }
  };
  // Le federazioni regionali condividono la struttura e le regole di uscita delle altre unioni.
  G.unioneRegionaleLive = function (ev, used, agg) {
    if (Math.random() >= 0.42) return;
    const st = this.state, fam = (o) => P.govInfo(this.gov(o)).fam;
    const disponibili = new Set(Object.keys(agg).filter((o) => !used.has(o) && !st.associati?.[o]));
    const max = Math.min(42, Math.floor(Object.keys(st.owner).length * 0.16));
    const gruppi = [];
    for (const o of disponibili) {
      if (agg[o].length >= max || (st.pol?.[o]?.stab ?? 50) < 38) continue;
      const area = META[this.home(o)].sub, cultura = P.CULT[this.founder(o)], blocco = this.bloccoDi(o);
      const membri = [o], candidati = new Set([o]);
      let n = agg[o].length;
      for (let i = 0; i < membri.length; i++) {
        for (const x of this.neighbors(membri[i], agg)) {
          if (candidati.has(x)) continue;
          candidati.add(x);
          if (!disponibili.has(x) || fam(x) !== fam(o) || n + agg[x].length > max) continue;
          if (!this.compat(this.ideo(o), this.ideo(x)) || membri.some((m) => this.atWar(m, x))) continue;
          if (META[this.home(x)].sub !== area && (!cultura || P.CULT[this.founder(x)] !== cultura)) continue;
          const altro = this.bloccoDi(x);
          if (altro && altro !== blocco) continue;
          membri.push(x);
          n += agg[x].length;
        }
      }
      if (membri.length >= 3 || (membri.length === 2 && n >= 9)) gruppi.push({ membri, n });
    }
    if (!gruppi.length) return;
    gruppi.sort((a, b) => b.n - a.n);
    const { membri } = gruppi[Math.floor(Math.random() * Math.min(4, gruppi.length))];
    membri.sort((a, b) => agg[b].length - agg[a].length || this.totals(b).pop - this.totals(a).pop);
    ev.push(this.applicaFederazione(this.descriviFederazione(membri, agg, this.ideo(membri[0])), agg, used));
    return true;
  };
})();
