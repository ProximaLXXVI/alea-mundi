// "La tua potenza": partite tra bot sul mondo intero per tarare le regole (durata, vincitori, carte usate).
// Uso: node build/test-potenza.js [partite=50] [giocatori=4] [--classica|--capitali]
const fs = require("fs"), path = require("path"), vm = require("vm");
const { preparaMappa } = require("./potenza-mappa");
const d3 = require("../vendor/d3.min.js");
const topojson = require("../vendor/topojson-client.min.js");
const assert = require("node:assert/strict");
const POT = require("../web/js/potenza-motore.js");
const N = +(process.argv[2] || 50), NG = +(process.argv[3] || 4), MODO = process.argv.includes("--capitali") ? "capitali" : process.argv.includes("--classica") ? "classica" : "rapida";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), context);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "centri.js"), "utf8"), context);
const { mondo: W, geometrie, centri } = preparaMappa(context.window.GEO_DATA);
assert.equal(W.ids.length, 42);
for (const forma of geometrie) {
  const regione = topojson.feature(context.window.GEO_DATA.topology, forma);
  assert.ok(d3.geoContains(regione, context.window.GD_CENTRI[centri[forma.id]]), `Centro fuori regione: ${forma.id}`);
}
const [italia, francia, europaCentrale] = ["AM19", "AM17", "AM18"];
const paesiRapida = [italia, francia, europaCentrale], giocatoriRapida = paesiRapida.map((casa) => ({ casa }));
const altriTerritori = W.ids.filter((id) => !paesiRapida.includes(id)).slice(0, 37);
const mappaRapida = { ids: [...paesiRapida, ...altriTerritori], meta: W.meta, adj: {
  [italia]: [francia, europaCentrale], [francia]: [italia], [europaCentrale]: [italia],
} };
function rapida(conteggi) {
  const stato = POT.nuova(mappaRapida, giocatoriRapida, { modo: "rapida", seed: 42 });
  let inizio = 0;
  for (const [p, n] of conteggi.entries()) {
    for (const id of altriTerritori.slice(inizio, inizio + n - 1)) stato.own[id] = p;
    inizio += n - 1;
  }
  return stato;
}
const prima = rapida([21, 12, 7]);
prima.turno = 9;
POT.turno(prima, mappaRapida, []);
assert.equal(prima.fine, null);
const maggioranzaRelativa = rapida([16, 14, 10]);
maggioranzaRelativa.turno = 10;
POT.turno(maggioranzaRelativa, mappaRapida, []);
assert.deepEqual(maggioranzaRelativa.fine, { p: 0, perche: "tempo" });

const pari = rapida([16, 16, 8]);
pari.turno = 10;
pari.tr[italia] = 100;
pari.tr[francia] = 1;
POT.turno(pari, mappaRapida, []);
assert.equal(pari.fine, null); // Le truppe non sciolgono la parità sui territori.
const ripresa = JSON.parse(JSON.stringify(pari));
POT.turno(ripresa, mappaRapida, []);
assert.equal(ripresa.fine, null);
assert.equal(ripresa.turno, 12);
POT.turno(ripresa, mappaRapida, [{ ordini: [{ da: italia, a: francia, n: 99 }] }]);
assert.equal(ripresa.own[francia], 0);
assert.deepEqual(ripresa.fine, { p: 0, perche: "spareggio" });
console.log("Rapida: maggioranza relativa al decimo turno e spareggio riprendibile fino al primo vantaggio in territori.");

const capitali = POT.nuova(W, giocatoriRapida, { modo: "capitali", seed: 11 });
assert.equal(Object.keys(capitali.own).length, W.ids.length);
capitali.tr[italia] = 50;
capitali.tr[francia] = 1;
POT.turno(capitali, W, [{ ordini: [{ da: italia, a: francia, n: 49 }] }]);
assert.equal(capitali.own[francia], 0);
assert.equal(capitali.fine, null);
POT.turno(capitali, W, []);
assert.deepEqual(capitali.fine, { p: 0, perche: "capitali" });
console.log("Capitali: la conquista non basta, vince dopo un turno intero di difesa.");

