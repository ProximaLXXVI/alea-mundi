// Lore: notizie per tipo, esempi, e casi noti (Nuovo Impero Romano, Unione Sovietica)
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Map, Number, String, encodeURIComponent, performance };
ctx.window = ctx; ctx.localStorage = { getItem: () => null, setItem: () => {} };
vm.createContext(ctx);
for (const f of ["../vendor/topojson-client.min.js", "data.js", "flaggen.js", "names.js", "storici.js", "politica.js", "lore.js", "game.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx, { filename: f });
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "flags.js"), "utf8"), ctx);
const G = ctx.GD.game;
G.newGame();
const by = {}, ex = {}; let tot = 0, major = 0;
for (let i = 0; i < 300 && !G.state.over; i++) {
  const e = G.simulate(10);
  for (const n of e.news) { tot++; if (!n.minor) major++; const k = n.type + (n.minor ? "·minore" : ""); by[k] = (by[k] || 0) + 1; (ex[n.type] = ex[n.type] || []).push(n.text); }
}
console.log("round", G.state.round, "notizie", tot, "in Ultim'ora", major, "(" + (major / G.state.round).toFixed(2) + " a round)");
console.log(by);
for (const t in ex) { console.log("\n== " + t); for (const s of ex[t].sort(() => Math.random() - 0.5).slice(0, 6)) console.log("  " + s); }
console.log("\nalleanze attive", G.state.dip ? Object.values(G.state.dip).filter((x) => x.t === "ally").length : 0, "· guerre", G.state.dip ? Object.values(G.state.dip).filter((x) => x.t === "war").length : 0);
// casi noti
const caso = (titolo, fn) => { G.newGame(); fn(); console.log(titolo, "→", G.name(Object.keys(G.state.pol || {}).length ? fn.o : "")); };
G.newGame(); G.state.since = {}; let o = G.state.owner;
for (const x of ["FRA", "ESP", "GRC", "TUN", "EGY"]) { o[x] = "ITA"; G.state.since[x] = 0; }
G.pol("ITA").ideo = "naz"; G.updateTitle("ITA", true); console.log("\nItalia nazionalista + 5 terre romane →", G.name("ITA"), "| bandiera:", G.state.nations.ITA && G.state.nations.ITA.flag);
G.pol("ITA").ideo = "lib"; G.updateTitle("ITA", true); console.log("  poi vincono i liberali →", G.name("ITA"));
G.regimeChange("ITA", "C"); console.log("  poi rivoluzione comunista →", G.name("ITA"));
G.newGame(); o = G.state.owner; G.state.since = {};
for (const x of ["NOR", "SWE", "FIN"]) o[x] = "RUS";
console.log("Russia (autoritaria) + Scandinavia →", G.name("RUS"), "|", (G.updateTitle("RUS", true), G.name("RUS")));
G.regimeChange("RUS", "C"); console.log("  rivoluzione comunista →", G.name("RUS"));
G.newGame(); G.state.since = {}; o = G.state.owner; for (const x of ["BIH", "MNE", "KOS"]) o[x] = "SRB"; G.pol("SRB").ideo = "naz"; G.updateTitle("SRB", true); console.log("Serbia nazionalista + BIH, MNE, KOS →", G.name("SRB"));
