const assert = require("node:assert/strict");
const DIR = require("../server/diretta");
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");

const mappa = { CHN: "CHN", MNG: "CHN", PRK: "PRK", RUS: "RUS" };
const adj = { CHN: ["PRK", "RUS"], MNG: ["RUS"], PRK: ["CHN"], RUS: ["CHN", "MNG"] };
const potenze = Object.fromEntries(["CHN", "PRK", "RUS"].map((o) => [o, { n: o, f: o, ma: 1, md: 1, stab: 75 }]));
const mondo = { mappa, adj, classica: { potenze, patti: [] } };
const calcola = (k, extra = {}) => DIR.risolvi({ turno: "S01E001", k: k * DIR.PASSO_CLASSICO, mondo, ...extra });
assert(DIR.risolvi({ turno: "S01E001", k: 1, mondo }).vuoto);
assert.equal(DIR.SLOT * DIR.PASSO_CLASSICO, 60_000);
const conteggi = { CHN: 0, PRK: 0, RUS: 0 };
let contro, pareggi = 0;
for (let k = 1; k <= 1500; k++) {
  const r = calcola(k), f = r.scontro;
  conteggi[f.a]++;
  assert(adj[f.ta].includes(f.td));
  assert.equal(r.tiro.A.length, 3);
  assert.equal(r.tiro.D.length, 3);
  assert.equal(r.tiro.somma, true);
  assert.equal(r.tiro.pa, r.tiro.A.reduce((tot, faccia) => tot + faccia, 0));
  assert.equal(r.tiro.pd, r.tiro.D.reduce((tot, faccia) => tot + faccia, 0));
  assert.equal(r.tiro.ta, r.tiro.pa);
  assert.equal(r.tiro.td, r.tiro.pd);
  assert.equal(r.tiro.extra.A.length + r.tiro.extra.D.length, 0);
  const x = r.sfondamento;
  if (r.tiro.vince) {
    assert.deepEqual(x.ids, [r.tiro.vince === "a" ? f.td : f.ta]);
    assert.equal(r.presi[x.t], x.o);
  } else {
    pareggi++;
    assert.equal(x, undefined);
    assert.deepEqual(r.presi, {});
    assert.equal(r.tiro.ta, r.tiro.td);
  }
  if (f.a === "CHN" && f.d === "PRK" && x?.contro) contro = x;
}
assert(pareggi > 0);
const forza = { ...mondo, classica: { ...mondo.classica, potenze: Object.fromEntries(
  Object.entries(potenze).map(([o, p]) => [o, { ...p, ma: 1.85, md: 0.68 }])
) } };
const rForza = calcola(73, { mondo: forza });
assert.equal(rForza.scontro.ma, 1.85);
assert.equal(rForza.scontro.md, 0.68);
assert.equal(rForza.tiro.ta, +(rForza.tiro.pa * 1.85).toFixed(2));
assert.equal(rForza.tiro.td, +(rForza.tiro.pd * 0.68).toFixed(2));
for (const n of Object.values(conteggi)) assert(n > 440 && n < 560, JSON.stringify(conteggi));
assert.deepEqual(calcola(73), calcola(73, { voti: { "CHN|RUS": 999 }, sostegni: [{ k: "CHN|RUS", lato: "a", n: 99 }] }));
for (let i = 1; i < 100; i++) {
  const base = calcola(i);
  if (base.tiro.vince) continue;
  const turno = base.turno, p = DIR.anteprimaClassica({ turno, k: base.k, mondo });
  assert.deepEqual(p.fronte, Object.fromEntries(Object.entries(base.scontro).filter(([k]) => k !== "ma" && k !== "md")));
  const aiuto = (n, lato, fronte = p.chiave) => ({ n, turno, fronte, lato });
  const r = calcola(i, { aiuti: [aiuto(1, "d"), aiuto(2, "a", "altro")] });
  assert.deepEqual(r.tiro.A, base.tiro.A);
  assert.deepEqual(r.tiro.D, base.tiro.D);
  assert.equal(r.tiro.td, +(base.tiro.td * 1.05).toFixed(2));
  assert.deepEqual(r.aiuti, [1]);
  assert.equal(r.tiro.sostegno.inciso, true);
  assert.equal(r.tiro.vince, "d");
  assert.equal(r.presi[r.scontro.ta], r.scontro.d);
  break;
}
assert.equal(contro.t, "CHN");
const patti = ["CHN|PRK", "CHN|RUS"];
assert(calcola(123, { mondo: { ...mondo, classica: { potenze, patti } } }).vuoto);
assert(calcola(123, { effetti: { alleati: [["CHN", "PRK", "RUS"]] } }).vuoto);
const conMappaAggiornata = calcola(124, { prev: { turno: "S01E001", presi: { CHN: "PRK" } } });
assert.notEqual(conMappaAggiornata.scontro.a, conMappaAggiornata.scontro.d);
assert.equal(conMappaAggiornata.presi.CHN, conMappaAggiornata.sfondamento?.t === "CHN" ? conMappaAggiornata.sfondamento.o : "PRK");

