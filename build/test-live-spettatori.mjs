// Prova delle azioni degli spettatori del 01/12 (Andrea): sostegno a un paese con importo a scelta, guerra forzata con
// 5 round di attesa, scommesse che rafforzano il paese. D1 finto su SQLite di Node, ultimo.json vero dal ramo dati.
// Uso: node build/test-live-spettatori.mjs <cartella del ramo dati>
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/[[path]].js";
import INT from "../server/interventi.js";
import DIR from "../server/diretta.js";
import { caricaMotore } from "../server/motore.js";

const cartella = process.argv[2];
if (!cartella) { console.log("Uso: node build/test-live-spettatori.mjs <cartella del ramo dati>"); process.exit(2); }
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
const DB = { prepare: (q) => stmt(q), batch: async (l) => { const out = []; for (const s of l) out.push(await s.run()); return out; } };
const U = JSON.parse(fs.readFileSync(path.join(cartella, "ultimo.json"), "utf8"));
U.at = new Date(Date.now() - 10 * 60e3).toISOString();
U.prossimo = new Date(Date.now() + 20 * 60e3).toISOString();
U.stagioneFinita = false;
const ASSETS = { fetch: async (r) => new URL(r.url).pathname === "/dati/ultimo.json" ? Response.json(U) : new Response("", { status: 404 }) };
const env = { DB, ASSETS, GH_TOKEN: "finto" };
let ip = 0;
async function api(percorso, body) {
  const url = "https://aleamundi.test/api/" + percorso;
  const h = { "content-type": "application/json", "CF-Connecting-IP": "10.0.1." + (++ip % 250) };
  const request = new Request(url, body ? { method: "POST", headers: h, body: JSON.stringify(body) } : { headers: h });
  const r = await onRequest({ request, env, params: { path: percorso.split("?")[0].split("/") } });
  return [r.status, await r.json()];
}
let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };
const rid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

// ---------- scaglioni nascosti ----------
ok(INT.bonusSostegno(9) === 0 && INT.bonusSostegno(10) === 0.02 && INT.bonusSostegno(300) === 0.2 && INT.bonusSostegno(500) === 0.3,
  "10 scaglioni del sostegno: 10 → +2%, 300 → +20%, 500 → +30%");
ok(INT.bonusScommesse(0) === 0 && INT.bonusScommesse(3000) === 0.15 && INT.bonusScommesse(1e7) <= 0.3, "forza dalle scommesse fino a +30%");

// ---------- sostegno a un paese ----------
const A = rid(), B = rid();
let [s, io] = await api("io?id=" + A);
const iniziali = io.punti;
await api("io?id=" + B);
const paese = Object.keys(U.mappa).find((id) => U.mappa[id] === "USA") || Object.keys(U.mappa)[0];
ok((await api("intervento", { id: A, tipo: "potenziamento", a: paese, monete: 5 }))[0] === 400, "importo sotto il minimo rifiutato");
ok((await api("intervento", { id: A, tipo: "potenziamento", a: paese, monete: 501 }))[0] === 400, "importo sopra il massimo rifiutato");
[s] = await api("intervento", { id: A, tipo: "potenziamento", a: paese, monete: 300 });
[, io] = await api("io?id=" + A);
ok(s === 200 && io.punti === iniziali - 300, `sostegno di 300 monete accettato e addebitato (${iniziali} → ${io.punti})`);
ok((await api("intervento", { id: A, tipo: "guerra", a: paese, b: paese }))[0] === 400, "la guerra non passa dall'intervento generico");

// ---------- scommessa: totali nella coda letta dal turno ----------
const scelto = Object.keys(U.quote)[0];
[s] = await api("scommessa", { id: B, o: scelto, posta: 200 });
const [, coda] = await api("coda");
const [httpScommesse, pubbliche] = await api("scommesse");
ok(httpScommesse === 200 && pubbliche.stagione === U.stagione && pubbliche.paesi[0]?.o === scelto && pubbliche.paesi[0]?.p === 200,
  "la classifica pubblica mostra il totale della stagione senza dati dei profili");
const mio = coda.coda.find((x) => x.tipo === "potenziamento");
ok(s === 200 && coda.scommesse?.[scelto] === 200, `totale scommesso su ${scelto} nella coda del turno`);
ok(mio?.monete === 300 && mio.a === paese, "importo del sostegno trasmesso al motore");

