// Pausa durante il round, ripresa, salva ed esci a metà scontro, poi continua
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
  await page.evaluate(() => { GD.game.settings.speed = 4; document.querySelector("#sNew").click(); });
  await sleep(2500);
  await page.keyboard.press("p");
  const a = await page.evaluate(() => ({ paused: GD.debug.isPaused(), box: !document.querySelector("#pauseBox").classList.contains("hidden"), card: document.querySelector("#cardA").innerText.replace(/\n/g, " ") }));
  await sleep(3000);
  const b = await page.evaluate(() => ({ card: document.querySelector("#cardA").innerText.replace(/\n/g, " "), total: GD.game.state.total }));
  console.log("1. pausa:", a.paused, "| riquadro:", a.box, "| fermo in pausa:", a.card === b.card, "| scontri:", b.total);
  await page.screenshot({ path: path.join(__dirname, "shots", "52-pausa.png") });
  await page.keyboard.press("Space");
  await sleep(2500);
  console.log("2. ripreso:", !(await page.evaluate(() => GD.debug.isPaused())), "| scontro avanza:", (await page.evaluate(() => document.querySelector("#cardA").innerText.replace(/\n/g, " "))) !== b.card || (await page.evaluate(() => GD.game.state.total)) > b.total);
  // salva ed esci a metà round (durante il secondo scontro)
  for (let i = 0; i < 200; i++) { await sleep(200); if (await page.evaluate(() => GD.game.state.total >= 1)) break; }
  await sleep(1500);
  await page.evaluate(() => GD.debug.requestExit());
  await sleep(2000);
  const c = await page.evaluate(() => ({ start: !document.querySelector("#start").classList.contains("hidden"), fight: !document.querySelector("#fight").classList.contains("hidden"), total: GD.game.state.total, fightN: GD.game.state.fight, saved: !!localStorage.getItem("aleamundi.save"), btns: [...document.querySelectorAll("#startBtns button")].map((x) => x.textContent).join(", ") }));
  console.log("3. salva ed esci a metà round:", JSON.stringify(c));
  await page.click("#sCont");
  for (let i = 0; i < 120; i++) { await sleep(300); if (await page.evaluate(() => !document.querySelector("#modalWrap").classList.contains("hidden"))) break; }
  console.log("4. continua → riepilogo del round:", await page.evaluate(() => (document.querySelector("#modal h1") || {}).textContent), "| scontri:", await page.evaluate(() => GD.game.state.total));
  console.log("ERRORI:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