// Mappa isolata per verificare la risoluzione senza rinforzi automatici sui fronti in esame.
const adj = { A: ["B"], B: ["A", "C", "D", "F"], C: ["B", "E"], D: ["B", "G"], E: ["C"], F: ["B"], G: ["D"] };
const ids = Object.keys(adj), W0 = { ids, adj, terra: adj, meta: Object.fromEntries(ids.map((id) => [id, { pop: 0, sub: "Test" }])) };
const giocatori = ["E", "F", "G"].map((casa) => ({ casa, nome: casa }));
const esempio = () => {
  const s = POT.nuova(W0, giocatori, { seed: 37, risiko: true, truppeIniz: 1 });
  s.own = { A: 0, B: 1, C: 0, D: 2, E: 0, F: 1, G: 2 };
  s.tr = { A: 9, B: 1, C: 7, D: 7, E: 1, F: 1, G: 1 };
  return s;
};
const ord = (da, a, n, extra) => ({ da, a, n, ...extra });
const piani = (ordini = [], carte = []) => giocatori.map(({ casa }, i) => ({ metti: { [casa]: 999 }, ordini: ordini[i] || [], carte: carte[i] || [] }));
let prova = esempio();
let eventi = POT.turno(prova, W0, piani([[ord("A", "B", 8)]]));
assert.equal(prova.tr.B, 7);
assert.equal(prova.own.B, 0);
assert.equal(prova.pl[0].energia, 25); // 10 iniziale + 10 base + 5 per la conquista.
assert.ok(eventi.every((e) => !Object.hasOwn(e, "lanci")));

prova = esempio(); prova.tr.B = 6;
eventi = POT.turno(prova, W0, piani([[ord("A", "B", 8)], [ord("B", "A", 5)]]));
assert.ok(eventi.some((e) => e.k === "frontale" && e.perseA === 5 && e.perseB === 5));
assert.equal(prova.tr.B, 2);

prova = esempio(); prova.tr.B = 3;
const multiplo = piani([[ord("A", "B", 5), ord("C", "B", 3)], [], [ord("D", "B", 6)]]);
const ordineInvertito = Object.fromEntries(Object.entries(multiplo).reverse());
const clone = JSON.parse(JSON.stringify(prova));
eventi = POT.turno(prova, W0, multiplo);
assert.deepEqual(POT.turno(clone, W0, ordineInvertito), eventi);
assert.deepEqual(clone, prova);
assert.deepEqual(eventi.filter((e) => e.k === "attacco").map(({ n, difesa, resta }) => [n, difesa, resta]), [[8, 3, 5], [6, 5, 1]]);

prova = esempio(); prova.own.C = 1;
eventi = POT.turno(prova, W0, piani([[ord("A", "B", 5)], [ord("C", "B", 4)]]));
assert.equal(prova.own.B, 1);
assert.deepEqual(eventi.filter((e) => e.k === "attacco").map(({ n, difesa, restaD }) => [n, difesa, restaD]), [[5, 5, 1]]);

prova = esempio(); prova.pl[1].energia = 60; prova.pl[1].carte = ["mine"];
eventi = POT.turno(prova, W0, piani([], [[], [{ c: "mine", t: "B" }]]));
assert.ok(eventi.some((e) => e.c === "mine" && e.posata));
assert.ok(!eventi.some((e) => e.c === "mine" && e.n));
assert.equal(POT.ricarica(prova, 1, "mine"), 3);
for (let i = 2; i >= 0; i--) { POT.turno(prova, W0, piani()); assert.equal(POT.ricarica(prova, 1, "mine"), i); }
eventi = POT.turno(prova, W0, piani([[ord("A", "B", 8)]], [[], [{ c: "mine", t: "B" }]]));
assert.ok(eventi.some((e) => e.k === "carta" && e.c === "mine" && e.n === 3));
assert.equal(prova.tr.B, 4);

prova = esempio();
Object.assign(prova.tr, { A: 17, B: 5, F: 3 });
Object.assign(prova.pl[0], { energia: 60, carte: ["paracadutisti"] });
eventi = POT.turno(prova, W0, piani([[ord("A", "B", 6), ord("A", "F", 8, { para: true })], [ord("B", "F", 2)]]));
const attacchiAriaTerra = eventi.filter(e => e.k === "attacco");
assert.deepEqual(attacchiAriaTerra.map(e => [e.a, e.para]), [["F", true], ["B", false]]);
assert.ok(eventi.findIndex(e => e.k === "carta" && e.c === "paracadutisti") < eventi.indexOf(attacchiAriaTerra[0]));
const bloccoRinforzi = eventi.find(e => e.k === "blocco" && e.da === "B");
assert.deepEqual(bloccoRinforzi.rientri, [{ da: "B", n: 2 }]);
assert.equal(prova.tr.F, attacchiAriaTerra[0].resta);
assert.equal(attacchiAriaTerra[1].difesa, 5);

