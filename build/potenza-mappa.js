const topojson = require("../vendor/topojson-client.min.js");

// Codice, area bonus, nomi, territorio usato per il punto sulla mappa, membri.
// Le isole sono assegnate per posizione geografica.
const regioni = [
  ["AM01", "Nord America", "Alaska", "Alaska", "ALA", "ALA"],
  ["AM02", "Nord America", "Canada boreale", "Boreal Canada", "CAN", "CAN"],
  ["AM03", "Nord America", "Québec e San Lorenzo", "Quebec and Saint Lawrence", "QUE", "QUE SPM"],
  ["AM04", "Nord America", "Groenlandia", "Greenland", "GRL", "GRL"],
  ["AM05", "Nord America", "Stati Uniti continentali", "Continental United States", "USA", "USA CAL TEX"],
  ["AM06", "Nord America", "Messico", "Mexico", "MEX", "MEX"],
  ["AM07", "Nord America", "Istmo centroamericano", "Central American Isthmus", "HND", "GTM BLZ SLV HND NIC CRI PAN"],
  ["AM08", "Nord America", "Caraibi", "Caribbean", "DOM", "CUB BHS TCA CYM JAM HTI DOM PRI VIR VGB AIA MAF SXM BLM KNA ATG MSR GLP DMA MTQ LCA VCT BRB GRD TTO ABW CUW BES BMU"],

  ["AM09", "Sud America", "Ande settentrionali", "Northern Andes", "COL", "COL VEN ECU"],
  ["AM10", "Sud America", "Ande centrali", "Central Andes", "BOL", "PER BOL"],
  ["AM11", "Sud America", "Brasile", "Brazil", "BRA", "BRA"],
  ["AM12", "Sud America", "Guiane", "Guianas", "GUY", "GUY SUR GUF"],
  ["AM13", "Sud America", "Cono Sud", "Southern Cone", "ARG", "ARG CHL URY PRY FLK"],

  ["AM14", "Europa", "Atlantico nordorientale", "Northeast Atlantic", "GBR", "GBR WLS SCO IRL IMN ISL FRO GGY JEY"],
  ["AM15", "Europa", "Paesi nordici", "Nordic Lands", "SWE", "NOR SWE FIN DNK ALD"],
  ["AM16", "Europa", "Penisola iberica", "Iberian Peninsula", "ESP", "ESP PRT EUS CAT AND GIB AZR MDR CNR"],
  ["AM17", "Europa", "Francia e Benelux", "France and Benelux", "FRA", "FRA BRE BEL FLA NLD LUX MCO"],
  ["AM18", "Europa", "Europa centrale", "Central Europe", "DEU", "DEU CHE AUT LIE CZE SVK HUN POL"],
  ["AM19", "Europa", "Italia e isole tirreniche", "Italy and the Tyrrhenian Islands", "ITA", "ITA PAD SAR COS SMR MLT"],
  ["AM20", "Europa", "Balcani e basso Danubio", "Balkans and Lower Danube", "SRB", "SVN HRV BIH MNE SRB KOS ALB MKD GRC BGR ROU"],
  ["AM21", "Europa", "Europa orientale", "Eastern Europe", "UKR", "UKR DNR LNR MDA TRN BLR LTU LVA EST KGD"],

  ["AM22", "Africa", "Maghreb", "Maghreb", "DZA", "MAR SAH DZA TUN LBY CEU"],
  ["AM23", "Africa", "Valle del Nilo", "Nile Valley", "SDN", "EGY SDN SDS"],
  ["AM24", "Africa", "Sahel", "Sahel", "NER", "MRT MLI BFA NER TCD SEN GMB CPV"],
  ["AM25", "Africa", "Golfo di Guinea", "Gulf of Guinea", "NGA", "GNB GIN SLE LBR CIV GHA TGO BEN NGA BIA CMR AMB GNQ GAB STP"],
  ["AM26", "Africa", "Bacino del Congo", "Congo Basin", "COD", "CAF COG COD"],
  ["AM27", "Africa", "Africa orientale e isole", "East Africa and Islands", "KEN", "ERI DJI ETH SOM SOL KEN UGA RWA BDI TZA ZAN SYC COM MYT MDG MRI REU"],
  ["AM28", "Africa", "Africa australe", "Southern Africa", "BWA", "AGO CAB NAM ZMB MWI MOZ ZWE BWA ZAF LSO SWZ SHN"],

  ["AM29", "Asia", "Russia", "Russia", "RUS", "RUS ICH"],
  ["AM30", "Asia", "Anatolia e Caucaso", "Anatolia and Caucasus", "TUR", "TUR CYP CYN GEO ABK OSS ARM AZE ART NAX"],
  ["AM31", "Asia", "Levante e Mesopotamia", "Levant and Mesopotamia", "IRQ", "SYR LBN ISR PSX JOR IRQ KUR"],
  ["AM32", "Asia", "Penisola arabica", "Arabian Peninsula", "SAU", "SAU YEM OMN MUS ARE QAT BHR KWT"],
  ["AM33", "Asia", "Iran e altopiani circostanti", "Iran and the Surrounding Highlands", "IRN", "IRN AFG PAK BAL"],
  ["AM34", "Asia", "Asia centrale", "Central Asia", "KAZ", "KAZ TKM UZB KGZ TJK"],
  ["AM35", "Asia", "Subcontinente indiano", "Indian Subcontinent", "IND", "IND NPL BTN BGD LKA MDV IOT"],
  ["AM36", "Asia", "Cina e Mongolia", "China and Mongolia", "CHN", "CHN MNG TIB ETK TWN HKG MAC"],
  ["AM37", "Asia", "Corea e Giappone", "Korea and Japan", "KOR", "PRK KOR JPN"],
  ["AM38", "Asia", "Indocina", "Mainland Southeast Asia", "THA", "MMR THA LAO KHM VNM"],
  ["AM39", "Asia", "Arcipelago malese", "Malay Archipelago", "IDN", "MYS SGP IDN BRN TLS PHL"],

  ["AM40", "Oceania", "Australia", "Australia", "AUS", "AUS WAU NFK"],
  ["AM41", "Oceania", "Melanesia e Micronesia", "Melanesia and Micronesia", "PNG", "PNG BOU SLB VUT NCL FJI PLW GUM MNP FSM MHL NRU"],
  ["AM42", "Oceania", "Nuova Zelanda e Polinesia", "New Zealand and Polynesia", "NZL", "NZL PYF KIR COK TON WLF WSM TUV NIU ASM HAW"],
];

