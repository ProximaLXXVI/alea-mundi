const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const { caricaMotore } = require("../server/motore");
const { bandiereEpisodio } = require("../server/bandiere");
const patch = require("../server/patch");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "index.html"), "utf8");
const files = [...app.matchAll(/<script src="js\/([^"]+)"/g)].map((m) => m[1]);
const needed = new Set(["data.js", "flagcolors.js", "emblems.js", "armoria-charges.js", "armoria.js",
  "armoria-bbox.js", "flagderivata-dati.js", "flagderivata.js", "flagderivata-v4.js", "bandiere-nuove.js", "flagcomp.js"]);
function load(withDerived, withRevision = withDerived) {
  const ctx = { FLAG_DATA: {} };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) {
    if (!needed.has(f) || (!withDerived && f.startsWith("flagderivata"))) continue;
    if (!withRevision && f === "flagderivata-v4.js") continue;
    vm.runInContext(fs.readFileSync(path.join(root, "js", f), "utf8"), ctx, { filename: f });
    if (f === "data.js") ctx.GD = { META: ctx.GEO_DATA.meta };
  }
  return ctx;
}
const appCtx = load(true);
const FC = appCtx.GD.flagComp;
const legacy = load(false).GD.flagComp;
const previous = load(true, false).GD.flagComp;
const names = [
  ["Impero di Bolivia", ["BOL"], "M"], ["Repubblica Popolare di Lituania", ["LTU"], "C"],
  ["Regno Unito di Spagna e Portogallo", ["ESP", "PRT"], "M", true],
  ["Califfato di Turchia", ["TUR"], "L"], ["Unione Scandinava", ["NOR", "SWE", "DNK"], "F", true],
  ["Dominio della Giamaica", ["JAM"], "P"], ["Gran Colombia", ["COL", "VEN", "ECU"], "F", true],
  ["Stato Nazionale di Serbia", ["SRB"], "N"], ["Repubblica Unita di Ucraina e Bielorussia", ["UKR", "BLR"], "R", true],
  ["Teocrazia d’Etiopia", ["ETH"], "T"], ["Impero del Brasile", ["BRA"], "M"],
  ["Regno di Jugoslavia", ["SRB", "HRV"], "M", true],
];
const decode = (uri) => decodeURIComponent(uri.slice(uri.indexOf(",") + 1));
for (const [name, members, gov, union] of names) {
  const info = { members, gov, union };
  const rec = FC.recipe(name, info);
  const storica = name === "Gran Colombia" || name === "Regno di Jugoslavia";
  assert.equal(rec.v, union && !storica ? 5 : 4, name);
  const rendered = FC.render(rec);
  assert.match(decode(rendered), /^<svg\b/);
  assert.equal(FC.render(JSON.parse(JSON.stringify(rec))), rendered);
  assert.equal(FC.render(FC.recipe(name, { ...info, profile: { area: "other" } })), rendered);
  const oldRecipe = legacy.recipeV1(name, info);
  assert.equal(oldRecipe.v, 1);
  assert.equal(FC.render(JSON.parse(JSON.stringify(oldRecipe))), legacy.render(oldRecipe), name);
  const previousRecipe = { v: 3, nome: name, info };
  assert.equal(previousRecipe.v, 3, name);
  assert.equal(FC.render(JSON.parse(JSON.stringify(previousRecipe))), previous.render(previousRecipe), name);
  if (rec.v === 5) assert.doesNotMatch(decode(rendered), /<image\b/);
  const small = FC.render(rec, { width: 36, height: 24 });
  assert.match(decode(small), /^<svg\b/);
}
for (const [name, founder, gov, key] of [
  ["Impero del Brasile", "BRA", "M", "BRA-impero"],
  ["Regno di Jugoslavia", "SRB", "M", "YUG-regno"],
]) {
  assert.equal(decode(FC.render(FC.recipe(name, { members: [founder], gov }))),
    appCtx.GD_FLAGDERIVATA_DATI.fonti["flags-storiche/" + key]);
}
const lituana = { members: ["LTU", "LVA"], gov: "C", union: true };
assert.equal(decode(FC.render({ v: 4, nome: "Unione socialista lituana", info: lituana })),
  appCtx.GD_FLAGDERIVATA_DATI.fonti["flags-storiche/LTU-rss"]);
assert.equal(FC.recipe("Unione socialista lituana", lituana).v, 5);
assert.notEqual(FC.render(FC.recipe("Dominio della Giamaica", { members: ["JAM"], gov: "P", protector: "GBR" })),
  FC.render(FC.recipe("Dominio della Giamaica", { members: ["JAM"], gov: "P" })));

