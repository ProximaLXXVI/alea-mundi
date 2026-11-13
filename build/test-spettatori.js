// Prova degli interventi degli spettatori sul sito: annuncio in onda a inizio episodio, pannello Spettatori,
// interventi gratis nella modalità libera. Serve web-serve acceso (senza /api: l'archivio risulta non collegato).
// Uso: node build/test-spettatori.js [porta=8378]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/api\/|404|503/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  // 1) annuncio in onda
  await p.click("#bWatch");
  await p.waitForFunction(() => !document.querySelector("#news").classList.contains("hidden"), { timeout: 20000 });
  console.log("in onda:", await p.evaluate(() => document.querySelector("#newsK").textContent + " | " + document.querySelector("#newsT").textContent));
  await p.screenshot({ path: path.join(__dirname, "shots", "spett-1-onda.png") });
  await p.click("#bSkip"); await p.waitForFunction(() => !document.querySelector("#summary").classList.contains("hidden"), { timeout: 60000 });
  await p.evaluate(() => document.querySelector("#summary").classList.add("hidden"));
  // 2) pannello senza archivio
  await p.click("#tabSpect"); await wait(800);
  console.log("pannello:", await p.evaluate(() => document.querySelector("#spBody").textContent.slice(0, 120)));
  // 3) modalità libera: intervento gratis
  await p.evaluate(() => { localStorage.removeItem("alea.libera"); document.querySelector("#bLive"); });
  await p.evaluate(() => { document.querySelector("#tabSpect").click(); });
  await p.evaluate(() => { document.querySelector("#intro").classList.add("hidden"); document.querySelector("#bFree").click(); });
  await wait(300); await p.click("#fCont");
  await p.waitForFunction(() => !document.querySelector("#summary").classList.contains("hidden") || document.querySelector("#bSkip"), { timeout: 30000 });
  await wait(500); await p.click("#bSkip");
  await p.waitForFunction(() => !document.querySelector("#summary").classList.contains("hidden"), { timeout: 60000 });
  await p.evaluate(() => document.querySelector("#summary").classList.add("hidden"));
  await p.click("#tabSpect"); await wait(500);
  await p.evaluate(() => [...document.querySelectorAll(".sptipi button")][0].click()); await wait(300);
  await p.screenshot({ path: path.join(__dirname, "shots", "spett-2-pannello.png") });
  await p.evaluate(() => document.querySelector(".spok").click()); await wait(300);
  console.log("conferma:", await p.evaluate(() => document.querySelector(".spmsg").textContent));
  const vist = [];
  await p.exposeFunction("vista", (t) => vist.push(t));
  await p.evaluate(() => { const n = document.querySelector("#newsT"); new MutationObserver(() => { if (/spettatori|Viewers/.test(document.querySelector("#newsK").textContent)) window.vista(n.textContent); }).observe(n, { childList: true, characterData: true, subtree: true }); });
  await p.evaluate(() => document.querySelector("#bFreeNext").click());
  await wait(6000);
  console.log("in onda (libera):", vist);
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
