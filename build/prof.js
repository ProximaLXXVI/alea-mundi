// Misura fluidità: fps durante movimenti di camera e costo di una conquista
const puppeteer = require("puppeteer-core");
const path = require("path");
const { pathToFileURL } = require("url");
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"], defaultViewport: { width: 1600, height: 900 } });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await new Promise((r) => setTimeout(r, 3500));
  const moves = [
    ["mondo -> Italia", "() => GD.map.focus(['ITA'], 2000)"],
    ["Italia -> Giappone", "() => GD.map.focus(['JPN'], 2000)"],
    ["Giappone -> mondo", "() => GD.map.home(2000)"],
    ["scontro Russia-Ucraina", "() => { GD.map.setFight({ a: 'RUS', d: 'UKR' }); return GD.map.focus(['RUS', 'UKR'], 2000); }"],
  ];
  for (const [name, src] of moves) {
    const fps = await page.evaluate(async (src) => {
      const fn = eval("(" + src + ")");
      let n = 0, worst = 0, last = performance.now(), go = true;
      const tick = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; if (go) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      const t0 = performance.now();
      await fn();
      go = false;
      return { fps: Math.round(n / ((performance.now() - t0) / 1000)), peggiorFrameMs: Math.round(worst) };
    }, src);
    console.log(name, JSON.stringify(fps));
  }
  const c = await page.evaluate(async () => {
    GD.map.setFight(null);
    await GD.map.home(0);
    await new Promise((r) => setTimeout(r, 300));
    GD.game.state.owner.UKR = "RUS";
    const t0 = performance.now(); GD.map.rebuild(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    return (performance.now() - t0).toFixed(1);
  });
  console.log("conquista (aggiornamento):", c, "ms");
  console.log("errori:", errors.join(" | ") || "nessuno");
  await browser.close();
})();
