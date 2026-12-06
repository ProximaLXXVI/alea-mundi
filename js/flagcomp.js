// Alea Mundi — generatore di bandiere composte per gli stati nati in partita.
// Le unioni usano colori e figure comuni. Le ricette precedenti restano leggibili negli archivi.
(function () {
  const GD = (window.GD = window.GD || {});
  const W = 900, H = 600;
  const GOLD = "#d4a52a", GOLD_D = "#6e5110", GOLD_L = "#f2d27a", SILVER = "#dfe3e8", INK = "#2a2118";

  // ---------- utilità ----------
  const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const shade = (h, k) => "#" + rgb(h).map((v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))).toString(16).padStart(2, "0")).join("");
  const f1 = (n) => +n.toFixed(1);
  const flagSrcOf = (iso) => { const M = GD.META && GD.META[iso]; return M && M.f && window.FLAG_DATA ? window.FLAG_DATA[M.f] || null : null; };
  const palette = (iso) => ((window.GD_FLAGCOLORS || {})[iso] || []).filter((x) => x[1] >= 4).map((x) => x[0]);

  // figura araldica (Armoria) di ogni paese: simbolo nazionale o storico
  const ARM = {
    lionRampant: "GBR NLD BEL LUX CZE FIN NOR DNK BGR LKA SGP ARM SEN MKD EST LVA SWE MWI BDI COD GAB BEN ZAF TZA PRY ISL CMR IRN ETH KEN FJI HRV",
    eagle: "DEU POL AUT USA ROU IRQ SYR YEM LBY PSE JOR NGA ZMB KAZ PHL PAN PER COL CHL NAM SDN SSD GHA ISR VEN MEX EGY ECU BOL MDA SVN",
    eagleTwoHeads: "RUS SRB ALB MNE", dragonRampant: "CHN BTN VNM WLS", heron: "JPN UGA KOR", tree: "LBN GNQ CYP HND BLZ",
    palmTree: "SAU ARE KWT QAT BHR OMN HTI MDV", mapleLeaf: "CAN", harp: "IRL", thistle: "SCO", falcon: "UKR AFG",
    swan: "AUS NZL", fleurDeLis: "FRA BIH QUE", crossPattee: "GRC CHE GEO TON MLT SVK", crescent: "TUR PAK DZA TUN MYS AZE MRT COM UZB TKM BRN",
    elephant: "THA CIV LAO IND MMR KHM", camel: "MLI NER TCD SAH SOL SOM DJI", wolfRampant: "ITA SMR", bearRampant: "GRL",
    horseRampant: "MNG KGZ", castle: "ESP PRT AND", crown: "LIE MCO", lionPassant: "LSO SWZ", griffinRampant: "GTM", tower: "DOM NIC",
  };
  const ARM_REG = (sub) => /Northern Africa/.test(sub) ? ["camel", "crescent", "falcon", "palmTree", "horseRampant", "lionPassant", "scorpion", "palace", "column", "lymphad"]
    : /Africa/.test(sub) ? ["lionRampant", "elephant", "heron", "tree", "lionPassant", "rhinoceros", "crocodile", "falcon", "palmTree", "spear", "bowWithArrow", "garb", "sun", "goat", "parrot"]
    : /Eastern Asia/.test(sub) ? ["dragonRampant", "dragonPassant", "heron", "pegasus", "sunInSplendour", "pineTree", "bell", "palace", "cock", "snake"]
    : /South-Eastern Asia/.test(sub) ? ["elephant", "dragonRampant", "heron", "palace", "peacock", "palmTree", "crocodile", "lymphad", "rhinoceros", "sun"]
    : /Southern Asia/.test(sub) ? ["elephant", "lionRampant", "tower", "peacock", "rhinoceros", "palace", "sunInSplendour", "serpent", "horseRampant", "column"]
    : /Western Asia|Central Asia/.test(sub) ? ["falcon", "lionRampant", "horseRampant", "eagle", "camel", "palace", "crescent", "lionPassant", "griffinRampant", "sabresCrossed", "bowWithArrow", "column"]
    : /Europe/.test(sub) ? ["lionRampant", "eagle", "eagleTwoHeads", "tower", "fleurDeLis", "crossPattee", "griffinRampant", "stagPassant", "castle", "bearRampant", "wolfRampant", "boarRampant", "unicornRampant", "lymphad", "drakkar", "key", "oak", "owl", "rose", "harp", "bullPassant", "horseRampant", "raven", "dolphin"]
    : /South America/.test(sub) ? ["eagle", "tree", "horseRampant", "sunInSplendour", "palmTree", "parrot", "falcon", "caravel", "garb", "compassRose"]
    : /America|Caribbean/.test(sub) ? ["palmTree", "heron", "falcon", "eagle", "caravel", "dolphin", "parrot", "anchor", "lighthouse", "sun", "shipWheel"]
    : /Australia|Melanesia|Micronesia|Polynesia/.test(sub) ? ["swan", "heron", "palmTree", "dolphin", "drakkar", "compassRose", "shipWheel", "anchor", "estoile", "salmon"]
    : ["lionRampant", "eagle", "tower", "griffinRampant", "castle", "stagPassant"];
  const ARM_ANY = ["lionRampant", "eagle", "griffinRampant", "tower", "stagPassant", "horseRampant", "falcon", "castle", "dolphin", "owl", "key", "oak", "pegasus", "unicornRampant", "bullPassant", "anchor", "bell", "compassRose"];
  const armName = (iso, t) => {
    for (const k in ARM) if (iso && ARM[k].split(" ").includes(iso)) return k;
    const md = iso && GD.META && GD.META[iso];
    if (md) { const pool = ARM_REG(md.sub || ""); return pool[hash(iso) % pool.length]; }
    return t === "mon" ? "crown" : t === "isl" ? "crescent" : t === "com" ? "gear" : "tower";
  };

  // ---------- ricetta (piccola, salvabile) ----------
  const POOLS = {
    union: [8, 3, 4, 12, 2, 1, 8, 15, 21, 24, 18, 15, 21, 24], com: [11, 3, 4, 12, 11, 13, 20, 22, 14], isl: [6, 7, 11, 4, 17, 16, 20, 17, 19],
    mil: [10, 3, 11, 12, 13, 22, 23, 18], naz: [1, 10, 6, 5, 10, 9, 13, 23, 22, 16],
    mon: [1, 2, 5, 6, 1, 9, 16, 18, 23, 17, 14], rep: [2, 4, 5, 12, 7, 3, 9, 14, 16, 19, 20, 22, 18],
    teo: [5, 5, 18], mod: [4, 7, 12, 14, 19, 20, 22],
  };
  const TIPI_GOVERNO = { O: "rep", V: "mon", K: "mon", T: "teo", L: "isl", B: "rep", N: "naz",
    Y: "mil", P: "rep", H: "mod", Z: "mod", S: "mod", W: "mod", U: "mod" };
  function typeOf(name, gov, ideo) {
    if (Object.hasOwn(TIPI_GOVERNO, gov)) return TIPI_GOVERNO[gov];
    if (gov === "C") return "com";
    if (gov === "I" || gov === "E" || /^(Califfato|Emirato|Repubblica Islamica)/.test(name)) return "isl";
    if (gov === "G") return "mil";
    if (gov === "D") return ideo === "naz" ? "naz" : "mil";
    if (gov === "M" || gov === "A" || /^(Nuovo )?(Impero|Regno|Regni|Zarato|Sultanato)/.test(name)) return "mon";
    return "rep";
  }
  // info = { members: [iso…] (fondatore per primo), gov, ideo, union }
  function recipeV1(name, info) {
    const R = rng(hash(name));
    const m = [];
    for (const iso of info.members || []) if (!m.includes(iso) && flagSrcOf(iso)) m.push(iso);
    const t = typeOf(name, info.gov, info.ideo);
    const pool = info.union && m.length > 1 && t !== "teo" && t !== "mod" ? POOLS.union : POOLS[t];
    let comp = pool[Math.floor(R() * pool.length)];
    if (comp === 8 && m.length < 2) comp = 1;
    const cols = [];
    for (const iso of m.slice(0, 4)) for (const c of palette(iso).slice(0, 3)) if (cols.every((x) => dist(x, c) > 60)) cols.push(c);
    for (const c of ["#ffffff", GOLD, "#1b2a4a"]) if (cols.length < 3 && cols.every((x) => dist(x, c) > 60)) cols.push(c);
    return { v: 1, comp, t, m: m.slice(0, 4), cols: cols.slice(0, 5), r: Math.floor(R() * 1e9) };
  }

  const IMPIANTI_UNIONE = {
    verticale: "ITA FRA MEX IRL BEL ROU MDA TCD CIV GIN MLI SEN NGA PER CAN GTM AND MNG VAT BRB",
    bifascia: "POL UKR IDN MCO SGP BFA HTI LIE SMR",
    fasce: "AUT LVA ESP DEU LTU EST NLD LUX RUS BGR HUN SRB SVN SVK HRV PRY ARG BOL COL ECU VEN GHA ETH GAB RWA TJK UZB BLR ARM AZE IRN IND EGY SYR IRQ YEM LBY THA CRI HND NIC SLV KHM KEN UGA BWA GMB LSO STP SLE ZWE MUS MWI LBN",
    cantone: "GBR AUS NZL FJI USA MYS LBR TWN TGO CHL TUV TON GRC URY WSM",
    triangolo: "CUB PHL CZE JOR PSE SDN SSD ZAF PRK DJI COM GNQ VUT KWT BHS ERI MOZ TLS",
    diagonale: "TZA COD NAM COG TTO BRN KNA SLB PNG BTN BIH SYC",
    croce: "DNK FIN ISL NOR SWE FRO ALA",
    disco: "JPN BGD PLW KOR LAO BRA BDI NER GRL",
    denti: "QAT BHR",
  };
  const impiantoUnione = (iso) => Object.entries(IMPIANTI_UNIONE)
    .find(([, paesi]) => paesi.split(" ").includes(iso))?.[0] || "campo";
  const NOMI_IMPIANTI = {
    verticale: "Tricolore verticale", bifascia: "Fasce del fondatore", fasce: "Fasce del fondatore",
    cantone: "Insegna con cantone d’unione", triangolo: "Triangolo all’asta", diagonale: "Divisione diagonale",
    croce: "Croce nordica", disco: "Disco del fondatore", denti: "Partizione dentata", campo: "Campo con emblema comune",
  };
  const NOMI_STELLE = { cerchio: "stelle in cerchio", arco: "stelle in arco", griglia: "stelle a griglia", costellazione: "costellazione" };
  const SIMBOLI_MODERNI = { W: "anello", Z: "griglia", U: "esagono" };
  const CHIARO_UNIONE = "#f8f2de", SCURO_UNIONE = "#182740";

  // La composizione della federazione, non l'ordine di adesione, identifica questi disegni.
  const DISEGNI_UNIONE = {
    'GMB SEN': ['fiumi', 'Fascia fluviale con filetti bianchi', ['#ce1126', '#0c1c8c', '#178a48']],
    'KHM LAO THA VNM': ['mekong', 'Campo blu e fasce rosse con emblema dorato', ['#1a3270', '#ce1126', '#ffd447']],
    'CZE POL SVK': ['panslavo', 'Tricolore panslavo e triangolo all’asta', ['#ffffff', '#14529c', '#d21e35']],
  };

  const DISEGNO_NORD_EUROPA = ['nord', 'Insegna blu con cantone d’unione', ['#18417d', '#17734b', '#a62438']];
  function disegnoUnione(nome, membri) {
    if (String(nome).trim().toLowerCase() === 'federazione del nord europa' && membri.includes('GBR')) {
      return DISEGNO_NORD_EUROPA;
    }
    return DISEGNI_UNIONE[[...new Set(membri)].sort().join(' ')];
  }

  function ricettaUnione(name, info) {
    const m = [...new Set(info.members || [])], fondatore = m[0];
    const r = hash(String(name || "").normalize("NFC").replace(/[’‘`´]/g, "'").replace(/\s+/g, " ").trim().toLowerCase() + "|" + fondatore);
    const disegno = disegnoUnione(name, m);
    if (disegno) {
      const [forma, modello, cols] = disegno;
      return { v: 5, m, modello, forma, stelle: 'griglia', cols: [...cols], r };
    }
    const coloriFondatore = palette(fondatore), primario = coloriFondatore[0] || SCURO_UNIONE;
    const coloriMembri = m.slice(1).flatMap((iso) => palette(iso).slice(0, 3));
    const colori = [...coloriFondatore, ...coloriMembri];
    const partner = coloriMembri.filter((c) => dist(c, primario) > 120 && lum(c) > 0.24 && lum(c) < 0.79);
    const secondario = partner.length ? partner[(r >>> 5) % partner.length] :
      colori.find((c) => dist(c, primario) > 115) || (lum(primario) > 0.52 ? SCURO_UNIONE : CHIARO_UNIONE);
    const terzo = colori.find((c) => dist(c, primario) > 80 && dist(c, secondario) > 80) ||
      (lum(secondario) > 0.55 ? SCURO_UNIONE : CHIARO_UNIONE);
    const simbolo = SIMBOLI_MODERNI[info.gov];
    const forma = simbolo ? "moderno" : impiantoUnione(fondatore);
    const opzioni = forma === "cantone" ? ["griglia", "costellazione"] : ["cerchio", "arco", "costellazione", "griglia"];
    const stelle = m.length > 6 || fondatore === "ITA" ? (forma === "cantone" ? "griglia" : "cerchio") : opzioni[(r >>> 3) % opzioni.length];
    const modello = simbolo ? "Campo unito con " + simbolo : NOMI_IMPIANTI[forma] + " · " +
      (m.length > 18 ? "stella comune" : m.length <= 1 ? "stella" : NOMI_STELLE[stelle]);
    if (forma === "verticale" && coloriFondatore.length) {
      // Andrea 01/12: due federazioni con fondatori diversi (Italia, Nigeria) uscivano identiche (verde-rosso-bianco),
      // perché la fascia centrale prendeva il colore di un membro. Ora i lati e il centro sono quelli del fondatore.
      const fc = coloriFondatore.slice(0, 3);
      const centro = fc.slice().sort((x, y) => lum(y) - lum(x))[0];
      const lati = fc.filter((c) => c !== centro);
      const sinistra = lati[0] || primario, destra = lati[1] || lati[0] || primario;
      return { v: 5, m, modello, forma, stelle, simbolo, cols: [sinistra, centro, destra], acc: secondario, r };
    }
    return { v: 5, m, modello, forma, stelle, simbolo, cols: [primario, secondario, terzo], r };
  }

  function disegnaUnione(rec, options) {
    const [a, b, c] = rec.cols;
    const rect = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    const path = (p, fill) => `<path d="${p}" fill="${fill}"/>`;
    const circle = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`;
    const star = (x, y, radius, fill) => path(Array.from({ length: 10 }, (_, i) => {
      const ang = Math.PI * i / 5 - Math.PI / 2, r = radius * (i % 2 ? 0.46 : 1);
      return `${i ? "L" : "M"}${f1(x + r * Math.cos(ang))} ${f1(y + r * Math.sin(ang))}`;
    }).join("") + "Z", fill);
    const contrasto = (fondo, altro) => Math.abs(lum(fondo) - lum(altro)) >= 0.44 ? altro :
      lum(fondo) > 0.53 ? SCURO_UNIONE : CHIARO_UNIONE;
    const n = Math.max(1, rec.m.length), scarto = rec.r % 4;
    function stelle(cx, cy, w, h, fondo, candidato) {
      const col = contrasto(fondo, candidato), r = Math.min(w, h) / 2;
      if (n === 1 || n > 18) return star(cx, cy, r * (0.67 + (n % 7) * 0.035), col);
      const punti = [];
      if (rec.stelle === "cerchio" || rec.stelle === "arco") {
        const cerchio = rec.stelle === "cerchio", span = cerchio ? Math.PI * 2 : Math.PI * 0.82;
        const primo = cerchio ? -Math.PI / 2 : -Math.PI / 2 - span / 2;
        const raggio = r * 0.73;
        const size = Math.min(r * 0.42, raggio * Math.sin(span / (2 * (cerchio ? n : n - 1))) * 0.88);
        for (let i = 0; i < n; i++) {
          const ang = primo + span * i / (cerchio ? n : n - 1);
          punti.push([cx + raggio * Math.cos(ang), cy + (cerchio ? 0 : r * 0.4) + raggio * Math.sin(ang), size]);
        }
      } else if (rec.stelle === "costellazione" && n <= 6) {
        const xy = [[-0.7, 0.16], [0.46, -0.39], [-0.08, -0.68], [0.6, 0.43], [-0.43, 0.65], [0.11, 0.14]];
        for (const [x, y] of xy.slice(0, n)) punti.push([cx + x * w * 0.43, cy + y * h * 0.48, r * 0.27]);
      } else {
        const righe = n <= 3 ? 1 : Math.ceil(n / 6) + Number(n <= 6), colonne = Math.ceil(n / righe);
        for (let row = 0; row < righe; row++) {
          const count = Math.floor(n / righe) + Number(row < n % righe);
          for (let j = 0; j < count; j++) punti.push([
            cx + (j + 0.5 - count / 2) * w / colonne, cy + (row + 0.5 - righe / 2) * h / righe,
            Math.min(w / colonne, h / righe) * 0.39,
          ]);
        }
      }
      return punti.map(([x, y, size]) => star(x, y, size, col)).join("");
    }

    let body;
    switch (rec.forma) {
      case "moderno": {
        const size = 118 + (n % 9) * 5, col = contrasto(a, c);
        const simboli = {
          anello: () => circle(450, 300, size, col) + circle(450, 300, size * 0.67, a),
          griglia: () => Array.from({ length: 9 }, (_, i) =>
            rect(450 + (i % 3 - 1) * size * 0.73 - size / 4, 300 + (Math.floor(i / 3) - 1) * size * 0.73 - size / 4,
              size * 0.5, size * 0.5, col)).join(""),
          esagono: () => {
            const esagono = (r) => Array.from({ length: 6 }, (_, i) => {
              const ang = Math.PI * (i - 0.5) / 3;
              return `${i ? "L" : "M"}${f1(450 + r * Math.cos(ang))} ${f1(300 + r * Math.sin(ang))}`;
            }).join("") + "Z";
            return path(esagono(size * 1.15), col) + path(esagono(size * 0.59), a) + path(esagono(size * 0.27), col);
          },
        };
        body = rect(0, 0, W, H, a) + simboli[rec.simbolo]();
        break;
      }
      case 'fiumi':
        body = rect(0, 0, W, H, a) + rect(0, 370, W, 230, c) + rect(0, 190, W, 220, '#ffffff') +
          rect(0, 212, W, 176, b) + stelle(445, 300, 240, 150, b, '#ffffff');
        break;
      case 'mekong':
        body = rect(0, 0, W, H, a) + rect(0, 0, W, 115, b) + rect(0, 485, W, 115, b) +
          path('M0 115H220L363 300 220 485H0Z', b) + stelle(580, 300, 330, 254, a, c);
        break;
      case 'panslavo':
        body = rect(0, 0, W, H, a) + rect(0, 160, W, 240, b) + rect(0, 400, W, 200, c) +
          path('M0 0L620 300 0 600Z', b) + stelle(210, 300, 315, 184, b, a);
        break;
      case 'nord':
        body = rect(0, 0, W, H, a) + rect(0, 465, W, 135, c) + rect(0, 0, 495, 320, b) +
          stelle(248, 160, 410, 260, b, '#ffffff');
        break;
      case "verticale": {
        const lato = 225 + scarto * 11;
        body = rect(0, 0, W, H, b) + rect(0, 0, lato, H, a) + rect(W - lato, 0, lato, H, c) +
          stelle(450, 300, W - 2 * lato - 26, 356, b, rec.acc || a);
        break;
      }
      case "bifascia": {
        const disco = 145 + scarto * 13, x = 340 + scarto * 56, fascia = 270 + scarto * 20;
        body = rect(0, 0, W, H, a) + rect(0, fascia, W, H - fascia, c) +
          circle(x, fascia, disco, b) + stelle(x, fascia, disco * 1.69, disco * 1.69, b, a);
        break;
      }
      case "fasce": {
        const bordo = 120 + scarto * 17, x = 304 + scarto * 94;
        body = rect(0, 0, W, H, b) + rect(0, 0, W, bordo, a) + rect(0, H - bordo, W, bordo, c) +
          stelle(x, 300, 490, H - 2 * bordo - 22, b, a);
        break;
      }
      case "cantone": {
        const cw = 495 + scarto * 19, ch = 320 + scarto * 13;
        body = rect(0, 0, W, H, a) + rect(0, 465, W, 135, c) + rect(0, 0, cw, ch, b) +
          stelle(cw / 2, ch / 2, cw * 0.85, ch * 0.83, b, a);
        break;
      }
      case "triangolo": {
        const punta = 484 + scarto * 25;
        body = rect(0, 0, W, H, a) + rect(0, 300, W, 300, b) +
          path(`M0 0L${punta} 300 0 600Z`, c) + stelle(punta * 0.27, 300, punta * 0.44, 230, c, a);
        break;
      }
      case "diagonale":
        body = rect(0, 0, W, H, a) + path("M900 0V600H0Z", c) +
          path("M0 502L760 0H900V98L140 600H0Z", b) + stelle(213, 184, 295, 251, a, b);
        break;
      case "croce": {
        const x = 307, wi = 128 + scarto * 12;
        body = rect(0, 0, W, H, a) + rect(0, 300-wi/2, W, wi, c) + rect(x-wi/2, 0, wi, H, c) +
          rect(0, 260, W, 80, b) + rect(x-40, 0, 80, H, b) +
          stelle(x, 300, wi - 6, wi - 6, b, a);
        break;
      }
      case "denti": {
        const x = 320 + scarto * 20;
        const denti = Array.from({ length: 6 }, (_, i) => `L${x + 80} ${i * 100 + 50}L${x} ${(i + 1) * 100}`).join("");
        body = rect(0, 0, W, H, a) + path(`M0 0H${x}${denti}H0Z`, b) +
          stelle(645, 300, 345, 320, a, c);
        break;
      }
      case "disco": {
        const radius = 150 + scarto * 16;
        body = rect(0, 0, W, H, b) + circle(450, 300, radius + 24, c) + circle(450, 300, radius, a) +
          stelle(450, 300, radius * 1.67, radius * 1.67, a, b);
        break;
      }
      default: {
        const x = 360 + scarto * 60, radius = 169 + scarto * 8;
        body = rect(0, 0, W, H, b) + circle(x, 300, radius, a) +
          stelle(x, 300, radius * 1.73, radius * 1.73, a, c);
      }
    }
    const w = options?.width || W, h = options?.height || H;
    return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${W} ${H}">${body}</svg>`);
  }

  // ---------- disegno ----------
  let derived, revised;
  function derivation() {
    if (!derived && window.GD_FLAGDERIVATA && window.GD_FLAGDERIVATA_DATI) {
      derived = window.GD_FLAGDERIVATA.fromData(window.GD_FLAGDERIVATA_DATI, window.GD_FLAGCOLORS || {}, window.ARMORIA);
    }
    return derived;
  }
  function recipe(name, info, options) {
    name = info.flagName || name;
    if (options?.storiche !== false) {
      const match = window.GD_BANDIERE_MATCH?.corrispondenza(name, info);
      if (match) return { v: 7, file: match.voce.svg, id: match.voce.id };
    }
    if (info.territori?.length && info.members?.length && window.GD_BANDIERE_NUOVE) {
      return window.GD_BANDIERE_NUOVE.ricetta(name, info);
    }
    const updated = revision();
    const storico = updated?.insegnaStorica(name, info.members?.[0], info.gov);
    const personale = info.personale && ["M", "A", "V", "K"].includes(info.gov);
    if (!storico && !personale && (info.bandieraUnione || info.union || ["pact", "dual"].includes(info.origin) ||
      ["F", "U", "W", "Z"].includes(info.gov))) return ricettaUnione(name, info);
    const deriver = updated || derivation();
    const members = info.members?.slice(0, 4);
    if (!members?.length || !deriver || !members.every(deriver.known)) return recipeV1(name, info);
    return { v: updated ? 4 : 3, nome: String(name || ""), info: {
      members, gov: info.gov, union: !!info.union, origin: info.origin,
      ...(updated && updated.known(info.protector) ? { protector: info.protector } : {}),
    } };
  }

  function revision() {
    if (!revised && window.GD_FLAGDERIVATA_V4 && window.GD_FLAGDERIVATA_DATI) {
      revised = window.GD_FLAGDERIVATA_V4.fromData(window.GD_FLAGDERIVATA_DATI, window.GD_FLAGCOLORS || {});
    }
    return revised;
  }
  function render(rec, options) {
    if (rec.v === 7) return "bandiere-storiche/" + rec.file;
    if (rec.v === 6) return window.GD_BANDIERE_NUOVE.disegna(rec, options);
    if (rec.v === 5) return disegnaUnione(rec, options);
    if (rec.v === 3 || rec.v === 4) {
      const deriver = rec.v === 4 ? revision() : derivation();
      if (deriver && rec.info.members.every(deriver.known)) return deriver.derive(rec, options).uri;
      return render(recipeV1(rec.nome, rec.info));
    }
    const R = rng(rec.r || 1);
    let uid = 0;
    const id = (p) => `${p}${++uid}`;
    const defs = [];
    const m = rec.m.length ? rec.m : [];
    const C = rec.cols.slice();
    const a = C[0], b = C[1] || "#ffffff", c = C[2] || GOLD, d = C[3] || shade(a, -0.35);
    const light = (x) => lum(x) > 0.6;
    const img = (iso, x, y, w, h, clip) => { const s = flagSrcOf(iso); return s ? `<image href="${s}" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" preserveAspectRatio="none"${clip ? ` clip-path="url(#${clip})"` : ""}/>` : `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${a}"${clip ? ` clip-path="url(#${clip})"` : ""}/>`; };
    const clip = (inner) => { const k = id("c"); defs.push(`<clipPath id="${k}">${inner}</clipPath>`); return k; };
    const rect = (x, y, w, h, fill, extra = "") => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${fill}"${extra}/>`;
    const stripesH = (cols, y0 = 0, h = H, x0 = 0, w = W) => cols.map((col, i) => rect(x0, y0 + (i * h) / cols.length, w, h / cols.length + 0.6, col)).join("");
    const goldLine = (x1, y1, x2, y2, wd = 10) => `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${GOLD_D}" stroke-width="${wd + 4}"/><path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${GOLD}" stroke-width="${wd}"/>`;

    // figura Armoria per un membro dentro QUESTA bandiera: ogni figura una volta sola (prima: quattro elefanti).
    // chiave "ISO" o "ISO#2" (lo stesso membro ripetuto in un altro quarto prende un'altra figura della sua regione)
    const armFig = new Map(), armUsed = new Set();
    const armOf = (key) => {
      if (key == null) return armName(null, rec.t);
      if (armFig.has(key)) return armFig.get(key);
      const iso = String(key).split("#")[0], md = GD.META && GD.META[iso];
      let nm = armName(iso, rec.t);
      if (armUsed.has(nm) || key !== iso) {
        const pool = (md ? ARM_REG(md.sub || "") : []).concat(ARM_ANY), h = hash(key);
        nm = null;
        for (let i = 0; i < pool.length && !nm; i++) { const c = pool[(h + i) % pool.length]; if (!armUsed.has(c)) nm = c; }
        nm = nm || armName(iso, rec.t);
      }
      armFig.set(key, nm); armUsed.add(nm);
      return nm;
    };

    // --- figure araldiche: stemma vero del paese (a colori) o figura simbolica ricolorata (duotono, con i dettagli) ---
    const EMB = window.GD_EMBLEMS || { own: {}, fig: {} };
    const filt = {};
    const duo = (light) => {
      if (filt[light]) return filt[light];
      const k = id("f"), dk = rgb(shade(light, -0.72)), lt = rgb(light), t = (i) => `${(dk[i] / 255).toFixed(3)} ${(lt[i] / 255).toFixed(3)}`;
      defs.push(`<filter id="${k}" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="table" tableValues="${t(0)}"/><feFuncG type="table" tableValues="${t(1)}"/><feFuncB type="table" tableValues="${t(2)}"/></feComponentTransfer></filter>`);
      return (filt[light] = k);
    };
    // colore del campo e della figura per un paese: campo = colore principale, figura = colore che stacca di più
    const tinct = (iso) => {
      const p = palette(iso), field = p[0] || a;
      const opts = [GOLD, "#ffffff", ...p.slice(1), "#1c1c1c"];
      let best = opts[0], bd = -1;
      for (const o of opts) { const dd = dist(o, field) + (o === GOLD || o === "#ffffff" ? 40 : 0); if (dd > bd) { bd = dd; best = o; } }
      return { field, fig: best };
    };
    const chargeOf = (iso) => {
      if (EMB.own[iso]) return { own: EMB.own[iso] };
      // nessun simbolo noto: figura tipica della regione, sempre la stessa per lo stesso paese
      const md = iso && GD.META && GD.META[iso], sub = (md && md.sub) || "";
      const pool = /Northern Africa/.test(sub) ? ["hawk", "crescent", "eagle"] : /Africa/.test(sub) ? ["lion", "crane", "tree", "eagle", "hawk"]
        : /Eastern Asia/.test(sub) ? ["dragon", "crane"] : /South-Eastern Asia/.test(sub) ? ["dragon", "temple", "crane"] : /Southern Asia/.test(sub) ? ["wheel", "lion", "temple"]
        : /Western Asia|Central Asia/.test(sub) ? ["hawk", "lion", "eagle"] : /Europe/.test(sub) ? ["lion", "eagle", "eagle2", "tower", "fleur", "cross"]
        : /South America/.test(sub) ? ["eagle", "tree", "crane"] : /America|Caribbean/.test(sub) ? ["tree", "crane", "hawk", "eagle"]
        : /Australia|Melanesia|Micronesia|Polynesia/.test(sub) ? ["swan", "crane", "tree", "trident"] : null;
      if (pool && md) return { fig: pool[hash(iso) % pool.length] };
      return { fig: rec.t === "mon" ? "crown" : rec.t === "isl" ? "crescent" : rec.t === "teo" ? "cross" : rec.t === "com" ? "cog" : "tower" };
    };
    // disegna la figura di un paese dentro il riquadro (x, y, w, h); col = colore della figura ricolorata
    function charge(iso, x, y, w, h, col, opt = {}) {
      const AC = window.ARMORIA_CHARGES;
      if (AC && !(opt.own && EMB.own[iso])) {
        const nm = opt.arm || armOf(opt.key || iso), g = AC[nm];
        if (g) {
          // ingombro vero della figura (armoria-bbox.js): riempie il riquadro senza uscire
          const bb = (window.ARMORIA_BBOX || {})[nm] || [50, 50, 100, 100], pad = Math.max(bb[2], bb[3]) * 0.04;
          const vb = [bb[0] - pad, bb[1] - pad, bb[2] + 2 * pad, bb[3] + 2 * pad];
          return `<svg x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" viewBox="${vb.map(f1).join(" ")}" preserveAspectRatio="xMidYMid meet"><g fill="${col}" stroke="#000"${opt.flip ? ` transform="translate(${f1(2 * (bb[0] + bb[2] / 2))} 0) scale(-1 1)"` : ""}>${g.replace(' id="@"', "")}</g></svg>`;
        }
      }
      const ch = opt.fig ? { fig: opt.fig } : chargeOf(iso);
      const fit = (ar) => { let fw = w, fh = w / ar; if (fh > h) { fh = h; fw = h * ar; } return [x + (w - fw) / 2, y + (h - fh) / 2, fw, fh]; };
      const flip = opt.flip ? (bx, bw) => ` transform="translate(${f1(2 * bx + bw)} 0) scale(-1 1)"` : () => "";
      if (ch.own && !opt.tint) { const [fx, fy, fw, fh] = fit(ch.own.ar); return `<image href="${ch.own.s}" x="${f1(fx)}" y="${f1(fy)}" width="${f1(fw)}" height="${f1(fh)}"${flip(fx, fw)}/>`; }
      const src = ch.own || EMB.fig[ch.fig];
      if (src) { const [fx, fy, fw, fh] = fit(src.ar); return `<image href="${src.s}" x="${f1(fx)}" y="${f1(fy)}" width="${f1(fw)}" height="${f1(fh)}" filter="url(#${duo(col)})"${flip(fx, fw)}/>`; }
      const s = Math.min(w, h), cx = x + w / 2, cy = y + h / 2;
      if (ch.fig === "fleur") return fleur(cx, cy, s * 0.95, col);
      if (ch.fig === "cross") return `<path d="M${f1(cx - s * 0.11)} ${f1(cy - s * 0.45)}h${f1(s * 0.22)}v${f1(s * 0.34)}h${f1(s * 0.34)}v${f1(s * 0.22)}h${f1(-s * 0.34)}v${f1(s * 0.34)}h${f1(-s * 0.22)}v${f1(-s * 0.34)}h${f1(-s * 0.34)}v${f1(-s * 0.22)}h${f1(s * 0.34)}Z" fill="${col}" stroke="${shade(col, -0.6)}" stroke-width="2"/>`;
      if (ch.fig === "crescent") return crescent(cx - s * 0.05, cy, s * 0.42, col);
      if (ch.fig === "cog") return cog(cx, cy, s * 0.36, col);
      if (ch.fig === "crown") return crown(cx, cy + s * 0.32, s * 0.85);
      return tower(cx, cy + s * 0.45, s * 0.7, col);
    }
    function fleur(cx, cy, s, col) {
      const u = (v) => f1(cx + v * s), v = (q) => f1(cy + q * s);
      const d = `M${u(0)} ${v(-0.5)}C${u(0.13)} ${v(-0.33)} ${u(0.13)} ${v(-0.12)} ${u(0.04)} ${v(0.06)}L${u(-0.04)} ${v(0.06)}C${u(-0.13)} ${v(-0.12)} ${u(-0.13)} ${v(-0.33)} ${u(0)} ${v(-0.5)}Z` +
        `M${u(0.05)} ${v(0.04)}C${u(0.12)} ${v(-0.2)} ${u(0.42)} ${v(-0.26)} ${u(0.42)} ${v(-0.05)}C${u(0.42)} ${v(0.07)} ${u(0.32)} ${v(0.1)} ${u(0.26)} ${v(0.02)}C${u(0.3)} ${v(0.1)} ${u(0.2)} ${v(0.16)} ${u(0.08)} ${v(0.1)}Z` +
        `M${u(-0.05)} ${v(0.04)}C${u(-0.12)} ${v(-0.2)} ${u(-0.42)} ${v(-0.26)} ${u(-0.42)} ${v(-0.05)}C${u(-0.42)} ${v(0.07)} ${u(-0.32)} ${v(0.1)} ${u(-0.26)} ${v(0.02)}C${u(-0.3)} ${v(0.1)} ${u(-0.2)} ${v(0.16)} ${u(-0.08)} ${v(0.1)}Z` +
        `M${u(-0.2)} ${v(0.08)}H${u(0.2)}V${v(0.16)}H${u(-0.2)}Z` +
        `M${u(-0.04)} ${v(0.16)}L${u(-0.1)} ${v(0.42)}C${u(-0.02)} ${v(0.36)} ${u(0.02)} ${v(0.36)} ${u(0.1)} ${v(0.42)}L${u(0.04)} ${v(0.16)}Z`;
      return `<path d="${d}" fill="${col}" stroke="${shade(col, -0.6)}" stroke-width="${f1(s * 0.012 + 1)}"/>`;
    }

    // --- forme dello scudo ---
    const heater = (cx, y0, w, h) => { const x0 = cx - w / 2, x1 = cx + w / 2; return `M${f1(x0)} ${f1(y0)}H${f1(x1)}V${f1(y0 + h * 0.5)}C${f1(x1)} ${f1(y0 + h * 0.82)} ${f1(cx + w * 0.2)} ${f1(y0 + h * 0.93)} ${f1(cx)} ${f1(y0 + h)}C${f1(cx - w * 0.2)} ${f1(y0 + h * 0.93)} ${f1(x0)} ${f1(y0 + h * 0.82)} ${f1(x0)} ${f1(y0 + h * 0.5)}Z`; };
    const arch = (cx, y0, w, h) => { const x0 = cx - w / 2, x1 = cx + w / 2; return `M${f1(x0)} ${f1(y0 + h)}V${f1(y0 + h * 0.4)}C${f1(x0)} ${f1(y0 + h * 0.14)} ${f1(cx - w * 0.12)} ${f1(y0 + h * 0.06)} ${f1(cx)} ${f1(y0)}C${f1(cx + w * 0.12)} ${f1(y0 + h * 0.06)} ${f1(x1)} ${f1(y0 + h * 0.14)} ${f1(x1)} ${f1(y0 + h * 0.4)}V${f1(y0 + h)}Z`; };

    // scudo araldico disegnato da Armoria: un membro = campo e figura; due = partito/troncato/trinciato; 3-4 = inquartato
    const contra = (iso, bg) => { const o = [GOLD, "#ffffff", ...palette(iso), "#1c1c1c"]; let best = o[0], bd = -1; for (const x of o) { const dd = dist(x, bg) + (x === GOLD || x === "#ffffff" ? 40 : 0); if (dd > bd) { bd = dd; best = x; } } return best; };
    const SHIELDS = { mon: ["heater", "spanish", "french", "baroque", "renaissance"], rep: ["heater", "spanish", "french", "swiss"], mil: ["heater", "polish", "oldFrench"], naz: ["heater", "polish", "oldFrench", "baroque"], com: ["round", "oval"], isl: ["round", "oval"] };
    const shieldType = (SHIELDS[rec.t] || SHIELDS.rep)[Math.floor(R() * (SHIELDS[rec.t] || SHIELDS.rep).length)];
    function armShield(cx, y0, w, h, list) {
      const A = window.ARMORIA;
      if (!A || !window.ARMORIA_CHARGES) return null;
      const L = list.filter(Boolean).slice(0, 4);
      if (!L.length) return null;
      const tc = L.map(tinct), nm = L.map((iso) => armOf(iso));
      const LINES = ["straight", "straight", "straight", "wavy", "indented", "embattled", "engrailed", "dancetty", "invecked"];
      const line = LINES[Math.floor(R() * LINES.length)];
      const alt = (iso, bg) => { const p = palette(iso).find((x) => dist(x, bg) > 90); return p || (dist("#ffffff", bg) > 90 ? "#ffffff" : GOLD); };
      let coa;
      if (L.length === 1) {
        coa = { t1: tc[0].field, shield: shieldType, charges: [{ charge: nm[0], t: tc[0].fig, p: "e", size: 1.5 }] };
        if (R() < 0.4) { coa.ordinaries = [{ ordinary: "bordure", t: alt(L[0], tc[0].field), line: R() < 0.5 ? "straight" : line }]; coa.charges[0].size = 1.1; coa.charges[0].t = contra(L[0], tc[0].field); }
      } else if (L.length === 2) {
        const t2 = dist(tc[1].field, tc[0].field) > 60 ? tc[1].field : alt(L[1], tc[0].field);
        const v = R(), dv = v < 0.55 ? "perPale" : v < 0.8 ? "perFess" : "perBend", ps = dv === "perPale" ? ["p", "q"] : dv === "perFess" ? ["b", "h"] : ["l", "m"];
        coa = { t1: tc[0].field, shield: shieldType, division: { division: dv, t: t2, line }, charges: [{ charge: nm[0], t: contra(L[0], tc[0].field), p: ps[0], size: dv === "perPale" ? 0.7 : 0.6 }, { charge: nm[1], t: contra(L[1], t2), p: ps[1], size: dv === "perPale" ? 0.7 : 0.6 }] };
      } else {
        const L4 = [L[0], L[1], L[2], L[3] || L[0]], n4 = L4.map((iso, i) => armOf(i === 3 && !L[3] ? iso + "#2" : iso));
        const t2 = dist(tc[1].field, tc[0].field) > 60 ? tc[1].field : alt(L[1], tc[0].field);
        coa = { t1: tc[0].field, shield: shieldType, division: { division: "perCross", t: t2, line: "straight" }, charges: [
          { charge: n4[0], t: contra(L4[0], tc[0].field), p: "j", size: 0.6 }, { charge: n4[1], t: contra(L4[1], t2), p: "l", size: 0.6 },
          { charge: n4[2], t: contra(L4[2], t2), p: "m", size: 0.6 }, { charge: n4[3], t: contra(L4[3], tc[0].field), p: "o", size: 0.6 }] };
      }
      let out;
      try { out = A.draw(id("ar"), coa, 200, {}); } catch (e) { return null; }
      const VB = { round: "13 13 174 174", oval: "28 3 144 194" }[shieldType] || "21 17 158 186";
      return out.replace(/^<svg[^>]*>/, `<svg x="${f1(cx - w / 2)}" y="${f1(y0)}" width="${f1(w)}" height="${f1(h)}" viewBox="${VB}" preserveAspectRatio="xMidYMid meet" overflow="visible" xmlns:xlink="http://www.w3.org/1999/xlink">`)
        .replace(/stroke="#333"\/>\s*<\/svg>$/, `stroke="${GOLD_D}" stroke-width="7"/><path d="${(A.templates.shieldPaths[shieldType] || "")}" fill="none" stroke="${GOLD}" stroke-width="4"/></svg>`);
    }
    // contenuto dello scudo: per ogni membro il suo colore come campo e la sua figura (partito, interzato, inquartato)
    function shieldFill(path, cx, y0, w, h, list) {
      const k = clip(`<path d="${path}"/>`);
      const L = list.slice(0, 4);
      const x0 = cx - w / 2;
      const cell = (iso, x, y, cw, chh, pad = 0.14) => { const t = tinct(iso); return rect(x, y, cw, chh, t.field, ` clip-path="url(#${k})"`) + `<g clip-path="url(#${k})">${charge(iso, x + cw * pad, y + chh * pad, cw * (1 - 2 * pad), chh * (1 - 2 * pad), t.fig)}</g>`; };
      let s = "";
      if (L.length <= 1) s = cell(L[0], x0, y0, w, h * 0.92, 0.1);
      else if (L.length === 2) s = cell(L[0], x0, y0, w / 2, h * 0.85, 0.08) + cell(L[1], cx, y0, w / 2, h * 0.85, 0.08) + rect(x0, y0 + h * 0.85, w, h * 0.15, tinct(L[0]).field, ` clip-path="url(#${k})"`) + `<path d="M${f1(cx)} ${f1(y0)}V${f1(y0 + h)}" stroke="${GOLD}" stroke-width="5" clip-path="url(#${k})"/>`;
      else if (L.length === 3) s = cell(L[0], x0, y0, w / 2, h * 0.5) + cell(L[1], cx, y0, w / 2, h * 0.5) + cell(L[2], x0, y0 + h * 0.5, w, h * 0.42) + rect(x0, y0 + h * 0.92, w, h * 0.08, tinct(L[2]).field, ` clip-path="url(#${k})"`) + `<path d="M${f1(cx)} ${f1(y0)}V${f1(y0 + h * 0.5)}M${f1(x0)} ${f1(y0 + h * 0.5)}H${f1(x0 + w)}" stroke="${GOLD}" stroke-width="5" clip-path="url(#${k})"/>`;
      else s = cell(L[0], x0, y0, w / 2, h * 0.5) + cell(L[1], cx, y0, w / 2, h * 0.5) + cell(L[2], x0, y0 + h * 0.5, w / 2, h * 0.42) + cell(L[3], cx, y0 + h * 0.5, w / 2, h * 0.42) + rect(x0, y0 + h * 0.92, w, h * 0.08, tinct(L[2]).field, ` clip-path="url(#${k})"`) + `<path d="M${f1(cx)} ${f1(y0)}V${f1(y0 + h)}M${f1(x0)} ${f1(y0 + h * 0.5)}H${f1(x0 + w)}" stroke="${GOLD}" stroke-width="5" clip-path="url(#${k})"/>`;
      return s + `<path d="${path}" fill="none" stroke="${GOLD_D}" stroke-width="${f1(w * 0.07)}"/><path d="${path}" fill="none" stroke="${GOLD}" stroke-width="${f1(w * 0.045)}"/><path d="${path}" fill="none" stroke="${GOLD_L}" stroke-width="${f1(w * 0.012)}"/>`;
    }

    // --- ornamenti ---
    function crown(cx, by, cw) {
      const cf = EMB.fig.crown;
      if (cf) { const w = cw * 0.95, h = w / cf.ar; return `<image href="${cf.s}" x="${f1(cx - w / 2)}" y="${f1(by - h * 0.92)}" width="${f1(w)}" height="${f1(h)}"/>`; }
      const u = (x) => f1(cx + x * cw), v = (y) => f1(by + y * cw);
      let s = `<path d="M${u(-0.4)} ${v(0)}Q${u(-0.42)} ${v(-0.52)} ${u(0)} ${v(-0.58)}Q${u(0.42)} ${v(-0.52)} ${u(0.4)} ${v(0)}Z" fill="#9b1b2a"/>`;
      for (const [x1, qx] of [[-0.46, -0.48], [-0.2, -0.16], [0.2, 0.16], [0.46, 0.48]]) s += `<path d="M${u(x1)} ${v(0)}Q${u(qx)} ${v(-0.5)} ${u(0)} ${v(-0.6)}" fill="none" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.075)}"/><path d="M${u(x1)} ${v(0)}Q${u(qx)} ${v(-0.5)} ${u(0)} ${v(-0.6)}" fill="none" stroke="${GOLD}" stroke-width="${f1(cw * 0.05)}"/>`;
      for (let i = 0; i < 9; i++) { const t = i / 8, x = -0.46 + t * 0.92; s += `<circle cx="${u(x)}" cy="${v(-0.02 - 0.03 * Math.sin(t * Math.PI))}" r="${f1(cw * 0.028)}" fill="#fbf5e6" stroke="${GOLD_D}" stroke-width="1"/>`; }
      s += `<rect x="${u(-0.5)}" y="${v(-0.02)}" width="${f1(cw)}" height="${f1(cw * 0.17)}" rx="${f1(cw * 0.03)}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.02)}"/>`;
      [["#b3122b", -0.3], ["#1d6b3a", 0], ["#1f3f8a", 0.3]].forEach(([col, x]) => (s += `<rect x="${u(x - 0.05)}" y="${v(0.025)}" width="${f1(cw * 0.1)}" height="${f1(cw * 0.08)}" rx="2" fill="${col}" stroke="${GOLD_D}" stroke-width="1"/>`));
      s += `<circle cx="${u(0)}" cy="${v(-0.68)}" r="${f1(cw * 0.075)}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.018)}"/><path d="M${u(0)} ${v(-0.75)}V${v(-0.95)}M${u(-0.07)} ${v(-0.86)}H${u(0.07)}" stroke="${GOLD_D}" stroke-width="${f1(cw * 0.05)}"/><path d="M${u(0)} ${v(-0.75)}V${v(-0.95)}M${u(-0.07)} ${v(-0.86)}H${u(0.07)}" stroke="${GOLD}" stroke-width="${f1(cw * 0.03)}"/>`;
      return s;
    }
    function wreath(cx, cy, r, col, leafCol) {
      let s = "";
      for (const side of [-1, 1]) {
        let stem = "";
        for (let i = 0; i <= 11; i++) {
          const t = 0.12 + (i / 11) * 0.62, ang = Math.PI / 2 + side * t * Math.PI; // dal basso verso l'alto
          const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
          stem += (i ? "L" : "M") + f1(x) + " " + f1(y);
          const rot = (ang * 180) / Math.PI + (side > 0 ? 90 : -90) + side * 25;
          for (const o of [-1, 1]) s += `<ellipse cx="${f1(x + Math.cos(ang) * o * r * 0.06)}" cy="${f1(y + Math.sin(ang) * o * r * 0.06)}" rx="${f1(r * 0.11)}" ry="${f1(r * 0.042)}" transform="rotate(${f1(rot + o * 35)} ${f1(x + Math.cos(ang) * o * r * 0.06)} ${f1(y + Math.sin(ang) * o * r * 0.06)})" fill="${leafCol}" stroke="${shade(leafCol, -0.45)}" stroke-width="1.5"/>`;
        }
        s = `<path d="${stem}" fill="none" stroke="${shade(col, -0.3)}" stroke-width="${f1(r * 0.03)}"/>` + s;
      }
      return s;
    }
    function ribbon(cx, y, w, cols) {
      const k = cols.slice(0, 3), hh = w * 0.055;
      return k.map((col, i) => `<path d="M${f1(cx - w / 2)} ${f1(y - hh * 1.2 + i * hh)}Q${f1(cx)} ${f1(y + hh * 2.2 + i * hh)} ${f1(cx + w / 2)} ${f1(y - hh * 1.2 + i * hh)}" fill="none" stroke="${col}" stroke-width="${f1(hh + 1)}"/>`).join("") + `<path d="M${f1(cx - w / 2)} ${f1(y - hh * 1.7)}Q${f1(cx)} ${f1(y + hh * 1.7)} ${f1(cx + w / 2)} ${f1(y - hh * 1.7)}M${f1(cx - w / 2)} ${f1(y - hh * 1.7 + hh * k.length)}Q${f1(cx)} ${f1(y + hh * 1.7 + hh * k.length)} ${f1(cx + w / 2)} ${f1(y - hh * 1.7 + hh * k.length)}" fill="none" stroke="${GOLD}" stroke-width="2.5"/>`;
    }
    function cog(cx, cy, r, col = GOLD) {
      let p = "";
      const n = 14;
      for (let i = 0; i < n * 2; i++) { const ang = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r : r * 1.14, a2 = ang + Math.PI / (n * 2); p += `${i ? "L" : "M"}${f1(cx + Math.cos(ang) * rr)} ${f1(cy + Math.sin(ang) * rr)}L${f1(cx + Math.cos(a2) * rr)} ${f1(cy + Math.sin(a2) * rr)}`; }
      return `<path d="${p}Z" fill="${col}" stroke="${shade(col, -0.6)}" stroke-width="3"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 0.78)}" fill="${shade(col, -0.55)}"/>`;
    }
    function wheat(cx, cy, r) {
      let s = "";
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const t = 0.1 + (i / 8) * 0.6, ang = Math.PI / 2 + side * t * Math.PI;
          const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r, rot = (ang * 180) / Math.PI + 90;
          for (const o of [-1, 1]) s += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r * 0.075)}" ry="${f1(r * 0.032)}" transform="rotate(${f1(rot + o * 40)} ${f1(x)} ${f1(y)}) translate(${f1(o * r * 0.05)} 0)" fill="${GOLD_L}" stroke="${GOLD_D}" stroke-width="1.5"/>`;
        }
      }
      return s;
    }
    function crescent(cx, cy, r, col, bg) {
      const k = id("m");
      defs.push(`<mask id="${k}"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${f1(cx + r * 0.32)}" cy="${f1(cy - r * 0.08)}" r="${f1(r * 0.82)}" fill="#000"/></mask>`);
      return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${col}" mask="url(#${k})"/>`;
    }
    function sword(cx, cy, len, rot) {
      const w = len * 0.045;
      return `<g transform="rotate(${rot} ${f1(cx)} ${f1(cy)})"><path d="M${f1(cx - w / 2)} ${f1(cy + len * 0.28)}V${f1(cy - len * 0.45)}L${f1(cx)} ${f1(cy - len * 0.55)}L${f1(cx + w / 2)} ${f1(cy - len * 0.45)}V${f1(cy + len * 0.28)}Z" fill="${SILVER}" stroke="#555d66" stroke-width="2"/><rect x="${f1(cx - len * 0.12)}" y="${f1(cy + len * 0.28)}" width="${f1(len * 0.24)}" height="${f1(len * 0.04)}" rx="3" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="2"/><rect x="${f1(cx - w * 0.4)}" y="${f1(cy + len * 0.32)}" width="${f1(w * 0.8)}" height="${f1(len * 0.14)}" fill="#4a2c17"/><circle cx="${f1(cx)}" cy="${f1(cy + len * 0.48)}" r="${f1(w * 0.75)}" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="2"/></g>`;
    }
    function spear(cx, cy, len, rot) {
      return `<g transform="rotate(${rot} ${f1(cx)} ${f1(cy)})"><path d="M${f1(cx)} ${f1(cy + len * 0.5)}V${f1(cy - len * 0.35)}" stroke="#5a3a1c" stroke-width="${f1(len * 0.025)}"/><path d="M${f1(cx)} ${f1(cy - len * 0.55)}C${f1(cx + len * 0.05)} ${f1(cy - len * 0.45)} ${f1(cx + len * 0.04)} ${f1(cy - len * 0.38)} ${f1(cx)} ${f1(cy - len * 0.33)}C${f1(cx - len * 0.04)} ${f1(cy - len * 0.38)} ${f1(cx - len * 0.05)} ${f1(cy - len * 0.45)} ${f1(cx)} ${f1(cy - len * 0.55)}Z" fill="${SILVER}" stroke="#555d66" stroke-width="2"/></g>`;
    }
    function tower(cx, by, w, col) {
      const h = w * 1.1, x0 = cx - w / 2, m = w / 5;
      let p = `M${f1(x0)} ${f1(by)}V${f1(by - h)}`;
      for (let i = 0; i < 5; i++) p += `H${f1(x0 + m * i + (i % 2 ? m : 0))}` + (i % 2 ? "" : `V${f1(by - h)}H${f1(x0 + m * (i + 1))}V${f1(by - h + m * 0.6)}`);
      return `<path d="M${f1(x0)} ${f1(by)}V${f1(by - h)}H${f1(x0 + m)}V${f1(by - h + m * 0.6)}H${f1(x0 + 2 * m)}V${f1(by - h)}H${f1(x0 + 3 * m)}V${f1(by - h + m * 0.6)}H${f1(x0 + 4 * m)}V${f1(by - h)}H${f1(x0 + w)}V${f1(by)}Z" fill="${col}" stroke="${GOLD_D}" stroke-width="3"/><path d="M${f1(cx - m * 0.6)} ${f1(by)}V${f1(by - m * 1.4)}Q${f1(cx)} ${f1(by - m * 2.1)} ${f1(cx + m * 0.6)} ${f1(by - m * 1.4)}V${f1(by)}Z" fill="${INK}"/>`;
    }

    // stemma completo secondo chi governa; s = altezza dello scudo
    function emblem(cx, cy, s, opt = {}) {
      const t = rec.t, w = s * 0.82, y0 = cy - s / 2, list = opt.list || m;
      const isl = t === "isl";
      const path = isl ? arch(cx, y0, w, s) : heater(cx, y0, w, s);
      let back = "", front = "";
      const rich = opt.rich !== false;
      if (t === "mon") { front += crown(cx, y0 - s * 0.02, w * 0.78); if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, GOLD, R() < 0.5 ? "#3f7a34" : GOLD); }
      else if (t === "rep") { if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, "#3f7a34", "#3f7a34"); }
      else if (t === "com") { back += cog(cx, cy + s * 0.12, s * 0.52) + (rich ? wheat(cx, cy + s * 0.05, s * 0.7) : ""); }
      else if (t === "isl") { front += crescent(cx, y0 - s * 0.05, s * 0.2, GOLD, "#000"); if (rich) back += sword(cx, cy + s * 0.1, s * 1.25, -38) + sword(cx, cy + s * 0.1, s * 1.25, 38); }
      else if (t === "mil") { back += sword(cx, cy, s * 1.3, -35) + sword(cx, cy, s * 1.3, 35); if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, GOLD, GOLD); }
      else if (t === "naz") { const v = R(); back += v < 0.4 ? spear(cx, cy, s * 1.45, -32) + spear(cx, cy, s * 1.45, 32) : v < 0.75 ? sword(cx, cy, s * 1.3, -35) + sword(cx, cy, s * 1.3, 35) : ""; if (rich) back += wreath(cx, cy + s * 0.05, s * 0.66, "#3f7a34", R() < 0.5 ? "#3f7a34" : GOLD); if (R() < 0.4) front += tower(cx, y0 - s * 0.01, w * 0.32, GOLD); }
      if (opt.sup && (t === "mon" || t === "naz")) {
        // sostegni ai lati dello scudo (al posto dell'alloro)
        const fig = t === "naz" ? "eagle" : "lion", arm = t === "naz" ? "eagle" : "lionRampant", sw = s * 0.78, sh = s * 0.95;
        back = (t === "naz" ? back : "") + charge(null, cx - w / 2 - sw * 0.92, cy - sh * 0.5, sw, sh, GOLD, { fig, arm, flip: true }) + charge(null, cx + w / 2 - sw * 0.08, cy - sh * 0.5, sw, sh, GOLD, { fig, arm });
      }
      const rib = rich && t !== "isl" ? ribbon(cx, cy + s * 0.6, w * 1.25, palette(list[0] || "").length ? palette(list[0]).slice(0, 3) : [a, b, c]) : "";
      return back + (armShield(cx, y0, w, s, list) || shieldFill(path, cx, y0, w, s, list)) + front + rib;
    }

    // ---------- composizioni ----------
    let body = "";
    const fly = C.length > 1 ? C.slice(1) : [b];
    switch (rec.comp) {
      case 1: { // grande stemma al centro
        const v = R();
        if (v < 0.45) body = stripesH([a, b, a]) + goldLine(0, 200, W, 200, 8) + goldLine(0, 400, W, 400, 8);
        else if (v < 0.75) body = stripesH([a, b, c].slice(0, 3));
        else body = rect(0, 0, W, H, a) + `<rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${GOLD}" stroke-width="10"/>`;
        body += emblem(W / 2, H * 0.52, H * 0.5, { sup: true });
        break;
      }
      case 9: { // grande figura araldica del fondatore sul campo, con bordo
        const t = tinct(m[0]), fieldCol = t.field;
        body = rect(0, 0, W, H, fieldCol);
        const bc = (palette(m[0])[1] && dist(palette(m[0])[1], fieldCol) > 60) ? palette(m[0])[1] : GOLD;
        body += `<rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="${bc}" stroke-width="70"/><rect x="35" y="35" width="${W - 70}" height="${H - 70}" fill="none" stroke="${GOLD}" stroke-width="8"/>`;
        if (m[1]) body += rect(35, H - 35 - 46, W - 70, 46, tinct(m[1]).field) + goldLine(35, H - 35 - 50, W - 35, H - 35 - 50, 6);
        body += charge(m[0], W * 0.22, H * 0.12, W * 0.56, H * (m[1] ? 0.62 : 0.76), t.fig === "#1c1c1c" ? GOLD : t.fig, { own: true });
        break;
      }
      case 2: { // stemma sulla fascia, verso l'asta
        body = rect(0, 0, W, H, a) + rect(0, H * 0.25, W, H * 0.5, b) + goldLine(0, H * 0.25, W, H * 0.25, 6) + goldLine(0, H * 0.75, W, H * 0.75, 6);
        body += emblem(W * 0.3, H * 0.5, H * 0.38);
        break;
      }
      case 3: { // cantone araldico: bandiera vera del fondatore in alto a sinistra
        const sc = fly.length >= 2 ? [fly[0], fly[1]] : [a, "#ffffff"];
        const n = R() < 0.5 ? 7 : 5;
        for (let i = 0; i < n; i++) body += rect(0, (i * H) / n, W, H / n + 0.6, sc[i % 2]);
        const cw = W * 0.46, ch = H * ((n === 7 ? 4 : 3) / n);
        body += img(m[0], 0, 0, cw, ch) + `<rect x="0" y="0" width="${f1(cw)}" height="${f1(ch)}" fill="none" stroke="${GOLD_D}" stroke-width="14"/><rect x="0" y="0" width="${f1(cw)}" height="${f1(ch)}" fill="none" stroke="${GOLD}" stroke-width="9"/>`;
        if (m[1]) body += emblem(W * 0.74, H * 0.58, H * 0.3, { list: m.slice(1), rich: false });
        break;
      }
      case 4: { // triangolo all'asta con stemma
        const st = fly.length >= 3 ? fly.slice(0, 3) : fly.length === 2 ? [fly[0], fly[1], fly[0]] : [b, a, b];
        body = stripesH(st);
        const tx = W * 0.44;
        body += `<path d="M0 -10L${f1(tx + 22)} ${H / 2}L0 ${H + 10}Z" fill="${GOLD}"/><path d="M0 -10L${f1(tx + 22)} ${H / 2}L0 ${H + 10}Z" fill="none" stroke="${GOLD_D}" stroke-width="4"/><path d="M0 0L${f1(tx)} ${H / 2}L0 ${H}Z" fill="${a}"/>`;
        body += emblem(W * 0.15, H * 0.5, H * 0.3, { rich: rec.t !== "rep" });
        break;
      }
      case 5: { // croce con stemma all'incrocio
        const cx = R() < 0.55 ? W * 0.36 : W / 2, cy = H / 2, cw = 120;
        body = rect(0, 0, W, H, a) + rect(cx - cw / 2 - 14, 0, cw + 28, H, light(b) ? GOLD : "#ffffff") + rect(0, cy - cw / 2 - 14, W, cw + 28, light(b) ? GOLD : "#ffffff") + rect(cx - cw / 2, 0, cw, H, b) + rect(0, cy - cw / 2, W, cw, b);
        body += emblem(cx, cy, H * 0.4);
        break;
      }
      case 6: { // bordo ornamentale
        const bw = 64;
        body = rect(0, 0, W, H, b) + rect(bw, bw, W - 2 * bw, H - 2 * bw, a);
        const kind = Math.floor(R() * 4), bc = c === a ? GOLD : c;
        let p = "";
        if (kind === 0) { // dentato
          const tooth = (x, y, dx, dy, nx, ny) => `M${f1(x)} ${f1(y)}L${f1(x + dx / 2 + nx)} ${f1(y + dy / 2 + ny)}L${f1(x + dx)} ${f1(y + dy)}Z`;
          const n = 14, nv = 9;
          for (let i = 0; i < n; i++) { const x = (i * W) / n; p += tooth(x, 0, W / n, 0, 0, bw * 0.85) + tooth(x, H, W / n, 0, 0, -bw * 0.85); }
          for (let i = 0; i < nv; i++) { const y = (i * H) / nv; p += tooth(0, y, 0, H / nv, bw * 0.85, 0) + tooth(W, y, 0, H / nv, -bw * 0.85, 0); }
          body += `<path d="${p}" fill="${bc}"/>`;
        } else if (kind === 1) { // merlato
          const n = 12, nv = 8, mw = W / n, mh = H / nv;
          for (let i = 0; i < n; i += 2) body += rect(i * mw, 0, mw, bw * 0.55, bc) + rect(i * mw, H - bw * 0.55, mw, bw * 0.55, bc);
          for (let i = 0; i < nv; i += 2) body += rect(0, i * mh, bw * 0.55, mh, bc) + rect(W - bw * 0.55, i * mh, bw * 0.55, mh, bc);
        } else if (kind === 2) { // a scacchi (compone), due colori dei membri
          const n = 15, nv = 10, mw = W / n, mh = H / nv, k2 = tinct(m[1] || m[0]).field;
          const alt = dist(k2, b) > 60 ? k2 : bc;
          for (let i = 0; i < n; i++) body += rect(i * mw, 0, mw, bw, i % 2 ? alt : b) + rect(i * mw, H - bw, mw, bw, (i + nv) % 2 ? alt : b);
          for (let i = 1; i < nv - 1; i++) body += rect(0, i * mh, bw, mh, i % 2 ? alt : b) + rect(W - bw, i * mh, bw, mh, (i + n) % 2 ? alt : b);
        } else { // doppio filetto
          body += `<rect x="${bw * 0.3}" y="${bw * 0.3}" width="${W - bw * 0.6}" height="${H - bw * 0.6}" fill="none" stroke="${bc}" stroke-width="${bw * 0.22}"/>`;
        }
        body += `<rect x="${bw}" y="${bw}" width="${W - 2 * bw}" height="${H - 2 * bw}" fill="none" stroke="${GOLD}" stroke-width="8"/>`;
        if (R() < 0.5) body += charge(m[0], W * 0.28, H * 0.22, W * 0.44, H * 0.56, light(a) ? (tinct(m[0]).fig === "#ffffff" ? GOLD : tinct(m[0]).fig) : GOLD);
        else body += emblem(W / 2, H / 2, H * 0.4);
        break;
      }
      case 7: { // fascia con la figura di ogni membro (una per paese, tutte diverse) su riquadri dei loro colori
        const k = Math.max(1, Math.min(4, m.length)), y0 = H * 0.26, bh = H * 0.48;
        body = rect(0, 0, W, H, a) + rect(0, y0, W, bh, b) + goldLine(0, y0, W, y0, 7) + goldLine(0, y0 + bh, W, y0 + bh, 7);
        const cw = Math.min(W * 0.3, (W * 0.86) / k), gap = (W - cw * k) / (k + 1);
        for (let i = 0; i < k; i++) {
          const iso = m[i], t = tinct(iso), x = gap + i * (cw + gap), pad = bh * 0.1;
          body += `<rect x="${f1(x)}" y="${f1(y0 + pad)}" width="${f1(cw)}" height="${f1(bh - 2 * pad)}" rx="${f1(bh * 0.08)}" fill="${t.field}" stroke="${GOLD}" stroke-width="5"/>`;
          body += charge(iso, x + cw * 0.12, y0 + pad * 1.6, cw * 0.76, bh - pad * 3.2, t.fig);
        }
        if (rec.t === "isl") body += crescent(W * 0.1, H * 0.13, 36, GOLD);
        else if (rec.t === "mon") body += crown(W / 2, y0 - 10, 90);
        break;
      }
      case 8: { // bandiera d'arme inquartata: in ogni quarto il colore e la figura di un membro (come gli stendardi reali)
        const L = m.length >= 4 ? m.slice(0, 4) : m.length === 3 ? [m[0], m[1], m[2], m[0]] : [m[0], m[1], m[1], m[0]];
        const q = [[0, 0], [W / 2, 0], [0, H / 2], [W / 2, H / 2]];
        L.forEach((iso, i) => { const t = tinct(iso), dup = L.indexOf(iso) < i; body += rect(q[i][0], q[i][1], W / 2, H / 2, t.field) + charge(iso, q[i][0] + W * 0.07, q[i][1] + H * 0.06, W * 0.36, H * 0.38, t.fig, { key: dup ? iso + "#2" : iso }); });
        body += goldLine(W / 2, 0, W / 2, H, 16) + goldLine(0, H / 2, W, H / 2, 16);
        if (R() < 0.6) {
          const r0 = H * 0.13;
          body += `<circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0 + 8)}" fill="${GOLD_D}"/><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0 + 3)}" fill="${GOLD}"/><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0)}" fill="${shade(tinct(m[0]).field, -0.35)}"/>`;
          body += rec.t === "mon" ? crown(W / 2, H / 2 + r0 * 0.5, r0 * 1.3) : rec.t === "com" ? cog(W / 2, H / 2, r0 * 0.6) : rec.t === "isl" ? crescent(W / 2 - r0 * 0.05, H / 2, r0 * 0.62, GOLD) : charge(null, W / 2 - r0 * 0.7, H / 2 - r0 * 0.7, r0 * 1.4, r0 * 1.4, GOLD, { arm: rec.t === "mil" ? "sabresCrossed" : rec.t === "naz" ? "eagle" : "oak" });
        }
        break;
      }
      case 10: { // bandiera di guerra: fronte seghettato, spade
        const dk = (x) => shade(x, -0.18);
        const st = fly.length >= 2 ? fly.slice(0, 3).map(dk) : [dk(b), dk(c)];
        body = stripesH(st);
        const x = W * 0.38, n = 8, th = H / n;
        let p = `M0 0H${f1(x)}`;
        for (let i = 0; i < n; i++) p += `L${f1(x + 44)} ${f1(i * th + th / 2)}L${f1(x)} ${f1((i + 1) * th)}`;
        p += `H0Z`;
        body += `<path d="${p}" fill="${GOLD}" transform="translate(12 0)"/><path d="${p}" fill="${dk(a)}"/>`;
        body += emblem(x * 0.48, H / 2, H * 0.36);
        break;
      }
      case 11: { // emblema di regime nel campo
        const fieldCol = rec.t === "com" ? "#b3141c" : rec.t === "isl" ? "#0f6a38" : rec.t === "naz" ? "#1c1c1c" : "#3c4a2c";
        const pc = palette(m[0]).filter((x) => dist(x, fieldCol) > 80).slice(0, 2);
        const band = pc.length ? pc : [GOLD];
        body = rect(0, 0, W, H, fieldCol);
        band.forEach((col, i) => (body += rect(0, H - 70 * (band.length - i), W, 70, col)));
        body += goldLine(0, H - 70 * band.length - 4, W, H - 70 * band.length - 4, 6);
        body += emblem(W * 0.24, H * 0.36, H * 0.34);
        break;
      }
      case 13: { // sole nascente: raggi dal punto all'asta o dal centro, disco con figura
        const cx = R() < 0.5 ? W * 0.32 : W / 2, cy = H / 2, n = 16, rays = rec.t === "com" ? ["#b3141c", GOLD] : [a, light(b) ? b : "#ffffff"];
        body = rect(0, 0, W, H, rays[0]);
        for (let i = 0; i < n; i += 2) {
          const a1 = (i / n) * Math.PI * 2, a2 = ((i + 1) / n) * Math.PI * 2, L2 = W * 1.5;
          body += `<path d="M${f1(cx)} ${f1(cy)}L${f1(cx + Math.cos(a1) * L2)} ${f1(cy + Math.sin(a1) * L2)}L${f1(cx + Math.cos(a2) * L2)} ${f1(cy + Math.sin(a2) * L2)}Z" fill="${rays[1]}"/>`;
        }
        const r0 = H * 0.24, dc = rec.t === "com" ? GOLD : c === a ? GOLD : c;
        body += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0 + 12)}" fill="${GOLD_D}"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0 + 6)}" fill="${GOLD}"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r0)}" fill="${dc}"/>`;
        const fc = light(dc) ? (light(a) ? "#1c1c1c" : a) : GOLD;
        body += rec.t === "com" ? cog(cx, cy, r0 * 0.6, "#b3141c") : charge(m[0], cx - r0 * 0.72, cy - r0 * 0.72, r0 * 1.44, r0 * 1.44, fc);
        break;
      }
      case 14: { // pall (Y): tre campi e una banda dorata che si apre dall'asta
        body = rect(0, 0, W, H / 2, b) + rect(0, H / 2, W, H / 2, c === b ? d : c);
        const y = `M-20 -20L${f1(W * 0.36)} ${H / 2}L${W + 20} ${H / 2}M-20 ${H + 20}L${f1(W * 0.36)} ${H / 2}`;
        body += `<path d="${y}" fill="none" stroke="${GOLD_D}" stroke-width="170" stroke-linejoin="miter"/><path d="${y}" fill="none" stroke="${GOLD}" stroke-width="150" stroke-linejoin="miter"/><path d="${y}" fill="none" stroke="${a}" stroke-width="104" stroke-linejoin="miter"/>`;
        body += `<path d="M0 ${f1(H * 0.2)}L${f1(W * 0.24)} ${H / 2}L0 ${f1(H * 0.8)}Z" fill="${shade(d, -0.2)}"/>`;
        body += emblem(W * 0.08, H / 2, H * 0.2, { rich: false });
        break;
      }
      case 15: { // croce nordica con le bandiere vere dei membri nei quattro quarti
        const L = [m[0], m[1] || m[0], m[2] || m[1] || m[0], m[3] || m[0]], cx = W / 2, cy = H / 2, cw = 80, g = 18; // quarti 3:2 come le bandiere
        const q = [[0, 0, cx, cy], [cx, 0, W - cx, cy], [0, cy, cx, H - cy], [cx, cy, W - cx, H - cy]];
        L.forEach((iso, i) => (body += img(iso, q[i][0], q[i][1], q[i][2], q[i][3])));
        body += rect(cx - cw / 2 - g, 0, cw + 2 * g, H, GOLD) + rect(0, cy - cw / 2 - g, W, cw + 2 * g, GOLD) + rect(cx - cw / 2, 0, cw, H, a) + rect(0, cy - cw / 2, W, cw, a);
        if (R() < 0.6) body += emblem(cx, cy, H * 0.26, { rich: false, list: [m[0]] });
        break;
      }
      case 16: { // palo centrale largo (alla canadese) con la figura del fondatore
        const pc = light(b) && dist(b, a) > 60 ? b : dist("#ffffff", a) > 60 ? "#ffffff" : GOLD;
        body = rect(0, 0, W, H, a) + rect(W / 4, 0, W / 2, H, pc) + goldLine(W / 4, 0, W / 4, H, 8) + goldLine((3 * W) / 4, 0, (3 * W) / 4, H, 8);
        if (R() < 0.6) body += charge(m[0], W * 0.3, H * 0.14, W * 0.4, H * 0.72, light(a) ? "#1c1c1c" : a, { own: true });
        else body += emblem(W / 2, H / 2, H * 0.48);
        break;
      }
      case 17: { // asta dentellata (alla maniera del Golfo) con figura sul battente
        const hc = light(b) && dist(b, a) > 60 ? b : dist("#ffffff", a) > 60 ? "#ffffff" : d, x = W * 0.28, n = 9, th = H / n;
        body = rect(0, 0, W, H, a);
        let p = `M0 0H${f1(x)}`;
        for (let i = 0; i < n; i++) p += `L${f1(x + 46)} ${f1(i * th + th / 2)}L${f1(x)} ${f1((i + 1) * th)}`;
        body += `<path d="${p}H0Z" fill="${hc}"/>`;
        if (rec.t === "isl") body += crescent(W * 0.66, H * 0.5, H * 0.2, light(a) ? "#1c1c1c" : hc);
        else body += charge(m[0], W * 0.5, H * 0.22, W * 0.32, H * 0.56, light(a) ? "#1c1c1c" : hc === "#ffffff" ? GOLD : hc);
        break;
      }
      case 18: { // croce di Sant'Andrea: triangoli di due colori e disco centrale con la figura
        const k2 = m[1] ? tinct(m[1]).field : c, side = dist(k2, a) > 60 ? k2 : d;
        body = `<path d="M0 0H${W}L${W / 2} ${H / 2}Z" fill="${a}"/><path d="M0 ${H}H${W}L${W / 2} ${H / 2}Z" fill="${a}"/><path d="M0 0V${H}L${W / 2} ${H / 2}Z" fill="${side}"/><path d="M${W} 0V${H}L${W / 2} ${H / 2}Z" fill="${side}"/>`;
        const sc = light(b) ? b : GOLD;
        body += `<path d="M0 0L${W} ${H}M${W} 0L0 ${H}" stroke="${sc}" stroke-width="80"/>`;
        const r0 = H * 0.22;
        body += `<circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0 + 8)}" fill="${GOLD}"/><circle cx="${W / 2}" cy="${H / 2}" r="${f1(r0)}" fill="#ffffff"/>`;
        body += charge(m[0], W / 2 - r0 * 0.75, H / 2 - r0 * 0.75, r0 * 1.5, r0 * 1.5, tinct(m[0]).field === "#ffffff" ? GOLD : tinct(m[0]).field);
        break;
      }
      case 19: { // onde: fasce ondulate (paesi di mare e di fiumi) e figura in alto all'asta
        body = rect(0, 0, W, H, a);
        const wave = (y0, amp, col) => {
          let p = `M0 ${f1(y0)}`;
          for (let x = 0; x < W; x += W / 6) p += `Q${f1(x + W / 24)} ${f1(y0 - amp)} ${f1(x + W / 12)} ${f1(y0)}T${f1(x + W / 6)} ${f1(y0)}`;
          return `<path d="${p}V${H}H0Z" fill="${col}"/>`;
        };
        const wc = [light(b) ? b : "#ffffff", c === a ? d : c, light(b) ? b : "#ffffff"];
        body += wave(H * 0.52, 26, wc[0]) + wave(H * 0.66, 26, wc[1]) + wave(H * 0.8, 26, wc[2]) + wave(H * 0.92, 20, wc[1]);
        body += charge(m[0], W * 0.06, H * 0.06, W * 0.3, H * 0.38, light(a) ? "#1c1c1c" : GOLD);
        break;
      }
      case 20: { // disco spostato verso l'asta su campo unito, con la figura dentro
        const field = rec.t === "com" ? "#b3141c" : rec.t === "isl" ? "#0f6a38" : d, disc = dist(a, field) > 60 ? a : light(b) ? b : GOLD;
        const cx = W * 0.44, r0 = H * 0.3;
        body = rect(0, 0, W, H, field) + `<circle cx="${f1(cx)}" cy="${H / 2}" r="${f1(r0)}" fill="${disc}"/>`;
        body += charge(m[0], cx - r0 * 0.7, H / 2 - r0 * 0.7, r0 * 1.4, r0 * 1.4, light(disc) ? field : GOLD);
        break;
      }
      case 21: { // banda diagonale dorata tra le bandiere vere di due membri
        const k1 = clip(`<path d="M0 0H${W}L0 ${H}Z"/>`), k2 = clip(`<path d="M${W} 0V${H}H0Z"/>`);
        body = img(m[0], 0, 0, W, H, k1) + img(m[1] || m[0], 0, 0, W, H, k2);
        body += `<path d="M0 ${H}L${W} 0" stroke="${GOLD_D}" stroke-width="120"/><path d="M0 ${H}L${W} 0" stroke="${GOLD}" stroke-width="104"/><path d="M0 ${H}L${W} 0" stroke="${a}" stroke-width="64"/>`;
        if (m.length > 2) body += emblem(W / 2, H / 2, H * 0.24, { rich: false, list: m.slice(2) });
        break;
      }
      case 22: { // scaglioni all'asta, uno dentro l'altro, nei colori dei membri
        body = stripesH(fly.length >= 2 ? [fly[0], fly[1]] : [b, c]);
        const cs = [GOLD, c === a ? d : c, light(b) ? shade(a, -0.3) : "#ffffff", a];
        [0.62, 0.52, 0.42, 0.3].forEach((x, i) => (body += `<path d="M0 0L${f1(W * x)} ${H / 2}L0 ${H}Z" fill="${cs[i]}"/>`));
        body += emblem(W * 0.1, H / 2, H * 0.2, { rich: false });
        break;
      }
      case 23: { // gironato: otto spicchi alternati dal centro, stemma grande
        const pts = [[0, 0], [W / 2, 0], [W, 0], [W, H / 2], [W, H], [W / 2, H], [0, H], [0, H / 2]];
        const g2 = dist(b, a) > 60 ? b : GOLD;
        pts.forEach((p, i) => { const q = pts[(i + 1) % 8]; body += `<path d="M${W / 2} ${H / 2}L${p[0]} ${p[1]}L${q[0]} ${q[1]}Z" fill="${i % 2 ? g2 : a}"/>`; });
        body += `<circle cx="${W / 2}" cy="${H / 2}" r="${f1(H * 0.33)}" fill="${shade(a, -0.35)}" stroke="${GOLD}" stroke-width="10"/>`;
        body += emblem(W / 2, H * 0.5, H * 0.4, { rich: false });
        break;
      }
      case 24: { // fascia all'asta con le bandiere vere dei membri una sopra l'altra, figura sul battente
        const k = Math.max(1, Math.min(4, m.length)), x = W * 0.3;
        body = rect(0, 0, W, H, a);
        for (let i = 0; i < k; i++) body += img(m[i], 0, (i * H) / k, x, H / k);
        for (let i = 1; i < k; i++) body += goldLine(0, (i * H) / k, x, (i * H) / k, 5);
        body += goldLine(x, 0, x, H, 10);
        body += charge(m[0], W * 0.44, H * 0.18, W * 0.44, H * 0.64, light(a) ? "#1c1c1c" : GOLD, { own: true });
        break;
      }
      default: { // 12: geometria pura con fimbriature
        const v = R();
        if (v < 0.5) {
          body = `<path d="M0 0H${W}L0 ${H}Z" fill="${a}"/><path d="M${W} 0V${H}H0Z" fill="${b}"/>`;
          body += `<path d="M0 ${H}L${W} 0" stroke="${GOLD}" stroke-width="150"/><path d="M0 ${H}L${W} 0" stroke="${c === b || c === a ? d : c}" stroke-width="112"/>`;
          body += emblem(W * 0.2, H * 0.3, H * 0.3, { rich: false });
        } else {
          body = stripesH(fly.length >= 2 ? [fly[0], fly[1]] : [b, c]);
          body += `<path d="M0 0L${W * 0.5} ${H / 2}L0 ${H}Z" fill="${GOLD}"/><path d="M0 0L${W * 0.42} ${H / 2}L0 ${H}Z" fill="${c}"/><path d="M0 0L${W * 0.3} ${H / 2}L0 ${H}Z" fill="${a}"/>`;
          body += emblem(W * 0.105, H * 0.5, H * 0.22, { rich: false });
        }
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs>${defs.join("")}</defs>${body}</svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }

  GD.flagComp = { recipe, recipeV1, render, typeOf, version: "catalogo-3",
    versioneUnione: (nome, info) => info.bandieraUnione && disegnoUnione(nome, info.members) ? "|ritocchi" :
      info.bandieraUnione && !SIMBOLI_MODERNI[info.gov] && impiantoUnione((info.members || [])[0]) === "verticale" ? "|verticale-fondatore" : "" };
})();
