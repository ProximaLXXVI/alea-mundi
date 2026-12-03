// Esegui node build/web-build.js, poi accendi node build/live-serve.mjs 8380 con ALEA_LIVE_LOCAL_DIR
// su un database di prova nuovo (l'API limita il numero di nuovi profili al giorno).
// Uso: node build/test-potenza-ui.js [porta=8380]
const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const puppeteer = require("puppeteer-core");
const url = `http://127.0.0.1:${process.argv[2] || 8380}/potenza.html`;
const prova = randomUUID();

async function apri(browser, gioco, ruolo, viewport) {
  const contesto = await browser.createBrowserContext();
  const pagina = await contesto.newPage();
  const errori = [];
  pagina.on("pageerror", (errore) => errori.push(errore.message));
  const id = createHash("sha256").update(`${prova}-${ruolo}`).digest("hex").slice(0, 32);
  await pagina.evaluateOnNewDocument((profilo, origine) => {
    if (location.origin === origine) localStorage.setItem("alea.id", profilo);
  }, id, new URL(url).origin);
  await pagina.setViewport(viewport);
  await pagina.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await pagina.goto(`${url}?gioco=${gioco}`, { waitUntil: "load" });
  await pagina.waitForFunction(() => document.querySelector("#fCasa").options.length === window.GD_POT_MAPPA?.mondo.ids.length + 1);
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
  await pagina.waitForFunction((t) => window.GD_POTUI.stato()?.turno === t && !document.querySelector("#hud").hidden &&
    document.querySelector("#riproduzioneTurno").hidden, {}, turno);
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
const aspetto = (pagina) => pagina.evaluate(() => GD_POTUI.stato().pl.map(({ bandiera, colore, bot }) => ({ bandiera, colore, bot })));
const foto = process.env.ALEA_RISIKO_TEST_FOTO;
if (foto) mkdirSync(foto, { recursive: true });
const fotoVista = (pagina, nome) => foto && pagina.screenshot({ path: path.join(foto, nome + ".png") });
const tappa = (pagina, nome) => pagina.waitForSelector(`#riproduzioneTurno[data-tappa="${nome}"]`, { timeout: 35_000 });

async function verificaBandiera(browser) {
  const { pagina, errori } = await apri(browser, "locale", "bandiera", { width: 360, height: 800, isMobile: true, hasTouch: true });
  const cartella = mkdtempSync(path.join(tmpdir(), "alea-bandiera-"));
  try {
    const file = path.join(cartella, "bandiera.svg");
    writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="60"><rect width="90" height="60" fill="#3605a0"/></svg>');
    await (await pagina.$("#fFile")).uploadFile(file);
    const scelta = '#bBandieraCaricata[aria-pressed="true"] img';
    await pagina.waitForSelector(scelta, { visible: true });
    const immagine = await pagina.$eval(scelta, (img) => img.src);
    assert.match(immagine, /^data:image\/(png|webp);base64,/);
    for (let partita = 0; partita < 2; partita++) {
      await pagina.reload({ waitUntil: "load" });
      await pagina.waitForSelector(scelta, { visible: true });
      assert.equal(await pagina.$eval(scelta, (img) => img.src), immagine);
      await pagina.select("#fCasa", "AM19");
      await pagina.click("#bInizia");
      await verificaPartita(pagina, 0, "AM19");
      assert.equal((await aspetto(pagina))[0].bandiera, immagine);
    }
    await pagina.reload({ waitUntil: "load" });
    await pagina.waitForSelector(scelta, { visible: true });
    await pagina.click("#bRimuoviBandiera");
    await pagina.reload({ waitUntil: "load" });
    await pagina.waitForSelector("#fPreset .pf");
    assert.equal(await pagina.$("#bBandieraCaricata"), null);
    assert.deepEqual(errori, []);
  } finally {
    await pagina.browserContext().close();
    rmSync(cartella, { recursive: true, force: true });
  }
}

async function verificaRisoluzione(browser, viewport, globo) {
  const vista = globo ? "globo" : "piatta";
  const prefisso = `turno-${viewport.width}-${vista}`;
  const { pagina, errori } = await apri(browser, "locale", prefisso, viewport);
  try {
    await pagina.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
    await pagina.select("#fCasa", "AM19");
    await pagina.click("#bInizia");
    await verificaPartita(pagina, 0, "AM19");
    if (await pagina.evaluate(() => GD_POTUI.vista().globo) !== globo) await pagina.click("#bVista");
    await pagina.waitForFunction((globo) => GD_POTUI.vista().globo === globo &&
      (globo ? GD_POTUI.vista().gettoniGlobo.length > 0 : GD_POTUI.vista().gettoniPiatti.length === 42), {}, globo);
    const camera = await pagina.evaluate(() => GD_POTUI.vista().cameraPiatta);
    await pagina.evaluate(() => { window.oraReale = Date.now; Date.now = () => window.oraReale() + 111000; }); // turno di 2 minuti (Andrea 01/12)
    await pagina.waitForSelector("#hTimer.poco");
    assert.match(await pagina.$eval("#hTimer", (e) => e.textContent), /^0:0[0-9]$/);
    await pagina.evaluate(() => { Date.now = window.oraReale; });
    await pagina.evaluate(() => {
      const { stato, piano, clic } = GD_POTUI;
      const W = GD_POT_MAPPA.mondo, s = stato(), casa = s.pl[0].casa;
      const vicino = W.adj[casa].find((id) => s.own[id] !== 0) || W.adj[casa][0];
      const p = piano();
      for (let i = 0, n = GD_POT.rinforzi(s, W, 0); i < n; i++) clic(casa);
      s.tr[casa] = 12;
      const nemico = s.pl[1].i;
      s.own[vicino] = nemico; s.tr[vicino] = 10;
      s.pl[0].energia = 50;
      s.pl[0].carte = ["centrale", "diga", "scudo", "mine", "gas", "rinforzi", "blitz", "contraerea"];
      p.carte.push({ c: "centrale", t: null }, { c: "diga", t: casa }, { c: "scudo", t: casa },
        { c: "mine", t: casa }, { c: "gas", t: vicino });
      clic(vicino);
    });
    const [ordine] = await pagina.evaluate(() => GD_POTUI.piano().ordini);
    assert.ok(ordine.n > 6);
    await pagina.click('[data-quantita="2"]');
    assert.equal(await pagina.evaluate(() => GD_POTUI.piano().ordini[0].n), 2);
    await pagina.click('[data-quantita="tutte"]');
    assert.equal(await pagina.evaluate(() => GD_POTUI.piano().ordini[0].n), ordine.n);
    await pagina.click("#bOrdini");
    assert.equal(await pagina.$$eval("#pOrdini .srow", (righe) => righe.length), 7);
    await pagina.$eval("#pOrdini .srow:last-child button", (b) => b.click());
    assert.ok(await pagina.evaluate(() => !GD_POTUI.piano().carte.some((c) => c.c === "gas")));
    await pagina.evaluate((id) => GD_POTUI.piano().carte.push({ c: "gas", t: id }), ordine.a);
    await fotoVista(pagina, `${prefisso}-00-ordini`);
    await pronto(pagina);
    const tappe = ["turno", "produzione", "rinforzi", "classifica", "tattica", "movimenti", "bilancio"];
    for (const [i, fase] of tappe.entries()) {
      await tappa(pagina, fase);
      const nome = `${prefisso}-0${i + 1}-${fase}`;
      const haAzione = ["produzione", "tattica", "movimenti"].includes(fase);
      if (haAzione) await pagina.waitForSelector(`#riproduzioneTurno[data-tappa="${fase}"][data-fase="azione"]`);
      if (foto && haAzione) await new Promise((r) => setTimeout(r, 450));
      await fotoVista(pagina, nome);
      if (haAzione) {
        await pagina.waitForSelector(`#riproduzioneTurno[data-tappa="${fase}"][data-fase="esito"]`);
        if (foto) await new Promise((r) => setTimeout(r, 550));
        await fotoVista(pagina, `${nome}-esito`);
      }
      if (fase === "classifica") {
        assert.equal(await pagina.$$eval("#turnoClassifica tbody tr", (righe) => righe.length), 4);
        assert.equal(await pagina.$$eval("#turnoClassifica tbody td:last-child", (celle) => celle.every((td) => /^\d+$/.test(td.textContent))), true);
        await pagina.click("#turnoClassifica button");
      }
    }
    await verificaPartita(pagina, 0, "AM19", 2);
    if (!globo) assert.deepEqual(await pagina.evaluate(() => GD_POTUI.vista().cameraPiatta), camera);
    assert.deepEqual(errori, []);
  } finally { await pagina.browserContext().close(); }
}

async function verificaViste(pagina, casa, larghezza) {
  // sul globo sagome nel colore del padrone, uno per territorio e senza sovrapposizioni; niente bandierine (Andrea 29/11)
  await pagina.waitForFunction(() => GD_POTUI.vista().globo && GD_POTUI.vista().gettoniGlobo.length > 0);
  const { gettoniGlobo, bandierineGlobo } = await pagina.evaluate(() => GD_POTUI.vista());
  assert.equal(bandierineGlobo.length, 0);
  assert.equal(new Set(gettoniGlobo.map((g) => g.id)).size, gettoniGlobo.length);
  for (const [i, a] of gettoniGlobo.entries()) for (const b of gettoniGlobo.slice(i + 1)) {
    assert.ok(!(a.box[0] < b.box[2] && a.box[2] > b.box[0] && a.box[1] < b.box[3] && a.box[3] > b.box[1]));
  }
  await fotoVista(pagina, "globo-" + larghezza);
  const prima = await pagina.evaluate(() => GD_POTUI.piano());
  await pagina.click("#bVista");
  await pagina.waitForFunction(() => !GD_POTUI.vista().globo && GD_POTUI.vista().gettoniPiatti.length === 42);
  assert.deepEqual(await pagina.evaluate(() => GD_POTUI.piano()), prima);
  await fotoVista(pagina, "piatta-" + larghezza);
  const p = await pagina.evaluate((id) => {
    const { gettoniPiatti, cameraPiatta: { x, y, k } } = GD_POTUI.vista();
    const g = gettoniPiatti.find((t) => t.id === id);
    return [(g.x - x) * k, (g.y - y) * k];
  }, casa);
  if (larghezza === 390) await pagina.touchscreen.tap(...p);
  else await pagina.mouse.click(...p);
  const rinforzo = await pagina.evaluate((id) => GD_POTUI.piano().metti[id], casa);
  assert.equal(rinforzo, (prima.metti[casa] || 0) + 1);
  // zoom anche sulla cartina fisica (Andrea 01/12): + e − visibili, la rotellina avvicina, il pulsante + pure
  const camera = await pagina.evaluate(() => { const { x, y, k } = GD_POTUI.vista().cameraPiatta; return { x, y, k }; });
  assert.equal(await pagina.evaluate(() => [...document.querySelectorAll(".zoomb button")].filter((b) => b.offsetParent).length), 4);
  if (larghezza === 1280) {
    await pagina.mouse.move(...p); // zoom centrato sul proprio paese, che resta in vista
    await pagina.mouse.wheel({ deltaY: -400 });
  } else await pagina.$$eval(".zoomb button", (b) => b.find((x) => x.textContent === "+").click());
  await pagina.waitForFunction((k0) => GD_POTUI.vista().cameraPiatta.k > k0 * 1.2, {}, camera.k);
  await new Promise((r) => setTimeout(r, 700)); // fine dell'animazione dello zoom
  // trascinando da un proprio territorio parte l'ordine, non lo spostamento della cartina
  const vicino = await pagina.evaluate((id) => {
    const { cameraPiatta: { x, y, k } } = GD_POTUI.vista(), M = GD.map;
    const schermo = (t) => { const [lx, ly] = M.labelOf(t); return [(lx - x) * k, (ly - y) * k]; };
    const b = GD_POT_MAPPA.mondo.adj[id].find((t) => { const [sx, sy] = schermo(t); return M.pick(sx, sy) === t && GD_POTUI.stato().own[t] !== 0; });
    return [schermo(id), schermo(b), { x, y, k }, M.pick(...schermo(id)) === id];
  }, casa);
  if (larghezza === 1280) {
    await pagina.mouse.move(...vicino[0]);
    await pagina.mouse.down();
    await pagina.mouse.move(...vicino[1], { steps: 8 });
    await pagina.mouse.up();
    await new Promise((r) => setTimeout(r, 300));
    const dopo = await pagina.evaluate(() => { const { x, y, k } = GD_POTUI.vista().cameraPiatta; return { x, y, k }; });
    assert.deepEqual(dopo, vicino[2]);
    assert.ok(await pagina.evaluate((id) => GD_POTUI.piano().ordini.some((o) => o.da === id), casa));
    await pagina.evaluate(() => { const p = GD_POTUI.piano(); p.ordini.length = 0; });
  }
  await pagina.$$eval(".zoomb button", (b) => b.find((x) => x.textContent === "−").click());
  await pagina.click("#bVista");
  await pagina.waitForFunction(() => GD_POTUI.vista().globo);
  assert.equal(await pagina.evaluate((id) => GD_POTUI.piano().metti[id], casa), rinforzo);
}

function salvaConFormatoPrecedente(codice) {
  const cartella = process.env.ALEA_RISIKO_TEST_SQLITE;
  if (!cartella) return;
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(path.join(cartella, "d1.sqlite"));
  try {
    const { partita } = db.prepare("SELECT partita FROM pot_stanze WHERE codice = ?").get(codice);
    const s = JSON.parse(partita);
    for (const p of s.pl) { delete p.colore; if (p.bot) delete p.bandiera; }
    db.prepare("UPDATE pot_stanze SET partita = ?, versione = versione + 1 WHERE codice = ?").run(JSON.stringify(s), codice);
  } finally { db.close(); }
}

(async () => {
  const opzioni = {
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true,
  };
  const browser = await puppeteer.launch(opzioni);
  let secondoBrowser;
  try {
    await verificaBandiera(browser);
    console.log("Bandiera caricata, riutilizzata in due partite su ricarica e rimossa.");
    const solo = await apri(browser, "solo", "solista", { width: 390, height: 800, isMobile: true, hasTouch: true });
    await solo.pagina.click("#bMazzo");
    await solo.pagina.waitForFunction(() => document.querySelectorAll("#mazzoCarte button").length === 32);
    assert.equal(await solo.pagina.$$eval("#mazzoCarte button:disabled", (b) => b.length), 24);
    await solo.pagina.click("#mazzoChiudi");
    await solo.pagina.select("#fCasa", "AM19");
    await azione(solo.pagina, "#bInizia", "crea");
    await verificaPartita(solo.pagina, 0, "AM19");
    await verificaViste(solo.pagina, "AM19", 390);
    // Bandiere distanziate a destra e sotto lo zoom. Un tocco mostra nome e territori.
    assert.equal(await solo.pagina.$eval("#potList .pn", (n) => getComputedStyle(n).display), "none");
    const colonna = await solo.pagina.$eval("#potList", (n) => {
      const lista = n.getBoundingClientRect(), zoom = document.querySelector(".zoomb").getBoundingClientRect();
      const bandiere = [...n.querySelectorAll(".pflag")].map((f) => f.getBoundingClientRect());
      const prima = bandiere[0], ultima = bandiere.at(-1);
      return {
        destra: innerWidth - lista.right,
        sottoZoom: prima.top > zoom.bottom,
        distanziate: bandiere.every((f, i) => i === 0 || f.top - bandiere[i - 1].bottom >= 10),
        centrate: Math.abs(prima.top + ultima.bottom - lista.top - lista.bottom) < 3,
      };
    });
    assert.ok(colonna.destra < 30 && colonna.sottoZoom && colonna.distanziate && colonna.centrate, JSON.stringify(colonna));
    await solo.pagina.click("#potList .prow");
    assert.match(await solo.pagina.$eval("#hint", (n) => n.textContent), /territori/);
    // Carte e Ordini si alternano alla scheda del territorio, che conserva la selezione.
    await solo.pagina.evaluate(() => GD_POTUI.clic("AM19"));
    await solo.pagina.waitForSelector("#selBox", { visible: true });
    assert.equal(await solo.pagina.$eval("#carte", (n) => n.hidden), true);
    await solo.pagina.click("#bCarte");
    await solo.pagina.waitForSelector("#carte", { visible: true });
    await solo.pagina.waitForSelector("#selBox", { hidden: true });
    const posizioneCarte = await solo.pagina.$eval("#carte", (n) => {
      const lista = n.getBoundingClientRect(), pulsante = document.querySelector("#bCarte").getBoundingClientRect();
      return {
        inBassoASinistra: lista.left === pulsante.left && lista.bottom <= pulsante.top && innerHeight - pulsante.bottom < 30,
        scorreInOrizzontale: n.scrollWidth > n.clientWidth,
      };
    });
    assert.deepEqual(posizioneCarte, { inBassoASinistra: true, scorreInOrizzontale: true });
    await solo.pagina.click("#bOrdini");
    await solo.pagina.waitForSelector("#pOrdini", { visible: true });
    await solo.pagina.waitForSelector("#carte", { hidden: true });
    await solo.pagina.waitForSelector("#selBox", { hidden: true });
    await solo.pagina.click("#bOrdini");
    await solo.pagina.waitForSelector("#selBox", { visible: true });
    assert.match(await solo.pagina.$eval("#selBox", (e) => e.textContent), /Italia/);
    await pronto(solo.pagina);
    await tappa(solo.pagina, "turno");
    await tappa(solo.pagina, "classifica");
    assert.equal(await solo.pagina.$eval("#turnoCarta", (e) => getComputedStyle(e).display), "none");
    await solo.pagina.keyboard.press("Enter");
    await verificaPartita(solo.pagina, 0, "AM19", 2);
    const stiliSolo = await aspetto(solo.pagina);
    salvaConFormatoPrecedente(new URL(solo.pagina.url()).searchParams.get("stanza"));
    await solo.pagina.click("#bVista");
    await solo.pagina.reload({ waitUntil: "load" });
    await verificaPartita(solo.pagina, 0, "AM19", 2);
    assert.equal(await solo.pagina.evaluate(() => GD_POTUI.vista().globo), false);
    const dopo = await aspetto(solo.pagina);
    assert.deepEqual(dopo.map((p) => p.bandiera), stiliSolo.map((p) => p.bandiera));
    assert.ok(dopo.every((p) => /^#[0-9a-f]{6}$/.test(p.colore)));
    console.log("Singleplayer: mazzo, mappa, turno e ripresa verificati.");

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
    const condiviso = await aspetto(capo.pagina);
    assert.deepEqual(condiviso, await aspetto(ospite.pagina));
    assert.equal(new Set(condiviso.map((p) => p.colore)).size, condiviso.length);
    const finte = condiviso.filter((p) => p.bot).map((p) => p.bandiera);
    assert.ok(finte.length >= 2 && finte.every((b) => b.startsWith("data:image/svg+xml;utf8,")));
    assert.equal(new Set(finte).size, finte.length);
    await verificaViste(capo.pagina, "AM19", 1280);
    assert.ok(await capo.pagina.evaluate(() => GD_POTUI.stato().pl[0].carte.includes("reduci") && !GD_POTUI.stato().pl[1].carte));
    assert.ok(await ospite.pagina.evaluate(() => GD_POTUI.stato().pl[1].obiettivo && !GD_POTUI.stato().pl[0].obiettivo));
    await capo.pagina.click("#hObiettivo");
    assert.ok(await capo.pagina.$eval("#obiettivoPassi", (n) => n.textContent.includes("/")));
    await capo.pagina.click("#obiettivoChiudi");
    await Promise.all([pronto(capo.pagina), pronto(ospite.pagina)]);
    await Promise.all([tappa(capo.pagina, "turno"), tappa(ospite.pagina, "turno")]);
    await capo.pagina.click("#bVeloce");
    assert.equal(await capo.pagina.$eval("#bVeloce", (e) => e.getAttribute("aria-pressed")), "true");
    await Promise.all([tappa(capo.pagina, "classifica"), tappa(ospite.pagina, "classifica")]);
    const graduatoria = (p) => p.$$eval("#turnoClassifica tr", (righe) => righe.map((e) => e.textContent));
    assert.deepEqual(await graduatoria(capo.pagina), await graduatoria(ospite.pagina));
    await capo.pagina.click("#bSalta");
    assert.equal(await ospite.pagina.$eval("#riproduzioneTurno", (e) => e.hidden), false);
    await ospite.pagina.click("#bSalta");
    await Promise.all([verificaPartita(capo.pagina, 0, "AM19", 2), verificaPartita(ospite.pagina, 1, "AM22", 2)]);
    assert.deepEqual([...solo.errori, ...capo.errori, ...ospite.errori], []);
    console.log("Multiplayer: stanza, mappa e risoluzione condivisa verificati.");
    await verificaRisoluzione(browser, { width: 844, height: 390, isMobile: true, hasTouch: true }, false);
    await verificaRisoluzione(browser, { width: 1280, height: 800 }, true);
    console.log("Chrome da 360 a 1280 px: pianificazione, sequenza completa, movimento ridotto, ripresa e riproduzione in due browser.");
  } finally {
    await browser.close();
    await secondoBrowser?.close();
  }
})().catch((errore) => { console.error(errore); process.exitCode = 1; });
