// Scommesse sulla stagione contro l'API locale (wrangler pages dev su dist): puntata, controlli, poi fine stagione simulata
// riscrivendo dist/dati/ultimo.json (vincitore = impero scelto) e pagamento. Alla fine ultimo.json torna com'era.
// Uso: node build/test-scommesse.js [indirizzo=http://localhost:8792]
const fs = require("fs"), path = require("path");
const BASE = process.argv[2] || "http://localhost:8792", ULT = path.join(__dirname, "..", "dist", "dati", "ultimo.json");
const rid = () => [...require("crypto").randomBytes(16)].map((b) => b.toString(16).padStart(2, "0")).join("");
const get = async (p) => (await fetch(BASE + "/api/" + p)).json();
const post = async (p, b) => (await fetch(BASE + "/api/" + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json();
(async () => {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + "/api/classifica"); break; } catch (e) { await new Promise((r) => setTimeout(r, 2000)); } }
  const orig = fs.readFileSync(ULT, "utf8"), u = JSON.parse(orig);
  const [o1, o2] = Object.keys(u.quote);
  try {
    const A = rid(), B = rid();
    console.log("A:", (await get("io?id=" + A)).punti, "punti · B:", (await get("io?id=" + B)).punti, "punti");
    console.log("posta troppo alta:", JSON.stringify(await post("scommessa", { id: A, o: o1, posta: 5000 })));
    console.log("impero inventato:", JSON.stringify(await post("scommessa", { id: A, o: "XXX", posta: 10 })));
    console.log("punti insufficienti:", JSON.stringify(await post("scommessa", { id: A, o: o1, posta: 30 })));
    console.log("A punta 20 su", o1, JSON.stringify(await post("scommessa", { id: A, o: o1, posta: 20 })));
    console.log("A di nuovo:", JSON.stringify(await post("scommessa", { id: A, o: o2, posta: 10 })));
    console.log("B punta 10 su", o2, JSON.stringify(await post("scommessa", { id: B, o: o2, posta: 10 })));
    console.log("io A:", JSON.stringify((await get("io?id=" + A)).scommessa));
    // fine stagione: vince o1
    fs.writeFileSync(ULT, JSON.stringify({ ...u, stagioneFinita: true, quote: null, vincitore: { o: o1, f: u.quote[o1].f, nome: u.quote[o1].n } }));
    console.log("scommessa a stagione finita:", JSON.stringify(await post("scommessa", { id: B, o: o1, posta: 10 })));
    const ia = await get("io?id=" + A), ib = await get("io?id=" + B);
    console.log("A dopo:", ia.punti, JSON.stringify(ia.scommessaEsito));
    console.log("B dopo:", ib.punti, JSON.stringify(ib.scommessaEsito));
    console.log("A ancora (niente doppio pagamento):", (await get("io?id=" + A)).punti);
  } finally { fs.writeFileSync(ULT, orig); }
})();
