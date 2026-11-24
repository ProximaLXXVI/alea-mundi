// Simboli sulla mappa (Andrea 17/11): avvicinandosi compaiono monumenti stilizzati (Colosseo, Maracanã…), e dal vivo
// i segni di quello che succede: trincee sui fronti delle guerre in corso, stretti chiusi (Hormuz, Suez…) quando chi li
// controlla è in guerra o c'è un blocco navale, fuochi d'artificio sullo stadio che ospita i Mondiali.
// Stile semplice e stilizzato come il resto del sito. Disegnati da js/map.js (M.overlay) in coordinate mondo, dopo le tratte.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, META = GD.META, CEN = window.GD_CENTRI || {};
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en"; // stessa scelta della lingua di sito.js
  const L = (it, en) => (EN ? en : it);

  // ---- monumenti: [lon, lat], forma, nome (it, en) ----
  const MON = [
    [[12.492, 41.89], "arena", "Colosseo", "Colosseum"],
    [[2.294, 48.858], "torre", "Torre Eiffel", "Eiffel Tower"],
    [[-0.124, 51.5], "orologio", "Big Ben", "Big Ben"],
    [[31.134, 29.979], "piramide", "Piramidi di Giza", "Pyramids of Giza"],
    [[-74.044, 40.689], "statua", "Statua della Libertà", "Statue of Liberty"],
    [[37.617, 55.752], "cupola", "Cremlino", "Kremlin"],
    [[116.57, 40.432], "muraglia", "Grande Muraglia", "Great Wall"],
    [[78.042, 27.175], "cupola", "Taj Mahal", "Taj Mahal"],
    [[151.215, -33.857], "vele", "Opera di Sydney", "Sydney Opera House"],
    [[138.727, 35.36], "monte", "Monte Fuji", "Mount Fuji"],
    [[55.274, 25.197], "grattacielo", "Burj Khalifa", "Burj Khalifa"],
    [[-72.545, -13.163], "monte", "Machu Picchu", "Machu Picchu"],
    [[-88.568, 20.684], "piramide", "Chichén Itzá", "Chichén Itzá"],
    [[13.377, 52.516], "porta", "Porta di Brandeburgo", "Brandenburg Gate"],
    [[23.726, 37.971], "tempio", "Partenone", "Parthenon"],
    [[28.98, 41.008], "cupola", "Santa Sofia", "Hagia Sophia"],
    [[35.444, 30.329], "porta", "Petra", "Petra"],
    [[103.867, 13.412], "tempio", "Angkor Wat", "Angkor Wat"],
    [[-79.387, 43.643], "torre", "CN Tower", "CN Tower"],
    [[18.403, -33.962], "monte", "Table Mountain", "Table Mountain"],
    [[-58.382, -34.604], "obelisco", "Obelisco di Buenos Aires", "Obelisk of Buenos Aires"],
  ];
  // modelli 3D colorati (web/js/monumenti.js, Andrea 17/11): id del disegno per ogni monumento
  const IDM = { "Colosseo": "colosseo", "Torre Eiffel": "eiffel", "Big Ben": "bigben", "Piramidi di Giza": "giza", "Statua della Libertà": "liberta", "Cremlino": "cremlino",
    "Grande Muraglia": "muraglia", "Taj Mahal": "tajmahal", "Opera di Sydney": "sydney", "Monte Fuji": "fuji", "Burj Khalifa": "burj", "Machu Picchu": "machu",
    "Chichén Itzá": "chichen", "Porta di Brandeburgo": "brandeburgo", "Partenone": "partenone", "Santa Sofia": "santasofia", "Petra": "petra", "Angkor Wat": "angkor",
    "CN Tower": "cntower", "Table Mountain": "table", "Obelisco di Buenos Aires": "obelisco" };
  // ---- stadi: [lon, lat], territorio, nome. Ospitano i Mondiali (uno ogni 4 turni, a rotazione) ----
  const STADI = [
    [[-43.23, -22.912], "BRA", "Maracanã", "Brasile", "Brazil"],
    [[-0.279, 51.556], "GBR", "Wembley", "Regno Unito", "United Kingdom"],
    [[9.124, 45.478], "ITA", "San Siro", "Italia", "Italy"],
    [[2.123, 41.381], "ESP", "Camp Nou", "Spagna", "Spain"],
    [[-99.15, 19.303], "MEX", "Estadio Azteca", "Messico", "Mexico"],
    [[-58.365, -34.636], "ARG", "La Bombonera", "Argentina", "Argentina"],
    [[11.625, 48.219], "DEU", "Allianz Arena", "Germania", "Germany"],
    [[2.36, 48.924], "FRA", "Stade de France", "Francia", "France"],
    [[37.554, 55.716], "RUS", "Lužniki", "Russia", "Russia"],
    [[51.49, 25.42], "QAT", "Lusail", "Qatar", "Qatar"],
    [[27.98, -26.235], "ZAF", "Soccer City", "Sudafrica", "South Africa"],
    [[139.718, 35.903], "JPN", "Saitama", "Giappone", "Japan"],
    [[126.897, 37.568], "KOR", "Stadio di Seul", "Corea del Sud", "South Korea"],
    [[-74.074, 40.813], "USA", "MetLife Stadium", "Stati Uniti", "United States"],
    [[-7.647, 33.583], "MAR", "Stadio Mohammed V", "Marocco", "Morocco"],
    [[-79.39, 43.63], "CAN", "BMO Field", "Canada", "Canada"],
    [[46.84, 24.79], "SAU", "Stadio Re Fahd", "Arabia Saudita", "Saudi Arabia"],
    [[151.06, -33.85], "AUS", "Stadium Australia", "Australia", "Australia"],
    [[3.36, 6.47], "NGA", "Stadio di Lagos", "Nigeria", "Nigeria"],
    [[77.23, 28.58], "IND", "Stadio Nehru", "India", "India"],
  ];
  // ---- stretti: [lon, lat], territori che li controllano ----
  const STRETTI = [
    [[56.4, 26.6], ["IRN", "OMN", "MUS", "ARE"], "Stretto di Hormuz", "Strait of Hormuz"],
    [[32.35, 30.5], ["EGY"], "Canale di Suez", "Suez Canal"],
    [[43.4, 12.6], ["YEM", "DJI", "ERI"], "Bab el-Mandeb", "Bab-el-Mandeb"],
    [[101.0, 2.5], ["MYS", "IDN", "SGP"], "Stretto di Malacca", "Strait of Malacca"],
    [[-5.6, 35.95], ["ESP", "MAR", "GIB", "CEU"], "Stretto di Gibilterra", "Strait of Gibraltar"],
    [[29.05, 41.12], ["TUR"], "Bosforo", "Bosphorus"],
    [[-79.7, 9.1], ["PAN"], "Canale di Panama", "Panama Canal"],
  ].map(([ll, ctrl, it, en], i) => ({ ll, ctrl, it, en, k: ["hormuz", "suez", "bab", "malacca", "gibilterra", "bosforo", "panama"][i] }));

  const has = (id) => G.state && G.state.owner && G.state.owner[id] != null;
  let cache = { key: "", fronti: [], chiusi: [], mondiali: null, feste: [] };

  // fronti delle guerre in corso: coppie di territori confinanti via terra con padroni in guerra tra loro
  // Trincee (Andrea 22/11: "molto più realistiche e nei posti giusti, dove c'è uno scontro in atto o delle ostilità"):
  // lungo il confine vero tra due territori confinanti di imperi in guerra, o tra i due dello scontro in corso.
  // Il confine comune si ricava dalla topologia una volta per coppia (pochi punti: al massimo ~70 per tratto).
  const confini = new Map();
  function confine(a, b) {
    const k = a < b ? a + "|" + b : b + "|" + a;
    if (confini.has(k)) return confini.get(k);
    let linee = [];
    try {
      const topo = window.GEO_DATA.topology, m = topojson.mesh(topo, topo.objects.countries, (x, y) => (x.id === a && y.id === b) || (x.id === b && y.id === a));
      linee = (m && m.coordinates) || [];
      linee = linee.map((l) => { const passo = Math.max(1, Math.ceil(l.length / 70)); return l.filter((_, i) => i % passo === 0 || i === l.length - 1); }).filter((l) => l.length > 1);
    } catch (e) { linee = []; }
    confini.set(k, linee);
    return linee;
  }
  function fronti() {
    const st = G.state, own = st.owner, out = [], visti = new Set();
    if (!G.atWar) return out;
    const fw = M.fightOwners ? M.fightOwners() : null;
    const ostili = (p, q) => G.atWar(p, q) || (fw && ((fw[0] === p && fw[1] === q) || (fw[0] === q && fw[1] === p)));
    for (const id in own) {
      const md = META[id];
      if (!md || !md.land) continue;
      for (const y of md.land) {
        if (own[y] == null || own[y] === own[id] || y < id) continue;
        if (!ostili(own[id], own[y])) continue;
        const k = id + "|" + y;
        if (visti.has(k)) continue;
        visti.add(k);
        const linee = confine(id, y);
        if (linee.length) out.push({ a: id, b: y, linee, seme: (id.charCodeAt(0) * 31 + y.charCodeAt(1)) % 97 });
        if (out.length >= 80) return out;
      }
    }
    return out;
  }
  // stretto chiuso: dal motore (js/economia.js, 23/11: lo chiude chi lo controlla quando è in guerra, ferma le navi che
  // ci passano e fa salire i prezzi). Senza il motore delle merci, la regola di prima: guerra tra le sponde o blocco navale
  function chiusi() {
    const st = G.state, own = st.owner, out = [];
    if (G.STRETTI && st.eco && st.eco.chiusi) return STRETTI.filter((s) => { const c = st.eco.chiusi[s.k]; return c && c.until >= st.round; });
    for (const s of STRETTI) {
      const ids = s.ctrl.filter(has), os = [...new Set(ids.map((x) => own[x]))];
      let chiuso = false;
      for (let i = 0; i < os.length && !chiuso; i++) for (let j = i + 1; j < os.length; j++) if (G.atWar && G.atWar(os[i], os[j])) { chiuso = true; break; }
      if (!chiuso && st.eco && G.routeState) for (const t of st.eco.r) if ((ids.includes(t.a) || ids.includes(t.b)) && G.routeState(t) === "blocco") { chiuso = true; break; }
      if (chiuso) out.push(s);
    }
    return out;
  }
  // ---- feste ed eventi nei paesi (Andrea 17/11: "il carnevale a Rio ogni tot, se c'è il mondiale in Marocco si vede lo
  // stadio"). Seguono il calendario del mondo (mese che scorre in diretta, web/js/sito.js; un anno = mezz'ora): ognuna
  // dura uno o due mesi, cioè qualche minuto ogni mezz'ora. Si tengono solo se il paese esiste e non è in guerra.
  // [lon, lat], territorio, disegno, nome (it, en), mesi (0 = gennaio), fuochi d'artificio
  const FESTE = [
    [[-43.18, -22.91], "BRA", "carnevale", "Carnevale di Rio", "Rio Carnival", [1, 2], true],
    [[116.39, 39.91], "CHN", "capodanno", "Capodanno cinese", "Chinese New Year", [0, 1], true],
    [[77.67, 27.49], "IND", "holi", "Holi, la festa dei colori", "Holi, festival of colours", [2]],
    [[139.77, 35.71], "JPN", "hanami", "Hanami, i ciliegi in fiore", "Hanami, cherry blossoms", [2, 3]],
    [[7.017, 43.551], "FRA", "cannes", "Festival di Cannes", "Cannes Film Festival", [4]],
    [[11.55, 48.13], "DEU", "oktoberfest", "Oktoberfest", "Oktoberfest", [8, 9]],
    [[82.99, 25.31], "IND", "diwali", "Diwali, la festa delle luci", "Diwali, festival of lights", [9, 10], true],
  ];
  // Olimpiadi: negli anni divisibili per 4, luglio e agosto, città a rotazione (stesso risultato per tutti)
  const OLIMPIADI = [
    [[2.36, 48.92], "FRA", "Parigi", "Paris"], [[-118.29, 34.01], "USA", "Los Angeles", "Los Angeles"], [[153.03, -27.47], "AUS", "Brisbane", "Brisbane"],
    [[139.71, 35.68], "JPN", "Tokyo", "Tokyo"], [[12.45, 41.93], "ITA", "Roma", "Rome"], [[116.39, 39.99], "CHN", "Pechino", "Beijing"],
    [[-43.23, -22.91], "BRA", "Rio de Janeiro", "Rio de Janeiro"], [[-0.016, 51.538], "GBR", "Londra", "London"], [[23.75, 38.04], "GRC", "Atene", "Athens"],
    [[-7.65, 33.58], "MAR", "Casablanca", "Casablanca"], [[126.98, 37.52], "KOR", "Seul", "Seoul"], [[28.03, -26.2], "ZAF", "Johannesburg", "Johannesburg"],
  ];
  const inGuerra = (id) => {
    const st = G.state, o = st.owner[id], d = st.dip;
    if (o == null || !d) return false;
    for (const k in d) if (d[k].t === "war" && (k.startsWith(o + "|") || k.endsWith("|" + o))) return true;
    return false;
  };
  const meseMondo = () => { const s = window.GD_SITO; const m = s && s.mese ? s.mese() : null; return m == null ? null : m; };
  function feste() {
    const m = meseMondo(), anno = 2025 + (G.state.round || 0), out = [];
    if (m == null) return out;
    for (const f of FESTE) if (f[5].includes(m) && has(f[1]) && !inGuerra(f[1])) out.push({ ll: f[0], spr: f[2], it: f[3], en: f[4], fuochi: !!f[6], o: G.state.owner[f[1]] });
    if (anno % 4 === 0 && (m === 6 || m === 7)) {
      const ok = OLIMPIADI.filter((c) => has(c[1]) && !inGuerra(c[1]));
      if (ok.length) { const c = ok[(anno / 4 + (G.state.season || 0)) % ok.length]; out.push({ ll: c[0], spr: "olimpiadi", it: `Olimpiadi di ${c[2]}`, en: `${c[3]} Olympics`, fuochi: true, o: G.state.owner[c[1]] }); }
    }
    return out;
  }
  // Mondiali: negli anni come il 2026 (anno diviso 4 con resto 2), giugno e luglio; senza il mese (partita tua) un anno ogni 4
  function mondiali() {
    const r = G.state.round, anno = 2025 + (r || 0), m = meseMondo();
    if (!r || anno % 4 !== 2 || (m != null && m !== 5 && m !== 6)) return null;
    const ok = STADI.filter((s) => has(s[1]) && !inGuerra(s[1]));
    if (!ok.length) return null;
    return ok[(Math.floor(anno / 4) + (G.state.season || 0)) % ok.length];
  }
  function aggiorna() {
    const st = G.state, fw = M.fightOwners?.();
    const key = [st.round, st.total, st.fight || 0, meseMondo(), fw?.[0], fw?.[1]].join("|");
    if (cache.key === key && cache.adj === G.adj) return;
    cache = { key, adj: G.adj, fronti: fronti(), chiusi: chiusi(), mondiali: mondiali(), feste: feste() };
  }

  // ---- disegni stilizzati (unità = dimensione del simbolo, centrato in 0,0, base in y = 0.5) ----
  const COL = { pietra: "#e8dcc0", linea: "#3a3226", erba: "#4caf6a", rosso: "#ff5a4f", oro: "#ffd36b" };
  function forma(X, k) {
    X.beginPath();
    switch (k) {
      case "arena": // anello con archi
        X.ellipse(0, 0.1, 0.5, 0.32, 0, 0, Math.PI * 2); X.fill(); X.stroke();
        X.beginPath(); X.ellipse(0, 0.1, 0.28, 0.16, 0, 0, Math.PI * 2); X.fillStyle = "#c9b48a"; X.fill(); X.stroke();
        X.beginPath(); for (let i = -2; i <= 2; i++) { X.moveTo(i * 0.16, -0.05); X.lineTo(i * 0.16, 0.25); } X.stroke(); return;
      case "torre": X.moveTo(0, -0.55); X.lineTo(0.3, 0.5); X.lineTo(0.12, 0.5); X.lineTo(0, 0.2); X.lineTo(-0.12, 0.5); X.lineTo(-0.3, 0.5); X.closePath(); X.fill(); X.stroke();
        X.beginPath(); X.moveTo(-0.17, 0); X.lineTo(0.17, 0); X.stroke(); return;
      case "orologio": X.rect(-0.14, -0.4, 0.28, 0.9); X.fill(); X.stroke(); X.beginPath(); X.moveTo(-0.14, -0.4); X.lineTo(0, -0.6); X.lineTo(0.14, -0.4); X.fill(); X.stroke();
        X.beginPath(); X.arc(0, -0.2, 0.09, 0, Math.PI * 2); X.fillStyle = "#fff"; X.fill(); X.stroke(); return;
      case "piramide": X.moveTo(-0.55, 0.45); X.lineTo(0, -0.4); X.lineTo(0.55, 0.45); X.closePath(); X.fill(); X.stroke(); X.beginPath(); X.moveTo(0, -0.4); X.lineTo(0.12, 0.45); X.stroke(); return;
      case "statua": X.rect(-0.16, 0.15, 0.32, 0.35); X.fill(); X.stroke(); X.beginPath(); X.moveTo(-0.1, 0.15); X.lineTo(-0.08, -0.25); X.lineTo(0.08, -0.25); X.lineTo(0.1, 0.15); X.fill(); X.stroke();
        X.beginPath(); X.moveTo(0.06, -0.22); X.lineTo(0.2, -0.55); X.stroke(); X.beginPath(); X.arc(0.2, -0.58, 0.05, 0, Math.PI * 2); X.fillStyle = COL.oro; X.fill(); return;
      case "cupola": X.rect(-0.4, 0.05, 0.8, 0.45); X.fill(); X.stroke(); X.beginPath(); X.arc(0, 0.05, 0.25, Math.PI, 0); X.fill(); X.stroke();
        X.beginPath(); X.moveTo(0, -0.2); X.lineTo(0, -0.42); X.stroke(); return;
      case "muraglia": X.moveTo(-0.55, 0.3); for (let i = 0; i < 5; i++) { const x = -0.55 + i * 0.22; X.lineTo(x, 0.05 - (i % 2) * 0.12); X.lineTo(x + 0.22, 0.05 - (i % 2) * 0.12); }
        X.lineTo(0.55, 0.3); X.closePath(); X.fill(); X.stroke(); return;
      case "vele": for (const [x, h] of [[-0.3, 0.5], [0, 0.7], [0.28, 0.45]]) { X.moveTo(x - 0.2, 0.4); X.quadraticCurveTo(x - 0.05, 0.4 - h, x + 0.15, 0.4 - h); X.lineTo(x + 0.08, 0.4); } X.closePath(); X.fill(); X.stroke(); return;
      case "monte": X.moveTo(-0.55, 0.45); X.lineTo(0, -0.4); X.lineTo(0.55, 0.45); X.closePath(); X.fill(); X.stroke();
        X.beginPath(); X.moveTo(-0.17, -0.12); X.lineTo(0, -0.4); X.lineTo(0.17, -0.12); X.lineTo(0.06, -0.05); X.lineTo(0, -0.14); X.lineTo(-0.07, -0.05); X.closePath(); X.fillStyle = "#fff"; X.fill(); return;
      case "grattacielo": X.moveTo(-0.12, 0.5); X.lineTo(-0.08, -0.2); X.lineTo(0, -0.65); X.lineTo(0.08, -0.2); X.lineTo(0.12, 0.5); X.closePath(); X.fill(); X.stroke(); return;
      case "porta": X.rect(-0.45, -0.2, 0.9, 0.12); X.fill(); X.stroke(); for (let i = 0; i < 4; i++) { X.beginPath(); X.rect(-0.4 + i * 0.25, -0.08, 0.08, 0.55); X.fill(); X.stroke(); } return;
      case "tempio": X.moveTo(-0.5, -0.15); X.lineTo(0, -0.42); X.lineTo(0.5, -0.15); X.closePath(); X.fill(); X.stroke();
        X.beginPath(); X.rect(-0.5, 0.38, 1, 0.1); X.fill(); X.stroke(); for (let i = 0; i < 5; i++) { X.beginPath(); X.moveTo(-0.4 + i * 0.2, -0.12); X.lineTo(-0.4 + i * 0.2, 0.38); X.stroke(); } return;
      case "obelisco": X.moveTo(-0.1, 0.5); X.lineTo(-0.07, -0.4); X.lineTo(0, -0.55); X.lineTo(0.07, -0.4); X.lineTo(0.1, 0.5); X.closePath(); X.fill(); X.stroke(); return;
      case "stadio": X.ellipse(0, 0, 0.55, 0.36, 0, 0, Math.PI * 2); X.fillStyle = "#dcdcdc"; X.fill(); X.stroke();
        X.beginPath(); X.ellipse(0, 0, 0.36, 0.2, 0, 0, Math.PI * 2); X.fillStyle = COL.erba; X.fill(); X.stroke();
        X.beginPath(); X.moveTo(0, -0.2); X.lineTo(0, 0.2); X.strokeStyle = "rgba(255,255,255,0.8)"; X.stroke(); return;
    }
  }
  function simbolo(X, p, k, size, tipo, alpha, id) {
    const spr = id && window.GD_MONUMENTI ? window.GD_MONUMENTI.sprite(id) : null;
    if (spr) {
      // modello colorato: base del disegno (88% dell'altezza) sul punto del monumento
      const S = (size * 1.7) / k;
      X.save(); X.globalAlpha = alpha; X.imageSmoothingQuality = "high";
      X.drawImage(spr, p[0] - S / 2, p[1] - S * 0.88, S, S);
      X.restore();
      return;
    }
    X.save();
    X.globalAlpha = alpha;
    X.translate(p[0], p[1]);
    const s = size / k;
    X.scale(s, s);
    // ombra a terra
    X.beginPath(); X.ellipse(0, 0.52, 0.5, 0.1, 0, 0, Math.PI * 2); X.fillStyle = "rgba(0,0,0,0.35)"; X.fill();
    X.fillStyle = COL.pietra; X.strokeStyle = COL.linea; X.lineWidth = 1.4 / size; X.lineJoin = "round";
    forma(X, tipo);
    X.restore();
  }
  function etichetta(X, p, k, testo, dy, col, alpha) {
    if (!p) return;
    // testo in coordinate mondo con dimensione fissa sullo schermo
    X.save();
    X.globalAlpha = alpha;
    X.translate(p[0], p[1] + dy / k);
    X.scale(1 / k, 1 / k);
    X.font = "600 12px Outfit, system-ui, sans-serif"; X.textAlign = "center"; X.textBaseline = "top";
    X.lineWidth = 3; X.strokeStyle = "rgba(4,10,18,0.85)"; X.strokeText(testo, 0, 0);
    X.fillStyle = col; X.fillText(testo, 0, 0);
    X.restore();
  }
  // trincea: linea a zig-zag con sacchetti, ruotata lungo il fronte
  // Fronte in stallo visto dall'alto, rifatto (Andrea 23/11: "per niente realistico"; prima: "ambedue i paesi coinvolti,
  // DMZ, confini militari, torrette che si scambiano spari"). Come nelle foto aeree dei fronti veri: il confine lisciato
  // (niente linee che si incrociano), terra di nessuno butterata di crateri e bruciature, per parte una trincea sottile e
  // scura a gradoni (le traverse) con la terra di riporto chiara verso il nemico, filo spinato fine con i paletti,
  // camminamenti verso le retrovie, piccole casematte di cemento che si sparano traccianti. u = un pixel sullo schermo.
  function trincea(X, f, k, alpha, Pf, now) {
    const u = 1 / k, D = 7 * u, PASSO = 3 * u;
    X.save(); X.globalAlpha = alpha; X.lineCap = "round"; X.lineJoin = "round";
    let r = f.seme + 1; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (const linea of f.linee) {
      const pezzi = []; let cur = [];
      for (const ll of linea) { const p = Pf(ll); if (p) cur.push(p); else if (cur.length) { pezzi.push(cur); cur = []; } }
      if (cur.length) pezzi.push(cur);
      for (const pts of pezzi) {
        // ricampiona ogni 3 px e liscia due volte (media mobile): curve dolci, le parallele non si accavallano
        let c0 = [];
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
          if (L < 1e-6 || L > 120 * u) continue;
          for (let t = 0; t < L; t += PASSO) c0.push([a[0] + (dx * t) / L, a[1] + (dy * t) / L]);
        }
        if (c0.length < 6) continue;
        for (let g = 0; g < 2; g++) c0 = c0.map((q, i) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, i - 3); j <= Math.min(c0.length - 1, i + 3); j++) { x += c0[j][0]; y += c0[j][1]; n++; } return [x / n, y / n]; });
        const c = c0.map((q, i) => { const A = c0[Math.max(0, i - 3)], B = c0[Math.min(c0.length - 1, i + 3)], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1; return [q[0], q[1], -dy / L, dx / L, dx / L, dy / L]; });
        // linea parallela al confine a distanza o(i); scarta i punti che tornerebbero indietro (curve strette)
        const parallela = (o) => {
          const out = [];
          for (let i = 0; i < c.length; i++) {
            const z = c[i], d = o(i), x = z[0] + z[2] * d, y = z[1] + z[3] * d, l = out[out.length - 1];
            if (l && (x - l[0]) * z[4] + (y - l[1]) * z[5] <= 0) continue;
            out.push([x, y]);
          }
          return out;
        };
        const traccia = (P) => { X.beginPath(); P.forEach((q, i) => (i ? X.lineTo(q[0], q[1]) : X.moveTo(q[0], q[1]))); };
        // terra di nessuno: bruciature larghe e sfumate, poi crateri (fondo scuro, bordo di terra chiara)
        for (let i = 0; i < c.length; i += 5) {
          const z = c[i], o = (rnd() - 0.5) * D * 1.4, x = z[0] + z[2] * o, y = z[1] + z[3] * o, rr = (3 + rnd() * 4) * u;
          const g = X.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, "rgba(40,32,24,0.28)"); g.addColorStop(1, "rgba(40,32,24,0)");
          X.fillStyle = g; X.fillRect(x - rr, y - rr, rr * 2, rr * 2);
        }
        for (let i = 0; i < c.length; i++) {
          const n = 1 + Math.floor(rnd() * 3);
          for (let m = 0; m < n; m++) {
            const z = c[i], o = (rnd() - 0.5) * D * 1.5, x = z[0] + z[2] * o, y = z[1] + z[3] * o, rr = (0.2 + rnd() * rnd() * 0.85) * u;
            X.fillStyle = "rgba(205,185,145,0.3)"; X.beginPath(); X.arc(x + 0.12 * u, y + 0.12 * u, rr * 1.4, 0, Math.PI * 2); X.fill();
            X.fillStyle = "rgba(38,31,24,0.6)"; X.beginPath(); X.arc(x, y, rr, 0, Math.PI * 2); X.fill();
          }
        }
        for (const sg of [-1, 1]) {
          // filo spinato davanti alla trincea: due fili sottili e i paletti a croce
          for (const w of [0.5, 0.6]) { X.strokeStyle = "rgba(55,52,48,0.65)"; X.lineWidth = 0.3 * u; traccia(parallela(() => D * w * sg)); X.stroke(); }
          X.strokeStyle = "rgba(45,42,38,0.8)"; X.lineWidth = 0.3 * u;
          for (let i = 1; i < c.length; i += 2) { const z = c[i], x = z[0] + z[2] * D * 0.55 * sg, y = z[1] + z[3] * D * 0.55 * sg, h = 0.5 * u; X.beginPath(); X.moveTo(x - h, y - h); X.lineTo(x + h, y + h); X.moveTo(x + h, y - h); X.lineTo(x - h, y + h); X.stroke(); }
          // trincea a gradoni: si alterna in avanti e indietro ogni due campioni, con i salti dritti (traverse)
          const liv = (i) => D * sg + (Math.floor(i / 2) % 2 ? 0.9 : -0.9) * u;
          const gr = [];
          for (let i = 0; i < c.length; i++) {
            const z = c[i];
            if (i && liv(i) !== liv(i - 1)) gr.push([z[0] + z[2] * liv(i - 1), z[1] + z[3] * liv(i - 1)]);
            gr.push([z[0] + z[2] * liv(i), z[1] + z[3] * liv(i)]);
          }
          // terra di riporto chiara (parapetto) verso il nemico, poi il fossato scuro e sottile
          X.strokeStyle = "rgba(200,178,134,0.4)"; X.lineWidth = 1.6 * u; traccia(parallela((i) => liv(i) - 1.1 * u * sg)); X.stroke();
          X.strokeStyle = "rgba(120,100,72,0.4)"; X.lineWidth = 1.5 * u; traccia(gr); X.stroke();
          X.strokeStyle = "#241c14"; X.lineWidth = 0.75 * u; traccia(gr); X.stroke();
          // camminamenti verso le retrovie: tratti sottili e storti
          for (let i = 6 + Math.floor(rnd() * 6); i < c.length - 2; i += 12 + Math.floor(rnd() * 8)) {
            const z = c[i]; let x = z[0] + z[2] * D * sg, y = z[1] + z[3] * D * sg;
            X.beginPath(); X.moveTo(x, y);
            for (let t = 1; t <= 4; t++) { x += z[2] * 1.6 * u * sg + z[4] * (rnd() - 0.5) * 1.6 * u; y += z[3] * 1.6 * u * sg + z[5] * (rnd() - 0.5) * 1.6 * u; X.lineTo(x, y); }
            X.strokeStyle = "#2a2118"; X.lineWidth = 0.6 * u; X.stroke();
          }
        }
        // casematte di cemento dietro la trincea, alternate sui due lati; feritoia verso il nemico
        const passo = Math.max(8, Math.round(c.length / 5));
        for (let i = Math.floor(passo / 2), j = 0; i < c.length; i += passo, j++) {
          const z = c[i], sg = j % 2 ? 1 : -1, bx = z[0] + z[2] * (D + 1.9 * u) * sg, by = z[1] + z[3] * (D + 1.9 * u) * sg;
          const ang = Math.atan2(-z[3] * sg, -z[2] * sg), h = 0.9 * u;
          X.save(); X.translate(bx, by); X.rotate(ang);
          X.fillStyle = "rgba(0,0,0,0.3)"; X.fillRect(-h + 0.35 * u, -h + 0.45 * u, h * 2, h * 2);
          X.fillStyle = "#8e8f88"; X.fillRect(-h, -h, h * 2, h * 2);
          X.fillStyle = "#a9aaa3"; X.fillRect(-h * 0.55, -h * 0.55, h * 1.1, h * 1.1);
          X.fillStyle = "#1c1c1a"; X.fillRect(h * 0.7, -h * 0.5, h * 0.3, h);
          X.restore();
          if (now == null) continue;
          // colpo: ognuna col suo ritmo, verso la trincea di fronte (un po' spostata)
          const per = 1700 + ((i * 37 + f.seme * 11) % 9) * 200, t = ((now + i * 431 + f.seme * 97) % per) / per;
          const zt = c[Math.max(0, Math.min(c.length - 1, i + ((i * 7) % 7) - 3))], tx = zt[0] - zt[2] * D * sg, ty = zt[1] - zt[3] * D * sg;
          const mx = bx + Math.cos(ang) * h, my = by + Math.sin(ang) * h;
          if (t < 0.04) { X.fillStyle = "rgba(255,225,150,0.9)"; X.beginPath(); X.arc(mx, my, 0.9 * u, 0, Math.PI * 2); X.fill(); }
          if (t < 0.2) {
            const e = t / 0.2, x = mx + (tx - mx) * e, y = my + (ty - my) * e, e2 = Math.max(0, e - 0.18), x2 = mx + (tx - mx) * e2, y2 = my + (ty - my) * e2;
            X.strokeStyle = "rgba(255,205,120,0.9)"; X.lineWidth = 0.45 * u; X.beginPath(); X.moveTo(x2, y2); X.lineTo(x, y); X.stroke();
          } else if (t < 0.3) {
            const e = (t - 0.2) / 0.1;
            X.fillStyle = `rgba(110,98,84,${(0.45 * (1 - e)).toFixed(2)})`; X.beginPath(); X.arc(tx + e * u, ty - e * 1.5 * u, (0.8 + e * 1.4) * u, 0, Math.PI * 2); X.fill();
            if (e < 0.4) { X.fillStyle = "rgba(255,190,110,0.8)"; X.beginPath(); X.arc(tx, ty, 0.7 * u, 0, Math.PI * 2); X.fill(); }
          }
        }
      }
    }
    X.restore();
  }
  // stretto chiuso: catena rossa e cerchio con croce, a ogni zoom
  function chiuso(X, s, k, now, Pf) {
    const p = Pf(s.ll); if (!p) return;
    const pulse = 0.75 + 0.25 * Math.sin(now / 300), r = 12 / k;
    X.save();
    X.beginPath(); X.arc(p[0], p[1], r * (1.25 + 0.35 * pulse), 0, Math.PI * 2); X.strokeStyle = `rgba(255,90,79,${0.45 * pulse})`; X.lineWidth = 2 / k; X.stroke();
    X.beginPath(); X.arc(p[0], p[1], r, 0, Math.PI * 2); X.fillStyle = "rgba(20,8,10,0.85)"; X.fill(); X.strokeStyle = COL.rosso; X.lineWidth = 2 / k; X.stroke();
    X.beginPath(); X.moveTo(p[0] - r * 0.5, p[1] - r * 0.5); X.lineTo(p[0] + r * 0.5, p[1] + r * 0.5); X.moveTo(p[0] + r * 0.5, p[1] - r * 0.5); X.lineTo(p[0] - r * 0.5, p[1] + r * 0.5); X.stroke();
    X.restore();
  }
  // fuochi d'artificio: scoppi che si ripetono, colori diversi
  // punti sparsi sul territorio di un impero (scelti una volta per partita e confini): più punti nei paesi grandi
  const puntiCache = new Map();
  let geoFeat = null;
  function puntiDi(o) {
    const own = G.state.owner, ids = Object.keys(own).filter((id) => own[id] === o), key = o + "|" + ids.join(",");
    const c = puntiCache.get(o);
    if (c && c.key === key) return c.pts;
    if (!geoFeat) { const topo = window.GEO_DATA.topology; geoFeat = {}; for (const f of topojson.feature(topo, topo.objects.countries).features) geoFeat[f.id] = f; }
    let seme = 7; for (let i = 0; i < key.length; i++) seme = (seme * 31 + key.charCodeAt(i)) % 2147483647;
    const rnd = () => ((seme = (seme * 16807) % 2147483647) / 2147483647);
    const pts = [];
    for (const id of ids) {
      const f = geoFeat[id]; if (!f) continue;
      const area = d3.geoArea(f), n = Math.max(1, Math.min(18, Math.round(Math.sqrt(area) * 120)));
      const b = d3.geoBounds(f), span = b[1][0] >= b[0][0] ? b[1][0] - b[0][0] : b[1][0] + 360 - b[0][0];
      let prova = 0, messi = 0;
      while (messi < n && prova < n * 12) {
        prova++;
        const ll = [b[0][0] + rnd() * span, b[0][1] + rnd() * (b[1][1] - b[0][1])];
        if (ll[0] > 180) ll[0] -= 360;
        if (d3.geoContains(f, ll)) { pts.push([ll, rnd()]); messi++; }
      }
      if (!messi && CEN[id]) pts.push([CEN[id], rnd()]);
    }
    if (pts.length > 90) pts.length = 90;
    puntiCache.set(o, { key, pts });
    if (puntiCache.size > 12) puntiCache.delete(puntiCache.keys().next().value);
    return pts;
  }
  // un effetto piccolo per punto, ognuno con la sua fase: fuochi d'artificio, polveri colorate (Holi), petali (Hanami),
  // flash dei fotografi (Cannes), luci calde (Oktoberfest, Diwali)
  const FUOCHI_C = ["#ffd36b", "#ff6b6b", "#7fc8ff", "#9cff8a", "#ff9ce6", "#ffffff"];
  function sparsi(X, o, tipo, k, now, P, z) {
    const pts = puntiDi(o), g = Math.max(0.55, Math.min(1.4, z / 3));
    X.save(); X.lineCap = "round";
    for (const [ll, h] of pts) {
      const p = P(ll); if (!p) continue;
      if (tipo === "holi") {
        const t = ((now / 2600 + h) % 1), r = (3 + t * 9) * g;
        X.globalAlpha = 0.5 * (1 - t); X.fillStyle = ["#ff4fa3", "#ffd23f", "#3ddc84", "#4fa3ff", "#b05cff"][Math.floor(h * 5)];
        X.beginPath(); X.arc(p[0], p[1] - t * 6 * g / k, r / k, 0, Math.PI * 2); X.fill();
      } else if (tipo === "hanami") {
        const t = ((now / 4200 + h) % 1);
        X.globalAlpha = 0.85 * Math.sin(Math.PI * t); X.fillStyle = "#ffc0d8";
        X.beginPath(); X.ellipse(p[0] + Math.sin(t * 6 + h * 9) * 6 * g / k, p[1] + (t * 14 - 7) * g / k, 2.2 * g / k, 1.2 * g / k, t * 4, 0, Math.PI * 2); X.fill();
      } else if (tipo === "cannes") {
        const t = ((now / 1300 + h) % 1);
        if (t < 0.08) { X.globalAlpha = 1 - t / 0.08; X.fillStyle = "#ffffff"; X.beginPath(); X.arc(p[0], p[1], 2.5 * g / k, 0, Math.PI * 2); X.fill(); }
      } else if (tipo === "oktoberfest") {
        const t = 0.5 + 0.5 * Math.sin(now / 500 + h * 20);
        X.globalAlpha = 0.35 + 0.45 * t; X.fillStyle = "#ffcc55"; X.beginPath(); X.arc(p[0], p[1], (1.6 + t) * g / k, 0, Math.PI * 2); X.fill();
      } else {
        // fuochi d'artificio: scoppio che si apre e svanisce, poi una pausa; colori diversi per punto
        const per = 2200 + h * 1400, t = ((now + h * 9000) % per) / per;
        if (t > 0.55) continue;
        const e = t / 0.55, R = (3 + e * 10) * g;
        X.globalAlpha = Math.max(0, 1 - e) * 0.95; X.strokeStyle = FUOCHI_C[Math.floor(h * FUOCHI_C.length)]; X.lineWidth = 1.2 / k;
        X.beginPath();
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + h * 3, x0 = p[0] + (Math.cos(a) * R * 0.5) / k, y0 = p[1] + (Math.sin(a) * R * 0.5 - 6 * g) / k; X.moveTo(x0, y0); X.lineTo(p[0] + (Math.cos(a) * R) / k, p[1] + (Math.sin(a) * R - 6 * g) / k); }
        X.stroke();
        if (tipo === "diwali" || tipo === "capodanno") { X.globalAlpha = 0.5; X.fillStyle = "#ffb347"; X.beginPath(); X.arc(p[0], p[1], 1.2 * g / k, 0, Math.PI * 2); X.fill(); }
      }
    }
    X.restore();
  }
  function fuochi(X, p, k, now, g = 1) {
    const C = ["#ffd36b", "#ff6b6b", "#7fc8ff", "#9cff8a", "#ff9ce6"];
    for (let b = 0; b < 4; b++) {
      const per = 1600 + b * 230, t = ((now + b * 517) % per) / per;
      const ox = Math.sin(b * 2.1) * 26 * g, oy = (-28 - (b % 2) * 14) * g, R = (5 + t * 20) * g;
      X.save(); X.globalAlpha = Math.max(0, 1 - t); X.strokeStyle = C[b % C.length]; X.lineWidth = 2 / k; X.lineCap = "round";
      X.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const x0 = p[0] + (ox + Math.cos(a) * R * 0.55) / k, y0 = p[1] + (oy + Math.sin(a) * R * 0.55) / k;
        X.moveTo(x0, y0); X.lineTo(p[0] + (ox + Math.cos(a) * R) / k, p[1] + (oy + Math.sin(a) * R) / k);
      }
      X.stroke(); X.restore();
    }
  }

  // mirino sul bersaglio di un'azione a tempo (web/js/adesso.js): rosso, pulsa sempre più forte verso l'impatto
  let mirini = [];
  function mirino(X, m, k, now, Pf) {
    const p = Pf(CEN[m.a]); if (!p) return;
    const resto = m.quando ? Math.max(0, new Date(m.quando) - Date.now()) : 3600e3, fretta = resto < 5 * 60e3 ? 3 : resto < 30 * 60e3 ? 2 : 1;
    const t = (now / (900 / fretta)) % 1, r = 11 / k;
    X.save(); X.strokeStyle = "#ff5a4f"; X.lineWidth = 2 / k;
    X.beginPath(); X.arc(p[0], p[1], r, 0, Math.PI * 2); X.stroke();
    X.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { X.moveTo(p[0] + dx * r * 0.45, p[1] + dy * r * 0.45); X.lineTo(p[0] + dx * r * 1.5, p[1] + dy * r * 1.5); } X.stroke();
    X.globalAlpha = 1 - t; X.beginPath(); X.arc(p[0], p[1], r * (1 + t * 1.6), 0, Math.PI * 2); X.stroke();
    X.restore();
  }

  let on = true;
  // Pf = proiezione [lon, lat] → coordinate del disegno (null se non visibile); zz = quanto siamo vicini (1 = mondo intero).
  // Mappa piatta: coordinate mondo con k = zoom. Globo (web/js/globo.js): coordinate schermo con k = 1.
  function draw(X, k, now, inFight, Pf, zz) {
    if (!on || !G.state || !M.project) return;
    aggiorna();
    const P = Pf || ((ll) => M.project(ll));
    const base = (M.state && M.state().baseK) || 1, z = zz || k / base;
    for (const m of mirini) mirino(X, m, k, now, P);
    // stretti chiusi: sempre visibili (sono notizie)
    for (const s of cache.chiusi) {
      chiuso(X, s, k, now, P);
      if (z >= 2.5) etichetta(X, P(s.ll), k, L(s.it + " chiuso", s.en + " closed"), 13, "#ff8a80", 1);
    }
    // trincee sui fronti: dal medio zoom
    if (z >= 1.8) { const a = Math.min(1, (z - 1.8) / 0.8); const sc = Pf ? Math.max(1, Math.min(2, z / 8)) : 1; for (const f of cache.fronti) if (G.state.owner[f.a] !== G.state.owner[f.b]) trincea(X, f, k / sc, a, P, now); } // da vicino le trincee crescono un poco (non troppo: sembravano disegni)
    // Andrea 22/11: "il singolo evento meno invadente ma su tutto il paese coinvolto (capodanno cinese: fuochi d'artificio
    // su tutto il territorio)". Niente simbolo grande né etichetta: piccoli effetti sparsi su tutti i territori
    // dell'impero, ognuno col suo ritmo. Il nome resta solo da molto vicino, piccolo.
    const mo = cache.mondiali;
    if (mo && has(mo[1])) sparsi(X, G.state.owner[mo[1]], "mondiali", k, now, P, z);
    for (const f of cache.feste) if (f.o != null) {
      sparsi(X, f.o, f.spr, k, now, P, z);
      if (z >= 5) { const p = P(f.ll); if (p) etichetta(X, p, k, L(f.it, f.en), 11, COL.oro, 0.85); }
    }
    // monumenti tolti (Andrea 18/11: "occupano troppo posto e incasinano la vista"); restano feste e Mondiali
  }

  const prev = M.overlay;
  M.overlay = function (X, k, now, inFight) {
    if (prev) prev(X, k, now, inFight);
    draw(X, k, now, inFight);
  };
  // animazione (stretti che pulsano, fuochi): ridisegno solo se c'è qualcosa che si muove
  let meseVisto = null;
  setInterval(() => {
    if (!on || document.hidden || !G.state) return;
    const m = meseMondo(); if (m !== meseVisto) { meseVisto = m; M.render(); return; } // cambia il mese: feste nuove
    if (cache.chiusi.length || cache.mondiali || mirini.length || cache.feste.length || cache.fronti.length) M.render();
  }, 50);

  window.GD_SIMBOLI = { draw, setMirini(l) { mirini = Array.isArray(l) ? l : []; M.render(); }, set(v) { on = !!v; M.render(); }, get on() { return on; }, MON, STADI, STRETTI, FESTE, OLIMPIADI, stato: () => (aggiorna(), cache) };
})();
