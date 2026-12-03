// Prova delle funzioni degli spettatori (functions/api) senza Cloudflare: un D1 finto sopra SQLite di Node (node:sqlite,
// Node 22+), ultimo.json finto e GitHub finto. Copre il giro completo di un turno: profilo e bonus, pronostico e sua
// valutazione, interventi eseguiti, piano coordinato, acceleratore, paese adottato (dividendo e missioni), influenza e
// classifica (Andrea 23/11: "procedi con tutto"; le funzioni col database prima si provavano solo dal vivo).
// Uso: node build/test-api-locale.mjs
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/[[path]].js";
import INT from "../server/interventi.js";
import DIR from "../server/diretta.js";
import { caricaMotore } from "../server/motore.js";
import genera from "../server/genera.js";
import patch from "../server/patch.js";

const sql = new DatabaseSync(":memory:");
function stmt(q, args = []) {
  const norm = (v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v);
  return {
    bind: (...a) => stmt(q, a.map(norm)),
    first: async () => sql.prepare(q).get(...args) || null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    run: async () => { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  };
}
const DB = { prepare: (q) => stmt(q), batch: async (l) => Promise.all(l.map((s) => s.run())) };

// turno finto: due imperi, crescite degli ultimi turni, mappa
let U = { id: "S1E010", stagione: 1, round: 10, live: true, at: new Date(Date.now() - 20 * 60e3).toISOString(), prossimo: new Date(Date.now() + 10 * 60e3).toISOString(),
  crescita: {}, crescite: {}, quote: { FRA: { t: 30 }, DEU: { t: 20 } }, mappa: { FRA: "FRA", ITA: "FRA", DEU: "DEU" }, interventi: [], scartati: [], attacchi: [] };
const idsPotenza = Array.from({ length: 48 }, (_, i) => "P" + i);
const tavola = { ids: idsPotenza, meta: Object.fromEntries(idsPotenza.map((id) => [id, { pop: 1000, sub: "Area" }])),
  adj: Object.fromEntries(idsPotenza.map((id, i) => [id, [idsPotenza[(i + 1) % 48], idsPotenza[(i + 47) % 48]]])) };
const ASSETS = { fetch: async (r) => {
  const percorso = new URL(r.url).pathname;
  if (percorso === "/dati/ultimo.json") return Response.json(U);
  if (percorso === "/js/potenza-mondo.json") return Response.json(tavola);
  return new Response("", { status: 404 });
} };
let dispatch = 0;
const fetch0 = globalThis.fetch;
globalThis.fetch = async (url, o) => { if (String(url).includes("api.github.com")) { dispatch++; return new Response(null, { status: 204 }); } return fetch0(url, o); };
const env = { DB, ASSETS, GH_TOKEN: "finto" };

let ip = 0;
async function api(path, body) {
  const url = "https://aleamundi.test/api/" + path;
  const request = new Request(url, body ? { method: "POST", headers: { "content-type": "application/json", "CF-Connecting-IP": "10.0.0." + (++ip % 250) }, body: JSON.stringify(body) } : { headers: { "CF-Connecting-IP": "10.0.0." + (++ip % 250) } });
  const r = await onRequest({ request, env, params: { path: path.split("?")[0].split("/") } });
  return [r.status, await r.json()];
}
let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

ok((await api("diretta/assenza?da=nonvalida"))[0] === 400, "riepilogo presenza valida il momento iniziale");
const slotChiuso = DIR.slotDi(Date.now() - 12000), daAssenza = DIR.inizio(slotChiuso - 3);
const rigaAssenza = (k, turno, scontro = true) => ({
  k, turno, scontro: scontro ? { ta: "FRA", td: "DEU" } : null, tiro: { vince: null }, presi: { FRA: "DEU" },
});
const scriviDiretta = sql.prepare("INSERT INTO diretta (k, turno, riga, creato) VALUES (?, ?, ?, ?)");
for (const r of [rigaAssenza(slotChiuso - 4, U.id), rigaAssenza(slotChiuso - 3, U.id),
  rigaAssenza(slotChiuso - 2, "S2E001"), rigaAssenza(slotChiuso - 1, U.id, false), rigaAssenza(slotChiuso + 2, U.id)]) {
  scriviDiretta.run(r.k, r.turno, JSON.stringify(r), Date.now());
}
const [sAssenza, assenza] = await api("diretta/assenza?da=" + daAssenza);
ok(sAssenza === 200 && assenza.scontri?.length === 1 && assenza.scontri[0].k === slotChiuso - 3
  && !Object.hasOwn(assenza.scontri[0], "presi"), "riepilogo presenza restituisce solo battaglie concluse della stagione dopo l'assenza");
sql.exec("DELETE FROM diretta");

const A = rid(), Bb = rid(), C = rid();
ok((await api("io?id=" + A + "&crea=0"))[0] === 404, "consultazione da ospite senza creare un profilo");
let [s, io] = await api("io?id=" + A);
ok(s === 200 && io.punti >= 1000, `profilo nuovo: ${io.punti} punti, influenza ${io.influenza}`);
await api("io?id=" + Bb); await api("io?id=" + C);

// pronostico su FRA, poi il turno dopo FRA cresce di più
[s] = await api("pronostico", { id: A, o: "FRA", n: "Francia" });
ok(s === 200, "pronostico salvato");
ok((await api("pronostico", { id: A, o: "JPN" }))[0] === 400, "impero fuori dalla lista condivisa rifiutato");
ok((await api("pronostico", { id: A, o: "FRA", ep: "S1E009" }))[0] === 409, "pronostico del turno superato rifiutato");
// intervento singolo
let r;
[s, r] = await api("intervento", { id: Bb, tipo: "sostegno", a: "DEU" });
ok(s === 200, "intervento accettato: " + (r.errore || r.punti));
[s, r] = await api("intervento", { id: A, tipo: "spedizione", a: "MLI" });
const puntiSped = r.punti;
ok(s === 200, "spedizione in coda: " + (r.errore || r.punti));
// piano coordinato aperto da C, completato da A
[s, r] = await api("piano", { id: C, a: "DEU", tipi: ["crisi", "golpe"], quota: 300 });
ok(s === 200 && r.ok, "piano aperto: " + JSON.stringify(r).slice(0, 120));
let [, pj] = await api("piani");
const piano = pj.piani && pj.piani[0];
ok(piano && piano.stato === "aperto", "piano da finanziare: " + (piano && `${piano.raccolti}/${piano.costo}`));
[s, r] = await api("quota", { id: A, n: piano.n, punti: piano.costo - piano.raccolti });
ok(s === 200, "quota che completa il piano: " + (r.errore || "ok"));
[, pj] = await api("piani");
ok(pj.piani.some((p) => p.n === piano.n && p.stato !== "aperto"), "piano partito");
let [, coda] = await api("coda");
ok(coda.coda.filter((x) => x.piano === piano.n).length === 2 && coda.coda.some((x) => x.tipo === "sostegno"), "coda: " + coda.coda.map((x) => x.tipo + (x.piano ? "*" : "")).join(", "));

// acceleratore: 300 punti da due spettatori, poi parte (GitHub finto)
let [, acc] = await api("accelera");
ok(acc.attivo, "acceleratore attivo");
[s, r] = await api("accelera", { id: Bb, punti: 100 });
ok(s === 200 && r.messi === 100, "100 punti nel salvadanaio");
[s, r] = await api("accelera", { id: C, punti: 500 });
ok(s === 200 && r.messi === 200 && r.acc.stato === "avviato" && dispatch === 1, `riempito e avviato (dispatch ${dispatch}): ${r.acc.stato}`);

// paese adottato
[s, r] = await api("paese", { id: Bb, paese: "ITA" });
ok(s === 200, "paese adottato");
[s, r] = await api("paese", { id: Bb, paese: "DEU" });
ok(s === 400 && r.attesa, "cambio di paese troppo presto rifiutato");

// turno dopo: FRA +3, eseguiti gli interventi della coda
const ns = coda.coda.map((x) => x.n);
// Andrea 23/11: il nome arriva al motore e l'esito ritorna al profilo.
const sostegno = coda.coda.find((x) => x.tipo === "sostegno");
ok(typeof sostegno.nome === "string" && sostegno.nome.length > 0, "nome dello spettatore in coda");
const esitoSpettatore = "Reazione all'azione di Prova: il governo della Francia ringrazia: stabilità +5";
U = Object.assign({}, U, { id: "S1E011", round: 11, at: new Date().toISOString(), crescita: { FRA: 3, DEU: -1 }, crescite: { S1E011: { FRA: 3, DEU: -1, JPN: 9 } }, interventi: ns, esiti: [{ n: sostegno.n, it: esitoSpettatore }], premi: [{ n: coda.coda.find((x) => x.tipo === "spedizione").n, punti: 250 }] });
const pA0 = (await api("io?id=" + A))[1]; // prima lettura: paga pronostico, interventi e premio
ok(pA0.punti >= 250 + 100, "spedizione trovata: +250 (punti " + pA0.punti + ")");
ok(pA0.esito && pA0.esito.giusto, "pronostico giusto: " + JSON.stringify(pA0.esito));
[s, io] = await api("io?id=" + A);
ok(io.punti === pA0.punti, "premi pagati una volta sola");
const [, ioB] = await api("io?id=" + Bb), [, ioC] = await api("io?id=" + C);
const iv = ioB.interventi.find((x) => x.n === sostegno.n);
ok(iv && iv.stato === "eseguito" && iv.esito === esitoSpettatore, "esito salvato e restituito da /io");
ok(ioB.adozione && ioB.adozione.dividendo === 45, "dividendo del paese adottato (ITA nell'impero FRA, +3): " + (ioB.adozione && ioB.adozione.dividendo));
ok(ioB.adozione && ioB.adozione.nuove.includes("conquiste"), "missione conquiste fatta: " + (ioB.adozione && ioB.adozione.nuove));
console.log(`     influenza: A ${io.influenza} · B ${ioB.influenza} · C ${ioC.influenza}`);
ok(io.influenza === 10 + 4 + 5 + 8, "A: pronostico 10 + piano 4 + spedizione eseguita 5 e trovata 8 = " + io.influenza);
ok(ioB.influenza === 5 + 3 + 3 * ioB.adozione.nuove.length, "B: intervento 5 + acceleratore 3 + missioni = " + ioB.influenza);
ok(ioC.influenza === 4 + 3, "C: piano 4 + acceleratore 3 = " + ioC.influenza);
[, r] = await api("classifica");
ok(r.classifica[0].influenza >= r.classifica[1].influenza && r.classifica.length === 3, "classifica per influenza: " + r.classifica.map((x) => `${x.nome} ${x.influenza}`).join(" · "));
ok(io.posto >= 1 && io.posto <= 3, "posto in classifica: " + io.posto);
// la seconda lettura non paga due volte
const [, ioB2] = await api("io?id=" + Bb);
ok(ioB2.punti === ioB.punti && ioB2.influenza === ioB.influenza, "niente doppio incasso");
// Andrea 23/11: convalida delle mosse, addebito unico e risoluzione del volo con due spettatori.
const volo = { r: U.round, da: "FRA", a: "DEU", o: "FRA", alternative: ["ITA", "FRA"], arriva: new Date(Date.now() + 60e3).toISOString() };
U.viaggi = [volo];
const chiave = INT.idVolo(volo);
const mosse = ["prudente", "bilanciata", "audace"];
const devia = { id: A, tipo: "deviazione", volo: chiave, b: "ITA", mosse };
const protegge = { id: Bb, tipo: "protezione", volo: chiave, mosse };
[s, r] = await api("intervento", { ...devia, b: "USA" });
ok(s === 400 && r.codice === "mosse", "destinazione estranea rifiutata");
[s, r] = await api("intervento", { ...devia, mosse: ["audace"] });
ok(s === 400 && r.codice === "mosse", "tre mosse verificate dal server");
const tentativi = await Promise.all([api("intervento", devia), api("intervento", devia)]);
ok(tentativi.map(([stato]) => stato).sort().join() === "200,409", "doppio invio: una sola azione in coda");
[s, r] = await api("intervento", protegge);
ok(s === 200 && r.ok, "protezione dello stesso volo accettata per un altro profilo");
const profiloVolo = (await api("io?id=" + A))[1];
ok(profiloVolo.punti === io.punti - INT.TIPI.deviazione.costo, "addebito della deviazione una sola volta");
ok(profiloVolo.interventi.find((x) => x.volo === chiave)?.stato === "coda", "il profilo distingue il volo in coda");
const codaVolo = (await api("coda"))[1].coda.filter((x) => x.volo?.id === chiave);
ok(codaVolo.length === 2 && codaVolo.every((x) => x.volo.mosse.join() === mosse.join()), "mosse della scheda trasmesse al motore");
const G = caricaMotore();
G.newGame("storia");
G.state.round = U.round;
G.state.viaggi = [{ ...volo }];
let esitiVolo, attacchiVolo;
const casuale = Math.random;
try {
  Math.random = () => 0;
  esitiVolo = INT.applica(G, codaVolo);
  attacchiVolo = INT.risolviAttacchi(G, [{ n: 999, tipo: "attentato", a: volo.a, da: volo.da, att: 1000 }]);
} finally { Math.random = casuale; }
ok(esitiVolo.esiti[0]?.it.includes("scorta rinforzata"), "la protezione si risolve prima della deviazione");
ok(attacchiVolo.risolti[0]?.esito === "fermo", "la deviazione rende inutilizzabile il bersaglio originale");
G.state.round++;
const rotta = INT.pianificaViaggi(G, new Date())[0];
ok(rotta?.scopo === "deviazione" && rotta.a === "ITA" && rotta.da === "FRA", "rotta aggiornata per il globo del turno successivo");
U = { ...U, id: "S1E012", round: G.state.round, viaggi: [rotta], interventi: esitiVolo.eseguiti, esiti: esitiVolo.esiti };
const dopoVolo = (await api("io?id=" + A))[1];
ok(dopoVolo.interventi.find((x) => x.volo === chiave)?.esito?.includes("deviato"), "l'esito del volo ritorna al profilo");
[s, r] = await api("intervento", { ...devia, volo: INT.idVolo(rotta) });
ok(s === 400 && r.codice === "volo_chiuso", "rotta deviata già conclusa per gli interventi");

// Andrea 23/11: una guerra a tre si accoda una volta sola e risolve due fronti sullo stesso stato.
const F = caricaMotore();
F.newGame("storia");
genera.regoleLive(F);
F.settings.fightsPerRound = 2;
F.settings.stallo = 0;
F.state.owner.POL = F.state.owner.CZE = "DEU";
F.buildAdj();
F.state.crisi = [{ a: "SVK", b: "DEU", until: F.state.round + 3 }];
const proposta = { a: "SVK", b: "DEU", c: "AUT" };
U = { ...U, id: "S1E013", round: F.state.round, prossimo: new Date(Date.now() + 10 * 60e3).toISOString(),
  escalation: INT.opzioniEscalation(F), interventi: [], esiti: [], scartati: [] };
ok(U.escalation.some((z) => z.a === proposta.a && z.b === proposta.b && z.c === proposta.c), "schieramento con due confini pubblicato");
[s, r] = await api("intervento", { id: A, tipo: "escalation", ...proposta, c: "JPN" });
ok(s === 400 && r.codice === "schieramento", "un paese senza fronte non può partecipare");
const richieste = await Promise.all([A, Bb].map((id) => api("intervento", { id, tipo: "escalation", ...proposta })));
ok(richieste.map(([stato]) => stato).sort().join() === "200,409", "una sola guerra a tre in coda per turno");
const codaTre = (await api("coda"))[1].coda.filter((x) => x.tipo === "escalation");
ok(codaTre.length === 1 && codaTre[0].c === "AUT", "il terzo paese resta associato all'intervento");
const statiAiDadi = [], tira = F.roll.bind(F);
F.roll = (f) => {
  statiAiDadi.push(JSON.stringify(F.state.owner));
  return { ...tira(f), winner: "a" };
};
let fattoTre;
const episodioTre = genera(F, patch, 1, { pre: () => (fattoTre = INT.applica(F, codaTre)).eventi });
const gruppo = episodioTre.passi.find((p) => p.altroFronte);
ok(!!gruppo && gruppo.f.ao === "SVK" && gruppo.altroFronte.f.ao === "AUT" && gruppo.f.do === "DEU" && gruppo.altroFronte.f.do === "DEU", "le due ali combattono nello stesso passo");
ok(statiAiDadi.length === 2 && statiAiDadi[0] === statiAiDadi[1], "due lanci prima di cambiare i territori");
ok(gruppo?.out.taken.length === 1 && gruppo.altroFronte.out.taken.length === 1 &&
  F.state.owner.POL === "SVK" && F.state.owner.CZE === "AUT" && F.state.owner.DEU === "DEU", "obiettivi locali distinti e capitale intatta");
ok(F.atWar("SVK", "DEU") && F.atWar("AUT", "DEU") && F.rel("SVK", "AUT")?.t === "ally", "due guerre e un fronte comune");
const ricostruito = patch.clone(episodioTre.inizio);
for (const p of episodioTre.passi) patch.apply(ricostruito, p.patch);
ok(JSON.stringify(ricostruito) === JSON.stringify(F.state), "patch congiunta riproducibile");
const giocatoreTre = richieste[0][0] === 200 ? A : Bb;
U = { ...U, id: "S1E014", round: F.state.round, interventi: fattoTre.eseguiti, esiti: fattoTre.esiti, escalation: [] };
const profiloTre = (await api("io?id=" + giocatoreTre))[1];
ok(profiloTre.interventi.find((x) => x.tipo === "escalation")?.esito?.includes("dichiarano guerra"), "esito della guerra a tre nel profilo");

// Se gli alleati puntano allo stesso territorio, si applicano i dadi del sostegno esistente.
const S = caricaMotore();
S.newGame("storia"); genera.regoleLive(S);
S.settings.fightsPerRound = 1;
S.state.crisi = [{ a: "AUT", b: "DEU", until: S.state.round + 3 }];
const scontroComune = genera(S, patch, 1, { pre: () => INT.applica(S, [{ n: 99, tipo: "escalation", a: "AUT", b: "DEU", c: "CZE" }]).eventi }).passi.find((p) => p.k === "scontro");
ok(scontroComune?.f.ao === "AUT" && scontroComune.f.d === "DEU" && !scontroComune.altroFronte &&
  scontroComune.lanci[0].ahelp?.includes("CZE"), "stesso obiettivo: un solo scontro con dado dell'alleato");

// Confine pubblicato solo per l’impero adottato. Il premio è accreditato una volta.
const D = rid();
const frontiera = "FRA";
F.state.owner.FRA = "FRA"; F.state.owner.ITA = "FRA";
F.setRel("FRA", "DEU", { t: "war", n: 0, s: {} });
F.buildAdj();
ok(!!INT.confiniDifesa(F).FRA, "il motore pubblicizza un confine in guerra");
U = { ...U, id: "S1E015", mappa: F.state.owner, confini: { FRA: frontiera }, interventi: [], esiti: [], scartati: [] };
await api("io?id=" + D);
await api("paese", { id: D, paese: "ITA" });
const primaDifesa = (await api("io?id=" + D))[1];
ok(primaDifesa.adozione?.confine?.a === frontiera, "missione di difesa per il paese adottato");
const speseDifesa = await Promise.all([1, 2].map(() => api("intervento", { id: D, tipo: "sostegno", a: frontiera, missione: true })));
ok(speseDifesa.map(([st]) => st).sort().join() === "200,409", "una sola missione e un solo addebito");
const missione = (await api("coda"))[1].coda.find((x) => x.missione);
ok(!!missione, "missione inclusa nella coda live");
if (missione) {
  const difesa = INT.applica(F, [missione]);
  F.state.round++;
  ok(INT.valutaDifese(F).length === 0, "primo turno di difesa senza premio");
  F.state.round++;
  const esitiDifese = Object.fromEntries(INT.valutaDifese(F));
  ok(esitiDifese[missione.n] === "riuscita", "secondo turno di difesa rispettato");
  U = { ...U, id: "S1E016", interventi: difesa.eseguiti, esitiDifese, esitiDifeseTurno: Object.entries(esitiDifese).map(([n, esito]) => [Number(n), esito]) };
  await api("coda");
  await api("coda");
  const profilo = () => api("io?id=" + D).then(([, j]) => j);
  const premio = await profilo(), ripetuto = await profilo();
  ok(premio.adozione?.confine?.stato === "riuscita" && premio.punti === ripetuto.punti &&
    premio.punti === primaDifesa.punti - INT.TIPI.sostegno.costo + INT.PREMIO_CONFINE, "premio frontiera esatto e idempotente");
}

// La scommessa impegna i punti una sola volta e paga al risultato della stagione.
const E = rid();
U = { ...U, id: "S1E017", quote: { FRA: { n: "Francia", t: 30, q: 2.5 } }, stagioneFinita: false };
const primaPuntata = (await api("io?id=" + E))[1];
const puntata = { id: E, o: "FRA", posta: 20 };
ok((await api("scommessa", { ...puntata, posta: 5000 }))[0] === 400, "posta fuori limite rifiutata");
const [statoPuntata, rispostaPuntata] = await api("scommessa", puntata);
ok(statoPuntata === 200 && rispostaPuntata.punti === primaPuntata.punti - 20, "scommessa addebitata");
ok((await api("scommessa", puntata))[0] === 400, "seconda scommessa nella stessa stagione rifiutata");
U = { ...U, id: "S1E018", stagioneFinita: true, vincitore: { o: "FRA", nome: "Francia" } };
const vinta = (await api("io?id=" + E))[1], vintaDopo = (await api("io?id=" + E))[1];
ok(vinta.scommessaEsito?.vinta && vinta.punti === primaPuntata.punti + 30 &&
  vintaDopo.punti === vinta.punti, "vincita stagionale pagata una volta");

const oraReale = Date.now;
let kClassica = DIR.slotDi(oraReale());
if (kClassica % DIR.PASSO_CLASSICO === 0) kClassica++;
let oraClassica = DIR.inizio(kClassica) + 500;
Date.now = () => oraClassica;
try {
  const potenze = Object.fromEntries(["FRA", "DEU"].map((o) => [o, { n: o, f: o, ma: 1, md: 1, stab: 80 }]));
  U = { ...U, id: "S01E019", at: new Date(oraClassica).toISOString(), stagioneFinita: false,
    mappa: { FRA: "FRA", DEU: "DEU" },
    diretta: { adj: { FRA: ["DEU"], DEU: ["FRA"] }, classica: { potenze, patti: [] } } };
  sql.exec("DELETE FROM diretta; UPDATE giocatori SET punti = 100");
  const [, prima] = await api("diretta?id=" + A);
  const p = prima.prossimo;
  ok(p.at > oraClassica && p.fronte.na && !p.tiro, "anteprima del fronte senza dadi né verdetto");
  const scelta = { id: A, turno: U.id, k: p.k, fronte: p.chiave, lato: "a" };
  const aiuta = (b = scelta) => api("diretta/sostegno-classico", b);
  const saldo = (id) => sql.prepare("SELECT punti FROM giocatori WHERE id = ?").get(id).punti;
  const doppio = await Promise.all([aiuta(), aiuta()]);
  ok(doppio.every(([status]) => status === 200) && saldo(A) === 80, "due invii identici, un solo addebito");
  ok((await aiuta({ ...scelta, lato: "d" }))[0] === 409, "un solo sostegno per battaglia e profilo");
  ok((await aiuta({ ...scelta, id: Bb, fronte: "scaduto" }))[0] === 409 && saldo(Bb) === 100, "fronte diverso: nessun addebito");
  // sostegno cumulativo (Andrea 25/11): nessun tetto di spettatori, importo a scelta tra min e max
  ok((await aiuta({ ...scelta, id: Bb, monete: 5 }))[0] === 400 && (await aiuta({ ...scelta, id: Bb, monete: 500 }))[0] === 400 &&
    saldo(Bb) === 100, "importo fuori dai limiti rifiutato senza addebito");
  // Andrea 03/12: al massimo 100 monete a testa; per provare il saldo insufficiente C scende a 50
  sql.prepare("UPDATE giocatori SET punti = 50 WHERE id = ?").run(C);
  ok((await aiuta({ ...scelta, id: C, monete: 100 }))[0] === 409 && saldo(C) === 50, "monete insufficienti: nessun addebito");
  sql.prepare("UPDATE giocatori SET punti = 100 WHERE id = ?").run(C);
  const altri = await Promise.all([[Bb, 45], [C, 15], [D, undefined]].map(([id, monete]) => aiuta({ ...scelta, id, monete })));
  ok(altri.every(([status]) => status === 200) && saldo(Bb) === 55 && saldo(C) === 85 && saldo(D) === 80,
    "tutti gli spettatori possono sostenere, ciascuno con il suo importo");
  const [, anonimo] = await api("diretta");
  ok(anonimo.prossimo.conta.a === 4 && anonimo.prossimo.monete.a === 100 && anonimo.prossimo.bonusLati.a === DIR.bonusSostegno(100) &&
    !Object.hasOwn(anonimo, "mieiAiuti"), "conteggio pubblico, monete e bonus del lato, ricevute private");
  oraClassica = p.at + 500;
  await api("diretta/turno"); // risolve anche se il browser che ha pagato è chiuso
  const [, dopo] = await api("diretta?id=" + A);
  const scontro = dopo.scontri.find((x) => x.k === p.k);
  ok(scontro.tiro.sostegno.a.n === 4 && scontro.tiro.sostegno.a.monete === 100 &&
    scontro.tiro.ta === +(scontro.tiro.pa * (1 + DIR.bonusSostegno(100) / 100)).toFixed(2) &&
    dopo.mieiAiuti[0].stato === "applicato", "verdetto condiviso con il bonus delle 100 monete, ricevuta applicata e punteggio corretto");
  ok((await aiuta({ ...scelta, id: E }))[0] === 409 && saldo(E) === 100, "sostegno chiuso al lancio");

  // Un nuovo patto può far sparire il fronte annunciato tra la conferma e il lancio.
  oraClassica = p.at + DIR.SLOT + 500;
  U = { ...U, id: "S01E020", mappa: { FRA: "FRA", DEU: "DEU" }, diretta: { ...U.diretta, fino: p.k } };
  const [, nuovo] = await api("diretta?id=" + E);
  const prenotato = { ...scelta, id: E, turno: U.id, k: nuovo.prossimo.k, fronte: nuovo.prossimo.chiave };
  ok((await aiuta(prenotato))[0] === 200 && saldo(E) === 80, "sostegno in attesa sul fronte annunciato");
  U.diretta.classica.patti = ["DEU|FRA"];
  oraClassica = nuovo.prossimo.at + 500;
  await Promise.all([api("diretta/turno"), api("diretta/turno")]);
  const [, rimborso] = await api("diretta?id=" + E);
  ok(saldo(E) === 100 && rimborso.mieiAiuti[0].stato === "rimborsato", "fronte annullato: rimborso integrale una volta sola");
} finally {
  Date.now = oraReale;
}

const configura = { posti: 3, modo: "rapida", secondi: 60 };
const vuoto = { metti: {}, ordini: [], carte: [] };
const saldoStanze = (id) => sql.prepare("SELECT punti FROM giocatori WHERE id = ?").get(id).punti;
sql.exec("UPDATE giocatori SET punti = 100");
const bandieraRisiko = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==";
const creaRisiko = { ...configura, tipo: "multi", id: A, nome: "Ospitante", casa: "P0" };
const [bandieraInvalida, rispostaBandiera] = await api("potenza/crea", { ...creaRisiko, preset: -1, bandiera: "data:image/svg+xml,%3Csvg%3E" });
ok(bandieraInvalida === 400 && rispostaBandiera.errore === "bandiera", "la stanza segnala il formato bandiera non salvabile");
const [creazione, lobby] = await api("potenza/crea", { ...creaRisiko, preset: -1, bandiera: bandieraRisiko });
ok(creazione === 200 && lobby.fase === "attesa" && lobby.capo, "Risiko: stanza per tre, ospitante in attesa");
ok((await api("potenza/" + lobby.codice + "?id=" + C))[0] === 404, "stato e ordini riservati ai partecipanti");
const entraRisiko = { id: Bb, codice: lobby.codice, nome: "Ospite", casa: "P1" };
const [entraBandiera, erroreBandiera] = await api("potenza/entra", { ...entraRisiko, preset: -1, bandiera: "data:image/png;base64," + "A".repeat(390000) });
ok(entraBandiera === 400 && erroreBandiera.errore === "bandiera", "l’accesso alla stanza segnala la bandiera troppo grande");
const [accesso, invitato] = await api("potenza/entra", { ...entraRisiko, preset: -1, bandiera: bandieraRisiko });
ok(accesso === 200 && invitato.posto === 1 && !invitato.capo, "secondo profilo nella stessa stanza");
ok((await api("potenza/avvia", { id: Bb, codice: lobby.codice }))[0] === 403, "avvio riservato all’ospitante");
const [avvio] = await api("potenza/avvia", { id: A, codice: lobby.codice });
ok((await api("potenza/aspetto", { id: A, codice: lobby.codice, tavolozze: [[["#123456"]], [], []] }))[0] === 400,
  "una tavolozza con valori non testuali viene rifiutata");
await api("potenza/aspetto", { id: A, codice: lobby.codice, tavolozze: [["#bb3329"], ["#bb3329", "#396dcb"], ["#55aa33"]] });
const [, match] = await api(`potenza/${lobby.codice}?id=${A}`);
ok(avvio === 200 && match.turno === 1 && match.partita.pl[2].bot &&
  !Object.values(match.partita.own).includes(null) && !Object.hasOwn(match.partita, "seed") && !Object.hasOwn(match.partita.opz, "seed"),
  "stessa partita per tutti, territori assegnati, bot ai posti liberi e seme privato");
const primoOrdine = { id: A, codice: lobby.codice, turno: 1, piano: { ...vuoto, carte: [{ c: "blocco", t: match.partita.pl[0].casa }] } };
const ricevute = await Promise.all([api("potenza/ordini", primoOrdine), api("potenza/ordini", primoOrdine)]);
ok(ricevute.every(([st]) => st === 200) && saldoStanze(A) === 100 &&
  ricevute[0][1].membri[0].pronto && ricevute[0][1].turno === 1, "l’invio ripetuto usa solo l’energia della partita, turno in attesa dell’altro umano");
const [, attesaStanza] = await api("potenza/" + lobby.codice + "?id=" + Bb);
ok(attesaStanza.membri[0].pronto && !Object.hasOwn(attesaStanza.membri[0], "piano"), "l’avversario vede solo lo stato pronto");
const aspetto = (sala) => sala.partita.pl.map(({ bandiera, colore }) => ({ bandiera, colore }));
ok(JSON.stringify(aspetto(match)) === JSON.stringify(aspetto(attesaStanza)) && new Set(match.partita.pl.map((p) => p.colore)).size === 3 &&
  match.partita.pl[2].bandiera?.startsWith("data:image/svg+xml;utf8,"), "bandiera del bot e colori distinti condivisi dai due giocatori");
const [, risolto] = await api("potenza/ordini", { id: Bb, codice: lobby.codice, turno: 1, piano: vuoto });
const [, aDopo] = await api("potenza/" + lobby.codice + "?da=1&id=" + A);
const saldoDopo = saldoStanze(A);
ok(risolto.turno === 2 && aDopo.turno === 2 && JSON.stringify(risolto.partita.own) === JSON.stringify(aDopo.partita.own) &&
  aDopo.ultimo.eventi.some((e) => e.k === "carta" && e.c === "blocco") && saldoDopo === 100 && aDopo.partita.pl[0].ricariche.blocco === 4,
  "verdetto condiviso, carta svelata dopo la risoluzione e ricarica salvata");
await api("potenza/ordini", primoOrdine);
ok(saldoStanze(A) === saldoDopo, "riprova del turno concluso senza nuovo addebito o premio");

const [, bandiereStanza] = await api("potenza/" + lobby.codice + "?id=" + Bb);
ok(bandiereStanza.partita.pl[0].bandiera === bandieraRisiko && bandiereStanza.partita.pl[1].bandiera === bandieraRisiko,
  "le bandiere caricate restano disponibili agli altri giocatori dopo il turno");
const [soloStatus, solo] = await api("potenza/crea", { ...configura, posti: 2, secondi: 0, tipo: "solo", id: C, nome: "Solista",
  preset: -1, bandiera: bandieraRisiko });
const vecchia = JSON.parse(sql.prepare("SELECT partita FROM pot_stanze WHERE codice = ?").get(solo.codice).partita);
const [, solista] = await api("potenza/ordini", { id: C, codice: solo.codice, turno: 1, piano: vuoto });
const [, ripresaSolo] = await api("potenza/" + solo.codice + "?id=" + C);
ok(ripresaSolo.partita.pl[0].bandiera === bandieraRisiko, "la bandiera caricata rimane alla ripresa del Singleplayer");
ok(ripresaSolo.mondo.ids.join() === tavola.ids.join() && !Object.hasOwn(aDopo, "mondo"),
  "la mappa precedente viene restituita alla ripresa, senza inviarla a ogni turno");
ok(soloStatus === 200 && solo.chiude === null && solo.partita.pl[1].bot && solista.turno === 2 &&
  ripresaSolo.turno === 2 && saldoStanze(C) === 100 && ripresaSolo.partita.pl[0].energia >= 20, "Singleplayer contro bot, turno immediato e ripresa con energia salvata");
Object.assign(vecchia, { v: 1, modo: "classica", turno: 10, fine: null });
Object.assign(vecchia.opz, { energiaIniz: 2, energiaTurno: 2, energiaMax: 12 });
vecchia.pl[0].carte = ["rinforzi", "scudo"];
delete vecchia.pl[1].carte;
delete vecchia.postazioni;
delete vecchia.condottieri;
for (const p of vecchia.pl) { delete p.obiettivo; delete p.ricariche; delete p.colore; if (p.bot) delete p.bandiera; }
sql.prepare("UPDATE pot_stanze SET fase = 'partita', turno = 10, partita = ? WHERE codice = ?").run(JSON.stringify(vecchia), solo.codice);
const [, ripresaVecchia] = await api(`potenza/${solo.codice}?id=${C}`);
const [aspettoStatus, recuperato] = await api("potenza/aspetto", { id: C, codice: solo.codice, tavolozze: [["#cc55aa"], []] });
const [, aspettoSalvato] = await api(`potenza/${solo.codice}?id=${C}`);
ok(aspettoStatus === 200 && recuperato.colori.length === 2 && ripresaVecchia.partita.pl[1].bandiera === aspettoSalvato.partita.pl[1].bandiera &&
  JSON.stringify(recuperato.colori) === JSON.stringify(aspettoSalvato.partita.pl.map((p) => p.colore)), "vecchio salvataggio: bandiera fittizia ripetibile e colori persistiti dopo il caricamento");
const [esitoVecchio, turnoVecchio] = await api("potenza/ordini", { id: C, codice: solo.codice, turno: 10, piano: {
  ...vuoto, carte: [{ c: "rinforzi", t: ripresaVecchia.partita.pl[0].casa }],
} });
ok(ripresaVecchia.partita.v === 1 && esitoVecchio === 200 && turnoVecchio.turno === 11 && turnoVecchio.partita.v === 1 &&
  turnoVecchio.ultimo.eventi.some((e) => e.c === "rinforzi") && saldoStanze(C) === 98 + turnoVecchio.ultimo.premio,
  "vecchio salvataggio: regole e costo originari riprendono oltre il turno 10");

const slotMercato = (Math.floor(DIR.slotDi(oraReale()) / DIR.PASSO_LIVE) + 2) * DIR.PASSO_LIVE;
let oraMercato = DIR.inizio(slotMercato - DIR.PASSO_LIVE + 1) + 500;
Date.now = () => oraMercato;
try {
  const potenze = (forza) => Object.fromEntries(["FRA", "DEU"].map((o) => [o, { n: o, f: o, ma: forza, md: 1, stab: 80 }]));
  const quadroLive = (forza) => ({ adj: { FRA: ["DEU"], DEU: ["FRA"] }, classica: { passo: DIR.PASSO_LIVE, stagione: "S03", potenze: potenze(forza), patti: [] } });
  U = { ...U, id: "S03E001", stagione: 3, at: new Date(oraMercato).toISOString(),
    mappa: { FRA: "FRA", DEU: "DEU" }, diretta: quadroLive(1), stagioneFinita: false };
  sql.exec("DELETE FROM diretta; UPDATE giocatori SET punti = 100");
  const [, prima] = await api("diretta?id=" + E);
  const p = prima.prossimo;
  const aiuta = (id = E) => api("diretta/sostegno-classico", { id, k: p.k, turno: prima.turno, fronte: p.chiave, lato: "a" });
  const punta = (id, lato, data = p.id, posta = 20) => api("diretta/punta", { id, mercato: data, lato, posta });
  ok(!prima.mercato && p.sostegniAperti && p.apre === p.at - DIR.CADENZA_LIVE / 2 && (await punta(C, "a"))[0] === 409,
    "prima metà dell'attesa riservata ai sostegni");
  const sostegni = await Promise.all([aiuta(), aiuta()]);
  ok(sostegni.every(([st]) => st === 200) && saldoStanze(E) === 80, "sostegno concorrente addebitato una sola volta");
  oraMercato = p.apre;
  const [, live] = await api("diretta?id=" + A);
  const m = live.mercato;
  ok(!live.prossimo.sostegniAperti && (await aiuta(C))[0] === 409 && saldoStanze(C) === 100, "sostegno chiuso all’apertura delle puntate");
  ok(m.quadro.sa === 20 && m.quadro.sd === 0 && m.stime.prob.a > m.stime.prob.d, "le quote includono il sostegno confermato (20 monete)");
  const probabilita = m.stime.prob;
  ok(live.quindici && live.ritmo === DIR.CADENZA_LIVE && m.aperto && m.quadro.k === slotMercato &&
    Math.abs(probabilita.a + probabilita.d + probabilita.pari - 1) < 0.001 && !JSON.stringify(live).includes("seme"),
    "Live a battaglie fisse: probabilità pubbliche e nessun seme o dado futuro");
  const stesse = await Promise.all([punta(A, "a"), punta(A, "a")]);
  ok(stesse.every(([s, x]) => s === 200 && x.quota === m.stime.quote.a) && saldoStanze(A) === 80, "puntata Live ripetuta senza doppio addebito");
  ok((await punta(A, "d"))[0] === 409, "una puntata per profilo e scontro");
  ok((await punta(Bb, "d"))[0] === 200 && saldoStanze(Bb) === 80 && saldoStanze(C) === 100, "entrambi i lati puntabili, chi guarda conserva le monete");
  oraMercato = m.quadro.at + 500;
  await Promise.all([api("diretta/turno"), api("diretta/turno")]);
  const [, aEsito] = await api("diretta?id=" + A);
  const [, bEsito] = await api("diretta?id=" + Bb);
  const tiro = aEsito.scontri.find((x) => x.k === slotMercato).tiro;
  ok(tiro.sostegno.a.n === 1 && tiro.sostegno.d.n === 0 &&
    tiro.ta === +(tiro.pa * m.quadro.ma * (1 + DIR.bonusSostegno(20) / 100)).toFixed(2), "i sostegni fissati nelle quote sono quelli usati nel verdetto");
  const vince = tiro.vince;
  const atteso = (lato) => vince == null ? 20 : vince === lato ? Math.floor(20 * Math.round(m.stime.quote[lato] * 100) / 100) : 0;
  ok(aEsito.ultimaPuntata.incasso === atteso("a") && bEsito.ultimaPuntata.incasso === atteso("d") &&
    saldoStanze(A) === 80 + atteso("a") && saldoStanze(Bb) === 80 + atteso("d"), "liquidazione atomica di vincita, perdita o pareggio sul saldo condiviso");
  ok((await punta(C, "a"))[0] === 409, "puntata rifiutata a scontro iniziato");

  oraMercato = DIR.inizio(slotMercato + DIR.PASSO_LIVE - 1) + 500;
  U = { ...U, id: "S03E002", mappa: { FRA: "FRA", DEU: "DEU" }, diretta: { ...quadroLive(0.01), fino: slotMercato }, at: new Date(oraMercato).toISOString() };
  for (let i = 0; i < 3; i++) {
    const [statoTurno, turnoLive] = await api("diretta/turno");
    ok(statoTurno === 200, "recupera gli slot senza spettatori");
    if (turnoLive.completo) break;
  }
  const [, altro] = await api("diretta?id=" + D);
  ok(altro.mercato.stime.quote.a === null && altro.mercato.stime.quote.d === 1,
    "nessuna puntata impossibile o utile garantito sulla vittoria certa");
  const idSecondo = altro.mercato.id;
  await punta(D, "d", idSecondo);
  ok(saldoStanze(D) === 80, "posta addebitata al secondo scontro");
  U.diretta.classica.potenze = potenze(1);
  oraMercato = altro.mercato.quadro.at + 500;
  await api("diretta/turno");
  const [, restituita] = await api("diretta?id=" + D);
  ok(saldoStanze(D) === 100 && restituita.ultimaPuntata.stato === "rimborsata" &&
    restituita.ultimaPuntata.incasso === 20, "quadro diverso al verdetto: rimborso integrale");
} finally {
  Date.now = oraReale;
}

const slotPressione = slotMercato + DIR.PASSO_LIVE * 4;
let oraPressione = DIR.inizio(slotPressione - DIR.PASSO_LIVE + 1) + 500;
Date.now = () => oraPressione;
try {
  const paesi = ["FRA", "DEU", "ITA", "ESP", "GBR", "PRT"];
  const mappa = Object.fromEntries(paesi.map((o) => [o, o]));
  const adj = Object.fromEntries(paesi.map((o) => [o, paesi.filter((x) => x !== o)]));
  const potenze = Object.fromEntries(paesi.map((o) => [o, { n: o, f: o, ma: 1, md: 1, stab: 80 }]));
  U = { ...U, id: "S04E001", stagione: 4, at: new Date(oraPressione).toISOString(), mappa,
    diretta: { adj, classica: { passo: DIR.PASSO_LIVE, stagione: "S04", potenze, patti: [] } } };
  sql.exec("DELETE FROM diretta; UPDATE giocatori SET punti = 100");
  const [, live] = await api("diretta?id=" + A);
  const [, v] = await api("diretta/fronti");
  const { sa, sd, ...quadroPrecedente } = live.prossimo;
  const quotePrecedenti = { quote: { a: 2, d: 2 } };
  sql.prepare("INSERT INTO live_mercati (id, k, chiude, quadro, quota_a, quota_d) VALUES (?, ?, ?, ?, 200, 200)")
    .run(quadroPrecedente.id, quadroPrecedente.k, quadroPrecedente.at, JSON.stringify({ quadro: quadroPrecedente, stime: quotePrecedenti }));
  const [, legacy] = await api("diretta?id=" + D);
  const [statoAiutoLegacy] = await api("diretta/sostegno-classico", { id: D, k: quadroPrecedente.k,
    turno: U.id, fronte: quadroPrecedente.chiave, lato: "a" });
  ok(legacy.mercato.aperto && !legacy.prossimo.sostegniAperti && legacy.mercato.stime.quote.a === 2 &&
    statoAiutoLegacy === 409 && saldoStanze(D) === 100, "una quota già aperta prima dell’aggiornamento resta fissata e chiude i sostegni");
  const { a, d } = live.prossimo.fronte;
  const candidati = v.fronti.filter((f) => ![a, d].includes(f.a) && ![a, d].includes(f.d));
  const [incidente, negoziati] = candidati;
  const azione = (id, tipo, vista, f) => api("diretta/fronti", { id, tipo, k: vista.k, turno: vista.turno,
    versione: vista.versione, fronte: f.chiave, prima: f.attuale, dopo: f[tipo] });
  ok(v.k === live.prossimo.k + DIR.PASSO_LIVE && v.scade === live.prossimo.at && incidente.incidente > incidente.attuale &&
    negoziati.negoziati < negoziati.attuale && Math.abs(v.fronti.reduce((n, f) => n + f.attuale, 0) - 1) < 1e-9,
    "le pressioni mostrano probabilità e orario del sorteggio seguente prima dell’addebito");
  const tentativi = await Promise.all([azione(A, "incidente", v, incidente), azione(A, "incidente", v, incidente)]);
  ok(tentativi.every(([st]) => st === 200) && saldoStanze(A) === 80, "incidente concorrente addebitato una sola volta");
  ok((await azione(C, "negoziati", v, negoziati))[0] === 409 && saldoStanze(C) === 100, "stima obsoleta respinta senza addebito");
  const [, v2] = await api("diretta/fronti");
  const f2 = v2.fronti.find((f) => f.chiave === negoziati.chiave);
  const i2 = v2.fronti.find((f) => f.chiave === incidente.chiave);
  ok(Math.abs(i2.attuale - incidente.incidente) < 1e-12 && (await azione(C, "negoziati", v2, f2))[0] === 200 && saldoStanze(C) === 80,
    "il peso aggiornato corrisponde all’anteprima, negoziati accettati con la nuova stima");
  const avanza = async () => {
    await api("diretta/turno");
    await api("diretta/turno");
  };
  oraPressione = live.prossimo.at + 500;
  await avanza();
  const [, controllo] = await api("diretta?id=" + A);
  ok(controllo.scontri.find((x) => x.k === live.prossimo.k)?.f.k === live.prossimo.fronte.k &&
    controllo.miePressioni[0].stato === "attesa", "le pressioni lasciano invariata la battaglia già annunciata");
  // Un patto blocca il fronte dei negoziati prima del sorteggio finanziato.
  U.diretta.classica.patti = [f2.chiave];
  const [, conPatto] = await api("diretta?id=" + A);
  const prevista = conPatto.prossimo;
  oraPressione = v.at + 500;
  await avanza();
  const [, dopo] = await api("diretta?id=" + A);
  const [, rimborso] = await api("diretta?id=" + C);
  ok(dopo.scontri.find((x) => x.k === prevista.k)?.f.k === prevista.fronte.k &&
    dopo.miePressioni[0].stato === "applicato" && saldoStanze(A) === 80,
    "la stessa scelta ponderata compare in anteprima e al verdetto");
  ok(rimborso.miePressioni[0].stato === "rimborsato" && saldoStanze(C) === 100,
    "fronte dei negoziati bloccato prima del sorteggio, rimborso una sola volta");
} finally {
  Date.now = oraReale;
}

console.log(errori ? `\n${errori} prove non riuscite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
