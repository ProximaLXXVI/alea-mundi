// "La tua potenza": crea la potenza, gioca qualche turno con ordini automatici (piano del bot per il giocatore), screenshot.
// Serve web-serve acceso. Uso: node build/shot-potenza.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, W = +(process.argv[3] || 1600), H = +(process.argv[4] || 900), wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: W, height: H });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/potenza.html`, { waitUntil: "load" }); await wait(1500);
  await p.screenshot({ path: path.join(__dirname, "shots", `pot-setup-${W}.png`) });
  await p.type("#fNome", "Repubblica di Prova");
  await p.select("#fCasa", "AM19"); await p.select("#fTempo", "0");
  await p.click("#bInizia"); await wait(2500);
  // un po' di piano a mano: seleziona l'Italia, rinforzi, attacco verso un vicino
  await p.evaluate(() => { const ev = new KeyboardEvent("keydown", { key: "Escape" }); document.dispatchEvent(ev); });
  await p.screenshot({ path: path.join(__dirname, "shots", `pot-t1-${W}.png`) });
  console.log("hud:", await p.evaluate(() => document.querySelector("#hud").textContent.replace(/\s+/g, " ")));
  for (let t = 0; t < 4; t++) {
    await p.keyboard.press("Enter"); await wait(300);
    await p.evaluate(() => document.querySelector("#bPronto").click()); // salta l'animazione
    await p.waitForFunction(() => !document.querySelector("#bPronto").disabled || !document.querySelector("#fine").classList.contains("hidden"), { timeout: 60000 });
    await wait(400);
  }
  await p.screenshot({ path: path.join(__dirname, "shots", `pot-t5-${W}.png`) });
  console.log("lista:", await p.evaluate(() => [...document.querySelectorAll(".prow")].map((r) => r.textContent).join(" | ")));
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
