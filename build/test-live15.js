// Test del Live a 15 minuti (server/diretta.js con classica.passo, server/genera.js regoleLive15/chiudiSeUnico).
// Uso: node build/test-live15.js [--dati cartella-dati-reali]
//   senza --dati: mondo di prova piccolo + motore vero
//   con --dati: copia la stagione in corso in una cartella temporanea, gioca un turno con --live15 e verifica che
//   anteprima, risoluzione e aggiornamento del mondo concordino sui confini (i dati originali non si toccano)
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const DIR = require("../server/diretta");
const Q = require("../server/quote-live");
const { caricaMotore } = require("../server/motore");
const genera = require("../server/genera");

const SEGRETO = "segreto-di-prova-0123456789";
const turno = "S02E060";
const potenze = Object.fromEntries(["CHN", "PRK", "RUS", "JPN"].map((o) => [o, { n: o, f: o, ma: 1.2, md: 0.9, stab: 75 }]));
const base = {
  mappa: { CHN: "CHN", MNG: "CHN", PRK: "PRK", RUS: "RUS", JPN: "JPN" },
  adj: { CHN: ["PRK", "RUS"], MNG: ["RUS"], PRK: ["CHN", "JPN"], RUS: ["CHN", "MNG"], JPN: ["PRK"] },
  classica: { potenze, patti: [], passo: DIR.PASSO_LIVE, stagione: "S02" },
};

// --- 1. cadenza: uno scontro ogni 3 minuti, stesse chiavi da 30 secondi ---
assert.equal(DIR.CADENZA_LIVE, 3 * 60e3); // 5 battaglie ogni 15 minuti (Andrea 01/12)
assert.equal(DIR.passoDi(base), DIR.PASSO_LIVE);
assert.equal(DIR.passoDi({ classica: { potenze } }), DIR.PASSO_CLASSICO); // salvataggi vecchi: al minuto
const k0 = 60 * 1000; // k multiplo di 30
assert.equal(DIR.prossimoK(k0 - 1, base), k0);
assert.equal(DIR.prossimoK(k0, base), k0 + DIR.PASSO_LIVE);
assert.equal(DIR.inizio(DIR.prossimoK(k0, base)) - DIR.inizio(k0), DIR.CADENZA_LIVE);
for (let k = k0 + 1; k < k0 + DIR.PASSO_LIVE; k++) assert(DIR.risolvi({ turno, k, mondo: base }).vuoto, "slot senza scontro " + k);
assert.throws(() => DIR.risolvi({ turno, k: k0, mondo: base }), /seme privato/);
assert.throws(() => DIR.risolvi({ turno, k: k0, mondo: base, segreto: "corto" }), /seme privato/);
const r0 = DIR.risolvi({ turno, k: k0, mondo: base, segreto: SEGRETO });
assert.equal(r0.passo, DIR.PASSO_LIVE);
assert.equal(r0.id, "S02-" + k0);
assert.deepEqual(DIR.risolvi({ turno, k: k0, mondo: base, segreto: SEGRETO }), r0, "stesso seme → stesso esito");

// --- 2. anteprima pubblica = quadro della risoluzione, senza dadi ---
const ant = DIR.anteprimaClassica({ turno, k: k0, mondo: base });
assert.equal(ant.id, r0.id);
assert.equal(ant.firma, r0.firma);
assert.equal(ant.cadenza, DIR.CADENZA_LIVE);
assert.deepEqual([ant.fronte.a, ant.fronte.d, ant.fronte.ta, ant.fronte.td], [r0.scontro.a, r0.scontro.d, r0.scontro.ta, r0.scontro.td]);
assert.deepEqual([ant.ma, ant.md], [r0.scontro.ma, r0.scontro.md]);
assert(!/"A"|"D"|"tiro"|segreto/.test(JSON.stringify(ant)), "l'anteprima non contiene dadi");
// il fronte non dipende dal turno: un turno nuovo con la stessa mappa non cambia anteprima né impronta
assert.equal(DIR.anteprimaClassica({ turno: "S02E061", k: k0, mondo: base }).firma, ant.firma);
// forze effettive: coalizione e colpi entrano in anteprima e risoluzione allo stesso modo
const coal = { ...base, classica: { ...base.classica, coalizioni: { [ant.fronte.d]: [ant.fronte.a] } } };
const eff = { m: { [ant.fronte.d]: 0.8 } };
const antC = DIR.anteprimaClassica({ turno, k: k0, mondo: coal, effetti: eff });
const rC = DIR.risolvi({ turno, k: k0, mondo: coal, effetti: eff, segreto: SEGRETO });
assert.equal(antC.ma, +(1.2 * 1.08).toFixed(2));
assert.equal(antC.md, +(0.9 * 0.8).toFixed(2));
assert.equal(antC.firma, rC.firma);
assert.notEqual(antC.firma, ant.firma, "forze diverse → impronta diversa (puntate da annullare)");
assert.equal(DIR.pubblica(rC, []).firma, antC.firma);

