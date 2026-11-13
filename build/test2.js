// Test end-to-end tramite interfaccia
const puppeteer = require("puppeteer-core");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const shots = path.join(__dirname, "shots");
  fs.mkdirSync(shots, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n")[1]));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console " + m.text()); });
  const shot = (n) => page.screenshot({ path: path.join(shots, n + ".png") });
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(2500);

  // 1. Round completo in auto a velocità 8, eventi frequentissimi
  await page.evaluate(() => { const s = GD.game.settings; s.speed = 8; s.events.freq = 3; s.autoNextRound = false; });
  await page.click("#btnAuto");
  let ok = false;
  for (let i = 0; i < 60; i++) { await sleep(500); if (await page.$eval("#modalWrap", (e) => !e.classList.contains("hidden"))) { ok = true; break; } }
  console.log("riepilogo round apparso:", ok);
  await shot("7-riepilogo");
  const st = await page.evaluate(() => ({ round: GD.game.state.round, total: GD.game.state.total, news: GD.game.state.news.length }));
  console.log("stato dopo round 1:", JSON.stringify(st));

  // 2. Prossimo round con la barra spaziatrice (auto attivo continua)
  await page.keyboard.press("Space");
  await sleep(1200);
  await shot("8-scontro-auto");
  await page.click("#btnAuto"); // ferma auto
  for (let i = 0; i < 40; i++) { await sleep(400); const b = await page.evaluate(() => document.querySelector("#btnNext").textContent); if (!b.includes("CORSO")) break; }
  await page.evaluate(() => { document.querySelector("#modalWrap").classList.add("hidden"); });

  // 3. Personalizzazione: rinomina Italia e bandiera generata
  await page.evaluate(() => GD.debug.openEntity("ITA"));
  await sleep(500);
  await page.$eval("#cpName", (e) => { e.value = "Repubblica di Andrea"; e.dispatchEvent(new Event("change")); });
  await page.click("#cpGen");
  await sleep(300);
  await page.click("#gR");
  await sleep(200);
  await page.click("#gOk");
  await sleep(800);
  await shot("9-personalizza");
  const nm = await page.evaluate(() => [GD.game.name("ITA"), !!(GD.game.custom.ITA && GD.game.custom.ITA.flag)]);
  console.log("nome/bandiera personalizzati:", nm);

  // 4. Attacco forzato dal pannello
  await page.evaluate(() => GD.debug.openEntity("ITA"));
  await sleep(400);
  const hasAtk = await page.$("#cpAtk");
  if (hasAtk) {
    await page.click("#cpAtk");
    await sleep(2500);
    await shot("10-attacco-forzato");
    const last = await page.evaluate(() => GD.game.state.log[0]);
    console.log("attacco forzato: attaccante", last && last.ao, "->", last && last.d);
  } else console.log("Italia non ha bersagli");
  for (let i = 0; i < 30; i++) { await sleep(300); const b = await page.evaluate(() => document.querySelector("#btnNext").textContent); if (!b.includes("CORSO")) break; }
  await page.evaluate(() => { document.querySelector("#modalWrap").classList.add("hidden"); });

  // 5. Partita fino alla fine (simulazione) e schermata vittoria
  const t0 = Date.now();
  await page.evaluate(() => { GD.game.settings.fightsPerRound = 10; });
  for (let i = 0; i < 60; i++) {
    const over = await page.evaluate(() => { document.querySelector("#modalWrap").classList.add("hidden"); GD.debug.simulate(50); return !!GD.game.state.over; });
    if (over) break;
  }
  await sleep(1500);
  const fin = await page.evaluate(() => ({ over: GD.game.state.over, name: GD.game.state.over && GD.game.name(GD.game.state.over.winner), nations: Object.keys(GD.game.state.nations).length, owners: GD.game.owners().length }));
  console.log("fine partita:", JSON.stringify(fin), "in", Date.now() - t0, "ms");
  await shot("11-vittoria");

  // 6. Nuova partita con regioni indipendentiste incluse
  await page.evaluate(() => { GD.game.settings.include.ind = true; GD.game.newGame(); GD.map.rebuild(); });
  const n2 = await page.evaluate(() => GD.game.owners().length);
  console.log("imperi con indipendentisti:", n2);
  // proiezione Mercatore
  await page.evaluate(() => { GD.game.settings.projection = "mercator"; GD.map.build("mercator"); GD.map.rebuild(); document.querySelector("#modalWrap").classList.add("hidden"); });
  await sleep(1500);
  await shot("12-mercatore");
  await page.evaluate(() => { GD.game.settings.projection = "naturalEarth"; GD.game.saveSettings(); });
  console.log("ERRORI:", errors.length ? errors.join("\n") : "nessuno");
  await browser.close();
})();
