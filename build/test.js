// Test automatico: apre il gioco, controlla errori, gioca, fa screenshot in build/shots
const puppeteer = require("puppeteer-core");
const path = require("path");
const fs = require("fs");
(async () => {
  const shots = path.join(__dirname, "shots");
  fs.mkdirSync(shots, { recursive: true });
  const browser = await puppeteer.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: "new",
    args: ["--allow-file-access-from-files", "--window-size=1600,900"],
    defaultViewport: { width: 1600, height: 900 },
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + " " + m.text()); });
  const url = "file:///" + path.join(__dirname, "..", "index.html").replace(/\\/g, "/");
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: path.join(shots, "1-mondo.png") });
  const info = await page.evaluate(() => ({ owners: GD.game.owners().length, act: GD.game.activeIds().length }));
  console.log("imperi iniziali:", info); console.log("ERR1:", errors.join(" | ")); if (errors.length) { await browser.close(); return; }
  // velocità alta e uno scontro animato
  await page.evaluate(() => { GD.game.settings.speed = 2; GD.debug.runFight(); });
  await new Promise((r) => setTimeout(r, 2600));
  await page.screenshot({ path: path.join(shots, "2-scontro.png") });
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: path.join(shots, "3-esito.png") });
  // simulazione lunga per eventi
  const sim = await page.evaluate(() => { const e = GD.game.simulate(40); return { fights: e.fights, news: e.news.map((n) => n.text).slice(0, 25), owners: GD.game.owners().length }; });
  console.log("simulazione:", JSON.stringify(sim, null, 1));
  await page.evaluate(() => { GD.map.rebuild(); GD.map.home(0); });
  await new Promise((r) => setTimeout(r, 1500));
  await page.screenshot({ path: path.join(shots, "4-dopo40.png") });
  // pannello paese e menu
  await page.evaluate(() => GD.debug.openEntity(GD.game.ranking("area")[0].o));
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(shots, "5-pannello.png") });
  await page.evaluate(() => document.querySelector("#btnMenu").click());
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(shots, "6-menu.png") });
  // performance render
  const perf = await page.evaluate(async () => {
    const t0 = performance.now(); let n = 0;
    await new Promise((res) => { function f() { GD.map.render(); n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); } f(); });
    return Math.round(n / ((performance.now() - t0) / 1000));
  });
  console.log("fps circa:", perf);
  console.log("ERRORI:", errors.length ? errors.join("\n") : "nessuno");
  await browser.close();
})();
