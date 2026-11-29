// Prova il sito con API locale. Uso: node build/test-potenza-ui.js [porta=8380]
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const puppeteer = require("puppeteer-core");
const url = `http://127.0.0.1:${process.argv[2] || 8380}/potenza.html`;

async function apri(browser, gioco, ruolo, viewport) {
  const contesto = await browser.createBrowserContext();
  const pagina = await contesto.newPage();
  const errori = [];
  pagina.on("pageerror", (errore) => errori.push(errore.message));
  const id = createHash("sha256").update(`test-potenza-ui-${ruolo}`).digest("hex").slice(0, 32);
  await pagina.evaluateOnNewDocument((profilo, origine) => {
    if (location.origin === origine) localStorage.setItem("alea.id", profilo);
  }, id, new URL(url).origin);
  await pagina.setViewport(viewport);
  await pagina.goto(`${url}?gioco=${gioco}`, { waitUntil: "load" });
  await pagina.waitForFunction(() => document.querySelector("#fCasa").options.length === 43);
  return { pagina, errori };
}

async function azione(pagina, pulsante, operazione) {
  const [risposta] = await Promise.all([
    pagina.waitForResponse((r) => r.url().endsWith(`/api/potenza/${operazione}`) && r.request().method() === "POST"),
    pagina.click(pulsante),
  ]);
  if (!risposta.ok()) assert.fail(`Risposta ${risposta.status()} (${operazione}): ${await risposta.text()}`);
}

async function verificaPartita(pagina, posto, casa, turno = 1) {
  await pagina.waitForFunction((t) => window.GD_POTUI.stato()?.turno === t && !document.querySelector("#hud").hidden, {}, turno);
  const visibile = await pagina.evaluate((p) => ({
    capitale: GD_POTUI.stato().pl[p].casa,
    territori: Object.keys(GD_POTUI.stato().own),
    geometrie: GEO_DATA.topology.objects.countries.geometries.map((g) => g.id),
    carte: document.querySelectorAll("#carte button").length,
    overflow: document.documentElement.scrollWidth - innerWidth,
  }), posto);
  assert.equal(visibile.capitale, casa);
  assert.equal(visibile.territori.length, 42);
  assert.deepEqual(visibile.geometrie.sort(), visibile.territori.sort());
  assert.equal(visibile.carte, 8);
  assert.equal(visibile.overflow, 0);
}

const pronto = (pagina) => pagina.$eval("#bPronto", (b) => b.click());

(async () => {
  const opzioni = {
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  };
  const browser = await puppeteer.launch(opzioni);
  let secondoBrowser;
  try {
    const solo = await apri(browser, "solo", "solista", { width: 360, height: 800, isMobile: true, hasTouch: true });
    await solo.pagina.click("#bMazzo");
    await solo.pagina.waitForFunction(() => document.querySelectorAll("#mazzoCarte button").length === 32);
    assert.equal(await solo.pagina.$$eval("#mazzoCarte button:disabled", (b) => b.length), 24);
    await solo.pagina.click("#mazzoChiudi");
    await solo.pagina.select("#fCasa", "AM19");
    await azione(solo.pagina, "#bInizia", "crea");
    await verificaPartita(solo.pagina, 0, "AM19");
    await solo.pagina.click("#hPotenze");
    assert.equal(await solo.pagina.$eval("#hPotenze", (n) => n.getAttribute("aria-expanded")), "true");
    await solo.pagina.click("#hPotenze");
    await solo.pagina.evaluate(() => GD_POTUI.clic("AM19"));
    assert.match(await solo.pagina.$eval("#selBox", (e) => e.textContent), /Italia/);
    await pronto(solo.pagina);
    await verificaPartita(solo.pagina, 0, "AM19", 2);
    await solo.pagina.reload({ waitUntil: "load" });
    await verificaPartita(solo.pagina, 0, "AM19", 2);

    secondoBrowser = await puppeteer.launch(opzioni);
    const capo = await apri(browser, "multi", "capo", { width: 1280, height: 800 });
    const ospite = await apri(secondoBrowser, "multi", "ospite", { width: 1280, height: 800 });
    await capo.pagina.select("#fCasa", "AM19");
    await capo.pagina.select("#fModo", "classica");
    await capo.pagina.click("#fTutte");
    await azione(capo.pagina, "#bInizia", "crea");
    await capo.pagina.waitForSelector("#pStanza:not(.hidden)");
    const codice = await capo.pagina.$eval("#stCodice", (e) => e.textContent);
    await ospite.pagina.select("#fCasa", "AM22");
    await ospite.pagina.type("#fCodice", codice);
    await azione(ospite.pagina, "#bEntra", "entra");
    await capo.pagina.click("#stMazzo");
    await capo.pagina.waitForFunction(() => document.querySelectorAll("#mazzoCarte button").length === 32);
    assert.equal(await capo.pagina.$$eval("#mazzoCarte button:disabled", (b) => b.length), 0);
    await capo.pagina.$eval("#mazzoCarte button:nth-child(1)", (b) => b.click());
    await capo.pagina.$eval("#mazzoCarte button:nth-child(32)", (b) => b.click());
    await azione(capo.pagina, "#mazzoSalva", "mazzo");
    await capo.pagina.waitForFunction(() => !document.querySelector("#mazzo").open);
    await capo.pagina.waitForFunction(() => !document.querySelector("#stAvvia").disabled);
    await azione(capo.pagina, "#stAvvia", "avvia");
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19"), verificaPartita(ospite.pagina, 1, "AM22")]);
    assert.ok(await capo.pagina.evaluate(() => GD_POTUI.stato().pl[0].carte.includes("reduci") && !GD_POTUI.stato().pl[1].carte));
    assert.ok(await ospite.pagina.evaluate(() => GD_POTUI.stato().pl[1].obiettivo && !GD_POTUI.stato().pl[0].obiettivo));
    await capo.pagina.click("#hObiettivo");
    assert.ok(await capo.pagina.$eval("#obiettivoPassi", (n) => n.textContent.includes("/")));
    await capo.pagina.click("#obiettivoChiudi");
    await Promise.all([pronto(capo.pagina), pronto(ospite.pagina)]);
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19", 2), verificaPartita(ospite.pagina, 1, "AM22", 2)]);
    assert.deepEqual([...solo.errori, ...capo.errori, ...ospite.errori], []);
    console.log("Chrome a 360 e 1280 px: mazzo, obiettivo privato, turno e ripresa Singleplayer, Multiplayer su due browser.");
  } finally {
    await browser.close();
    await secondoBrowser?.close();
  }
})().catch((errore) => { console.error(errore); process.exitCode = 1; });
