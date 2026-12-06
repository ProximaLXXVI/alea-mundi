// TG di Alea Mundi (Andrea 23/11: "vorremmo implementare un vero e proprio TG"). Edizione in stile telegiornale:
// sigla, il conduttore in studio (illustrazioni generate con Codex, build/capitali-ai.py: tg-0, tg-1), i servizi sulle
// notizie più importanti degli ultimi turni (cronaca del mondo, G.state.chron) con la città in finestra com'è adesso
// (GD_CAPITALI.foto: regime, guerra, missili…), l'esclusiva sulla fuga di notizie se c'è un volo presidenziale
// (GD_MILITARI.voli), cronaca generale (scienza, medicina, meteo, economia, cultura, sport), sottopancia, notizie che
// scorrono, "in diretta". La voce è quella del dispositivo (la più naturale disponibile, del genere del conduttore) e si
// può spegnere. Pulsante "TG" sopra le ultime notizie.
(function () {
  "use strict";
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en", L = (it, en) => (EN ? en : it);
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const SITO = () => window.GD_SITO;
  const T = (s, e) => { const x = SITO(); return x && x.T ? x.T(s, e) : s; };
  const nomeO = (o) => { const n = G.name(o); return EN && window.GD_EN ? window.GD_EN.t(n) || n : n; };
  const nomeT = (id) => { const n = G.origName ? G.origName(id) : id; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
  const MESI = EN ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] : ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  // categorie del sottopancia (stesse parole della cronaca del sito)
  const CAT = {
    attentato: L("ATTENTATO", "ASSASSINATION"), leak: L("ESCLUSIVA · FUGA DI NOTIZIE", "EXCLUSIVE · LEAK"), nucleare: L("ATTACCO NUCLEARE", "NUCLEAR STRIKE"), attacco: L("MISSILI", "MISSILES"),
    war: L("GUERRA", "WAR"), elim: L("CADE UN IMPERO", "AN EMPIRE FALLS"), fall: L("COLLASSO", "COLLAPSE"), coup: L("COLPO DI STATO", "COUP"), civil: L("GUERRA CIVILE", "CIVIL WAR"),
    peace: L("PACE", "PEACE"), truce: L("ARMISTIZIO", "ARMISTICE"), ally: L("DIPLOMAZIA", "DIPLOMACY"), coal: L("COALIZIONE", "COALITION"), epidemia: L("EPIDEMIA", "EPIDEMIC"),
    rise: L("NUOVO STATO", "NEW STATE"), secession: L("INDIPENDENZA", "INDEPENDENCE"), election: L("ELEZIONI", "ELECTIONS"), leader: L("AL POTERE", "IN POWER"), crisis: L("CALAMITÀ", "DISASTER"), crisi: L("CRISI", "CRISIS"),
    plan: L("PIANO DI CONQUISTA", "CONQUEST PLAN"), rival: L("RIVALITÀ", "RIVALRY"), trade: L("ECONOMIA", "ECONOMY"), embargo: L("EMBARGO", "EMBARGO"), blockade: L("BLOCCO NAVALE", "NAVAL BLOCKADE"),
    scienza: L("SCIENZA", "SCIENCE"), spazio: L("SPAZIO", "SPACE"), medicina: L("MEDICINA", "MEDICINE"), salute: L("SALUTE", "HEALTH"), meteo: L("METEO", "WEATHER"), economia: L("ECONOMIA", "ECONOMY"),
    stretto: L("STRETTI · ECONOMIA", "STRAITS · ECONOMY"), prezzo: L("MERCATI", "MARKETS"), scoperta: L("SCOPERTE", "DISCOVERIES"), cultura: L("CULTURA", "CULTURE"), sport: L("SPORT", "SPORT"), ambiente: L("AMBIENTE", "ENVIRONMENT"), archeo: L("SCOPERTE", "DISCOVERIES"),
  };
  // notizie generiche della UI zero (k "crisis" = qualunque evento): la categoria la dà la foto, non "CALAMITÀ" (Andrea 06/12)
  const CAT_FOTO = { unione: L("POLITICA", "POLITICS"), alleanza: CAT.ally, rottura: L("DIPLOMAZIA", "DIPLOMACY"), guerra: CAT.war, caduta: CAT.fall, proteste: L("PROTESTE", "PROTESTS"),
    terremoto: L("TERREMOTO", "EARTHQUAKE"), uragano: CAT.meteo, petrolio: CAT.scoperta, archeologia: L("ARCHEOLOGIA", "ARCHAEOLOGY"), centrale: CAT.scienza, aeroporto: CAT.economia };
  const catDi = (n) => (n.k === "crisis" && n.foto ? CAT_FOTO[n.foto] || CAT[n.foto] : null) || CAT[n.k] || L("DAL MONDO", "WORLD");
  const PESO = { stretto: 6, prezzo: 4, attentato: 10, leak: 9, nucleare: 9, elim: 8, coup: 7, civil: 7, war: 6, attacco: 6, fall: 6, rise: 5, peace: 5, epidemia: 5, coal: 5, truce: 4, ally: 4, secession: 4, election: 3, leader: 3, crisis: 3, crisi: 4, plan: 3 };

  // ---------- cronaca generale (Andrea 23/11: "notizie più realistiche, anche scoperte mondiali, malattie o altro,
  // cronaca generale oltre alla guerra") ----------
  // Dal mondo vero del gioco quando c'è: tecnologie dei paesi (GD_TECH), epidemie in corso, cicloni che deviano le rotte
  // (GD_ROTTE.pericoli), commercio, feste, Olimpiadi e Mondiali (GD_SIMBOLI). Il resto (medicina, archeologia, ambiente,
  // sport) è inventato ma uguale per tutti nello stesso turno (numeri casuali col turno come seme).
  function rngDi(seme) { let x = (seme * 2654435761) >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
  const TECNO = {
    radio: L("inaugura una nuova rete radio che copre tutto il paese", "launches a new radio network covering the whole country"),
    aereo: L("apre il nuovo aeroporto internazionale della capitale", "opens the capital's new international airport"),
    satelliti: L("mette in orbita un nuovo satellite per le comunicazioni", "puts a new communications satellite into orbit"),
    nucleare: L("accende una centrale nucleare di nuova generazione", "switches on a new-generation nuclear power plant"),
    internet: L("porta la banda ultralarga in ogni città", "brings ultra-fast broadband to every city"),
    gps: L("completa il suo sistema di navigazione satellitare", "completes its satellite navigation system"),
    stazione: L("manda un nuovo equipaggio sulla sua stazione orbitale", "sends a new crew to its orbital station"),
    luna: L("fa atterrare astronauti sulla Luna", "lands astronauts on the Moon"),
    fusione: L("collega alla rete il primo reattore a fusione", "connects its first fusion reactor to the grid"),
  };
  const PLUR = { inaugura: "inaugurano", apre: "aprono", mette: "mettono", accende: "accendono", porta: "portano", completa: "completano", manda: "mandano", fa: "fanno", collega: "collegano" };
  const MALATTIE = EN ? ["malaria", "tuberculosis", "Alzheimer's disease", "dengue fever", "a rare childhood cancer", "cystic fibrosis", "HIV", "yellow fever", "drug-resistant flu"] : ["la malaria", "la tubercolosi", "l'Alzheimer", "la dengue", "un raro tumore infantile", "la fibrosi cistica", "l'HIV", "la febbre gialla", "l'influenza resistente ai farmaci"];
  const CURE = EN ? ["an experimental vaccine", "a gene therapy", "a new drug", "a one-dose cure"] : ["un vaccino sperimentale", "una terapia genica", "un nuovo farmaco", "una cura in una sola dose"];
  const ARCHEO = EN ? ["the ruins of an ancient city", "a royal tomb intact for three thousand years", "a sunken ship full of treasures", "a lost library of manuscripts"] : ["le rovine di una città antica", "una tomba reale intatta da tremila anni", "una nave affondata piena di tesori", "una biblioteca perduta di manoscritti"];
  const AMB = EN ? ["record solar power output", "a new national park larger than a region", "the reopening of its rivers to fishing after the clean-up", "a reforestation plan with a billion trees"] : ["un record di energia solare prodotta", "un nuovo parco nazionale grande come una regione", "la riapertura dei fiumi alla pesca dopo la bonifica", "un piano da un miliardo di alberi"];
  const SPORT = EN ? ["the world football championship", "the world basketball cup", "the cycling world tour", "the sailing world cup", "the athletics world championship"] : ["il campionato mondiale di calcio a squadre", "la coppa del mondo di pallacanestro", "il giro del mondo in bicicletta", "la coppa del mondo di vela", "il mondiale di atletica"];
  function bacino(c) {
    const [lo, la] = c;
    if (la < 0) return L("un ciclone nell'oceano Indiano", "a cyclone in the Indian Ocean");
    if (lo > 100) return L("un tifone nel Pacifico occidentale", "a typhoon in the western Pacific");
    if (lo > 70) return L("un ciclone nel golfo del Bengala", "a cyclone in the Bay of Bengal");
    if (lo < -100) return L("un uragano nel Pacifico orientale", "a hurricane in the eastern Pacific");
    return L("un uragano nei Caraibi", "a hurricane in the Caribbean");
  }
  function cronacaGenerale() {
    const st = G.state; if (!st || !st.owner) return [];
    const r = st.round || 0, rnd = rngDi(r * 7919 + (st.season || 0) * 104729 + 17), pick = (a) => a[Math.floor(rnd() * a.length)];
    const imperi = [...new Set(Object.values(st.owner).filter((o) => o != null))];
    const grandi = imperi.map((o) => ({ o, n: G.ownedBy(o).length, pop: G.totals ? G.totals(o).pop : 0 })).sort((a, b) => b.pop - a.pop).slice(0, 25).map((x) => x.o);
    if (!grandi.length) return [];
    const out = [], TE = window.GD_TECH;
    // scienza e spazio: la tecnologia più avanzata di uno dei paesi più avanzati
    // se nel turno c'è una scoperta vera del motore (js/tecnica.js) la racconta la cronaca; qui niente doppioni
    if (TE && !(st.chron || []).some((c) => c.k === "scienza" && c.r >= r - 4)) {
      const av = grandi.map((o) => ({ o, l: TE.livello(o) })).sort((a, b) => b.l - a.l).slice(0, 6);
      const x = pick(av), fatte = TE.di(x.o).filter((t) => t.fatto && TECNO[t.k]), t = fatte[fatte.length - 1];
      if (t) out.push({ k: ["stazione", "luna", "satelliti", "gps"].includes(t.k) ? "spazio" : "scienza", foto: { radio: "radio", aereo: "aeroporto", satelliti: "satellite", nucleare: "centrale", internet: "internet", gps: "gps", stazione: "stazione", luna: "luna", fusione: "fusione" }[t.k], o: x.o, t: `${cap(SOG(x.o))} ${EN ? TECNO[t.k] : VB(x.o, TECNO[t.k], TECNO[t.k].replace(/^(\S+)/, (w) => PLUR[w] || w))}.` });
    }
    // salute: un'epidemia vera in corso, altrimenti una scoperta medica
    const malati = imperi.filter((o) => ((st.mods && st.mods[o]) || []).some((m) => m.until >= r && /epidemia/i.test(m.label || "")));
    if (malati.length) { const o = pick(malati); out.push({ k: "salute", o, t: L(`L'epidemia non si ferma: ${G.pa ? G.pa("in", G.name(o)) : "in " + G.name(o)} ospedali sotto pressione, controlli alle frontiere e voli ridotti.`, `The epidemic is not slowing down: hospitals under pressure in ${nomeO(o)}, border checks and fewer flights.`) }); }
    else { const o = TE ? grandi.slice().sort((a, b) => TE.livello(b) - TE.livello(a))[Math.floor(rnd() * 5)] : pick(grandi); out.push({ k: "medicina", o, t: L(`Svolta nella medicina: i ricercatori ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)} annunciano ${pick(CURE)} contro ${pick(MALATTIE)}.`, `Medical breakthrough: researchers in ${nomeO(o)} announce ${pick(CURE)} against ${pick(MALATTIE)}.`) }); }
    // meteo: i cicloni veri che deviano le rotte
    const tempeste = window.GD_ROTTE && window.GD_ROTTE.pericoli ? window.GD_ROTTE.pericoli().filter((h) => h.k === "tempesta") : [];
    if (tempeste.length) { const h = tempeste[0], n = tempeste.length; out.push({ k: "meteo", t: L(`Allerta meteo: ${h.nome ? `${h.tipo === "uragano" ? "l'uragano" : "il " + h.tipo} ${h.nome}` : bacino(h.c)} costringe navi e aerei a cambiare rotta${n > 1 ? `; ${n - 1 === 1 ? "un'altra tempesta" : `altre ${n - 1} tempeste`} sugli oceani` : ""}.`, `Weather alert: ${bacino(h.c)} forces ships and planes to change course${n > 1 ? `; ${n - 1} more storm${n > 2 ? "s" : ""} at sea` : ""}.`) }); }
    // economia: prima potenza commerciale e rotte interrotte
    if (G.tradeOf && st.eco && st.eco.r) {
      const top = grandi.map((o) => ({ o, v: G.tradeOf(o) })).sort((a, b) => b.v - a.v)[0];
      const chiuse = st.eco.r.filter((t) => G.routeState && G.routeState(t) !== "ok").length, su = rnd() < 0.55;
      if (top && top.v > 0) out.push({ k: "economia", o: top.o, t: L(`Mercati ${su ? "in rialzo" : "in calo"}: ${SOG(top.o)} ${VB(top.o, "resta", "restano")} la prima potenza commerciale del mondo${chiuse ? `, mentre ${chiuse} rotte sono ferme per guerre e tempeste` : ""}.`, `Markets ${su ? "up" : "down"}: ${nomeO(top.o)} remains the world's leading trading power${chiuse ? `, while ${chiuse} routes are halted by wars and storms` : ""}.`) });
    }
    // cultura e sport: feste, Olimpiadi, Mondiali veri; altrimenti una scoperta o un trofeo inventati
    const SI = window.GD_SIMBOLI && window.GD_SIMBOLI.stato ? window.GD_SIMBOLI.stato() : null;
    const festa = SI && SI.feste && SI.feste.find((f) => f.o != null);
    if (festa) out.push({ k: /olimp/i.test(festa.it) ? "sport" : "cultura", o: festa.o, t: L(`${festa.it}: festa grande ${G.pa ? G.pa("in", G.name(festa.o)) : "in " + G.name(festa.o)}, migliaia di persone in piazza.`, `${festa.en}: big celebrations in ${nomeO(festa.o)}, thousands in the streets.`) });
    else if (rnd() < 0.5) { const o = pick(grandi); out.push({ k: "archeo", o, t: L(`Scoperta ${G.pa ? G.pa("in", G.name(o)) : "in " + G.name(o)}: gli archeologi riportano alla luce ${pick(ARCHEO)}.`, `Discovery in ${nomeO(o)}: archaeologists unearth ${pick(ARCHEO)}.`) }); }
    else { const o = pick(grandi); out.push({ k: "sport", o, t: L(`Sport: ${SOG(o)} ${VB(o, "vince", "vincono")} ${pick(SPORT)}.`, `Sport: ${nomeO(o)} wins ${pick(SPORT)}.`) }); }
    if (rnd() < 0.6) { const o = pick(grandi); out.push({ k: "ambiente", o, t: L(`Ambiente: ${SOG(o)} ${VB(o, "annuncia", "annunciano")} ${pick(AMB)}.`, `Environment: ${nomeO(o)} announces ${pick(AMB)}.`) }); }
    return out;
  }
  const cap = (x) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
  // soggetto con l'articolo e il verbo accordato ("la Germania vince", "gli Stati Uniti vincono")
  const SOG = (o) => (EN ? nomeO(o) : G.sog ? G.sog(G.name(o)) : G.name(o));
  const VB = (o, s, p) => (!EN && G.plur && G.plur(G.name(o)) ? p : s);

  // ---------- notizie dell'edizione ----------
  function servizi() {
    const st = G.state; if (!st) return [];
    if (window.GD_TG_FONTE) { let gen = []; try { gen = cronacaGenerale(); } catch (e) { /* niente */ } return [...window.GD_TG_FONTE().slice(0, 6), ...gen.slice(0, 2)]; }
    const r = st.round || 0, out = [];
    // esclusiva: volo presidenziale trapelato, non ancora atterrato
    const ora = Date.now();
    for (const v of window.GD_MILITARI ? window.GD_MILITARI.voli() : []) {
      if (ora > new Date(v.arriva).getTime()) continue;
      const di = EN ? "of " + nomeO(v.o) : G.pa ? G.pa("di", G.name(v.o)) : "di " + G.name(v.o);
      const chi = v.capo ? `${v.capo}, ${L("presidente", "president")} ${di}` : L(`Il presidente ${di}`, `The president ${di}`);
      const quando = new Date(v.parte).getTime() > ora ? L("sta per decollare", "is about to take off") : L("è in volo", "is in the air");
      out.push({ k: "leak", o: v.o, id: v.da, t: L(`${chi} ${quando}: da ${nomeT(v.da)} a ${nomeT(v.a)}. La rotta è trapelata.`, `${chi} ${quando}: from ${nomeT(v.da)} to ${nomeT(v.a)}. The route has leaked.`) });
    }
    // Andrea 23/11: "troppo pessimo il TG: solo gli eventi più importanti (guerre, cadute di imperi solo quelli grandi e
    // che fanno scalpore) e anche eventi positivi". Una notizia di guerra/crisi entra solo se riguarda una grande potenza
    // (prime 12 per popolazione) o un impero che è stato grande (almeno 10 territori); al massimo 3 notizie dure, una
    // sola per paese, e in mezzo le buone notizie (pace, scoperte, scienza, cultura, sport).
    const imperi = [...new Set(Object.values(st.owner || {}).filter((o) => o != null))];
    const top = new Set(imperi.map((o) => ({ o, p: G.totals ? G.totals(o).pop : G.ownedBy(o).length })).sort((a, b) => b.p - a.p).slice(0, 12).map((x) => x.o));
    const picco = (o) => Math.max((st.peak && st.peak[o]) || 0, G.ownedBy ? G.ownedBy(o).length : 0);
    const grande = (c) => top.has(c.o) || picco(c.o) >= 10;
    const SEMPRE = new Set(["nucleare", "attentato", "stretto", "prezzo"]);
    const DURE = new Set(["nucleare", "attentato", "attacco", "war", "crisi", "elim", "fall", "coup", "civil", "epidemia", "stretto"]);
    const BUONE = new Set(["peace", "truce", "ally", "coal", "rise", "secession", "election", "reborn", "scoperta", "scienza"]);
    const ok = (c) => {
      if (c.k === "leak" || c.k === "nome" || c.k === "unrest") return false;
      if (SEMPRE.has(c.k)) return true;
      if (c.k === "elim") { const m = /fino a (\d+) territori/.exec(c.t || ""); return (m ? +m[1] : 0) >= 10; }
      if (DURE.has(c.k)) return grande(c);
      if (c.k === "scoperta" || c.k === "scienza") return true; // scoperte di giacimenti: buone notizie anche dai paesi piccoli
      if (BUONE.has(c.k)) return grande(c) && c.k !== "election";
      return (PESO[c.k] || 0) >= 4 && grande(c);
    };
    const chron = (st.chron || []).filter((c) => c.r >= r - 4 && ok(c));
    const ord = chron.map((c, i) => ({ c, p: (PESO[c.k] || 1) * 10 + c.r + i / 1000 })).sort((a, b) => b.p - a.p).map((x) => x.c);
    const visti = new Set(), dure = [], buone = [];
    for (const c of ord) {
      const chiave = c.k + "|" + c.o, simile = c.k + "|" + String(c.t || "").slice(0, 40);
      if (visti.has(chiave) || visti.has("o|" + c.o) || visti.has(simile)) continue;
      visti.add(simile);
      const n = { k: c.k, o: c.o, t: T(c.t, c), r: c.r };
      if (DURE.has(c.k)) { if (dure.length < 3) { dure.push(n); visti.add(chiave); visti.add("o|" + c.o); } }
      else if (buone.length < 2) { buone.push(n); visti.add(chiave); }
    }
    let gen = []; try { gen = cronacaGenerale(); } catch (e) { /* niente */ }
    const pos = [...buone, ...gen.filter((g) => g.k !== "salute" || !dure.some((d) => d.k === "epidemia"))];
    // apertura con la notizia più grossa, poi una buona e una dura alternate
    const mix = [];
    while (dure.length || pos.length) { if (dure.length) mix.push(dure.shift()); if (pos.length) mix.push(pos.shift()); if (pos.length && mix.length > 2) mix.push(pos.shift()); }
    out.push(...mix);
    return out.slice(0, 8);
  }
  function anno() { return 2025 + ((G.state && G.state.round) || 0); }
  function mese() { const x = SITO(); let m = null; try { m = x && x.mese ? x.mese() : null; } catch (e) { /* niente */ } return m == null ? new Date().getMonth() : m; }

  // ---------- voce (Andrea 23/11: "migliora la voce") ----------
  // Voce del dispositivo (sintesi vocale del browser): si aspetta l'elenco delle voci (su Chrome arriva dopo), si sceglie
  // la più naturale disponibile (Natural/Online/Neural/Enhanced/Premium/Google) della lingua giusta e, se c'è, dello
  // stesso genere del conduttore in studio; il testo si pulisce (simboli → parole) e si legge una frase alla volta (pause
  // naturali; niente blocchi delle frasi lunghe su Chrome). Velocità e tono da telegiornale.
  let voce = true;
  try { voce = localStorage.getItem("alea.tg.voce") !== "0"; } catch (e) { /* niente */ }
  const SS = window.speechSynthesis;
  let VOCI = [];
  function caricaVoci() { return new Promise((ok) => { if (!SS) return ok([]); const v = SS.getVoices(); if (v && v.length) return ok((VOCI = v)); const t = setTimeout(() => ok((VOCI = SS.getVoices() || [])), 1500); SS.addEventListener("voiceschanged", () => { clearTimeout(t); ok((VOCI = SS.getVoices() || [])); }, { once: true }); }); }
  const DONNE = /google italiano|google us english|google uk english female|elsa|isabella|federica|alice|paola|elisa|silvia|giulia|chiara|francesca|carla|bianca|serena|sonia|female|donna|libby|sonia|jenny|aria|emma|sara|samantha|karen|serena|moira|tessa/i;
  const UOMINI = /diego|luca|cosimo|giuseppe|calogero|benigno|giorgio|marco|rinaldi|\bmale|uomo|ryan|guy|davis|daniel|thomas|oliver|george|arthur|eric|andrew/i;
  let genere = "f";
  function sceltaVoce() {
    const lingua = EN ? "en" : "it";
    const punti = (v) => {
      const n = v.name || "", l = (v.lang || "").toLowerCase().replace("_", "-");
      if (!l.startsWith(lingua)) return -1;
      let p = 100;
      if (/natural|neural|online/i.test(n)) p += 60;
      if (/enhanced|premium|siri/i.test(n)) p += 45;
      if (/google/i.test(n)) p += 35;
      if (EN ? /en-gb/.test(l) : /it-it/.test(l)) p += 10;
      if (genere === "f" ? DONNE.test(n) : UOMINI.test(n)) p += 25;
      if (genere === "f" ? UOMINI.test(n) : DONNE.test(n)) p -= 15;
      if (/compact|eloquence|espeak|robot/i.test(n)) p -= 50;
      return p;
    };
    const prima = (g) => { const era = genere; genere = g; const v = VOCI.map((x) => [x, punti(x)]).filter((x) => x[1] >= 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null; genere = era; return v; };
    // Andrea 06/12 ("l'uomo è molto robotico"): sul dispositivo l'uomo solo se la voce è di buona qualità
    // e davvero maschile, altrimenti legge la voce femminile (di solito Google o Siri, già buona)
    voceGenere = genere;
    if (genere !== "m") return prima("f");
    const m = prima("m"), buona = m && /natural|neural|online|enhanced|premium|siri|google/i.test(m.name || "") && UOMINI.test(m.name || "");
    if (buona) return m;
    voceGenere = "f";
    return prima("f");
  }
  let voceGenere = "f"; // il genere della voce del dispositivo davvero scelta (per tono e velocità)
  function pulisci(t) {
    return String(t)
      .replace(/→/g, EN ? " to " : " verso ").replace(/[·•|]/g, ", ").replace(/−/g, EN ? "minus " : "meno ")
      .replace(/(\d+)\s*%/g, EN ? "$1 percent" : "$1 per cento").replace(/×\s*(\d)/g, EN ? "times $1" : "per $1")
      .replace(/\(([^)]*)\)/g, ", $1,").replace(/\s+,/g, ",").replace(/,\s*,/g, ",").replace(/\s{2,}/g, " ").trim();
  }
  function frasi(t) { return pulisci(pronuncia(t)).split(/(?<=[.!?;:])\s+/).map((x) => x.trim()).filter(Boolean); }
  let lettura = 0, tonoOra = ""; // negativo: più lento e grave · positivo: appena più vivace
  function parla(testo, fatto, mp3) {
    const ms = Math.max(4200, testo.length * 62), mia = ++lettura;
    if (aud) aud.pause();
    if (voce && mp3 && aud) {
      // voce neurale preparata dal server; se l'audio non parte, voce del dispositivo
      let finito = false; const fine = () => { if (finito || mia !== lettura) return; finito = true; clearTimeout(sic); setTimeout(fatto, 550); };
      const sic = setTimeout(fine, ms + 15000);
      aud.onended = fine;
      aud.onerror = () => { if (finito || mia !== lettura) return; finito = true; clearTimeout(sic); parla(testo, fatto); };
      aud.src = mp3; aud.currentTime = 0;
      const pr = aud.play(); if (pr && pr.catch) pr.catch(() => { if (finito || mia !== lettura) return; finito = true; clearTimeout(sic); parla(testo, fatto); });
      return sic;
    }
    if (!voce || !SS || !window.SpeechSynthesisUtterance || !testo) return setTimeout(fatto, testo ? ms : 2600);
    try {
      SS.cancel();
      const v = sceltaVoce(), pezzi = frasi(testo);
      let finito = false; const fine = () => { if (finito || mia !== lettura) return; finito = true; clearTimeout(sic); setTimeout(fatto, 650); };
      const sic = setTimeout(fine, ms + 8000); // se la voce non risponde
      pezzi.forEach((f, j) => {
        const u = new SpeechSynthesisUtterance(f);
        if (v) u.voice = v;
        u.lang = v ? v.lang : EN ? "en-GB" : "it-IT";
        const tr = tonoOra === "negativo" ? 0.93 : tonoOra === "positivo" ? 1.03 : 1, tp = tonoOra === "negativo" ? 0.95 : tonoOra === "positivo" ? 1.04 : 1;
        u.rate = (voceGenere === "f" ? 1.0 : 0.96) * tr; u.pitch = (voceGenere === "f" ? 1.02 : 0.92) * tp; u.volume = 1;
        if (j === pezzi.length - 1) { u.onend = fine; u.onerror = fine; }
        SS.speak(u);
      });
      return sic;
    } catch (e) { return setTimeout(fatto, ms); }
  }
  // sigla (Andrea 05/12: "più realistica"): stacco da telegiornale sintetizzato con Web Audio, circa 4 secondi.
  // Timpani, pulsazione da telescrivente, basso, accordi di ottoni (re minore, si bemolle, do) e accordo finale
  // di re maggiore con riverbero. Solo con la voce accesa.
  let siglaAC = null; // per fermare la sigla quando si chiude il TG
  function zittisci() { clearTimeout(timer); lettura++; if (SS) SS.cancel(); if (aud) aud.pause(); if (siglaAC && siglaAC.state !== "closed") siglaAC.close(); siglaAC = null; }
  // musica del TG (Andrea 05/12): intro al posto della sigla, sottofondo in loop sotto la voce, chiusura a fine edizione.
  // Se i file non si caricano resta la sigla sintetizzata qui sotto.
  const MUS = { intro: null, sotto: null, fine: null };
  let musOk = true;
  function musica(k) {
    if (!MUS[k]) {
      const a = new Audio("audio/tg-" + k + ".mp3"); a.preload = "auto";
      if (k === "sotto") { a.loop = true; a.volume = 0.22; }
      a.onerror = () => { musOk = false; };
      MUS[k] = a;
    }
    return MUS[k];
  }
  function fermaMusica() { for (const k in MUS) if (MUS[k]) MUS[k].pause(); }
  function sigla() {
    if (!voce) return;
    if (musOk) { const a = musica("intro"); try { a.currentTime = 0; } catch (e) { /* niente */ } const pr = a.play(); if (pr && pr.catch) pr.catch(() => { musOk = false; }); return; }
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)(), t0 = A.currentTime + 0.05; siglaAC = A;
      const out = A.createGain(); out.gain.value = 0.5; out.connect(A.destination);
      const len = Math.floor(A.sampleRate * 2.2), ir = A.createBuffer(2, len, A.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
      const rev = A.createConvolver(), wet = A.createGain(); rev.buffer = ir; wet.gain.value = 0.3; out.connect(rev); rev.connect(wet); wet.connect(A.destination);
      const ottone = (f, t, dur, vol) => {
        const g = A.createGain(), lp = A.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 1.2;
        lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(2800, t + 0.07); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.035); g.gain.setValueAtTime(vol * 0.8, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        for (const dt of [-8, 0, 8]) { const o = A.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + dur + 0.05); }
        lp.connect(g); g.connect(out);
      };
      const accordo = (t, note, dur, vol) => note.forEach((f) => ottone(f, t, dur, vol));
      const timpano = (t, f, vol) => {
        const o = A.createOscillator(), g = A.createGain();
        o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.3);
        const nb = A.createBuffer(1, Math.floor(A.sampleRate * 0.25), A.sampleRate), nd = nb.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / nd.length, 4);
        const n = A.createBufferSource(), lp = A.createBiquadFilter(), ng = A.createGain(); n.buffer = nb; lp.type = "lowpass"; lp.frequency.value = 900; ng.gain.value = vol * 0.35;
        n.connect(lp); lp.connect(ng); ng.connect(out); n.start(t);
      };
      const tic = (t, f) => { const o = A.createOscillator(), g = A.createGain(); o.type = "square"; o.frequency.value = f; g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.07); };
      const basso = (t, f) => { const o = A.createOscillator(), g = A.createGain(), lp = A.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 320; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.24); };
      const s = 0.125, ritmo = [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1];
      ritmo.forEach((x, b) => { if (x) tic(t0 + b * s, b % 4 === 0 ? 1760 : 1318.5); });
      [73.42, 73.42, 58.27, 58.27, 65.41, 65.41, 73.42, 73.42].forEach((f, k) => basso(t0 + k * 0.25, f));
      timpano(t0, 70, 0.9); accordo(t0, [146.83, 220, 293.66], 0.45, 0.06);
      timpano(t0 + 0.5, 62, 0.6); accordo(t0 + 0.5, [116.54, 233.08, 293.66], 0.45, 0.06);
      timpano(t0 + 1, 65, 0.6); accordo(t0 + 1, [130.81, 261.63, 329.63], 0.45, 0.06);
      [0.5, 0.6, 0.7, 0.8].forEach((v, k) => timpano(t0 + 1.5 + k * s, 58, v));
      timpano(t0 + 2, 73, 1); accordo(t0 + 2, [73.42, 146.83, 220, 293.66, 369.99, 440], 2.2, 0.065);
      setTimeout(() => { if (A.state !== "closed") A.close(); if (siglaAC === A) siglaAC = null; }, 5200);
    } catch (e) { /* niente */ }
  }

  // ---------- interfaccia ----------
  let ov = null, Q = {}, voci = [], i = 0, timer = 0, pausa = false;
  function costruisci() {
    ov = el("div", "tgov hidden"); ov.id = "tg"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", L("TG di Alea Mundi", "Alea Mundi News"));
    const tv = el("div", "tgtv");
    Q.studio = el("img", "tgstudio"); Q.studio.alt = "";
    Q.win = el("div", "tgwin"); Q.cv = el("canvas"); Q.cv.width = 640; Q.cv.height = 360; Q.dove = el("div", "tgdove"); Q.win.append(Q.cv, Q.dove);
    // marchio del TG nello stile del logo di Alea Mundi (Andrea 06/12): Cinzel, Alea argento, Mundi oro, TG in oro
    const marchio = () => { const n = el("span", "tgnome"); n.append(el("span", "logo-w", "Alea"), " ", el("span", "logo-m", "Mundi")); return n; };
    const logo = el("div", "tglogo"); logo.append(el("b", null, L("TG", "NEWS")), marchio()); Q.ed = el("small"); logo.append(Q.ed);
    const live = el("div", "tglive"); live.append(el("i"), document.createTextNode(L("IN DIRETTA", "LIVE")));
    Q.low = el("div", "tglow"); Q.cat = el("div", "tgcat"); Q.tit = el("div", "tgtit"); Q.low.append(Q.cat, Q.tit);
    Q.tick = el("div", "tgtick"); Q.tickIn = el("div", "tgtickin"); Q.ora = el("i", "tgora"); Q.tick.append(Q.ora, el("b", null, L("ULTIM'ORA", "BREAKING")), Q.tickIn);
    const orologio = () => { const d = new Date(); Q.ora.textContent = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    orologio(); setInterval(orologio, 10000);
    Q.dots = el("div", "tgdots");
    Q.sig = el("div", "tgsigla"); Q.sig.append(el("b", null, L("TG", "NEWS")), marchio());
    // video di apertura (Andrea 06/12: generato con Veo, senza scritte; la scritta vera la mettiamo noi sopra)
    Q.vid = el("video", "tgsigvid"); Q.vid.muted = true; Q.vid.playsInline = true; Q.vid.preload = "none";
    Q.vid.setAttribute("muted", ""); Q.vid.setAttribute("playsinline", ""); Q.vid.setAttribute("aria-hidden", "true");
    Q.vid.onerror = () => Q.sig.classList.remove("convideo");
    Q.sigData = el("small", "tgsigdata");
    Q.sig.prepend(Q.vid); Q.sig.append(Q.sigData);
    tv.append(Q.studio, Q.win, logo, live, Q.low, Q.tick, Q.dots, Q.sig);
    const ctl = el("div", "tgctl");
    const bt = (ico, lab, fn) => { const b = el("button"); b.type = "button"; b.append(ICO(ico)); b.setAttribute("aria-label", lab); b.title = lab; b.onclick = fn; ctl.append(b); return b; };
    bt("avanti", L("Notizia precedente", "Previous story"), () => vai(i - 1)).classList.add("indietro");
    Q.bp = bt("pausa", L("Pausa", "Pause"), () => { pausa = !pausa; Q.bp.replaceChildren(ICO(pausa ? "play" : "pausa")); if (pausa) { clearTimeout(timer); lettura++; if (SS) SS.cancel(); if (aud) aud.pause(); fermaMusica(); } else vai(i); });
    bt("avanti", L("Notizia successiva", "Next story"), () => vai(i + 1));
    Q.bv = bt(voce ? "megafono" : "chiudi", L("Voce", "Voice"), () => { voce = !voce; try { localStorage.setItem("alea.tg.voce", voce ? "1" : "0"); } catch (e) { /* niente */ } Q.bv.replaceChildren(ICO(voce ? "megafono" : "chiudi")); Q.bv.classList.toggle("spento", !voce); if (!voce) { if (SS) SS.cancel(); if (aud) aud.pause(); fermaMusica(); } });
    Q.bv.classList.toggle("spento", !voce);
    bt("chiudi", L("Chiudi il TG", "Close the news"), chiudi).classList.add("x");
    ov.append(tv, ctl);
    ov.addEventListener("click", (e) => { if (e.target === ov) chiudi(); });
    document.addEventListener("keydown", (e) => { if (!ov.classList.contains("hidden") && e.key === "Escape") { e.stopPropagation(); chiudi(); } }, true);
    document.body.append(ov);
  }
  // foto della notizia (Andrea 05/12: "inerenti alla notizia, non alla città"): build/notizie-ai.py, <tipo>-<area>
  const FOTO_K = { war: "guerra", elim: "caduta", fall: "caduta", ally: "alleanza", coal: "alleanza", peace: "alleanza", truce: "alleanza", rival: "rottura", rise: "unione", secession: "unione", nucleare: "nucleare", attacco: "guerra", civil: "proteste", coup: "proteste", epidemia: "epidemia", salute: "salute", medicina: "medicina", meteo: "uragano", economia: "economia", prezzo: "economia", stretto: "economia", cultura: "cultura", sport: "sport", archeo: "archeologia", ambiente: "ambiente", scoperta: "petrolio",
    // foto nuove di Codex (Andrea 06/12: niente più città al posto della notizia)
    attentato: "attentato", blockade: "blocco", crisi: "crisi", election: "elezioni", embargo: "embargo", leader: "leader", leak: "fuga", plan: "piano", trade: "commercio", scienza: "scienza", spazio: "spazio" };
  const AREA_SUB = { "Western Europe": "europa", "Northern Europe": "europa", "Southern Europe": "europa", "Eastern Europe": "europa", "Northern America": "nordamerica",
    "Central America": "latinoamerica", "Caribbean": "latinoamerica", "South America": "latinoamerica", "Western Africa": "africa", "Eastern Africa": "africa", "Middle Africa": "africa", "Southern Africa": "africa",
    "Northern Africa": "medioriente", "Western Asia": "medioriente", "Central Asia": "medioriente", "Eastern Asia": "asiaest", "Southern Asia": "asiasud", "South-Eastern Asia": "asiasud",
    "Melanesia": "oceania", "Polynesia": "oceania", "Micronesia": "oceania", "Australia and New Zealand": "oceania" };
  const imgNews = {};
  function fotoNotizia(v) {
    const F = window.GD_NEWS_FOTO, tipo = v.foto || FOTO_K[v.k];
    if (!F || !tipo) return null;
    const M0 = (window.GEO_DATA && window.GEO_DATA.meta) || {}, id = v.id || (G.founder ? G.founder(v.o) : null) || (G.ownedBy(v.o) || [])[0];
    const area = AREA_SUB[(M0[id] && M0[id].sub) || ""] || "europa", f = F[tipo + "-" + area];
    if (!f) return null;
    return (imgNews[f] ||= Object.assign(new Image(), { src: "img/notizie/" + f }));
  }
  function finestra(v) {
    const X = Q.cv.getContext("2d");
    const im = v && v.o != null ? fotoNotizia(v) : null;
    if (im) {
      X.fillStyle = "#0b1422"; X.fillRect(0, 0, 640, 360);
      Q.win.classList.remove("vuota"); Q.dove.replaceChildren();
      Q.cv.classList.remove("kb"); void Q.cv.offsetWidth; Q.cv.classList.add("kb");
      const disegna = () => { try { X.drawImage(im, 0, 0, 640, 360); } catch (e) { /* niente */ } };
      if (im.complete && im.naturalWidth) disegna(); else im.addEventListener("load", disegna, { once: true });
      const src = G.flagSrc ? G.flagSrc(v.o) : null;
      if (src) { const b = el("img", "tgflag"); b.src = src; b.alt = ""; Q.dove.append(b); }
      Q.dove.append(el("span", null, nomeO(v.o)));
      return;
    }
    X.fillStyle = "#0b1422"; X.fillRect(0, 0, 640, 360);
    Q.dove.replaceChildren();
    if (!v || v.o == null || !window.GD_CAPITALI) { Q.win.classList.add("vuota"); return; }
    Q.win.classList.remove("vuota");
    let f = null; try { f = window.GD_CAPITALI.foto(v.o, v.id ? { id: v.id } : undefined); } catch (e) { /* niente */ }
    Q.cv.classList.remove("kb"); void Q.cv.offsetWidth; Q.cv.classList.add("kb");
    if (f && f.cv) { const copia = () => { try { X.drawImage(f.cv, 0, 0, 640, 360); } catch (e) { /* niente */ } }; copia(); setTimeout(copia, 700); setTimeout(copia, 1800); }
    const src = G.flagSrc ? G.flagSrc(v.o) : null;
    if (src) { if (GD.flagView) Q.dove.append(GD.flagView(src, "tgflag")); else { const im = el("img", "tgflag"); im.src = src; im.alt = ""; Q.dove.append(im); } }
    Q.dove.append(el("span", null, f && f.nome ? f.nome : nomeO(v.o)));
  }
  let vidT = 0;
  function videoApertura(durata, fine) {
    clearTimeout(vidT);
    const d = new Date();
    Q.sigData.textContent = d.toLocaleDateString(EN ? "en-GB" : "it-IT", { day: "numeric", month: "long", year: "numeric" }) + " · " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    Q.sig.classList.remove("titolo");
    // chiusura (Andrea 06/12): l'apertura al contrario, la scritta c'è subito e sparisce mentre la camera si allontana
    const file = fine ? "video/tg-chiusura.mp4" : "video/tg-apertura.mp4";
    if (!Q.vid.src.endsWith(file)) Q.vid.src = file;
    Q.sig.classList.add("convideo");
    try { Q.vid.currentTime = 0; } catch (e) { /* niente */ }
    const pr = Q.vid.play(); if (pr && pr.catch) pr.catch(() => Q.sig.classList.remove("convideo"));
    // la scritta entra quando nel video il globo scende e il centro resta libero (circa a metà)
    if (fine) { Q.sig.classList.add("titolo"); vidT = setTimeout(() => Q.sig.classList.remove("titolo"), 4200); }
    else vidT = setTimeout(() => Q.sig.classList.add("titolo"), Math.min(5600, durata * 450));
  }
  function vai(n) {
    zittisci();
    if (!ov || ov.classList.contains("hidden")) return; // chiuso mentre caricava: non riparte
    if (n < 0) n = 0;
    if (n >= voci.length) { // fine edizione: chiusura musicale, poi il TG si chiude da solo
      Q.sig.classList.add("on");
      videoApertura(11.7, true);
      // senza voce o senza musica (Andrea 06/12: "l'outro non ha il video"): il video di chiusura c'è lo stesso, muto
      if (!voce || !musOk) { fermaMusica(); timer = setTimeout(chiudi, 11600); return; }
      const fine = musica("fine");
      // dopo l arrivederci del conduttore: si spegne il sottofondo e parte la chiusura, poi il TG si chiude
      fermaMusica(); fine.volume = 1; try { fine.currentTime = 0; } catch (e) { /* niente */ }
      fine.onended = () => { if (!ov.classList.contains("hidden")) chiudi(); };
      const pr = fine.play(); if (pr && pr.catch) pr.catch(() => chiudi());
      timer = setTimeout(chiudi, 14000);
      return;
    }
    i = n;
    const v = voci[i];
    Q.dots.replaceChildren(...voci.map((_, j) => el("i", j === i ? "on" : j < i ? "ok" : "")));
    Q.sig.classList.toggle("on", v.tipo === "sigla");
    Q.low.classList.remove("entra"); void Q.low.offsetWidth; Q.low.classList.add("entra");
    Q.cat.textContent = v.cat || ""; Q.cat.classList.toggle("rosso", !!v.rosso); Q.tit.textContent = v.titolo || "";
    finestra(v.tipo === "servizio" ? v : null);
    if (v.tipo === "sigla") { sigla(); videoApertura(!voce ? 2.6 : musOk ? 10.2 : 4.3); }
    if (pausa) return;
    tonoOra = v.tono || "";
    if (v.tipo === "sigla") { if (MUS.sotto) MUS.sotto.pause(); timer = setTimeout(() => { if (!pausa && !ov.classList.contains("hidden")) vai(i + 1); }, !voce ? 2600 : musOk ? 10200 : 4300); return; }
    if (MUS.fine) MUS.fine.pause();
    if (voce && musOk) { const sot = musica("sotto"); if (sot.paused) { const pr = sot.play(); if (pr && pr.catch) pr.catch(() => {}); } }
    timer = parla(v.voce || v.titolo || "", () => { if (!pausa && !ov.classList.contains("hidden")) vai(i + 1); }, v.mp3 || mp3Di(v));
  }
  // copione dell'edizione (anche per build/tg-audio.js, che lo legge da un browser senza schermo e ne fa l'audio)
  function copione() {
    const s = servizi(), k = (G.state && G.state.round) % 2 ? "tg-1" : "tg-0";
    const v = [{ tipo: "sigla", cat: "", titolo: "", voce: "" }];
    const ap = L("Benvenuti al TG di Alea Mundi. Ecco le notizie dal mondo.", "Welcome to Alea Mundi News. Here is the news from around the world.");
    v.push({ tipo: "apertura", cat: L("IN STUDIO", "IN THE STUDIO"), titolo: ap, voce: ap });
    if (!s.length) { const q = L("Una giornata tranquilla: nessuna notizia importante nel mondo.", "A quiet day: no major news around the world."); v.push({ tipo: "apertura", cat: L("IN STUDIO", "IN THE STUDIO"), titolo: q, voce: q }); }
    for (const n of s) v.push({ tipo: "servizio", k: n.k, o: n.o, id: n.id, cat: catDi(n), rosso: ["attentato", "leak", "nucleare", "attacco", "war", "elim", "coup", "civil"].includes(n.k), titolo: n.t, voce: pulisci(n.t), tono: n.tono, foto: n.foto });
    const ch = L("È tutto. Grazie per averci seguito, alla prossima edizione.", "That's all. Thank you for watching, see you at the next edition.");
    v.push({ tipo: "chiusura", cat: L("IN STUDIO", "IN THE STUDIO"), titolo: ch, voce: ch });
    const r = (G.state && G.state.round) || 0, altre = window.GD_TG_FONTE ? window.GD_TG_FONTE().slice(0, 14).map((n) => n.t) : (G.state.chron || []).filter((c) => c.r >= r - 6).slice(-14).reverse().map((c) => T(c.t, c));
    return { round: r, lang: LANG, genere: k === "tg-1" ? "m" : "f", voci: v, tick: altre };
  }
  // edizione con le voci neurali (Andrea 23/11: "voce più realistica"): preparata dal server dopo ogni turno
  // (build/tg-audio.js: tg/edizione-it.json + un mp3 per notizia); se manca si usa la voce del dispositivo
  async function edizione() {
    if (window.GD_TG_FONTE) return null;
    try {
      const r = await fetch(`tg/edizione-${LANG}.json`, { cache: "no-store" });
      if (!r.ok) return null;
      const e = await r.json();
      return e && Array.isArray(e.voci) && e.voci.length ? e : null;
    } catch (err) { return null; }
  }
  let aud = null;
  // pronuncia (Andrea 05/12: "occhio agli accenti"): accento scritto solo per la voce, dove la sintesi sbaglia
  const PRONUNCIA = [[/\b(averci|ci hanno|ha|hanno|abbiamo|avete) seguito\b/gi, "$1 seguìto"]];
  const pronuncia = (t) => PRONUNCIA.reduce((x, [re, b]) => x.replace(re, b), String(t));
  const mp3Di = (v) => (window.GD_TG_VOCE && (v.voce || v.titolo) ? window.GD_TG_VOCE(pronuncia(v.voce || v.titolo), genere, v.tono) : null);
  async function apri() {
    if (!ov) costruisci();
    const y = anno(), m = MESI[mese()], ora = new Date();
    const ed = `${String(ora.getHours()).padStart(2, "0")}:${ora.getMinutes() < 30 ? "00" : "30"}`;
    Q.ed.textContent = L(`Edizione delle ${ed} · ${m} ${y}`, `${ed} edition · ${m} ${y}`);
    const F = window.GD_FOTO || {};
    // iPhone: audio e voce partono solo se nascono dal tocco: si sbloccano subito, poi si carica l'edizione
    if (voce && SS && window.SpeechSynthesisUtterance) { try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; SS.speak(u); } catch (e) { /* niente */ } }
    if (!aud) aud = new Audio();
    try { aud.muted = true; aud.play().catch(() => {}); aud.pause(); aud.muted = false; } catch (e) { /* niente */ }
    if (voce) for (const k of ["intro", "sotto", "fine"]) { const a = musica(k); try { a.muted = true; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); a.pause(); } catch (e) { /* niente */ } a.muted = false; }
    pausa = false; Q.bp.replaceChildren(ICO("pausa"));
    ov.classList.remove("hidden");
    const neu = await edizione();
    const c = neu || copione();
    let k = c.genere === "m" ? "tg-1" : "tg-0";
    genere = c.genere;
    const studio = () => { Q.studio.src = F[k] ? "img/capitali/" + F[k].f : F["tg-0"] ? "img/capitali/" + F["tg-0"].f : ""; };
    // con la voce del dispositivo il conduttore si sceglie dopo aver visto quali voci ci sono (Andrea 06/12: mai l'uomo con la voce da donna)
    if (neu || window.GD_TG_VOCE || !voce) studio(); else Q.studio.src = "";
    voci = c.voci;
    Q.tickIn.textContent = (c.tick && c.tick.length ? c.tick : [L("Nessun'altra notizia", "No other news")]).join("   •   ");
    Q.tickIn.style.animationDuration = Math.max(25, Q.tickIn.textContent.length / 6) + "s";
    for (const v of voci) if (v.tipo === "servizio") fotoNotizia(v);
    if (window.GD_TG_VOCE) { for (const v of voci) { const u = mp3Di(v); if (u) fetch(u).catch(() => {}); } return vai(0); }
    if (neu) return vai(0); // voce neurale: conduttore e voce coincidono già
    // voce del dispositivo: conduttore = genere della voce che si sentirà davvero (molti hanno solo voci femminili)
    caricaVoci().then(() => {
      if (voce) {
        const v = sceltaVoce(), n = v ? v.name || "" : "";
        const g = genere === "m" && voceGenere === "f" ? "f" : UOMINI.test(n) && !DONNE.test(n) ? "m" : DONNE.test(n) ? "f" : genere;
        if (g !== genere) { genere = g; k = g === "m" ? "tg-1" : "tg-0"; }
      }
      studio();
      vai(0);
    });
  }
  function chiudi() { zittisci(); fermaMusica(); clearTimeout(vidT); if (Q.vid) Q.vid.pause(); if (ov) ov.classList.add("hidden"); }

  // pulsante "TG" sopra le ultime notizie
  const b = el("button", "cub tgb hidden"); b.type = "button"; b.id = "bTg"; b.setAttribute("aria-haspopup", "dialog");
  b.append(ICO("megafono"), el("span", null, "TG")); b.title = L("Il TG di Alea Mundi", "Alea Mundi News");
  b.onclick = apri;
  document.body.append(b);
  // il TG si apre dal pannello Notizie (Andrea 23/11: un solo flusso, meno pulsanti sul globo): il pulsante resta nascosto
  void b;
  window.GD_TG = { apri, chiudi, copione };
})();
