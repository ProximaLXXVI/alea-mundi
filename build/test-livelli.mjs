// Prova di esperienza e livelli (Andrea 25/11): soglie e sblocchi, carte nuove del Risiko (ponte aereo, blocco navale,
// insurrezione), carte bloccate dal livello nel motore e nelle stanze, XP dai trigger (ritorno giornaliero, pronostico,
// puntate, sostegni, turni e fine partita del Risiko), tetto giornaliero e recupero dello storico.
// D1 finto sopra node:sqlite come build/test-api-locale.mjs. Uso: node build/test-livelli.mjs
import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const LIV = require("../web/js/livelli.js");
const POT = require("../web/js/potenza-motore.js");

let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };

// ---------- regole ----------
ok(LIV.livello(0) === 0 && LIV.livello(49) === 0 && LIV.livello(50) === 1 && LIV.livello(100) === 2 && LIV.livello(900) === 5 &&
  LIV.livello(6199) === 9 && LIV.livello(6200) === 10 && LIV.livello(8000) === 11 && LIV.livello(10000) === 12, "soglie dei livelli 0–12");
ok(Array.from({ length: 13 }, (_, l) => LIV.carte(l).length === 8 + 2 * l).every(Boolean) && !LIV.carte(12).includes("insurrezione"), "otto carte base e due carte per livello");
ok(LIV.carte(12).every((c) => POT.CARTE[c]) && Object.keys(POT.CARTE).every((c) => LIV.carte(12).includes(c)), "ogni carta del motore ha il suo livello");
const st = LIV.stato(1000);
ok(st.livello === 5 && st.da === 900 && st.a === 1500 && st.manca === 500 && !st.cornice && LIV.stato(4600).cornice && LIV.stato(3300).bandiere[0] === 5,
  "stato del profilo: livello, soglie, cornice e bandiera");

// ---------- motore: carte nuove e carte bloccate ----------
// mondo a catena A0-A1-...-A7; A3-A4 collegati solo via mare
const ids = Array.from({ length: 8 }, (_, i) => "A" + i);
const adj = Object.fromEntries(ids.map((id, i) => [id, [ids[i - 1], ids[i + 1]].filter(Boolean)]));
const terra = Object.fromEntries(ids.map((id) => [id, adj[id].filter((x) => !((id === "A3" && x === "A4") || (id === "A4" && x === "A3")))]));
const mondo = { ids, adj, terra, meta: Object.fromEntries(ids.map((id) => [id, { pop: 1e6, sub: "Z" }])) };
function partita(carte) {
  const s = POT.nuova(mondo, [{ nome: "Io", casa: "A0" }, { nome: "Lei", casa: "A7" }], { seed: 7 });
  s.v = 1;
  Object.assign(s.opz, { energiaIniz: 2, energiaTurno: 2, energiaMax: 12 });
  Object.assign(s.own, { A0: 0, A1: 0, A2: 0, A3: 0, A4: 1, A5: 1, A6: 1, A7: 1 });
  Object.assign(s.tr, { A0: 12, A1: 1, A2: 1, A3: 10, A4: 2, A5: 1, A6: 5, A7: 6 });
  s.pl[0].energia = 12; s.pl[1].energia = 0;
  for (const p of s.pl) { delete p.carte; delete p.ricariche; }
  if (carte) s.pl[0].carte = carte;
  return s;
}
const nulla = { metti: {}, ordini: [], carte: [] };
let s = partita(["rinforzi", "scudo"]);
let v = POT.valida(s, mondo, 0, { ...nulla, carte: [{ c: "kamikaze", t: "A4" }, { c: "rinforzi", t: "A0" }] });
ok(v.carte.length === 1 && v.carte[0].c === "rinforzi", "livello 1: il kamikaze è bloccato, i rinforzi passano");
v = POT.valida(s, mondo, 0, { ...nulla, ordini: [{ da: "A0", a: "A2", n: 4, para: true }] });
ok(!v.ordini.length, "livello 1: niente paracadutisti");
s = partita(); // senza elenco (bot, partite vecchie): tutte le carte
v = POT.valida(s, mondo, 0, { ...nulla, carte: [{ c: "kamikaze", t: "A4" }] });
ok(v.carte.length === 1, "senza elenco di carte tutto è permesso");