// --- 3. il seme privato decide i dadi: dai dati pubblici non si ricava l'esito ---
const esiti = { a: 0, d: 0, pari: 0 };
const N = 30000;
for (let i = 0; i < N; i++) {
  const r = DIR.risolvi({ turno, k: k0, mondo: base, segreto: SEGRETO + "/" + i });
  assert.equal(r.firma, ant.firma);
  esiti[r.tiro.vince || "pari"]++;
}
const pr = Q.probabilita({ ma: ant.ma, md: ant.md });
for (const x of ["a", "d", "pari"]) {
  const atteso = pr[x] * N, sd = Math.sqrt(N * pr[x] * (1 - pr[x]));
  assert(Math.abs(esiti[x] - atteso) < 4 * sd, `frequenza ${x}: ${esiti[x]} contro ${atteso.toFixed(0)} attesi`);
  assert(esiti[x] > 0, "stesso quadro pubblico, esiti diversi al variare del seme");
}
// sostegno cumulativo (Andrea 25/11): il bonus del lato dipende dalle monete raccolte, stessa formula in motore e quote
for (const m of [0, 10, 20, 35, 60, 180, 2000, 100000]) assert.equal(DIR.bonusSostegno(m), Q.bonus(m), `bonus per ${m} monete`);
// Andrea 03/12: +0,03% a moneta, al massimo 100 monete a testa (+3%), tetto +15% (almeno 5 sostenitori pieni)
// Andrea 05/12: fino a 2000 monete a testa; il tetto +15% resta (si raggiunge con 500 monete)
assert.equal(DIR.bonusSostegno(20), 0.6); assert.equal(DIR.P.SOSTEGNO_MAX_MONETE, 2000);
// Andrea 06/12: tetto +30%, si raggiunge con 1000 monete
assert(DIR.bonusSostegno(900) < DIR.P.SOSTEGNO_TETTO, "900 monete: sotto il tetto");
assert.equal(DIR.bonusSostegno(1000), 30, "1000 monete: tetto"); assert.equal(DIR.bonusSostegno(DIR.P.SOSTEGNO_MAX_MONETE), 30, "oltre: sempre il tetto");
assert.equal(DIR.bonusSostegno(100000), 30, "mai oltre il tetto");
const fr = ant.fronte, chiave = [fr.a, fr.d, fr.ta, fr.td].join("|");
const aiuti = [{ n: 1, k: k0, fronte: chiave, lato: "d", costo: 15 }, { n: 2, k: k0, fronte: chiave, lato: "d", costo: 25 }, { n: 3, k: k0 + DIR.PASSO_LIVE, fronte: chiave, lato: "a", costo: 50 }];
const conS = { a: 0, d: 0, pari: 0 };
for (let i = 0; i < 20000; i++) {
  const r = DIR.risolvi({ turno: i % 2 ? turno : "S02E061", k: k0, mondo: base, segreto: SEGRETO + "/" + i, aiuti });
  assert.deepEqual(r.aiuti, [1, 2], "sostegni dello scontro k anche dopo un turno nuovo; non quelli di un altro scontro");
  conS[r.tiro.vince || "pari"]++;
}
const prS = Q.probabilita({ ma: ant.ma, md: ant.md, sd: 40 });
for (const x of ["a", "d"]) assert(Math.abs(conS[x] / 20000 - prS[x]) < 0.015, `con sostegni ${x}`);

