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
  }), posto);
  assert.equal(visibile.capitale, casa);
  assert.equal(visibile.territori.length, 42);
  assert.deepEqual(visibile.geometrie.sort(), visibile.territori.sort());
}

const pronto = (pagina) => pagina.$eval("#bPronto", (b) => b.click());

(async () => {
  const browser = await puppeteer.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  });
  try {
    const solo = await apri(browser, "solo", "solista", { width: 390, height: 844, isMobile: true, hasTouch: true });
    await solo.pagina.select("#fCasa", "AM19");
    await azione(solo.pagina, "#bInizia", "crea");
    await verificaPartita(solo.pagina, 0, "AM19");
    await solo.pagina.evaluate(() => GD_POTUI.clic("AM19"));
    assert.match(await solo.pagina.$eval("#selBox", (e) => e.textContent), /Italia/);
    await pronto(solo.pagina);
    await verificaPartita(solo.pagina, 0, "AM19", 2);
    await solo.pagina.reload({ waitUntil: "load" });
    await verificaPartita(solo.pagina, 0, "AM19", 2);

    const capo = await apri(browser, "multi", "capo", { width: 1366, height: 800 });
    const ospite = await apri(browser, "multi", "ospite", { width: 1366, height: 800 });
    await capo.pagina.select("#fCasa", "AM19");
    await capo.pagina.select("#fModo", "classica");
    await azione(capo.pagina, "#bInizia", "crea");
    await capo.pagina.waitForSelector("#pStanza:not(.hidden)");
    const codice = await capo.pagina.$eval("#stCodice", (e) => e.textContent);
    await ospite.pagina.select("#fCasa", "AM22");
    await ospite.pagina.type("#fCodice", codice);
    await azione(ospite.pagina, "#bEntra", "entra");
    await capo.pagina.waitForFunction(() => !document.querySelector("#stAvvia").disabled);
    await azione(capo.pagina, "#stAvvia", "avvia");
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19"), verificaPartita(ospite.pagina, 1, "AM22")]);
    await Promise.all([pronto(capo.pagina), pronto(ospite.pagina)]);
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19", 2), verificaPartita(ospite.pagina, 1, "AM22", 2)]);
    assert.deepEqual([...solo.errori, ...capo.errori, ...ospite.errori], []);
    console.log("Singleplayer Rapida: selezione, turno e ripresa. Multiplayer Classica: 42 territori sui due client e turno risolto.");
  } finally {
    await browser.close();
  }
})().catch((errore) => { console.error(errore); process.exitCode = 1; });
