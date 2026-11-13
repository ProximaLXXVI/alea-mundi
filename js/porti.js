// Porti commerciali reali (lon, lat) per le tratte navali di Alea Mundi, e rete delle rotte marittime
// (stretti, capi e mari) su cui viaggiano le navi nel sito. Un territorio può avere più porti (coste diverse):
// si usa quello che dà la rotta più corta. Solo i territori con un porto qui hanno tratte navali.
(function () {
  window.GD_PORTI = {
    // Europa
    PRT: [[-8.87, 37.95]], ESP: [[-5.43, 36.13], [-0.32, 39.45], [2.17, 41.35]], FRA: [[0.11, 49.48], [5.33, 43.32]], GBR: [[1.32, 51.95], [-3.0, 53.45]],
    IRL: [[-6.2, 53.35]], NLD: [[4.1, 51.95]], FLA: [[4.4, 51.25]], DEU: [[9.95, 53.53]], DNK: [[12.6, 55.7]], NOR: [[10.7, 59.9], [5.3, 60.4]],
    SWE: [[11.9, 57.7], [18.1, 59.3]], FIN: [[24.95, 60.15]], EST: [[24.75, 59.45]], LVA: [[24.1, 56.97]], LTU: [[21.13, 55.7]], POL: [[18.65, 54.4]],
    RUS: [[30.25, 59.9], [37.8, 44.7], [131.9, 43.1]], ISL: [[-21.9, 64.15]], ITA: [[8.92, 44.4], [15.9, 38.45]], MLT: [[14.5, 35.9]], GRC: [[23.62, 37.94]],
    HRV: [[14.43, 45.33]], SVN: [[13.73, 45.55]], MNE: [[19.1, 42.1]], ALB: [[19.45, 41.32]], TUR: [[28.98, 41.0], [34.63, 36.8]], CYP: [[33.03, 34.65]],
    BGR: [[27.92, 43.2]], ROU: [[28.65, 44.17]], UKR: [[30.73, 46.48]], GEO: [[41.65, 42.15]], KGD: [[20.5, 54.7]],
    // Medio Oriente e Nord Africa
    EGY: [[29.88, 31.2], [32.3, 31.27]], JOR: [[35.0, 29.52]], ISR: [[35.0, 32.82]], LBN: [[35.5, 33.9]], SYR: [[35.78, 35.52]], SAU: [[39.17, 21.48], [50.2, 26.5]],
    ARE: [[55.03, 25.0]], OMN: [[58.6, 23.62]], QAT: [[51.6, 25.3]], KWT: [[47.95, 29.37]], BHR: [[50.6, 26.2]], IRQ: [[47.95, 30.05]], IRN: [[56.27, 27.15]],
    YEM: [[44.98, 12.8]], MAR: [[-7.6, 33.6]], DZA: [[3.06, 36.77]], TUN: [[10.3, 36.8]], LBY: [[13.18, 32.9]],
    // Africa
    SEN: [[-17.43, 14.68]], GMB: [[-16.58, 13.45]], GIN: [[-13.7, 9.5]], SLE: [[-13.23, 8.5]], LBR: [[-10.8, 6.33]], CIV: [[-4.02, 5.27]], GHA: [[0.0, 5.63]],
    TGO: [[1.28, 6.13]], BEN: [[2.42, 6.35]], NGA: [[3.38, 6.43]], CMR: [[9.68, 4.05]], GAB: [[9.45, 0.4]], COG: [[11.85, -4.8]], COD: [[12.35, -6.0]],
    AGO: [[13.23, -8.8]], NAM: [[14.5, -22.95]], ZAF: [[31.03, -29.87], [18.43, -33.9]], MOZ: [[32.6, -25.97], [34.85, -19.8]], MDG: [[46.32, -15.72]],
    TZA: [[39.3, -6.82]], KEN: [[39.67, -4.05]], SOM: [[45.33, 2.03]], SOL: [[44.05, 10.45]], DJI: [[43.13, 11.6]], ERI: [[39.45, 15.6]], SDN: [[37.22, 19.6]],
    MRT: [[-16.03, 18.1]], CPV: [[-23.5, 14.92]], SYC: [[55.45, -4.62]],
    // Asia
    PAK: [[67.0, 24.8]], IND: [[72.85, 18.95], [80.3, 13.1]], LKA: [[79.85, 6.95]], BGD: [[91.8, 22.3]], MMR: [[96.2, 16.75]], THA: [[100.88, 13.08]],
    KHM: [[103.5, 10.6]], VNM: [[106.75, 10.7], [106.7, 20.85]], MYS: [[101.4, 3.0]], SGP: [[103.82, 1.26]], IDN: [[106.88, -6.1], [112.73, -7.2]],
    PHL: [[120.95, 14.58]], CHN: [[121.85, 31.2], [114.25, 22.5], [117.75, 38.98]], HKG: [[114.15, 22.3]], TWN: [[120.28, 22.6]], KOR: [[129.05, 35.08]],
    PRK: [[125.35, 38.72]], JPN: [[139.65, 35.43], [135.2, 34.65]], BRN: [[114.95, 4.95]], TLS: [[125.57, -8.55]],
    // Oceania
    AUS: [[151.2, -33.95], [115.75, -32.05]], NZL: [[174.8, -36.83]], PNG: [[147.15, -9.47]], FJI: [[178.42, -18.13]],
    // Americhe
    USA: [[-74.05, 40.65], [-118.25, 33.73], [-95.0, 29.68], [-81.1, 32.08]], CAN: [[-123.1, 49.3], [-63.57, 44.65]], MEX: [[-104.3, 19.05], [-96.13, 19.2]],
    GTM: [[-90.8, 13.92]], SLV: [[-89.83, 13.57]], NIC: [[-87.17, 12.48]], HND: [[-87.95, 15.83]], CRI: [[-83.03, 9.98]], PAN: [[-79.57, 8.95], [-79.9, 9.35]], CUB: [[-82.37, 23.13]], JAM: [[-76.8, 17.95]],
    HTI: [[-72.35, 18.55]], DOM: [[-69.9, 18.47]], PRI: [[-66.1, 18.45]], TTO: [[-61.52, 10.65]], COL: [[-75.53, 10.4], [-77.07, 3.88]], VEN: [[-66.93, 10.6]],
    GUY: [[-58.17, 6.82]], SUR: [[-55.17, 5.85]], ECU: [[-79.9, -2.2]], PER: [[-77.15, -12.05]], CHL: [[-71.62, -33.03]], ARG: [[-58.37, -34.6]],
    URY: [[-56.2, -34.9]], BRA: [[-46.3, -23.95], [-38.5, -12.95], [-48.5, -1.45]], BHS: [[-77.35, 25.08]],
  };

  // rete delle rotte marittime: nodi (lon, lat) nei mari, negli stretti e attorno ai capi; archi solo sull'acqua
  window.GD_MARE = {
    n: {
      celtico: [-8, 50], irlanda: [-5.3, 52.5], manica: [-2.5, 50], nordsea: [3, 54], skagerrak: [9.5, 57.8], baltico: [17, 55.6], baltico_n: [21.5, 59.3],
      norvegia: [4, 61], islanda: [-18, 62], biscaglia: [-8.5, 45.5], finisterre: [-10.5, 42.5], madeira: [-14, 34], gibilterra: [-5.8, 35.95],
      alboran: [-1.5, 36.4], baleari: [4.5, 39.5], sardegna: [8.3, 38.3], ligure: [8.7, 43.5], sicilia: [12.5, 36.9], ionio: [18.5, 36.5], otranto: [19, 40.2],
      adriatico: [15.5, 42.8], creta: [24.5, 34.9], egeo: [24.8, 38.6], dardanelli: [26.3, 40.1], bosforo: [29.1, 41.3], marnero: [33, 43.2], levante: [33.5, 33.6],
      portsaid: [32.4, 31.6], suez: [32.6, 29.6], marrosso: [37.6, 21], babelmandeb: [43.4, 12.6], aden: [48, 12.6], arabico: [62, 16], hormuz: [56.6, 26.4],
      golfo: [51.5, 27.3], somalia: [52, 6], africa_e: [44.5, -5], canale_moz: [41.5, -16], mozambico: [37.5, -25], agulhas: [22, -36.5],
      buonasperanza: [17, -35], namibia: [11, -22], angola: [9, -10], guinea: [2, 2.5], liberia: [-12, 5], capoverde: [-22, 15],
      atlantico_c: [-40, 22], atlantico_n: [-40, 46], atlantico_s: [-18, -15], brasile_ne: [-33.5, -7], salvador: [-36.5, -14], rio: [-41, -24.5],
      plata: [-54, -36.5], patagonia: [-62, -46], capohorn: [-66.5, -56.8], cile_s: [-76, -48], cile: [-74.5, -34], peru: [-80, -13], ecuador_p: [-82.5, -2],
      panama_p: [-79.5, 7.5], panama_a: [-79.8, 9.8], caraibi: [-75.5, 14], antille: [-63, 15.5], yucatan: [-86, 21.6], golfomessico: [-91, 25.5],
      florida: [-82, 24.2], bahamas: [-78.8, 28], hatteras: [-74, 35], nyork: [-71.5, 40], halifax: [-61, 43.5], messico_p: [-106.5, 18], california: [-121, 32.5],
      vancouver: [-126.5, 48.2], pacifico_ne: [-145, 42], pacifico_n: [-175, 44], pacifico_nw: [160, 39], hawaii: [-156, 20], pacifico_s: [-150, -18],
      figi: [176, -20], tasman: [168, -38], australia_e: [154, -32], corallo: [155, -16], bass: [146.5, -39.8], australia_s: [129, -37], australia_w: [111, -31],
      lombok: [115.7, -9.4], timor: [124, -10.3], torres: [141.5, -10.2], giava: [111, -5.5], singapore: [104.2, 1.2], malacca: [98.5, 4.8], andamane: [94, 6.5],
      bengala: [88, 16], india_s: [79, 4.8], indiano: [75, -15], thailandia: [102, 9], cinamer: [113, 12], filippine: [121, 18.5], taiwan: [120.8, 21.3],
      cinaest: [124, 30], giallo: [123, 36], coreastr: [128.8, 34], giappone: [133.5, 32.3], tokyo: [140.5, 34.6], giappone_n: [135, 41],
    },
    e: [
      "celtico irlanda", "celtico manica", "celtico biscaglia", "celtico atlantico_n", "manica nordsea", "nordsea skagerrak", "nordsea norvegia", "skagerrak baltico",
      "baltico baltico_n", "norvegia islanda", "islanda atlantico_n", "biscaglia finisterre", "finisterre madeira", "finisterre atlantico_n", "madeira gibilterra",
      "madeira capoverde", "madeira atlantico_c", "gibilterra alboran", "alboran baleari", "baleari sardegna", "baleari ligure", "ligure sardegna", "sardegna sicilia",
      "sicilia ionio", "ionio otranto", "otranto adriatico", "ionio creta", "creta egeo", "egeo dardanelli", "dardanelli bosforo", "bosforo marnero",
      "creta levante", "creta portsaid", "levante portsaid", "portsaid suez", "suez marrosso", "marrosso babelmandeb", "babelmandeb aden", "aden somalia",
      "aden arabico", "arabico hormuz", "hormuz golfo", "arabico india_s", "somalia arabico", "somalia africa_e", "africa_e canale_moz", "canale_moz mozambico",
      "mozambico agulhas", "agulhas buonasperanza", "agulhas indiano", "buonasperanza namibia", "namibia angola", "angola guinea", "guinea liberia",
      "liberia capoverde", "capoverde atlantico_c", "capoverde brasile_ne", "guinea atlantico_s", "atlantico_s brasile_ne", "atlantico_s buonasperanza",
      "brasile_ne salvador", "salvador rio", "rio plata", "rio buonasperanza", "plata patagonia", "patagonia capohorn", "capohorn cile_s", "cile_s cile",
      "cile peru", "peru ecuador_p", "ecuador_p panama_p", "panama_p panama_a", "panama_a caraibi", "caraibi antille", "caraibi yucatan", "antille atlantico_c",
      "antille brasile_ne", "yucatan golfomessico", "golfomessico florida", "yucatan florida", "florida bahamas", "bahamas hatteras", "bahamas atlantico_c",
      "hatteras nyork", "nyork halifax", "halifax atlantico_n", "nyork atlantico_n", "atlantico_c atlantico_n", "panama_p messico_p", "messico_p california",
      "california vancouver", "california hawaii", "vancouver pacifico_ne", "california pacifico_ne", "pacifico_ne pacifico_n", "pacifico_n pacifico_nw",
      "pacifico_n hawaii", "hawaii pacifico_s", "pacifico_s peru", "pacifico_s figi", "figi tasman", "figi corallo", "tasman australia_e", "australia_e bass",
      "australia_e corallo", "corallo torres", "bass australia_s", "australia_s australia_w", "australia_w lombok", "australia_w indiano", "indiano india_s",
      "indiano lombok", "lombok giava", "timor torres", "timor lombok", "giava singapore", "singapore malacca", "malacca andamane", "andamane india_s",
      "andamane bengala", "bengala india_s", "singapore thailandia", "thailandia cinamer", "singapore cinamer", "cinamer taiwan", "cinamer filippine",
      "filippine taiwan", "filippine pacifico_nw", "taiwan cinaest", "cinaest giallo", "cinaest coreastr", "giallo coreastr", "coreastr giappone",
      "coreastr giappone_n", "giappone tokyo", "tokyo pacifico_nw", "giappone_n pacifico_nw", "cinaest giappone",
    ],
  };
})();
