// Test della registrazione episodi: gioca N episodi in una cartella temporanea e verifica che
// stato iniziale + differenze di ogni passo = stato salvato (quello da cui parte l'episodio dopo).
// Uso: node test-episodio.js [episodi=40]
const fs = require("fs"), path = require("path"), os = require("os"), zlib = require("zlib");
const { execFileSync } = require("child_process");
const P = require("../server/patch");
const N = +(process.argv[2] || 40);
const dati = fs.mkdtempSync(path.join(os.tmpdir(), "alea-mundi-ep-"));
const J = JSON.stringify;
let errori = 0, peso = 0, pesoZ = 0, stagioni = 0;
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const out = execFileSync(process.execPath, [path.join(__dirname, "..", "server", "episodio.js"), "--dati", dati], { encoding: "utf8" }).trim();
  const ult = JSON.parse(fs.readFileSync(path.join(dati, "ultimo.json"), "utf8"));
  const buf = fs.readFileSync(path.join(dati, ult.file));
  peso += buf.length; pesoZ += zlib.brotliCompressSync(buf).length;
  const ep = JSON.parse(buf);
  const st = P.clone(ep.inizio);
  for (const p of ep.passi) P.apply(st, p.patch);
  const salvato = JSON.parse(fs.readFileSync(path.join(dati, "stato.json"), "utf8")).state;
  const ok = J(st) === J(salvato);
  if (!ok) {
    errori++;
    // diagnosi: quali parti dello stato differiscono, e se è solo l ordine delle chiavi
    const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
    for (const k of new Set([...Object.keys(st), ...Object.keys(salvato)])) if (J(st[k]) !== J(salvato[k])) console.log("  diverso:", k, J(canon(st[k])) === J(canon(salvato[k])) ? "(solo ordine delle chiavi)" : "(contenuto)");
  }
  if (ep.fine) stagioni++;
  if (i < 3 || !ok || ep.fine || i === N - 1) console.log((ok ? "ok  " : "ERRORE ") + out + " · prossimo " + ult.prossimo);
}
console.log(`\n${N} episodi in ${((Date.now() - t0) / 1000).toFixed(1)} s · stagioni finite ${stagioni} · errori ${errori}`);
console.log(`peso medio episodio ${(peso / N / 1024).toFixed(0)} KB, compresso dal server ${(pesoZ / N / 1024).toFixed(0)} KB`);
if (fs.existsSync(path.join(dati, "albo.json"))) console.log("albo:", fs.readFileSync(path.join(dati, "albo.json"), "utf8").slice(0, 300));
fs.rmSync(dati, { recursive: true, force: true });
process.exit(errori ? 1 : 0);