const game = caricaMotore();
game.newGame("storia");
game.state.nations.N99 = { home: "ITA", n: "Federazione dell’Adriatico", gov: "F", fed: true, flag: "=ITA",
  flagMembers: ["ITA", "USA", "ALB", "SVN"] };
for (const id of ["ITA", "ALB", "SVN", "HRV", "BIH", "MNE"]) game.state.owner[id] = "N99";
const adriatico = () => game.compInfo("N99");
const chiaveAdriatico = () => game.compKey(game.name("N99"), adriatico());
const bandieraAdriatico = () => FC.render(FC.recipe(game.name("N99"), adriatico()));
const chiavePrima = chiaveAdriatico(), bandieraPrima = bandieraAdriatico();
assert.equal(adriatico().members.join(","), "ITA,ALB,BIH,HRV,MNE,SVN");
assert.ok(game.composesFlag("N99"));
assert.match(decode(bandieraPrima), /<svg\b/);
game.state.owner.SVN = "SVN";
assert.notEqual(chiaveAdriatico(), chiavePrima);
assert.notEqual(bandieraAdriatico(), bandieraPrima);
game.state.owner.SVN = "N99";
assert.equal(chiaveAdriatico(), chiavePrima);
assert.equal(bandieraAdriatico(), bandieraPrima);
game.newGame("storia");
const original = game.flagSrc("ITA");
game.state.nations.BOL = { home: "BOL", n: "Impero di Bolivia", gov: "M", flagMembers: ["BOL"] };
const name = game.name("BOL");
const info = game.compInfo("BOL");
assert.ok(game.composesFlag("BOL"));
const k = game.compKey(name, info);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alea-bandiere-derivate-"));
try {
  const mapping = bandiereEpisodio(game, patch, { inizio: game.state, passi: [] }, tmp);
  const svg = fs.readFileSync(path.join(tmp, mapping[k]), "utf8");
  assert.equal(svg, decode(FC.render(FC.recipe(name, info))));
  assert.equal(game.flagSrc("ITA"), original);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`${names.length} casi, ricette v1 e v3 rilette, SVG storico e parità app-server verificati.`);

