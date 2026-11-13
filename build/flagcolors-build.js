// Dal CSV dei colori reali (chatgpt-bandiere/04) → js/flagcolors.js { ISO: [[hex, quota], ...] } per il generatore di bandiere composte
const fs = require("fs"), path = require("path"), vm = require("vm");
const ctx = { window: {} }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), ctx);
const META = ctx.GEO_DATA.meta;
const byName = {}; for (const id in META) byName[META[id].n] = id;
const csv = fs.readFileSync(path.join(__dirname, "..", "chatgpt-bandiere", "04-colori-bandiere-reali.csv"), "utf8").replace(/^﻿/, "").split(/\r?\n/).slice(1);
const out = {};
for (const line of csv) {
  const c = line.split(";"); if (c.length < 5) continue;
  const id = byName[c[0]]; if (!id) continue;
  out[id] = [...c[4].matchAll(/#([0-9a-f]{6}) \((\d+)%\)/gi)].map((m) => ["#" + m[1].toLowerCase(), +m[2]]);
}
fs.writeFileSync(path.join(__dirname, "..", "js", "flagcolors.js"), "// generato da build/flagcolors-build.js: colori principali delle bandiere reali\nwindow.GD_FLAGCOLORS = " + JSON.stringify(out) + ";\n");
console.log("paesi:", Object.keys(out).length, "| esempio ESP:", JSON.stringify(out.ESP), "| MAR:", JSON.stringify(out.MAR));
