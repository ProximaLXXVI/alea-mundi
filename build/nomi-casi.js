// Casi noti: unioni storiche e bandiere
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flags.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
const G = ctx.GD.game;
const casi = [["IRQ", ["JOR"]], ["IRQ", ["KWT"]], ["IRQ", ["SYR", "EGY"]], ["EGY", ["SYR"]], ["COL", ["VEN", "ECU"]], ["SRB", ["HRV", "BIH", "SVN"]], ["SWE", ["NOR"]], ["CZE", ["SVK"]], ["RUS", ["BLR"]], ["RUS", ["UKR", "BLR", "KAZ", "UZB"]], ["KOR", ["PRK"]], ["SEN", ["MLI"]], ["DEU", ["POL", "FRA"]], ["ITA", ["FRA", "ESP"]], ["SAU", ["YEM", "OMN", "ARE"]]];
for (const [o, add] of casi) {
  G.newGame();
  for (let i = 0; i < 9; i++) G.state.round++;
  for (const x of add) G.state.owner[x] = o;
  G.state.since = {};
  G.updateTitle(o, true);
  const f = G.flagSrc(o);
  const fk = (G.nation(o) || {}).flag || "(paese)";
  console.log(`${G.origName(o)} + ${add.join(",")} → ${G.name(o)}  [bandiera: ${fk}${f && f.startsWith("data:") ? "" : " ?"}]`);
}
