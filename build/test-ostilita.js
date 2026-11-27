// Ostilità tra imperi (azione "Attacca un altro paese"): sale con missili e testate, cala col tempo e con i negoziati,
// e rende più probabile lo scontro tra quei due imperi nel Live.
const assert = require("node:assert/strict");
const DIR = require("../server/diretta");
const INT = require("../server/interventi");
const { caricaMotore } = require("../server/motore");

// 1. motore: valore, limite 0-100, calo di 5 punti per round
const G = caricaMotore();
G.state = { round: 10, owner: { CHN: "CHN", PRK: "PRK", RUS: "RUS" } };
G.owners = () => ["CHN", "PRK", "RUS"];
assert.equal(G.ostilitaTra("CHN", "PRK"), 0);
assert.equal(G.cambiaOstilita("CHN", "PRK", INT.ATTACCHI.missile.ostilita.colpito), 30);
assert.equal(G.ostilitaTra("PRK", "CHN"), 30, "la coppia è simmetrica");
assert.equal(G.cambiaOstilita("CHN", "PRK", INT.ATTACCHI.nucleare.ostilita.colpito), 95);
assert.equal(G.cambiaOstilita("CHN", "PRK", 50), 100, "tetto 100");
G.state.round = 14;
assert.equal(G.ostilitaTra("CHN", "PRK"), 80, "−5 per round");
assert.equal(JSON.stringify(G.ostilitaAttiva()), JSON.stringify({ [DIR.coppiaClassica("CHN", "PRK")]: 80 }));
assert.equal(G.cambiaOstilita("CHN", "PRK", -200), 0);
assert.equal(G.state.ostilita[DIR.coppiaClassica("CHN", "PRK")], undefined, "a zero la voce sparisce");
assert.equal(G.cambiaOstilita("CHN", "CHN", 30), 0, "nessuna ostilità con sé stessi");

// 2. Live: l'ostilità alza la probabilità del fronte, i negoziati la riducono
const potenze = Object.fromEntries(["CHN", "PRK", "RUS", "JPN"].map((o) => [o, { n: o, f: o, ma: 1.2, md: 0.9, stab: 75 }]));
const mondo = (ostilita) => ({
  mappa: { CHN: "CHN", MNG: "CHN", PRK: "PRK", RUS: "RUS", JPN: "JPN" },
  adj: { CHN: ["PRK", "RUS"], MNG: ["RUS"], PRK: ["CHN", "JPN"], RUS: ["CHN", "MNG"], JPN: ["PRK"] },
  classica: { potenze, patti: [], passo: DIR.PASSO_LIVE, stagione: "S02", ...(ostilita ? { ostilita } : {}) },
});
const chiave = DIR.coppiaClassica("CHN", "RUS");
const quota = (m) => DIR.probabilitaFronti({ mondo: m, presi: {} }).find((f) => f.chiave === chiave);
const calma = quota(mondo()), tesa = quota(mondo({ [chiave]: 75 }));
assert(tesa.attuale > calma.attuale + 0.2, `ostilità 75 → fronte molto più probabile (${calma.attuale.toFixed(2)} → ${tesa.attuale.toFixed(2)})`);
assert(tesa.negoziati < tesa.attuale, "i negoziati abbassano la probabilità");
assert.equal(tesa.ostilitaDopoNegoziati, 75 - DIR.CALO_NEGOZIATI);

// 3. sorteggio: su molti slot il fronte ostile esce più spesso
const conta = (m) => { let n = 0; for (let i = 0; i < 400; i++) { const r = DIR.risolvi({ turno: "S02E001", k: 60000 + i * 30, mondo: m, segreto: "segreto-di-prova-0123456789" }); const s = r.scontro; if (s && DIR.coppiaClassica(s.a, s.d) === chiave) n++; } return n; };
const nCalma = conta(mondo()), nTesa = conta(mondo({ [chiave]: 75 }));
assert(nTesa > nCalma * 1.5, `sorteggi CHN-RUS: ${nCalma} → ${nTesa}`);
console.log(`Ostilità verificata: motore, quote (${(calma.attuale * 100).toFixed(0)}% → ${(tesa.attuale * 100).toFixed(0)}%), sorteggi ${nCalma} → ${nTesa} su 400, negoziati.`);
