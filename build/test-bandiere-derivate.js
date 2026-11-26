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