// ponte aereo: da A0 ad A3 (non confinanti), massimo 10 truppe, prima degli attacchi
s = partita(["ponte"]);
v = POT.valida(s, mondo, 0, { ...nulla, ordini: [{ da: "A0", a: "A3", n: 15, ponte: true }] });
ok(v.ordini.length === 1 && v.ordini[0].n === 10 && v.carte[0].c === "ponte" && v.energia === 9, "ponte aereo: 10 truppe al massimo, 3 di energia");
ok(!POT.valida(partita(["rinforzi"]), mondo, 0, { ...nulla, ordini: [{ da: "A0", a: "A3", n: 5, ponte: true }] }).ordini.length, "vecchio salvataggio: ponte aereo bloccato se assente dall’elenco salvato");
ok(!POT.valida(s, mondo, 0, { ...nulla, ordini: [{ da: "A0", a: "A5", n: 5, ponte: true }] }).ordini.length, "ponte aereo solo verso un proprio territorio");
let ev = POT.turno(s, mondo, [{ ...nulla, ordini: [{ da: "A0", a: "A3", n: 8, ponte: true }] }, nulla]);
ok(s.tr.A0 === 4 && ev.some((e) => e.k === "sposta" && e.ponte && e.n === 8), "ponte aereo eseguito: A0 12 → 4, truppe arrivate ad A3");

// blocco navale: l'attacco via mare A3 → A4 rimbalza; quello via terra no
s = partita(); s.pl[1].energia = 12;
ev = POT.turno(s, mondo, [{ ...nulla, ordini: [{ da: "A3", a: "A4", n: 9 }] }, { ...nulla, carte: [{ c: "blocco", t: "A4" }] }]);
ok(ev.some((e) => e.k === "blocco" && e.a === "A4") && s.own.A4 === 1 && s.tr.A3 >= 10, "blocco navale: attacco via mare respinto e truppe rientrate");
ok(!POT.valida(partita(), mondo, 0, { ...nulla, carte: [{ c: "blocco", t: "A1" }] }).carte.length, "blocco navale solo su territori con collegamenti via mare");
s = partita(); s.pl[1].energia = 12;
s.own.A3 = 1; s.tr.A3 = 1; s.tr.A2 = 10;
ev = POT.turno(s, mondo, [{ ...nulla, ordini: [{ da: "A2", a: "A3", n: 9 }] }, { ...nulla, carte: [{ c: "blocco", t: "A3" }] }]);
ok(ev.some((e) => e.k === "carta" && e.c === "blocco") && !ev.some((e) => e.k === "blocco") && ev.some((e) => e.k === "attacco" && e.a === "A3"), "blocco navale: gli attacchi via terra passano");

// insurrezione: A4 (2 truppe) passa a me; con 3 truppe no
s = partita();
ev = POT.turno(s, mondo, [{ ...nulla, carte: [{ c: "insurrezione", t: "A4" }] }, nulla]);
ok(s.own.A4 === 0 && ev.some((e) => e.k === "carta" && e.c === "insurrezione" && e.preso), "insurrezione: territorio debole conquistato");
s = partita(); s.tr.A4 = 3;
ok(!POT.valida(s, mondo, 0, { ...nulla, carte: [{ c: "insurrezione", t: "A4" }] }).carte.length, "insurrezione solo su territori con 1-2 truppe");
s = partita(); s.pl[1].energia = 12;
ev = POT.turno(s, mondo, [{ ...nulla, carte: [{ c: "insurrezione", t: "A4" }] }, { ...nulla, carte: [{ c: "scudo", t: "A4" }] }]);
ok(s.own.A4 === 1 && ev.some((e) => e.c === "insurrezione" && !e.preso), "insurrezione fermata dallo scudo");
s = partita(); s.own.A5 = 0; s.own.A6 = 0; s.own.A7 = 0; // A4 ultimo territorio di Lei
ev = POT.turno(s, mondo, [{ ...nulla, carte: [{ c: "insurrezione", t: "A4" }] }, nulla]);
ok(s.pl[1].fuori && ev.some((e) => e.k === "eliminato" && e.p === 1), "insurrezione sull'ultimo territorio elimina la potenza");

