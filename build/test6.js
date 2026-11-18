const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("aleamundi.settings", JSON.stringify({ v2: true, v3: true, speed: 8 })); });
  await page.reload();
  await sleep(2500);
  await page.click("#sNew");
  await sleep(500);
  // ferma il round normale e chiude, poi simulazione visibile
  for (let i = 0; i < 200; i++) { await sleep(300); if (await page.$eval("#modalWrap", (e) => !e.classList.contains("hidden"))) break; }
  await page.evaluate(() => document.querySelector("#modalWrap").classList.add("hidden"));
  await page.evaluate(() => { document.querySelector("#modalWrap").classList.add("hidden"); });
  await page.evaluate(() => { const m = document.querySelector("#mNext"); if (m) m.remove(); });
  await page.evaluate(() => { window.__t0 = Date.now(); });
  await page.evaluate(() => { document.querySelector("#modalWrap").classList.add("hidden"); });
  await page.evaluate(() => { GD.debug.closeModalHack = true; });
  await page.evaluate(async () => { const b = document.querySelector("#btnSim"); b.disabled = false; });
  await page.evaluate(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "x" })); });
  // apri direttamente la simulazione visibile
  await page.evaluate(() => { /* modalOpen è interno: chiudo cliccando sullo sfondo */ });
  await page.evaluate(() => { const w = document.querySelector("#modalWrap"); w.classList.remove("hidden"); w.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  await page.click("#btnSim");
  await sleep(2500);
  await page.screenshot({ path: path.join(__dirname, "shots", "50-sim-ticker.png") });
  let ok = false;
  for (let i = 0; i < 400; i++) { await sleep(300); if (await page.$eval("#modalWrap", (e) => !e.classList.contains("hidden"))) { ok = true; break; } }
  const info = await page.evaluate(() => ({ titolo: document.querySelector("#modal h1") && document.querySelector("#modal h1").textContent, momenti: document.querySelectorAll("#modal .moments > div").length - 1, round: GD.game.state.round, scontri: GD.game.state.total }));
  console.log("riassunto:", ok, JSON.stringify(info));
  await page.screenshot({ path: path.join(__dirname, "shots", "51-sim-riassunto.png") });
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
