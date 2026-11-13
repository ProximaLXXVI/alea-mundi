// Copertura del traduttore inglese (web/js/en.js): gioca N stagioni con economia accesa, raccoglie nomi, notizie,
// casus belli e cronaca, e segnala i testi non riconosciuti o con parole italiane rimaste.
// Uso: node build/test-en.js [stagioni=3] [--mostra 30]
const fs = require("fs"), path = require("path"), vm = require("vm");
const { caricaMotore } = require("../server/motore");
const N = +(process.argv[2] || 3);
const SHOW = process.argv.includes("--mostra") ? +process.argv[process.argv.indexOf("--mostra") + 1] : 25;
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web", "js", "en.js"), "utf8"), ctx);
const EN = ctx.window.GD_EN;

const names = new Set(), texts = new Set();
for (let s = 0; s < N; s++) {
  const G = caricaMotore(); G.newGame("storia"); G.settings.events.economy = true;
  if (process.argv.includes("--pubblica")) require("../server/genera").regole(G); // regole della partita pubblica (rivalità, capitale…)
  for (let r = 0; r < 400 && !G.state.over; r++) {
    while (G.state.fight < G.settings.fightsPerRound && !G.state.over) {
      const f = G.pickFight(); if (!f) break;
      if (f.why) texts.add(f.why);
      let res; do { res = G.roll(f); } while (res.winner === "tie");
      G.apply(f, res);
    }
    if (G.state.over) break;
    G.endRound();
    for (const o of G.owners()) { names.add(G.name(o)); }
  }
  for (const n of G.state.news) texts.add(n.text);
  for (const c of G.state.chron || []) texts.add(c.t);
}
// parole italiane che non devono restare in una frase tradotta
const IT = /\b(di|del|dello|della|dei|degli|delle|dell|nel|nella|nelle|negli|contro|nasce|tra|sulla|rotta|guerra|forza|Repubblica|Impero|Regno|Unione|Federazione|Stato|Stati|Popolare|Federale|Unita|Universale|Socialista)\b/;
const badN = [...names].filter((n) => !EN.known(n));
const badT = [], leftIt = [];
for (const t of texts) {
  const e = EN.frase(t);
  if (!e) badT.push(t);
  else if (IT.test(e.replace(/\b(Rio|Río) de la Plata\b/g, ""))) leftIt.push(t + "  →  " + e);
}
console.log(`nomi ${names.size}: non riconosciuti ${badN.length} · frasi ${texts.size}: non riconosciute ${badT.length}, con italiano rimasto ${leftIt.length}`);
if (badN.length) console.log("\n## nomi\n" + badN.slice(0, SHOW).join("\n"));
if (badT.length) console.log("\n## frasi\n" + badT.slice(0, SHOW).join("\n"));
if (leftIt.length) console.log("\n## italiano rimasto\n" + leftIt.slice(0, SHOW).join("\n"));
const sample = [...texts].sort(() => Math.random() - 0.5).slice(0, 12);
console.log("\n## esempi\n" + sample.map((t) => t + "\n   → " + EN.frase(t)).join("\n"));