function motore() {
  const G = caricaMotore();
  G.newGame("storia");
  genera.regoleLive(G);
  genera.regoleDirettaClassica(G);
  G.settings.events.on = false;
  G.state.owner = { ...mappa };
  G.buildAdj();
  return G;
}
const G = motore();
const fatti = DIR.applicaSfondamenti(G, [contro], {});
assert.equal(fatti.length, 1);
assert.equal(G.state.owner.CHN, "PRK");
assert.equal(G.state.owner.MNG, "CHN");
assert.equal(G.state.seat.CHN, "MNG");
assert.equal(G.state.exile.CHN, "CHN");
assert.deepEqual(fatti[0].trasferimento.ids, ["MNG"]);
assert.match(fatti[0].trasferimento.text, /trasferisce la sede del governo.*Mongolia/i);
assert(G.state.chron.some((x) => x.t === fatti[0].trasferimento.text));
assert.equal(G.state.log[0].w, "PRK");
assert.equal(G.state.log[0].A.length, 3);

const scenarioResa = { ...mondo, classica: { potenze: { ...potenze, CHN: { ...potenze.CHN, stab: 20 } } } };
let resa;
for (let k = 1; k < 25000 && !resa; k++) {
  const r = calcola(k, { mondo: scenarioResa });
  if (r.sfondamento?.resa) resa = r.sfondamento;
}
assert(resa);
assert.deepEqual(new Set(resa.ids), new Set(["CHN", "MNG"]));
const H = motore();
const resaApplicata = DIR.applicaSfondamenti(H, [resa], {});
assert.equal(resaApplicata[0].trasferimento, null);
assert.equal(H.state.owner.CHN, resa.o);
assert.equal(H.state.owner.MNG, resa.o);
assert.equal(H.ownedBy("CHN").length, 0);
assert.equal(H.settings.fightsPerRound, 0);
assert.equal(H.settings.finaleRegionale, false);

// Un vecchio salvataggio può ancora contenere membri che hanno fatto pace o sono diventati alleati.
const C = motore();
Object.assign(C.state.owner, { JPN: "JPN", KOR: "KOR", VNM: "VNM" });
C.state.coal = { CHN: { m: ["PRK", "RUS", "JPN", "KOR", "VNM"], ok: C.state.round } };
for (const [o, t] of Object.entries({ PRK: "war", RUS: "war", JPN: "ally", KOR: "truce", VNM: "peace" })) {
  C.setRel(o, "CHN", { t });
}
assert.deepEqual(Array.from(C.membriCoalizione("CHN")), ["PRK", "RUS"]);
assert.deepEqual(Array.from(DIR.mondoClassico(C).classica.coalizioni.CHN), ["PRK", "RUS"]);
assert(C.pairModInfo("PRK", "CHN").some(([m]) => m === "Fronte comune"));
assert(!C.pairModInfo("JPN", "CHN").some(([m]) => m === "Fronte comune"));
C.setRel("PRK", "CHN", { t: "truce" });
assert.equal(DIR.mondoClassico(C).classica.coalizioni.CHN, undefined);
const agg = Object.fromEntries(C.owners().map(o => [o, C.ownedBy(o)]));
C.rollCoalitions([], new Set(), agg);
assert.equal(C.state.coal.CHN, undefined);
assert(C.atWar("RUS", "CHN"));
console.log("Sorteggio equo", conteggi, "patti, tre dadi, controffensiva, capitale e resa verificati.");