for (const [c, carta] of Object.entries(POT.CARTE)) {
  prova = esempio(); prova.pl[0].energia = 60; prova.pl[0].carte = [c];
  const t = { mio: "A", nemico: "B", nemicoVicino: "B", ostile: "B", potenza: 1, nessuno: null }[carta.bersaglio];
  const piano = piani(c === "ponte" ? [[ord("A", "E", 6, { ponte: true })]] : c === "paracadutisti" ? [[ord("A", "E", 6, { para: true })]] : [],
    t === undefined ? [] : [[{ c, t }]]);
  assert.ok(POT.valida(prova, W0, 0, piano[0]).carte.some((e) => e.c === c), `Carta non giocabile: ${c}`);
  POT.turno(prova, W0, piano);
  assert.equal(POT.ricarica(prova, 0, c), carta.ricarica);
  assert.ok(Object.values(prova.tr).every((n) => Number.isSafeInteger(n) && n > 0), `Guarnigione non valida: ${c}`);
}

const classica = POT.nuova(W, giocatoriRapida, { modo: "classica", risiko: true, truppeIniz: 1, seed: 11 });
assert.deepEqual(classica.pl.map((p) => p.obiettivo), POT.nuova(W, giocatoriRapida, { modo: "classica", risiko: true, truppeIniz: 1, seed: 11 }).pl.map((p) => p.obiettivo));
prova = esempio(); prova.modo = "classica"; prova.pl[0].obiettivo = { tipo: "territori", n: 3 }; prova.pl[1].obiettivo = { tipo: "territori", n: 2 };
POT.turno(prova, W0, piani());
assert.deepEqual(prova.fine, { p: 0, perche: "obiettivo" });
prova = esempio(); prova.pl[0].obiettivo = { tipo: "elimina", p: 1, n: 3 };
Object.assign(prova.pl[1], { fuori: 1, eliminatoDa: 2 });
assert.deepEqual(POT.progressoObiettivo(prova, W0, 0).passi, [{ tipo: "territori", fatto: 3, serve: 3 }]);
console.log("Scontri simultanei, attacchi sommati, obiettivi ripetibili, energia e 32 carte verificate.");
console.log(`mondo: ${W.ids.length} territori, ${new Set(W.ids.map((id) => W.meta[id].sub)).size} aree, isolati ${W.ids.filter((id) => !W.adj[id].length).length}`);
const perche = {}, obiettivi = {}, turni = [], carte = {}, quote = [];
let obiettiviInTempo = 0;
let attacchi = 0, presi = 0;
for (let g = 0; g < N; g++) {
  const s = POT.nuova(W, Array.from({ length: NG }, (_, i) => ({ nome: "Bot " + i, bot: true })), { modo: MODO, risiko: MODO !== "capitali", truppeIniz: MODO === "capitali" ? 8 : 1, seed: 1000 + g });
  let guard = 0;
  while (!s.fine && guard++ < 200) {
    const piani = s.pl.map((p) => (p.fuori ? null : POT.bot(s, W, p.i)));
    for (const e of POT.turno(s, W, piani)) {
      if (e.k === "carta") carte[e.c] = (carte[e.c] || 0) + 1;
      if (e.k === "attacco") { attacchi++; if (e.preso) presi++; }
      if (e.k === "carta" && e.c === "paracadutisti") carte.para = (carte.para || 0) + 1;
    }
  }
  perche[s.fine ? s.fine.perche : "stallo"] = (perche[s.fine ? s.fine.perche : "stallo"] || 0) + 1;
  assert.ok(s.fine, `Partita ${g + 1} ferma dopo ${guard} turni`);
  if (s.fine.perche === "obiettivo") {
    const tipo = s.pl[s.fine.p].obiettivo.tipo;
    obiettivi[tipo] = (obiettivi[tipo] || 0) + 1;
    if (s.turno >= 7 && s.turno <= 11) obiettiviInTempo++;
  }
  turni.push(s.turno - 1);
  const c = POT.classifica(s);
  quote.push(c[0].terr);
  if (g < 3) console.log(`partita ${g + 1}: ${s.turno - 1} turni, ${s.fine && s.fine.perche}: ` + c.map((x) => `${s.pl[x.p].nome} ${x.terr}t/${x.truppe}`).join(", ") + ` · neutrali ${Object.values(s.own).filter((x) => x === null).length}`);
}
const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`modo ${MODO}, ${NG} giocatori, ${N} partite: turni medi ${avg(turni)}, territori del primo ${avg(quote)}; finali ${JSON.stringify(perche)}`);
if (MODO === "classica") console.log(`obiettivi vinti ${JSON.stringify(obiettivi)}, tra i turni 6 e 10 ${obiettiviInTempo}/${N}`);
console.log(`attacchi riusciti ${((100 * presi) / attacchi).toFixed(0)}% su ${attacchi}; carte giocate ${JSON.stringify(carte)}`);