const rotte = [
  ["AM01", "AM29"], ["AM02", "AM04"], ["AM04", "AM14"], ["AM08", "AM06"],
  ["AM08", "AM07"], ["AM08", "AM09"], ["AM11", "AM25"], ["AM14", "AM15"], ["AM14", "AM17"],
  ["AM16", "AM22"], ["AM19", "AM22"], ["AM27", "AM35"], ["AM32", "AM27"],
  ["AM36", "AM39"], ["AM39", "AM40"], ["AM40", "AM41"],
  ["AM40", "AM42"], ["AM41", "AM42"],
];

function preparaMappa({ topology, meta: paesi }) {
  const mondo = { mappa: "macroregioni-v1", ids: [], adj: {}, terra: {}, meta: {} };
  const geometrie = [], centri = {}, paesiRegione = {}; // membri: paesi di ogni macroregione (bandierine sul globo, Andrea 29/11)
  const regioniPerPaese = new Map();
  const forme = new Map(topology.objects.countries.geometries.map((g) => [g.id, g]));
  for (const [id, sub, n, en, centro, membri] of regioni) {
    const idsPaesi = membri.split(" ");
    let pop = 0;
    for (const paese of idsPaesi) {
      if (!forme.has(paese) || !paesi[paese] || regioniPerPaese.has(paese)) throw new Error(`Macroregioni: paese sconosciuto o ripetuto (${paese})`);
      regioniPerPaese.set(paese, id);
      pop += paesi[paese].pop || 0;
    }
    const forma = topojson.mergeArcs(topology, idsPaesi.map((paese) => forme.get(paese)));
    if (!forma.arcs.length || !idsPaesi.includes(centro)) throw new Error(`Macroregioni: geometria o centro mancante per ${id}`);
    geometrie.push({ id, ...forma });
    centri[id] = centro;
    paesiRegione[id] = [centro, ...idsPaesi.filter((paese) => paese !== centro)];
    mondo.ids.push(id);
    mondo.meta[id] = { n, en, pop, sub, f: paesi[centro].f };
    mondo.terra[id] = [];
  }

  for (const [paese, id] of regioniPerPaese) {
    for (const vicino of paesi[paese].land) {
      const altro = regioniPerPaese.get(vicino);
      if (altro && altro !== id && !mondo.terra[id].includes(altro)) {
        mondo.terra[id].push(altro);
        mondo.terra[altro].push(id);
      }
    }
  }
  for (const id of mondo.ids) mondo.adj[id] = [...mondo.terra[id]];
  for (const [a, b] of rotte) {
    if (mondo.adj[a].includes(b)) throw new Error(`Macroregioni: rotta duplicata o già collegata via terra (${a}, ${b})`);
    mondo.adj[a].push(b);
    mondo.adj[b].push(a);
  }

  const raggiunti = new Set([mondo.ids[0]]);
  for (const id of raggiunti) for (const vicino of mondo.adj[id]) raggiunti.add(vicino);
  if (regioniPerPaese.size !== forme.size - Number(forme.has("ATA")) || raggiunti.size !== 42 || mondo.ids.length !== 42) {
    const mancanti = [...forme.keys()].filter((id) => id !== "ATA" && !regioniPerPaese.has(id));
    const isolati = mondo.ids.filter((id) => !raggiunti.has(id));
    throw new Error(`Macroregioni: paesi mancanti [${mancanti}], regioni irraggiungibili [${isolati}]`);
  }
  return { mondo, geometrie, centri, membri: paesiRegione };
}

module.exports = { preparaMappa };