// ---------- API con D1 finto ----------
const sql = new DatabaseSync(":memory:");
function stmt(q, args = []) {
  const norm = (x) => (x === undefined ? null : typeof x === "boolean" ? Number(x) : x);
  return {
    bind: (...a) => stmt(q, a.map(norm)),
    first: async () => sql.prepare(q).get(...args) || null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    run: async () => { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  };
}
const DB = { prepare: (q) => stmt(q), batch: async (l) => { const out = []; for (const x of l) out.push(await x.run()); return out; } };
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

// archivio "vecchio": giocatori con storico, creato prima delle colonne nuove
const VECCHIO = rid(), RISIKO = rid(), NIENTE = rid();
sql.exec(`CREATE TABLE giocatori (id TEXT PRIMARY KEY, punti INTEGER NOT NULL, giuste INTEGER NOT NULL DEFAULT 0, serie INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL, ip TEXT);
  CREATE TABLE pronostici (id TEXT NOT NULL, ep TEXT NOT NULL, o TEXT NOT NULL, n TEXT NOT NULL, esito INTEGER, PRIMARY KEY (id, ep));
  CREATE TABLE live_puntate (mercato TEXT NOT NULL, id TEXT NOT NULL, lato TEXT NOT NULL, posta INTEGER NOT NULL, quota INTEGER NOT NULL,
    stato TEXT NOT NULL DEFAULT 'attesa', incasso INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (mercato, id));
  CREATE TABLE pot_ordini (codice TEXT NOT NULL, turno INTEGER NOT NULL, id TEXT NOT NULL, posto INTEGER NOT NULL, piano TEXT NOT NULL,
    budget INTEGER NOT NULL, spesa INTEGER NOT NULL, premio INTEGER, PRIMARY KEY (codice, turno, id));`);
const ieri = new Date(Date.now() - 864e5).toISOString();
for (const id of [VECCHIO, RISIKO, NIENTE]) sql.prepare("INSERT INTO giocatori (id, punti, creato) VALUES (?, 1000, ?)").run(id, ieri);
for (let k = 0; k < 4; k++) sql.prepare("INSERT INTO pronostici VALUES (?, ?, 'FRA', 'Francia', ?)").run(VECCHIO, "S1E00" + k, k < 3 ? 100 : 25);
sql.prepare("INSERT INTO live_puntate VALUES ('m1', ?, 'a', 50, 180, 'vinta', 90)").run(VECCHIO);
sql.prepare("INSERT INTO live_puntate VALUES ('m2', ?, 'd', 50, 180, 'persa', 0)").run(VECCHIO);
sql.prepare("INSERT INTO pot_ordini VALUES ('C1', 1, ?, 0, '{}', 2, 0, 2)").run(RISIKO);

const U = { id: "S1E010", stagione: 1, round: 10, live: true, at: new Date().toISOString(), prossimo: new Date(Date.now() + 6e5).toISOString(),
  crescita: {}, crescite: {}, mappa: { FRA: "FRA" }, interventi: [], scartati: [], attacchi: [] };
const tavola = { ids, adj, terra, meta: mondo.meta };
const ASSETS = { fetch: async (r) => {
  const p = new URL(r.url).pathname;
  if (p === "/dati/ultimo.json") return Response.json(U);
  if (p === "/js/potenza-mondo.json") return Response.json(tavola);
  return new Response("", { status: 404 });
} };
const env = { DB, ASSETS };
const { onRequest } = await import("../functions/api/[[path]].js");
let ip = 0;
async function api(path, body) {
  const url = "https://aleamundi.test/api/" + path, h = { "content-type": "application/json", "CF-Connecting-IP": "10.1.0." + (++ip % 250) };
  const request = new Request(url, body ? { method: "POST", headers: h, body: JSON.stringify(body) } : { headers: h });
  const r = await onRequest({ request, env, params: { path: path.split("?")[0].split("/") } });
  return [r.status, await r.json()];
}
const xp = (id) => sql.prepare("SELECT xp FROM giocatori WHERE id = ?").get(id).xp;

let [st0, io] = await api("io?id=" + VECCHIO);
const attesoVecchio = 3 * 30 + 10 + 5 + 5 + 15 + 20; // 3 giusti, 1 cresciuto, 2 puntate, 1 vinta, ritorno di oggi
ok(st0 === 200 && io.esperienza && xp(VECCHIO) === attesoVecchio && io.esperienza.livello === 2, `storico recuperato: ${xp(VECCHIO)} XP, livello ${io.esperienza.livello}`);
ok(xp(RISIKO) === LIV.SOGLIE[5], `chi ha già giocato al Risiko parte almeno dal livello 5 (${xp(RISIKO)} XP)`);
ok(xp(NIENTE) === 0, "chi non ha storico parte da zero");
await api("io?id=" + VECCHIO);
ok(xp(VECCHIO) === attesoVecchio, "il ritorno giornaliero conta una volta al giorno");
sql.exec("DELETE FROM regali WHERE k = 'xp_storico'");
await api("io?id=" + NIENTE); // nuova istanza non ricrea lo storico? (pronto in memoria: lo schema non riparte) → si prova la funzione
const XPM = require("../server/esperienza.js");
await XPM.storico(DB);
ok(xp(VECCHIO) === attesoVecchio, "recupero dello storico ripetuto: nessun doppio conteggio");

// pronostico valutato dopo il rilascio: trigger
sql.prepare("INSERT INTO pronostici (id, ep, o, n) VALUES (?, 'S1E020', 'FRA', 'Francia')").run(NIENTE);
sql.prepare("UPDATE pronostici SET esito = 125 WHERE id = ? AND ep = 'S1E020'").run(NIENTE);
ok(xp(NIENTE) === 20 + 30, "pronostico giusto +30 (più il ritorno di oggi)");

// tetto giornaliero
for (let k = 0; k < 30; k++) sql.prepare("INSERT INTO xp_eventi (chiave, id, giorno, xp) VALUES (?, ?, date('now', '+1 hour'), 30)").run("prova:" + k, NIENTE);
ok(xp(NIENTE) === LIV.TETTO_GIORNO, `tetto di ${LIV.TETTO_GIORNO} XP al giorno (${xp(NIENTE)})`);
sql.prepare("INSERT INTO xp_eventi (chiave, id, giorno, xp) VALUES ('domani', ?, date('now', '+1 day'), 30)").run(NIENTE);
ok(xp(NIENTE) === LIV.TETTO_GIORNO + 30, "il giorno dopo si riparte");
const [, ioN] = await api("io?id=" + NIENTE);
ok(ioN.esperienza.oggi === LIV.TETTO_GIORNO && ioN.esperienza.tetto === LIV.TETTO_GIORNO, "il profilo mostra l'XP di oggi e il tetto");

// classifica con livello
const [, cl] = await api("classifica");
ok(cl.classifica.every((r) => Number.isInteger(r.livello)), "classifica con il livello di ciascuno");

// Risiko: stanza Singleplayer di un profilo nuovo (livello 1)
const NUOVO = rid();
await api("io?id=" + NUOVO);
sql.prepare("UPDATE giocatori SET punti = 100 WHERE id = ?").run(NUOVO);
const vuoto = { metti: {}, ordini: [], carte: [] };
let [cs, solo] = await api("potenza/crea", { id: NUOVO, tipo: "solo", modo: "rapida", posti: 2, secondi: 0, nome: "Novizio", casa: "A0", preset: 5 });
ok(cs === 200 && LIV.mazzoValido(solo.partita.pl[0].carte, LIV.carte(0)) && !solo.partita.pl[1].carte, "Singleplayer: mazzo iniziale da otto carte e mazzo del bot privato");
ok(solo.partita.pl[0].preset == null, "bandiera del livello 7 rifiutata al livello 0");
const vicinoBot = Object.keys(solo.partita.own).find((t) => solo.partita.own[t] === 1 && adj[t].some((x) => solo.partita.own[x] === 0));
let [so, risp] = await api("potenza/ordini", { id: NUOVO, codice: solo.codice, turno: 1, piano: { ...vuoto, carte: [{ c: "kamikaze", t: vicinoBot }] } });
ok(so === 409 && risp.errore === "carte", "il server rifiuta una carta non ancora sbloccata");
const prima = xp(NUOVO);
[so, risp] = await api("potenza/ordini", { id: NUOVO, codice: solo.codice, turno: 1, piano: vuoto });
ok(so === 200 && xp(NUOVO) === prima + 3, "turno confermato +3 XP");
// fine partita: si chiude la stanza a mano come farebbe il motore
const fine = JSON.parse(sql.prepare("SELECT partita FROM pot_stanze WHERE codice = ?").get(solo.codice).partita);
fine.fine = { p: 0, perche: "tempo" };
sql.prepare("UPDATE pot_stanze SET fase = 'fine', partita = ? WHERE codice = ?").run(JSON.stringify(fine), solo.codice);
ok(xp(NUOVO) === prima + 3 + 20 + 60, "partita finita +20 e vittoria in Singleplayer +60");

// Multiplayer con "tutte le carte"
const OSPITE = rid();
await api("io?id=" + OSPITE);
let [, stanza] = await api("potenza/crea", { id: NUOVO, tipo: "multi", modo: "classica", posti: 2, secondi: 60, nome: "Capo", casa: "A0", tutte: true });
await api("potenza/entra", { id: OSPITE, codice: stanza.codice, nome: "Ospite", casa: "A7" });
const scelto = LIV.carte(12).slice(-8);
const [rifiutoMazzo] = await api("potenza/mazzo", { id: NUOVO, carte: scelto });
const [salvatoMazzo] = await api("potenza/mazzo", { id: NUOVO, codice: stanza.codice, carte: scelto });
ok(rifiutoMazzo === 400 && salvatoMazzo === 200, "l’API rifiuta carte bloccate al profilo e le accetta nella stanza libera");
let [, mp] = await api("potenza/avvia", { id: NUOVO, codice: stanza.codice });
const [, ospiteVista] = await api(`potenza/${stanza.codice}?id=${OSPITE}`);
ok(mp.tutte && mp.partita.pl[0].carte.join() === scelto.join() && mp.partita.pl[0].obiettivo && !mp.partita.pl[1].carte && !mp.partita.pl[1].obiettivo &&
  ospiteVista.partita.pl[1].obiettivo && !ospiteVista.partita.pl[0].obiettivo, "stanza libera: otto carte scelte, obiettivi e mazzi privati");
const partitaFinita = JSON.parse(sql.prepare("SELECT partita FROM pot_stanze WHERE codice = ?").get(stanza.codice).partita);
partitaFinita.fine = { p: 0, perche: "obiettivo" };
sql.prepare("UPDATE pot_stanze SET fase = 'fine', partita = ? WHERE codice = ?").run(JSON.stringify(partitaFinita), stanza.codice);
const [, finita] = await api(`potenza/${stanza.codice}?id=${OSPITE}`);
ok(finita.partita.pl.every((p) => p.obiettivo) && !finita.partita.pl[0].carte, "a fine partita si vedono tutti gli obiettivi e il proprio mazzo");
[, stanza] = await api("potenza/crea", { id: NUOVO, tipo: "multi", modo: "rapida", posti: 2, secondi: 60, nome: "Capo", casa: "A0" });
const mazzoVeterano = LIV.carte(5).slice(-8);
const [salvatoProfilo] = await api("potenza/mazzo", { id: RISIKO, carte: mazzoVeterano });
const [, mazzoRiletto] = await api(`potenza/mazzo?id=${RISIKO}`);
ok(salvatoProfilo === 200 && mazzoRiletto.carte.join() === mazzoVeterano.join(), "il profilo conserva il mazzo scelto");
await api("potenza/entra", { id: RISIKO, codice: stanza.codice, nome: "Veterano", casa: "A7" });
[, mp] = await api("potenza/avvia", { id: NUOVO, codice: stanza.codice });
const [, matchVeterano] = await api(`potenza/${stanza.codice}?id=${RISIKO}`);
ok(!mp.tutte && LIV.mazzoValido(mp.partita.pl[0].carte, LIV.carte(LIV.livello(xp(NUOVO)))) && !mp.partita.pl[1].carte,
  "stanza per livello: il mazzo libero non aggira gli sblocchi del profilo");
ok(matchVeterano.partita.pl[1].carte.join() === mazzoVeterano.join(), "la partita successiva recupera il mazzo del profilo");

// Live: puntate e sostegni (trigger sulle tabelle di server/mercato-live.js e della diretta)
const MERC = require("../server/mercato-live.js");
await api("diretta"); // crea le tabelle della diretta con i loro trigger
await MERC.schema(DB);
const LIVE = rid();
await api("io?id=" + LIVE);
const x0 = xp(LIVE);
sql.prepare("INSERT INTO live_puntate (mercato, id, lato, posta, quota) VALUES ('mx', ?, 'a', 20, 200)").run(LIVE);
ok(xp(LIVE) === x0 + 5, "puntata fatta +5");
sql.prepare("UPDATE live_puntate SET stato = 'vinta', incasso = 40 WHERE mercato = 'mx' AND id = ?").run(LIVE);
ok(xp(LIVE) === x0 + 20, "puntata vinta +15");
const ins = sql.prepare("INSERT INTO diretta_aiuti (k, id, turno, fronte, lato, costo) VALUES (?, ?, 'S1E010', 'FRA-DEU', ?, 20)");
const n1 = Number(ins.run(900001, LIVE, "a").lastInsertRowid), n2 = Number(ins.run(900002, LIVE, "d").lastInsertRowid);
ok(xp(LIVE) === x0 + 30, "due sostegni +5 ciascuno");
const riga = (k, n) => JSON.stringify({ k, aiuti: [n], tiro: { vince: "a" } });
sql.prepare("INSERT INTO diretta (k, turno, riga, creato) VALUES (?, 'S1E010', ?, 0)").run(900001, riga(900001, n1));
sql.prepare("INSERT INTO diretta (k, turno, riga, creato) VALUES (?, 'S1E010', ?, 0)").run(900002, riga(900002, n2));
ok(xp(LIVE) === x0 + 45, "sostegno dal lato vincitore +15, quello perdente niente");

console.log(errori ? `\n${errori} prove fallite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
