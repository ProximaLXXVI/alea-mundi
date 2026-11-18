// Prova di Agisci a due paesi (Andrea 18/11): finto profilo con punti, azione "Incidente di confine" e "Missile"
// scelti dall'elenco (stesso percorso del tocco sul globo), fino alla conferma. Non chiama l'API. Serve web-serve acceso.
// Uso: node build/test-agisci.js [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const Wd = +(process.argv[2] || 1600), Hd = +(process.argv[3] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  const shot = (n) => p.screenshot({ path: path.join(__dirname, "shots", `agisci-${Wd}-${n}.png`) });
  await p.goto(process.env.URL || "http://localhost:8377/", { waitUntil: "networkidle0" });
  await p.waitForFunction(() => !document.querySelector("#bMap").disabled, { timeout: 20000 });
  await p.click("#bMap");
  await wait(1500);
  await p.evaluate(() => { window.AM_UTENTE = { id: "prova", io: { punti: 5000, nome: "Prova" }, api: async () => ({ ok: true }), load: async () => {}, on() {} }; document.querySelector("#bAgisci").classList.remove("hidden"); });
  for (const [azione, n] of [["Incidente di confine", "incidente"], ["Missile", "missile"]]) {
    await p.click("#bAgisci"); await wait(400);
    const ok = await p.evaluate((t) => { const c = [...document.querySelectorAll(".agcard")].find((x) => x.querySelector("b").textContent === t); if (!c) return "carta assente"; if (c.disabled) return "carta disabilitata"; c.click(); return "ok"; }, azione);
    console.log(azione, "carta:", ok);
    await wait(400);
    console.log(" barra:", await p.evaluate(() => { const x = document.querySelector(".agmira"); return x && !x.classList.contains("hidden") ? x.textContent : "(nascosta)"; }));
    await shot(n + "-1");
    await p.evaluate(() => [...document.querySelectorAll(".agmira .agmb")][0].click()); // Elenco
    await wait(300);
    for (let i = 0; i < 2; i++) {
      const r = await p.evaluate((i) => { const rows = [...document.querySelectorAll("#agBox .aglist .agrow")]; if (!rows.length) return "nessuna riga"; const x = rows[Math.min(rows.length - 1, 3 + i * 7)]; const t = x.textContent; x.click(); return `${rows.length} righe, scelto ${t}`; }, i);
      console.log(" passo", i + 1, r);
      await wait(300);
    }
    console.log(" conferma:", await p.evaluate(() => { const c = document.querySelector("#agBox"); return c.dataset ? [...c.querySelectorAll(".agrow")].map((r) => r.textContent).join(" / ") + " | " + c.querySelector(".agok").textContent : ""; }));
    await shot(n + "-2");
    await p.keyboard.press("Escape"); await wait(300);
  }
  console.log(errs.length ? errs.join("\n") : "nessun errore");
  await b.close();
})();
