// Capitali e "foto" della capitale (Andrea 22/11: "per ogni paese un'immagine della capitale in quel momento, per vedere
// come si sviluppa la città anche in base all'anno e al regime al potere").
// Niente foto vere (diritti, peso, nessuna API): una veduta disegnata dal codice, sempre diversa per città e anno ma
// uguale per tutti gli spettatori (casualità con seme). Cambia con: anno (la città cresce, poi diventa futuristica),
// tecnologie (web/js/tecnologie.js), regime (vetro e grattacieli, blocchi e stelle rosse, cupole e minareti, palazzi
// reali, caserme e torri di guardia), clima e mare (dalla posizione), guerra (fumo) e attacchi subiti (macerie).
// API: GD_CAPITALI.nome(id) → nome della capitale · GD_CAPITALI.foto(o, opz) → <canvas> (in cache finché nulla cambia)
(function () {
  "use strict";
  const EN = (() => { try { return (localStorage.getItem("alea.lang") || (/^it\b/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { return false; } })();
  // "italiano|inglese" quando il nome cambia
  const C = {
    IDN: "Giacarta|Jakarta", MYS: "Kuala Lumpur", CHL: "Santiago", BOL: "La Paz", PER: "Lima", ARG: "Buenos Aires", CYP: "Nicosia", IND: "Nuova Delhi|New Delhi", CHN: "Pechino|Beijing",
    ISR: "Gerusalemme|Jerusalem", PSX: "Ramallah", LBN: "Beirut", ETH: "Addis Abeba|Addis Ababa", SDS: "Giuba|Juba", SOM: "Mogadiscio|Mogadishu", KEN: "Nairobi", MWI: "Lilongwe", TZA: "Dodoma",
    SYR: "Damasco|Damascus", SOL: "Hargeisa", FRA: "Parigi|Paris", SUR: "Paramaribo", GUY: "Georgetown", KOR: "Seul|Seoul", PRK: "Pyongyang", MAR: "Rabat", SAH: "El Aaiún|Laayoune", CRI: "San José",
    NIC: "Managua", COG: "Brazzaville", COD: "Kinshasa", BTN: "Thimphu", UKR: "Kiev|Kyiv", BLR: "Minsk", NAM: "Windhoek", ZAF: "Pretoria", MAF: "Marigot", SXM: "Philipsburg", OMN: "Mascate|Muscat",
    UZB: "Tashkent", KAZ: "Astana", TJK: "Dušanbe|Dushanbe", LTU: "Vilnius", BRA: "Brasília", URY: "Montevideo", MNG: "Ulan Bator|Ulaanbaatar", RUS: "Mosca|Moscow", CZE: "Praga|Prague", DEU: "Berlino|Berlin",
    EST: "Tallinn", LVA: "Riga", NOR: "Oslo", SWE: "Stoccolma|Stockholm", FIN: "Helsinki", VNM: "Hanoi", KHM: "Phnom Penh", LUX: "Lussemburgo|Luxembourg", ARE: "Abu Dhabi", BEL: "Bruxelles|Brussels",
    GEO: "Tbilisi", MKD: "Skopje", ALB: "Tirana", AZE: "Baku", KOS: "Pristina", TUR: "Ankara", ESP: "Madrid", LAO: "Vientiane", KGZ: "Biškek|Bishkek", ARM: "Erevan|Yerevan", DNK: "Copenaghen|Copenhagen",
    LBY: "Tripoli", TUN: "Tunisi|Tunis", ROU: "Bucarest|Bucharest", HUN: "Budapest", SVK: "Bratislava", POL: "Varsavia|Warsaw", IRL: "Dublino|Dublin", GBR: "Londra|London", GRC: "Atene|Athens",
    ZMB: "Lusaka", SLE: "Freetown", GIN: "Conakry", LBR: "Monrovia", CAF: "Bangui", SDN: "Khartum|Khartoum", DJI: "Gibuti|Djibouti", ERI: "Asmara", AUT: "Vienna", IRQ: "Baghdad", ITA: "Roma|Rome",
    CHE: "Berna|Bern", IRN: "Teheran|Tehran", NLD: "Amsterdam", LIE: "Vaduz", CIV: "Yamoussoukro", SRB: "Belgrado|Belgrade", MLI: "Bamako", SEN: "Dakar", NGA: "Abuja", BEN: "Porto-Novo", AGO: "Luanda",
    HRV: "Zagabria|Zagreb", SVN: "Lubiana|Ljubljana", QAT: "Doha", SAU: "Riad|Riyadh", BWA: "Gaborone", ZWE: "Harare", PAK: "Islamabad", BGR: "Sofia", THA: "Bangkok", SMR: "San Marino", HTI: "Port-au-Prince",
    DOM: "Santo Domingo", TCD: "N'Djamena", KWT: "Kuwait City", SLV: "San Salvador", GTM: "Città del Guatemala|Guatemala City", TLS: "Dili", BRN: "Bandar Seri Begawan", MCO: "Monaco", DZA: "Algeri|Algiers",
    MOZ: "Maputo", SWZ: "Mbabane", BDI: "Gitega", RWA: "Kigali", MMR: "Naypyidaw", BGD: "Dacca|Dhaka", AND: "Andorra la Vella", AFG: "Kabul", MNE: "Podgorica", BIH: "Sarajevo", UGA: "Kampala", CUB: "L'Avana|Havana",
    HND: "Tegucigalpa", ECU: "Quito", COL: "Bogotà|Bogotá", PRY: "Asunción", PRT: "Lisbona|Lisbon", MDA: "Chișinău", TKM: "Aşgabat|Ashgabat", JOR: "Amman", NPL: "Kathmandu", LSO: "Maseru", CMR: "Yaoundé",
    GAB: "Libreville", NER: "Niamey", BFA: "Ouagadougou", TGO: "Lomé", GHA: "Accra", GNB: "Bissau", GIB: "Gibilterra|Gibraltar", USA: "Washington", CAN: "Ottawa", MEX: "Città del Messico|Mexico City",
    BLZ: "Belmopan", PAN: "Panamá|Panama City", VEN: "Caracas", PNG: "Port Moresby", EGY: "Il Cairo|Cairo", YEM: "Sana'a", MRT: "Nouakchott", GNQ: "Malabo", GMB: "Banjul", HKG: "Hong Kong", CYN: "Nicosia Nord|North Nicosia",
    AUS: "Canberra", GRL: "Nuuk", FJI: "Suva", NZL: "Wellington", NCL: "Nouméa", MDG: "Antananarivo", PHL: "Manila", LKA: "Colombo", CUW: "Willemstad", ABW: "Oranjestad", BHS: "Nassau", TCA: "Cockburn Town",
    TWN: "Taipei", JPN: "Tokyo", SPM: "Saint-Pierre", ISL: "Reykjavík", PYF: "Papeete", SYC: "Victoria", KIR: "Tarawa", MHL: "Majuro", TTO: "Port of Spain", GRD: "Saint George's", VCT: "Kingstown",
    BRB: "Bridgetown", LCA: "Castries", DMA: "Roseau", MSR: "Brades", ATG: "Saint John's", KNA: "Basseterre", VIR: "Charlotte Amalie", BLM: "Gustavia", PRI: "San Juan", AIA: "The Valley", VGB: "Road Town",
    JAM: "Kingston", CYM: "George Town", BMU: "Hamilton", SHN: "Jamestown", MUS: "Khasab", MRI: "Port Louis", COM: "Moroni", STP: "São Tomé", CPV: "Praia", MLT: "La Valletta|Valletta", JEY: "Saint Helier", GGY: "Saint Peter Port",
    IMN: "Douglas", ALD: "Mariehamn", FRO: "Tórshavn", IOT: "Diego Garcia", SGP: "Singapore", NFK: "Kingston", COK: "Avarua", TON: "Nukuʻalofa", WLF: "Mata-Utu", WSM: "Apia", SLB: "Honiara", TUV: "Funafuti",
    MDV: "Malé", NRU: "Yaren", FSM: "Palikir", FLK: "Stanley", VUT: "Port Vila", NIU: "Alofi", ASM: "Pago Pago", PLW: "Ngerulmud", GUM: "Hagåtña", MNP: "Saipan", BHR: "Manama", MAC: "Macao|Macau",
    TRN: "Tiraspol", ABK: "Sukhumi", OSS: "Tskhinvali", ART: "Stepanakert", DNR: "Doneck|Donetsk", LNR: "Lugansk|Luhansk", SCO: "Edimburgo|Edinburgh", WLS: "Cardiff", CAT: "Barcellona|Barcelona",
    EUS: "Vitoria-Gasteiz", FLA: "Bruxelles|Brussels", COS: "Ajaccio", BRE: "Rennes", PAD: "Milano|Milan", SAR: "Cagliari", KUR: "Erbil", QUE: "Québec|Quebec City", TIB: "Lhasa", ETK: "Ürümqi", BIA: "Enugu",
    AMB: "Buea", CAB: "Cabinda", BOU: "Arawa", ZAN: "Zanzibar", ICH: "Groznyj|Grozny", BAL: "Quetta", TEX: "Austin", CAL: "Sacramento", HAW: "Honolulu", ALA: "Juneau", WAU: "Perth", GUF: "Caienna|Cayenne",
    MTQ: "Fort-de-France", GLP: "Basse-Terre", REU: "Saint-Denis", MYT: "Mamoudzou", CNR: "Las Palmas", CEU: "Ceuta", AZR: "Ponta Delgada", MDR: "Funchal", BES: "Kralendijk", KGD: "Kaliningrad", NAX: "Naxçıvan",
  };
  const nome = (id) => { const c = C[id]; if (!c) return null; const [i, e] = c.split("|"); return EN ? e || i : i; };

  // ---------- casualità con seme ----------
  function semeDi(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let s = seed || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c, a) => (a == null ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);

  // ---------- la veduta ----------
  // s: { id (città), anno, ideo, tech (0..1), cont, lat, mare, guerra, colpita (0 niente, 1 missile, 2 nucleare), notte }
  function dipingi(cv, s) {
    const W = cv.width, H = cv.height, X = cv.getContext("2d"), r = rng(semeDi(s.id + "|" + Math.floor(s.anno / 5)));
    const futuro = Math.max(0, Math.min(1, (s.anno - 2040) / 160)); // da metà secolo la città cambia aspetto
    const sviluppo = Math.max(0.45, Math.min(1, 0.4 + s.tech * 0.5 + futuro * 0.3));
    const freddo = Math.abs(s.lat) > 52, deserto = !freddo && Math.abs(s.lat) > 14 && Math.abs(s.lat) < 34 && (s.cont === "Africa" || s.cont === "Asia"), tropici = Math.abs(s.lat) < 20 && !deserto;
    // ora del giorno: cambia con l'anno, uguale per tutti
    const ora = s.notte != null ? s.notte : [0, 0, 1, 2][Math.floor(r() * 4)]; // 0 giorno, 1 tramonto, 2 notte
    const CIELO = [[[92, 150, 214], [186, 214, 236]], [[58, 62, 120], [244, 150, 92]], [[8, 12, 32], [30, 40, 78]]][ora];
    let cielo = CIELO;
    if (s.colpita === 2) cielo = [[70, 40, 30], [210, 120, 60]];
    else if (deserto && ora === 0) cielo = [[120, 160, 205], [228, 214, 186]];
    const g = X.createLinearGradient(0, 0, 0, H * 0.75); g.addColorStop(0, rgb(cielo[0])); g.addColorStop(1, rgb(cielo[1]));
    X.fillStyle = g; X.fillRect(0, 0, W, H);
    // sole o luna, stelle
    if (ora === 2) { for (let i = 0; i < 70; i++) { X.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; X.fillRect(r() * W, r() * H * 0.5, 1, 1); } X.fillStyle = "#f2f0e0"; X.beginPath(); X.arc(W * (0.15 + r() * 0.7), H * 0.15, 9, 0, 7); X.fill(); }
    else { const sx = W * (0.2 + r() * 0.6), sy = ora === 1 ? H * 0.52 : H * 0.14, sg = X.createRadialGradient(sx, sy, 2, sx, sy, ora === 1 ? 90 : 60); sg.addColorStop(0, ora === 1 ? "rgba(255,220,150,0.95)" : "rgba(255,255,235,0.9)"); sg.addColorStop(1, "rgba(255,220,150,0)"); X.fillStyle = sg; X.fillRect(0, 0, W, H); }
    // nubi sottili
    for (let i = 0; i < 4; i++) { X.fillStyle = ora === 2 ? "rgba(60,70,100,0.25)" : "rgba(255,255,255,0.18)"; X.beginPath(); X.ellipse(r() * W, H * (0.1 + r() * 0.25), 40 + r() * 70, 4 + r() * 5, 0, 0, 7); X.fill(); }
    const terra = H * (s.mare ? 0.78 : 0.86);
    // montagne o colline sullo sfondo
    const monti = freddo || r() < 0.4;
    X.fillStyle = rgb(mix(cielo[1], [70, 80, 95], monti ? 0.45 : 0.25));
    X.beginPath(); X.moveTo(0, terra);
    for (let x = 0; x <= W; x += 12) X.lineTo(x, terra - (monti ? 35 : 14) * (0.5 + 0.5 * Math.sin(x * 0.012 + r() * 0.4)) - r() * (monti ? 18 : 6));
    X.lineTo(W, terra); X.closePath(); X.fill();
    if (freddo && monti) { X.fillStyle = "rgba(255,255,255,0.35)"; X.fillRect(0, terra - 52, W, 8); }

    // palette dei palazzi secondo regime e clima
    const id = s.ideo;
    const PIETRA = deserto ? [196, 168, 124] : tropici ? [200, 190, 170] : [168, 164, 158];
    const notte = ora === 2, tramonto = ora === 1;
    const luce = (c, k) => (notte ? mix(c, [12, 16, 30], 0.75) : tramonto ? mix(c, [90, 60, 80], 0.25 * k) : c);
    const finestre = (x, y, w, h, colore, fitte) => {
      const fx = fitte ? 3 : 4, fy = fitte ? 4 : 6;
      for (let yy = y + 3; yy < y + h - 3; yy += fy) for (let xx = x + 2; xx < x + w - 2; xx += fx) {
        const acc = notte ? r() < 0.55 : r() < 0.12;
        if (!acc && !notte) { X.fillStyle = "rgba(20,30,45,0.35)"; X.fillRect(xx, yy, 1.4, 2); continue; }
        if (acc) { X.fillStyle = notte ? (r() < 0.8 ? "rgba(255,214,140,0.9)" : "rgba(190,220,255,0.9)") : colore; X.fillRect(xx, yy, 1.4, 2); }
      }
    };
    const grattacielo = (x, w, h, base) => {
      const vetri = id === "com" ? [150, 150, 150] : id === "isl" ? [180, 200, 210] : [120 + r() * 40, 160 + r() * 30, 200 + r() * 30].map(Math.round);
      const gg = X.createLinearGradient(x, 0, x + w, 0); gg.addColorStop(0, rgb(luce(mix(vetri, [255, 255, 255], 0.25), 1))); gg.addColorStop(0.5, rgb(luce(vetri, 1))); gg.addColorStop(1, rgb(luce(mix(vetri, [20, 30, 50], 0.5), 1)));
      X.fillStyle = gg; X.fillRect(x, base - h, w, h);
      finestre(x, base - h, w, h, "rgba(255,255,255,0.4)", true);
      if (r() < 0.5) { X.fillStyle = rgb(luce([90, 95, 105], 1)); X.fillRect(x + w / 2 - 0.6, base - h - 12 - r() * 16, 1.2, 14 + r() * 16); } // antenna
      if (notte) { X.fillStyle = "rgba(255,60,60,0.9)"; X.fillRect(x + w / 2 - 1, base - h - 2, 2, 2); }
    };
    const blocco = (x, w, h, base, c) => {
      X.fillStyle = rgb(luce(c, 1)); X.fillRect(x, base - h, w, h);
      X.fillStyle = "rgba(0,0,0,0.18)"; X.fillRect(x + w * 0.7, base - h, w * 0.3, h);
      finestre(x, base - h, w, h, "rgba(255,255,255,0.3)", false);
    };
    const cupola = (x, w, base, c, oro) => {
      const h = w * 0.55; X.fillStyle = rgb(luce(c, 1)); X.fillRect(x, base - h, w, h);
      X.fillStyle = rgb(luce(oro ? [214, 176, 72] : [120, 150, 150], 1)); X.beginPath(); X.ellipse(x + w / 2, base - h, w * 0.38, w * 0.36, 0, Math.PI, 0); X.fill();
      X.fillRect(x + w / 2 - 0.6, base - h - w * 0.36 - 6, 1.2, 6);
    };
    const minareto = (x, base, h) => { X.fillStyle = rgb(luce(mix(PIETRA, [255, 255, 255], 0.3), 1)); X.fillRect(x, base - h, 4, h); X.fillRect(x - 1.5, base - h * 0.75, 7, 2); X.beginPath(); X.moveTo(x - 1, base - h); X.lineTo(x + 2, base - h - 8); X.lineTo(x + 5, base - h); X.fill(); };
    const bandiera = (x, y, c) => { X.fillStyle = rgb(luce([70, 70, 70], 1)); X.fillRect(x, y, 1, 14); X.fillStyle = rgb(luce(c, 1)); X.fillRect(x + 1, y, 8, 5); };

    // tre piani: lontano (velato), medio, vicino
    for (const [piano, vel] of [[0, 0.55], [1, 0.25], [2, 0]]) {
      const base = terra + piano * 4;
      let x = -10 + r() * 10;
      const n = Math.round((12 + 20 * sviluppo) * (piano === 2 ? 0.7 : 1));
      const passo = (W + 20) / n;
      X.save(); X.globalAlpha = 1;
      for (let i = 0; i < n; i++) {
        const w = passo * (0.55 + r() * 0.5), hmax = (piano === 0 ? 0.68 : piano === 1 ? 0.58 : 0.4) * H;
        let h = (0.12 + r() * 0.88) * hmax * (0.35 + 0.65 * sviluppo);
        const centro = 1 - Math.abs((x + w / 2) / W - 0.5) * 1.4; // più alti al centro
        h *= 0.55 + 0.45 * Math.max(0, centro);
        const k = r();
        if (id === "com") { if (k < 0.75 || piano === 0) blocco(x, w, h * 0.8, base, mix([150, 140, 130], [110, 110, 110], r())); else grattacielo(x, w * 0.7, h, base); }
        else if (id === "isl") { if (k < 0.3 && piano > 0) { cupola(x, w * 1.1, base, PIETRA, r() < 0.5); minareto(x - 3, base, h * 0.7); } else if (k < 0.6) blocco(x, w, h * 0.5, base, PIETRA); else grattacielo(x, w * 0.8, h * 1.05, base); }
        else if (id === "mon") { if (k < 0.15 && piano === 2) { cupola(x, w * 1.6, base, mix(PIETRA, [240, 230, 210], 0.5), true); bandiera(x + w * 0.8, base - w * 1.4, [180, 30, 40]); } else if (k < 0.55) blocco(x, w, h * 0.45, base, mix(PIETRA, [230, 210, 180], 0.4)); else grattacielo(x, w * 0.8, h, base); }
        else if (id === "mil" || id === "naz") { if (k < 0.6) blocco(x, w, h * 0.6, base, [118, 120, 112]); else grattacielo(x, w * 0.7, h * 0.8, base); if (k > 0.92 && piano === 2) { X.fillStyle = rgb(luce([80, 80, 76], 1)); X.fillRect(x + w / 2, base - h * 0.9, 3, h * 0.9); X.fillRect(x + w / 2 - 4, base - h * 0.9, 11, 5); } }
        else { if (k < 0.35 * (1 - sviluppo) + 0.2) blocco(x, w, h * 0.45, base, mix(PIETRA, [200, 200, 205], r())); else grattacielo(x, w * 0.85, h, base); }
        x += passo;
      }
      if (vel) { X.fillStyle = rgb(cielo[1], vel); X.fillRect(0, 0, W, base + 1); }
      X.restore();
    }
    // simboli del regime in primo piano
    if (id === "com") { const tx = W * (0.25 + r() * 0.5); X.fillStyle = rgb(luce([150, 150, 150], 1)); X.fillRect(tx - 1.5, terra - H * 0.62, 3, H * 0.62); X.beginPath(); X.arc(tx, terra - H * 0.45, 5, 0, 7); X.fill(); stella(X, tx, terra - H * 0.66, 5, notte ? "#ff5050" : "#d22"); for (let i = 0; i < 3; i++) bandiera(W * (0.1 + 0.35 * i) + r() * 20, terra - 24, [200, 30, 30]); }
    if (id === "mil" || id === "naz") { X.strokeStyle = notte ? "rgba(255,255,220,0.25)" : "rgba(255,255,220,0.0)"; X.lineWidth = 6; for (let i = 0; i < 2; i++) { X.beginPath(); X.moveTo(W * (0.2 + 0.6 * i), terra); X.lineTo(W * (0.35 + 0.3 * i) + r() * 40, 0); X.stroke(); } for (let i = 0; i < 2; i++) bandiera(W * (0.2 + 0.5 * i), terra - 22, id === "naz" ? [40, 40, 40] : [90, 100, 60]); }
    if (id === "mon") bandiera(W * 0.5, terra - 30, [150, 20, 40]);
    // futuro: ponti tra le torri, veicoli volanti, megatorre
    if (futuro > 0.25) {
      X.strokeStyle = notte ? "rgba(150,220,255,0.55)" : "rgba(220,235,245,0.6)"; X.lineWidth = 1.2;
      for (let i = 0; i < 3 + futuro * 4; i++) { const y = terra - H * (0.2 + r() * 0.3), x0 = r() * W; X.beginPath(); X.moveTo(x0, y); X.lineTo(x0 + 30 + r() * 60, y + (r() - 0.5) * 6); X.stroke(); }
      for (let i = 0; i < 6 + futuro * 14; i++) { X.fillStyle = notte ? "rgba(140,220,255,0.95)" : "rgba(40,50,70,0.7)"; X.fillRect(r() * W, H * (0.15 + r() * 0.4), 3, 1.2); }
    }
    if (futuro > 0.6) { const mx = W * (0.3 + r() * 0.4), mw = 26; const mg = X.createLinearGradient(mx, 0, mx + mw, 0); mg.addColorStop(0, rgb(luce([200, 225, 240], 1))); mg.addColorStop(1, rgb(luce([70, 100, 130], 1))); X.fillStyle = mg; X.beginPath(); X.moveTo(mx, terra); X.lineTo(mx + mw * 0.35, 4); X.lineTo(mx + mw * 0.65, 4); X.lineTo(mx + mw, terra); X.closePath(); X.fill(); }
    // mare: acqua con riflessi
    if (s.mare) {
      const mg = X.createLinearGradient(0, terra + 6, 0, H); mg.addColorStop(0, rgb(mix(cielo[1], [20, 60, 100], 0.55))); mg.addColorStop(1, rgb(mix(cielo[0], [5, 20, 40], 0.6)));
      X.fillStyle = mg; X.fillRect(0, terra + 6, W, H - terra);
      for (let i = 0; i < 60; i++) { X.fillStyle = notte ? `rgba(255,210,140,${0.15 + r() * 0.35})` : `rgba(255,255,255,${0.1 + r() * 0.25})`; X.fillRect(r() * W, terra + 8 + r() * (H - terra - 8), 4 + r() * 10, 1); }
    } else { X.fillStyle = rgb(luce(deserto ? [150, 125, 90] : [60, 70, 55], 1)); X.fillRect(0, terra + 6, W, H - terra); }
    // vegetazione: palme ai tropici e nel deserto, alberi altrove
    for (let i = 0; i < 6; i++) {
      const x = r() * W, y = terra + 7 + (s.mare ? 0 : r() * 10);
      if (tropici || deserto) { X.strokeStyle = rgb(luce([70, 55, 40], 1)); X.lineWidth = 1.5; X.beginPath(); X.moveTo(x, y); X.quadraticCurveTo(x + 2, y - 8, x + 1, y - 16); X.stroke(); X.fillStyle = rgb(luce([40, 90, 50], 1)); for (let k = 0; k < 5; k++) { X.beginPath(); X.ellipse(x + 1 + Math.cos(k * 1.3) * 5, y - 16 + Math.sin(k * 1.3) * 1.5, 6, 1.6, k * 1.3, 0, 7); X.fill(); } }
      else if (!s.mare) { X.fillStyle = rgb(luce(freddo ? [50, 75, 60] : [45, 90, 50], 1)); X.beginPath(); X.arc(x, y - 4, 4 + r() * 3, 0, 7); X.fill(); }
    }
    // guerra: colonne di fumo; attacco subito: macerie e fuochi
    if (s.guerra || s.colpita) {
      for (let i = 0; i < (s.colpita ? 5 : 2); i++) {
        const x = W * (0.15 + r() * 0.7);
        for (let k = 0; k < 14; k++) { const y = terra - k * 9, rr = 5 + k * 1.6; X.fillStyle = `rgba(${40 + k * 4},${40 + k * 4},${44 + k * 4},${0.5 - k * 0.03})`; X.beginPath(); X.arc(x + k * k * 0.25, y, rr, 0, 7); X.fill(); }
        if (s.colpita) { const fg = X.createRadialGradient(x, terra - 3, 1, x, terra - 3, 16); fg.addColorStop(0, "rgba(255,220,120,0.95)"); fg.addColorStop(1, "rgba(255,80,20,0)"); X.fillStyle = fg; X.fillRect(x - 16, terra - 20, 32, 24); }
      }
    }
    // effetto foto: vignettatura e grana
    const vg = X.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.45)");
    X.fillStyle = vg; X.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H * 0.04; i++) { X.fillStyle = r() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)"; X.fillRect(r() * W, r() * H, 1, 1); }
  }
  function stella(X, x, y, R, col) { X.fillStyle = col; X.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? R * 0.45 : R; X.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } X.closePath(); X.fill(); }

  // ---------- dati del paese ----------
  const cache = new Map();
  // capitale dell'impero o: la sua se tiene ancora il territorio d'origine, altrimenti quella del territorio più popoloso
  function capitaleDi(o) {
    const G = window.GD && window.GD.game, own = G && G.state && G.state.owner;
    if (!own) return null;
    if (own[o] === o && C[o]) return o;
    const META = (window.GEO_DATA && window.GEO_DATA.meta) || {};
    let best = null, bp = -1;
    for (const id in own) if (own[id] === o && C[id] && (META[id] ? META[id].pop : 0) > bp) { best = id; bp = META[id] ? META[id].pop : 0; }
    return best;
  }
  // ---------- immagine della città con la situazione di adesso (Andrea 22/11) ----------
  // Base: illustrazione generata con Codex (web/img/capitali, build/capitali-ai.py): dedicata per le capitali grandi,
  // dell'area culturale per le altre (2 varianti, scelta fissa per città). Sopra, esagerando un po' per farla "parlare":
  // chi governa (bandiere e stendardi dell'impero, toni del regime), l'anno (dal 2060 droni e veicoli volanti, poi
  // torri olografiche, poi megastrutture e un anello orbitale), guerra (fumo, bagliori), missile (incendi), nucleare
  // (fungo, cielo bruciato, cenere), epidemia (foschia verde), ricostruzione (gru). In basso la data come in una foto.
  const IMG = new Map();
  function immagine(f) {
    let e = IMG.get(f);
    if (!e) { e = { img: new Image(), ok: false, attesa: [] }; e.img.onload = () => { e.ok = true; for (const fn of e.attesa.splice(0)) fn(); }; e.img.src = "img/capitali/" + f; IMG.set(f, e); }
    return e;
  }
  const SN = new Map();
  function senzaNero(img) {
    if (SN.has(img)) return SN.get(img);
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) p[i + 3] = Math.min(255, Math.max(0, (Math.max(p[i], p[i + 1], p[i + 2]) - 12) * 5));
    x.putImageData(d, 0, 0); SN.set(img, c); return c;
  }
  function baseDi(id) {
    const F = window.GD_FOTO || {};
    if (F[id]) return F[id].f;
    const M0 = (window.GEO_DATA && window.GEO_DATA.meta) || {}, sub = (M0[id] && M0[id].sub) || "", k = sub.replace(/[^A-Za-z]/g, "") || "Polynesia";
    const n = semeDi(id) % 2, a = F[`a-${k}-${n}`] || F[`a-${k}-${1 - n}`] || F[`a-Polynesia-${n}`];
    return a ? a.f : null;
  }
  const MESI = EN ? ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] : ["GEN", "FEB", "MAR", "APR", "MAG", "GIU", "LUG", "AGO", "SET", "OTT", "NOV", "DIC"];
  function effetti(X, W, H, s, r) {
    const grade = (col, a, modo) => { X.save(); X.globalCompositeOperation = modo || "source-over"; X.globalAlpha = a; X.fillStyle = col; X.fillRect(0, 0, W, H); X.restore(); };
    // toni del regime
    if (s.ideo === "com") { grade("#b0201a", 0.22, "multiply"); grade("#ff4030", 0.08, "overlay"); }
    else if (s.ideo === "isl") { grade("#c99a4a", 0.25, "multiply"); grade("#1f7a4a", 0.06, "overlay"); }
    else if (s.ideo === "mil" || s.ideo === "naz") { grade("#808080", 0.45, "saturation"); grade("#2a2f36", 0.35, "multiply"); }
    else if (s.ideo === "mon") { grade("#e0b040", 0.18, "overlay"); }
    // futuro: più va avanti l'anno, qualche drone piccolo nel cielo e una luce appena più fredda (niente sagome sopra la
    // città: le torri olografiche disegnate sopra la foto sembravano vetri appiccicati, Andrea 22/11)
    const fut = Math.max(0, Math.min(1, (s.anno - 2060) / 180));
    if (fut > 0.05) {
      for (let i = 0; i < 3 + fut * 9; i++) { const x = r() * W, y = H * (0.06 + r() * 0.24), l = 3 + r() * 5; X.strokeStyle = "rgba(255,255,255,0.3)"; X.lineWidth = 1; X.beginPath(); X.moveTo(x - l, y + 0.5); X.lineTo(x, y); X.stroke(); X.fillStyle = "rgba(20,25,35,0.85)"; X.fillRect(x - 1.5, y - 0.8, 3, 1.6); X.fillStyle = r() < 0.5 ? "#9fe6ff" : "#ff5a4a"; X.fillRect(x + 1, y - 0.5, 1, 1); }
      grade("#4fa8ff", 0.05 * fut, "overlay");
    }
    // ricostruzione: gru sulla città
    if (s.ricostr) for (let i = 0; i < 3; i++) { const x = W * (0.15 + r() * 0.7), y = H * (0.3 + r() * 0.2); X.strokeStyle = "rgba(255,200,40,0.9)"; X.lineWidth = 2; X.beginPath(); X.moveTo(x, H * 0.85); X.lineTo(x, y); X.lineTo(x + 50, y); X.moveTo(x - 14, y); X.lineTo(x, y); X.stroke(); X.lineWidth = 0.8; X.beginPath(); X.moveTo(x + 40, y); X.lineTo(x + 40, y + 24); X.stroke(); }
    // guerra e attacchi (rifatti 22/11, Andrea: "sembra una sovrapposizione, effetti scadenti"): elementi dipinti generati
    // con Codex nello stesso stile delle città (build/capitali-ai.py, fx-*): fumo su bianco fuso in "multiply" (il bianco
    // sparisce), fuoco su nero in "screen" (il nero sparisce), fungo ritagliato dal nero. Se non sono ancora caricati, si
    // ridisegna quando arrivano.
    const fx = (k) => { const F = window.GD_FOTO || {}; if (!F[k]) return null; const e = immagine(F[k].f); if (e.ok) return e.img; if (s.ridisegna) e.attesa.push(s.ridisegna); return null; };
    const metti = (img, modo, a, cx, base, h, spec) => { if (!img) return; const w = (h * img.width) / img.height; X.save(); X.globalCompositeOperation = modo; X.globalAlpha = a; X.translate(cx, base); if (spec) X.scale(-1, 1); X.drawImage(img, -w / 2, -h, w, h); X.restore(); };
    if (s.colpita === 2) {
      grade("#a04010", 0.35, "multiply"); grade("#ff8030", 0.12, "overlay");
      const x = W * (0.38 + r() * 0.24), base = H * 0.64, f = fx("fx-fungo");
      if (f) metti(senzaNero(f), "source-over", 0.92, x, base, H * 0.82, r() < 0.5);
      const g = X.createRadialGradient(x, base, 0, x, base, W * 0.35); g.addColorStop(0, "rgba(255,150,60,0.45)"); g.addColorStop(1, "rgba(255,150,60,0)"); X.save(); X.globalCompositeOperation = "screen"; X.fillStyle = g; X.fillRect(0, 0, W, H); X.restore();
      for (let i = 0; i < 90; i++) { X.fillStyle = "rgba(70,62,55,0.3)"; X.fillRect(r() * W, r() * H, 1.2, 1.2); }
    } else if (s.colpita === 1 || s.guerra) {
      // colpita: 2 colonne vicine e grandi con il fuoco alla base; solo guerra: 1-2 colonne lontane, cielo appena più cupo
      const vicino = !!s.colpita;
      grade("#40342a", vicino ? 0.25 : 0.12, "multiply");
      const n = vicino ? 2 : 1 + Math.round(r()), usati = [];
      for (let i = 0; i < n; i++) {
        let x = W * (0.12 + r() * 0.76); if (usati.some((u) => Math.abs(u - x) < W * 0.2)) x = (x + W * 0.4) % (W * 0.88) + W * 0.06; usati.push(x);
        const base = vicino ? H * (0.56 + r() * 0.06) : H * (0.48 + r() * 0.06), h = vicino ? H * (0.62 + r() * 0.12) : H * (0.36 + r() * 0.08);
        metti(fx(r() < 0.5 ? "fx-fumo-0" : "fx-fumo-1"), "multiply", vicino ? 0.85 : 0.6, x, base, h, r() < 0.5);
        metti(fx("fx-fuoco"), "screen", 0.85, x, base + h * 0.02, h * (vicino ? 0.08 : 0.06), r() < 0.5);
      }
    }
    if (s.epidemia) { grade("#5aa040", 0.18, "overlay"); const g = X.createLinearGradient(0, H * 0.5, 0, H); g.addColorStop(0, "rgba(140,190,110,0)"); g.addColorStop(1, "rgba(140,190,110,0.35)"); X.fillStyle = g; X.fillRect(0, 0, W, H); }
  }
  function bandieraSu(X, src, x, y, h, verticale) {
    const fe = window.GD && window.GD.map && window.GD.map.flagEntry ? window.GD.map.flagEntry(src) : null;
    if (!fe || !fe.ready) return false;
    if (verticale) {
      // stendardo appeso: bandiera ruotata, con ombra e asta orizzontale in alto
      const w = h * 0.42;
      X.save(); X.translate(x, y); if (!fe.sagoma) { X.fillStyle = "rgba(0,0,0,0.35)"; X.fillRect(3, 3, w, h); }
      X.translate(w, 0); X.rotate(Math.PI / 2); X.drawImage(fe.lods[256] || fe.img, 0, 0, h, w); X.restore();
      X.fillStyle = "#c9a040"; X.fillRect(x - 3, y - 2, w + 6, 3);
      return true;
    }
    const w = h * fe.ar;
    X.fillStyle = "#d9dde3"; X.fillRect(x - 1, y, 2, h * 2.6);
    for (let i = 0; i < 6; i++) { const sx = (fe.img.naturalWidth || 300) / 6; X.drawImage(fe.lods[256] || fe.img, i * (256 / 6), 0, 256 / 6 + 0.5, Math.round(256 / fe.ar), x + 1 + i * (w / 6), y + Math.sin(i * 0.9) * h * 0.06 * (i / 5), w / 6 + 0.6, h); void sx; }
    return true;
  }
  const cache2 = new Map();
  function foto(o, opz) {
    const G = window.GD.game, st = G.state, META = (window.GEO_DATA && window.GEO_DATA.meta) || {}, CEN = window.GD_CENTRI || {};
    // la città del territorio indicato (se ha una capitale), altrimenti la capitale dell'impero
    let id = opz && opz.id && C[opz.id] && st.owner[opz.id] === o ? opz.id : capitaleDi(o);
    if (!id) return null;
    const anno = 2025 + (st.round || 0);
    let ideo = "lib"; try { ideo = G.ideo(o) || "lib"; } catch (e) { /* niente */ }
    const mods = (st.mods && st.mods[o]) || [], r0 = st.round || 0, attivo = (re) => mods.some((m) => m.until >= r0 && re.test(m.label || ""));
    const colpita = attivo(/nucleare/i) ? 2 : attivo(/missile/i) ? 1 : 0;
    let guerra = false; try { guerra = G.wars ? G.wars(o).length > 0 : false; } catch (e) { /* niente */ }
    const s = { id, o, anno, ideo, guerra, colpita, epidemia: attivo(/epidemia/i), ricostr: attivo(/ricostruzione/i), flag: G.flagSrc(o), straniero: G.founder ? G.founder(o) !== id && id !== o : id !== o };
    const base = baseDi(id);
    const key = JSON.stringify(s) + "|" + base;
    if (cache2.has(key)) return cache2.get(key);
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = 360;
    cv.className = "capfoto"; cv.setAttribute("role", "img");
    const titolo = (EN ? "View of " : "Veduta di ") + nome(id) + ", " + anno;
    cv.setAttribute("aria-label", titolo);
    const disegna = () => {
      const X = cv.getContext("2d"), W = cv.width, H = cv.height, r = rng(semeDi(id + "|" + Math.floor(anno / 10)));
      const e = base && immagine(base);
      if (e && e.ok) X.drawImage(e.img, 0, 0, W, H);
      else if (e) {
        // in caricamento (telefono lento): fondo neutro, niente disegno di riserva che sembrava un'altra città (Andrea 22/11)
        const g = X.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#1c2738"); g.addColorStop(1, "#0d131d"); X.fillStyle = g; X.fillRect(0, 0, W, H);
        e.attesa.push(disegna); return;
      } else {
        const m = META[id] || {}, ll = CEN[id] || [0, 0];
        const tmp = document.createElement("canvas"); tmp.width = 360; tmp.height = 200;
        dipingi(tmp, { id, anno, ideo, tech: 0.5, cont: m.cont, lat: ll[1], mare: !!(m.sea && m.sea.length && m.sea[0][1] < 60), guerra, colpita });
        X.drawImage(tmp, 0, 0, W, H);
      }
      s.ridisegna = disegna; effetti(X, W, H, s, r);
      // bandiere di chi governa: due stendardi appesi e una bandiera in alto a destra
      const ok = bandieraSu(X, s.flag, W - 86, 18, 26, false);
      if (ok && (s.straniero || ideo === "com" || ideo === "mil" || ideo === "naz" || ideo === "isl" || ideo === "mon")) { bandieraSu(X, s.flag, 22, 0, 70, true); bandieraSu(X, s.flag, W - 54, 0, 70, true); }
      if (!ok) setTimeout(disegna, 500);
      // data come in una foto
      const m = window.GD_SITO && window.GD_SITO.mese ? window.GD_SITO.mese() : null;
      X.font = "600 15px ui-monospace, Consolas, monospace"; X.fillStyle = "rgba(255,170,60,0.95)"; X.shadowColor = "rgba(0,0,0,0.8)"; X.shadowBlur = 3;
      X.fillText((m != null ? MESI[m] + " " : "") + anno, 14, H - 14); X.shadowBlur = 0;
      // vignettatura
      const vg = X.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.4)");
      X.fillStyle = vg; X.fillRect(0, 0, W, H);
    };
    disegna();
    const sotto = s.straniero ? (EN ? ` · under ${G.name(o)}` : ` · sotto ${G.name(o)}`) : "";
    const res = { cv, id, nome: nome(id) + sotto, anno };
    cache2.set(key, res);
    if (cache2.size > 30) cache2.delete(cache2.keys().next().value);
    return res;
  }
  window.GD_CAPITALI = { nome, capitaleDi, foto, _dipingi: dipingi };
})();