// --- 4. confini: ogni scontro su territori confinanti dei due imperi, mappa aggiornata scontro dopo scontro ---
let prev = null, own = { ...base.mappa };
for (let j = 0; j < 200; j++) {
  const k = k0 + j * DIR.PASSO_LIVE;
  const a = DIR.anteprimaClassica({ turno, prev, k, mondo: base });
  if (!a) break;
  const r = DIR.risolvi({ turno, prev, k, mondo: base, segreto: SEGRETO });
  assert.equal(a.firma, r.firma);
  const f = r.scontro;
  assert(base.adj[f.ta].includes(f.td));
  assert.equal(own[f.ta], f.a); assert.equal(own[f.td], f.d);
  if (r.sfondamento) for (const t of r.sfondamento.ids) own[t] = r.sfondamento.o;
  assert.deepEqual({ ...base.mappa, ...r.presi }, own);
  prev = r;
  if (r.mondoUnito) { assert(Object.values(own).every((o) => o === r.mondoUnito)); break; }
}

// --- 5. tutti i confini protetti: lo slot passa senza scontro, con la stessa regola in anteprima ---
const duo = { mappa: { CHN: "CHN", PRK: "PRK" }, adj: { CHN: ["PRK"], PRK: ["CHN"] }, classica: { potenze, patti: ["CHN|PRK"], passo: 30, stagione: "S02" } };
assert.equal(DIR.anteprimaClassica({ turno, k: k0, mondo: duo }), null);
assert(DIR.risolvi({ turno, k: k0, mondo: duo, segreto: SEGRETO }).vuoto);
const senzaPatti = { ...duo, classica: { ...duo.classica, patti: [] } };
assert.equal(DIR.anteprimaClassica({ turno, k: k0, mondo: senzaPatti, effetti: { alleati: [["CHN", "PRK"]] } }), null);
assert(DIR.anteprimaClassica({ turno, k: k0 + 30, mondo: senzaPatti }), "il sorteggio riprende appena il patto scade");
assert(DIR.risolvi({ turno, k: k0, mondo: { ...duo, classica: { potenze, patti: ["CHN|PRK"] } } }).vuoto, "regole vecchie: il patto blocca");

// --- 6. l'ultimo territorio chiude la stagione ---
// diretta: l'attaccante prende l'ultimo territorio → mondoUnito
let unita = null;
for (let i = 0; i < 200 && !unita; i++) {
  const r = DIR.risolvi({ turno, k: k0, mondo: senzaPatti, segreto: SEGRETO + "#" + i });
  if (r.mondoUnito) unita = r;
}
assert(unita && unita.sfondamento && unita.mondoUnito === unita.sfondamento.o);
// motore: lo sfondamento entra al turno e la stagione finisce con un solo impero, prima degli eventi
function motore(mappa) {
  const G = caricaMotore();
  G.newGame("storia");
  genera.regoleLive15(G);
  G.state.owner = { ...mappa };
  G.buildAdj();
  return G;
}
{
  const G = motore({ CHN: "CHN", MNG: "CHN", RUS: "CHN", PRK: "PRK" });
  assert.equal(G.settings.fightsPerRound, 0);
  assert.equal(G.settings.finaleRegionale, false);
  assert.equal(G.POT.FINE_MAX, Infinity);
  const sf = { t: "PRK", o: "CHN", da: "PRK", contro: false, ids: ["PRK"], a: "CHN", d: "PRK", tiro: { ta: 12, td: 5, A: [6, 4, 2], D: [2, 2, 1] }, classica: true };
  assert.equal(genera.chiudiSeUnico(G), null, "due imperi: si continua");
  const P = require("../server/patch");
  const { fine } = genera(G, P, 5, { pre: () => { DIR.applicaSfondamenti(G, [sf], {}); const e = genera.chiudiSeUnico(G); return e ? [e] : []; } });
  assert.equal(G.owners().length, 1);
  assert.equal(fine?.vincitore, "CHN");
  assert.equal(fine?.tipo, "impero");
  assert.equal(G.state.over.round, G.state.round, "nessun turno giocato dopo la fine");
}
// motore: i finali di prima (pace, equilibrio, limite) non chiudono più la stagione
{
  const G = motore({ CHN: "CHN", MNG: "CHN", RUS: "RUS", PRK: "PRK" });
  const P = require("../server/patch");
  G.state.round = 5000; // oltre il vecchio limite di 400 turni
  const { fine } = genera(G, P, 15, {});
  assert.equal(fine, null, "senza un impero unico la stagione continua");
}