// ---------- guerra forzata ----------
const mondo = { mappa: U.mappa, adj: U.diretta.adj, cap: U.diretta.cap, classica: U.diretta.classica };
const potenze = Object.keys(U.diretta.classica.potenze);
let x = null, vista = null;
for (const o of potenze) {
  const [st, v] = await api("diretta/guerra?o=" + o);
  if (st === 200 && v.vicini?.length) { x = o; vista = v; break; }
}
ok(!!x && vista.costo === 100 && vista.bloccato === 0, `vicini per la guerra forzata di ${x}: ${vista?.vicini.length}`);
const { o: y, ta: partenza, td: arrivo } = vista.vicini[0];
[, io] = await api("io?id=" + B);
const primaGuerra = io.punti;
const [partenzaErrata] = await api("diretta/guerra", { id: B, o: x, q: y, ta: arrivo });
ok(partenzaErrata === 409, "la partenza deve appartenere alla potenza e confinare con il bersaglio");
let [sg, guerra] = await api("diretta/guerra", { id: B, o: x, q: y, ta: partenza });
[, io] = await api("io?id=" + B);
ok(sg === 200 && guerra.ok && Number.isInteger(guerra.k) && io.punti === primaGuerra - 100, `guerra ${x} contro ${y}: scontro al k ${guerra.k}, 100 monete`);
const [s2, di] = await api("diretta/guerra", { id: B, o: x, q: y });
ok(s2 === 409 && di.errore === "attesa" && di.round === 5, "di nuovo sugli stessi paesi: 5 round di attesa");
const [, dopo] = await api("diretta/guerra?o=" + y);
ok(dopo.bloccato === 5, "anche l'altro paese è in attesa");
U.round += 5;
const [, libero] = await api("diretta/guerra?o=" + x);
ok(libero.bloccato === 0, "dopo 5 round si può forzare di nuovo");
U.round -= 5;
const [, codaGuerra] = await api("coda");
const g = codaGuerra.coda.find((z) => z.tipo === "guerra");
ok(g?.a === partenza && g?.b === arrivo, "la guerra arriva al motore con i due territori di confine");
// sorteggio: nello scontro della guerra si affrontano i due paesi, anche se hanno un patto
const coppia = DIR.coppiaClassica(x, y);
const mondoPatto = { ...mondo, classica: { ...mondo.classica, patti: [...(mondo.classica.patti || []), coppia] } };
const forzato = DIR.anteprimaClassica({ turno: U.id, k: guerra.k, mondo: mondoPatto, effetti: { forzati: [{ a: x, d: y, ta: partenza, td: arrivo }], guerre: [coppia], ostilita: { [coppia]: 100 } } });
ok(forzato && DIR.coppiaClassica(forzato.fronte.a, forzato.fronte.d) === coppia, `sorteggio forzato: ${forzato?.fronte.na} contro ${forzato?.fronte.nd}`);
ok(forzato?.fronte.ta === partenza && forzato?.fronte.td === arrivo, "il sorteggio usa il confine confermato nella scheda");
const normale = DIR.anteprimaClassica({ turno: U.id, k: guerra.k, mondo: mondoPatto, effetti: {} });
ok(!normale || DIR.coppiaClassica(normale.fronte.a, normale.fronte.d) !== coppia, "senza guerra forzata il patto tiene fuori la coppia");

// ---------- motore: sostegno, guerra che non si ferma, scommesse ----------
const G = caricaMotore();
G.newGame("storia");
const [ta, td] = Object.entries(G.adj).flatMap(([a, vv]) => vv.map((b) => [a, b])).find(([a, b]) => G.state.owner[a] !== G.state.owner[b]);
const ox = G.state.owner[ta], oy = G.state.owner[td];
const forzaPrima = G.multiplier(ox);
const esito = INT.applica(G, [{ n: 1, tipo: "potenziamento", a: ta, monete: 300 }, { n: 2, tipo: "guerra", a: ta, b: td }]);
ok(esito.eseguiti.includes(1) && Math.abs(G.multiplier(ox) - forzaPrima * 1.2) <= 0.011, `sostegno di 300 monete: forza ×${forzaPrima.toFixed(2)} → ×${G.multiplier(ox).toFixed(2)}`);
ok(esito.eseguiti.includes(2) && G.atWar(ox, oy) && G.rel(ox, oy).forzata === G.state.round + 4, "guerra forzata dichiarata, protetta per 5 round");
G.setRel(ox, oy, { t: "peace", until: G.state.round + 10 });
ok(G.atWar(ox, oy), "pace rifiutata mentre la guerra forzata dura");
G.state.round += 5;
G.setRel(ox, oy, { t: "peace", until: G.state.round + 10 });
ok(!G.atWar(ox, oy), "dopo 5 round la guerra si può chiudere");
const prima = G.multiplier(oy);
INT.applicaScommesse(G, { [oy]: 3000 });
INT.applicaScommesse(G, { [oy]: 3000 });
ok(Math.abs(G.multiplier(oy) - prima * 1.15) <= 0.011, `scommesse: +15% con 3000 monete, rinnovato senza sommarsi (×${prima} → ×${G.multiplier(oy)})`);
console.log(errori ? `\n${errori} prove non riuscite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
