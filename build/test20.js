// Modalità Storia vs Classica: durata, chi attacca chi, rivoluzioni e golpe (partite simulate)
const puppeteer = require("puppeteer-core"), path = require("path"), { pathToFileURL } = require("url");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--allow-file-access-from-files"] });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname, "..", "index.html")).href);
  await page.evaluate(() => localStorage.clear()); await page.reload(); await sleep(2500);
  const out = await page.evaluate(() => {
    const g = GD.game, res = {};
    g.settings.takes = "empire"; g.settings.events.on = true; g.settings.events.politics = false; g.settings.events.diplomacy = false; // come Andrea: politica spenta
    const orig = g.pickFight.bind(g), oRE = g.rollEvents.bind(g), oAP = g.apply.bind(g);
    for (const mode of ["classica", "storia"]) {
      const R = { partite: 0, round: 0, demVsDem: 0, demVsReg: 0, regVsAll: 0, fights: 0, att: {}, ev: {}, vincitori: [] };
      g.pickFight = (x) => { const f = orig(x); if (f && g.ev().politics) { const da = "RFM".includes(g.gov(f.ao)), dd = "RFM".includes(g.gov(f.do)); R.fights++; if (da && dd) R.demVsDem++; else if (da) R.demVsReg++; else R.regVsAll++; const i = g.ideo(f.ao); R.att[i] = (R.att[i] || 0) + 1; } return f; };
      g.rollEvents = () => { const e = oRE(); for (const x of e) R.ev[x.type] = (R.ev[x.type] || 0) + 1; return e; };
      g.apply = (f, r) => { const top = g.state.news[0]; const out = oAP(f, r); for (const n of g.state.news) { if (n === top) break; R.ev[n.type] = (R.ev[n.type] || 0) + 1; } return out; };
      for (let k = 0; k < 6; k++) {
        g.newGame(mode); g.simulate(500);
        R.partite++; R.round += g.state.round;
        const w = g.state.over && g.state.over.winner; R.vincitori.push(w ? g.name(w) + " (" + (g.ev().politics ? g.ideo(w) : "-") + ")" : "nessuno r" + g.state.round);
      }
      R.round = Math.round(R.round / R.partite);
      for (const k in R.ev) R.ev[k] = Math.round(R.ev[k] / R.partite);
      res[mode] = R;
    }
    g.pickFight = orig; delete g.rollEvents; delete g.apply;
    return res;
  });
  console.log(JSON.stringify(out, null, 1));
  console.log("errori:", errors.length ? errors : "nessuno");
  await browser.close();
})();