// --- 7. quote ---
{
  const pari = Q.quote({ ma: 1, md: 1 });
  assert.equal(pari.prob.a, pari.prob.d);
  const pp = Q.COPPIE.reduce((s, [x, y, n]) => s + (x === y ? n : 0), 0) / 46656; // punti uguali
  assert(Math.abs(pari.prob.pari - pp) < 1e-4);
  assert.equal(pari.quote.a, 2); assert.equal(pari.quote.d, 2); // equo con il rimborso del pareggio
  const forte = Q.quote({ ma: 3, md: 0.5 });
  // Andrea 06/12: con i punti a coppie il più debole vince da solo più del 12% (basta che il più forte faccia 0 punti):
  // la sorpresa resta come garanzia ma non scatta
  assert(forte.prob.d >= Q.SORPRESA && forte.quote.a >= 1.01 && !forte.sorpresa);
  assert(Q.quote({ ma: 10, md: 0.5 }).quote.d > 1.01, "anche il lato molto più debole è puntabile");
  // arrotondamento al centesimo per difetto: il ritorno atteso non supera mai la posta
  for (const [ma, md] of [[1.2, 0.9], [1.07, 1.13], [0.83, 1.41], [1.5, 1], [2.04, 1.02]]) {
    const q = Q.quote({ ma, md }), p = Q.probabilita({ ma, md });
    for (const x of ["a", "d"]) {
      if (q.quote[x] == null) continue;
      const ritorno = p[x] * q.quote[x] + p.pari;
      assert(ritorno <= 1 + 1e-9 && ritorno > 0.99, `${ma}/${md} ${x}: ritorno ${ritorno}`);
      assert(Math.abs(Math.round(q.quote[x] * 100) - q.quote[x] * 100) < 1e-6, "due decimali");
    }
  }
  // pareggi con forze diverse: l'arrotondamento dei punti a due decimali li rende possibili (1,5 × 10 = 1 × 15)
  assert(Q.probabilita({ ma: 1.5, md: 1 }).pari > 0);
  // con i punti a coppie resta solo lo 0 a 0 (tre coppie pari): 1 lancio su 216
  assert(Math.abs(Q.probabilita({ ma: 1.01, md: 1 }).pari - 1 / 216) < 1e-9);
  // liquidazione
  assert.deepEqual(Q.paga({ posta: 100, lato: "a", quota: 2.37 }, "a"), { stato: "vinta", importo: 237 });
  assert.deepEqual(Q.paga({ posta: 100, lato: "a", quota: 2.37 }, "d"), { stato: "persa", importo: 0 });
  assert.deepEqual(Q.paga({ posta: 100, lato: "a", quota: 2.37 }, null), { stato: "rimborsata", importo: 100 });
}

