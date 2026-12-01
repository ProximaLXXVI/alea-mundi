// Uso: node build/test-bandiere-federazioni.js <eseguibile Chrome>
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const esempi = [
  ["Europa", "Unione del Benelux", "F", "BEL NLD LUX"],
  ["Europa", "Repubblica iberica", "R", "ESP PRT"],
  ["Europa", "Federazione del Baltico", "F", "LTU LVA EST"],
  ["Europa", "Federazione danubiana", "F", "AUT HUN SVK CZE"],
  ["Europa", "Unione delle Pianure Slave", "R", "POL CZE SVK"],
  ["Nord Europa", "Consiglio dei Mari del Nord", "F", "DNK NOR SWE FIN ISL"],
  ["America Latina", "Federazione dell’Istmo", "F", "GTM SLV HND NIC CRI"],
  ["America Latina", "Unione Bolivariana dei Caraibi", "R", "COL VEN ECU"],
  ["America Latina", "Federazione andina", "F", "PER BOL CHL"],
  ["America Latina", "Repubblica del Río de la Plata", "R", "ARG URY PRY"],
  ["Mondo arabo", "Federazione del Levante", "F", "SYR JOR LBN IRQ"],
  ["Mondo arabo", "Repubblica del Golfo", "R", "QAT KWT ARE BHR OMN"],
  ["Mondo arabo", "Federazione delle Oasi", "F", "MAR DZA TUN LBY"],
  ["Africa", "Repubblica dei fiumi Senegal e Gambia", "R", "SEN GMB"],
  ["Africa", "Federazione del Sahel occidentale", "F", "MLI NER BFA"],
  ["Africa", "Federazione dei Grandi Laghi", "F", "UGA KEN TZA RWA BDI"],
  ["Asia", "Unione dello Stretto di Malacca", "R", "MYS SGP IDN"],
  ["Asia", "Federazione del Mekong", "F", "THA KHM LAO VNM"],
  ["Asia", "Unione del Pacifico occidentale", "F", "JPN KOR PHL"],
  ["Asia", "Democrazia digitale dell’Asia orientale", "W", "KOR JPN TWN"],
  ["Oceania", "Governo dell’IA del Pacifico", "Z", "NZL AUS FJI"],
  ["Mondo", "Federazione mondiale dei continenti", "U", "CAN BRA FRA GHA JPN AUS"],
  ["Africa", "Unione della Costa Swahili", "F", "TZA KEN MOZ"],
  ["Asia", "Federazione delle Isole del Pacifico", "F", "PHL IDN BRN"],
];
const stagione = [
  ["Europa", "Federazione dell’Adriatico", "F", "ITA ALB BGR BIH GRC MKD MLT MNE SMR SRB SVN"],
  ["Nord Europa", "Federazione del Nord Europa", "F", "GBR EST FIN IRL LTU LVA"],
];

function caricaGeneratore() {
  const ctx = vm.createContext({});
  ctx.window = ctx;
  for (const file of ["data.js", "flagcolors.js", "flagderivata-dati.js", "flagcomp.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../js", file), "utf8"), ctx, { filename: file });
    if (file === "data.js") ctx.GD = { META: ctx.GEO_DATA.meta };
  }
  return ctx;
}

async function verificaMiniature(chrome) {
  const ctx = caricaGeneratore(), FC = ctx.GD.flagComp;
  const repertorio = ctx.GD_FLAGDERIVATA_DATI;
  const bandiere = [...esempi, ...stagione].map(([, nome, gov, codici]) => {
    const members = codici.split(" ");
    const recipe = FC.recipe(nome, { gov, members, bandieraUnione: true });
    const src = FC.render(recipe, { width: 36, height: 24 });
    assert.doesNotMatch(decodeURIComponent(src), /<image\b/);
    const raw = repertorio.originali[repertorio.bandiere[members[0]]];
    assert.ok(raw, members[0]);
    const fondatore = raw.startsWith("data:") ? raw : "data:image/svg+xml;utf8," + encodeURIComponent(raw);
    return { nome, src, fondatore, recipe };
  });
  const [adriatico, nord] = bandiere.slice(-2).map(b => b.recipe);
  assert.equal(adriatico.forma, "verticale");
  assert.equal(adriatico.stelle, "cerchio");
  assert.equal(adriatico.m.length, 11);
  assert.equal(nord.forma, "cantone");
  assert.equal(new Set(bandiere.map(b => b.recipe.simbolo).filter(Boolean)).size, 3);
  assert.ok(new Set(bandiere.map(b => b.recipe.forma)).size >= 8);

  const puppeteer = require("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--disable-background-networking"] });
  try {
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    const report = await page.evaluate(async (flags) => {
      const w = 36, h = 24, canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      async function pixel(uri) {
        const image = new Image();
        image.src = uri;
        await image.decode();
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(image, 0, 0, w, h);
        return { dati: ctx.getImageData(0, 0, w, h).data, w: image.naturalWidth, h: image.naturalHeight };
      }
      const preparate = await Promise.all(flags.map(async ({ nome, src, fondatore }) => ({
        nome, nuova: await pixel(src), fondatore: await pixel(fondatore),
      })));
      const confronti = [];
      function confronta(a, b, titolo) {
        let diversi = 0;
        for (let i = 0; i < a.length; i += 4) {
          if (Math.hypot(a[i]-b[i], a[i+1]-b[i+1], a[i+2]-b[i+2]) > 75) diversi++;
        }
        confronti.push({ titolo, quota: diversi / (w * h) });
      }
      for (let i = 0; i < preparate.length; i++) {
        const { nome, nuova, fondatore } = preparate[i];
        confronta(nuova.dati, fondatore.dati, nome + " / fondatore");
        for (const altra of preparate.slice(i + 1)) confronta(nuova.dati, altra.nuova.dati, nome + " / " + altra.nome);
      }
      return { dimensioni: preparate.every(({ nuova }) => nuova.w === w && nuova.h === h), confronti };
    }, bandiere.map(({ nome, src, fondatore }) => ({ nome, src, fondatore })));
    assert.ok(report.dimensioni, "Le miniature devono essere a 36×24");
    const soglia = 0.18;
    const ordinati = report.confronti.sort((a, b) => a.quota - b.quota);
    const simili = ordinati.filter(({ quota }) => quota < soglia);
    assert.equal(simili.length, 0, simili.map(c => `${c.titolo} (${(100*c.quota).toFixed(1)}% di pixel diversi)`).join("\n"));
    console.log(`${bandiere.length} bandiere, ${ordinati.length} confronti a 36×24. Differenza minima ${(100*ordinati[0].quota).toFixed(1)}%.`);
  } finally { await browser.close(); }
}

if (require.main === module) {
  assert.ok(process.argv[2], "Indicare il percorso dell’eseguibile di Chrome");
  verificaMiniature(process.argv[2]).catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = { esempi, stagione };
