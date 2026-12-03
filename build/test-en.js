// Copertura del traduttore inglese (web/js/en.js): gioca N stagioni con economia accesa, raccoglie nomi, notizie,
// casus belli e cronaca, e segnala i testi non riconosciuti o con parole italiane rimaste.
// Uso: node build/test-en.js [stagioni=3] [--mostra 30]
const fs = require("fs"), path = require("path"), vm = require("vm");
const assert = require("node:assert/strict");
const { caricaMotore } = require("../server/motore");
const N = +(process.argv[2] || 3);
const SHOW = process.argv.includes("--mostra") ? +process.argv[process.argv.indexOf("--mostra") + 1] : 25;
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "web", "js", "en.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "politica.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "lore.js"), "utf8"), ctx);
const EN = ctx.window.GD_EN;

const POL = ctx.window.GD_POLITICA, LORE = ctx.window.GD_LORE;
const governi = "OVKTLBNYPHZSWU";
const prova = caricaMotore();
const casuale = Math.random;
try {
  for (const scelta of [0.05, 0.95]) {
    Math.random = () => scelta;
    prova.newGame("storia");
    for (const gov of governi) {
      const etichetta = LORE.GOVN[gov];
      assert.notEqual(EN.gov(etichetta), etichetta);
      for (const forma of ["state", "pact", "world"]) {
        for (let i = 0; i < 24; i++) {
          const nome = POL.title(gov, forma, "d'Italia", `traduzione-${i}`);
          assert.ok(EN.known(nome), `Titolo ${gov}/${forma}: ${nome}`);
        }
      }
      const { text } = prova.regimeChange("ITA", gov);
      assert.ok(EN.frase(text), `Cambio di regime ${gov}: ${text}`);
    }
  }
} finally { Math.random = casuale; }
assert.equal(EN.frase("Scontro ideologico: Tecnocrati contro Clericali"), "Ideological clash: Technocrats versus Clericalists");
assert.equal(EN.frase("Intervento contro il regime tecnocratico: Italia"), "Intervention against the technocratic regime: Italy");
assert.equal(EN.frase("Intervento contro il regime clericale: Italia"), "Intervention against the clerical regime: Italy");
assert.equal(EN.frase("Il movimento radicale prende il potere nello Stato della Cina: nasce Stato fascista della Cina"),
  "The radical movement takes power in the State of China: the Fascist State of China is founded");
assert.equal(EN.frase("Cambio di regime nell'Impero dei popoli della Terra: nasce Corona imperiale dei continenti"),
  "Regime change in the Empire of the Peoples of Earth: the Imperial Crown of the Continents is founded");
console.log("Traduzioni verificate per i 14 nuovi governi.");

const rotta = "Germania–Irlanda", guerra = "Regno Unito e Isola di Man";
const route = "Germany–Ireland", parties = "the United Kingdom and Isle of Man";
for (const [it, en] of [
  [`Riapre la rotta navale ${rotta}: finiti gli scontri tra ${guerra}`, `Sea route ${route} reopens as fighting between ${parties} ends`],
  [`Il fronte si spegne: torna a passare la rotta ${rotta}`, `Fighting subsides: route ${route} reopens`],
  [`Rotta ${rotta} deviata al largo della guerra tra ${guerra}`, `Route ${route} is rerouted offshore to avoid fighting between ${parties}`],
  [`Le navi della rotta ${rotta} cambiano strada: si combatte tra ${guerra}`, `Ships on route ${route} divert as fighting breaks out between ${parties}`],
  [`Rotta ${rotta} chiusa: passa in mezzo alla guerra tra ${guerra}`, `Route ${route} closes because it crosses the war zone between ${parties}`],
  [`Niente navi sulla rotta ${rotta} finché combattono ${guerra}`, `Ships stay off route ${route} while ${parties} are fighting`],
  [`Germania dichiara guerra al Regno Unito: la rotta ${rotta} deve riaprire`, `Germany declares war on the United Kingdom to reopen route ${route}`],
  [`Per riaprire la rotta ${rotta}, Germania attacca il Regno Unito`, `To reopen route ${route}, Germany attacks the United Kingdom`],
  [`Germania si schiera con il Regno Unito contro l'Isola di Man: vuole riaprire la rotta ${rotta}`, `Germany sides with the United Kingdom against Isle of Man to reopen route ${route}`],
  [`Rotta ${rotta} chiusa: Germania sostiene il Regno Unito nella guerra contro l'Isola di Man`, `Route ${route} is closed: Germany backs the United Kingdom in the war against Isle of Man`],
  [`Mediazione della Germania: armistizio tra ${guerra} per riaprire la rotta ${rotta}`, `Mediation by Germany: an armistice between ${parties} to reopen route ${route}`],
  [`Germania impone il cessate il fuoco a ${guerra}: la rotta ${rotta} riparte`, `Germany imposes a ceasefire on ${parties}, reopening route ${route}`],
]) assert.equal(EN.frase(it), en, it);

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
if (badN.length || badT.length || leftIt.length) process.exitCode = 1;
const sample = [...texts].sort(() => Math.random() - 0.5).slice(0, 12);
console.log("\n## esempi\n" + sample.map((t) => t + "\n   → " + EN.frase(t)).join("\n"));
