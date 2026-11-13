// Pannello Spettatori con l'archivio collegato (wrangler pages dev in locale). Uso: node build/shot-spett-online.js [indirizzo]
const path = require("path"), puppeteer = require("puppeteer-core");
const BASE = process.argv[2] || "http://localhost:8791", wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(BASE + "/", { waitUntil: "load" });
  await p.waitForFunction(() => !document.querySelector("#bWatch").disabled, { timeout: 30000 });
  await p.evaluate(() => document.querySelector("#intro").classList.add("hidden"));
  await p.click("#tabSpect"); await wait(1500);
  await p.evaluate(() => [...document.querySelectorAll(".sptipi button")][2].click()); await wait(500);
  console.log(await p.evaluate(() => ({ punti: document.querySelector("#spPunti").textContent, testo: document.querySelector("#spBody").textContent.slice(0, 160) })));
  await p.screenshot({ path: path.join(__dirname, "shots", "spett-online.png") });
  await p.evaluate(() => document.querySelector(".spok").click()); await wait(1500);
  console.log("conferma:", await p.evaluate(() => (document.querySelector(".spmsg") || {}).textContent || document.querySelector("#spBody").textContent.slice(-120)));
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