// Uso con Chrome e puppeteer-core: node build/test-bandiere-derivate.js <galleria.html> <chrome>
async function verifyGallery(gallery, chrome) {
  const puppeteer = require("puppeteer-core");
  const { pathToFileURL } = require("node:url");
  const flagsDir = path.join(__dirname, "out-flags");
  const nationalIds = new Set(Object.values(appCtx.GEO_DATA.meta).map(country => country.f));
  const flags = fs.readdirSync(flagsDir)
    .filter(file => /\.(?:svg|png)$/i.test(file) &&
      (nationalIds.has(path.parse(file).name) || /^[a-z]{2}(?:-[a-z]{2,3})?\./i.test(file)))
    .map(file => {
      const type = file.endsWith(".png") ? "png" : "svg+xml";
      const data = fs.readFileSync(path.join(flagsDir, file)).toString("base64");
      return { file, uri: `data:image/${type};base64,${data}` };
    });
  assert(flags.length >= 190, "Il repertorio delle bandiere nazionali è incompleto");
  const priorNorway = fs.readFileSync(path.join(flagsDir, "no.svg"), "utf8")
    .replace(/#ed2939|#002664/gi, color => color.toLowerCase() === "#ed2939" ? "#002664" : "#ed2939");
  const priorNorwayUri = "data:image/svg+xml;base64," + Buffer.from(priorNorway).toString("base64");
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true, args: ["--disable-background-networking"],
  });
  try {
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.goto(pathToFileURL(path.resolve(gallery)).href);
    const report = await page.evaluate(async ({ flags, priorNorwayUri }) => {
      const images = [...document.images];
      await Promise.all(images.map(image => image.decode()));
      const mini = [...document.querySelectorAll(".mini")];
      const canvas = document.createElement("canvas");
      canvas.width = 36;
      canvas.height = 24;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      function raster(image, stretch = false) {
        const scale = Math.min(36 / image.naturalWidth, 24 / image.naturalHeight);
        const w = stretch ? 36 : image.naturalWidth * scale;
        const h = stretch ? 24 : image.naturalHeight * scale;
        // Stesso sfondo sotto le bandiere non rettangolari.
        ctx.fillStyle = "#121822";
        ctx.fillRect(0, 0, 36, 24);
        ctx.drawImage(image, (36 - w) / 2, (24 - h) / 2, w, h);
        return ctx.getImageData(0, 0, 36, 24).data;
      }
      function colorDistance(base, i, proposal, j) {
        return Math.max(Math.abs(base[i] - proposal[j]), Math.abs(base[i + 1] - proposal[j + 1]),
          Math.abs(base[i + 2] - proposal[j + 2]));
      }
      function differences(base, proposal) {
        let changed = 0;
        for (let i = 0; i < base.length; i += 4) {
          if (colorDistance(base, i, proposal, i) >= 48) changed += 1;
        }
        return changed;
      }
      // Una croce quasi uguale resta una collisione se il solo scarto è la
      // posizione del bordo dopo la rasterizzazione.
      function differencesBeyondEdges(base, proposal) {
        let changed = 0;
        for (let y = 0; y < 24; y += 1) {
          for (let x = 0; x < 36; x += 1) {
            const i = (y * 36 + x) * 4;
            if (colorDistance(base, i, proposal, i) < 64) continue;
            let nearby = false;
            for (let row = Math.max(0, y - 2); row <= Math.min(23, y + 2) && !nearby; row += 1) {
              for (let col = Math.max(0, x - 2); col <= Math.min(35, x + 2) && !nearby; col += 1) {
                nearby = colorDistance(base, i, proposal, (row * 36 + col) * 4) < 64;
              }
            }
            if (!nearby) changed += 1;
          }
        }
        return changed;
      }
      function edgeShiftCandidate(base, proposal) {
        let xMin = 36, xMax = -1, yMin = 24, yMax = -1, changed = 0;
        for (let pixel = 0; pixel < 36 * 24; pixel += 1) {
          if (colorDistance(base, pixel * 4, proposal, pixel * 4) < 64) continue;
          const x = pixel % 36, y = Math.floor(pixel / 36);
          xMin = Math.min(xMin, x);
          xMax = Math.max(xMax, x);
          yMin = Math.min(yMin, y);
          yMax = Math.max(yMax, y);
          changed += 1;
        }
        return changed < 150 && (xMax - xMin >= 28 || yMax - yMin >= 19);
      }
      function similarity(base, proposal) {
        const changed = differences(base, proposal);
        const alignedEdges = edgeShiftCandidate(base, proposal);
        const beyondEdges = alignedEdges
          ? Math.max(differencesBeyondEdges(base, proposal), differencesBeyondEdges(proposal, base))
          : changed;
        return { changed, beyondEdges, tooSimilar: changed < 25 || (alignedEdges && beyondEdges <= 36) };
      }
      async function readFlag(uri) {
        const image = new Image();
        image.src = uri;
        await image.decode();
        return raster(image, true);
      }
      const originals = await Promise.all(flags.map(async ({ file, uri }) => ({ file, pixels: await readFlag(uri) })));
      const iceland = originals.find(item => item.file === "is.svg").pixels;
      const priorNorway = await readFlag(priorNorwayUri);
      const cases = [...document.querySelectorAll(".case[data-derived=true]")].map(card => {
        const base = card.querySelector(".bases img");
        const proposal = card.querySelector(".mini[alt^=Proposta]");
        // Il confronto tra paesi usa un campo normalizzato a 36 × 24.
        const normalized = raster(proposal, true);
        const matches = originals.map(({ file, pixels }) => ({ file, ...similarity(pixels, normalized) }))
          .filter(item => item.tooSimilar);
        return { name: card.querySelector("h3").textContent, changed: differences(raster(base), raster(proposal)), matches };
      });
      return {
        cases,
        images: images.length,
        mini: mini.length,
        dimensions: mini.every(image => image.clientWidth === 36 && image.clientHeight === 24),
        norwegianRegression: similarity(iceland, priorNorway),
      };
    }, { flags, priorNorwayUri });
    assert(report.cases.length > 0, "La galleria non contiene bandiere derivate");
    assert(report.dimensions, "Miniature diverse da 36 × 24");
    const failures = report.cases.flatMap(({ name, changed, matches }) => [
      ...(changed < 25 ? [`${name}: solo ${changed} pixel diversi dal fondatore`] : []),
      ...matches.map(item => `${name}: troppo simile a ${item.file} (${item.changed} pixel, ${item.beyondEdges} oltre i bordi)`),
    ]);
    assert.equal(failures.length, 0, failures.join("\n"));
    assert(report.norwegianRegression.tooSimilar,
      `La vecchia Norvegia deve essere respinta per somiglianza con l’Islanda (${JSON.stringify(report.norwegianRegression)})`);
    console.log(`${report.images} immagini offline, ${report.mini} miniature, ${report.cases.length} derivate confrontate con ${flags.length} bandiere nazionali a 36 × 24.`);
  } finally {
    await browser.close();
  }
}
if (require.main === module && process.argv[2]) {
  verifyGallery(...process.argv.slice(2)).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
