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
  ].map(([ll, ctrl, it, en]) => ({ ll, ctrl, it, en }));

  const has = (id) => G.state && G.state.owner && G.state.owner[id] != null;
  let cache = { key: "", fronti: [], chiusi: [], mondiali: null, feste: [] };

  // fronti delle guerre in corso: coppie di territori confinanti via terra con padroni in guerra tra loro
  function fronti() {
    const st = G.state, own = st.owner, out = [], visti = new Set();
    if (!G.atWar) return out;
    for (const id in own) {
      const md = META[id];
      if (!md || !md.land) continue;
      for (const y of md.land) {
        if (own[y] == null || own[y] === own[id] || y < id) continue;
        if (!G.atWar(own[id], own[y])) continue;
        const a = CEN[id], b = CEN[y];
        if (!a || !b) continue;
        const k = id + "|" + y;
        if (visti.has(k)) continue;
        visti.add(k);
        out.push({ a, b }); // centri dei due territori [lon, lat]: posizione e verso si calcolano al disegno (mappa o globo)
        if (out.length >= 80) return out;
      }
    }
    return out;
  }
  // stretto chiuso: chi lo controlla è in guerra con l'altra sponda, oppure c'è un blocco navale su una tratta dei suoi porti
  function chiusi() {
    const st = G.state, own = st.owner, out = [];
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
    for (const f of FESTE) if (f[5].includes(m) && has(f[1]) && !inGuerra(f[1])) out.push({ ll: f[0], spr: f[2], it: f[3], en: f[4], fuochi: !!f[6] });
    if (anno % 4 === 0 && (m === 6 || m === 7)) {
      const ok = OLIMPIADI.filter((c) => has(c[1]) && !inGuerra(c[1]));
      if (ok.length) { const c = ok[(anno / 4 + (G.state.season || 0)) % ok.length]; out.push({ ll: c[0], spr: "olimpiadi", it: `Olimpiadi di ${c[2]}`, en: `${c[3]} Olympics`, fuochi: true }); }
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
    const st = G.state, key = st.round + "|" + st.total + "|" + (st.fight || 0) + "|" + meseMondo();
    if (cache.key === key) return;
    cache = { key, fronti: fronti(), chiusi: chiusi(), mondiali: mondiali(), feste: feste() };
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
  function trincea(X, f, k, alpha, Pf) {
    const pa = Pf(f.a), pb = Pf(f.b);
    if (!pa || !pb) return;
    const s = 13 / k, ang = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]) + Math.PI / 2;
    X.save(); X.globalAlpha = alpha; X.translate((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2); X.rotate(ang); X.scale(s, s);
    X.beginPath(); X.moveTo(-1.2, 0); for (let i = 0; i < 6; i++) X.lineTo(-1.2 + (i + 0.5) * 0.4, i % 2 ? -0.25 : 0.25); X.lineTo(1.2, 0);
    X.strokeStyle = "#5b4630"; X.lineWidth = 0.35; X.lineCap = "round"; X.lineJoin = "round"; X.stroke();
    X.strokeStyle = "#c9a66b"; X.lineWidth = 0.14; X.stroke();
    for (let i = -1; i <= 1; i++) { X.beginPath(); X.ellipse(i * 0.7, -0.45, 0.2, 0.12, 0, 0, Math.PI * 2); X.fillStyle = "#b89b6a"; X.fill(); }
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
    if (z >= 1.8) { const a = Math.min(1, (z - 1.8) / 0.8); for (const f of cache.fronti) trincea(X, f, k, a, P); }
    // Mondiali: stadio e fuochi da medio zoom, stadio da solo anche da lontano come punto dorato
    const mo = cache.mondiali;
    if (mo) {
      const p = P(mo[0]);
      if (p && z >= 2) { const sz = Math.min(64, 26 + (z - 2) * 4); simbolo(X, p, k, sz, "stadio", 1, "stadio"); fuochi(X, p, k, now, sz / 26); if (z >= 3) etichetta(X, p, k, L(`Mondiali in ${mo[3]} · ${mo[2]}`, `World Cup in ${mo[4]} · ${mo[2]}`), 16, COL.oro, 1); }
      else if (p) { X.beginPath(); X.arc(p[0], p[1], 4 / k, 0, Math.PI * 2); X.fillStyle = COL.oro; X.fill(); }
    }
    // feste ed eventi nei paesi: come i Mondiali, disegno da medio zoom e punto dorato da lontano
    for (const f of cache.feste) {
      const p = P(f.ll);
      if (p && z >= 2) { const sz = Math.min(64, 26 + (z - 2) * 4); simbolo(X, p, k, sz, "stadio", 1, f.spr); if (f.fuochi) fuochi(X, p, k, now, sz / 26); if (z >= 3) etichetta(X, p, k, L(f.it, f.en), 16, COL.oro, 1); }
      else if (p) { X.beginPath(); X.arc(p[0], p[1], 4 / k, 0, Math.PI * 2); X.fillStyle = COL.oro; X.fill(); }
    }
    // monumenti: solo da vicino, con dissolvenza
    if (z >= 3) {
      const a = Math.min(1, (z - 3) / 1.5), size = Math.min(80, 30 + (z - 3) * 6);
      for (const m of MON) { const p = P(m[0]); if (p) { simbolo(X, p, k, size, m[1], a * (inFight ? 0.5 : 1), IDM[m[2]]); if (z >= 4) etichetta(X, p, k, L(m[2], m[3]), size * 0.35, "#ffffff", a); } }
    }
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
    if (cache.chiusi.length || cache.mondiali || mirini.length || cache.feste.some((f) => f.fuochi)) M.render();
  }, 50);

  window.GD_SIMBOLI = { draw, setMirini(l) { mirini = Array.isArray(l) ? l : []; M.render(); }, set(v) { on = !!v; M.render(); }, get on() { return on; }, MON, STADI, STRETTI, FESTE, OLIMPIADI, stato: () => (aggiorna(), cache) };
})();