// --- 8. stagione in corso: un turno con --live15 su una copia dei dati reali ---
const iDati = process.argv.indexOf("--dati");
if (iDati > 0) {
  const orig = path.resolve(process.argv[iDati + 1]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "alea-live15-"));
  fs.cpSync(orig, tmp, { recursive: true });
  const ep = path.join(__dirname, "..", "server", "episodio.js");
  const vuota = path.join(tmp, "diretta-vuota.json");
  fs.writeFileSync(vuota, JSON.stringify({ fino: 0, completo: true, presi: [], press: {}, scontri: 1, finestre: 1 }));
  const gioca = (f) => execFileSync(process.execPath, [ep, "--dati", tmp, "--live15", "--round", "1", "--diretta-file", f], { encoding: "utf8" }).trim();
  console.log("turno 1:", gioca(vuota).split("\n").pop());
  let u = JSON.parse(fs.readFileSync(path.join(tmp, "ultimo.json"), "utf8"));
  assert.equal(u.diretta.cadenza, DIR.CADENZA_LIVE);
  assert.equal(u.diretta.classica.passo, DIR.PASSO_LIVE);
  assert.equal(u.diretta.classica.stagione, u.id.slice(0, 3));
  // come l'API (mondoDiretta): mappa + confinanti + capitali + potenze del turno appena pubblicato
  const mondo = { mappa: u.mappa, adj: u.diretta.adj, cap: u.diretta.cap, classica: u.diretta.classica };
  const kStart = DIR.prossimoK(DIR.slotDi(Date.parse(u.at)), mondo);
  let prev = null;
  const presi = [];
  for (let j = 0; j < 4; j++) {
    const k = kStart + j * DIR.PASSO_LIVE;
    const a = DIR.anteprimaClassica({ turno: u.id, prev, k, mondo });
    const r = DIR.risolvi({ turno: u.id, prev, k, mondo, segreto: SEGRETO });
    assert.equal(a.firma, r.firma); assert.equal(a.chiave, [r.scontro.a, r.scontro.d, r.scontro.ta, r.scontro.td].join("|"));
    const own = { ...u.mappa, ...(prev?.presi || {}) };
    assert(mondo.adj[r.scontro.ta].includes(r.scontro.td), "confinanti");
    assert.equal(own[r.scontro.ta], r.scontro.a); assert.equal(own[r.scontro.td], r.scontro.d);
    if (r.sfondamento) presi.push({ k, ...r.sfondamento });
    console.log(`  ${a.id} ${a.fronte.na} → ${a.fronte.nd} (${a.fronte.ta}→${a.fronte.td}) forza ${a.ma}/${a.md} quote ${JSON.stringify(Q.quote(a).quote)} esito ${r.tiro.vince || "pari"}`);
    prev = r;
  }
  assert(presi.length > 0, "almeno una conquista nei 4 scontri di prova");
  const fileD = path.join(tmp, "diretta.json");
  fs.writeFileSync(fileD, JSON.stringify({ fino: prev.k, completo: true, presi, press: {}, scontri: 4, finestre: 4 }));
  console.log("turno 2:", gioca(fileD).split("\n").pop());
  u = JSON.parse(fs.readFileSync(path.join(tmp, "ultimo.json"), "utf8"));
  for (const x of presi) for (const t of x.ids) assert.equal(u.mappa[t], prev.presi[t], `mondo aggiornato: ${t}`);
  console.log(`  ${presi.length} conquiste della diretta registrate dal motore`);
  // fine: tutto il mondo a un impero tranne un territorio, lo sfondamento lo prende → stagione finita
  const st = JSON.parse(fs.readFileSync(path.join(tmp, "stato.json"), "utf8"));
  const ownS = st.state.owner, X = Object.entries(u.diretta.classica.potenze).sort((p, q) => q[1].ma - p[1].ma)[0][0];
  const ultimoT = Object.keys(ownS).find((t) => ownS[t] !== X && u.diretta.adj[t]?.length);
  const vicino = u.diretta.adj[ultimoT][0];
  const perdente = ownS[ultimoT];
  for (const t in ownS) if (t !== ultimoT) ownS[t] = X;
  ownS[ultimoT] = perdente;
  fs.writeFileSync(path.join(tmp, "stato.json"), JSON.stringify(st));
  fs.writeFileSync(fileD, JSON.stringify({ fino: prev.k + 30, completo: true, presi: [{ k: prev.k + 30, t: ultimoT, o: X, da: perdente, contro: false, ids: [ultimoT], a: vicino, d: ultimoT, tiro: { ta: 15, td: 4, A: [6, 5, 4], D: [2, 1, 1] }, classica: true }], press: {}, scontri: 1, finestre: 1 }));
  console.log("turno 3:", gioca(fileD).split("\n").pop());
  u = JSON.parse(fs.readFileSync(path.join(tmp, "ultimo.json"), "utf8"));
  assert.equal(u.stagioneFinita, true);
  assert.equal(u.vincitore.o, X);
  const albo = JSON.parse(fs.readFileSync(path.join(tmp, "albo.json"), "utf8"));
  assert.equal(albo.at(-1).tipo, "impero");
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log("Live a 15 minuti: cadenza, seme privato, anteprima = risoluzione, sostegni, patti, fine stagione e quote verificati.");
