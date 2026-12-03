// Riproduzione completa, comandi del turno e fullscreen in Chrome. Uso: node build/test-potenza-turno-ui.js [porta]
const assert = require("node:assert/strict");
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const puppeteer = require("puppeteer-core");

const url = `http://127.0.0.1:${process.argv[2] || 8380}`;
const cartella = process.env.ALEA_RISIKO_TEST_FOTO;
if (cartella) mkdirSync(cartella, { recursive: true });
const foto = (pagina, nome) => cartella && pagina.screenshot({ path: path.join(cartella, nome + ".png") });
const fase = (p, f) => p.waitForFunction((x) => document.querySelector("#quadroTurno").dataset.fase === x, {}, f);
const finito = (p) => p.waitForFunction(() => GD_POTUI.stato()?.turno === 2 && document.querySelector("#controlliTurno").hidden);

async function apri(browser, viewport, { reduce = false, ua } = {}) {
  const contesto = await browser.createBrowserContext();
  const pagina = await contesto.newPage(), errori = [];
  pagina.on("pageerror", (e) => errori.push(e.message));
  await pagina.setViewport(viewport);
  if (ua) await pagina.setUserAgent(ua);
  await pagina.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }]);
  await pagina.goto(url + "/potenza.html", { waitUntil: "load" });
  return { pagina, errori };
}

async function prepara(p, piatta = false) {
  await p.select("#fCasa", "AM19");
  await p.select("#fTempo", "90");
  await p.click("#bInizia");
  await p.waitForFunction(() => GD_POTUI.stato()?.turno === 1 && !document.querySelector("#hud").hidden);
  if (piatta) {
    await p.click("#bVista");
    await p.waitForFunction(() => !GD_POTUI.vista().globo && GD_POTUI.vista().gettoniPiatti.length === 42);
  }
  return p.evaluate(() => {
    const s = GD_POTUI.stato(), piano = GD_POTUI.piano();
    const a = s.pl[0].casa, b = GD_POT_MAPPA.mondo.adj[a][0];
    s.own[b] = 1;
    s.tr[a] = 15; s.tr[b] = 6;
    s.pl[0].energia = 60;
    s.pl[0].carte = ["centrale", "raid", "scudo", "tregua", "rinforzi", "ponte", "milizia", "blocco"];
    GD_POT.bot = (_s, _m, i) => i === 1 ? { ordini: [{ da: b, a, n: 2 }] } : {};
    GD_POTUI.clic(a);
    GD_POTUI.clic(b);
    piano.carte.push({ c: "centrale", t: null }, { c: "scudo", t: a }, { c: "raid", t: b });
    return { a, b };
  });
}

const esegui = async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
  try {
    const pc = await apri(browser, { width: 1280, height: 800 });
    const { a, b } = await prepara(pc.pagina);
    await pc.pagina.click(".truppeOrdine button:nth-child(2)");
    assert.equal(await pc.pagina.evaluate(() => GD_POTUI.piano().ordini[0].n), 2);
    await pc.pagina.click("#bOrdini");
    assert.match(await pc.pagina.$eval("#ordiniElenco", (n) => n.textContent), /Raid aereo.*→/);
    await pc.pagina.evaluate(() => [...document.querySelectorAll("#ordiniElenco li")].find((n) => n.textContent.startsWith("2 ·")).querySelector("button").click());
    assert.equal(await pc.pagina.evaluate(() => GD_POTUI.piano().ordini.length), 0);
    await pc.pagina.click("#ordiniChiudi");
    await pc.pagina.evaluate(({ a, b }) => {
      GD_POTUI.piano().ordini.push({ da: a, a: b, n: 9 });
      const ora = Date.now;
      window.ripristinaOra = () => { Date.now = ora; };
      Date.now = () => ora() + 82000;
    }, { a, b });
    await pc.pagina.waitForSelector("#hTempo.poco");
    await pc.pagina.evaluate(() => ripristinaOra());
    await pc.pagina.click("#bPronto");
    for (const [n, f] of Object.entries({ "01": "inizio", "02": "produzione", "03": "rinforzi", "04": "classifica", "05": "tattiche", "06": "scontri", "07": "fine" })) {
      await fase(pc.pagina, f);
      await foto(pc.pagina, n + "-" + f);
      if (f === "classifica") {
        assert.equal(await pc.pagina.$$eval("#quadroTurno tbody tr", (righe) => righe.length), 4);
        await pc.pagina.click("#quadroTurno button");
      }
    }
    await finito(pc.pagina);
    assert.ok(await pc.pagina.evaluate((t) => GD_POTUI.stato().own[t] === 0, b));

    const vert = await apri(browser, { width: 360, height: 800, isMobile: true, hasTouch: true });
    await prepara(vert.pagina, true);
    await foto(vert.pagina, "08-verticale");
    await vert.pagina.click("#bPronto");
    await fase(vert.pagina, "inizio");
    await vert.pagina.click("#bSalta");
    await finito(vert.pagina);

    const or = await apri(browser, { width: 844, height: 390, isMobile: true, hasTouch: true, isLandscape: true },
      { reduce: true, ua: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/149.0 Mobile Safari/537.36" });
    await prepara(or.pagina, true);
    await foto(or.pagina, "09-orizzontale");
    assert.ok(await or.pagina.$eval("#potList", (n) => getComputedStyle(n).display === "grid"));
    const lock = await or.pagina.evaluate(() => {
      Object.defineProperty(screen.orientation, "lock", { value: async (verso) => { window.bloccoOrientamento = verso; } });
      return document.fullscreenEnabled;
    });
    assert.equal(lock, true);
    await or.pagina.click("#bSchermo");
    await or.pagina.waitForFunction(() => !!document.fullscreenElement && window.bloccoOrientamento === "landscape");
    await or.pagina.click("#bSchermo");
    await or.pagina.waitForFunction(() => !document.fullscreenElement);
    await or.pagina.click("#bPronto");
    await fase(or.pagina, "inizio");
    await or.pagina.click("#bVeloce");
    assert.equal(await or.pagina.$eval("#bVeloce", (n) => n.getAttribute("aria-pressed")), "true");
    await or.pagina.waitForFunction(() => !document.querySelector("#cartaTurno").hidden && document.querySelector("#cartaTurno").style.transform === "none");
    await or.pagina.keyboard.press("Enter");
    await finito(or.pagina);

    const safari = await apri(browser, { width: 360, height: 800, isMobile: true, hasTouch: true },
      { ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1" });
    await safari.pagina.click("#bSchermoSetup");
    await safari.pagina.waitForSelector("#guidaSchermo[open]");
    assert.match(await safari.pagina.$eval("#guidaSchermoTesto", (n) => n.textContent), /Aggiungi alla schermata Home/);
    const r = await fetch(url + "/risiko.webmanifest");
    assert.equal(r.status, 200);
    const m = await r.json();
    assert.equal(m.display, "fullscreen");
    assert.equal(m.start_url, "./potenza?gioco=solo");
    assert.equal((await fetch(url + "/" + m.icons[0].src)).status, 200);
    assert.deepEqual([...pc.errori, ...vert.errori, ...or.errori, ...safari.errori], []);
    console.log("Turno completo con tutte le tappe e tre risoluzioni, ordini, timer, Veloce, Salta, Invio, movimento ridotto, fullscreen Chrome e guida iPhone.");
  } finally { await browser.close(); }
};
esegui().catch((e) => { console.error(e); process.exitCode = 1; });
