// Prova di "Il tuo paese": sceglie un paese, guarda l'episodio (veloce) e controlla avvisi e riepilogo.
// Serve web-serve acceso. Uso: node build/test-mio.js [paese=ITA] [porta=8378] [larghezza=1600]
const path = require("path"), puppeteer = require("puppeteer-core");
const ISO = process.argv[2] || "ITA", PORT = process.argv[3] || 8378, Wd = +(process.argv[4] || 1600);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: Wd, height: Wd < 700 ? 844 : 900, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.evaluate(() => { document.querySelector("#intro").classList.add("hidden"); document.querySelector("#bMio").click(); });
  await wait(300); await p.select("#mioSel", ISO); await wait(200);
  console.log("stato:", await p.evaluate(() => document.querySelector("#mioStato").textContent));
  await p.screenshot({ path: path.join(__dirname, "shots", `mio-${Wd}-1.png`) });
  await p.click("#mioOk"); await wait(1200);
  console.log("pulsante:", await p.evaluate(() => document.querySelector("#bMio").textContent));
  const avvisi = [];
  p.exposeFunction("avviso", (t) => avvisi.push(t));
  await p.evaluate(() => { const n = document.querySelector("#newsT"); new MutationObserver(() => { if (document.querySelector("#newsK").textContent.includes("★")) window.avviso(n.textContent); }).observe(n, { childList: true, characterData: true, subtree: true }); });
  for (let i = 0; i < 3; i++) await p.evaluate(() => document.querySelector("#bSpeed").click());
  await p.evaluate(() => document.querySelector("#bPlay").click());
  for (let t = 0; t < 900; t++) {
    await wait(200);
    if (await p.evaluate(() => !document.querySelector("#roundCard").classList.contains("hidden"))) await p.evaluate(() => document.querySelector("#roundCard").click());
    if (await p.evaluate(() => !document.querySelector("#news").classList.contains("hidden"))) await p.evaluate(() => document.querySelector("#news").click());
    if (await p.evaluate(() => !document.querySelector("#summary").classList.contains("hidden"))) break;
  }
  console.log("avvisi:", avvisi);
  console.log("riepilogo:", await p.evaluate(() => document.querySelector("#sumMio").textContent));
  await p.screenshot({ path: path.join(__dirname, "shots", `mio-${Wd}-2.png`) });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
