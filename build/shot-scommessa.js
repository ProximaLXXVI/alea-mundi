// Riquadro "Chi vince la stagione?" nella scheda Spettatori, con l'archivio locale (wrangler pages dev).
// Uso: node build/shot-scommessa.js [indirizzo=http://localhost:8792]
const path = require("path"), puppeteer = require("puppeteer-core");
const BASE = process.argv[2] || "http://localhost:8792", wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.evaluate(() => document.querySelector("#intro").classList.add("hidden"));
  await p.click("#tabSpect"); await wait(2000);
  const box = async (nome) => {
    await p.evaluate(() => { const h = [...document.querySelectorAll("#spBody h4")].find((x) => /stagione|season/i.test(x.textContent)); if (h) h.scrollIntoView(); });
    await wait(300);
    const pane = await p.$("#spect");
    await (pane || p).screenshot({ path: path.join(__dirname, "shots", nome) });
  };
  await box("scommessa-1.png");
  console.log("opzioni:", await p.evaluate(() => { const s = [...document.querySelectorAll("#spBody select")].pop(); return s ? [...s.options].slice(0, 4).map((o) => o.textContent) : null; }));
  // punta 10
  await p.evaluate(() => { const i = document.querySelector(".spbet input"); i.value = "10"; i.dispatchEvent(new Event("input")); document.querySelector(".spbet .spok").click(); });
  await wait(2500);
  await box("scommessa-2.png");
  console.log("dopo:", await p.evaluate(() => { const h = [...document.querySelectorAll("#spBody h4")].find((x) => /stagione|season/i.test(x.textContent)); return h ? h.nextElementSibling.textContent : null; }));
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
