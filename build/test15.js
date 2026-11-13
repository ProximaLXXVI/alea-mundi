// Pulsante "Copia per ChatGPT": simula 25 round e stampa la scheda di 2 imperi (uno nato in partita, se c'è)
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
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await sleep(1500);
  await page.evaluate(() => { GD.game.newGame(); GD.game.simulate(25); });
  const ids = await page.evaluate(() => {
    const G = GD.game, o = G.owners().sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length);
    const born = o.filter((x) => G.state.nations[x] && G.state.nations[x].kind && G.state.nations[x].kind !== "ascesa");
    return [...new Set([o[0], born[0] || o[1]])];
  });
  const ctx = await browser.defaultBrowserContext();
  await ctx.overridePermissions(pathToFileURL(path.join(__dirname, "..")).origin === "null" ? "file://" : pathToFileURL(path.join(__dirname, "..")).origin, ["clipboard-read", "clipboard-write"]).catch(() => {});
  for (const id of ids) {
    await page.evaluate((id) => GD.debug.openEntity(id), id);
    await sleep(300);
    await page.evaluate(() => { window.__copied = null; const orig = document.execCommand.bind(document); document.execCommand = (c) => { if (c === "copy") { window.__copied = document.activeElement.value; return true; } return orig(c); }; navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; document.querySelector("#cpGpt").click(); });
    await sleep(300);
    console.log("=====", id, "=====\n" + (await page.evaluate(() => window.__copied)) + "\n toast: " + (await page.evaluate(() => document.querySelector("#toast").textContent)));
  }
  console.log("errori:", errors.length ? errors : "nessuno");
  await browser.close();
})();
