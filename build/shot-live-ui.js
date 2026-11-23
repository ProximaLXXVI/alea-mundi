// Screenshot delle parti nuove del live: diretta, menu azioni toccando un paese, corsa alla vittoria (PC e telefono).
// Serve node build/live-serve.mjs 8380. Uso: node build/shot-live-ui.js → build/shots/ui-*.png
const path = require("path"), puppeteer = require("puppeteer-core");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  for (const [W, H, nome] of [[1600, 900, "pc"], [390, 844, "tel"]]) {
    const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
    const p = await b.newPage();
    await p.setViewport({ width: W, height: H, isMobile: W < 700, hasTouch: W < 700 });
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto("http://127.0.0.1:8380/", { waitUntil: "domcontentloaded" });
    await p.waitForFunction(() => window.GD_SITO && GD_SITO.lampo, { timeout: 60000 });
    await p.evaluate(() => { document.querySelector("#intro").classList.add("hidden"); document.querySelectorAll(".guida, .tour, [class*=guida]").forEach((e) => e.remove()); });
    await p.waitForFunction(() => document.querySelector("#fight").dataset.stage === "2" && !document.querySelector("#fight").classList.contains("hidden"), { timeout: 40000 });
    await wait(900); await p.screenshot({ path: path.join(__dirname, "shots", `ui-${nome}-dadi.png`) });
    await p.waitForFunction(() => document.querySelector("#fight").dataset.stage === "3", { timeout: 20000 });
    await wait(500); await p.screenshot({ path: path.join(__dirname, "shots", `ui-${nome}-esito.png`) });
    // tocco su un paese durante la diretta: menu delle azioni
    await p.evaluate(() => window.dispatchEvent(new CustomEvent("alea:tocco-globo", { detail: { id: "ITA" }, cancelable: true })));
    await wait(1200); await p.screenshot({ path: path.join(__dirname, "shots", `ui-${nome}-azioni.png`) });
    console.log(nome, errs.length ? errs.join(" | ") : "nessun errore");
    await b.close();
  }
})().catch((e) => { console.error("FALLITO", e.message); process.exit(1); });
