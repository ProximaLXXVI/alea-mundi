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
  "armoria-bbox.js", "flagderivata-dati.js", "flagderivata.js", "flagcomp.js"]);
function load(withDerived) {
  const ctx = { FLAG_DATA: {} };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) {
    if (!needed.has(f) || (!withDerived && f.startsWith("flagderivata"))) continue;
    vm.runInContext(fs.readFileSync(path.join(root, "js", f), "utf8"), ctx, { filename: f });
    if (f === "data.js") ctx.GD = { META: ctx.GEO_DATA.meta };
  }
  return ctx;
}
const appCtx = load(true);
const FC = appCtx.GD.flagComp;
const legacy = load(false).GD.flagComp;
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
  assert.equal(rec.v, 3, name);
  const rendered = FC.render(rec);
  assert.match(decode(rendered), /^<svg\b/);
  assert.equal(FC.render(JSON.parse(JSON.stringify(rec))), rendered);
  assert.equal(FC.render(FC.recipe(name, { ...info, profile: { area: "other" } })), rendered);
  const oldRecipe = legacy.recipe(name, info);
  assert.equal(oldRecipe.v, 1);
  assert.equal(FC.render(JSON.parse(JSON.stringify(oldRecipe))), legacy.render(oldRecipe), name);
  const small = FC.render(rec, { width: 36, height: 24 });
  assert.match(decode(small), /^<svg\b/);
  if (members[0] === "BOL") assert.match(decode(small), /width="36" height="24"/);
}
for (const [name, founder, gov, key] of [
  ["Impero del Brasile", "BRA", "M", "BRA-impero"],
  ["Regno di Jugoslavia", "SRB", "M", "YUG-regno"],
  ["Repubblica Popolare di Lituania", "LTU", "C", "LTU-rss"],
]) {
  assert.equal(decode(FC.render(FC.recipe(name, { members: [founder], gov }))),
    appCtx.GD_FLAGDERIVATA_DATI.fonti["flags-storiche/" + key]);
}

const game = caricaMotore();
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
console.log(`${names.length} casi, ricette v1 rilette, SVG storico e parità app-server verificati.`);

// Uso con Chrome e puppeteer-core: node build/test-bandiere-derivate.js <galleria.html> <chrome>
async function verifyGallery(gallery, chrome) {
  const puppeteer = require("puppeteer-core");
  const { pathToFileURL } = require("node:url");
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: true, args: ["--disable-background-networking"],
  });
  try {
    const page = await browser.newPage();
    await page.setOfflineMode(true);
    await page.goto(pathToFileURL(path.resolve(gallery)).href);
    const report = await page.evaluate(async () => {
      const images = [...document.images];
      await Promise.all(images.map(image => image.decode()));
      const mini = [...document.querySelectorAll(".mini")];
      const canvas = document.createElement("canvas");
      canvas.width = 36;
      canvas.height = 24;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      function raster(image) {
        const scale = Math.min(36 / image.naturalWidth, 24 / image.naturalHeight);
        const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
        // Stesso sfondo sotto le bandiere non rettangolari.
        ctx.fillStyle = "#121822";
        ctx.fillRect(0, 0, 36, 24);
        ctx.drawImage(image, (36 - w) / 2, (24 - h) / 2, w, h);
        return ctx.getImageData(0, 0, 36, 24).data;
      }
      const cases = [...document.querySelectorAll(".case[data-derived=true]")].map(card => {
        const base = raster(card.querySelector(".bases img"));
        const proposal = raster(card.querySelector(".mini[alt^=Proposta]"));
        let changed = 0;
        for (let i = 0; i < base.length; i += 4) {
          const delta = Math.max(Math.abs(base[i] - proposal[i]), Math.abs(base[i + 1] - proposal[i + 1]),
            Math.abs(base[i + 2] - proposal[i + 2]));
          if (delta >= 48) changed += 1;
        }
        return { name: card.querySelector("h3").textContent, changed };
      });
      return {
        cases,
        images: images.length,
        mini: mini.length,
        dimensions: mini.every(image => image.clientWidth === 36 && image.clientHeight === 24),
      };
    });
    assert(report.cases.length > 0, "La galleria non contiene bandiere derivate");
    assert(report.dimensions, "Miniature diverse da 36 × 24");
    for (const { name, changed } of report.cases) {
      assert(changed >= 25, `${name}: solo ${changed} pixel distinguibili a 36 × 24`);
    }
    console.log(`${report.images} immagini offline, ${report.mini} miniature, ${report.cases.length} derivate distinguibili a 36 × 24.`);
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
