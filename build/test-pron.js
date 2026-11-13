// Prova dei pronostici su due episodi di fila: sceglie a fine episodio, poi (dopo che è stato ricostruito il sito con
// l'episodio successivo) guarda il nuovo e legge l'esito. Serve web-serve acceso.
// Uso: node build/test-pron.js scegli|esito [profilo] [porta=8378] [larghezza=1600]
const path = require("path"), puppeteer = require("puppeteer-core");
const FASE = process.argv[2], PROF = process.argv[3], PORT = process.argv[4] || 8378, Wd = +(process.argv[5] || 1600);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", userDataDir: PROF });
  const p = await b.newPage(); await p.setViewport({ width: Wd, height: Wd < 700 ? 844 : 900, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.click("#bWatch"); await wait(800); await p.click("#bSkip");
  await p.waitForFunction(() => !document.querySelector("#summary").classList.contains("hidden"), { timeout: 60000 }); await wait(500);
  if (FASE === "scegli") { await p.click("#pronOpt button"); await wait(200); }
  console.log(await p.evaluate(() => ({ episodio: document.querySelector("#sumK").textContent, esito: document.querySelector("#pronEsito").classList.contains("hidden") ? "—" : document.querySelector("#pronEsito").textContent, punti: document.querySelector("#pronPunti").textContent })));
  await p.screenshot({ path: path.join(__dirname, "shots", `pron-${FASE}-${Wd}.png`) });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
