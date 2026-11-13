// Giro completo spettatori ↔ episodio, in locale: pronostico e intervento sull'API (wrangler pages dev), il server
// gioca l'episodio leggendo la coda, si ricostruisce il sito, poi l'API valuta il pronostico e segna l'intervento.
// Uso: node build/test-ciclo.js <cartella dati> [indirizzo=http://localhost:8791]
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const DATI = process.argv[2], BASE = process.argv[3] || "http://localhost:8791", ROOT = path.join(__dirname, "..");
const rid = () => [...require("crypto").randomBytes(16)].map((b) => b.toString(16).padStart(2, "0")).join("");
const get = async (p) => (await fetch(BASE + "/api/" + p)).json();
const post = async (p, b) => (await fetch(BASE + "/api/" + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json();
(async () => {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + "/api/classifica"); break; } catch (e) { await new Promise((r) => setTimeout(r, 2000)); } }
  const id = rid();
  const io0 = await get("io?id=" + id);
  const u0 = JSON.parse(fs.readFileSync(path.join(DATI, "ultimo.json"), "utf8"));
  const ep0 = JSON.parse(fs.readFileSync(path.join(DATI, u0.file), "utf8"));
  // pronostico: l'impero più grande; intervento: sabotaggio della prima tratta attiva
  const st = ep0.inizio; // basta un id di impero esistente
  const big = ep0.classifica.vittorie[0] || ep0.classifica.popolazione[0];
  console.log("spettatore", io0.nome, io0.punti, "punti · episodio", io0.ep);
  console.log("pronostico:", JSON.stringify(await post("pronostico", { id, o: big.o, n: big.nome })), big.nome);
  const stato = JSON.parse(fs.readFileSync(path.join(DATI, "stato.json"), "utf8")).state;
  const t = stato.eco.r.find((x) => stato.owner[x.a] !== stato.owner[x.b]);
  console.log("intervento:", JSON.stringify(await post("intervento", { id, tipo: "sabotaggio", a: String(t.id) })));
  console.log("coda:", JSON.stringify(await get("coda")));
  const out = execFileSync(process.execPath, [path.join(ROOT, "server", "episodio.js"), "--dati", DATI, "--solo-ultimo", "--interventi"], { encoding: "utf8", env: { ...process.env, ALEA_SITO: BASE } });
  console.log(out.trim());
  execFileSync(process.execPath, [path.join(ROOT, "build", "web-build.js"), "--dati", DATI], { encoding: "utf8" });
  const io1 = await get("io?id=" + id);
  console.log("dopo l'episodio:", JSON.stringify({ punti: io1.punti, esito: io1.esito, interventi: io1.interventi }));
  console.log("coda dopo:", JSON.stringify(await get("coda")));
  void st;
})();
