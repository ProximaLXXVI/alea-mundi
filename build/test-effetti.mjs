// Effetti immediati nella diretta (Andrea 23/11, punto 5): un missile a segno indebolisce subito il paese colpito negli
// scontri veloci, una coalizione appena nata dà un dado ai suoi membri. Il motore li registra al turno dopo.
// Uso: node build/test-effetti.mjs [cartella dati=dati]
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { onRequest } from "../functions/api/[[path]].js";
import DIR from "../server/diretta.js";

const DATI = process.argv[2] || "dati";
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
const DB = { prepare: (q) => stmt(q), batch: async (l) => { for (const s of l) await s.run(); } };
const U = JSON.parse(fs.readFileSync(`${DATI}/ultimo.json`, "utf8"));
U.stagioneFinita = false;
let ora = Math.floor(Date.now() / DIR.SLOT) * DIR.SLOT + 500;
U.at = new Date(ora - 60e3).toISOString();
Date.now = () => ora;
// un solo fronte: così ogni scontro è su quello
const f = U.diretta.fronti[0];
U.diretta.fronti = [f];
const ASSETS = { fetch: async (r) => (new URL(r.url).pathname === "/dati/ultimo.json" ? new Response(JSON.stringify(U)) : new Response("", { status: 404 })) };
async function api(path, body) {
  const request = new Request("https://aleamundi.test/api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
  const r = await onRequest({ request, env: { DB, ASSETS }, params: { path: path.split("?")[0].split("/") } });
  return r.json();
}
let errori = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "NO   ") + m); if (!c) errori++; };

await api("lanci"); await api("proposte"); // tabelle
// missile a segno sul difensore del fronte, arrivato 10 secondi fa
const terrD = f.coppie[0][1];
sql.prepare("INSERT INTO lanci_live (id, tipo, da, a, bersaglio, stagione, capo, parte, arriva, stato, costo, base, scudoFino, att, dif, premio, inflR, inflC) VALUES ('x','missile',?,?,?,1,'',?,?,'colpito',40,20,0,0,0,0,0,0)").run(f.coppie[0][0], terrD, terrD, ora - 190e3, ora - 10e3);
// coalizione appena nata tra l'attaccante e un altro impero
sql.prepare("INSERT INTO proposte (id, chiave, tipo, da, invitati, costo, stato, ep, creato) VALUES ('y','prova-effetti-1','coalizione',?,?,60,'partita',?,?)").run(f.a, JSON.stringify([{ o: "ZZZ", stato: "si" }]), U.id, new Date(ora - 120e3).toISOString());
const r = await api("diretta");
const s = r.scontri.at(-1);
ok(s && s.eff && s.eff.mD === 0.8, `il difensore colpito dal missile combatte a ×0,8 subito (${JSON.stringify(s && s.eff)})`);
ok(s && s.eff && s.eff.aA === 1 && s.tiro.extra.A.length >= 1, "la coalizione appena nata dà un dado in più all'attaccante");
ok(s && s.tiro.td === +(s.tiro.pd * f.md * 0.8).toFixed(2), "punteggio del difensore calcolato con il moltiplicatore ridotto");
console.log(errori ? `\n${errori} prove fallite` : "\ntutto ok");
process.exit(errori ? 1 : 0);
