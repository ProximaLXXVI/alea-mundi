const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");
const P = require("../server/patch");
const DIR = require("../server/diretta");

function mondo(owner) {
  const G = caricaMotore();
  G.newGame("storia");
  G.state.owner = owner;
  G.state.round = 50;
  G.buildAdj();
  genera.regoleLive15(G);
  return G;
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const territori = { GBR: "GBR", IRL: "GBR", BRA: "GBR", ARG: "GBR", URY: "GBR", FRA: "FRA", DEU: "DEU", ESP: "ESP" };
const G = mondo({ ...territori });
G.state.nations.GBR = { n: "Gran Bretagna", gov: "R", home: "GBR" };
const raggruppa = (G) => Object.fromEntries(G.owners().map((x) => [x, G.ownedBy(x)]));
const eventi = [];
G.aggiornaDomini(eventi, raggruppa(G));
const d = G.state.domini.GBR[0];
assert.deepEqual(clone(d.ids), ["BRA", "ARG", "URY"]);
assert.equal(d.cap, "BRA");
assert(d.km > 6000);
assert(G.sovraestensione("GBR", G.ownedBy("GBR")) > 0);
const prima = d.autonomia;
G.state.stats.GBR = { w: 0, l: 3, c: 0 };
G.aggiornaDomini(eventi, raggruppa(G));
assert(G.state.domini.GBR[0].autonomia > prima + 7);
const lontani = G.forzaLontana();
assert(lontani.BRA.m < 1 && !lontani.GBR);
const dLive = { ...DIR.mondoClassico(G, { passo: DIR.PASSO_LIVE, stagione: "SIM" }), mappa: G.state.owner };
assert(DIR.forze(dLive, "GBR", "FRA", {}, "BRA", "FRA").ma < DIR.forze(dLive, "GBR", "FRA", {}, "GBR", "FRA").ma);

G.setRel("GBR", "FRA", { t: "ally" });
G.setRel("FRA", "DEU", { t: "ally" });
G.state.round += 30;
G.aggiornaBlocchi(eventi, raggruppa(G));
assert.equal(G.state.blocchi.length, 1);
assert.equal(G.bloccoDi("DEU"), G.bloccoDi("GBR"));
assert(G.blocks("GBR", "DEU"));
G.state.domini.GBR[0].autonomia = 99;
G.aggiornaDomini(eventi, raggruppa(G));
const associato = G.state.owner.BRA;
assert.notEqual(associato, "GBR");
assert.equal(G.state.owner.ARG, associato);
assert.equal(G.rel("GBR", associato).t, "ally");
assert.equal(G.rel("GBR", associato).until, undefined);
assert.equal(G.bloccoDi(associato), G.bloccoDi("GBR"));
assert(eventi.some((e) => e.type === "associato"));
const nome = G.bloccoDi("GBR").nome;
const primaFine = G.state.started;
const esito = genera(G, P, 0, { pre: () => [genera.chiudiLive15(G, primaFine + 7 * 864e5)] });
assert.equal(esito.fine.vincitore, associato);
assert.equal(esito.fine.blocco, nome);

const A = mondo({ ...territori });
A.state.nations.GBR = { n: "Gran Bretagna", gov: "A", home: "GBR" };
const news = [];
A.aggiornaDomini(news, raggruppa(A));
A.state.domini.GBR[0].autonomia = 99;
A.aggiornaDomini(news, raggruppa(A));
assert(A.atWar("GBR", A.state.owner.BRA));
assert(A.ostilitaTra("GBR", A.state.owner.BRA) > 0);
assert(news.some((e) => e.type === "indipendenza"));
assert(A.frontiIndipendenza().some((f) => f.a === "GBR" && f.d === A.state.owner.BRA));

const C = mondo({ ...territori });
C.state.pol = { GBR: { stab: 20, lost: 0, won: 0 } };
const colpo = DIR.applicaSfondamenti(C, [{ t: "GBR", o: "FRA", da: "GBR", a: "FRA", d: "GBR", ids: ["GBR", "IRL", "BRA", "ARG", "URY"], resa: true,
  classica: true, tiro: { ta: 28, td: 5, A: [6, 6, 6], D: [1, 1, 1] } }], {});
assert.equal(C.state.owner.GBR, "FRA");
assert.equal(C.state.owner.BRA, C.state.owner.URY);
assert.notEqual(C.state.owner.BRA, "FRA");
assert(C.state.eliminated.GBR);
assert(colpo[0].istituzioni.some((e) => e.type === "indipendenza"));

const B = mondo({ FRA: "FRA", ESP: "ESP", DEU: "DEU", BEL: "FRA" });
B.state.nations.ESP = { n: "Spagna", gov: "R", home: "ESP" };
B.setRel("FRA", "ESP", { t: "ally", until: 51 });
B.setRel("FRA", "ESP", { t: "ally", until: 51 });
B.setRel("FRA", "ESP", { t: "ally", until: 51 });
B.setRel("FRA", "ESP", { t: "ally", until: 51 });
B.aggiornaBlocchi([], raggruppa(B));
assert.equal(B.bloccoDi("ESP").capo, "FRA");
B.onAttack({ a: "DEU", d: "BEL", ao: "DEU", do: "FRA" }, "DEU", []);
assert(B.atWar("ESP", "DEU"));
B.setRel("FRA", "ESP", { t: "war" });
const scioglimento = [];
B.aggiornaBlocchi(scioglimento, raggruppa(B));
assert.equal(B.bloccoDi("ESP"), undefined);
assert(scioglimento[0].text.startsWith("Si scioglie "));

assert.equal(G.titoloEsteso(["GBR", "BRA"], "H"), "Direttorato Atlantico");
assert.equal(G.titoloEsteso(["JPN", "CHL"], "Z"), "Rete Pacifica");
const atlantico = ["ITA", "HRV", "ALB", "PRT", "ESP", "FRA", "IRL", "GBR", "BRA", "GLP", "GUF"];
assert.equal(G.titoloEsteso(atlantico, "F", "ITA"), "Comunità dell'Europa Meridionale");
assert.equal(G.titoloEsteso(atlantico, "S", "ITA"), "Compagnia dell'Europa Meridionale");
assert.equal(G.titoloEsteso(atlantico, "F", "PRT"), "Commonwealth Atlantico");
assert.equal(G.titoloEsteso(["PRT", "GBR", "BRA", "CHL", "PER", "ECU", "BOL", "HUN", "AUT", "SVK", "SRB", "MKD", "CZE"], "F", "PRT"),
  "Comunità dell'Europa Meridionale");
assert.equal(G.titoloEsteso(["CAN", "QUE", "GBR", "FRA", "IRL", "PRT"], "F", "CAN"), "Comunità del Nord America");
assert.equal(G.titoloEsteso(["SOM", "KEN", "TZA", "IND", "LKA", "MDV"], "S", "SOM"), "Compagnia dell'Oceano Indiano");
const N = mondo(Object.fromEntries(["GBR", "CAN", "AUS", "NZL", "IND", "BRA", "ARG", "URY", "FRA", "ESP", "DEU", "AGO", "KEN", "CUB", "MEX", "PRT"].map((id) => [id, "GBR"])));
N.state.nations.GBR = { n: "Gran Bretagna", gov: "H", home: "GBR" };
assert.equal(N.titleFor("GBR").n, "Direttorato Britannico");

const ctx = { window: {} };
for (const f of ["js/data.js", "web/js/en.js"]) vm.runInNewContext(fs.readFileSync(f, "utf8"), ctx);
const en = ctx.window.GD_EN;
assert.equal(en.P("Direttorato Britannico"), "the British Directorate");
assert.match(en.P("Vicereame d'Africa"), /Viceroyalty of Africa/);
assert.match(en.P("Compagnia dell'Oceano Indiano"), /Company of the Indian Ocean/);
const continenti = ["GBR", "KEN", "IND", "USA", "BRA", "AUS"];
for (const [i, a] of continenti.entries()) for (const b of continenti.slice(i + 1)) {
  for (const gov of "RFMAIECDGOVKTLBNYPHZSWU") {
    const nome = G.titoloEsteso([a, b], gov, a);
    assert(en.known(nome), "Forma inglese del titolo " + nome);
  }
}
for (const e of [...eventi, ...news, ...scioglimento]) assert.notEqual(en.t(e.text), e.text);
console.log("Nomi, distanze, autonomia, stati associati, crolli, blocchi, vittoria e traduzioni verificati");
