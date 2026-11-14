// Prova del passo passo (Andrea 14/11): la diretta si ferma dopo ogni scontro con la barra "Prossimo",
// la mappa si esplora (scheda del paese al passaggio del mouse), il pulsante fa partire il passo dopo;
// Gioca tu va avanti un round alla volta. Serve web-serve acceso.
// Uso: node build/test-passo.js [porta=8378] [larghezza=1600] [altezza=900]
const path = require("path"), puppeteer = require("puppeteer-core");
const PORT = process.argv[2] || 8378, Wd = +(process.argv[3] || 1600), Hd = +(process.argv[4] || 900);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (p, n) => p.screenshot({ path: path.join(__dirname, "shots", `passo-${Wd}-${n}.png`) });
(async () => {
  const b = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new" });
  const p = await b.newPage();
  await p.setViewport({ width: Wd, height: Hd, isMobile: Wd < 700, hasTouch: Wd < 700 });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  await p.evaluate(() => { localStorage.removeItem("alea.libera"); localStorage.removeItem("alea.passo"); });
  await p.reload({ waitUntil: "networkidle0" });
  await wait(1500);
  const vis = (s) => p.evaluate((s) => !document.querySelector(s).classList.contains("hidden"), s);
  const until = async (s, ms = 60000) => { for (let t = 0; t < ms / 200; t++) { if (await vis(s)) return true; await wait(200); } return false; };
  const txt = (s) => p.evaluate((s) => document.querySelector(s).textContent, s);
  console.log("modo:", await txt("#bMode"));
  await p.click("#bWatch");
  // diretta: primo scontro, poi la barra
  console.log("barra dopo lo scontro 1:", await until("#stepBar"), "·", await txt("#sbI"), "·", await txt("#sbGo"));
  await shot(p, "1-barra");
  // ferma davvero? aspetto 6 s e controllo che la barra sia ancora lì e che lo scontro non riparta
  await wait(6000);
  console.log("ancora fermo dopo 6 s:", await vis("#stepBar"), "· scontro nascosto:", !(await vis("#fight")));
  // esplorazione: mouse al centro della mappa → scheda del paese
  let tipOk = false;
  for (const [x, y] of [[0.5, 0.4], [0.55, 0.35], [0.3, 0.35], [0.7, 0.4], [0.6, 0.5]]) { await p.mouse.move(Wd * x, Hd * y); await wait(300); if (await vis("#tip")) { tipOk = true; break; } }
  console.log("scheda al passaggio del mouse:", tipOk, tipOk ? "· " + (await txt("#tip .nm")) : "");
  await shot(p, "2-esplora");
  // avanti con Invio: parte lo scontro 2
  await p.focus("#sbGo"); await p.keyboard.press("Enter"); await wait(800);
  console.log("dopo Invio: barra nascosta", !(await vis("#stepBar")), "· scontro in corso", await vis("#fight"));
  console.log("barra dopo lo scontro 2:", await until("#stepBar"), "·", await txt("#sbGo"));
  await p.click("#sbGo");
  console.log("barra dopo lo scontro 3:", await until("#stepBar"), "·", await txt("#sbGo"));
  await p.click("#sbGo");
  // fine round: la scheda resta aperta finché non si clicca
  const rc = await until("#roundCard", 90000);
  await wait(13000);
  console.log("scheda fine round aperta dopo 13 s:", rc && (await vis("#roundCard")));
  await p.click("#roundCard"); await wait(500);
  console.log("barra dopo la fine round:", await until("#stepBar"), "·", await txt("#sbGo"));
  // modalità AUTO: si riparte senza fermarsi
  await p.click("#bMode"); await wait(300);
  console.log("modo:", await txt("#bMode"), "· barra nascosta:", !(await vis("#stepBar")));
  await wait(20000);
  console.log("in AUTO nessuna barra dopo 20 s:", !(await vis("#stepBar")));
  await p.click("#bMode"); await p.click("#bSkip");
  // con un episodio che arriva al round 105 prima del riepilogo c'è il bollettino di guerra
  for (let t = 0; t < 50 && !(await vis("#summary")); t++) { if (await vis("#bollettino")) await p.click("#bollettino"); await wait(200); }
  console.log("salto alla fine → riepilogo:", await until("#summary"));
  // Gioca tu: un round per volta
  await p.reload({ waitUntil: "networkidle0" }); await wait(1500);
  await p.click("#bFree"); await wait(400); await p.click("#fCont");
  let fermate = 0;
  for (let t = 0; t < 600; t++) {
    await wait(200);
    if (await vis("#summary")) break;
    if (await vis("#roundCard")) await p.click("#roundCard");
    if (await vis("#stepBar")) { fermate++; await p.click("#sbGo"); }
  }
  console.log("Gioca tu: fermate nel round", fermate, "·", await txt("#sumK"), "·", await txt("#bFreeNext"));
  await shot(p, "3-libera-riepilogo");
  await p.click("#bExplore"); await wait(400);
  console.log("barra tra i round:", await vis("#stepBar"), "·", await txt("#sbGo"));
  await shot(p, "4-libera-barra");
  await p.click("#sbGo");
  console.log("round successivo parte:", await until("#fight", 20000), "·", await txt("#epMeta"));
  console.log("errori:", errs.length ? errs : "nessuno");
  await b.close();
})();
