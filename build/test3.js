// Test del flusso spettatore: avvio → 3 scontri → riepilogo → salva ed esci → continua
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const shots = path.join(__dirname, "shots");
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console " + m.text()); });
  const shot = (n) => page.screenshot({ path: path.join(shots, n + ".png") });
  const visible = (sel) => page.$eval(sel, (e) => !e.classList.contains("hidden"));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(2500);
  console.log("1. schermata iniziale visibile:", await visible("#start"), "| bottoni:", await page.$$eval("#startBtns button", (b) => b.map((x) => x.textContent).join(", ")));
  await shot("20-inizio");
  await page.evaluate(() => { GD.game.settings.speed = 8; });
  await page.click("#sNew");
  await sleep(400);
  console.log("2. round partito da solo:", await page.evaluate(() => document.querySelector("#btnNext").textContent));
  let ok = false;
  for (let i = 0; i < 80; i++) { await sleep(300); if (await visible("#modalWrap")) { ok = true; break; } }
  const sum = await page.evaluate(() => ({ scontri: GD.game.state.total, titoli: [...document.querySelectorAll("#modal .lb .label")].map((x) => x.textContent), righe: [...document.querySelectorAll("#modal .lb")].map((l) => l.querySelectorAll(".row").length), bottoni: [...document.querySelectorAll("#modal .mbtns button")].map((b) => b.textContent) }));
  console.log("3. riepilogo dopo 3 scontri:", ok, JSON.stringify(sum));
  await shot("21-riepilogo");
  await page.click("#mExit");
  await sleep(1200);
  const saved = await page.evaluate(() => !!localStorage.getItem("aleamundi.save"));
  console.log("4. salva ed esci → schermata iniziale:", await visible("#start"), "| salvato:", saved, "| bottoni:", await page.$$eval("#startBtns button", (b) => b.map((x) => x.textContent).join(", ")));
  await shot("22-salvata");
  // ricarica la pagina: la partita deve ripartire da dove era
  await page.reload();
  await sleep(2500);
  const st = await page.evaluate(() => ({ round: GD.game.state.round, total: GD.game.state.total, cont: !!document.querySelector("#sCont") }));
  console.log("5. dopo riapertura:", JSON.stringify(st));
  await page.evaluate(() => { GD.game.settings.speed = 8; });
  await page.click("#sCont");
  for (let i = 0; i < 80; i++) { await sleep(300); if (await visible("#modalWrap")) break; }
  console.log("6. secondo round concluso, scontri totali:", await page.evaluate(() => GD.game.state.total), "| round:", await page.evaluate(() => GD.game.state.round));
  // prossimo round con il bottone
  await page.click("#mNext");
  await sleep(300);
  console.log("7. prossimo round avviato:", await page.evaluate(() => document.querySelector("#btnNext").textContent));
  await sleep(1500);
  await shot("23-round3");
  console.log("ERRORI:", errors.length ? errors.join("\n") : "nessuno");
  await browser.close();
})();
