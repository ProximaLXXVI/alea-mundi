// Lore: scheda politica/diplomazia, riquadro al passaggio del mouse, simulazione visibile
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console " + m.text()); });
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(1500);
  await page.evaluate(() => { document.querySelector("#sNew").click(); });
  await sleep(300);
  await page.evaluate(() => { GD.game.state.fight = 99; GD.game.simulate(300); document.querySelector("#modalWrap").classList.add("hidden"); });
  await sleep(500);
  // l'impero con più alleati/guerre
  const o = await page.evaluate(() => {
    const G = GD.game;
    const best = G.owners().map((o) => [o, G.allies(o).length * 3 + G.wars(o).length + G.ownedBy(o).length / 10]).sort((a, b) => b[1] - a[1])[0][0];
    GD.map.rebuild(); GD.map.focusOwner(best, 0); GD.debug.openEntity(best);
    return { o: best, nome: G.name(best), gov: G.gov(best), ideo: G.ideo(best), alleati: G.allies(best).map((x) => G.name(x)), guerre: G.wars(best).map((x) => G.name(x)) };
  });
  console.log("impero:", JSON.stringify(o));
  await sleep(1500);
  await page.screenshot({ path: path.join(__dirname, "shots", "43-scheda-politica.png") });
  await page.evaluate(() => document.querySelector("#country").classList.remove("open"));
  // passaggio del mouse sull'impero
  const pt = await page.evaluate((o) => { const G = GD.game; const id = G.home(o); const c = GD.centroid(id); const s = GD.map.state(); return id; }, o.o);
  await page.mouse.move(800, 450); await sleep(400);
  await page.screenshot({ path: path.join(__dirname, "shots", "44-hover.png") });
  console.log("tooltip:", await page.evaluate(() => document.querySelector("#tip").innerText.replace(/\n/g, " | ")));
  // simulazione visibile di 2 round
  await page.evaluate(() => { GD.game.settings.speed = 8; GD.game.state.fight = 0; document.querySelector("#btnSim").click(); });
  for (let i = 0; i < 200; i++) { await sleep(300); if (await page.evaluate(() => !document.querySelector("#modalWrap").classList.contains("hidden") && document.querySelector("#modal h1") && /Simulazione/.test(document.querySelector("#modal h1").textContent))) break; }
  await page.screenshot({ path: path.join(__dirname, "shots", "45-sim-lore.png") });
  console.log("riepilogo:", await page.evaluate(() => document.querySelector("#modal").innerText.slice(0, 900).replace(/\n+/g, " | ")));
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
