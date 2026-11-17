// "La tua potenza": un turno giocato a mano (rinforzi, attacchi, carta) contro web-serve sulla porta 8378.
const path = require("path"), puppeteer = require("puppeteer-core");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage(); await p.setViewport({ width: 1600, height: 900 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:8378/potenza.html", { waitUntil: "load" }); await wait(1200);
  await p.select("#fCasa", "ITA"); await p.select("#fTempo", "0"); await p.click("#bInizia"); await wait(2000);
  await p.evaluate(() => GD_POTUI.clic("ITA")); await wait(200);
  await p.evaluate(() => [...document.querySelectorAll("#selBox .srow button")].find((x) => x.textContent === "tutti").click());
  await p.evaluate(() => GD_POTUI.clic("PAD")); await wait(100);
  await p.evaluate(() => GD_POTUI.clic("SMR"));
  await p.evaluate(() => [...document.querySelectorAll(".carta")].find((x) => /Kamikaze/.test(x.textContent)).click());
  console.log("hint:", await p.evaluate(() => document.querySelector("#hint").textContent));
  await wait(200);
  await p.screenshot({ path: "C:/Repo/AleaMundi/build/shots/pot-piano.png" });
  console.log("piano:", await p.evaluate(() => JSON.stringify(GD_POTUI.piano())));
  console.log("sel:", await p.evaluate(() => document.querySelector("#selBox").textContent));
  await p.evaluate(() => document.querySelector("#bPronto").click()); await wait(6000);
  const s = await p.evaluate(() => { const s = GD_POTUI.stato(); return { PAD: s.own.PAD, SMR: s.own.SMR, ITA: s.tr.ITA, turno: s.turno }; });
  console.log("dopo:", JSON.stringify(s), "hint:", await p.evaluate(() => document.querySelector("#hint").textContent));
  await p.screenshot({ path: "C:/Repo/AleaMundi/build/shots/pot-dopo.png" });
  console.log("errori:", errs.length ? errs : "nessuno"); await b.close();
})();
