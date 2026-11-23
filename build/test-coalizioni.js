const assert = require("node:assert/strict");
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");

const G = caricaMotore();
function partita() {
  G.newGame("storia");
  genera.regoleLive(G);
  for (const o of ["ITA", "FRA", "DEU", "CHE", "AUT", "SVN", "POL"]) {
    (G.state.nations[o] ||= {}).gov = "R";
    G.pol(o).ideo = "lib";
  }
}
partita();
const { POT } = G, random = Math.random;
try {
  Math.random = () => 0.1;
  const richieste = ["DEU", "FRA", "CHE", "AUT"];
  G.setRel("ITA", "FRA", { t: "war", n: 0 });
  const risposte = richieste.map((o) => [o, POT.rispostaInvito("ITA", o, richieste)]);
  assert.ok(risposte.some(([, r]) => r.si));
  assert.deepEqual({ ...risposte.find(([o]) => o === "FRA")[1] }, { si: false, motivo: "Guerra con il proponente" });
  G.setRel("DEU", "CHE", { t: "war", n: 0 });
  const coal = POT.formaCoalizione("ITA", risposte.filter(([, r]) => r.si).map(([o]) => o));
  assert.equal(coal.ok, true);
  assert.ok(coal.membri.includes("DEU") && coal.membri.includes("AUT"));
  assert.ok(coal.scartati.some(({ o }) => o === "CHE"));
  assert.equal(G.rel("DEU", "AUT").t, "ally");
  const since = G.rel("DEU", "AUT").since;
  G.state.round += 1;
  POT.formaCoalizione("ITA", ["DEU", "AUT"]);
  assert.equal(G.rel("DEU", "AUT").since, since);
  assert.equal(POT.idoneaUnione(coal.membri).ok, false);
  G.state.round += G.ts(20);
  const prima = JSON.stringify(G.state), anteprima = POT.idoneaUnione(coal.membri);
  assert.equal(anteprima.ok, true);
  assert.ok(anteprima.territori.includes("ITA") && anteprima.bandiera && anteprima.nome);
  assert.equal(JSON.stringify(G.state), prima);
  Math.random = () => 0.99;
  assert.equal(POT.proponiUnione(coal.membri).ok, false);
  assert.equal(JSON.stringify(G.state), prima);
  Math.random = () => 0.1;
  const unione = POT.proponiUnione(coal.membri);
  assert.equal(unione.ok, true);
  assert.equal(unione.nome, anteprima.nome);
  assert.equal(G.state.owner.ITA, unione.o);
  assert.ok(G.atWar(unione.o, "FRA"));

  partita();
  const patto = POT.pattoDifensivo(["ITA", "AUT"], 3);
  assert.ok(patto.ok);
  assert.ok(G.alleatiDifesa("ITA").includes("AUT"));
  assert.ok(!G.helpersA({ ao: "ITA", do: "FRA", d: "FRA" }).includes("AUT"));
  G.onAttack({ a: "FRA", d: "ITA", ao: "FRA", do: "ITA" }, "ITA", []);
  assert.ok(G.atWar("AUT", "FRA"));
  G.state.round += 3;
  assert.ok(!G.alleatiDifesa("ITA").includes("AUT"));

  G.buildAdj();
  const donatori = [...new Set(G.frontier("ITA").map(([, vic]) => G.state.owner[vic]))].filter((o) => !G.atWar("ITA", o));
  assert.ok(donatori.length >= 3);
  assert.ok(POT.rinforzaVicino(donatori[0], "ITA").ok);
  assert.equal(POT.rinforzaVicino(donatori[0], "ITA").ok, false);
  assert.ok(POT.rinforzaVicino(donatori[1], "ITA").ok);
  assert.equal(POT.rinforzaVicino(donatori[2], "ITA").ok, false);
  assert.equal(G.pairMod("FRA", "ITA").d, 1.2);
  G.afterFight({ ao: "ITA", do: "FRA" });
  assert.equal(G.bonusVicini("ITA"), 1.2);
  G.afterFight({ ao: "FRA", do: "ITA" });
  assert.equal(G.bonusVicini("ITA"), 1);
  assert.equal(POT.rinforzaVicino(donatori[2], "ITA").ok, false);
  console.log("Inviti ITA/DEU/FRA/CHE/AUT, alleati compatibili, anteprima e fusione, patto difensivo e tetto ai rinforzi verificati.");
} finally {
  Math.random = random;
}
