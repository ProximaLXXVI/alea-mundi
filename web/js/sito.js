// GeoDadi pubblico — il "regista": scarica l'ultimo episodio e lo riproduce sulla mappa.
// Tutto il testo va in pagina con textContent (mai HTML costruito dai dati).
(function () {
  "use strict";
  const NOME = "Alea Mundi"; // nome del gioco: un solo punto da cambiare (scelto da Andrea il 13/11/2026)
  const GD = window.GD, G = GD.game, M = GD.map, P = window.GD_PATCH, META = GD.META;
  const LORE = window.GD_LORE || {};
  const $ = (s) => document.querySelector(s);

  // ---------- utilità ----------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function flagImg(o, cls) { const i = el("img", cls || "flag"); i.alt = ""; i.decoding = "async"; i.loading = "lazy"; const s = G.flagSrc(o); if (s) i.src = s; return i; }
  const fmtPop = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2).replace(".", ",") + " Mld" : n >= 1e6 ? Math.round(n / 1e6) + " M" : Math.round(n / 1e3) + " k");
  const pad2 = (n) => String(n).padStart(2, "0");
  const govName = (o) => (LORE.GOVN && LORE.GOVN[G.gov(o)]) || "";

  // colore per le barre della classifica: colore medio della bandiera calcolato dalla mappa dell'app
  function colorOf(o) { const h = M.flagAvg && M.flagAvg(o); return h || "#5fd4ff"; }
  // ---------- tempo: pausa e velocità ----------
  let speed = 1, paused = false, skipping = false;
  function W(ms) {
    return new Promise((res) => {
      let left = ms, last = performance.now();
      (function tick() {
        if (skipping) return res();
        const t = performance.now();
        if (!paused) left -= (t - last) * speed;
        last = t;
        if (left <= 0) return res();
        setTimeout(tick, Math.min(100, Math.max(16, left / speed)));
      })();
    });
  }

  // ---------- dati ----------
  let ultimo = null, ep = null, startCounts = {};
  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-store", credentials: "omit" });
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json();
  }
  function valid(e) { return e && e.v === 1 && e.inizio && e.inizio.owner && Array.isArray(e.passi); }

  // ---------- pannelli ----------
  function counts() { const c = {}; for (const id in G.state.owner) c[G.state.owner[id]] = (c[G.state.owner[id]] || 0) + 1; return c; }
  function updateBoard() {
    const rows = G.ranking("count").slice(0, 5), top = $("#top");
    top.replaceChildren();
    const max = rows.length ? rows[0].count : 1;
    rows.forEach((r, i) => {
      const li = el("li");
      li.append(el("span", "n", String(i + 1)), flagImg(r.o), el("span", "nm", G.name(r.o)), el("span", "v", String(r.count)));
      const bar = el("div", "bar"), fill = el("i"); fill.style.width = Math.round((r.count / max) * 100) + "%"; fill.style.background = colorOf(r.o); bar.append(fill);
      li.append(el("span"), el("span"), bar);
      li.title = `${G.name(r.o)} · ${r.count} territori · ${fmtPop(r.pop)} abitanti`;
      top.append(li);
    });
    $("#nImp").textContent = G.owners().length + " in gioco";
    updateTrade();
  }
  // pannello Tratte: valore in miliardi, stato (attiva, bloccata da chi, sospesa per guerra)
  const KIND = { mare: "Mare", terra: "Terra", aria: "Aria" };
  function routeStatus(t) {
    const s = G.routeState(t);
    if (s === "ok") return ["attiva", "ok"];
    if (s === "guerra") return ["sospesa · guerra", "ko"];
    const by = t.x && t.x.by != null ? " · " + G.name(t.x.by) : "";
    return [({ blocco: "blocco navale", embargo: "embargo", dirottamento: "dirottamento", sabotaggio: "sabotaggio", calamita: "interrotta" }[s] || s) + by, s === "calamita" ? "mid" : "ko"];
  }
  function updateTrade() {
    const e = G.state.eco, ul = $("#routes");
    ul.replaceChildren();
    if (!e || !e.r.length) { $("#tradeSum").textContent = "—"; ul.append(el("li", "empty", "Nessuna tratta commerciale")); return; }
    let tot = 0;
    for (const t of e.r) if (G.routeState(t) === "ok") tot += t.v;
    $("#tradeSum").textContent = `${tot} mld · ${e.r.length} tratte`;
    for (const t of e.r.slice().sort((a, b) => b.v - a.v)) {
      const [txt, cls] = routeStatus(t), li = el("li");
      li.append(el("span", "k " + t.k, KIND[t.k]), el("span", "nm", G.routeName(t)), el("span", "v", t.v + " mld"), el("span", "s " + cls, txt));
      li.title = `${G.name(G.state.owner[t.a])} ⇄ ${G.name(G.state.owner[t.b])} · ${t.v} miliardi l'anno`;
      ul.append(li);
    }
  }
  const pct = (m) => (m >= 1 ? "+" : "−") + Math.round(Math.abs(m - 1) * 100) + "%";
  function feed(round, parts, cls) {
    const li = el("li", cls || "");
    li.append(el("span", "r", "R" + round));
    const span = el("span");
    for (const p of parts) span.append(typeof p === "string" ? document.createTextNode(p) : p);
    li.append(span);
    const ul = $("#feed"); ul.prepend(li);
    while (ul.children.length > 60) ul.lastChild.remove();
  }
  const B = (t) => el("b", null, t);
  function setMeta() {
    const r = G.state.round;
    $("#epMeta").textContent = `STAGIONE ${ep.stagione} · EPISODIO ${ep.episodio} · ROUND ${Math.min(r, ep.round[1])}`;
  }
  function setProgress(i) { $("#progBar").style.width = Math.round((i / ep.passi.length) * 100) + "%"; }

  // ---------- scontro: carte, dadi, conteggio ----------
  const fmtN = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  function card(sel, o, role, mult, allies) {
    const c = $(sel); c.className = "card " + (role === "Attaccante" ? "atk" : "def");
    const t = G.totals(o);
    const forza = el("div", "st"); forza.append("Forza militare ", B("×" + fmtN(mult)), allies ? ` (con ${allies} alleat${allies > 1 ? "i" : "o"})` : "");
    c.replaceChildren(flagImg(o), el("div", "role", role), el("div", "nm", G.name(o)),
      el("div", "st", `${govName(o)} · ${t.count} ${t.count === 1 ? "territorio" : "territori"} · ${fmtPop(t.pop)} ab.`), forza);
    // fattori che spostano la forza: commercio, blocchi, embarghi, fortuna e sventura
    const fx = [], tr = G.ecoMod ? G.ecoMod(o) : 1;
    if (tr > 1) fx.push("Commercio " + pct(tr));
    for (const m of G.activeMods(o)) fx.push(m.label + " " + pct(m.m));
    if (fx.length) c.append(el("div", "st fx", fx.slice(0, 3).join(" · ")));
  }
  function stage(n) {
    $("#fight").dataset.stage = String(n);
    $("#stage").textContent = ["", "I · Dichiarazione di guerra", "II · Battaglia", "III · Esito"][n];
  }
  // i dadi si confrontano a coppie (il più alto con il più alto): chi vince la coppia guadagna la differenza
  function duelRows(l, upto, rolling) {
    const box = $("#duels"); box.replaceChildren();
    for (let i = 0; i < l.A.length; i++) {
      const row = el("div", "drow2");
      const shown = i < upto;
      const rnd = () => String(1 + Math.floor(Math.random() * 6));
      const a = el("div", "die a" + (rolling && !shown ? " roll" : ""), shown ? String(l.A[i]) : rolling ? rnd() : "·");
      const d = el("div", "die d" + (rolling && !shown ? " roll" : ""), shown ? String(l.D[i]) : rolling ? rnd() : "·");
      let pip = el("div", "pip", "");
      if (shown) {
        const r = l.res[i], v = l.val[i];
        if (r === "a") { a.classList.add("w"); d.classList.add("dim"); pip = el("div", "pip a", "◀ +" + v); }
        else if (r === "d") { d.classList.add("w"); a.classList.add("dim"); pip = el("div", "pip d", "+" + v + " ▶"); }
        else pip = el("div", "pip", "pari");
      }
      row.append(a, pip, d); box.append(row);
    }
  }
  function tally(l, final) {
    const t = $("#tally"); t.replaceChildren();
    if (!final) return;
    const ta = el("div", "ta"), td = el("div", "td");
    ta.append(`${fmtN(l.ap)} punti × ${fmtN(l.ma)} = `, B(fmtN(l.apts)));
    td.append(B(fmtN(l.dpts)), ` = ${fmtN(l.dp)} punti × ${fmtN(l.md)}`);
    const bar = el("div", "bar"), fill = el("i"), tot = l.apts + l.dpts;
    fill.style.width = (tot ? Math.round((l.apts / tot) * 100) : 50) + "%"; bar.append(fill);
    t.append(ta, el("div", null, "punteggio"), td, bar);
  }
  async function battle(l, last) {
    for (let k = 0; k < 6 && !skipping; k++) { duelRows(l, 0, true); await W(80); }
    for (let i = 1; i <= l.A.length; i++) { duelRows(l, i, true); await W(750); }
    tally(l, true);
    if (!last) { await W(900); $("#why").replaceChildren(B("Parità"), "Le forze si equivalgono: lo scontro riprende"); await W(900); }
  }

  async function news(e, ms) {
    const K = { secession: "Indipendenza", revolt: "Insurrezione", civil: "Guerra civile", merge: "Unione", coup: "Cambio di regime", boom: "Congiuntura favorevole", crisis: "Calamità", rise: "Proclamazione", fall: "Collasso", election: "Elezioni", govcrisis: "Crisi di governo", war: "Guerra", ally: "Diplomazia", peace: "Pace", truce: "Armistizio", breach: "Violazione dei trattati", fed: "Unificazione", exit: "Secessione", unrest: "Disordini", reborn: "Restaurazione", trade: "Commercio", blockade: "Blocco navale", hijack: "Dirottamento", sabotage: "Sabotaggio", embargo: "Embargo", storm: "Rotte interrotte" };
    $("#newsK").textContent = "Ultim'ora · " + (K[e.type] || "Notizia");
    $("#newsT").textContent = e.text;
    const n = $("#news"); n.classList.remove("hidden"); n.style.animation = "none"; void n.offsetWidth; n.style.animation = "";
    const ids = e.ids || (e.o != null ? G.ownedBy(e.o) : []);
    const col = ["crisis", "war", "breach", "civil", "unrest", "blockade", "hijack", "sabotage", "embargo"].includes(e.type) ? "#ff6b6b" : ["ally", "peace", "truce", "trade"].includes(e.type) ? "#7fc8ff" : "#ffd36b";
    M.flash(ids, col, 2200 / speed);
    if (e.route && window.GD_ROTTE) window.GD_ROTTE.hot(e.route, col);
    await W(ms || 2400);
    n.classList.add("hidden");
  }

  // applica le differenze di un passo; se cambia l'elenco dei territori in gioco ricalcola i confinanti
  function applyPatch(patch) {
    const n0 = Object.keys(G.state.owner).length;
    P.apply(G.state, patch);
    if (Object.keys(G.state.owner).length !== n0) G.buildAdj();
  }

  // ---------- riproduzione ----------
  // verdetto in tono formale, con i nomi di prima dell'esito
  function verdict(o, wA, nA, nD) {
    const nWin = wA ? nA : nD, nLose = wA ? nD : nA, n = o.taken.length;
    const what = n > 1 ? `${n} territori di ${nLose}` : n ? G.origName(o.taken[0]) : "";
    if (!n) return [`Offensiva respinta`, `${nD} mantiene le proprie posizioni`];
    if (o.elim) return [`${nLose} capitola`, wA ? `${nWin} ne annette l'intero territorio` : `La controffensiva di ${nWin} travolge l'aggressore`];
    return wA ? [`Vittoria di ${nWin}`, `${nWin} annette ${what}`] : [`Controffensiva di ${nWin}`, `${nWin} occupa ${what}`];
  }
  async function playFight(p) {
    const f = p.f, l = p.lanci[p.lanci.length - 1];
    const help = (l.help && l.help.length) || 0;
    // I · dichiarazione di guerra
    stage(1);
    $("#fight").classList.remove("hidden");
    card("#cardA", f.ao, "Attaccante", l.ma, 0); card("#cardD", f.do, "Difensore", l.md, help);
    $("#duels").replaceChildren(); tally(l, false);
    $("#why").replaceChildren(...(f.why ? [B(f.breach ? "Violazione dei trattati" : "Casus belli"), f.why] : f.breach ? [B("Violazione dei trattati"), `${G.name(f.ao)} rompe gli accordi con ${G.name(f.do)}`] : []));
    M.setFight({ a: f.a, d: f.d });
    await M.focus([...G.takeBlock(f.a, f.ao), ...G.takeBlock(f.d, f.do)], 1100 / speed, { top: 80, bottom: window.innerWidth < 760 ? 300 : 280, maxZoom: 14 });
    await W(2800); // tempo per leggere bandiere e casus belli
    // II · battaglia
    stage(2);
    for (let i = 0; i < p.lanci.length; i++) await battle(p.lanci[i], i === p.lanci.length - 1);
    await W(1800); // tempo per leggere il punteggio
    // III · esito (nomi presi prima: chi vince può ereditare il nome dell'impero sconfitto)
    const nA = G.name(f.ao), nD = G.name(f.do);
    const o = p.out, wA = o.win === f.ao, nLose = wA ? nD : nA;
    const rects = M.snapshot([f.a, f.d]);
    applyPatch(p.patch);
    M.rebuild();
    M.conquestFrom(o.taken, o.prev, rects, 1000 / speed);
    $("#cardA").classList.add(wA ? "win" : "lose"); $("#cardD").classList.add(wA ? "lose" : "win");
    const [vh, vs] = verdict(o, wA, nA, nD);
    $("#vHead").textContent = vh; $("#vSub").textContent = vs;
    stage(3);
    feed(G.state.round, [B(nA), " ⚔ ", B(nD), o.taken.length ? (wA ? " · annessione" : " · controffensiva") : " · offensiva respinta"]);
    if (o.elim) feed(G.state.round, [B(nLose), " capitola"], "ev");
    updateBoard(); setMeta();
    await W(3500); // tempo per leggere il verdetto
    for (const e of (o.dip || []).filter((x) => !x.minor)) { feed(G.state.round, [e.text], "ev"); await news(e, 3000); }
    if (o.asc) { M.rebuild(); feed(G.state.round, [o.asc.text], "ev"); await news(o.asc, 3000); }
    $("#fight").classList.add("hidden");
    M.setFight(null);
    await W(500);
  }
  async function playRound(p) {
    applyPatch(p.patch);
    M.rebuild();
    updateBoard(); setMeta();
    const evs = (p.eventi || []).filter((e) => !e.minor);
    if (evs.length) await M.home(900 / speed);
    for (const e of evs.slice(0, 5)) { feed(p.round, [e.text], "ev"); await news(e, 3000); }
    for (const e of evs.slice(5)) feed(p.round, [e.text], "ev");
  }

  let playing = false;
  async function play() {
    if (playing) return;
    playing = true; skipping = false; paused = false; setPauseBtn();
    document.body.classList.add("playing");
    resetToStart();
    for (let i = 0; i < ep.passi.length; i++) {
      const p = ep.passi[i];
      if (skipping) { applyPatch(p.patch); continue; }
      if (p.k === "scontro") await playFight(p); else await playRound(p);
      setProgress(i + 1);
    }
    finish();
  }
  function resetToStart() {
    G.state = P.clone(ep.inizio);
    startCounts = counts();
    G.buildAdj(); M.rebuild(); M.home(0);
    $("#feed").replaceChildren(); updateBoard(); setMeta(); setProgress(0);
  }
  function finish() {
    playing = false; skipping = false;
    document.body.classList.remove("playing");
    $("#fight").classList.add("hidden"); $("#news").classList.add("hidden");
    M.setFight(null); G.buildAdj(); M.rebuild();
    updateBoard(); setMeta(); setProgress(ep.passi.length); setPauseBtn();
    M.home(800);
    showSummary();
  }
  function showSummary() {
    const now = counts(), rows = G.ranking("count").slice(0, 5), ol = $("#sumTop");
    ol.replaceChildren();
    for (const r of rows) {
      const d = r.count - (startCounts[r.o] || 0);
      const li = el("li"); li.append(document.createTextNode(G.name(r.o) + " · " + r.count + " "));
      if (d) li.append(el("span", "d", (d > 0 ? "+" : "") + d));
      ol.append(li);
    }
    const key = $("#sumKey"); key.replaceChildren();
    const k = (G.state.chron || []).filter((c) => c.r >= ep.round[0] && c.r <= ep.round[1]).slice(-6);
    for (const c of k) key.append(el("li", null, c.t));
    if (!k.length) key.append(el("li", null, "Un episodio di assestamento: nessun grande ribaltone."));
    $("#sumK").textContent = ep.fine ? "FINE DELLA STAGIONE " + ep.stagione : `FINE EPISODIO ${ep.episodio} · ROUND ${ep.round[0]}–${ep.round[1]}`;
    $("#sumH").textContent = ep.fine ? `${ep.fine.nome} conquista il mondo` : "Com'è cambiato il mondo";
    $("#summary").classList.remove("hidden");
    void now;
  }

  // ---------- controlli ----------
  function setPauseBtn() { const b = $("#bPlay"); b.textContent = paused || !playing ? "▶" : "❚❚"; b.setAttribute("aria-label", paused || !playing ? "Riproduci" : "Pausa"); }
  function bindControls() {
    $("#bPlay").onclick = () => { if (!playing) { $("#summary").classList.add("hidden"); play(); return; } paused = !paused; setPauseBtn(); };
    $("#bSpeed").onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $("#bSpeed").textContent = speed + "×"; };
    $("#bSkip").onclick = () => { if (playing) { skipping = true; paused = false; } };
    $("#bWatch").onclick = () => { $("#intro").classList.add("hidden"); play(); };
    $("#bMap").onclick = () => { $("#intro").classList.add("hidden"); explore(); };
    $("#bExplore").onclick = () => { $("#summary").classList.add("hidden"); };
    $("#bReplay").onclick = () => { $("#summary").classList.add("hidden"); play(); };
    // barra laterale: clic sulla linguetta apre il pannello, di nuovo clic lo chiude; N apre/chiude (come in Blender)
    for (const t of document.querySelectorAll(".tab")) t.onclick = () => openPane(t.dataset.pane === openPaneId ? null : t.dataset.pane);
    try { const last = localStorage.getItem("alea.pane"); if (["board", "feedBox", "trade"].includes(last)) openPane(last, true); } catch (e) { /* senza memoria: parte chiusa */ }
    // tratte commerciali sulla mappa: accese di base, il pulsante (o il tasto T) le spegne; la scelta resta
    const setRoutes = (v, quiet) => {
      if (window.GD_ROTTE) window.GD_ROTTE.set(v);
      const b = $("#bRoutes"); b.setAttribute("aria-pressed", String(v)); b.classList.toggle("on", v);
      if (!quiet) try { localStorage.setItem("alea.rotte", v ? "1" : "0"); } catch (e) { /* niente */ }
    };
    let rOn = true;
    try { rOn = localStorage.getItem("alea.rotte") !== "0"; } catch (e) { /* niente */ }
    setRoutes(rOn, true);
    $("#bRoutes").onclick = () => setRoutes(!(window.GD_ROTTE && window.GD_ROTTE.on));
    document.addEventListener("keydown", (e) => {
      if (e.target.closest && e.target.closest("button") && (e.key === " " || e.key === "Enter")) return;
      if (e.key === " ") { e.preventDefault(); $("#bPlay").click(); }
      if (e.key === "Escape") { $("#summary").classList.add("hidden"); }
      if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey && !e.altKey) openPane(openPaneId ? null : lastPaneId || "board");
      if ((e.key === "t" || e.key === "T") && !e.ctrlKey && !e.metaKey && !e.altKey) $("#bRoutes").click();
    });
  }
  let openPaneId = null, lastPaneId = null;
  function openPane(id, quiet) {
    openPaneId = id; if (id) lastPaneId = id;
    for (const p of document.querySelectorAll(".pane")) p.classList.toggle("hidden", p.id !== id);
    for (const t of document.querySelectorAll(".tab")) t.setAttribute("aria-selected", String(t.dataset.pane === id));
    if (!quiet) try { if (id) localStorage.setItem("alea.pane", id); else localStorage.removeItem("alea.pane"); } catch (e) { /* niente */ }
  }
  function explore() {
    // salta subito alla fine dell'episodio: mappa aggiornata
    G.state = P.clone(ep.inizio); startCounts = counts();
    for (const p of ep.passi) P.apply(G.state, p.patch);
    G.buildAdj(); M.rebuild(); updateBoard(); setMeta(); setProgress(ep.passi.length); setPauseBtn();
    const ul = $("#feed"); ul.replaceChildren();
    for (const c of (G.state.chron || []).slice(-25)) feed(c.r, [c.t], "ev");
  }

  // tooltip sugli imperi (mouse) e tocco (telefono)
  function showTip(o, x, y) {
    const tip = $("#tip");
    if (!o || playing) { tip.classList.add("hidden"); return; }
    const t = G.totals(o);
    const tr = G.tradeOf ? G.tradeOf(o) : 0;
    tip.replaceChildren(flagImg(o), el("div", "nm", G.name(o)), el("div", "st", `${t.count} territori · ${fmtPop(t.pop)} · ${govName(o)}`));
    if (tr) tip.append(el("div", "st eco", `Commercio ${tr} mld · forza ${pct(G.ecoMod(o))}`));
    tip.classList.remove("hidden");
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(window.innerWidth - w - 8, x + 14) + "px";
    tip.style.top = Math.min(window.innerHeight - h - 8, y + 14) + "px";
  }

  // ---------- contatore al prossimo episodio ----------
  function tickNext() {
    const n = $("#next");
    if (!ultimo || !ultimo.prossimo) { n.textContent = ""; return; }
    const ms = new Date(ultimo.prossimo).getTime() - Date.now();
    if (ms <= 0) { n.textContent = "nuovo episodio in arrivo…"; return; }
    const s = Math.floor(ms / 1000);
    n.replaceChildren(document.createTextNode("prossimo episodio "), B(`${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`));
  }
  async function checkNew() {
    try {
      const u = await getJSON("dati/ultimo.json");
      if (u && ultimo && u.id !== ultimo.id) { ultimo = u; $("#next").textContent = "nuovo episodio disponibile · ricarica la pagina"; }
    } catch (e) { /* rete assente: si riprova */ }
  }

  // carica le bandiere degli imperi in gioco (dal pacchetto unico o dai file separati) e aspetta che siano pronte
  function preloadFlags(maxMs) {
    const srcs = new Set();
    for (const o of G.owners()) { const s = G.flagSrc(o); if (s) srcs.add(s); }
    const one = (s) => new Promise((res) => {
      const e = M.flagEntry ? M.flagEntry(s) : null, img = e ? e.img : new Image();
      if (e && e.ready) return res();
      if (!e) img.src = s;
      if (img.decode) img.decode().then(res, res); else { img.addEventListener("load", res); img.addEventListener("error", res); }
    });
    return Promise.race([Promise.all([...srcs].map(one)), new Promise((r) => setTimeout(r, maxMs))]).then(() => M.refresh && M.refresh());
  }

  // ---------- avvio ----------
  async function start() {
    document.title = NOME;
    $(".logo").textContent = NOME;
    G.settings.events.economy = true; // economia accesa come nella partita pubblica (forza da commercio nelle schede)
    bindControls();
    try {
      ultimo = await getJSON("dati/ultimo.json");
      if (!/^episodi\/S\d{2}E\d{3}\.json$/.test(String(ultimo.file))) throw new Error("percorso episodio non valido");
      ep = await getJSON("dati/" + ultimo.file);
      if (!valid(ep)) throw new Error("episodio non valido");
    } catch (e) {
      $("#introK").textContent = "SEGNALE ASSENTE";
      $("#introP").textContent = "Non riesco a caricare l'ultimo episodio. Riprova tra qualche minuto.";
      return;
    }
    G.state = P.clone(ep.inizio);
    startCounts = counts();
    G.buildAdj();
    // mappa dell'app (js/map.js): stessa grafica del gioco sul PC
    const tipOf = (id, e) => showTip(id && G.state.owner[id], e ? e.clientX : 0, e ? e.clientY : 0);
    M.init($("#map"), tipOf, tipOf);
    updateBoard(); setMeta();
    const at = new Date(ep.at), fresh = Date.now() - at.getTime() < 20 * 60 * 1000;
    $("#live").classList.toggle("on", fresh); $("#liveTxt").textContent = fresh ? "IN ONDA" : "REPLAY";
    const ora = at.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    const oggi = at.toDateString() === new Date().toDateString();
    // bandiere pronte prima di partire (al massimo 6 secondi di attesa): niente mappa che si riempie a pezzi
    $("#introK").textContent = "CARICAMENTO BANDIERE…";
    await preloadFlags(6000);
    M.rebuild(); // disegna gli imperi a bandiere già pronte (senza, la mappa restava vuota fino al primo scontro)
    $("#introK").textContent = `STAGIONE ${ep.stagione} · EPISODIO ${ep.episodio} · ${oggi ? "OGGI" : at.toLocaleDateString("it-IT", { day: "numeric", month: "short" })} ALLE ${ora}`;
    $("#bWatch").disabled = false; $("#bMap").disabled = false;
    $("#bWatch").focus();
    tickNext(); setInterval(tickNext, 1000); setInterval(checkNew, 5 * 60 * 1000);
  }
  start();
})();
