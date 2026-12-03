// Alea Mundi pubblico — il "regista": scarica l'ultimo episodio e lo riproduce sulla mappa.
// Tutto il testo va in pagina con textContent (mai HTML costruito dai dati).
(function () {
  "use strict";
  const NOME = "Alea Mundi"; // nome del gioco: un solo punto da cambiare (scelto da Andrea il 13/11/2026)
  const GD = window.GD, G = GD.game, M = GD.map, P = window.GD_PATCH, META = GD.META;
  const $ = (s) => document.querySelector(s);

  // ---------- lingua: italiano o inglese (scelta salvata, altrimenti quella del browser) ----------
  // Il motore scrive in italiano: in inglese nomi, notizie e casus belli passano dal traduttore (web/js/en.js).
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en" && window.GD_EN ? window.GD_EN : null;
  const L = (it, en) => (EN ? en : it); // testo dell'interfaccia
  const regioni = window.GD_REGIONI_VISIBILI;
  const territoriVisibili = (ids) => regioni.territori(META, G.state.owner, ids);
  const territoriDi = (o) => territoriVisibili(G.ownedBy(o));
  const contaTerritori = (o) => territoriDi(o).length;
  const ra = () => { const c = counts(); return G.ranking("count").map((r) => ({ ...r, count: c[r.o] || 0 })).sort((a, b) => b.count - a.count || b.pop - a.pop); };
  const storico = () => {
    const puntuale = G.state.hist?.at(-1)?.[0];
    return (G.state.hist || []).flatMap(([r, , visibili]) => visibili ? [[r, visibili]] : r === puntuale && r === G.state.round - 1 ? [[r, counts()]] : []);
  };
  const distacchi = new Set(["secession", "revolt", "civil", "exit", "indipendenza", "associato"]);
  const T = (s, e) => {
    const t = e?.pubblico ?? (e?.k && distacchi.has(e.k) ? s : regioni.testo(META, G.state?.owner || {}, s));
    return EN && t ? EN.t(t) : t;
  };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const TOUCH = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nameIt = G.name.bind(G), origIt = G.origName.bind(G);
  if (EN) { G.name = (o) => EN.nome(nameIt(o)); G.origName = (id) => EN.nome(origIt(id)); } // anche mappa e pannelli
  const NP = (o) => (EN ? EN.P(nameIt(o)) : G.name(o)); // nome dentro una frase ("the Federal Republic of…")
  // (solo nell'interfaccia: il motore e le notizie usano il nome vero)
  const sedeTrasferita = (o) => {
    const st = G.state, sede = st?.seat?.[o], capitale = st?.exile?.[o];
    return sede && capitale && st.owner[sede] === o && st.owner[capitale] !== o;
  };
  const LOC = L("it-IT", "en-GB");

  // ---------- utilità ----------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  GD.flagView = function (src, cls = "flag", alt = "") {
    const slot = el("span", cls + " flag-slot");
    const image = el("img");
    image.alt = alt;
    image.decoding = "async";
    image.loading = "lazy";
    if (src) image.src = src;
    slot.append(image);
    // bandiere sagomate: la cornice segue il disegno, non il rettangolo
    const fe = src && GD.map && GD.map.flagEntry ? GD.map.flagEntry(src) : null;
    if (fe) {
      const segna = () => { if (fe.sagoma) slot.classList.add("sagoma"); };
      if (fe.ready) segna(); else fe.img.addEventListener("load", segna, { once: true });
    }
    return slot;
  };
  function flagImg(o, cls) { return GD.flagView(G.flagSrc(o), cls); }
  const dec = (s) => (EN ? s : s.replace(".", ","));
  const fmtPop = (n) => (n >= 1e9 ? dec((n / 1e9).toFixed(2)) + L(" Mld", " bn") : n >= 1e6 ? Math.round(n / 1e6) + " M" : Math.round(n / 1e3) + " k");
  const pad2 = (n) => String(n).padStart(2, "0");
  const govName = (o) => {
    if (G.isNs && G.isNs(o)) return L("Regime nazionalsocialista", "National Socialist regime");
    const g = G.govInfo(G.gov(o)).n || "";
    return EN ? EN.gov(g) : g;
  };
  const sistemaGov = () => L("Sistema di governo", "Governing system");
  const terr = (n) => n + " " + (n === 1 ? L("territorio", "territory") : L("territori", "territories"));
  const MLD = L("mld", "bn");

  // colore per le barre della classifica: colore medio della bandiera calcolato dalla mappa dell'app
  function colorOf(o) { const h = M.flagAvg && M.flagAvg(o); return h || "#5fd4ff"; }
  // ---------- tempo: pausa e velocità ----------
  let speed = 1, paused = false, skipping = false;
  // passo passo (Andrea 14/11): dopo ogni scontro la riproduzione si ferma, la mappa si esplora liberamente e un
  // pulsante fa partire il passo dopo. Vale per la diretta e per Gioca tu; "AUTO" torna alla TV continua. Scelta salvata.
  let stepMode = true, waiting = false, stepGo = null, lastInfo = "";
  try { stepMode = localStorage.getItem("alea.passo") !== "0"; } catch (e) { /* niente */ }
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
  // L'archivio distingue gli aggiornamenti della diretta dagli episodi.
  const EPI = (c) => ((ep && ep.live) || (ultimo && ultimo.live) ? (c ? L("AGGIORNAMENTO", "UPDATE") : L("aggiornamento", "update")) : c ? L("EPISODIO", "EPISODE") : L("episodio", "episode"));
  // modalità libera (Andrea 13/11): partita personale che va avanti quando vuoi, giocata nel browser con lo stesso
  // codice del server (js/genera.js). Si salva solo su questo dispositivo. Accesso libero per ora: lo sblocco con
  // token o donazione si aggiunge quando Andrea sceglie il servizio di pagamento.
  let libera = null; // { stagione, episodio } quando si gioca in modalità libera
  const FREE_KEY = "alea.libera";
  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-store", credentials: "omit" });
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json();
  }
  function valid(e) { return e && e.v === 1 && e.inizio && e.inizio.owner && Array.isArray(e.passi); }

  // ---------- bandiere composte (Andrea 13/11) ----------
  // Il server disegna le bandiere degli stati nati in partita (server/bandiere.js).
  // L'episodio contiene la tabella chiave → file, con la stessa chiave dell'app.
  const BAND = {};
  let hasLegacyBand = false;
  function setBandiere(e) {
    for (const [k, p] of Object.entries(e?.bandiere || {})) {
      if (typeof p !== "string" || !/^bandiere\/[0-9a-f]{16}\.svg$/.test(p)) continue;
      BAND[k] = "dati/" + p;
      if (k.split("|").length <= 4) hasLegacyBand = true;
    }
  }
  if (!GD.flagLib) GD.flagLib = { size: () => 0, get: () => null };
  if (!GD.flagComp) GD.flagComp = {};
  // prima la bandiera disegnata dal server; se manca (stati nati nella modalità libera) la disegna il generatore dell'app,
  // quando è arrivato (loadGeneratore)
  const compCache = {};
  G.compFlag = function (id) {
    const info = G.compInfo(id);
    if (!info.members.length) return null;
    const name = G.flagName(id), k = G.compKey(name, info);
    if (BAND[k]) return BAND[k];
    const base = info.bandieraUnione ? G.compInfo(id, true) : info;
    const prior = (info.bandieraUnione && (BAND[G.compKey(name, info, "unione-1")] || BAND[G.compKey(name, base)])) ||
      BAND[G.compKey(name, base, 4)] || BAND[G.compKey(name, base, 3)];
    if (prior) return prior;
    if (hasLegacyBand) {
      const earliest = BAND[G.compKey(name, G.legacyCompInfo(id), true)];
      if (earliest) return earliest;
    }
    if (GD.flagComp.render) {
      if (!(k in compCache)) { try { compCache[k] = GD.flagComp.render(GD.flagComp.recipe(name, info)); } catch (e) { compCache[k] = null; } }
      if (compCache[k]) return compCache[k];
    }
    return null;
  };
  // generatore delle bandiere composte (stessi file dell'app): script uno dopo l'altro, una volta sola
  let genP = null;
  function loadGeneratore() {
    if (!genP) genP = ["emblems.js", "armoria-charges.js", "armoria.js", "armoria-bbox.js", "flagderivata-dati.js", "flagderivata.js", "flagderivata-v4.js", "flagcomp.js"].reduce((pr, f) => pr.then(() => new Promise((res) => {
      const s = document.createElement("script"); s.src = "js/" + f; s.async = false; s.onload = res; s.onerror = res; document.head.append(s);
    })), Promise.resolve()).then(() => { if (M.refresh) M.refresh(); });
    return genP;
  }

  // ---------- pannelli ----------
  function counts() { return regioni.conteggi(META, G.state.owner); }
  function updateBoard() {
    renderScommesseLive();
    const rows = ra().slice(0, 5), top = $("#top");
    top.replaceChildren();
    const max = rows.length ? rows[0].count : 1;
    rows.forEach((r, i) => {
      const li = el("li");
      li.append(el("span", "n", String(i + 1)), flagImg(r.o), el("span", "nm", G.name(r.o)), el("span", "v", String(r.count)));
      const bar = el("div", "bar"), fill = el("i"); fill.style.width = Math.round((r.count / max) * 100) + "%"; fill.style.background = colorOf(r.o); bar.append(fill);
      li.append(el("span"), el("span"), bar);
      li.title = `${G.name(r.o)} · ${terr(r.count)} · ${fmtPop(r.pop)} ${L("abitanti", "inhabitants")}`;
      top.append(li);
    });
    $("#nImp").textContent = G.owners().length + L(" in gioco", " in play");
    updateTrade();
    updateHistory();
    updateLeaders();
  }
  // ---------- pannello Leader (js/potenze.js) ----------
  const ESITO = { morto: ["morto", "died"], ritirato: ["ritirato", "retired"], deposto: ["deposto", "deposed"], sostituito: ["sostituito", "replaced"], sconfitto: ["sconfitto", "defeated"] };
  const esito = (x, g) => { const e = ESITO[x]; if (!e) return ""; return EN ? e[1] : (x === "ritirato" ? "si è " : "") + (g ? e[0].replace(/o$/, "a") : e[0]); };
  const carTxt = (c, g) => { const it = G.carName ? G.carName(c, g) : c; return EN ? CAREN[it] || it : it; };
  function updateLeaders() {
    if (openPaneId !== "lead" || !G.state) return;
    $("#ldAnno").textContent = L("ANNO ", "YEAR ") + anno(Math.max(1, G.state.round - 1));
    const now = $("#ldNow"), top = $("#ldTop"), lead = G.state.lead || {};
    now.replaceChildren(); top.replaceChildren();
    for (const r of ra().slice(0, 8)) {
      const l = lead[r.o], li = el("li"), box = el("div"), nm = el("div", "nm"), sub = el("div", "sub");
      if (G.gov(r.o) === "Z") { nm.append(B(sistemaGov())); sub.append(G.name(r.o)); }
      else if (l && l.gov !== "Z") { nm.append(B(l.n), " · "); const c = el("span", l.c, carTxt(l.c, l.g)); sub.append(G.name(r.o) + " · " + L("dal ", "since ") + anno(l.since)); nm.append(c); if (l.plan) sub.append(" · ", el("span", "conq", L(`vuole dominare ${PIANO[l.plan.k][0]}`, `wants to dominate ${PIANO[l.plan.k][1]}`))); }
      else { nm.append(B(G.name(r.o))); sub.append(L("leader non ancora noto", "leader not yet known")); }
      box.append(nm, sub); li.append(flagImg(r.o), box); now.append(li);
    }
    const best = G.leadTop ? G.leadTop(8) : [];
    if (!best.length) top.append(el("li", "noflag", L("Nessuno, per ora.", "Nobody, for now.")));
    for (const x of best) {
      const li = el("li", "noflag"), box = el("div"), nm = el("div", "nm"), sub = el("div", "sub");
      nm.append(B(x.n), " · ", el("span", x.c, carTxt(x.c, x.g)));
      sub.append(`${EN ? EN.nome(x.e) : x.e} · ${anno(x.da)}–${x.a ? anno(x.a) : L("oggi", "today")} · ${L("fino a", "up to")} ${terr(x.pk)}` + (x.x ? " · " + esito(x.x, x.g) : ""));
      if (x.pl) sub.append(" · ", el("span", "conq", L(`voleva ${PIANO[x.pl][0]}`, `wanted ${PIANO[x.pl][1]}`)));
      box.append(nm, sub); li.append(box); top.append(li);
    }
  }
  // pannello Tratte: valore in miliardi, stato (attiva, bloccata da chi, sospesa per guerra)
  const KIND = { mare: L("Mare", "Sea"), terra: L("Terra", "Land"), aria: L("Aria", "Air"), nero: L("Nero", "Black") };
  function routeStatus(t) {
    const s = G.routeState(t);
    if (s === "ok") return [L("attiva", "active"), "ok"];
    if (s === "guerra") return [L("sospesa · guerra", "suspended · war"), "ko"];
    const by = t.x && t.x.by != null ? " · " + G.name(t.x.by) : "";
    const lab = EN ? { blocco: "naval blockade", embargo: "embargo", dirottamento: "hijacking", sabotaggio: "sabotage", calamita: "interrupted", zona: "war zone" } : { blocco: "blocco navale", embargo: "embargo", dirottamento: "dirottamento", sabotaggio: "sabotaggio", calamita: "interrotta", zona: "zona di guerra" };
    return [(lab[s] || s) + by, s === "calamita" ? "mid" : "ko"];
  }
  function updateTrade() {
    const e = G.state.eco, ul = $("#routes");
    ul.replaceChildren();
    if (!e || !e.r.length) { $("#tradeSum").textContent = "—"; ul.append(el("li", "empty", L("Nessuna tratta commerciale", "No trade routes"))); return; }
    let tot = 0;
    for (const t of e.r) if (G.routeState(t) === "ok") tot += t.v;
    $("#tradeSum").textContent = `${tot} ${MLD} · ${e.r.length} ${L("tratte", "routes")}`;
    for (const t of e.r.slice().sort((a, b) => b.v - a.v)) {
      const [txt, cls] = routeStatus(t), li = el("li");
      li.append(el("span", "k " + t.k, KIND[t.k]), el("span", "nm", G.routeName(t) + (t.k === "nero" && t.hn != null ? L(" via ", " via ") + G.name(t.hn) : "")), el("span", "v", t.v + " " + MLD), el("span", "s " + cls, txt));
      li.title = `${G.name(G.state.owner[t.a])} ⇄ ${G.name(G.state.owner[t.b])} · ${t.v} ${L("miliardi l'anno", "billion a year")}`;
      ul.append(li);
    }
  }
  const pct = (m) => (m >= 1 ? "+" : "−") + Math.round(Math.abs(m - 1) * 100) + "%";

  // pannello Storia: territori dei 6 imperi più grandi della stagione, un punto a round (state.hist del motore).
  // Colori = palette dell'app (validata per daltonici sullo sfondo scuro); legenda sempre presente con i valori;
  // passando sul grafico una linea verticale mostra i numeri di quel round.
  const HCOL = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"];
  const SVGNS = "http://www.w3.org/2000/svg";
  const sv = (tag, at) => { const e = document.createElementNS(SVGNS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  function updateHistory() {
    const box = $("#histChart"), leg = $("#histLeg"), read = $("#histRead");
    if (!box || openPaneId !== "hist") return;
    const hist = storico();
    box.replaceChildren(); leg.replaceChildren(); read.textContent = "";
    if (hist.length < 2) { leg.append(el("li", "empty", L("Il grafico si riempie round dopo round.", "The chart fills in round by round."))); return; }
    const peak = {};
    for (const [, s] of hist) for (const o in s) peak[o] = Math.max(peak[o] || 0, s[o]);
    const series = Object.keys(peak).sort((a, b) => peak[b] - peak[a]).slice(0, 6);
    const W = 266, H = 150, pl = 24, pr = 6, pt = 6, pb = 18;
    const r0 = hist[0][0], r1 = hist[hist.length - 1][0], ymax = Math.max(4, ...series.map((o) => peak[o]));
    const X = (r) => pl + ((r - r0) / Math.max(1, r1 - r0)) * (W - pl - pr), Y = (v) => pt + (1 - v / ymax) * (H - pt - pb);
    const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": L("Territori dei 6 imperi più grandi nel tempo", "Territories of the 6 largest empires over time") });
    const step = ymax > 80 ? 40 : ymax > 40 ? 20 : ymax > 20 ? 10 : 5;
    for (let v = 0; v <= ymax; v += step) {
      svg.append(sv("line", { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), stroke: "rgba(255,255,255,0.07)" }));
      const t = sv("text", { x: pl - 4, y: Y(v) + 3, "text-anchor": "end", class: "ax" }); t.textContent = v; svg.append(t);
    }
    const tA = sv("text", { x: pl, y: H - 4, class: "ax" }); tA.textContent = "R" + r0;
    const tB = sv("text", { x: W - pr, y: H - 4, "text-anchor": "end", class: "ax" }); tB.textContent = "R" + r1;
    svg.append(tA, tB);
    series.forEach((o, si) => {
      const first = hist.findIndex(([, s]) => s[o]);
      let last = -1; hist.forEach(([, s], i) => { if (s[o]) last = i; });
      const pts = [];
      for (let i = first; i <= Math.min(hist.length - 1, last + 1); i++) pts.push(X(hist[i][0]).toFixed(1) + "," + Y(hist[i][1][o] || 0).toFixed(1));
      svg.append(sv("path", { d: "M" + pts.join("L"), fill: "none", stroke: HCOL[si], "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
      if (last === hist.length - 1) svg.append(sv("circle", { cx: X(hist[last][0]), cy: Y(hist[last][1][o]), r: 4, fill: HCOL[si], stroke: "#0b1320", "stroke-width": 2 }));
    });
    const hx = sv("line", { y1: pt, y2: H - pb, stroke: "rgba(255,255,255,0.4)", visibility: "hidden" });
    const hit = sv("rect", { x: pl, y: 0, width: W - pl - pr, height: H, fill: "transparent" });
    svg.append(hx, hit);
    box.append(svg);
    // legenda: colore, bandiera, nome, territori adesso (massimo nella stagione)
    const now = counts();
    series.forEach((o, si) => {
      const li = el("li"), chip = el("i"); chip.style.background = HCOL[si];
      li.append(chip, flagImg(o), el("span", "nm", G.name(o)), el("span", "v", now[o] ? String(now[o]) : "—"));
      li.title = `${G.name(o)} · ${L("massimo", "peak")} ${peak[o]}`;
      leg.append(li);
    });
    const show = (i) => {
      const [rr, s] = hist[i];
      hx.setAttribute("x1", X(rr)); hx.setAttribute("x2", X(rr)); hx.setAttribute("visibility", "visible");
      const rows = series.map((o, si) => [si, s[o] || 0, o]).filter((q) => q[1]).sort((a, b) => b[1] - a[1]).slice(0, 3);
      read.textContent = `R${rr} · ` + (rows.length ? rows.map(([, v, o]) => `${G.name(o)} ${v}`).join(" · ") : "—");
    };
    hit.addEventListener("pointermove", (ev) => {
      const b = svg.getBoundingClientRect(), r = r0 + (((ev.clientX - b.left) / b.width) * W - pl) / (W - pl - pr) * (r1 - r0);
      let i = 0; for (let j = 0; j < hist.length; j++) if (Math.abs(hist[j][0] - r) < Math.abs(hist[i][0] - r)) i = j;
      show(i);
    });
    hit.addEventListener("pointerleave", () => { hx.setAttribute("visibility", "hidden"); read.textContent = L("Passa sul grafico per i valori di ogni round", "Hover the chart for each round's values"); });
    read.textContent = L("Passa sul grafico per i valori di ogni round", "Hover the chart for each round's values");
  }
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const SPADE = () => { const s = el("span", "vs"); s.append(" ", ICO("spade"), " "); return s; };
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
  // data della partita (Andrea 14/11): un round = un anno, il round 1 è il 2026; ogni stagione riparte da oggi
  const ANNO0 = 2025, anno = (r) => ANNO0 + r;
  // riquadro di stato in alto (nuova interfaccia 17/11): etichetta piccola sopra, valore grande sotto
  const seg = (k, v) => { const d = el("div", "seg"); d.append(el("small", null, k), el("b", null, v)); return d; };
  function setMeta(r = G.state.round) {
    const rr = Math.min(r, ep.round[1]), m = $("#epMeta");
    m.setAttribute("aria-label", L(`Stagione ${ep.stagione}, ${EPI()} ${ep.episodio}, anno ${anno(rr)}, round ${rr}`, `Season ${ep.stagione}, ${EPI()} ${ep.episodio}, year ${anno(rr)}, round ${rr}`));
    if (libera) { m.replaceChildren(seg(L("La tua partita", "Your game"), "S" + ep.stagione), seg(L("Anno", "Year"), String(anno(rr))), seg("Round", String(rr))); return; }
    if (dir) { const d = dataMondo(); if (m.dataset.d !== d + ep.stagione) { m.dataset.d = d + ep.stagione; m.replaceChildren(seg(L("Stagione", "Season"), String(ep.stagione)), seg(L("Nel mondo", "In the world"), d)); m.setAttribute("aria-label", L(`Stagione ${ep.stagione}, ${d}`, `Season ${ep.stagione}, ${d}`)); } return; }
    m.replaceChildren(seg(L("Stagione", "Season"), String(ep.stagione)), seg(cap(EPI()), String(ep.episodio)), seg(L("Anno", "Year"), String(anno(rr))));
  }
  function setProgress(i) { $("#progBar").style.width = Math.round((i / ep.passi.length) * 100) + "%"; }

  // ---------- scontro: carte, dadi, conteggio ----------
  const fmtN = (n) => dec(String(Math.round(n * 100) / 100));
  // leader al governo (js/potenze.js): "Viktor Volkov · conquistatore · piano: l'Europa"
  const CAREN = { conquistatore: "conqueror", conquistatrice: "conqueror", paranoico: "paranoid", paranoica: "paranoid", opportunista: "opportunist", prudente: "cautious", pacifista: "pacifist" };
  const PIANO = { eu: ["l'Europa", "Europe"], as: ["l'Asia", "Asia"], af: ["l'Africa", "Africa"], am: ["le Americhe", "the Americas"], oc: ["l'Oceania", "Oceania"], mondo: ["il mondo", "the world"] };
  function leaderLine(o) {
    const l = G.leadInfo ? G.leadInfo(o) : null;
    if (!l) return "";
    if (l.sistema) return sistemaGov();
    return `${l.n} · ${EN ? CAREN[l.car] || l.car : l.car}` + (l.plan ? " · " + L(`vuole dominare ${PIANO[l.plan][0]}`, `wants to dominate ${PIANO[l.plan][1]}`) : "");
  }
  let fightOther = {};
  function card(sel, o, atk, mult, allies) {
    const c = $(sel); c.className = "card " + (atk ? "atk" : "def");
    const t = G.totals(o);
    const forza = el("div", "st");
    forza.append(L("Forza militare ", "Military strength "), B("×" + fmtN(mult)), allies ? L(` (con ${allies} alleat${allies > 1 ? "i" : "o"})`, ` (with ${allies} all${allies > 1 ? "ies" : "y"})`) : "");
    c.replaceChildren(flagImg(o), el("div", "role", atk ? L("Attaccante", "Attacker") : L("Difensore", "Defender")), el("div", "nm", G.name(o)),
      el("div", "st", `${govName(o)} · ${terr(contaTerritori(o))} · ${fmtPop(t.pop)} ${L("ab.", "pop.")}`), forza);
    // fattori che spostano la forza: commercio, blocchi, embarghi, fortuna e sventura
    const fx = [], tr = G.ecoMod ? G.ecoMod(o) : 1;
    if (tr > 1) fx.push(L("Commercio ", "Trade ") + pct(tr));
    for (const m of G.activeMods(o)) fx.push((EN ? EN.label(m.label) : m.label) + " " + pct(m.m));
    // fronte comune della coalizione, guerra su più fronti (js/potenze.js)
    const other = atk ? fightOther.d : fightOther.a;
    if (G.pairModInfo && other != null) for (const [lab, v] of G.pairModInfo(o, other)) fx.push((EN ? { "Guerra su più fronti": "Fighting on many fronts", "Fronte comune": "Common front", Mercenari: "Mercenaries" }[lab] : lab) + " " + pct(v));
    if (fx.length) c.append(el("div", "st fx", fx.slice(0, 3).join(" · ")));
    const ld = leaderLine(o);
    if (ld) c.append(el("div", "st ld", ld));
  }
  function stage(n, compatto = false) {
    $("#fight").dataset.stage = String(n);
    $("#stage").textContent = compatto ? (n === 1 ? L("Battaglia", "Battle") : L("Esito", "Outcome")) : (EN ? ["", "I · Declaration of war", "II · Battle", "III · Outcome"] : ["", "I · Dichiarazione di guerra", "II · Battaglia", "III · Esito"])[n];
  }
  // i dadi si confrontano a coppie (il più alto con il più alto): chi vince la coppia guadagna la differenza
  // righe di dadi: prima i 3 di ogni parte, poi quelli degli alleati (bordo tratteggiato, bandiera dell'alleato);
  // con la somma contano i 3 migliori: gli altri restano spenti
  const diceRows = (l) => Math.max(l.A.length + ((l.ax && l.ax.length) || 0), l.D.length + ((l.dx && l.dx.length) || 0));
  // Nella diretta mostriamo soltanto i dadi dell'ultimo lancio che entrano nel punteggio.
  function lancioDecisivo(l) {
    const dadi = (base, extra = [], keep, alleati = []) => {
      if (l.res.length) return { base: base.slice(0, l.res.length), extra: [], alleati: [] };
      return {
        base: base.filter((_, i) => !keep || keep[i]),
        extra: extra.filter((_, i) => !keep || keep[base.length + i]),
        alleati: alleati.filter((_, i) => i < extra.length && (!keep || keep[base.length + i])),
      };
    };
    const a = dadi(l.A, l.ax, l.ka, l.ahelp), d = dadi(l.D, l.dx, l.kd, l.help);
    const res = l.res.map((r, i) => r === "=" && l.val[i] ? "d" : r);
    return { ...l, A: a.base, D: d.base, ax: a.extra, dx: d.extra, ahelp: a.alleati, help: d.alleati, ka: null, kd: null, res };
  }
  function duelRows(l, upto, rolling, appena) {
    const box = $("#duels"); box.replaceChildren();
    const AA = [...l.A, ...(l.ax || [])], DD = [...l.D, ...(l.dx || [])];
    for (let i = 0; i < diceRows(l); i++) {
      const row = el("div", "drow2");
      const shown = i < upto;
      const rnd = () => String(1 + Math.floor(Math.random() * 6));
      const die = (side, arr, keep, helpers, base) => {
        if (i >= arr.length) return el("div", "die none");
        const ally = i >= base, e = el("div", "die " + side + (ally ? " ally" : "") + (rolling && !shown ? " roll" : ""), shown ? String(arr[i]) : rolling ? rnd() : "·");
        if (ally) { const o = helpers[i - base]; e.title = L("Alleato: ", "Ally: ") + G.name(o); const fi = flagImg(o, "aflag"); e.append(fi); }
        if (shown && keep && !keep[i]) e.classList.add("dim");
        if (rolling && !shown && !REDUCE) e.style.setProperty("--r", Math.round(Math.random() * 60 - 30) + "deg");
        if (shown && appena === i + 1 && !REDUCE) e.classList.add("cade"); // appena fermato: rimbalza
        return e;
      };
      const a = die("a", AA, l.ka, l.ahelp || [], l.A.length), d = die("d", DD, l.kd, l.help || [], l.D.length);
      let pip = el("div", "pip", "");
      if (shown && !l.somma && !l.res.length) pip = el("div", "pip", i >= Math.min(l.A.length, l.D.length) ? L("alleato", "ally") : "+");
      else if (shown && !l.somma) {
        const r = l.res[i], v = l.val[i];
        if (r === "a") { a.classList.add("w"); d.classList.add("dim"); pip = el("div", "pip a", "◀ +" + v); }
        else if (r === "d") { d.classList.add("w"); a.classList.add("dim"); pip = el("div", "pip d", "+" + v + " ▶"); }
        else pip = el("div", "pip", L("pari", "draw"));
      }
      row.append(a, pip, d); box.append(row);
    }
  }
  function tally(l, final) {
    const t = $("#tally"); t.replaceChildren();
    if (!final) return;
    const ta = el("div", "ta"), td = el("div", "td");
    const pts = (n) => (n === 1 ? L(" punto × ", " pt × ") : L(" punti × ", " pts × "));
    const calcolo = (dadi, m, totale, bonus) =>
      `(${dadi.join(" + ")}) × ${fmtN(m)}${bonus ? ` + ${dec(bonus.toFixed(2))}` : ""} = ${dec(totale.toFixed(2))}`;
    ta.append(B(fmtN(l.apts)), l.somma ? el("span", "calcolo-somma", calcolo(l.A, l.ma, l.apts, l.sostegno?.a.punti)) : el("span", null, `${fmtN(l.ap)}${pts(l.ap)}${fmtN(l.ma)}`));
    td.append(B(fmtN(l.dpts)), l.somma ? el("span", "calcolo-somma", calcolo(l.D, l.md, l.dpts, l.sostegno?.d.punti)) : el("span", null, `${fmtN(l.dp)}${pts(l.dp)}${fmtN(l.md)}`));
    if (l.apts !== l.dpts) (l.apts > l.dpts ? ta : td).classList.add("win");
    const bar = el("div", "bar"), fill = el("i"), tot = l.apts + l.dpts;
    fill.style.width = (tot ? Math.round((l.apts / tot) * 100) : 50) + "%"; bar.append(fill);
    t.append(ta, el("div", null, L("punteggio", "score")), td, bar);
  }
  async function battle(l, last) {
    // i dadi rotolano e rallentano prima di fermarsi; l'ultimo lancio (quello che decide) va più piano
    const pause = last ? [50, 55, 65, 75, 90, 110, 135, 165, 200] : [55, 65, 80, 100, 130, 165];
    for (const ms of pause) { if (skipping || REDUCE) break; duelRows(l, 0, true); await W(ms); }
    for (let i = 1; i <= diceRows(l); i++) { duelRows(l, i, true, i); await W(last && i === diceRows(l) ? 1100 : 750); }
    tally(l, true);
    if (!last) { await W(900); $("#why").replaceChildren(B(L("Parità", "Stalemate")), L("Le forze si equivalgono: lo scontro riprende", "The forces are evenly matched: fighting resumes")); await W(900); }
  }

  const KIT = { scienza: "Scienza", stretto: "Stretti", prezzo: "Mercati", secession: "Indipendenza", revolt: "Insurrezione", civil: "Guerra civile", merge: "Unione", coup: "Cambio di regime", boom: "Congiuntura favorevole", crisis: "Calamità", crisi: "Crisi di confine", rise: "Proclamazione", fall: "Collasso", election: "Elezioni", govcrisis: "Crisi di governo", war: "Guerra", ally: "Diplomazia", peace: "Pace", truce: "Armistizio", breach: "Violazione dei trattati", fed: "Unificazione", exit: "Secessione", unrest: "Disordini", reborn: "Restaurazione", trade: "Commercio", blockade: "Blocco navale", hijack: "Dirottamento", sabotage: "Sabotaggio", embargo: "Embargo", storm: "Rotte interrotte", tradeclose: "Commercio interrotto", mio: "★ Il tuo paese", nome: "Nuovo nome", viewer: "Intervento degli spettatori", reazione: "Il mondo reagisce", attacco: "Impatto", difesa: "Intercettato", rival: "Rivalità storica", nero: "Mercato nero", plan: "Piano di conquista", coal: "Coalizione", leader: "Al potere", eq: "Guerra fredda", end: "Fine della stagione", epidemia: "Epidemia", nucleare: "Attacco nucleare", leak: "Fuga di notizie", attentato: "Attentato", scoperta: "Scoperta" };
  const KEN = { scienza: "Science", stretto: "Straits", prezzo: "Markets", secession: "Independence", revolt: "Uprising", civil: "Civil war", merge: "Union", coup: "Regime change", boom: "Windfall", crisis: "Calamity", crisi: "Border crisis", rise: "Proclamation", fall: "Collapse", election: "Elections", govcrisis: "Government crisis", war: "War", ally: "Diplomacy", peace: "Peace", truce: "Armistice", breach: "Treaty violation", fed: "Unification", exit: "Secession", unrest: "Unrest", reborn: "Restoration", trade: "Trade", blockade: "Naval blockade", hijack: "Hijacking", sabotage: "Sabotage", embargo: "Embargo", storm: "Routes disrupted", tradeclose: "Trade halted", mio: "★ Your country", nome: "New name", viewer: "Viewers' intervention", reazione: "The world reacts", attacco: "Impact", difesa: "Intercepted", rival: "Historic rivalry", nero: "Black market", plan: "Conquest plan", coal: "Coalition", leader: "In power", eq: "Cold war", end: "End of the season", epidemia: "Epidemic", nucleare: "Nuclear strike", leak: "Leak", attentato: "Assassination", scoperta: "Discovery" };
  // tempo di lettura: più lungo per i testi lunghi; Invio, → o un clic passano subito alla notizia dopo
  const readMs = (s) => Math.max(4500, Math.min(9000, 3000 + 45 * String(s || "").length));
  let newsNext = null;
  async function news(e) {
    const K = EN ? KEN : KIT;
    $("#newsK").textContent = e.kk || L("Ultim'ora · ", "Breaking · ") + (K[e.type] || L("Notizia", "News"));
    $("#newsT").textContent = e.tx || T(e.text, e);
    const espliciti = Array.isArray(e.ids) ? e.ids.filter((id) => META[id]) : [];
    // attentato sventato (Andrea 24/11): evidenziare partenza e arrivo del volo in oro sembrava una conquista. Ora solo la
    // destinazione dove il presidente atterra illeso, in azzurro come le notizie di protezione
    const sventato = e.abbattuto && !e.abbattuto.ok && META[e.abbattuto.a];
    const ids = sventato ? [e.abbattuto.a] : espliciti.length ? espliciti : e.o != null ? G.ownedBy(e.o) : [];
    if (inDiretta() && !e.kk) {
      const id = "notizia:" + JSON.stringify([ep?.id, G.state.round, e.type, e.o, ids, e.text || e.tx]);
      window.GD_ADESSO?.registraNotizia(id, K[e.type] || L("Notizia", "News"), $("#newsT").textContent, ids);
    }
    const ph = window.innerWidth < 760;
    const z = ids.length ? fuoco(ids, REDUCE ? 0 : 800 / speed, { top: ph ? 230 : 190, bottom: ph ? 90 : 110, maxZoom: 10 }) : Promise.resolve();
    const n = $("#news"); n.classList.remove("hidden"); n.style.animation = "none"; void n.offsetWidth; n.style.animation = "";
    const col = sventato ? "#7fc8ff" : e.type === "mio" || e.type === "viewer" || e.type === "reazione" || e.type === "difesa" || e.type === "end" ? "#ffd36b" : ["attacco", "nucleare", "attentato", "plan", "coal", "crisis", "crisi", "epidemia", "war", "breach", "civil", "unrest", "blockade", "hijack", "sabotage", "embargo", "tradeclose"].includes(e.type) ? "#ff6b6b" : ["ally", "peace", "truce", "trade"].includes(e.type) ? "#7fc8ff" : "#ffd36b";
    const pulisci = window.GD_GLOBO?.on ? window.GD_GLOBO.evidenziaNotizia?.(ids, col) : null;
    try {
      await z;
      if (assenza || (e.kk && giroStop)) return;
      if (!pulisci) M.flash(ids, col, 2200 / speed);
      // missili e testate (Andrea 22/11: "molto più veri"): volo dal paese che lancia, impatto o intercettazione in volo;
      // la testata finisce col fungo atomico. Episodi vecchi senza "lancio": impatto da fuori campo, fungo subito
      const la = e.lancio && typeof e.lancio === "object" ? e.lancio : null;
      if (window.GD_FX && ids[0]) {
        if (la && (la.k === "missile" || la.k === "nucleare")) window.GD_FX.lancio(typeof la.da === "string" ? la.da : null, ids[0], la.k, !!la.ok);
        else if (e.type === "attacco") window.GD_FX.lancio(null, ids[0], "missile", true);
        else if (e.type === "nucleare") window.GD_FX.nucleare(ids[0]);
        // attentato all'aereo presidenziale (23/11): esplosione in volo sulla rotta
        if (e.abbattuto && typeof e.abbattuto.a === "string") window.GD_FX.lancio(null, e.abbattuto.a, "missile", false);
      }
      for (const r of e.routes || (e.route ? [e.route] : [])) if (window.GD_ROTTE) window.GD_ROTTE.hot(r, col);
      const ms = readMs($("#newsT").textContent);
      const h = $("#newsH"); h.replaceChildren(el("span", null, TOUCH ? L("tocca per continuare", "tap to continue") : L("Invio per continuare", "Enter to continue")), el("i"));
      if (e.salta) { const b = el("button", "nsalta", L("Salta", "Skip")); b.type = "button"; b.onclick = (ev) => { ev.stopPropagation(); giroStop = true; if (newsNext) newsNext(); }; h.append(b); }
      h.style.setProperty("--nd", ms / speed / 1000 + "s");
      h.lastChild.style.animationPlayState = paused ? "paused" : "running";
      await Promise.race([W(ms), new Promise((res) => { newsNext = res; n.onclick = res; })]);
    } finally {
      newsNext = null; n.onclick = null;
      pulisci?.();
      n.classList.add("hidden");
    }
  }

  // in diretta la telecamera va sull'evento solo se non stai esplorando tu (scheda aperta o mappa toccata da poco)
  let toccata = 0;
  for (const t of ["pointerdown", "wheel", "touchstart"]) addEventListener(t, (e) => { if (e.target && e.target.closest && e.target.closest("#map, #globo")) toccata = Date.now(); }, { passive: true, capture: true });
  function fuoco(ids, ms, opt) {
    if (inDiretta() && (schedaO != null || Date.now() - toccata < 12000)) return Promise.resolve();
    return M.focus(ids, ms, opt);
  }
  // Andrea 24/11: sul riquadro dello scontro un tasto "Vai alla battaglia" porta il globo sul fronte, anche se stavi
  // esplorando altrove. Il fronte in corso lo ricorda M.setFight (vale per diretta, replay e Gioca tu)
  let luogoFight = null;
  {
    const setF = M.setFight.bind(M);
    M.setFight = (x) => {
      luogoFight = x && x.a != null && x.d != null ? x : null;
      const b = document.getElementById("bVaiFight");
      if (b) { b.hidden = !luogoFight; b.textContent = "◎ " + L("Vai alla battaglia", "Go to the battle"); }
      return setF(x);
    };
  }
  function vaiAllaBattaglia() {
    if (!luogoFight) return;
    toccata = 0;
    const { a, d } = luogoFight, pf = window.GD_FX?.puntiConfine(a, d).filter(Boolean);
    if (pf?.length === 2 && window.GD_GLOBO?.on) {
      const dist = window.d3.geoDistance(...pf);
      window.GD_GLOBO.versoCoordinate(pf, REDUCE ? 1 : 600, dist < 0.026 ? Math.min(10, 0.13 / Math.max(dist, 0.013)) : undefined);
    } else M.focus([a, d], REDUCE ? 0 : 600, { top: 100, bottom: Math.max(110, $("#fight").offsetHeight + 25), maxZoom: 9 });
  }
  document.addEventListener("click", (e) => { if (e.target.closest?.("#bVaiFight")) { e.stopPropagation(); vaiAllaBattaglia(); } });
  // applica le differenze di un passo; se cambia l'elenco dei territori in gioco ricalcola i confinanti
  function applyPatch(patch) {
    const n0 = Object.keys(G.state.owner).length;
    const crisi = G.state.crisi, round = G.state.round;
    P.apply(G.state, patch);
    if (Object.keys(G.state.owner).length !== n0) G.buildAdj();
    if (window.GD_ADESSO && (crisi !== G.state.crisi || (crisi && round !== G.state.round))) window.GD_ADESSO.ridisegna();
  }

  // ---------- riproduzione ----------
  // verdetto in tono formale, con i nomi di prima dell'esito
  function verdict(o, wA, nA, nD, compatto = false) {
    const nWin = wA ? nA : nD, nLose = wA ? nD : nA;
    const presi = [...new Set(o.taken.map(M.idVisibile))], n = presi.length;
    if (compatto && n && o.elim && !wA) {
      return [L("Controffensiva", "Counteroffensive"), L("L’intero territorio dell’attaccante passa al difensore", "The defender takes all the attacker’s territory")];
    }
    if (EN) {
      const what = n > 1 ? `${n} territories of ${nLose}` : n ? nomeT(presi[0]) : "";
      if (!n && o.hold) return ["Stalemate on the front", `${cap(nA)} wins the battle but the front holds`];
      if (!n) return ["Offensive repelled", `${cap(nD)} holds its positions`];
      if (o.elim) return [`${cap(nLose)} capitulates`, wA ? `${cap(nWin)} annexes its entire territory` : `The counteroffensive of ${nWin} overwhelms the aggressor`];
      return wA ? [`Victory for ${nWin}`, `${cap(nWin)} annexes ${what}`] : [`Counteroffensive by ${nWin}`, `${cap(nWin)} occupies ${what}`];
    }
    const Sg = (x) => cap(G.sog(x)), Di = (x) => G.pa("di", x), v = (x, s, p) => (G.plur(x) ? p : s);
    const what = n > 1 ? `${n} territori ${Di(nLose)}` : n ? G.sog(nomeT(presi[0])) : "";
    if (!n && o.hold) return [`Stallo al fronte`, `${Sg(nA)} ${v(nA, "vince", "vincono")} la battaglia ma il fronte regge`];
    if (!n) return [`Offensiva respinta`, `${Sg(nD)} ${v(nD, "mantiene", "mantengono")} le proprie posizioni`];
    if (o.elim) return [`${Sg(nLose)} ${v(nLose, "capitola", "capitolano")}`, wA ? `${Sg(nWin)} ne ${v(nWin, "annette", "annettono")} l'intero territorio` : `La controffensiva ${Di(nWin)} travolge l'aggressore`];
    return wA ? [`Vittoria ${Di(nWin)}`, `${Sg(nWin)} ${v(nWin, "annette", "annettono")} ${what}`] : [`Controffensiva ${Di(nWin)}`, `${Sg(nWin)} ${v(nWin, "occupa", "occupano")} ${what}`];
  }
  // fronte e posta in palio: da quale territorio parte l'attacco, verso quale, e quanto si perde
  // (con la conquista a pezzi chi perde cede tutto il blocco, e tutto l'impero se nel blocco c'è la capitale)
  function front(f) {
    const gA = f.posta ? f.posta.attacco : G.takeBlock(f.d, f.do), gD = f.posta ? f.posta.difesa : G.repelTake(f);
    const all = (lst, o) => lst.length === G.ownedBy(o).length && lst.length > 1;
    const what = (lst, o) => {
      const n = new Set(lst.map(M.idVisibile)).size;
      return all(lst, o) ? L(`tutto l'impero (${terr(n)})`, `the whole empire (${terr(n)})`) : terr(n);
    };
    const tn = nomeT;
    const d = el("div", "fr");
    d.append(B(L("Fronte", "Front")), `${tn(f.a)} → ${tn(f.d)}`, el("br"),
      B(L("In palio", "At stake")), L(`se vince l'attaccante ${what(gA, f.do)} · se vince il difensore ${what(gD, f.ao)}`, `if the attacker wins ${what(gA, f.do)} · if the defender wins ${what(gD, f.ao)}`));
    return d;
  }
  // Andrea 23/11: entrambi i fronti hanno lanci e verdetto consultabili. La scelta cambia solo l'inquadratura.
  const dadiFronte = (p, compatto) => {
    const ultimoLancio = p.lanci.at(-1);
    const l = compatto ? lancioDecisivo(ultimoLancio) : ultimoLancio;
    const dx = [...l.D, ...(l.dx || [])], ax = [...l.A, ...(l.ax || [])];
    return L(`Dadi ${ax.join(" · ")} contro ${dx.join(" · ")}`, `Dice ${ax.join(" · ")} vs ${dx.join(" · ")}`);
  };
  const voceFronte = (p, compatto) => {
    const [a, d] = [NP(p.f.ao), NP(p.f.do)];
    const titolo = `${nomeT(p.f.a)} → ${nomeT(p.f.d)}`;
    const [esito, testo] = verdict(p.out, p.out.win === p.f.ao, a, d, compatto);
    return { a, d, titolo, esito, testo, dadi: dadiFronte(p, compatto) };
  };
  function scegliFronte(passo, compatto) {
    const fronti = [passo, passo.altroFronte], voci = fronti.map((p) => voceFronte(p, compatto));
    const box = $("#frontiLive"), fight = $("#fight"), opzioni = el("div", "opzioni");
    const h = el("strong", null, L("Due fronti simultanei", "Two simultaneous fronts"));
    const dettaglio = el("p", null, L("Scegli il fronte da seguire.", "Choose a front to follow."));
    dettaglio.setAttribute("aria-live", "polite");
    let indice = 0, fase = "scelta", scelto;
    const click = new Promise((res) => { scelto = res; });
    const pulsanti = voci.map((v, i) => {
      const b = el("button", null, v.titolo); b.type = "button";
      b.setAttribute("aria-pressed", String(i === 0));
      b.onclick = () => {
        if (fase === "scelta") { indice = i; scelto(); }
        if (fase === "esiti") mostraEsito(i);
      };
      return b;
    });
    const seleziona = (i) => pulsanti.forEach((b, j) => b.setAttribute("aria-pressed", String(i === j)));
    function mostraEsito(i) {
      seleziona(i);
      dettaglio.textContent = `${voci[i].dadi}. ${voci[i].testo}`;
    }
    opzioni.append(...pulsanti);
    box.replaceChildren(h, opzioni, dettaglio); box.hidden = false;
    fight.classList.remove("hidden"); fight.classList.add("fronti-scelta");
    return {
      async avvia() {
        await Promise.race([click, W(compatto ? 1500 : 3200)]);
        fase = "dadi"; fight.classList.remove("fronti-scelta"); seleziona(indice);
        pulsanti.forEach((b, i) => {
          b.disabled = true;
          b.append(el("small", null, i === indice ? L("In primo piano", "On screen") : L("In contemporanea", "Simultaneous")));
        });
        dettaglio.textContent = "";
        return { p: fronti[indice], altro: fronti[1 - indice], voci };
      },
      esiti() {
        fase = "esiti";
        pulsanti.forEach((b, i) => {
          b.disabled = false; b.replaceChildren(voci[i].titolo, el("small", null, voci[i].esito));
        });
        mostraEsito(1 - indice);
      },
      chiudi() { box.hidden = true; box.replaceChildren(); fight.classList.remove("fronti-scelta"); },
    };
  }
  async function playFight(passo) {
    const compatto = inDiretta();
    const doppio = passo.altroFronte ? scegliFronte(passo, compatto) : null;
    const { p, altro, voci } = doppio ? await doppio.avvia() : { p: passo };
    const f = p.f, l = p.lanci[p.lanci.length - 1];
    const help = (l.help && l.help.length) || 0;
    // I · dichiarazione di guerra
    stage(1, compatto);
    $("#fight").classList.remove("hidden");
    fightOther = { a: f.ao, d: f.do };
    card("#cardA", f.ao, true, l.ma, (l.ahelp && l.ahelp.length) || 0); card("#cardD", f.do, false, l.md, help);
    $("#duels").replaceChildren(); tally(l, false);
    const viol = L("Violazione dei trattati", "Treaty violation");
    $("#why").replaceChildren(...(f.bis ? [B(L("Secondo attacco", "Second strike")), f.altro ? L(`Forte della vittoria, ${G.name(f.ao)} apre subito un nuovo fronte`, `Emboldened by victory, ${NP(f.ao)} opens a new front at once`) : L(`${G.name(f.ao)} non si ferma e attacca subito di nuovo`, `${cap(NP(f.ao))} does not stop and strikes again at once`)] : f.why ? [B(f.breach ? viol : "Casus belli"), T(f.why)] : f.breach ? [B(viol), L(`${G.name(f.ao)} rompe gli accordi con ${G.name(f.do)}`, `${cap(NP(f.ao))} breaks its agreements with ${NP(f.do)}`)] : []));
    $("#why").append(front(f));
    say(f.bis && f.altro ? L(`${G.name(f.ao)} attacca anche ${G.name(f.do)}`, `${NP(f.ao)} also attacks ${NP(f.do)}`) : f.bis ? L(`${G.name(f.ao)} attacca di nuovo ${G.name(f.do)}`, `${NP(f.ao)} strikes ${NP(f.do)} again`) : L(`${G.name(f.ao)} attacca ${G.name(f.do)}`, `${NP(f.ao)} attacks ${NP(f.do)}`));
    M.setFight({ a: f.a, d: f.d });
    if (window.GD_FX) window.GD_FX.inizio(f.a, f.d, { vinceA: p.out && p.out.win === f.ao }); // artiglieria, armata e fumo sul fronte (web/js/battaglia.js): l'esito è già noto e la scena lo racconta
    const inquadratura = f.locale ? [f.a, f.d] : [...G.takeBlock(f.a, f.ao), ...G.takeBlock(f.d, f.do)];
    await fuoco(inquadratura, REDUCE ? 0 : (compatto ? 650 : 1100) / speed, { top: 80, bottom: window.innerWidth < 760 ? 300 : 280, maxZoom: 14 });
    if (compatto) {
      if (!REDUCE) await W(300);
      const decisivo = lancioDecisivo(l);
      duelRows(decisivo, diceRows(decisivo), false);
      tally(decisivo, true);
    } else {
      await W(2800);
      stage(2);
      for (let i = 0; i < p.lanci.length; i++) await battle(p.lanci[i], i === p.lanci.length - 1);
      await W(1800);
    }
    // III · esito (nomi presi prima: chi vince può ereditare il nome dell'impero sconfitto)
    const nA = NP(f.ao), nD = NP(f.do);
    const o = p.out, wA = o.win === f.ao, nLose = wA ? nD : nA;
    const esiti = altro ? [o, altro.out] : [o];
    const rects = M.snapshot(altro ? [f.a, f.d, altro.f.a, altro.f.d] : [f.a, f.d]);
    applyPatch(passo.patch);
    M.rebuild();
    M.conquestFrom(esiti.flatMap((x) => x.taken), Object.assign({}, ...esiti.map((x) => x.prev)), rects, 1000 / speed, { origine: wA ? f.a : f.d, contro: !wA });
    if (window.GD_FX) window.GD_FX.esito({ taken: o.taken, vinto: wA, elim: o.elim });
    const fb = $("#fight"); fb.classList.remove("colpo"); void fb.offsetWidth; fb.classList.add("colpo"); // il verdetto arriva con un colpo secco
    $("#cardA").classList.add(wA ? "win" : "lose"); $("#cardD").classList.add(wA ? "lose" : "win");
    const [vh, vs] = verdict(o, wA, nA, nD, compatto);
    const vincitore = wA ? nA : nD;
    const intestazione = compatto
      ? L(`Vittoria per ${vincitore}`, `${cap(vincitore)} wins`)
      : vh;
    $("#vHead").textContent = intestazione; $("#vSub").textContent = vs;
    lastInfo = intestazione + " — " + vs;
    say(intestazione + ". " + vs);
    stage(3, compatto);
    if (doppio) {
      doppio.esiti();
      for (const v of voci) {
        roundLog.f.push([cap(v.a), cap(v.d), `${v.titolo}. ${v.dadi}. ${v.testo}`]);
        feed(G.state.round, [B(v.titolo), ` · ${compatto ? v.testo : v.esito} · ${v.dadi}`]);
      }
    } else {
      roundLog.f.push([cap(nA), cap(nD), vs]);
      if (compatto) feed(G.state.round, [B(cap(nA)), SPADE(), B(cap(nD)), ` · ${vs}`]);
      else feed(G.state.round, [B(cap(nA)), SPADE(), B(cap(nD)), o.taken.length ? (wA ? L(" · annessione", " · annexation") : L(" · controffensiva", " · counteroffensive")) : o.hold ? L(" · stallo al fronte", " · stalemate") : L(" · offensiva respinta", " · offensive repelled")]);
    }
    if (o.elim) feed(G.state.round, [B(cap(EN ? nLose : G.sog(nLose))), EN ? " capitulates" : G.plur(nLose) ? " capitolano" : " capitola"], "ev");
    updateBoard(); setMeta();
    await W(compatto ? (doppio ? 3600 : 2300) : (doppio ? 5100 : 3500));
    for (const x of esiti) {
      await mioDopo(x);
      for (const e of (x.dip || []).filter((d) => !d.minor)) { roundLog.e.push(T(e.text)); feed(G.state.round, [T(e.text)], "ev"); await news(e, 3000); }
      if (x.fall) { M.rebuild(); roundLog.e.push(T(x.fall.text)); feed(G.state.round, [T(x.fall.text)], "ev"); await news(x.fall); }
      if (x.asc) { M.rebuild(); roundLog.e.push(T(x.asc.text)); feed(G.state.round, [T(x.asc.text)], "ev"); await news(x.asc, 3000); }
    }
    doppio?.chiudi();
    $("#fight").classList.add("hidden");
    M.setFight(null);
    if (window.GD_FX) window.GD_FX.stop();
    await W(compatto ? 150 : 500);
  }
  // interventi degli spettatori: in onda prima dei round
  async function playSpettatori(p) {
    applyPatch(p.patch);
    M.rebuild(); updateBoard();
    for (const e of p.eventi || []) { feed(G.state.round, [T(e.text)], "ev"); roundLog.e.push(T(e.text)); await news(e); }
  }
  async function playRound(p, last) {
    applyPatch(p.patch);
    M.rebuild();
    updateBoard(); setMeta(p.round);
    const evs = (p.eventi || []).filter((e) => !e.minor);
    // le notizie di commercio non tolgono spazio a guerre e rivoluzioni: se sono più d'una diventano un solo dispaccio
    const tr = evs.filter((e) => e.type === "trade"), other = evs.filter((e) => e.type !== "trade");
    const show = other.slice(0, tr.length > 1 ? 4 : 5);
    if (tr.length === 1) show.push(tr[0]);
    else if (tr.length > 1) show.push({ type: "trade", tx: L(`${tr.length} accordi commerciali: `, `${tr.length} trade deals: `) + tr.slice(0, 3).map((e) => T(e.text)).join(" · ") + (tr.length > 3 ? " …" : ""), ids: [...new Set(tr.flatMap((e) => (e.o != null ? G.ownedBy(e.o) : [])))], routes: tr.map((e) => e.route).filter(Boolean) });
    for (const e of evs) feed(p.round, [T(e.text)], "ev");
    for (const e of show) await news(e);
    await mioDopo(null);
    if (show.length) await M.home(REDUCE ? 0 : 700 / speed);
    for (const e of evs) roundLog.e.push(T(e.text));
    lastInfo = L(`Fine del round ${p.round} (${anno(p.round)})`, `End of round ${p.round} (${anno(p.round)})`) + (evs.length ? " · " + L(`${evs.length} notizie`, `${evs.length} news`) : "");
    if (!last) await roundCard(p.round); else roundLog = { f: [], e: [] }; // dopo l'ultimo round c'è già il riepilogo
    setMeta();
  }

  // ---------- scheda di fine round ----------
  // raccoglie battaglie ed eventi del round; alla fine del round li mostra per qualche secondo (Andrea 13/11:
  // "aumenterei lo spazio tra i 3 round per far leggere cosa è successo"); un clic o un tasto la chiude prima
  let roundLog = { f: [], e: [] };
  async function roundCard(round) {
    const f = roundLog.f, e = roundLog.e;
    roundLog = { f: [], e: [] };
    if (skipping || (!f.length && !e.length)) return;
    $("#rcK").textContent = L(`FINE DEL ROUND ${round} · ANNO ${anno(round)}`, `END OF ROUND ${round} · YEAR ${anno(round)}`);
    $("#rcH").textContent = L("Il punto della situazione", "Situation report");
    $("#rcA").textContent = L("Battaglie", "Battles"); $("#rcB").textContent = L("Eventi", "Events");
    const uf = $("#rcF"), ue = $("#rcE");
    uf.replaceChildren(...(f.length ? f.map(([a, d, out]) => { const li = el("li"); li.append(B(a), SPADE(), B(d), el("span", null, " — " + out)); return li; }) : [el("li", null, L("Nessuna battaglia", "No battles"))]));
    ue.replaceChildren(...(e.length ? e.slice(0, 8).map((t) => el("li", null, t)) : [el("li", null, L("Nessun evento di rilievo", "No major events"))]));
    $("#rcN").textContent = L(`Prossimo: round ${round + 1} · ${TOUCH ? "tocca" : "clic"} per continuare`, `Next: round ${round + 1} · ${TOUCH ? "tap" : "click"} to continue`);
    const card = $("#roundCard");
    card.classList.remove("hidden");
    let stop;
    const clicked = new Promise((res) => { card.onclick = res; stop = (e) => { if ([" ", "Enter", "Escape"].includes(e.key)) { e.preventDefault(); res(); } }; window.addEventListener("keydown", stop); });
    // passo passo: resta aperta finché non la chiudi tu
    await Promise.race([W(stepMode ? Infinity : Math.min(11000, 4000 + 1100 * (f.length + Math.min(8, e.length)))), clicked]);
    window.removeEventListener("keydown", stop);
    card.onclick = null;
    card.classList.add("hidden");
    await W(300);
  }

  let playing = false;
  async function play() {
    if (playing || !ep || (dir && !libera)) return; // mondo sempre acceso: niente replica dei turni
    playing = true; skipping = false; paused = false; setPauseBtn(); closeScheda();
    document.body.classList.add("playing");
    resetToStart();
    for (let i = 0; i < ep.passi.length; i++) {
      const p = ep.passi[i];
      if (skipping) { applyPatch(p.patch); continue; }
      if (p.k === "scontro") await playFight(p);
      else if (p.k === "spettatori") await playSpettatori(p);
      else await playRound(p, i === ep.passi.length - 1);
      setProgress(i + 1);
      if (stepMode && !skipping && i < ep.passi.length - 1) await stepWait(i);
    }
    finish();
  }

  // ---------- passo passo ----------
  // barra in basso: cosa è appena successo + pulsante per il passo dopo; intanto mappa, schede e pannelli sono liberi
  function stepBar(k, info, label, go) {
    $("#sbK").textContent = k; $("#sbI").textContent = info; $("#sbGo").textContent = label;
    $("#sbGo").onclick = go;
    $("#stepBar").classList.remove("hidden");
    $("#sbGo").focus({ preventScroll: true });
  }
  function stepHide() { $("#stepBar").classList.add("hidden"); $("#sbGo").onclick = null; }
  // etichetta del prossimo passo: "Scontro 2 di 3 · round 14", "Notizie di fine round 14"
  function nextLabel(i) {
    const nx = ep.passi[i + 1], R = G.state.round;
    if (nx.k === "scontro") {
      if (nx.altroFronte) return L(`▶ Due fronti simultanei · round ${R}`, `▶ Two simultaneous fronts · round ${R}`);
      let n = 1;
      for (let j = i; j >= 0 && ep.passi[j].k === "scontro"; j--) n += ep.passi[j].altroFronte ? 2 : 1;
      return L(`▶ Scontro ${n} di ${G.settings.fightsPerRound} · round ${R}`, `▶ Battle ${n} of ${G.settings.fightsPerRound} · round ${R}`);
    }
    if (nx.k === "fineRound") return L(`▶ Notizie di fine round ${nx.round}`, `▶ End of round ${nx.round} news`);
    return L("▶ Continua", "▶ Continue");
  }
  function stepWait(i) {
    return new Promise((res) => {
      waiting = true;
      stepGo = () => { waiting = false; stepGo = null; stepHide(); closeScheda(); res(); };
      stepBar(L("Esplora la mappa, poi continua", "Explore the map, then continue"), lastInfo || "", nextLabel(i), () => stepGo && stepGo());
      setPauseBtn();
    });
  }
  // Gioca tu, tra un round e l'altro: barra con il round successivo
  function freeBar() {
    if (!libera || playing) return;
    if (libera.scenario) { scenarioBar(); return; }
    const R = G.state.over ? 1 : G.state.round;
    stepBar(L(`La tua partita · stagione ${libera.stagione}`, `Your game · season ${libera.stagione}`), L("Esplora la mappa quanto vuoi", "Explore the map as long as you like"),
      G.state.over ? L("▶ Nuovo mondo", "▶ New world") : L(`▶ Gioca il round ${R}`, `▶ Play round ${R}`), () => { stepHide(); freeNext(); });
  }
  function setMode(v, quiet) {
    stepMode = v;
    const b = $("#bMode"); b.textContent = v ? L("PASSO", "STEP") : "AUTO"; b.setAttribute("aria-pressed", String(v));
    b.title = v ? L("Passo passo: ti fermi dopo ogni scontro (A per cambiare)", "Step by step: pause after every battle (A to switch)") : L("Automatico: l'episodio scorre da solo (A per cambiare)", "Automatic: the episode plays on its own (A to switch)");
    if (!quiet) try { localStorage.setItem("alea.passo", v ? "1" : "0"); } catch (e) { /* niente */ }
    if (!v && stepGo) stepGo();
  }
  function resetToStart() {
    roundLog = { f: [], e: [] };
    G.state = P.clone(ep.inizio);
    mioPrima = mioInizio = mioOk() ? G.state.owner[mio] : null;
    startCounts = counts();
    G.buildAdj(); M.rebuild(); M.home(0);
    $("#feed").replaceChildren(); updateBoard(); setMeta(); setProgress(0);
  }
  // ---------- bollettino di guerra: ogni 105 round (una settimana di episodi) ----------
  const SETT = 105;
  const eventiIstituzionali = new Set(["autonomia", "associato", "indipendenza", "blocco"]);
  const nomeBlocco = (s) => EN ? s.split(" · ").map(EN.nome).join(" · ") : s;
  const suffissoBlocco = (s) => s ? " · " + nomeBlocco(s) : "";
  Object.assign(KIT, { autonomia: "Autonomia", associato: "Stato associato", indipendenza: "Indipendenza", blocco: "Blocchi" });
  Object.assign(KEN, { autonomia: "Autonomy", associato: "Associated state", indipendenza: "Independence", blocco: "Blocs" });
  function bollettino() {
    if (!ep || ep.fine || !G.state.hist) return null;
    const k = Math.floor(ep.round[1] / SETT);
    if (k < 1 || ep.round[0] > k * SETT) return null;
    return calcBo(k, (k - 1) * SETT, k * SETT);
  }
  function calcBo(k, r0, r1) {
    const H = storico();
    if (!H || !H.length) return null;
    const at = (r) => { let x = H[0]; for (const h of H) if (h[0] <= r) x = h; return x ? x[1] : {}; };
    const a = at(r0 || 1), b = at(r1);
    const ids = new Set([...Object.keys(a), ...Object.keys(b)]), d = [];
    for (const o of ids) d.push([o, (b[o] || 0) - (a[o] || 0), a[o] || 0, b[o] || 0]);
    const sale = d.filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 3);
    const crolla = d.filter((x) => x[1] < 0 && x[2] >= 5).sort((x, y) => x[1] - y[1]).slice(0, 3);
    // i più pericolosi: impero di oggi (almeno 4 territori) pesato per carattere e piano di conquista
    const CW = { conq: 2, para: 1.4, opp: 1.1, prud: 0.6, paci: 0.3 }, cnt = counts(), LD = G.state.lead || {};
    const lead = Object.keys(LD).filter((o) => (cnt[o] || 0) >= 4 && LD[o].gov !== "Z" && G.gov(o) !== "Z").map((o) => Object.assign({ o }, LD[o], { pl: LD[o].plan ? LD[o].plan.k : null }))
      .sort((x, y) => cnt[y.o] * (CW[y.c] || 1) * (y.pl ? 1.5 : 1) - cnt[x.o] * (CW[x.c] || 1) * (x.pl ? 1.5 : 1)).slice(0, 3);
    const ch = (G.state.chron || []).filter((c) => c.r > r0 && c.r <= r1);
    const n = (kk, re) => ch.filter((c) => c.k === kk && (!re || re.test(c.t))).length;
    const istituzioni = ch.filter((c) => eventiIstituzionali.has(c.k)).slice(-4).reverse();
    return { k, r0, r1, sale, crolla, lead, istituzioni, coal: n("coal", /^(Grande|Nasce)/), piani: n("plan"), fredde: n("eq") };
  }
  async function showBollettino(bo) {
    $("#boK").textContent = bo.giorno ? L(`GIORNO ${bo.k} DELLA STAGIONE · ANNI ${anno(bo.r0 + 1)}–${anno(bo.r1)}`, `DAY ${bo.k} OF THE SEASON · YEARS ${anno(bo.r0 + 1)}–${anno(bo.r1)}`) : L(`SETTIMANA ${bo.k} · ANNI ${anno(bo.r0 + 1)}–${anno(bo.r1)}`, `WEEK ${bo.k} · YEARS ${anno(bo.r0 + 1)}–${anno(bo.r1)}`);
    $("#boH").textContent = bo.giorno ? L("Bollettino del giorno", "Daily bulletin") : L("Bollettino di guerra", "War bulletin");
    $("#boA").textContent = L("Chi sale", "Rising"); $("#boB").textContent = L("Chi crolla", "Falling"); $("#boC").textContent = L("I leader più pericolosi", "The most dangerous leaders");
    const row = (x, plus) => { const li = el("li"); li.append(B(G.name(x[0])), ` ${plus ? "+" : "−"}${Math.abs(x[1])}`, el("small", null, x[2] ? `${x[2]} → ${terr(x[3])}` : L(`nasce e arriva a ${terr(x[3])}`, `born, now ${terr(x[3])}`))); return li; };
    $("#boSale").replaceChildren(...(bo.sale.length ? bo.sale.map((x) => row(x, true)) : [el("li", null, "—")]));
    $("#boCrolla").replaceChildren(...(bo.crolla.length ? bo.crolla.map((x) => row(x, false)) : [el("li", null, "—")]));
    $("#boLead").replaceChildren(...(bo.lead.length ? bo.lead.map((x) => { const li = el("li"); li.append(B(x.n), ` (${carTxt(x.c, x.g)})`, el("small", null, G.name(x.o) + " · " + terr(contaTerritori(x.o)) + (x.pl ? " · " + L(`vuole dominare ${PIANO[x.pl][0]}`, `wants to dominate ${PIANO[x.pl][1]}`) : ""))); return li; }) : [el("li", null, "—")]));
    $("#boNum").textContent = L(`Coalizioni nate: ${bo.coal} · piani di conquista annunciati: ${bo.piani} · guerre fredde: ${bo.fredde}`, `Coalitions formed: ${bo.coal} · conquest plans announced: ${bo.piani} · cold wars: ${bo.fredde}`);
    if (bo.giorno && bo.istituzioni.length) {
      const lista = el("ul", "bo-istituzioni");
      for (const c of bo.istituzioni) lista.append(el("li", null, T(c.t)));
      $("#boNum").append(lista);
    }
    const top = bo.sale[0], giu = bo.crolla[0];
    return mostraBo(L(`Alea Mundi, ${bo.giorno ? `giorno ${bo.k}` : `settimana ${bo.k}`}: ${top ? `sale ${G.name(top[0])} (+${top[1]})` : "mondo fermo"}${giu ? `, crolla ${G.name(giu[0])} (${giu[1]})` : ""}.`, `Alea Mundi, ${bo.giorno ? `day ${bo.k}` : `week ${bo.k}`}: ${top ? `${NP(top[0])} rises (+${top[1]})` : "a quiet world"}${giu ? `, ${NP(giu[0])} falls (${giu[1]})` : ""}.`));
  }
  // il riquadro del bollettino (anche fine stagione e albo d'oro): tasto Condividi, si chiude con un tocco o da solo
  async function mostraBo(testo) {
    $("#boN").textContent = TOUCH ? L("tocca per continuare", "tap to continue") : L("clic o Invio per continuare", "click or Enter to continue");
    let sh = $("#boShare");
    if (!sh) { sh = el("button", "boshare"); sh.id = "boShare"; sh.type = "button"; $("#boN").before(sh); }
    sh.replaceChildren(ICO("freccia"), L("Condividi", "Share"));
    sh.onclick = async (ev) => {
      ev.stopPropagation();
      const url = location.origin + location.pathname, t = testo + " " + url;
      try { if (navigator.share) await navigator.share({ title: "Alea Mundi", text: testo, url }); else { await navigator.clipboard.writeText(t); sh.replaceChildren(ICO("ok"), L("Copiato", "Copied")); } } catch (e) { /* annullato */ }
    };
    const box = $("#bollettino");
    box.classList.remove("hidden");
    let stop;
    await new Promise((res) => { box.onclick = res; stop = (e) => { if ([" ", "Enter", "Escape"].includes(e.key)) { e.preventDefault(); res(); } }; window.addEventListener("keydown", stop); if (!stepMode) setTimeout(res, 20000); });
    window.removeEventListener("keydown", stop); box.onclick = null;
    box.classList.add("hidden");
  }
  // ---------- nel mondo live (Andrea 23/11, analisi: "il riepilogo esiste ma nel live non si vede mai") ----------
  // Bollettino del giorno: ogni 48 turni (un giorno vero) chi sale, chi crolla, i leader più pericolosi; compare una volta
  // appena guardi il mondo (alea.bo), si rivede dal menu. Fine stagione: titolo, podio, spettatori più influenti e albo
  // d'oro, una volta per stagione (alea.fine), anche se la stagione è finita mentre eri via. Albo d'oro dal menu.
  const GIORNO = 48;
  const lsG = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* niente */ } };
  function bollettinoGiorno(k) {
    const kk = k == null ? Math.floor(G.state.round / GIORNO) : k;
    if (kk < 1) return null;
    const bo = calcBo(kk, (kk - 1) * GIORNO, kk * GIORNO);
    if (bo) bo.giorno = true;
    return bo;
  }
  let albo = null;
  async function leggiAlbo() { try { albo = await (await fetch("dati/albo.json", { cache: "no-store" })).json(); } catch (e) { albo = albo || []; } return Array.isArray(albo) ? albo : []; }
  async function showFinale(x) {
    const nm = (n) => (EN ? EN.P(n) : n);
    const fi = { tipo: x.tipo, nome: x.nome || x.vincitore, podio: (x.podio || []).map((n) => ({ nome: typeof n === "string" ? n : n.nome })) };
    $("#boK").textContent = L(`FINE DELLA STAGIONE ${x.stagione}`, `END OF SEASON ${x.stagione}`) + (x.round ? L(` · ${x.round} ANNI`, ` · ${x.round} YEARS`) : "");
    $("#boH").textContent = fineTitolo(fi);
    $("#boA").textContent = L("Podio", "Podium"); $("#boB").textContent = L("Spettatori più influenti", "Most influential viewers"); $("#boC").textContent = L("Albo d'oro", "Hall of fame");
    const li = (a, b) => { const x0 = el("li"); x0.append(B(a)); if (b) x0.append(el("small", null, b)); return x0; };
    const pod = fi.podio.length ? fi.podio : [{ nome: fi.nome }];
    $("#boSale").replaceChildren(...pod.slice(0, 3).map((p, i) => li(nm(p.nome), i === 0 && x.blocco ? nomeBlocco(x.blocco) : null)));
    $("#boCrolla").replaceChildren(li("…"));
    const lista = (await leggiAlbo()).slice(-5).reverse();
    $("#boLead").replaceChildren(...(lista.length ? lista.map((a) => li(L(`Stagione ${a.stagione}`, `Season ${a.stagione}`), nm(a.vincitore) + suffissoBlocco(a.blocco) + (a.tipo === "pace" ? L(" · pace", " · peace") : a.tipo === "equilibrio" ? L(" · equilibrio", " · balance") : a.tipo === "scadenza" ? L(" · ai punti", " · on points") : ""))) : [li("—")]));
    $("#boNum").textContent = L("Le scommesse sul vincitore sono pagate. Il mondo riparte da capo con la stagione nuova.", "Bets on the winner are paid out. The world starts over with the new season.") + partenzaStagione(x.stagione);
    api("classifica").then((cl) => { const c = (cl && cl.classifica) || []; $("#boCrolla").replaceChildren(...(c.length ? c.slice(0, 3).map((r) => li(r.nome, `${r.influenza || 0} ✦`)) : [li("—")])); });
    return mostraBo(L(`Alea Mundi, fine della stagione ${x.stagione}: ${fineTitolo(fi)}.`, `Alea Mundi, end of season ${x.stagione}: ${fineTitolo(fi)}.`));
  }
  // "La stagione 3 parte alle 12:07 (ora italiana)": solo mentre si aspetta la stagione dopo quella appena finita
  function partenzaStagione(n) {
    if (!ultimo?.stagioneFinita || ultimo.stagione !== n || !ultimo.prossimo) return "";
    const d = new Date(ultimo.prossimo);
    if (d.getTime() < Date.now() - 15 * 60000) return "";
    const ora = d.toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
    return " " + L(`La stagione ${n + 1} parte alle ${ora} (ora italiana).`, `Season ${n + 1} starts at ${ora} (Italian time).`);
  }
  function mostraBlocchi() {
    const dialog = el("dialog", "blocchi-dialog"), header = el("header");
    const title = el("h2", null, L("Blocchi", "Blocs"));
    title.id = "blocchi-titolo";
    dialog.setAttribute("aria-labelledby", title.id);
    const chiudi = el("button", null, L("Chiudi", "Close"));
    chiudi.type = "button";
    chiudi.onclick = () => dialog.close();
    header.append(title, chiudi);
    dialog.append(header);
    dialog.onclose = () => dialog.remove();
    const totali = counts(), somma = (b) => b.membri.reduce((n, o) => n + (totali[o] || 0), 0);
    const blocchi = (G.state?.blocchi || []).slice().sort((a, b) => somma(b) - somma(a));
    if (!blocchi.length) dialog.append(el("p", "muted", L("Nessun blocco attivo.", "No active blocs.")));
    for (const b of blocchi) {
      const card = el("section", "blocco-card");
      card.style.setProperty("--blocco", b.colore);
      card.append(el("h3", null, nomeBlocco(b.nome)), el("p", "muted", terr(somma(b))));
      const lista = el("ul");
      for (const o of b.membri.filter((x) => totali[x]).sort((a, z) => (a === b.capo ? -1 : z === b.capo ? 1 : totali[z] - totali[a]))) {
        const li = el("li"), btn = el("button", null, cap(G.name(o)));
        btn.type = "button";
        btn.prepend(flagImg(o));
        btn.onclick = () => { dialog.close(); openScheda(o); };
        li.append(btn, el("small", null, (o === b.capo ? L("Capofila · ", "Lead member · ") : "") + terr(totali[o])));
        lista.append(li);
      }
      card.append(lista);
      dialog.append(card);
    }
    document.body.append(dialog);
    dialog.showModal();
  }
  let boOcc = false;
  setInterval(async () => {
    if (boOcc || libera || !inDiretta() || !guardando() || !G.state || lsG("alea.guida") !== "1" || document.querySelector(".gcard")) return;
    // fine stagione: appena è andato in onda l'ultimo momento, oppure al ritorno se la stagione è finita mentre eri via
    const vista = +(lsG("alea.fine") || 0);
    if (ep && ep.fine && dir.k >= dir.mom.length && vista < ep.stagione) {
      boOcc = true; lsS("alea.fine", String(ep.stagione));
      await showFinale(Object.assign({ stagione: ep.stagione, round: ep.fine.round || G.state.round }, ep.fine)); boOcc = false; return;
    }
    const st0 = +(lsG("alea.stag") || 0);
    if (ep && st0 && st0 < ep.stagione && vista < ep.stagione - 1) {
      const a = (await leggiAlbo()).find((x) => x.stagione === ep.stagione - 1);
      lsS("alea.fine", String(ep.stagione - 1));
      if (a) { boOcc = true; await showFinale(a); boOcc = false; return; }
    }
    if (ep) lsS("alea.stag", String(ep.stagione));
    // bollettino del giorno (una volta per giorno della stagione)
    const k = Math.floor(G.state.round / GIORNO), key = `${ep && ep.stagione}|${k}`;
    if (k >= 1 && lsG("alea.bo") !== key) {
      const primo = lsG("alea.bo") == null; // prima visita: la guida basta, il bollettino arriva dal giorno dopo
      lsS("alea.bo", key);
      if (primo) return;
      const bo = bollettinoGiorno(k);
      if (bo && (bo.sale.length || bo.crolla.length)) { boOcc = true; await showBollettino(bo); boOcc = false; }
    }
  }, 4000);
  // dal menu: il bollettino del giorno e l'albo d'oro
  {
    const menu = $("#menuX");
    // Andrea 26/11: bollettino e albo stanno tra le classifiche (riquadri come Imperi, Leader…), non in fondo al menu
    const stat = $("#mStat") || menu;
    const voce = (ico, it, en, fn) => { const b = el("button", stat === menu ? null : "mtile", L(it, en)); b.type = "button"; b.prepend(ICO(ico)); b.onclick = () => { const x = $("#bMenu"); if (x && x.getAttribute("aria-expanded") === "true") x.click(); setTimeout(fn, 250); }; stat.append(b); };
    if (menu) {
      voce("giornale", "Bollettino del giorno", "Daily bulletin", async () => { const bo = bollettinoGiorno(); if (!bo) return toastMio(L("Il primo bollettino arriva dopo il primo giorno della stagione.", "The first bulletin comes after the first day of the season.")); boOcc = true; await showBollettino(bo); boOcc = false; });
      voce("mappa", "Blocchi", "Blocs", mostraBlocchi);
      voce("coppa", "Albo d'oro", "Hall of fame", async () => { const a = await leggiAlbo(); if (!a.length) return toastMio(L("Nessuna stagione ancora finita: il primo nome dell'albo è ancora da scrivere.", "No season has ended yet: the first name is still to be written.")); boOcc = true; await showFinale(a[a.length - 1]); boOcc = false; });
    }
  }
  async function finish() {
    playing = false; skipping = false; waiting = false; stepGo = null; stepHide();
    document.body.classList.remove("playing");
    $("#fight").classList.add("hidden"); $("#news").classList.add("hidden");
    M.setFight(null); G.buildAdj(); M.rebuild();
    updateBoard(); setMeta(); setProgress(ep.passi.length); setPauseBtn();
    M.home(800);
    if (libera?.scenario) { freeBar(); return; }
    const bo = bollettino();
    if (bo) await showBollettino(bo);
    showSummary();
  }
  // titolo della fine stagione: impero universale, pace universale o equilibrio delle potenze (js/potenze.js)
  function fineTitolo(fi) {
    const nm = (x) => (EN ? EN.P(x) : x), podio = (fi.podio || []).map((p) => nm(p.nome));
    const lst = (a) => (a.length > 1 ? a.slice(0, -1).join(", ") + L(" e ", " and ") + a[a.length - 1] : a[0] || "");
    if (fi.tipo === "pace") return L(`Pace universale: ${lst(podio)} depongono le armi`, `Universal peace: ${lst(podio)} lay down their arms`);
    if (fi.tipo === "equilibrio") return L(`Equilibrio delle potenze: ${lst(podio)} si spartiscono il mondo`, `Balance of power: ${lst(podio)} divide the world`);
    if (fi.tipo === "dominio") return L(`${fi.nome} domina il mondo`, `${cap(nm(fi.nome))} dominates the world`);
    if (fi.tipo === "scadenza") return L(`Fine della stagione: vince ${podio[0] || fi.nome}, poi ${lst(podio.slice(1))}`, `End of season: ${podio[0] || nm(fi.nome)} wins, followed by ${lst(podio.slice(1))}`);
    return L(`${fi.nome} conquista il mondo`, `${cap(nm(fi.nome))} conquers the world`);
  }
  function showSummary() {
    const now = counts(), rows = ra().slice(0, 5), ol = $("#sumTop");
    ol.replaceChildren();
    for (const r of rows) {
      const d = r.count - (startCounts[r.o] || 0);
      const li = el("li"); li.append(document.createTextNode(G.name(r.o) + " · " + r.count + " "));
      if (d) li.append(el("span", "d", (d > 0 ? "+" : "") + d));
      ol.append(li);
    }
    mioRiepilogo();
    pronostico();
    const key = $("#sumKey"); key.replaceChildren();
    const k = (G.state.chron || []).filter((c) => c.r >= ep.round[0] && c.r <= ep.round[1]).slice(-6);
    for (const c of k) key.append(el("li", null, T(c.t, c)));
    if (!k.length) key.append(el("li", null, L("Un episodio di assestamento: nessun grande ribaltone.", "A quiet episode: no major upheavals.")));
    $("#sumK").textContent = ep.fine ? L("FINE DELLA STAGIONE ", "END OF SEASON ") + ep.stagione : L(`FINE ${EPI(1)} ${ep.episodio} · ROUND ${ep.round[0]}–${ep.round[1]}`, `END OF ${EPI(1)} ${ep.episodio} · ROUNDS ${ep.round[0]}–${ep.round[1]}`);
    $("#sumH").textContent = ep.fine ? fineTitolo(ep.fine) : L("Com'è cambiato il mondo", "How the world has changed");
    let sn = $("#sumNext");
    if (!sn) { sn = el("p", "sumnext mono"); sn.id = "sumNext"; $("#summary .btns").before(sn); }
    sn.textContent = libera ? "" : nextText();
    $("#bFreeNext").classList.toggle("hidden", !libera);
    $("#bLive").classList.toggle("hidden", !libera);
    $("#bExplore").classList.toggle("primary", !libera);
    if (libera) $("#bFreeNext").textContent = ep.fine ? L("▶ Nuovo mondo", "▶ New world") : L(`▶ Gioca il round ${G.state.round}`, `▶ Play round ${G.state.round}`);
    const rr = ep.round[0] === ep.round[1] ? String(ep.round[0]) : `${ep.round[0]}–${ep.round[1]}`;
    if (libera) $("#sumK").textContent = ep.fine ? L("FINE DELLA TUA STAGIONE ", "END OF YOUR SEASON ") + ep.stagione : L(`LA TUA PARTITA · FINE DEL ROUND ${rr}`, `YOUR GAME · END OF ROUND ${rr}`);
    $("#summary").classList.remove("hidden");
    (libera ? $("#bFreeNext") : $("#bExplore")).focus();
    void now;
  }

  // ---------- controlli ----------
  function setPauseBtn() { const st = paused || !playing || waiting; const b = $("#bPlay"); b.replaceChildren(ICO(st ? "play" : "pausa")); b.setAttribute("aria-label", st ? L("Riproduci", "Play") : L("Pausa", "Pause")); }
  function bindControls() {
    $("#bPlay").onclick = () => {
      if (waiting && stepGo) { stepGo(); return; }
      if (!playing) { $("#summary").classList.add("hidden"); stepHide(); if (libera) freeNext(); else play(); return; }
      paused = !paused; setPauseBtn(); const bar = $("#newsH i"); if (bar) bar.style.animationPlayState = paused ? "paused" : "running"; };
    $("#bSpeed").onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $("#bSpeed").textContent = speed + "×"; };
    $("#bSkip").onclick = () => { if (playing) { skipping = true; paused = false; if (stepGo) stepGo(); } };
    setMode(stepMode, true);
    $("#bMode").onclick = () => setMode(!stepMode);
    $("#bWatch").onclick = () => { $("#intro").classList.add("hidden"); play(); };
    $("#bMap").onclick = () => {
      if (!ep) return;
      const nv = assenza ? null : novita();
      $("#intro").classList.add("hidden"); explore();
      if (assenza) rientra();
      else if (nv.scelte.length) giroNovita(nv);
    };
    $("#bExplore").onclick = () => { $("#summary").classList.add("hidden"); freeBar(); };
    $("#bReplay").onclick = () => { $("#summary").classList.add("hidden"); play(); };
    $("#bShare").onclick = () => { const b = $("#bShare"); b.disabled = true; shareCard().finally(() => { b.disabled = false; }); };
    $("#bMio").onclick = () => { if (G.state) mioMenu(); };
    $("#mioOk").onclick = () => { $("#mioBox").classList.add("hidden"); mioSet($("#mioSel").value); };
    $("#mioNo").onclick = () => $("#mioBox").classList.add("hidden");
    $("#fBack").onclick = () => { $("#freeBox").classList.add("hidden"); $("#intro").classList.remove("hidden"); };
    $("#fResume").onclick = () => freeStart("resume");
    $("#fCont").onclick = () => freeStart("cont");
    $("#fNew").onclick = () => freeStart("new");
    $("#fScenario").onclick = () => freeStart("scenario");
    $("#bFreeNext").onclick = () => { $("#summary").classList.add("hidden"); freeNext(); };
    $("#bLive").onclick = () => location.reload();
    // barra laterale: clic sulla linguetta apre il pannello, di nuovo clic lo chiude; N apre/chiude (come in Blender)
    for (const t of document.querySelectorAll(".tab")) t.onclick = () => openPane(t.dataset.pane === openPaneId ? null : t.dataset.pane);
    // nuova interfaccia: i pannelli stanno nel menu ☰ (web/js/ui.js), all'avvio il menu è chiuso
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
    // lingua: il pulsante mostra l'altra lingua; si ricarica la pagina (l'episodio riparte dall'inizio)
    $("#bLang").onclick = () => { try { localStorage.setItem("alea.lang", EN ? "it" : "en"); } catch (e) { /* niente */ } location.reload(); };
    document.addEventListener("keydown", (e) => {
      if (e.target.closest && e.target.closest("button") && (e.key === " " || e.key === "Enter")) return;
      if (e.target.closest && e.target.closest("input, textarea, select")) return; // si sta scrivendo (nome, PIN, ricerca)
      if (!ep) return;
      if (!$("#intro").classList.contains("hidden")) {
        if ((e.key === " " || e.key === "Enter") && !e.target.closest?.("button, a, summary")) { e.preventDefault(); $("#bMap").click(); }
        return;
      }
      if (!$("#mioBox").classList.contains("hidden")) { if (e.key === "Escape") $("#mioBox").classList.add("hidden"); return; }
      if (!$("#roundCard").classList.contains("hidden") || !$("#freeBox").classList.contains("hidden") || !$("#bollettino").classList.contains("hidden")) return;
      if (newsNext && (e.key === "Enter" || e.key === "ArrowRight")) { e.preventDefault(); newsNext(); return; }
      if (giroOn && e.key === "Escape") { e.preventDefault(); giroStop = true; if (newsNext) newsNext(); return; } // salta il giro delle novità
      if (waiting && stepGo && (e.key === "Enter" || e.key === "ArrowRight")) { e.preventDefault(); stepGo(); return; }
      if (e.key === " ") { e.preventDefault(); $("#bPlay").click(); }
      if (e.key === "Escape" && schedaO != null) { closeScheda(); return; }
      if (e.key === "Escape" && !$("#summary").classList.contains("hidden")) $("#bExplore").click();
      if ((e.key === "a" || e.key === "A") && !e.ctrlKey && !e.metaKey && !e.altKey) $("#bMode").click();
      if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey && !e.altKey) openPane(openPaneId ? null : lastPaneId || "board");
      if ((e.key === "t" || e.key === "T") && !e.ctrlKey && !e.metaKey && !e.altKey) $("#bRoutes").click();
    });
  }
  let openPaneId = null, lastPaneId = null;
  function openPane(id, quiet) {
    openPaneId = id; if (id) lastPaneId = id;
    for (const p of document.querySelectorAll(".pane")) p.classList.toggle("hidden", p.id !== id);
    for (const t of document.querySelectorAll(".tab")) t.setAttribute("aria-selected", String(t.dataset.pane === id));
    if (id === "hist" && G.state) updateHistory();
    if (id === "lead" && G.state) updateLeaders();
    if (id === "spect" && G.state) spRender(true);
    if (!quiet) try { if (id) localStorage.setItem("alea.pane", id); else localStorage.removeItem("alea.pane"); } catch (e) { /* niente */ }
  }
  // per la nuova interfaccia (web/js/ui.js): bersagli degli interventi, modalità libera, pannelli del menu
  window.GD_SITO = { bersagli: (t) => bersagli(t), libera: () => libera, openPane: (id) => openPane(id), pane: () => openPaneId, L,
    openScheda: (o, id) => openScheda(o, id), closeScheda, direttaClassica: () => direttaClassica(), inquadra: (ids) => M.focus(ids, 650, { maxZoom: 6 }),
    // bandierina sul globo puntata col mouse: scheda senza girare il globo (non durante la mira o lo scontro)
    schedaFerma: (id) => { if (mira || (playing && !waiting)) return; const o = id && G.state.owner[id]; if (o != null && o !== schedaO) openScheda(o, id, { fermo: !direttaClassica() }); }, playing: () => playing, stagione: () => ep && ep.stagione, T, guarda: () => { $("#intro").classList.add("hidden"); $("#summary").classList.add("hidden"); play(); }, diretta: () => !!dir, presente: () => !assenza && !giroOn && !document.hidden, mese: () => meseMondo(), paeseSeguito: () => mio, mira: (fn) => { mira = fn || null; }, inMira: () => !!mira };
  let mira = null; // Agisci (web/js/ui.js): il prossimo tocco sulla mappa sceglie il bersaglio invece di aprire la scheda
  // ---------- mondo sempre acceso (Andrea 17/11: "non esisteranno più i round… ogni evento dev'essere randomico") ----------
  // Il server calcola mezz'ora di mondo alla volta, ma ogni momento (scontro, notizia) ha il suo orario a caso
  // (server/episodio.js: passo.t e fineRound.tn, secondi dopo ep.at). All'apertura il mondo è già com'è adesso; poi ogni
  // momento va in onda quando arriva il suo orario. Se non lo stai guardando (schermata iniziale, scheda del browser in
  // secondo piano, molto in ritardo) si applica senza animazione e lo ritrovi in "Mentre eri via".
  let dir = null; // { mom: [{ at (ms), i (passo), patch | g (notizie) }], k: prossimo momento, occ: in onda, nuovo: calcolo successivo }
  const inDiretta = () => !!(dir && !libera && !playing);
  const CHIAVE_ASSENZA = "alea.diretta.assenza";
  let assenza = null, rientroInCorso = false, ritentaRientro = 0;
  try {
    const v = JSON.parse(sessionStorage.getItem(CHIAVE_ASSENZA));
    if (v && Number.isFinite(v.da) && Array.isArray(v.notizie)) assenza = v;
  } catch (e) { /* memoria della scheda non disponibile */ }

  const chiaveCronaca = (c) => JSON.stringify([c.r, c.k, c.o, c.t]);
  function sospendiDiretta() {
    if (!inDiretta() || assenza || !G.state || !$("#intro").classList.contains("hidden")) return;
    const r = G.state.round, battaglia = LP.inOnda != null && LP.inOnda > LP.giocato;
    const da = battaglia ? LP.inOnda * lpSlot() - 1 : oraS();
    assenza = { s: ep.stagione, r, da: Math.round(da), notizie: (G.state.chron || []).filter((c) => c.r === r).map(chiaveCronaca) };
    try { sessionStorage.setItem(CHIAVE_ASSENZA, JSON.stringify(assenza)); } catch (e) { /* memoria della scheda non disponibile */ }
    $("#next").replaceChildren(seg(L("Diretta", "Live"), L("In pausa", "Paused")));
    giroStop = true;
    newsNext?.();
  }

  async function rientra() {
    if (!assenza || !inDiretta() || !dentro() || dir.occ || LP.busy || rientroInCorso || navigator.onLine === false || Date.now() < ritentaRientro) return;
    rientroInCorso = true;
    const segno = assenza;
    try {
      if (!(await checkNew()) || !dentro()) return;
      await battito(true);
      const risposta = await lampoCarica();
      if (!risposta || !dentro()) return;
      if (risposta.scontri?.some((s) => !s.vuoto && s.at >= segno.da && s.at > oraS() - 12000)) return;
      const cronaca = await getJSON("api/diretta/assenza?da=" + segno.da);
      if (!dentro() || !inDiretta()) return;
      if (risposta.turno === ep.id) {
        const risolte = cronaca.scontri.filter((s) => s.at <= oraS() - 12000);
        for (const s of risolte) LP.giocato = Math.max(LP.giocato, s.k);
        lampoPresi();
      }
      const nuove = segno.s === ep.stagione ? (G.state.chron || []).filter((c) =>
        c.r > segno.r || (c.r === segno.r && !segno.notizie.includes(chiaveCronaca(c)))) : (G.state.chron || []);
      const scontri = cronaca.scontri.map((s) => {
        const [titolo, esito] = lampoTesto(s);
        return { k: "war", ids: [s.f.ta, s.f.td], t: s.sfondamento ? titolo : `${s.f.na} · ${s.f.nd} — ${titolo}. ${esito}` };
      });
      const notizie = nuove.slice(-Math.max(3, 6 - scontri.length));
      const scelte = [...scontri.slice(0, 6 - notizie.length).reverse(), ...notizie];
      assenza = null;
      try { sessionStorage.removeItem(CHIAVE_ASSENZA); } catch (e) { /* memoria della scheda non disponibile */ }
      if (scelte.length) giroNovita({ scelte });
    } catch (e) { /* il prossimo battito riprova al ritorno della rete */ }
    finally { ritentaRientro = Date.now() + 5000; rientroInCorso = false; }
  }
  function momenti(e) {
    const out = [], at0 = new Date(e.at).getTime();
    e.passi.forEach((p, i) => {
      const istantaneo = e.direttaClassica && p.k !== "scontro";
      out.push({ at: istantaneo ? at0 : p.t == null ? 0 : at0 + p.t * 1000, i, patch: true, istantaneo });
      for (const [t, g] of p.tn || []) out.push({ at: at0 + t * 1000, i, g });
    });
    return out.sort((a, b) => a.at - b.at || (b.patch ? 1 : 0) - (a.patch ? 1 : 0));
  }
  function avviaDiretta() {
    dir = { mom: momenti(ep), k: 0, occ: false, nuovo: null };
    document.addEventListener("visibilitychange", () => { if (document.hidden) sospendiDiretta(); else rientra(); });
    addEventListener("pagehide", sospendiDiretta);
    addEventListener("pageshow", rientra);
    addEventListener("offline", sospendiDiretta);
    addEventListener("online", rientra);
    battito();
    setInterval(battito, 1000);
    setInterval(lampoBattito, 250); // diretta veloce: uno scontro ogni 15 secondi
    setInterval(() => { registraAzioniDiretta(); corsaAggiorna(); }, 5000); setTimeout(() => { registraAzioniDiretta(); corsaAggiorna(); }, 1500);
    window.GD_SITO.lampo = () => ({ giocato: LP.giocato, dati: LP.dati, busy: LP.busy }); // per le prove (build/test-diretta.js)
    window.GD_SITO.liveQuindici = () => ultimo?.diretta?.cadenza >= 180000 || LP.dati?.quindici === true; // battaglie fisse: 3 minuti dal 01/12
    window.GD_SITO.azioniLive = () => ({ r: LP.dati, ora: oraS(), sostieni: sostieniProssimaBattaglia, aggiorna: lampoCarica });
  }
  // un momento senza animazione: cambia il mondo e lascia la riga nel registro
  function inSilenzio(m) {
    const p = ep.passi[m.i];
    if (!m.patch) return;
    if (p.k === "scontro") {
      if (p.altroFronte) {
        const voci = [p, p.altroFronte].map((f) => voceFronte(f, true));
        applyPatch(p.patch);
        for (const v of voci) feed(G.state.round, [B(v.titolo), ` · ${v.testo} · ${v.dadi}`]);
        return;
      }
      const nA = NP(p.f.ao), nD = NP(p.f.do), o = p.out;
      const [, esito] = verdict(o, o.win === p.f.ao, nA, nD, true);
      applyPatch(p.patch);
      feed(G.state.round, [B(cap(nA)), SPADE(), B(cap(nD)), ` · ${esito}`]);
      return;
    }
    applyPatch(p.patch);
    for (const e of p.eventi || []) if (!e.minor) feed(p.round || G.state.round, [T(e.text)], "ev");
    // Andrea 23/11: "3 nucleari lanciate, tutte intercettate, senza animazioni": missili, testate e attentati arrivati
    // mentre non guardavi (scheda aperta, altra finestra, sito chiuso da meno di 3 ore) si rivedono appena torni, una volta
    if (m.at > Date.now() - 3 * 3600e3) (p.eventi || []).forEach((e, j) => {
      const fx = (e.lancio && (e.lancio.k === "nucleare" || e.lancio.k === "missile")) || e.type === "nucleare" || e.type === "attentato" || e.abbattuto;
      const key = `${ep.at}|${m.i}|${j}`;
      if (fx && !fxVisti().includes(key) && !daRivedere.some((x) => x.key === key)) daRivedere.push({ key, e });
    });
  }
  const daRivedere = [];
  function fxVisti() { try { return JSON.parse(localStorage.getItem("alea.fx.visti") || "[]"); } catch (e) { return []; } }
  function fxVisto(key) { try { const v = fxVisti(); v.push(key); localStorage.setItem("alea.fx.visti", JSON.stringify(v.slice(-60))); } catch (e) { /* niente */ } }
  function mondoAggiornato() {
    G.buildAdj(); M.rebuild(); updateBoard(); setMeta();
    if (schedaO == null) return;
    const id = M.idVisibile(schedaTerritorio), o = G.state.owner[id] ?? schedaO;
    if (id !== schedaTerritorio || o !== schedaO || territoriDi(o).join(",") !== firmaScheda) {
      const sc = $("#scheda"), scroll = sc.scrollTop;
      openScheda(o, id, { fermo: true });
      sc.scrollTop = scroll;
    }
  }
  // un momento in onda: lo scontro con i dadi, oppure le notizie (una alla volta, ognuna al suo orario)
  async function inOnda(m) {
    const p = ep.passi[m.i];
    if (m.patch) {
      if (p.k === "scontro") return playFight(p);
      if (p.k === "spettatori") return playSpettatori(p);
      applyPatch(p.patch); mondoAggiornato();
      for (const e of p.eventi || []) if (!e.minor) feed(p.round, [T(e.text)], "ev");
      return;
    }
    const evs = m.g.map((j) => p.eventi[j]).filter(Boolean);
    if (evs.length > 1 && evs.every((e) => e.type === "trade")) {
      await news({ type: "trade", tx: L(`${evs.length} accordi commerciali: `, `${evs.length} trade deals: `) + evs.slice(0, 3).map((e) => T(e.text)).join(" · ") + (evs.length > 3 ? " …" : ""), ids: [...new Set(evs.flatMap((e) => (e.o != null ? G.ownedBy(e.o) : [])))], routes: evs.map((e) => e.route).filter(Boolean) });
    } else for (const e of evs) await news(e);
    await mioDopo(null);
  }
  // si sta guardando? (pagina in primo piano, dentro il mondo, nessuna finestra aperta sopra)
  const dentro = () => !document.hidden && $("#intro").classList.contains("hidden");
  const guardando = () => dentro() && !document.querySelector(".overlay:not(.hidden):not(#intro), dialog[open]");
  async function battito(sincrono = false) {
    if (!dir || libera || playing || dir.occ || document.hidden) return;
    if (assenza && !sincrono) { rientra(); return; }
    const now = Date.now();
    let cambiato = false;
    // calcolo nuovo arrivato: quello che resta del vecchio va in silenzio, poi si riparte dal nuovo (stato del server)
    // turno anticipato (acceleratore, Andrea 23/11): i momenti rimasti del turno vecchio vanno in onda adesso, uno dopo
    // l'altro, invece di sparire in silenzio (se sono pochi e li stai guardando); poi si passa al turno nuovo
    if (!sincrono && dir.nuovo && dir.k < dir.mom.length && guardando() && dir.mom.length - dir.k <= 8) {
      for (let j = dir.k; j < dir.mom.length; j++) if (dir.mom[j].at > now) dir.mom[j].at = now;
    } else if (dir.nuovo) {
      const { u, e } = dir.nuovo;
      dir.nuovo = null;
      while (dir.k < dir.mom.length) inSilenzio(dir.mom[dir.k++]);
      ultimo = u; ep = e; setBandiere(e);
      if (u.diretta?.classica) window.GD_GENERA?.regoleDirettaClassica(G);
      G.state = P.clone(e.inizio);
      dir.mom = momenti(e); dir.k = 0;
      cambiato = true;
    }
    while (dir.k < dir.mom.length && dir.mom[dir.k].at <= now) {
      const m = dir.mom[dir.k], tardi = now - m.at > 120000;
      if (!sincrono && !m.istantaneo && !tardi && dentro() && !guardando()) break; // una finestra aperta sopra il mondo: il momento aspetta (al massimo 2 minuti)
      dir.k++;
      if (sincrono || m.istantaneo || tardi || !guardando()) { inSilenzio(m); cambiato = true; continue; }
      if (cambiato) { mondoAggiornato(); cambiato = false; }
      dir.occ = true;
      try { await inOnda(m); } catch (err) { console.error(err); } finally {
        dir.occ = false;
        $("#fight").classList.add("hidden"); M.setFight(null);
      }
      return;
    }
    if (cambiato) mondoAggiornato();
    // testate e missili che non hai visto: in onda adesso (stesso cartello e stessa animazione della diretta)
    if (!sincrono && daRivedere.length && guardando() && !dir.occ) {
      const x = daRivedere.shift();
      fxVisto(x.key);
      if (!(x.e.ids || []).some((id) => G.state.owner[id] != null)) return;
      dir.occ = true;
      try { await news(Object.assign({}, x.e, { kk: L("Mentre eri via · ", "While you were away · ") + ((EN ? KEN : KIT)[x.e.type] || L("Notizia", "News")) })); } catch (err) { console.error(err); } finally { dir.occ = false; }
    }
  }
  // ---------- diretta veloce (Andrea 23/11: "quattro battaglie in un minuto") ----------
  // Uno scontro di fronte ogni 15 secondi, uguale per tutti (server/diretta.js, risolto da /api/diretta). I dadi girano
  // circa un secondo e si fermano insieme: nello stesso momento vincitore, punteggio e cosa cambia sul fronte (pressione,
  // sfondamento). Mentre girano si vota il fronte dello scontro dopo (anche dall'altra parte del mondo) e si può sostenere
  // l'attacco o la difesa: il sostegno entra nel prossimo scontro di quel fronte. Le battaglie decisive del turno
  // (momenti di battito) hanno la precedenza: se una è in onda lo scontro veloce si applica in silenzio.
  const LP = { dati: null, off: 0, giocato: -1, inOnda: null, kRich: -1, t: 0, busy: false, suono: true };
  try { LP.suono = localStorage.getItem("alea.suono") !== "0"; } catch (e) { /* niente */ }
  const zz = (ms) => new Promise((r) => setTimeout(r, ms)); // la diretta non si mette in pausa (W segue Pausa e velocità)
  const oraS = () => Date.now() + LP.off;
  const lpSlot = () => (LP.dati && LP.dati.slot) || 30000;
  const direttaClassica = () => !!(LP.dati?.classica || ultimo?.diretta?.classica);
  async function lampoCarica() {
    if (document.hidden) return null;
    const U = window.AM_UTENTE, id = U && U.id;
    const t0 = Date.now();
    let r = null;
    try { const x = await fetch("api/diretta" + (id ? "?id=" + id : ""), { cache: "no-store", credentials: "omit" }); r = x.ok ? await x.json() : null; } catch (e) { r = null; }
    if (document.hidden || !r || !r.slot || (LP.dati && r.ora < LP.dati.ora)) return null;
    LP.off = r.ora - (t0 + Date.now()) / 2; // orologio del server (niente orologio del telefono sbagliato)
    LP.dati = r; LP.t = Date.now();
    lampoPresi();
    lampoVoto();
    renderProssimaBattaglia();
    renderMercatoLive();
    // Andrea 03/12: l'esito della puntata arrivava prima dei dadi (toast piccolo e saldo aggiornato). Ora resta in attesa
    // finché la battaglia non è andata in onda, poi esce in un riquadro grande (esitoPuntataInOnda, da lampoBattito)
    const puntata = r.ultimaPuntata;
    if (puntata && puntata.mercato !== LP.ultimaPuntataVista && r.ora - puntata.at < 1800000) {
      LP.ultimaPuntataVista = puntata.mercato;
      LP.esitoInAttesa = puntata;
    }
    const rimborsi = (r.mieiAiuti || []).filter((x) => x.stato === "rimborsato" && r.ora - x.k * r.slot < 180000 &&
      x.k > (LP.ultimoRimborso || 0));
    if (rimborsi.length) {
      LP.ultimoRimborso = Math.max(...rimborsi.map((x) => x.k));
      const totale = rimborsi.reduce((n, x) => n + x.costo, 0);
      U?.toast(L(`Sostegno rimborsato. +${totale} punti.`, `Support refunded. +${totale} points.`));
      U?.load();
    }
    const pressione = r.miePressioni?.find((x) => x.stato !== "attesa" && x.n > (LP.ultimaPressioneVista || 0));
    if (pressione && r.ora - pressione.k * r.slot < r.ritmo) {
      LP.ultimaPressioneVista = pressione.n;
      const nome = pressione.passo > 0 ? L("Incidente di confine", "Border incident") : L("Negoziati", "Negotiations");
      U?.toast(pressione.stato === "applicato" ? nome + L(" · effetto applicato al sorteggio.", " · applied to the draw.")
        : nome + L(` · rimborsato. +${pressione.costo} monete.`, ` · refunded. +${pressione.costo} coins.`));
      U?.load();
    }
    return r;
  }
  // sfondamenti del turno già avvenuti: sulla mappa per tutti (quelli non ancora andati in onda li mostra playLampo)
  const terrePrese = (s) => s ? (s.ids || [s.t]) : [];
  function lampoProprieta(entrate, classica) {
    const st = G.state, cambi = entrate.filter(([t, o]) => st.owner[t] != null && st.owner[t] !== o);
    const capitali = new Map();
    if (classica) for (const [t] of cambi) {
      const o = st.owner[t];
      if (!capitali.has(o)) capitali.set(o, G.capital(o));
    }
    for (const [t, o] of cambi) {
      st.owner[t] = o;
      if (classica && st.exile?.[o] === t) {
        delete st.exile[o];
        if (st.seat) delete st.seat[o];
      }
    }
    if (classica) for (const [o, capitale] of capitali) {
      if (capitale && st.owner[capitale] !== o) G.trasferisciSede(o, capitale);
    }
    return cambi.length > 0;
  }
  function lampoPresi() {
    const r = LP.dati;
    if (libera || !r || !ep || r.turno !== ep.id || !r.presi) return;
    const corrente = Math.floor(oraS() / lpSlot()), passo = r.classica ? (r.ritmo || lpSlot()) / lpSlot() : 1;
    // anche gli scontri in coda (non ancora andati in onda, vedi lampoBattito) aspettano la loro battaglia
    const inAttesa = new Set((r.scontri || [])
      .filter((s) => s.k > LP.giocato && (s.k >= corrente - 3 * passo || s.k === LP.inOnda))
      .flatMap((s) => terrePrese(s.sfondamento)));
    const cambi = Object.entries(r.presi).filter(([t]) => !inAttesa.has(t));
    if (lampoProprieta(cambi, r.classica)) mondoAggiornato();
  }
  // suono breve: dadi che rotolano e colpo secco quando si fermano (Web Audio, niente file)
  let AC = null;
  function suono(tipo) {
    if (!LP.suono || REDUCE) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === "suspended") AC.resume();
      const t = AC.currentTime, n = tipo === "giro" ? 7 : 1;
      for (let i = 0; i < n; i++) {
        const len = tipo === "giro" ? 0.035 : 0.09, buf = AC.createBuffer(1, Math.floor(AC.sampleRate * len), AC.sampleRate), d = buf.getChannelData(0);
        for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * (1 - j / d.length);
        const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
        s.buffer = buf; f.type = "bandpass"; f.frequency.value = tipo === "giro" ? 1800 + Math.random() * 1400 : 380; g.gain.value = tipo === "giro" ? 0.07 : 0.22;
        s.connect(f); f.connect(g); g.connect(AC.destination);
        s.start(t + (tipo === "giro" ? i * (0.08 + i * 0.025) : 0));
      }
      if (navigator.vibrate && tipo === "fermo") navigator.vibrate(18);
    } catch (e) { /* audio non disponibile */ }
  }
  // dati di uno scontro veloce nel formato delle righe di dadi del sito (duelRows, tally)
  const tiroClassico = (x) => !!(x?.somma || x?.diff);
  function lancioLampo(s) {
    const x = s.tiro, res = [], val = [];
    for (let i = 0; !x.somma && i < 3; i++) { const a = x.A[i], d = x.D[i]; res.push(a > d ? "a" : d > a ? "d" : "="); val.push(x.diff ? Math.abs(a - d) : Number(a !== d)); }
    return { A: x.A, D: x.D, somma: x.somma, sostegno: x.sostegno, ax: [], dx: [], ka: null, kd: null, ahelp: [], help: [], res, val, apts: x.ta, dpts: x.td, ap: x.pa, dp: x.pd, ma: +(s.f.ma * ((s.eff && s.eff.mA) || 1)).toFixed(2), md: +(s.f.md * ((s.eff && s.eff.mD) || 1)).toFixed(2) };
  }
  const nomeT = (id) => G.origName(M.idVisibile(id));
  const pctP = (p) => Math.round((p || 0) * 100) + "%";
  function lampoTesto(s) {
    const f = s.f, x = s.tiro, nA = f.na, nD = f.nd;
    if (s.sfondamento?.resa) return [L(`${cap(s.sfondamento.contro ? nA : nD)} si arrende`, `${cap(s.sfondamento.contro ? nA : nD)} surrenders`), L(`${terrePrese(s.sfondamento).length} territori passano a ${s.sfondamento.contro ? nD : nA}`, `${terrePrese(s.sfondamento).length} territories go to ${s.sfondamento.contro ? nD : nA}`)];
    if (s.sfondamento) {
      const chi = cap(s.sfondamento.contro ? nD : nA), terra = nomeT(s.sfondamento.t);
      return [L(`${chi} conquista ${terra}`, `${chi} captures ${terra}`), s.sfondamento.contro ? L("Vittoria del difensore", "Defender wins") : L("Vittoria dell’attaccante", "Attacker wins")];
    }
    if (x.sorpresa) return [L(`Colpo di fortuna: ${cap(x.vince === "a" ? nA : nD)} resiste`, `Stroke of luck: ${cap(x.vince === "a" ? nA : nD)} holds`), L("Il più debole vince, il confine regge", "The underdog wins, the border holds")];
    if (x.vince === "d") return [L(`${cap(nD)} respinge l'attacco`, `${cap(nD)} repels the attack`), L("Il confine regge", "The border holds")];
    if (x.vince === "a") return [L(`Vittoria ${G.pa("di", nA)}`, `${cap(nA)} wins`), L("Il confine regge", "The border holds")];
    return [L("Parità", "Draw"), L("Nessuno avanza", "No one advances")];
  }
  // due fronti proposti per lo scontro dopo: voto (uno spettatore = la sua scelta; più spettatori = il più votato;
  // nessun voto = l'ordine del mondo) e, accanto a ogni fronte, il sostegno
  function controlloLampo(testo, contenuto) {
    const b = el("button", "lampo-toggle", testo);
    b.type = "button";
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-controls", contenuto.id);
    b.onclick = () => b.setAttribute("aria-expanded", String(b.getAttribute("aria-expanded") !== "true"));
    contenuto.classList.add("lampo-contenuto");
    return b;
  }

  function lampoVoto() {
    const box = $("#frontiLive"), r = LP.dati;
    if (!box || !r || !LP.busy) return;
    const pr = r.prossimi || [];
    if (!pr.length) { box.hidden = true; return; }
    const conta = (r.voti && r.voti.conta) || {}, k = r.voti && r.voti.k;
    const resta = Math.max(0, Math.ceil(((k || 0) * lpSlot() - oraS()) / 1000));
    const firma = JSON.stringify([k, pr.map((f) => [f.k, f.na, f.nd]), conta, r.mioVoto]);
    if (box.dataset.firma === firma && box.querySelector(".lampo-contenuto")) {
      box.querySelector("p").textContent = resta ? L(`Si decide tra ${resta} s. Senza voti il mondo sceglie da sé.`, `Decided in ${resta}s. Without votes the world chooses.`) : "";
      box.hidden = false;
      return;
    }
    const espanso = box.querySelector(".lampo-toggle")?.getAttribute("aria-expanded") === "true";
    const focus = box.contains(document.activeElement) ? document.activeElement : null;
    const h = el("strong", null, L("Prossimo scontro · scegli il fronte", "Next battle · choose the front"));
    const opz = el("div", "opzioni");
    for (const f of pr) {
      const b = el("button", null, `${cap(f.na)} → ${cap(f.nd)}`); b.type = "button";
      b.dataset.fronte = f.k;
      b.setAttribute("aria-pressed", String(r.mioVoto === f.k));
      const n = conta[f.k] || 0;
      b.append(el("small", null, n ? L(`${n} vot${n > 1 ? "i" : "o"}`, `${n} vote${n > 1 ? "s" : ""}`) : L("nessun voto", "no votes")));
      b.onclick = () => lampoVota(f.k);
      opz.append(b);
    }
    const p = el("p", null, resta ? L(`Si decide tra ${resta} s. Senza voti il mondo sceglie da sé.`, `Decided in ${resta}s. Without votes the world chooses.`) : "");
    const contenuto = el("div");
    contenuto.id = "lampoVoti";
    const toggle = controlloLampo(L("Vota il prossimo fronte", "Vote for the next front"), contenuto);
    toggle.setAttribute("aria-expanded", String(espanso));
    contenuto.append(h, opz, p);
    box.replaceChildren(toggle, contenuto);
    box.dataset.firma = firma;
    box.hidden = false;
    if (focus?.classList.contains("lampo-toggle")) toggle.focus({ preventScroll: true });
    else if (focus) Array.from(opz.children).find((b) => b.dataset.fronte === focus.dataset.fronte)?.focus({ preventScroll: true });
  }
  async function lampoVota(fk) {
    const U = window.AM_UTENTE, r = LP.dati;
    if (!U || !U.id || !r || !r.voti) return;
    const j = await U.api("diretta/voto", { id: U.id, k: r.voti.k, f: fk });
    if (j && j.ok) { r.mioVoto = fk; r.voti.conta = j.conta; lampoVoto(); }
    else if (j && j.errore) U.toast(T(j.errore));
  }
  // sostegno a un lato del fronte (punti gratuiti): entra nel prossimo scontro di quel fronte
  async function lampoSostieni(f, lato) {
    const U = window.AM_UTENTE;
    if (!U) return;
    if (!U.pronto()) { U.richiedi(() => lampoSostieni(f, lato)); return; }
    const chi = lato === "a" ? f.na : f.nd;
    const ok = await U.conferma(lato === "a" ? L(`Sostieni l'offensiva ${G.pa("di", f.na)}`, `Back ${f.na}'s offensive`) : L(`Rinforza la difesa ${G.pa("di", f.nd)}`, `Reinforce ${f.nd}'s defence`),
      L(`Paesi coinvolti: ${cap(f.na)} e ${cap(f.nd)}. Costo: 20 punti gratuiti. Effetto: un dado in più a ${chi} nel prossimo scontro su questo fronte (si tengono i 3 migliori). Il fronte entra tra quelli proposti.`,
        `Involved: ${f.na} and ${f.nd}. Cost: 20 free points. Effect: one extra die for ${chi} in the next battle on this front (best 3 count). The front joins the proposed ones.`), L("Conferma · 20", "Confirm · 20"));
    if (!ok) return;
    const j = await U.api("diretta/sostegno", { id: U.id, f: f.k, lato });
    if (j && j.ok) { U.toast(L("Sostegno inviato: in attesa del prossimo scontro su questo fronte", "Support sent: waiting for the next battle on this front")); U.load(); }
    else U.toast(T(j?.errore) || L("Sostegno non inviato", "Support not sent"));
  }

  const mmss = (s) => Math.floor(s / 60) + ":" + pad2(s % 60);
  // Andrea 26/11: il sostegno, come la puntata, è un bottone in basso a sinistra ("Sostieni · 2:10") che apre un
  // pop-up da copertina: le due bandiere, il bonus raccolto da ciascun lato, l'importo (tasti rapidi o a mano) e un
  // bottone per lato con l'effetto già scritto. Le due fasi non si sovrappongono: prima i sostegni, poi le puntate.
  let sostBtn, sostPop, sostPosta = null, aiutoInInvio = false;
  function chiudiSostieni() { if (sostPop) sostPop.classList.add("hidden"); sostBtn?.setAttribute("aria-expanded", "false"); }
  function apriSostieni() {
    if (!sostPop) return;
    sostPop.classList.remove("hidden"); sostBtn?.setAttribute("aria-expanded", "true");
    sostPop.firstChild.dataset.firma = "";
    renderProssimaBattaglia();
    sostPop.querySelector(".pchiudi")?.focus();
  }
  function renderProssimaBattaglia() {
    const r = LP.dati, p = r?.prossimo;
    const resta = p ? Math.ceil(((r.quindici ? p.apre : p.at) - oraS()) / 1000) : 0;
    const visibile = !!(r?.classica && (!r.quindici || p?.sostegniAperti) && r.turno === ep?.id && resta > 0 && !libera && !assenza && !document.hidden && guardando());
    if (!sostBtn && !visibile) return;
    if (!sostBtn) {
      sostBtn = el("button", "punta-btn sostieni-btn"); sostBtn.type = "button"; sostBtn.setAttribute("aria-haspopup", "dialog"); sostBtn.setAttribute("aria-expanded", "false");
      sostBtn.onclick = () => (sostPop.classList.contains("hidden") ? apriSostieni() : chiudiSostieni());
      sostPop = el("div", "punta-pop sostieni-pop hidden"); sostPop.setAttribute("role", "dialog"); sostPop.setAttribute("aria-modal", "true");
      sostPop.setAttribute("aria-label", L("Sostieni la prossima battaglia", "Back the next battle"));
      sostPop.append(el("div", "pbox"));
      sostPop.addEventListener("click", (e) => { if (e.target === sostPop) chiudiSostieni(); });
      sostPop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); chiudiSostieni(); sostBtn.focus(); } });
      document.body.append(sostBtn, sostPop);
    }
    sostBtn.hidden = !visibile;
    if (!visibile) { chiudiSostieni(); return; }
    const f = p.fronte, mio = r.mieiAiuti?.find((x) => x.k === p.k && x.fronte === p.chiave);
    const tempo = mmss(Math.max(0, resta));
    const etichetta = mio ? L(`Sostenuto · ${mio.costo}`, `Backed · ${mio.costo}`) : L(`Sostieni · ${tempo}`, `Back · ${tempo}`);
    if (sostBtn.dataset.t !== etichetta) {
      sostBtn.dataset.t = etichetta;
      sostBtn.replaceChildren(ICO("scudo"), el("span", null, etichetta));
      sostBtn.classList.toggle("fatta", !!mio);
    }
    if (sostPop.classList.contains("hidden")) return;
    const pbox = sostPop.firstChild, tEl = pbox.querySelector(".ptempo");
    if (tEl) tEl.textContent = L(`chiude tra ${tempo}`, `closes in ${tempo}`);
    const firma = JSON.stringify([p.k, p.chiave, p.monete, p.conta, mio?.lato, mio?.costo, aiutoInInvio, sostPosta, window.AM_UTENTE?.io?.punti]);
    if (pbox.dataset.firma === firma) return;
    pbox.dataset.firma = firma;
    const min = p.min || p.costo, max = p.max || p.costo, tetto = p.tetto || 15, perMoneta = p.perMoneta || 0.03;
    if (sostPosta == null || sostPosta < min || sostPosta > max) sostPosta = Math.min(max, Math.max(min, p.costo || 20));
    // stessa formula del server (Andrea 03/12): +0,03% a moneta, tetto +15%
    const bonus = (m) => (m > 0 ? +Math.min(tetto, m * perMoneta).toFixed(1) : 0);
    const pc = (x) => dec(String(x));
    const nomeDi = (k) => cap(k === "a" ? f.na : f.nd);
    // testa
    const testa = el("div", "phead");
    const x = el("button", "pchiudi", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = () => { chiudiSostieni(); sostBtn.focus(); };
    testa.append(el("span", "pk", L("Prossima battaglia", "Next battle")), el("span", "ptempo", L(`chiude tra ${tempo}`, `closes in ${tempo}`)), x);
    // i due sfidanti, con il bonus raccolto finora
    const lato = (k) => {
      const d = el("div", "pfig " + k), n = p.conta?.[k] || 0, mon = p.monete?.[k] || 0;
      d.append(flagImg(k === "a" ? f.a : f.d, "pflag"), el("div", "pnm", nomeDi(k)),
        el("div", "pbonus", `+${pc(p.bonusLati?.[k] ?? bonus(mon))}%`),
        el("div", "pfz", n ? L(`${n} ${n === 1 ? "sostenitore" : "sostenitori"} · ${mon} monete`, `${n} ${n === 1 ? "backer" : "backers"} · ${mon} coins`) : L("nessun sostegno", "no support yet")));
      return d;
    };
    const vs = el("div", "pvs"); vs.append(lato("a"), el("div", "pvsx", "VS"), lato("d"));
    const kids = [testa, vs, el("p", "pnota", L(`Le monete di tutti si sommano. Ognuno può dare al massimo +${pc(+(max * perMoneta).toFixed(1))}%: per arrivare a +${tetto}% servono più sostenitori.`,
      `Everyone’s coins add up. Each viewer can add at most +${pc(+(max * perMoneta).toFixed(1))}%: reaching +${tetto}% takes several backers.`))];
    if (mio) {
      const ok = el("div", "pfatta");
      ok.append(el("span", "pic", "✓"), el("div", null, L(`Hai sostenuto ${nomeDi(mio.lato)} con ${mio.costo} monete`, `You backed ${nomeDi(mio.lato)} with ${mio.costo} coins`)),
        el("small", null, L("Se il fronte cambia, le monete ti vengono restituite.", "If the front changes, your coins are refunded.")));
      kids.push(ok);
    } else {
      // importo: tasti rapidi o a mano, da min a max
      const imp = el("div", "pimp");
      imp.append(el("div", "pk", L("Quante monete", "Coins")));
      const rapidi = el("div", "prapidi");
      for (const v of [10, 25, 50, 100, 200].filter((v) => v >= min && v <= max).slice(-4)) {
        const b = el("button", v === sostPosta ? "on" : null, String(v)); b.type = "button"; b.setAttribute("aria-pressed", String(v === sostPosta));
        b.onclick = () => { sostPosta = v; renderProssimaBattaglia(); };
        rapidi.append(b);
      }
      const riga = el("label", "pmano"), inp = el("input");
      inp.type = "number"; inp.min = min; inp.max = max; inp.step = 1; inp.inputMode = "numeric"; inp.value = sostPosta;
      inp.onchange = () => { const v = Math.round(Number(inp.value)); sostPosta = Math.min(max, Math.max(min, Number.isFinite(v) ? v : min)); renderProssimaBattaglia(); };
      riga.append(el("span", null, L("Altro importo", "Other amount")), inp, el("small", null, `max ${max}`));
      imp.append(rapidi, riga);
      const saldo = window.AM_UTENTE?.io?.punti;
      if (saldo != null) imp.append(el("small", "psaldo", L(`Saldo: ${saldo} monete`, `Balance: ${saldo} coins`)));
      kids.push(imp);
      const scelte = el("div", "pscelte");
      for (const k of ["a", "d"]) {
        const prima = p.bonusLati?.[k] ?? bonus(p.monete?.[k] || 0), dopo = bonus((p.monete?.[k] || 0) + sostPosta);
        const b = el("button", "pscegli " + k); b.type = "button";
        b.append(el("span", null, L(`Sostieni ${nomeDi(k)}`, `Back ${nomeDi(k)}`)), el("b", null, `+${pc(prima)}% → +${pc(dopo)}%`));
        b.disabled = aiutoInInvio;
        b.onclick = () => sostieniProssimaBattaglia(p, r.turno, k, sostPosta);
        scelte.append(b);
      }
      kids.push(scelte, el("p", "pvinci", L("Il bonus vale solo per questa battaglia. Dopo si aprono le puntate.", "The bonus counts for this battle only. Betting opens next.")));
    }
    pbox.replaceChildren(...kids);
  }

  // Andrea 03/12: la battaglia in tre passi chiari. Barra in alto con i passi e il conto alla rovescia
  // (Sorteggio → Sostieni → Scommetti → Battaglia) e i due paesi del sorteggio con i confini rosso (attacca) e blu
  // (difende) sul globo dal momento dell'annuncio; il globo li inquadra una volta, se non stai esplorando altrove.
  let passiBar = null, annuncioVisto = null;
  function renderPassi() {
    const r = LP.dati, p = r?.quindici ? r.prossimo : null, ora = oraS();
    const attivo = !!(p && r.turno === ep?.id && !libera && !assenza && guardando());
    // durante uno scontro in onda il globo mostra quello (M.annuncioOwners cede il passo al fronte vero)
    M.setAnnuncio?.(attivo && p.at > ora ? { a: p.fronte.a, d: p.fronte.d } : null);
    if (attivo && p.k !== annuncioVisto && p.at > ora) {
      annuncioVisto = p.k;
      const pf = window.GD_FX?.puntiConfine?.(p.fronte.ta, p.fronte.td)?.filter(Boolean);
      const libero = schedaO == null && Date.now() - toccata > 12000 && LP.inOnda == null;
      if (libero && pf?.length === 2 && window.GD_GLOBO?.on) {
        const dist = window.d3.geoDistance(...pf);
        window.GD_GLOBO.versoCoordinate(pf, REDUCE ? 1 : 900, dist < 0.026 ? Math.min(10, 0.13 / Math.max(dist, 0.013)) : undefined);
      }
    }
    if (!passiBar && !attivo) return;
    if (!passiBar) {
      passiBar = el("div", "passi-bar"); passiBar.setAttribute("role", "status"); passiBar.setAttribute("aria-live", "off");
      document.body.append(passiBar);
    }
    // mentre una battaglia è in onda c'è il suo riquadro: la barra della prossima si fa da parte (due sfide insieme confondono)
    passiBar.hidden = !attivo || LP.inOnda != null;
    if (passiBar.hidden) return;
    const f = p.fronte;
    const fase = p.at <= ora ? 3 : ora < p.apre ? 1 : 2;
    const resta = (t) => mmss(Math.max(0, Math.ceil((t - ora) / 1000)));
    const nomi = [L("Sorteggio", "Draw"), L("Sostieni", "Back"), L("Scommetti", "Bet"), L("Battaglia", "Battle")];
    const firma = JSON.stringify([fase, f?.a, f?.d, fase === 1 ? resta(p.apre) : fase === 2 ? resta(p.at) : ""]);
    if (passiBar.dataset.firma === firma) return;
    passiBar.dataset.firma = firma;
    const riga = el("div", "passi");
    nomi.forEach((n, i) => {
      const s = el("span", "passo" + (i < fase ? " fatto" : i === fase ? " ora" : ""));
      s.append(el("b", null, i < fase ? "✓" : String(i + 1)), el("span", null, n));
      if (i === fase && fase === 1) s.append(el("em", null, resta(p.apre)));
      if (i === fase && fase === 2) s.append(el("em", null, resta(p.at)));
      riga.append(s);
    });
    const kids = [riga];
    if (f) {
      const chi = el("div", "passi-chi");
      chi.append(flagImg(f.a, "pflag"), el("b", "rosso", cap(f.na)), el("span", null, L(" contro ", " vs ")), el("b", "blu", cap(f.nd)), flagImg(f.d, "pflag"));
      kids.push(chi);
    }
    passiBar.replaceChildren(...kids);
  }

  async function sostieniProssimaBattaglia(p, turno, lato, monete = p.costo) {
    const U = window.AM_UTENTE;
    if (!U || aiutoInInvio) return;
    if (p.apre && (!p.sostegniAperti || p.apre <= oraS())) {
      U.toast(L("Sostegni chiusi. Le quote sono fissate.", "Support closed. Odds are locked.")); return;
    }
    if (p.at <= oraS()) { U.toast(L("La battaglia è già iniziata.", "The battle has already started.")); return; }
    if (!U.pronto()) { U.richiedi(() => sostieniProssimaBattaglia(p, turno, lato, monete)); return; }
    // niente seconda finestra di conferma: il bottone dice già chi sostieni e di quanto sale il bonus
    aiutoInInvio = true;
    renderProssimaBattaglia();
    try {
      const j = await U.api("diretta/sostegno-classico", { id: U.id, k: p.k, fronte: p.chiave, turno, lato, monete });
      if (j?.ok) {
        if (j.stato === "rimborsato") U.toast(L("Il sostegno è stato rimborsato.", "Support was refunded."));
        U.load();
      } else {
        U.toast(j?.codice === "scaduto" ? L("La battaglia è iniziata o il fronte è cambiato.", "The battle started or the front changed.")
          : L("Sostegno non disponibile. Controlla le monete che hai.", "Support unavailable. Check your coins."));
      }
      await lampoCarica();
      return !!j?.ok;
    } finally {
      aiutoInInvio = false;
      renderProssimaBattaglia();
    }
  }

  // Andrea 26/11: la puntata è un bottone in basso a sinistra (dall'altra parte di Agisci) che apre un pop-up da
  // "copertina": le due bandiere una contro l'altra, probabilità, importo (tasti rapidi o a mano fino al massimo),
  // un bottone per lato con la quota, la conferma dentro il pop-up e l'esito dello scontro precedente in una scheda.
  let puntaBtn, puntaPop, puntaPosta = null, mercatoInInvio = false;
  const mostraQuota = (v) => dec(Number(v).toFixed(2)) + "×";
  const percentualeLive = (v) => dec((v * 100).toFixed(1)) + "%";
  function testoIncasso(p) {
    if (p.stato === "vinta") return L(`Puntata vinta · +${p.incasso} monete`, `Bet won · +${p.incasso} coins`);
    if (p.stato === "rimborsata") return L(`Puntata rimborsata · +${p.incasso} monete`, `Bet refunded · +${p.incasso} coins`);
    return L(`Puntata persa · −${p.posta} monete`, `Bet lost · −${p.posta} coins`);
  }
  // scheda dell'esito precedente: chi ha battuto chi, su chi avevi puntato, quanto hai vinto o perso
  function schedaEsito(p) {
    const f = p.fronte || {}, mio = cap((p.lato === "a" ? f.na : f.nd) || ""), altro = cap((p.lato === "a" ? f.nd : f.na) || "");
    const cls = p.stato === "vinta" ? "vinta" : p.stato === "rimborsata" ? "pari" : "persa";
    const box = el("div", "pesito " + cls), ic = el("span", "pic", p.stato === "vinta" ? "✓" : p.stato === "rimborsata" ? "=" : "✕");
    ic.setAttribute("aria-hidden", "true");
    const txt = el("div", "ptxt"), riga = el("div", "pr");
    txt.append(el("div", "pk", L("Scontro precedente", "Previous battle")));
    if (p.stato === "vinta") riga.append(B(mio), L(" vince", " wins"));
    else if (p.stato === "rimborsata") riga.append(L("Pareggio: posta restituita", "Draw: stake returned"));
    else { if (p.quota <= 1.5) riga.append(L("Sorpresa: ", "Upset: ")); riga.append(B(altro), L(" batte ", " beats "), B(mio)); }
    txt.append(riga, el("div", "ps", L(`Avevi puntato ${p.posta} su ${mio} a ${mostraQuota(p.quota)}`, `You bet ${p.posta} on ${mio} at ${mostraQuota(p.quota)}`)));
    const v = el("b", "pv", p.stato === "vinta" ? `+${p.incasso - p.posta}` : p.stato === "rimborsata" ? "±0" : `−${p.posta}`);
    box.append(ic, txt, v);
    return box;
  }
  // la battaglia della puntata è già andata in onda? (k dello scontro dall'ora di inizio)
  const kPuntata = (p) => Math.round(p.at / lpSlot());
  const puntataInOnda = (p) => LP.giocato >= kPuntata(p) && LP.inOnda !== kPuntata(p);
  let esitoBox = null;
  function esitoPuntataInOnda() {
    const p = LP.esitoInAttesa;
    if (!p) return;
    // se la battaglia non va in onda (scheda nascosta, recupero in silenzio) l'esito esce comunque dopo un minuto
    if (!puntataInOnda(p) && oraS() - p.at < 60000) return;
    LP.esitoInAttesa = null;
    window.AM_UTENTE?.load();
    if (!esitoBox) {
      esitoBox = el("div", "esito-puntata hidden"); esitoBox.setAttribute("role", "status");
      esitoBox.onclick = () => esitoBox.classList.add("hidden");
      document.body.append(esitoBox);
    }
    esitoBox.replaceChildren(schedaEsito(p));
    esitoBox.classList.remove("hidden");
    clearTimeout(esitoBox.t);
    esitoBox.t = setTimeout(() => esitoBox.classList.add("hidden"), 7000);
  }
  function chiudiPunta() { if (puntaPop) puntaPop.classList.add("hidden"); puntaBtn?.setAttribute("aria-expanded", "false"); }
  function apriPunta() {
    if (!puntaPop) return;
    puntaPop.classList.remove("hidden"); puntaBtn?.setAttribute("aria-expanded", "true");
    if (puntaPop.querySelector(".pbox")) puntaPop.querySelector(".pbox").dataset.firma = "";
    renderMercatoLive();
    puntaPop.querySelector(".pchiudi")?.focus();
  }
  function renderMercatoLive() {
    const r = LP.dati, m = r?.mercato;
    const visibile = !!(r?.quindici && r.turno === ep?.id && m && !libera && !assenza && !document.hidden && guardando());
    if (!puntaBtn && !visibile) return;
    if (!puntaBtn) {
      puntaBtn = el("button", "punta-btn"); puntaBtn.type = "button"; puntaBtn.setAttribute("aria-haspopup", "dialog"); puntaBtn.setAttribute("aria-expanded", "false");
      puntaBtn.onclick = () => (puntaPop.classList.contains("hidden") ? apriPunta() : chiudiPunta());
      puntaPop = el("div", "punta-pop hidden"); puntaPop.setAttribute("role", "dialog"); puntaPop.setAttribute("aria-modal", "true");
      puntaPop.setAttribute("aria-label", L("Punta sul prossimo scontro", "Bet on the next battle"));
      const pbox = el("div", "pbox");
      puntaPop.append(pbox);
      puntaPop.addEventListener("click", (e) => { if (e.target === puntaPop) chiudiPunta(); });
      puntaPop.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); chiudiPunta(); puntaBtn.focus(); } });
      document.body.append(puntaBtn, puntaPop);
    }
    puntaBtn.hidden = !visibile;
    if (!visibile) { chiudiPunta(); return; }
    const resta = Math.max(0, Math.ceil((m.quadro.at - oraS()) / 1000)), aperto = m.aperto && resta > 0;
    // bottone: tempo che resta, oppure la puntata fatta
    const etichetta = m.mia ? L(`Puntata · ${m.mia.posta}`, `Bet · ${m.mia.posta}`) : aperto ? L(`Punta · ${mmss(resta)}`, `Bet · ${mmss(resta)}`) : L("Puntate chiuse", "Bets closed");
    if (puntaBtn.dataset.t !== etichetta) {
      puntaBtn.dataset.t = etichetta;
      puntaBtn.replaceChildren(ICO("dado"), el("span", null, etichetta));
      puntaBtn.classList.toggle("fatta", !!m.mia);
    }
    if (puntaPop.classList.contains("hidden")) return;
    const pbox = puntaPop.firstChild, tempo = pbox.querySelector(".ptempo");
    if (tempo) tempo.textContent = aperto ? L(`chiude tra ${mmss(resta)}`, `closes in ${mmss(resta)}`) : L("chiuse", "closed");
    const firma = JSON.stringify([m.id, aperto, m.mia?.stato, m.mia?.posta, r.ultimaPuntata?.mercato, mercatoInInvio, puntaPosta, m.stime.quote, window.AM_UTENTE?.io?.punti]);
    if (pbox.dataset.firma === firma) return;
    pbox.dataset.firma = firma;
    const f = m.quadro.fronte, pa = m.stime.prob.a, pd = m.stime.prob.d;
    if (puntaPosta == null || puntaPosta < m.min || puntaPosta > m.max) puntaPosta = Math.min(m.max, Math.max(m.min, 50));
    // testa
    const testa = el("div", "phead");
    const x = el("button", "pchiudi", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = () => { chiudiPunta(); puntaBtn.focus(); };
    testa.append(el("span", "pk", L("Prossimo scontro", "Next battle")), el("span", "ptempo", aperto ? L(`chiude tra ${mmss(resta)}`, `closes in ${mmss(resta)}`) : L("chiuse", "closed")), x);
    // i due sfidanti
    const lato = (k) => {
      const d = el("div", "pfig " + k), fl = flagImg(k === "a" ? f.a : f.d, "pflag");
      d.append(fl, el("div", "pnm", cap(k === "a" ? f.na : f.nd)), el("div", "pfz", L(`Forza ×${fmtN(k === "a" ? m.quadro.ma : m.quadro.md)}`, `Strength ×${fmtN(k === "a" ? m.quadro.ma : m.quadro.md)}`)));
      return d;
    };
    const vs = el("div", "pvs"); vs.append(lato("a"), el("div", "pvsx", "VS"), lato("d"));
    // barra delle probabilità
    const barra = el("div", "pbar"), ba = el("i", "a"), bd = el("i", "d");
    ba.style.width = (pa * 100).toFixed(1) + "%"; bd.style.width = (pd * 100).toFixed(1) + "%";
    barra.append(ba, bd);
    const leg = el("div", "pleg");
    leg.append(el("span", "a", percentualeLive(pa)), el("span", null, L(`pareggio ${percentualeLive(m.stime.prob.pari)} · posta resa`, `draw ${percentualeLive(m.stime.prob.pari)} · stake back`)), el("span", "d", percentualeLive(pd)));
    const kids = [testa, vs, barra, leg];
    if (m.stime.sorpresa) kids.push(el("p", "pnota", L(`Il più debole vince sempre almeno il 12% delle volte: colpo di fortuna, poi resiste.`, `The underdog always wins at least 12% of the time: a stroke of luck, then it holds.`)));
    if (f.pattoRotto) kids.push(el("p", "pnota", L("Il patto tra le due potenze è stato rotto.", "The pact between these powers has been broken.")));
    if (m.mia) {
      // conferma dentro il pop-up (niente avviso che copre il titolo)
      const nome = cap(m.mia.lato === "a" ? f.na : f.nd), ok = el("div", "pfatta");
      ok.append(el("span", "pic", "✓"), el("div", null, L(`Hai puntato ${m.mia.posta} su ${nome} a ${mostraQuota(m.mia.quota)}`, `You bet ${m.mia.posta} on ${nome} at ${mostraQuota(m.mia.quota)}`)),
        el("small", null, L(`Se vince ricevi ${Math.floor(m.mia.posta * m.mia.quota)} monete`, `If it wins you get ${Math.floor(m.mia.posta * m.mia.quota)} coins`)));
      kids.push(ok);
    } else if (aperto) {
      // importo: tasti rapidi o a mano, da m.min a m.max
      const imp = el("div", "pimp");
      imp.append(el("div", "pk", L("Quanto punti", "Stake")));
      const rapidi = el("div", "prapidi");
      // Andrea 03/12: tasto del massimo; se non hai abbastanza monete mette tutto il saldo
      const saldoP = window.AM_UTENTE?.io?.punti;
      const massimo = saldoP == null ? m.max : Math.max(m.min, Math.min(m.max, saldoP));
      for (const v of [10, 100, 500].filter((v) => v >= m.min && v < m.max)) {
        const b = el("button", v === puntaPosta ? "on" : null, String(v)); b.type = "button"; b.setAttribute("aria-pressed", String(v === puntaPosta));
        b.onclick = () => { puntaPosta = v; renderMercatoLive(); };
        rapidi.append(b);
      }
      const bMax = el("button", puntaPosta === massimo ? "on" : null, L(`Max ${m.max}`, `Max ${m.max}`)); bMax.type = "button";
      bMax.setAttribute("aria-pressed", String(puntaPosta === massimo));
      bMax.onclick = () => { puntaPosta = massimo; renderMercatoLive(); };
      rapidi.append(bMax);
      const riga = el("label", "pmano"), inp = el("input");
      inp.type = "number"; inp.min = m.min; inp.max = m.max; inp.step = 1; inp.inputMode = "numeric"; inp.value = puntaPosta;
      inp.onchange = () => { const v = Math.round(Number(inp.value)); puntaPosta = Math.min(m.max, Math.max(m.min, Number.isFinite(v) ? v : m.min)); renderMercatoLive(); };
      riga.append(el("span", null, L("Altro importo", "Other amount")), inp, el("small", null, L(`max ${m.max}`, `max ${m.max}`)));
      imp.append(rapidi, riga);
      const saldo = window.AM_UTENTE?.io?.punti;
      if (saldo != null) imp.append(el("small", "psaldo", L(`Saldo: ${saldo} monete`, `Balance: ${saldo} coins`)));
      kids.push(imp);
      const scelte = el("div", "pscelte");
      for (const k of ["a", "d"]) {
        const q = m.stime.quote[k], b = el("button", "pscegli " + k); b.type = "button";
        b.append(el("span", null, L(`Punta su ${cap(k === "a" ? f.na : f.nd)}`, `Bet on ${cap(k === "a" ? f.na : f.nd)}`)), el("b", null, q ? mostraQuota(q) : "—"));
        b.disabled = q == null || mercatoInInvio;
        b.onclick = () => inviaPuntata(m, k, puntaPosta);
        scelte.append(b);
      }
      kids.push(scelte);
      const qa = m.stime.quote.a, qd = m.stime.quote.d;
      kids.push(el("p", "pvinci", L(`Con ${puntaPosta}: ${cap(f.na)} paga ${qa ? Math.floor(puntaPosta * qa) : "—"}, ${cap(f.nd)} paga ${qd ? Math.floor(puntaPosta * qd) : "—"}`,
        `With ${puntaPosta}: ${cap(f.na)} pays ${qa ? Math.floor(puntaPosta * qa) : "—"}, ${cap(f.nd)} pays ${qd ? Math.floor(puntaPosta * qd) : "—"}`)));
    } else {
      kids.push(el("p", "pnota", resta > 0 ? L("Il fronte è cambiato. Le puntate vengono rimborsate.", "The front changed. Bets will be refunded.") : L("Puntate chiuse: lo scontro sta per iniziare.", "Bets closed: the battle is about to start.")));
    }
    if (m.quadro.sa || m.quadro.sd) {
      // sa/sd = monete di sostegno raccolte; bonus con la formula del server (20 × m / (m + 60))
      const pc = (x) => dec(String(x > 0 ? +(20 * x / (x + 60)).toFixed(1) : 0));
      kids.push(el("p", "pnota", L(`Sostegni confermati · ${cap(f.na)} +${pc(m.quadro.sa || 0)}% · ${cap(f.nd)} +${pc(m.quadro.sd || 0)}%`,
        `Confirmed support · ${cap(f.na)} +${pc(m.quadro.sa || 0)}% · ${cap(f.nd)} +${pc(m.quadro.sd || 0)}%`)));
    }
    const piede = el("div", "ppiede");
    if (r.ultimaPuntata && puntataInOnda(r.ultimaPuntata)) piede.append(schedaEsito(r.ultimaPuntata));
    if (r.ultimaPuntata?.stato === "persa" && aperto && !m.mia) {
      const qmax = Math.max(m.stime.quote.a || 0, m.stime.quote.d || 0);
      if (qmax) piede.append(el("p", "privinci", L(`Rifatti subito: il prossimo scontro paga fino a ${mostraQuota(qmax)}`, `Win it back: the next battle pays up to ${mostraQuota(qmax)}`)));
    }
    const calcolo = el("details", "live-calcolo");
    calcolo.append(el("summary", null, L("Come si calcolano le quote", "How odds are calculated")),
      el("p", null, L("Ciascun lato somma tre dadi e moltiplica il totale per la sua forza effettiva. Le percentuali contano tutte le combinazioni. Il più debole ha sempre almeno il 12%: se vince per sorpresa resiste, senza conquistare.",
        "Each side adds three dice and multiplies the sum by its effective strength. The percentages count every dice combination. The underdog always has at least 12%: if it wins by surprise it holds, without conquering.")));
    for (const [k, nome] of [["a", f.na], ["d", f.nd]]) {
      const fattori = m.quadro.fattori?.[k];
      if (!fattori) continue;
      const formula = [fattori.base, fattori.coalizione && 1.08, fattori.colpi, fattori.lontano, fattori.blocco && 1.06].filter(Boolean).map(fmtN).join(" × ");
      const cause = [fattori.coalizione && L("coalizione", "coalition"), fattori.colpi && L("danni subiti", "damage taken"),
        fattori.lontano && L("distanza dalla capitale", "distance from the capital"), fattori.blocco && L("difesa del blocco", "bloc defence")].filter(Boolean);
      calcolo.append(el("p", null, `${cap(nome)} · ${formula} = ${fmtN(k === "a" ? m.quadro.ma : m.quadro.md)}${cause.length ? " (" + cause.join(", ") + ")" : ""}`));
    }
    calcolo.append(el("p", null, L("La quota lorda divide la probabilità di un esito decisivo per la probabilità di vittoria del lato scelto.",
      "Gross odds divide the probability of a decisive result by the selected side’s probability of winning.")));
    piede.append(calcolo);
    kids.push(piede);
    pbox.replaceChildren(...kids);
  }
  async function inviaPuntata(m, lato, posta) {
    const U = window.AM_UTENTE;
    if (!U || mercatoInInvio || oraS() >= m.quadro.at || !Number.isInteger(posta) || posta < m.min || posta > m.max) return;
    if (!U.pronto()) { U.richiedi(() => inviaPuntata(m, lato, posta)); return; }
    // niente seconda finestra di conferma: il bottone dice già lato e quota, la frase sotto quanto paga
    mercatoInInvio = true;
    renderMercatoLive();
    try {
      const j = await U.api("diretta/punta", { id: U.id, mercato: m.id, lato, posta });
      if (j?.ok) { m.mia = j; U.load(); }
      else U.toast(j?.errore === "chiuso" ? L("Puntate chiuse o fronte cambiato.", "Bets closed or the front changed.")
        : L("Puntata non accettata. Controlla saldo e importo.", "Bet declined. Check your balance and stake."));
      await lampoCarica();
    } finally {
      mercatoInInvio = false;
      renderMercatoLive();
    }
  }
  function lampoSilenzio(s) {
    if (!s || s.vuoto || !s.f) return;
    if (s.sfondamento && LP.dati?.turno === ep.id) {
      if (lampoProprieta(terrePrese(s.sfondamento).map((t) => [t, s.sfondamento.o]), tiroClassico(s.tiro))) mondoAggiornato();
    }
    const [h, t] = lampoTesto(s);
    if (s.sfondamento || tiroClassico(s.tiro)) feed(G.state.round, [B(cap(s.f.na)), SPADE(), B(cap(s.f.nd)), ` · ${h}: ${t}`], s.sfondamento ? "ev" : undefined);
  }
  async function playLampo(k) {
    const S = lpSlot(), t0 = k * S;
    let s = LP.dati?.turno === ep.id && LP.dati.scontri?.find((x) => x.k === k);
    // il fronte è già noto (proposto e votato durante lo scontro prima): si inquadra e i dadi partono subito
    const fr = $("#fight");
    LP.busy = true;
    for (let i = 0; !s && i < 10; i++) {
      await lampoCarica();
      s = LP.dati?.turno === ep.id && LP.dati.scontri?.find((x) => x.k === k);
      if (!s) await zz(250);
    }
    if (assenza) return;
    if (libera || !s || s.vuoto || !s.f) { if (s) LP.giocato = k; return; }

    stage(1, true); fr.classList.remove("hidden"); fr.classList.add("lampo");
    $("#cardA").className = "card atk"; $("#cardD").className = "card def";
    $("#vHead").textContent = ""; $("#vSub").textContent = ""; tally(null, false); $("#duels").replaceChildren(); $("#why").replaceChildren(); $("#cardA").replaceChildren(); $("#cardD").replaceChildren();
    // Andrea 23/11 ("ogni 15 secondi è una mitragliatrice"): prima la dichiarazione con le animazioni sul fronte, poi i dadi
    // girano. Andrea 24/11 ("lagga e si vede già il risultato"): un lancio alla volta, prima la coppia 1 di entrambe le
    // parti, poi la 2, poi la 3. Le facce cambiano sul posto (niente ricostruzione delle righe, che scattava)
    const agita = () => {
      for (const d of $("#duels").querySelectorAll(".die.roll")) {
        d.textContent = String(1 + Math.floor(Math.random() * 6));
        d.style.setProperty("--r", Math.round(Math.random() * 60 - 30) + "deg");
      }
    };
    const gira = async (l) => {
      if (REDUCE) return;
      duelRows(l, 0, true);
      for (let i = 1; i <= 3; i++) {
        suono("giro");
        for (let t = 0; t < (i === 1 ? 12 : 10); t++) { if (assenza) return; agita(); await zz(70); }
        if (assenza) return;
        duelRows(l, i, true, i); suono("fermo"); // si ferma la coppia i, le altre continuano a girare
      }
      await zz(500);
    };
    const f = s.f, classica = tiroClassico(s.tiro);
    const carteA = $("#cardA"), carteD = $("#cardD");
    if (classica) {
      $("#stage").textContent = L("Sorteggio · attaccante", "Draw · attacker");
      carteD.hidden = true;
      carteA.append(flagImg(f.a), el("div", "role", L("Attaccante", "Attacker")), el("div", "nm", nomeT(f.ta)));
      const spegni = window.GD_GLOBO?.on ? window.GD_GLOBO.evidenziaNotizia([f.ta], "#ffd36b") : null;
      fuoco([f.ta], REDUCE ? 0 : 700, { top: 100, bottom: Math.max(110, fr.offsetHeight + 25), maxZoom: 7 });
      say(L(`Attacca ${nomeT(f.ta)}`, `Attacking territory: ${nomeT(f.ta)}`));
      try { await zz(5000); } finally { spegni?.(); carteD.hidden = false; }
      if (libera || assenza) return;
      $("#stage").textContent = L("Sorteggio · difensore", "Draw · defender");
    }
    fightOther = { a: f.a, d: f.d };
    card("#cardA", f.a, true, f.ma, 0);
    card("#cardD", f.d, false, f.md, 0);
    const motivo = classica ? [B(L("In gioco", "At stake")), `${nomeT(f.ta)} · ${nomeT(f.td)}`] : f.why ? [B(L("Fronte", "Front")), T(f.why)] : [B(L("Fronte", "Front"))];
    const fronte = el("div", "fr"); fronte.append(`${nomeT(f.ta)} → ${nomeT(f.td)}`, s.voto ? el("small", null, L(" · scelto dagli spettatori", " · chosen by viewers")) : "");
    $("#why").replaceChildren(...motivo, fronte);
    M.setFight({ a: f.ta, d: f.td });
    const puntiFronte = window.GD_FX?.puntiConfine(f.ta, f.td).filter(Boolean);
    if (puntiFronte?.length === 2 && window.GD_GLOBO?.on && schedaO == null && Date.now() - toccata >= 12000) {
      const distanza = window.d3.geoDistance(...puntiFronte);
      const zoomFronte = distanza < 0.026 ? Math.min(10, 0.13 / Math.max(distanza, 0.013)) : undefined;
      window.GD_GLOBO.versoCoordinate(puntiFronte, REDUCE ? 1 : 600, zoomFronte);
    } else {
      fuoco([f.ta, f.td], REDUCE ? 0 : 600, { top: 100, bottom: Math.max(110, fr.offsetHeight + 25), maxZoom: 9 });
    }
    if (classica && !REDUCE) await zz(650);
    if (assenza) return;
    window.GD_FX?.inizio(f.ta, f.td, { vinceA: classica || !s.tiro.vince ? null : s.tiro.vince === "a" });
    lampoVoto();
    say(L(`${cap(f.na)} attacca ${f.nd}`, `${cap(f.na)} attacks ${f.nd}`));
    await zz(REDUCE ? 0 : 2200); // dichiarazione: carte, motivo, fronte, artiglieria e mezzi sul globo
    if (assenza) return;
    stage(2); $("#stage").textContent = L("Battaglia", "Battle");
    const l = lancioLampo(s);
    await gira(l);
    if (libera || assenza) return;
    // fermato il terzo lancio: punteggio ed effetto
    duelRows(l, 3, false); tally(l, true);
    const terre = terrePrese(s.sfondamento);
    const rects = terre.length ? M.snapshot([f.ta, f.td, ...terre]) : null;
    if (terre.length && LP.dati?.turno === ep.id) {
      const prev = Object.fromEntries(terre.map((t) => [t, G.state.owner[t]]));
      if (lampoProprieta(terre.map((t) => [t, s.sfondamento.o]), classica)) {
        G.buildAdj(); M.rebuild();
        const contro = s.tiro.vince === "d";
        M.conquestFrom(terre, prev, rects, 900, { origine: contro ? f.td : f.ta, contro });
      }
    }
    LP.giocato = k;
    if (window.GD_FX) window.GD_FX.esito({ taken: terre, vinto: s.tiro.vince ? s.tiro.vince === "a" : null, elim: null });
    if (s.tiro.vince) { $("#cardA").classList.add(s.tiro.vince === "a" ? "win" : "lose"); $("#cardD").classList.add(s.tiro.vince === "a" ? "lose" : "win"); }
    const [vh, vs] = lampoTesto(s);
    $("#vHead").textContent = vh; $("#vSub").textContent = vs;
    // il sostegno degli spettatori: si legge se ha inciso
    // effetti immediati: paese colpito da un missile, alleato appena entrato in guerra (punto 5)
    let supporto;
    if (classica && s.tiro.sostegno) {
      const bonus = s.tiro.sostegno;
      const note = [["a", f.na], ["d", f.nd]].filter(([lato]) => bonus[lato].n)
        .map(([lato, nome]) => `${cap(nome)} +${dec(bonus[lato].punti.toFixed(2))}`);
      const mio = LP.dati?.mieiAiuti?.find((x) => x.k === k && x.stato === "applicato");
      supporto = el("p", "lampo-inciso",
        L(`Sostegno degli spettatori · ${note.join(" · ")}`, `Viewer support · ${note.join(" · ")}`));
      if (mio) supporto.append(document.createTextNode(L(` · Le tue monete: ${mio.costo} su ${bonus[mio.lato].monete || mio.costo}`,
        ` · Your coins: ${mio.costo} of ${bonus[mio.lato].monete || mio.costo}`)));
      if (bonus.inciso) supporto.append(document.createTextNode(L(" · Ha cambiato il verdetto", " · Changed the result")));
      $("#result").append(supporto);
    }
    if (!classica) {
      const ef = s.eff || {}, note = [];
      const extra = (s.tiro.extra.A.length - (ef.aA || 0)) + (s.tiro.extra.D.length - (ef.aD || 0)); // dadi degli spettatori (senza quelli degli alleati)
      if (ef.mA) note.push(L(`${cap(f.na)} indebolito dai colpi subiti (×${fmtN(ef.mA)})`, `${cap(f.na)} weakened by strikes (×${fmtN(ef.mA)})`));
      if (ef.mD) note.push(L(`${cap(f.nd)} indebolito dai colpi subiti (×${fmtN(ef.mD)})`, `${cap(f.nd)} weakened by strikes (×${fmtN(ef.mD)})`));
      if (ef.aA) note.push(L(`Gli alleati appena entrati danno un dado a ${f.na}`, `New allies give ${f.na} an extra die`));
      if (ef.aD) note.push(L(`Gli alleati appena entrati danno un dado a ${f.nd}`, `New allies give ${f.nd} an extra die`));
      const sost = el("div", "lampo-azioni");
      sost.id = "lampoSupporto";
      for (const n of note) sost.append(el("p", "lampo-inciso", n));
      if (extra) sost.append(el("p", "lampo-inciso", s.tiro.inciso ? L("Il sostegno degli spettatori ha deciso lo scontro", "Viewer support decided this battle") : L("Sostegno degli spettatori in campo: questa volta non ha cambiato l'esito", "Viewer support was in play: this time it did not change the outcome")));
      const bA = el("button", null, L(`Sostieni ${cap(f.na)} · 20`, `Back ${f.na} · 20`)), bD = el("button", null, L(`Rinforza ${cap(f.nd)} · 20`, `Reinforce ${f.nd} · 20`));
      bA.type = bD.type = "button"; bA.onclick = () => lampoSostieni(f, "a"); bD.onclick = () => lampoSostieni(f, "d");
      sost.append(bA, bD);
      supporto = el("div", "lampo-supporto");
      supporto.append(controlloLampo(L("Sostieni il fronte", "Support the front"), sost), sost);
      $("#result").append(supporto);
    }
    say(`${vh}. ${vs}`);
    stage(3, true);
    if (s.sfondamento || s.tiro.vince || classica) feed(G.state.round, [B(cap(f.na)), SPADE(), B(cap(f.nd)), ` · ${vh} · ${L("dadi", "dice")} ${s.tiro.A.join(" ")} / ${s.tiro.D.join(" ")}`], s.sfondamento ? "ev" : undefined);
    updateBoard();
    // il risultato resta leggibile; poi il globo torna libero fino allo scontro dopo
    const fineVis = classica ? Math.max(t0 + 15000, oraS() + 4500) : t0 + S - 6000;
    while (!libera && !assenza && oraS() < fineVis) { await zz(500); lampoVoto(); }
    supporto?.remove();
  }
  // ---------- corsa alla vittoria (Andrea 23/11: "chi si sta avvicinando, cosa gli manca, dove intervenire") ----------
  // Regola del motore (js/potenze.js, corsaVittoria): maggioranza in REG_N macroregioni tenuta per REG_T turni.
  const NOMI_REG = { europa: ["Europa", "Europe"], "america-settentrionale": ["Nord America", "North America"], "america-centrale": ["America centrale", "Central America"], "america-meridionale": ["Sud America", "South America"], "africa-nord": ["Nord Africa", "North Africa"], "africa-subsahariana": ["Africa subsahariana", "Sub-Saharan Africa"], "asia-occidentale": ["Asia occidentale", "Western Asia"], "asia-orientale": ["Asia orientale", "East Asia"], oceania: ["Oceania", "Oceania"] };
  const nomeReg = (id) => (NOMI_REG[id] ? L(NOMI_REG[id][0], NOMI_REG[id][1]) : id);
  let corsaBox = null, corsaFirma = "";
  function corsaAggiorna() {
    const POT = G.POT;
    if (!POT || !POT.corsaVittoria || !G.state || libera || direttaClassica()) { if (corsaBox) corsaBox.hidden = true; return; }
    let c = null;
    try { c = POT.corsaVittoria()[0]; } catch (e) { c = null; }
    if (!corsaBox) {
      corsaBox = el("button", "corsa"); corsaBox.type = "button"; corsaBox.id = "corsa"; corsaBox.hidden = true;
      corsaBox.onclick = () => { const x = corsaBox._c; if (x && x.dove && x.dove.length) M.focus(x.dove, 650, { maxZoom: 6 }); if (x && window.AM_AZIONI && x.dove && x.dove[0]) { const o = G.state.owner[x.dove[0]]; if (o != null) window.AM_AZIONI.apri({ o, stato: G.state }); } };
      document.body.append(corsaBox);
    }
    if (!c) { corsaBox.hidden = true; return; }
    const N = POT.REG_N || 3, prese = (c.regioni || []).filter((r) => r.quota > (POT.REG_QUOTA || 0.5));
    const firma = JSON.stringify([c.o, prese.map((r) => r.id), c.turniTenuti, c.servono]);
    corsaBox._c = c;
    if (firma === corsaFirma && !corsaBox.hidden) return;
    corsaFirma = firma;
    const manca = c.servono > 0 ? L(`gli mancano ${c.servono} ${c.servono > 1 ? "aree" : "area"}`, `${c.servono} more region${c.servono > 1 ? "s" : ""} needed`) : L(`controllo di ${N} aree: ${Math.round(100 * c.turniTenuti / c.turniServono)}% del tempo richiesto`, `holding ${N} regions: ${Math.round(100 * c.turniTenuti / c.turniServono)}% of the time required`);
    corsaBox.replaceChildren(el("span", "ck", L("Corsa alla vittoria", "Race to victory")), B(cap(c.nome)), el("span", "corsa-dettaglio", ` · ${prese.map((r) => nomeReg(r.id)).join(", ") || "—"} · ${manca}`), el("span", "cf", L("Fermalo", "Stop it")));
    corsaBox.title = `${cap(c.nome)} · ${manca} · ${L("Tocca per vedere dove intervenire", "Tap to see where to intervene")}`;
    corsaBox.setAttribute("aria-label", corsaBox.title);
    corsaBox.hidden = false;
  }
  // azioni della diretta nel menu del globo (web/js/ui.js, registro di Codex): sostegno su un fronte veloce, patto difensivo,
  // proposta di unione. La coalizione con più invitati la registra web/js/ui.js (compito E).
  let azioniRegistrate = false;
  function registraAzioniDiretta() {
    const A = window.AM_AZIONI, U = () => window.AM_UTENTE;
    if (azioniRegistrate || !A || !A.registra) return;
    azioniRegistrate = true;
    const fronteDi = (c) => {
      const F = (LP.dati && LP.dati.fronti) || [];
      const tutti = F.filter((f) => f.a === c.o || f.d === c.o);
      return tutti.find((f) => c.d != null && (f.a === c.d || f.d === c.d)) || tutti.sort((x, y) => (y.p || 0) - (x.p || 0))[0] || null;
    };
    A.registra({
      id: "diretta-sostegno", gruppo: "fronte",
      quando: (c) => !!fronteDi(c),
      titolo: (c) => { const f = fronteDi(c); return f && f.d === c.o ? L("Rinforza la difesa · diretta", "Reinforce the defence · live") : L("Sostieni l’offensiva · diretta", "Back the offensive · live"); },
      costo: () => 20,
      anteprima: (c) => { const f = fronteDi(c); return { coinvolti: f ? [f.a, f.d] : [c.o], effetto: L("Un dado in più nel prossimo scontro di questo fronte (entro un minuto). Il fronte entra tra i due proposti.", "One extra die in this front’s next battle (within a minute). The front joins the two proposed.") }; },
      async conferma(c) {
        const f = fronteDi(c), u = U();
        if (!f) throw new Error(L("Fronte non più attivo", "Front no longer active"));
        const r = await u.api("diretta/sostegno", { id: u.id, f: f.k, lato: f.d === c.o ? "d" : "a" });
        if (!r || !r.ok) throw new Error((r && r.errore) || L("Sostegno non riuscito", "Support failed"));
        const cp = f.coppie && f.coppie[0];
        if (cp && window.GD_FX && window.GD_FX.sostegno) window.GD_FX.sostegno(cp[0], cp[1], f.d === c.o ? "d" : "a");
        return { ...r, stato: "accettato" };
      },
    });
    // patto difensivo, coalizione e unione con più invitati: li registra web/js/ui.js (Codex, proposta-*)
  }
  function lampoBattito() {
    esitoPuntataInOnda();
    renderPassi();
    renderProssimaBattaglia();
    renderMercatoLive();
    if (!dir || libera || !ep || !ep.live || assenza || document.hidden) return;
    const S = lpSlot(), now = oraS(), k = Math.floor(now / S);
    if (k !== LP.kRich && now - k * S > 120) { LP.kRich = k; if (!(LP.busy)) lampoCarica(); }
    else if (Date.now() - LP.t > 5000 && !LP.busy) lampoCarica();
    if (!LP.dati || LP.dati.turno !== ep.id || LP.busy) return;
    // Andrea 24/11 ("non possono esserci guerre che non siano nei sorteggi, ci perdiamo dell'azione"): prima uno scontro
    // arrivato mentre il sito era occupato (altro scontro, notizia, finestra aperta) o con più di 6 s di ritardo passava
    // in silenzio, cioè il territorio cambiava padrone senza battaglia. Ora resta in coda e va in onda appena c'è posto;
    // in silenzio solo quelli rimasti indietro di più di 3 sorteggi (scheda dimenticata aperta, finestra lasciata su)
    const passo = LP.dati.classica ? (LP.dati.ritmo || S) / S : 1;
    const coda = (LP.dati.scontri || []).filter((x) => x.k > LP.giocato && x.k <= k && !(x.k % passo)).sort((x, y) => x.k - y.k);
    for (const s of coda) if (s.k < k - 3 * passo) { lampoSilenzio(s); LP.giocato = s.k; }
    const prossimo = coda.find((x) => x.k > LP.giocato);
    if (!prossimo || dir.occ || playing || !guardando()) return;
    const kk = prossimo.k;
    const diretta = dir;
    diretta.occ = true;
    LP.inOnda = kk;
    playLampo(kk).catch((e) => {
      console.error(e);
      const s = LP.dati?.turno === ep.id && LP.dati.scontri?.find((x) => x.k === kk);
      if (!libera && !assenza && s && kk > LP.giocato) { lampoSilenzio(s); LP.giocato = kk; }
    }).finally(() => {
      diretta.occ = false; LP.busy = false; LP.inOnda = null;
      $("#fight").classList.add("hidden");
      $("#fight").classList.remove("lampo");
      $("#frontiLive").hidden = true;
      M.setFight(null);
      window.GD_FX?.stop();
    });
  }
  // data del mondo (Andrea 17/11): l'anno è quello del motore, il mese scorre con la mezz'ora
  const MESI = L(["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"], ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
  // mese del mondo (0 = gennaio), null fuori dalla diretta: lo usano anche le feste sulla mappa (web/js/simboli.js)
  function meseMondo() {
    if (!dir || libera || !ep || !ep.round || !G.state) return null;
    const f = (Date.now() - new Date(ep.at).getTime() - 240e3) / 1650e3;
    // dopo il turno il motore è già al round successivo (ep.round[1] + 1): è l anno che scorre in questa mezz ora
    return G.state.round > ep.round[1] + 1 ? 0 : Math.max(0, Math.min(11, Math.floor(f * 12)));
  }
  function dataMondo() {
    const r = G.state.round, m = meseMondo();
    return m == null ? String(anno(r)) : `${MESI[m]} ${anno(r)}`;
  }
  function explore() {
    if (dir) return; // in diretta il mondo è già com'è adesso
    // salta subito alla fine dell'episodio: mappa aggiornata
    G.state = P.clone(ep.inizio); startCounts = counts();
    for (const p of ep.passi) P.apply(G.state, p.patch);
    G.buildAdj(); M.rebuild(); updateBoard(); setMeta(); setProgress(ep.passi.length); setPauseBtn();
    const ul = $("#feed"); ul.replaceChildren();
    for (const c of (G.state.chron || []).slice(-25)) feed(c.r, [T(c.t, c)], "ev");
  }

  // tooltip sugli imperi (mouse) e tocco (telefono)
  // scheda del paese: al passaggio del mouse sulla mappa; durante l'episodio solo al clic (Andrea 13/11), e sparisce da sola
  let tipT = 0;
  function showTip(o, x, y, click) {
    const tip = $("#tip");
    clearTimeout(tipT);
    const busy = playing && !waiting; // in pausa tra due scontri la mappa si esplora come a episodio finito
    if (!o || (busy && !click) || (schedaO != null && !click)) { tip.classList.add("hidden"); return; } // con la scheda aperta niente schedina
    if (busy) tipT = setTimeout(() => tip.classList.add("hidden"), 4500);
    const t = G.totals(o);
    const tr = G.tradeOf ? G.tradeOf(o) : 0;
    tip.replaceChildren(flagImg(o), el("div", "nm", G.name(o)), el("div", "st", `${terr(contaTerritori(o))} · ${fmtPop(t.pop)} · ${govName(o)}`));
    const ld = leaderLine(o);
    if (ld) tip.append(el("div", "st", ld));
    if (tr) tip.append(el("div", "st eco", L(`Commercio ${tr} mld · forza ${pct(G.ecoMod(o))}`, `Trade ${tr} bn · strength ${pct(G.ecoMod(o))}`)));
    tip.classList.remove("hidden");
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(window.innerWidth - w - 8, x + 14) + "px";
    tip.style.top = Math.min(window.innerHeight - h - 8, y + 14) + "px";
  }

  // ---------- scheda dell'impero (clic su un territorio) ----------
  let schedaO = null, schedaTerritorio = null, firmaScheda = "", schedaTab = "pan", schedaTabO = null;
  function closeScheda() {
    if (schedaO == null && $("#scheda").classList.contains("hidden")) return;
    schedaO = schedaTerritorio = null; $("#scheda").classList.add("hidden"); M.setSpot && M.setSpot(null);
  }
  // sezione chiusa della scheda: si apre con un tocco
  function sezione(titolo, contenuto) { const d = el("details", "scsez"); d.append(el("summary", null, titolo), contenuto); return d; }
  // opz.fermo (Andrea 22/11, bandierine sul globo): la scheda si apre senza girare il globo
  function openScheda(o, id, opz) {
    if (o == null || !G.ownedBy(o).length) return closeScheda();
    id = M.idVisibile(id);
    schedaO = o;
    schedaTerritorio = id;
    $("#tip").classList.add("hidden");
    const st = G.state, t = G.totals(o), lst = (a) => (a.length ? a.join(", ") : "—");
    const box = $("#scBody"), kids = [];
    // intestazione: bandiera, nome, governo
    const h = el("div", "sch"), txt = el("div");
    const nm = el("div", "scnm", G.name(o)); nm.id = "scNm";
    txt.append(nm, el("div", "scsub", govName(o)));
    h.append(flagImg(o), txt); kids.push(h);
    // numeri
    const num = el("div", "scnum");
    const cell = (v, k) => { const d = el("div"); d.append(B(v), el("span", null, k)); return d; };
    // scheda più asciutta (Andrea 17/11: "troppe informazioni"): tre numeri in vista, il resto nei tab
    num.append(cell(String(contaTerritori(o)), L("territori", "territories")), cell(fmtPop(t.pop), L("abitanti", "people")), cell("×" + fmtN(G.multiplier(o)), L("forza", "strength")));
    // da cosa sale o scende la forza: sostegni, scommesse, disordini... (Andrea 01/12: si vede solo l'aumento della forza)
    const spinte = (G.activeMods ? G.activeMods(o) : []).map((m) => `${EN ? EN.label(m.label) : m.label} ${m.m >= 1 ? "+" : "−"}${Math.round(Math.abs(m.m - 1) * 100)}%`);
    // Andrea 26/11: scheda a tab (Panoramica · Risorse · Diplomazia · Storia), Azioni come bottone fisso in fondo
    const righeSpinte = spinte.length ? [el("p", "sc-spinte", spinte.join(" · "))] : [];
    const tPan = [], tRis = [], tDip = [], tSto = [];
    const titolo = (s, n) => { const d = el("div", "sctit"); d.append(el("span", null, s)); if (n != null) d.append(el("span", "n", String(n))); return d; };
    // ---------- Panoramica ----------
    const ids = territoriDi(o);
    firmaScheda = ids.join(",");
    ids.sort((a, b) => ((META[b] && META[b].pop) || 0) - ((META[a] && META[a].pop) || 0));
    const selezionato = id && st.owner[id] === o ? id : null;
    if (selezionato) {
      const riga = el("p", "sc-territorio");
      riga.append(L("Selezionato: ", "Selected: "), el("b", null, nomeT(selezionato)));
      tPan.push(riga);
    }
    const l = st.lead && st.lead[o];
    if (G.gov(o) === "Z") {
      const pp = el("p", "scgov"); pp.append(el("span", "lab", L("Al governo", "In power")), sistemaGov());
      tPan.push(pp);
    } else if (l && l.gov !== "Z") {
      const pp = el("p", "scgov"); pp.append(el("span", "lab", L("Al governo", "In power")), B(l.n), ` · ${carTxt(l.c, l.g)} · ${L("dal", "since")} ${anno(l.since)}`);
      if (l.plan) pp.append(" · ", el("span", "war", L(`vuole dominare ${PIANO[l.plan.k][0]}`, `wants to dominate ${PIANO[l.plan.k][1]}`)));
      tPan.push(pp);
    }
    const inquadra = (t) => {
      const sc = $("#scheda"), ph = window.innerWidth <= 760;
      const spazio = ph ? { top: 120, bottom: sc.offsetHeight + 10, maxZoom: 14 }
        : { top: 90, bottom: 90, left: sc.offsetLeft + sc.offsetWidth + 10, maxZoom: 14 };
      M.setSpot?.(o, t);
      M.focus(t ? [t] : G.ownedBy(o), REDUCE ? 1 : 700, { ...spazio, mantieniZoom: !!t, dominio: !t && ids.length > 1 });
    };
    const blocco = st.blocchi?.find((b) => b.membri.includes(o));
    if (blocco) {
      const b = el("button", "scheda-blocco", nomeBlocco(blocco.nome));
      b.type = "button";
      b.style.setProperty("--blocco", blocco.colore);
      b.onclick = mostraBlocchi;
      tPan.push(b);
    }
    const domini = (st.domini?.[o] || []).filter((d) => d.ids.some((t) => st.owner[t] === o));
    if (domini.length) {
      const lista = el("ul", "domini-lista");
      const rischi = { alto: L("Alto", "High"), medio: L("Medio", "Medium"), basso: L("Basso", "Low") };
      for (const d of domini.slice().sort((a, b) => b.autonomia - a.autonomia)) {
        const li = el("li"), cap = d.ids.find((id) => id === d.cap && st.owner[id] === o) || d.ids.find((id) => st.owner[id] === o);
        const b = el("button", null, EN ? EN.nome(d.nome) : d.nome);
        b.type = "button";
        b.onclick = () => inquadra(cap);
        const autonomia = Math.floor(d.autonomia);
        const misura = el("meter");
        misura.max = 100;
        misura.value = autonomia;
        misura.setAttribute("aria-label", L("Autonomia", "Autonomy"));
        li.append(b, el("small", "muted", nomeT(cap)), misura,
          el("small", null, L(`Autonomia ${autonomia}% · rischio ${rischi[d.rischio].toLowerCase()}`, `Autonomy ${autonomia}% · ${rischi[d.rischio].toLowerCase()} risk`)));
        lista.append(li);
      }
      const dettagli = sezione(L("Domini", "Dominions"), lista);
      dettagli.open = true;
      tPan.push(dettagli);
    }
    // territori raggruppati per continente, i gruppi più grandi prima
    const CONT = { Europe: ["Europa", "Europe"], Asia: ["Asia", "Asia"], Africa: ["Africa", "Africa"], "North America": ["Nord America", "North America"], "South America": ["Sud America", "South America"], Oceania: ["Oceania", "Oceania"] };
    const perCont = new Map();
    for (const tt of ids) { const c = CONT[META[tt] && META[tt].cont] ? META[tt].cont : "Oceania"; if (!perCont.has(c)) perCont.set(c, []); perCont.get(c).push(tt); }
    const terrBox = el("div", "sc-terrbox");
    for (const [c, arr] of [...perCont].sort((a, b) => b[1].length - a[1].length)) {
      const lista = el("div", "sc-territori");
      for (const tt of arr) {
        const b = el("button", tt === selezionato ? "sel" : null, nomeT(tt)); b.type = "button";
        if (tt === selezionato) b.setAttribute("aria-current", "true");
        b.onclick = () => inquadra(tt);
        lista.append(b);
      }
      terrBox.append(perCont.size > 1 ? titolo(L(CONT[c][0], CONT[c][1]), arr.length) : titolo(L("Territori", "Territories"), arr.length), lista);
    }
    tPan.push(terrBox);
    // veduta della capitale oggi (web/js/capitali.js): cambia con anno, regime, tecnologie, guerre
    const cf = window.GD_CAPITALI && window.GD_CAPITALI.foto(o, { id });
    if (cf) {
      const fig = el("figure", "capfig");
      fig.append(cf.cv, el("figcaption", null, `${cf.nome} · ${meseMondo ? meseMondo() || anno(st.round) : anno(st.round)}`));
      tPan.push(fig);
    }
    const faith = {
      islam: [L("Islam come riferimento costituzionale", "Islam as a constitutional reference"),
        L("La costituzione della potenza riconosce l’Islam come riferimento istituzionale.", "The state's constitution recognizes Islam as an institutional reference.")],
      plural: [L("Pluralismo religioso", "Religious pluralism"),
        L("La carta della federazione riconosce le diverse comunità di fede.", "The federal charter recognizes different faith communities.")],
      lutheran: [L("Chiesa evangelico-luterana riconosciuta", "Established Evangelical Lutheran Church"),
        L("La costituzione danese riconosce e sostiene la Chiesa evangelico-luterana.", "Denmark's constitution establishes and supports the Evangelical Lutheran Church.")],
      buddhist: [L("Patrimonio spirituale buddhista", "Buddhist spiritual heritage"),
        L("La costituzione del Bhutan riconosce il buddhismo come patrimonio spirituale e affida al sovrano la tutela di tutte le religioni.", "Bhutan's constitution recognizes Buddhism as spiritual heritage and entrusts the monarch with the protection of all religions.")],
      secular: [L("Istituzioni laiche", "Secular institutions"),
        L("Le istituzioni politiche della potenza sono separate dalle confessioni religiose.", "The state's political institutions are separate from religious denominations.")],
    }[G.religion(o)];
    if (faith) tPan.push(sezione(L("Stato e religione", "State and religion") + " · " + faith[0], el("p", "muted", faith[1])));
    // ---------- Risorse: bonus in alto, una scheda per risorsa (posseduta, importata, mancante) ----------
    if (G.risImpero && G.RISORSE) {
      const ha = G.risImpero(o), im = G.risImport ? G.risImport(o) : new Set(), nomeR = (k) => (EN ? G.RISORSE[k].en : G.RISORSE[k].it);
      const bon = el("div", "risbon");
      bon.append(el("span", null, L("Bonus forza dalle risorse", "Strength bonus from resources")), el("b", null, `+${Math.round((G.risMod(o) - 1) * 100)}%`));
      const grid = el("div", "risgrid");
      const chiavi = Object.keys(G.RISORSE), stato = (k) => (ha.has(k) ? 0 : im.has(k) ? 1 : 2);
      for (const k of chiavi.slice().sort((a, b) => stato(a) - stato(b))) {
        const s = stato(k), tl = el("div", "ristile " + ["si", "imp", "no"][s]);
        tl.style.setProperty("--c", G.RISORSE[k].col);
        tl.append(el("i"), el("span", "rn", nomeR(k)), el("span", "rs", [L("posseduta", "owned"), L("importata", "imported"), L("manca", "missing")][s]));
        grid.append(tl);
      }
      tRis.push(bon, grid);
      if (!ha.has("uranio") && !im.has("uranio")) tRis.push(el("p", "muted", L("Senza uranio niente nucleare, salvo alleati.", "No uranium, no nukes unless an ally has it.")));
    }
    // tratte
    const own = st.owner, rr = ((st.eco && st.eco.r) || []).filter((x) => own[x.a] === o || own[x.b] === o || (x.k === "nero" && own[x.h] === o)).sort((a, b) => b.v - a.v);
    if (rr.length) {
      // Andrea 22/11: "più rappresentativo, intuitivo e semplice": una riga per tratta con mezzo, bandiera e nome di chi sta
      // dall'altra parte, barra del valore e pallino verde (attiva) o rosso (ferma, con il motivo sotto)
      const ul = el("ul", "trl"), vmax = Math.max(...rr.map((x) => x.v), 1), ICOK = { mare: "ancora", aria: "rotta", terra: "mappa", nero: "pacco" };
      for (const x of rr.slice(0, 8)) {
        const [s0, cls] = routeStatus(x), altro = own[x.a] === o ? own[x.b] : own[x.a];
        const li = el("li", "tr " + cls), ic = el("span", "tric"); ic.append(ICO(ICOK[x.k] || "rotta")); ic.title = KIND[x.k];
        const nm = el("span", "trnm"); nm.append(flagImg(altro, "trfl"), document.createTextNode(G.name(altro)));
        const bar = el("span", "trbar"), fill = el("i"); fill.style.width = Math.round((x.v / vmax) * 100) + "%"; bar.append(fill);
        li.append(ic, nm, el("span", "trv mono", `${x.v} ${MLD}`), el("span", "trdot"), bar);
        if (cls !== "ok") li.append(el("span", "trko", s0));
        li.title = `${KIND[x.k]} · ${s0}`;
        ul.append(li);
      }
      tRis.push(sezione(L(`Tratte commerciali (${rr.length})`, `Trade routes (${rr.length})`), ul));
    }
    // tecnologie (web/js/tecnologie.js): scoperte in chiaro, la prossima in grigio
    if (window.GD_TECH) {
      const tl = window.GD_TECH.di(o), fatte = tl.filter((x) => x.fatto), dopo = tl.find((x) => !x.fatto);
      const ul = el("ul", "tech");
      for (const x of fatte) ul.append(el("li", "si", L(x.it, x.en)));
      if (dopo) ul.append(el("li", "no", L(`Prossima: ${dopo.it}`, `Next: ${dopo.en}`)));
      const sez = [ul];
      if (G.tecRitmo && G.techMod) {
        const rt = G.tecRitmo(o), fx = Math.round((G.techMod(o) - 1) * 100);
        sez.push(el("p", "muted", L(`Forza +${fx}% · ricerca ${rt >= 1.5 ? "veloce: ha minerali critici" : rt >= 1.2 ? "buona: importa minerali critici" : "lenta: niente minerali critici"}${G.tecHa(o, "satelliti") ? " · difesa antimissile dai satelliti" : ""}`,
          `Strength +${fx}% · research ${rt >= 1.5 ? "fast: has critical minerals" : rt >= 1.2 ? "good: imports critical minerals" : "slow: no critical minerals"}${G.tecHa(o, "satelliti") ? " · satellite missile defence" : ""}`)));
      }
      const tb = el("div"); tb.append(...sez); tRis.push(sezione(L(`Tecnologie (${fatte.length}/${tl.length})`, `Technologies (${fatte.length}/${tl.length})`), tb));
    }
    // ---------- Diplomazia: un gruppo per rapporto, tutti i paesi con bandiera (tocca per aprirne la scheda) ----------
    const vivi = (a) => a.filter((x) => x !== o && G.ownedBy(x).length);
    const rels = (tt) => vivi(G.relsOf ? G.relsOf(o, tt) : []);
    const pattiDifensivi = G.alleatiDifesa?.(o) || [];
    const difesa = new Set(pattiDifensivi), fronteComune = new Set(G.membriCoalizione?.(o) || []);
    for (const x of Object.keys(st.coal || {})) {
      if (G.membriCoalizione?.(x).includes(o)) fronteComune.add(x);
    }
    const gruppi = [
      ["war", L("In guerra", "At war"), rels("war")],
      ["ally", L("Alleati", "Allies"), rels("ally")],
      ["peace", L("In pace", "At peace"), rels("peace")],
      ["truce", L("Armistizio", "Truce"), rels("truce")],
      ["ally", L("Patti difensivi", "Defence pacts"), pattiDifensivi],
    ];
    if (G.rivalsOf) gruppi.push(["rival", L("Rivali storici", "Historic rivals"), vivi(G.rivalsOf(o))]);
    const elencati = new Set();
    for (const [cls, lab, paesi] of gruppi) {
      const arr = paesi.filter(x => !elencati.has(x));
      if (!arr.length) continue;
      const tt = el("div", "sctit dip " + cls); tt.append(el("i"), el("span", null, lab), el("span", "n", String(arr.length)));
      const ul = el("div", "dplist");
      for (const x of arr.sort((a, b) => contaTerritori(b) - contaTerritori(a))) {
        elencati.add(x);
        const b = el("button", "dprow"); b.type = "button";
        const info = el("span", "dpinfo");
        info.append(el("span", "dpnm", G.name(x)));
        if (fronteComune.has(x)) info.append(el("small", "dpdescr", L("Fronte comune", "Common front")));
        if (difesa.has(x) && paesi !== pattiDifensivi) info.append(el("small", "dpdescr", L("Patto difensivo", "Defence pact")));
        b.append(flagImg(x, "dpfl"), info, el("span", "dpn", String(contaTerritori(x))));
        b.title = L("Apri la scheda", "Open profile");
        b.onclick = () => openScheda(x);
        ul.append(b);
      }
      tDip.push(tt, ul);
    }
    if (!tDip.length) tDip.push(el("p", "muted", L("Nessun trattato e nessuna guerra.", "No treaties and no wars.")));
    // ---------- Storia: territori nel tempo (state.hist) e ultimi eventi ----------
    const hist = storico().filter(([, s]) => s[o]);
    if (hist.length >= 2) {
      const W = 300, H = 90, pd = 6, vs = hist.map(([, s]) => s[o]), vmax = Math.max(...vs), vmin = Math.min(...vs);
      const X = (i) => pd + (i / (hist.length - 1)) * (W - 2 * pd), Y = (v) => pd + (1 - (v - vmin) / Math.max(1, vmax - vmin)) * (H - 2 * pd);
      const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "scspark", role: "img", "aria-label": L(`Territori nel tempo: da ${vs[0]} a ${vs[vs.length - 1]}, massimo ${vmax}`, `Territories over time: from ${vs[0]} to ${vs[vs.length - 1]}, peak ${vmax}`) });
      const pts = vs.map((v, i) => X(i).toFixed(1) + "," + Y(v).toFixed(1));
      svg.append(sv("path", { d: `M${X(0)},${H}L` + pts.join("L") + `L${X(vs.length - 1)},${H}Z`, class: "area" }));
      svg.append(sv("path", { d: "M" + pts.join("L"), class: "line" }));
      svg.append(sv("circle", { cx: X(vs.length - 1), cy: Y(vs[vs.length - 1]), r: 4, class: "dot" }));
      const card = el("div", "scstoria");
      const leg = el("div", "scleg");
      leg.append(el("span", null, `R${hist[0][0]} · ${vs[0]}`), el("span", null, L(`massimo ${vmax}`, `peak ${vmax}`)), el("span", null, `R${hist[hist.length - 1][0]} · ${vs[vs.length - 1]}`));
      card.append(titolo(L("Territori nel tempo", "Territories over time")), svg, leg);
      tSto.push(card);
    }
    const ch = (st.chron || []).filter((c) => c.o === o).slice(-12).reverse();
    if (ch.length) {
      const ul = el("ul", "sceventi");
      for (const c of ch) { const li = el("li"); li.append(el("span", "d", anno(c.r)), el("span", null, T(c.t, c))); ul.append(li); }
      tSto.push(titolo(L("Ultimi eventi", "Latest events")), ul);
    }
    if (!tSto.length) tSto.push(el("p", "muted", L("La sua storia si scrive round dopo round.", "Its history is written round by round.")));
    // ---------- tab ----------
    const TABS = [["pan", L("Panoramica", "Overview"), tPan], ["ris", L("Risorse", "Resources"), tRis], ["dip", L("Diplomazia", "Diplomacy"), tDip], ["sto", L("Storia", "History"), tSto]];
    if (schedaTabO !== o) { schedaTab = "pan"; schedaTabO = o; }
    const barra = el("div", "sc-tab"); barra.setAttribute("role", "tablist");
    const pannelli = {}, bottoni = {};
    for (const [k, lab, cont] of TABS) {
      const p = el("div", "sc-pane"); p.setAttribute("role", "tabpanel"); p.append(...cont); pannelli[k] = p;
      const b = el("button", null, lab); b.type = "button"; b.setAttribute("role", "tab"); bottoni[k] = b;
      b.onclick = () => attiva(k);
      barra.append(b);
    }
    const conAzioni = window.AM_AZIONI?.nellaScheda && !libera && ultimo?.live && !ultimo.stagioneFinita;
    const azioni = el("div", "sc-azioni"), fondo = el("div", "sc-fondo"), azBtn = el("button", "sc-azbtn", L("Azioni", "Actions"));
    azBtn.type = "button"; fondo.append(azBtn);
    function attiva(k) {
      if (k === "az" && !conAzioni) k = "pan";
      schedaTab = k;
      for (const [kk] of TABS) { pannelli[kk].hidden = kk !== k; bottoni[kk].setAttribute("aria-selected", String(kk === k)); }
      azioni.hidden = k !== "az";
      azBtn.textContent = k === "az" ? L("Torna alla scheda", "Back to profile") : L("Azioni", "Actions");
      azBtn.classList.toggle("back", k === "az");
      if (k === "az") window.AM_AZIONI.nellaScheda(o, id, azioni);
      $("#scheda").scrollTop = 0;
    }
    azBtn.onclick = () => attiva(schedaTab === "az" ? "pan" : "az");
    box.replaceChildren(h, num, ...righeSpinte, barra, ...TABS.map(([k]) => pannelli[k]), ...(conAzioni ? [azioni, fondo] : []));
    attiva(schedaTab);
    $("#scheda").classList.remove("hidden");
    $("#scheda").scrollTop = 0;
    const singolo = ids.length === 1 ? selezionato : null;
    if (opz?.fermo) M.setSpot?.(o, singolo);
    else inquadra(singolo);
  }

  // "Prossimo episodio: oggi alle 20:00 (ora italiana)"
  function nextText() {
    if (!ultimo || !ultimo.prossimo) return "";
    const d = new Date(ultimo.prossimo), R = { timeZone: "Europe/Rome" };
    const ora = d.toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit", ...R });
    const g = (x) => x.toLocaleDateString("it", R), oggi = g(d) === g(new Date()), dom = g(d) === g(new Date(Date.now() + 864e5));
    const quando = oggi ? L("oggi", "today") : dom ? L("domani", "tomorrow") : d.toLocaleDateString(LOC, { weekday: "long", ...R });
    return L(`Prossimo episodio: ${quando} alle ${ora} (ora italiana)`, `Next episode: ${quando} at ${ora} (Italian time)`);
  }
  // annuncio per i lettori di schermo: una frase per fase, non ogni cambio dei dadi
  function say(t) { const s = $("#sr"); if (s) s.textContent = t; }
  // ---------- contatore al prossimo episodio ----------
  let nuovo = false, lastCheck = 0;
  function tickNext() {
    const n = $("#next");
    if (nuovo || libera) return; // l'avviso del nuovo episodio resta finché non si ricarica
    if (dir) {
      if (document.hidden || assenza) return;
      // mondo sempre acceso: niente conto alla rovescia, la data del mondo scorre; ogni minuto si cerca il calcolo nuovo
      if (direttaClassica() && LP.dati?.ritmo && !ep?.fine) {
        const ritmo = LP.dati.ritmo, ms = ritmo - oraS() % ritmo, s = Math.ceil(ms / 1000);
        n.classList.remove("hidden");
        n.replaceChildren(seg(L("Prossimo sorteggio", "Next draw"), `${Math.floor(s / 60)}:${pad2(s % 60)}`));
      } else if (ep?.fine && ultimo?.stagioneFinita && ultimo.prossimo) {
        // stagione finita (Andrea 01/12): conto alla rovescia alla stagione nuova, che parte al turno successivo
        const ms = new Date(ultimo.prossimo).getTime() - Date.now(), s = Math.max(0, Math.ceil(ms / 1000)), prox = ultimo.stagione + 1;
        n.classList.remove("hidden");
        if (ms > 0) n.replaceChildren(seg(L(`Stagione ${prox} tra`, `Season ${prox} in`), `${Math.floor(s / 60)}:${pad2(s % 60)}`));
        else n.textContent = L(`Stagione ${prox} in arrivo…`, `Season ${prox} coming…`);
      } else n.classList.add("hidden");
      setMeta();
      if (Date.now() - lastCheck > 60000) { lastCheck = Date.now(); checkNew(); }
      return;
    }
    if (!ultimo || !ultimo.prossimo) { n.textContent = ""; return; }
    const ms = new Date(ultimo.prossimo).getTime() - Date.now();
    if (ms <= 0) {
      // l'episodio parte qualche minuto dopo l'orario (GitHub): si controlla ogni minuto finché non arriva
      if (Date.now() - lastCheck > 60000) { lastCheck = Date.now(); checkNew(); }
      n.textContent = -ms > 90 * 60000 ? L(`${EPI()} in ritardo`, `${EPI()} delayed`) : L(`${cap(EPI())} in arrivo…`, `${cap(EPI())} coming…`);
      return;
    }
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600);
    n.replaceChildren(seg(L(`Prossimo ${EPI()}`, `Next ${EPI()}`), (h ? h + ":" : "") + `${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`));
  }
  async function checkNew() {
    if (libera) return;
    try {
      const u = await getJSON("dati/ultimo.json");
      if (dir) {
        if (u && ultimo && u.id !== ultimo.id && dir.nuovo?.u.id !== u.id && /^episodi\/S\d{2}E\d{3}\.json$/.test(String(u.file))) {
          const e = await getJSON("dati/" + u.file);
          if (!valid(e)) return false;
          dir.nuovo = { u, e };
        }
        return !!u;
      }
      if (u && ultimo && u.id !== ultimo.id) {
        ultimo = u; nuovo = true;
        const b = el("button", "newep", L("▶ Nuovo episodio: guardalo ora", "▶ New episode: watch it now"));
        b.type = "button"; b.onclick = () => location.reload();
        $("#next").replaceChildren(b);
      }
    } catch (e) { /* rete assente: si riprova */ }
  }

  // ---------- condivisione: immagine riassunto 1200×675 ----------
  function wrap(x, text, maxW) {
    const out = []; let line = "";
    for (const w of String(text).split(" ")) { const t = line ? line + " " + w : w; if (x.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line);
    return out;
  }
  const loadI = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  async function shareCard() {
    const Wc = 1200, Hc = 675, c = document.createElement("canvas"); c.width = Wc; c.height = Hc;
    const x = c.getContext("2d"), map = $("#map"), PW = 460;
    x.fillStyle = "#08131c"; x.fillRect(0, 0, Wc, Hc);
    // mappa: riempie la parte sinistra (com'è adesso sullo schermo)
    const mw = Wc - PW + 40, k = Math.min(mw / map.width, (Hc * 1.25) / map.height); // tutta la larghezza del mondo
    x.drawImage(map, (mw - map.width * k) / 2, (Hc - map.height * k) / 2, map.width * k, map.height * k);
    const g = x.createLinearGradient(Wc - PW - 80, 0, Wc - PW + 20, 0); g.addColorStop(0, "rgba(8,19,28,0)"); g.addColorStop(1, "rgba(8,19,28,0.97)");
    x.fillStyle = g; x.fillRect(Wc - PW - 80, 0, 100, Hc); x.fillStyle = "rgba(8,19,28,0.97)"; x.fillRect(Wc - PW + 20, 0, PW, Hc);
    const X0 = Wc - PW + 44, F = (w, s) => `${w} ${s}px "Segoe UI", system-ui, sans-serif`;
    let y = 58;
    x.fillStyle = "#5fd4ff"; x.font = F(800, 26); x.fillText(NOME.toUpperCase().split("").join(" "), X0, y);
    y += 30; x.fillStyle = "#9fb3c2"; x.font = F(600, 15);
    x.fillText(libera ? L(`LA MIA PARTITA · ROUND ${ep.round[0]}–${ep.round[1]}`, `MY GAME · ROUNDS ${ep.round[0]}–${ep.round[1]}`) : L(`STAGIONE ${ep.stagione} · ${EPI(1)} ${ep.episodio}`, `SEASON ${ep.stagione} · ${EPI(1)} ${ep.episodio}`), X0, y);
    y += 44; x.fillStyle = "#f4f7f9"; x.font = F(800, 30);
    for (const ln of wrap(x, $("#sumH").textContent, PW - 70).slice(0, 2)) { x.fillText(ln, X0, y); y += 36; }
    y += 8; x.font = F(700, 13); x.fillStyle = "#ffd36b"; x.fillText(L("PIÙ TERRITORI", "MOST TERRITORIES"), X0, y); y += 14;
    const rows = ra().slice(0, 5);
    const flags = await Promise.all(rows.map((r) => loadI(G.flagSrc(r.o))));
    rows.forEach((r, i) => {
      y += 34;
      if (flags[i]) x.drawImage(flags[i], ...M.fitFlag(flags[i], X0, y - 20, 36, 24));
      x.fillStyle = "#f4f7f9"; x.font = F(600, 17);
      let nm = G.name(r.o); while (x.measureText(nm).width > PW - 175 && nm.length > 4) nm = nm.slice(0, -2);
      x.fillText(nm === G.name(r.o) ? nm : nm + "…", X0 + 48, y - 2);
      x.fillStyle = "#5fd4ff"; x.font = F(700, 17); x.textAlign = "right"; x.fillText(String(r.count), Wc - 40, y - 2); x.textAlign = "left";
    });
    const key = [...document.querySelectorAll("#sumKey li")].map((li) => li.textContent);
    if (key.length) {
      y += 40; x.font = F(700, 13); x.fillStyle = "#ffd36b"; x.fillText(L("MOMENTO CHIAVE", "KEY MOMENT"), X0, y); y += 26;
      x.font = F(500, 16); x.fillStyle = "#dfe8ee";
      for (const ln of wrap(x, key[0], PW - 80).slice(0, 3)) { x.fillText(ln, X0, y); y += 22; }
    }
    if (mioOk()) { y += 18; x.font = F(600, 15); x.fillStyle = "#ffd36b"; for (const ln of wrap(x, "★ " + mioStato(), PW - 80).slice(0, 2)) { x.fillText(ln, X0, y); y += 20; } }
    x.fillStyle = "#9fb3c2"; x.font = F(500, 14);
    x.fillText(location.host + L(" · il mondo è sempre acceso", " · the world never sleeps"), X0, Hc - 30);
    let blob = null;
    try { blob = await new Promise((res) => c.toBlob(res, "image/png")); } catch (e) { blob = null; }
    if (!blob) { say(L("Immagine non disponibile", "Image not available")); return; }
    const name = `alea-mundi-${libera ? "mia-partita" : ep.id || "episodio"}.png`;
    const file = new File([blob], name, { type: "image/png" });
    const text = L(`${$("#sumH").textContent} — ${NOME}`, `${$("#sumH").textContent} — ${NOME}`);
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: NOME, text: text + " " + location.origin }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ---------- pronostici (solo punti, sul dispositivo) ----------
  const PKEY = "alea.pron";
  const pronGet = () => { try { return JSON.parse(localStorage.getItem(PKEY)) || {}; } catch (e) { return {}; } };
  const pronPut = (v) => { try { localStorage.setItem(PKEY, JSON.stringify(v)); } catch (e) { /* senza memoria */ } };
  // alla fine dell'episodio: prima il risultato del pronostico fatto alla fine del precedente, poi quello nuovo
  function pronostico() {
    const box = $("#pron");
    if (libera || !ep || ep.fine) { box.classList.add("hidden"); return; }
    if (ultimo?.id === ep.id && INTV.candidatiPronostico(ultimo).length) return pronServer();
    const P0 = pronGet(), es = $("#pronEsito");
    es.classList.add("hidden"); es.classList.remove("ok");
    P0.punti = P0.punti || 0; P0.giuste = P0.giuste || 0; P0.serie = P0.serie || 0;
    const p = P0.attesa;
    if (p && p.stagione === ep.stagione && p.episodio === ep.episodio - 1 && P0.fatto !== ep.id) {
      // crescita di ogni impero in questo episodio
      const c0 = {}; for (const id in ep.inizio.owner) c0[ep.inizio.owner[id]] = (c0[ep.inizio.owner[id]] || 0) + 1;
      const c1 = counts(), gain = (o) => (c1[o] || 0) - (c0[o] || 0);
      let best = -1e9; for (const o of new Set([...Object.keys(c0), ...Object.keys(c1)])) best = Math.max(best, gain(o));
      const g = gain(p.o), giusto = g === best && g > 0, pt = giusto ? 10 : g > 0 ? 3 : 0;
      P0.punti += pt; P0.serie = giusto ? P0.serie + 1 : 0; if (giusto) P0.giuste++;
      P0.fatto = ep.id;
      const nm = EN ? EN.nome(p.n) : p.n, gs = (g > 0 ? "+" : "") + g;
      es.textContent = giusto ? L(`Indovinato! ${nm} è l'impero cresciuto di più (${gs}): +10 punti.`, `Spot on! ${nm} grew the most (${gs}): +10 points.`)
        : pt ? L(`${nm} è cresciuto (${gs}) ma non è il primo: +3 punti.`, `${nm} grew (${gs}) but was not the top: +3 points.`)
        : L(`${nm}: ${gs} territori. Nessun punto questa volta.`, `${nm}: ${gs} territories. No points this time.`);
      es.classList.toggle("ok", giusto); es.classList.remove("hidden");
      delete P0.attesa;
    } else if (p && !(p.stagione === ep.stagione && p.episodio === ep.episodio)) delete P0.attesa; // pronostico scaduto (episodi saltati)
    pronPut(P0);
    // nuovo pronostico per il prossimo episodio, tra i primi 5
    const opt = $("#pronOpt"); opt.replaceChildren();
    const cur = P0.attesa && P0.attesa.stagione === ep.stagione && P0.attesa.episodio === ep.episodio ? P0.attesa.o : null;
    for (const r of ra().slice(0, 5)) {
      const b = el("button"); b.type = "button"; b.append(flagImg(r.o), G.name(r.o)); b.setAttribute("aria-pressed", String(r.o === cur));
      b.onclick = () => {
        const Q = pronGet(); Q.attesa = { stagione: ep.stagione, episodio: ep.episodio, o: r.o, n: nameIt(r.o) }; pronPut(Q);
        for (const x of opt.children) x.setAttribute("aria-pressed", String(x === b));
        pronPunti();
      };
      opt.append(b);
    }
    pronPunti();
    box.classList.remove("hidden");
  }
  // pronostici sull'archivio (punti validi per la classifica e per gli interventi): esito calcolato dal server
  function pronServer() {
    const box = $("#pron"), es = $("#pronEsito"), x = UT?.io?.esito;
    es.classList.add("hidden"); es.classList.remove("ok");
    if (x) {
      const nm = EN ? EN.nome(x.n) : x.n, gs = (x.crescita > 0 ? "+" : "") + x.crescita;
      es.textContent = x.giusto ? L(`Indovinato! ${nm} è l'impero cresciuto di più (${gs}): +${x.punti} punti.`, `Spot on! ${nm} grew the most (${gs}): +${x.punti} points.`)
        : x.punti ? L(`${nm} è cresciuto (${gs}) ma non è il primo: +${x.punti} punti.`, `${nm} grew (${gs}) but was not the top: +${x.punti} points.`)
        : L(`${nm}: ${gs} territori. Nessun punto questa volta.`, `${nm}: ${gs} territories. No points this time.`);
      es.classList.toggle("ok", !!x.giusto); es.classList.remove("hidden");
    }
    const opt = $("#pronOpt"); opt.replaceChildren();
    const cur = UT?.io?.attesa?.o;
    const punti = () => {
      const io = UT?.io;
      if (!UT?.pronto()) { $("#pronPunti").textContent = L("Scegli uno dei candidati.", "Pick one of the candidates."); return; }
      $("#pronPunti").textContent = L(`${io.nome} · ${io.punti} punti · pronostici giusti: ${io.giuste}${io.serie > 1 ? ` · serie: ${io.serie}` : ""}${io.attesa ? ` · scelta: ${G.name(io.attesa.o)}` : ""}`, `${io.nome} · ${io.punti} points · correct: ${io.giuste}${io.serie > 1 ? ` · streak: ${io.serie}` : ""}${io.attesa ? ` · pick: ${G.name(io.attesa.o)}` : ""}`); };
    const atteso = ultimo.id;
    for (const r of INTV.candidatiPronostico(ultimo)) {
      const b = el("button"); b.type = "button"; b.append(flagImg(r.o), EN ? EN.nome(r.n) : r.n); b.setAttribute("aria-pressed", String(r.o === cur));
      b.onclick = () => UT?.richiedi(async () => {
        const res = await api("pronostico", { id: myId, o: r.o, ep: atteso });
        if (res?.ok && UT.io) { UT.io.attesa = { o: r.o, n: r.n }; for (const y of opt.children) y.setAttribute("aria-pressed", String(y === b)); punti(); }
        else UT.toast(L("Pronostico non salvato. Riprova.", "Prediction could not be saved. Try again."));
      });
      opt.append(b);
    }
    punti();
    box.classList.remove("hidden");
  }
  function pronPunti() {
    const Q = pronGet(), t = $("#pronPunti");
    const scelta = Q.attesa && Q.attesa.stagione === ep.stagione && Q.attesa.episodio === ep.episodio ? L(` · scelta: ${G.name(Q.attesa.o)}`, ` · pick: ${G.name(Q.attesa.o)}`) : "";
    t.textContent = L(`I tuoi punti: ${Q.punti || 0} · pronostici giusti: ${Q.giuste || 0}${Q.serie > 1 ? ` · serie: ${Q.serie}` : ""}${scelta}`, `Your points: ${Q.punti || 0} · correct: ${Q.giuste || 0}${Q.serie > 1 ? ` · streak: ${Q.serie}` : ""}${scelta}`);
  }

  // ---------- spettatori: punti, interventi, classifica (functions/api sul sito) ----------
  // codice anonimo dello spettatore (nessun dato personale): salvato solo nel browser
  // il codice e il profilo li gestisce web/js/utente.js (badge in alto e scheda personale)
  const UT = window.AM_UTENTE || null;
  const myId = UT ? UT.id : null;
  let io = null; // risposta di /api/io: null = archivio non disponibile (si usa la modalità sul dispositivo)
  async function api(path, body) {
    try {
      const r = await fetch("api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit" } : { cache: "no-store", credentials: "omit" });
      const j = await r.json().catch(() => null);
      return r.ok ? j : { errore: (j && j.errore) || "errore " + r.status, stato: r.status };
    } catch (e) { return { errore: "rete", stato: 0 }; }
  }
  async function loadIo() {
    if (!UT) return null;
    io = await UT.load();
    return io;
  }
  const INTV = window.GD_INTERVENTI;
  let spTipo = null, freeCoda = [];
  // bersagli possibili per il prossimo episodio: sullo stato alla fine dell'episodio (in modalità libera: lo stato attuale)
  function bersagli(tipo) {
    const keep = G.state;
    if (!libera && ep && !dir) { const s = P.clone(ep.inizio); for (const p of ep.passi) P.apply(s, p.patch); G.state = s; G.buildAdj(); }
    let out = [];
    try {
      const tutti = () => G.owners().map((o) => [G.capital(o), G.name(o)]).sort((a, b) => a[1].localeCompare(b[1], LOC));
      const st = G.state, cnt = counts();
      const inf = (o) => !!(st.epi && st.epi.inf && st.epi.inf[o]);
      if (tipo === "sostegno" || tipo === "crisi" || tipo === "opposizione" || tipo === "mercenari") out = tutti();
      // azioni bonus
      else if (["golpe", "ricostruzione", "alleanza", "scudo", "ispettori"].includes(tipo)) out = tutti();
      else if (tipo === "epidemia") out = tutti().filter(([id]) => !inf(st.owner[id]));
      else if (tipo === "vaccino") out = tutti().filter(([id]) => inf(st.owner[id]));
      else if (tipo === "guerracivile") out = tutti().filter(([id]) => (cnt[st.owner[id]] || 0) >= 4);
      else if (tipo === "blocco") out = tutti().filter(([id]) => ((st.eco && st.eco.r) || []).some((t) => t.k !== "nero" && (st.owner[t.a] === st.owner[id] || st.owner[t.b] === st.owner[id])));
      else if (tipo === "sabotaggio") out = ((st.eco && st.eco.r) || []).filter((t) => t.k !== "nero" && G.routeLive(t) && G.routeState(t) === "ok").sort((a, b) => b.v - a.v).map((t) => [String(t.id), `${G.routeName(t)} · ${t.v} ${MLD}`]);
      else if (tipo === "spedizione") out = territoriVisibili().filter((id) => G.cercabili && G.cercabili(id).length).map((id) => [id, `${nomeT(id)} · ${G.cercabili(id).map((k) => (EN ? G.RISORSE[k].en : G.RISORSE[k].it)).join(", ")}`]).sort((a, b) => a[1].localeCompare(b[1], LOC));
      else if (tipo === "denuncia") out = ((st.eco && st.eco.r) || []).filter((t) => t.k === "nero" && G.routeLive(t)).map((t) => [String(t.id), `${G.routeName(t)} ${L("via", "via")} ${G.name(t.hn)}`]);
      else if (tipo === "fuga") out = Object.keys(st.lead || {}).filter((o) => G.gov(o) !== "Z" && st.lead[o].c === "conq" && (cnt[o] || 0) >= 6).map((o) => [G.capital(o), `${G.name(o)} · ${st.lead[o].n}`]);
      else if (tipo === "aiuti") out = G.owners().filter((o) => (st.mods[o] || []).some((m) => m.m < 1 && !/spettatori|fomentati/i.test(m.label))).map((o) => [G.capital(o), `${G.name(o)} · ${(st.mods[o].find((m) => m.m < 1) || {}).label || ""}`]);
      else if (tipo === "incidente") { // modalità libera: coppie di imperi confinanti non in guerra (sul globo si tocca qualsiasi coppia)
        const visti = new Set();
        for (const id in st.owner) for (const d of G.adj[id] || []) {
          const a = st.owner[id], b = st.owner[d];
          if (a == null || b == null || a === b || G.atWar(a, b)) continue;
          const k = a < b ? a + "|" + b : b + "|" + a;
          if (!visti.has(k)) { visti.add(k); out.push([G.capital(a) + "|" + G.capital(b), `${G.name(a)} – ${G.name(b)}`]); }
        }
        out.sort((x, y) => x[1].localeCompare(y[1], LOC));
      }
      else if (tipo === "tregua" || tipo === "mediazione" || tipo === "contrabbando") {
        for (const k in G.state.dip || {}) {
          const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
          if (G.ownedBy(a).length && G.ownedBy(b).length && G.atWar(a, b) && (tipo !== "contrabbando" || (G.blackOpen && G.blackOpen(a, b, 0, null, true, true)))) out.push([G.capital(a) + "|" + G.capital(b), `${G.name(a)} – ${G.name(b)}`]);
        }
      }
    } finally { if (G.state !== keep) { G.state = keep; G.buildAdj(); } }
    return out;
  }
  function spPunti() { $("#spPunti").textContent = libera ? L("gratis", "free") : io ? `${io.punti} ${L("punti", "pts")}` : "—"; }
  async function spRender(refresh) {
    const body = $("#spBody");
    if (!body || openPaneId !== "spect") return;
    if (refresh && !libera) await loadIo();
    spPunti();
    const kids = [];
    if (libera) kids.push(el("p", null, L("Modalità libera: gli interventi sono gratis e vanno in onda all'inizio dei prossimi round.", "Free play: interventions are free and air at the start of your next rounds.")));
    else if (!io) kids.push(el("p", null, L("Stai guardando come ospite. Con un profilo puoi intervenire e guadagnare punti.", "You are watching as a guest. With a profile you can take action and earn points.")));
    else kids.push(el("p", null, L(`Sei ${io.nome}. Spendi i punti per cambiare la partita: puoi avere fino a ${io.max} interventi in attesa.`, `You are ${io.nome}. Spend points to change the game: you can have up to ${io.max} actions pending.`)));
    // un solo posto per agire (Andrea 23/11): nel mondo live si agisce da "Agisci"; qui restano punti, interventi e
    // classifica. Il modulo resta solo per la modalità libera ("Gioca tu")
    if (!libera) {
      const ag = el("button", "spok", L("Apri Agisci", "Open Act")); ag.type = "button";
      ag.onclick = () => { const b = document.getElementById("bAgisci"); if (b) b.click(); };
      kids.push(ag);
    }
    const tipi = el("div", "sptipi");
    if (libera) for (const k in INTV.TIPI) {
      const T = INTV.TIPI[k];
      if (T.volo || T.tre) continue;
      const b = el("button");
      b.type = "button"; b.append(EN ? T.en : T.it);
      if (!libera) b.append(B(String(T.costo)));
      b.setAttribute("aria-pressed", String(spTipo === k));
      b.disabled = !libera && io.punti < T.costo;
      b.onclick = () => { spTipo = k; spRender(false); };
      tipi.append(b);
    }
    if (libera) kids.push(tipi);
    if (libera && spTipo) {
      const opts = bersagli(spTipo), sel = el("select");
      sel.setAttribute("aria-label", L("Bersaglio", "Target"));
      if (!opts.length) kids.push(el("p", "spmsg", INTV.TIPI[spTipo].due ? L("Nessuna guerra in corso adesso.", "No wars right now.") : L("Nessun bersaglio disponibile.", "No target available.")));
      else {
        for (const [v, t] of opts) sel.append(new Option(t, v));
        const ok = el("button", "spok", libera ? L("Fai l'intervento", "Make the intervention") : L(`Conferma (${INTV.TIPI[spTipo].costo} punti)`, `Confirm (${INTV.TIPI[spTipo].costo} points)`)); ok.type = "button";
        const msg = el("p", "spmsg");
        ok.onclick = async () => {
          const v = sel.value, [a, b2] = INTV.TIPI[spTipo].due ? v.split("|") : [v, null];
          ok.disabled = true;
          if (libera) { freeCoda.push({ n: Date.now() + freeCoda.length, tipo: spTipo, a, b: b2 }); msg.textContent = L("Fatto: va in onda all'inizio dei prossimi round.", "Done: it airs at the start of the next rounds."); ok.disabled = false; return; }
          const r = await api("intervento", { id: myId, tipo: spTipo, a, b: b2 });
          msg.textContent = r && r.ok ? L("Intervento in coda.", "Action queued.") : L("Non riuscito: ", "Failed: ") + ((r && r.errore) || "");
          if (r && r.ok) { spTipo = null; await spRender(true); } else ok.disabled = false;
        };
        kids.push(sel, ok, msg);
      }
    }
    if (!libera && io) {
      if (io.interventi && io.interventi.length) {
        kids.push(el("h4", null, L("I tuoi interventi", "Your interventions")));
        const ul = el("ul", "splist");
        const ST = { coda: L("in attesa", "queued"), eseguito: L("in onda", "aired"), scartato: L("rimborsato", "refunded") };
        // Andrea 23/11: l'esito resta sotto l'intervento anche dopo l'avviso.
        for (const x of io.interventi) {
          const li = el("li"), T0 = INTV.TIPI[x.tipo];
          li.append(el("span", null, T0 ? (EN ? T0.en : T0.it).split(":")[0] : x.tipo), el("span", null, ST[x.stato] || x.stato));
          if (x.esito) li.append(el("small", "esito-azione", T(x.esito)));
          ul.append(li);
        }
        kids.push(ul);
      }
      kids.push(...scommessaBox());
    }
    if (!libera) {
      const cl = await api("classifica");
      if (cl && cl.classifica && cl.classifica.length) {
        kids.push(el("h4", null, L("Classifica di influenza", "Influence leaderboard")), el("p", "muted", L("Chi ha cambiato di più il mondo: azioni a segno, piani, pronostici giusti, missioni. I punti spesi non si perdono qui.", "Who changed the world the most: hits, plans, correct picks, missions. Spending points never lowers it.")));
        const ol = el("ul", "splist");
        cl.classifica.slice(0, 10).forEach((r, i) => {
          const li = el("li"), nome = el("span");
          // livello del profilo, con la cornice dal livello 9 (Andrea 25/11)
          if (r.livello) { const lv = el("span", "clv mono" + (r.cornice ? " cornice" : ""), String(r.livello)); lv.title = L(`Livello ${r.livello}`, `Level ${r.livello}`); nome.append(lv); }
          nome.append(`${i + 1}. ${r.nome}${r.nome === io?.nome ? L(" (tu)", " (you)") : ""}`);
          li.append(nome, el("span", null, `${r.influenza || 0} ✦`)); ol.append(li);
        });
        kids.push(ol);
      }
    }
    body.replaceChildren(...kids);
  }

  // scommessa sul vincitore della stagione: quote dal server (ultimo.json), punti bloccati fino alla fine
  let scO = null, scommesseLive, classificaScommesse, scommesseInVolo;
  const formatoMonete = new Intl.NumberFormat(LOC);
  const moneteScommessa = (n) => formatoMonete.format(n) + L(" monete", " coins");
  const quotaScommessa = (q) => "×" + dec(String(q));

  async function aggiornaScommesseLive() {
    if (!ultimo?.live || ultimo.stagioneFinita || libera || document.hidden || scommesseInVolo) return;
    scommesseInVolo = true;
    const dati = await api("scommesse");
    scommesseInVolo = false;
    if (Array.isArray(dati?.paesi)) classificaScommesse = dati;
    renderScommesseLive();
  }

  function renderScommesseLive() {
    const attiva = ultimo?.live && G.state && !libera;
    if (!attiva && !scommesseLive) return;
    if (!scommesseLive) {
      scommesseLive = el("section", "scommesse-live");
      scommesseLive.id = "scommesseLive";
      scommesseLive.setAttribute("aria-label", L("Scommesse sulla stagione", "Season bets"));
      const linguetta = el("button", "scommesse-linguetta");
      linguetta.type = "button";
      linguetta.setAttribute("aria-controls", "scommesseContenuto");
      linguetta.setAttribute("aria-expanded", "false");
      linguetta.onclick = () => linguetta.setAttribute("aria-expanded", String(linguetta.getAttribute("aria-expanded") !== "true"));
      const contenuto = el("div", "scommesse-contenuto");
      contenuto.id = "scommesseContenuto";
      scommesseLive.append(linguetta, contenuto);
      document.body.append(scommesseLive);
    }
    scommesseLive.hidden = !attiva;
    if (!attiva) return;
    const q = ultimo.quote || {}, s = UT?.io?.scommessa;
    const mia = s?.stagione === ultimo.stagione && !ultimo.stagioneFinita ? s : null;
    const candidati = mia ? G.owners().filter((o) => o === mia.o || (mia.f && G.founder(o) === mia.f)) : [];
    const o = candidati.includes(mia?.o) ? mia.o : candidati.find((o) => q[o]) ?? candidati[0];
    const paesi = classificaScommesse?.stagione === ultimo.stagione ? classificaScommesse.paesi : [];
    const altri = paesi.filter((x) => q[x.o] && x.o !== mia?.o && x.o !== o).slice(0, 5);
    const n = o == null ? 0 : contaTerritori(o);
    const nome = o == null ? (EN && mia ? EN.nome(mia.n) : mia?.n) : G.name(o);
    const lingua = L("Scommesse", "Season bets");
    const firma = JSON.stringify([ultimo.id, classificaScommesse?.stagione, mia, nome, n, q[o]?.q, o == null ? null : G.flagSrc(o), altri.map((x) => [x.o, x.p, q[x.o]])]);
    if (scommesseLive.dataset.firma === firma) return;
    scommesseLive.dataset.firma = firma;
    const [linguetta, contenuto] = scommesseLive.children;
    linguetta.replaceChildren(mia ? L("La tua puntata", "Your bet") : lingua);
    const kids = [];
    if (mia) {
      const titolo = el("div", "scommesse-mia");
      titolo.append(flagImg(o ?? (mia.f || mia.o)), el("b", null, nome));
      kids.push(titolo, el("small", null, terr(n) + " · " + (q[o] ? L("Quota oggi ", "Current odds ") + quotaScommessa(q[o].q) : L("Quota non disponibile", "Odds unavailable"))),
        el("small", "scommesse-vincita", L("Se vince: ", "Pays if it wins: ") + moneteScommessa(Math.round(mia.posta * mia.quota))));
    }
    kids.push(el("h3", null, altri.length ? L("Più puntati", "Most backed") : lingua));
    if (altri.length) {
      const lista = el("ol");
      for (const { o, p } of altri) {
        const riga = el("li"), nome = EN ? EN.nome(q[o].n) : q[o].n;
        riga.append(el("span", null, nome), el("small", null, moneteScommessa(p)), el("b", null, quotaScommessa(q[o].q)));
        lista.append(riga);
      }
      kids.push(lista);
    } else {
      const stato = ultimo.stagioneFinita ? L("Stagione conclusa", "Season ended")
        : classificaScommesse?.stagione !== ultimo.stagione ? L("Puntate in aggiornamento", "Updating bets")
        : mia ? L("Nessuna puntata sugli altri imperi", "No bets on other empires") : L("Nessuna puntata", "No bets yet");
      kids.push(el("small", null, stato));
    }
    contenuto.replaceChildren(...kids);
  }

  UT?.on(renderScommesseLive);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) aggiornaScommesseLive(); });
  setInterval(() => { if (dentro()) aggiornaScommesseLive(); }, 60000);
  function scommessaBox() {
    const out = [el("h4", null, L("Chi vince la stagione?", "Who wins the season?"))];
    const x = io.scommessaEsito;
    if (x) {
      const nm = EN ? EN.nome(x.n) : x.n, vw = x.vincitore ? (EN ? EN.nome(x.vincitore) : x.vincitore) : null;
      const testa = vw ? L(`Stagione ${x.stagione}: ha vinto ${vw}`, `Season ${x.stagione}: ${vw} won`) : L(`Stagione ${x.stagione}`, `Season ${x.stagione}`);
      out.push(el("p", "spmsg" + (x.vinta ? " ok" : ""), x.vinta ? L(`${testa}! La tua scommessa su ${nm} ti frutta ${x.punti} punti.`, `${testa}! Your bet on ${nm} pays ${x.punti} points.`)
        : L(`${testa}. La scommessa su ${nm} è persa (${x.posta} punti).`, `${testa}. Your bet on ${nm} is lost (${x.posta} points).`)));
    }
    const s = io.scommessa;
    if (s) {
      const nm = EN ? EN.nome(s.n) : s.n;
      out.push(el("p", null, L(`Hai puntato ${s.posta} punti su ${nm} a quota ${dec(String(s.quota))}: se vince la stagione (anche con un altro nome) ne ricevi ${Math.round(s.posta * s.quota)}.`, `You bet ${s.posta} points on ${nm} at ${s.quota} odds: if it wins the season (even under another name) you get ${Math.round(s.posta * s.quota)}.`)));
      return out;
    }
    const Q = ultimo && ultimo.quote;
    if (!Q || (ultimo && ultimo.stagioneFinita)) { out.push(el("p", "spmsg", ultimo && ultimo.stagioneFinita ? L("Le scommesse riaprono con la prossima stagione.", "Bets reopen with the next season.") : L("Le scommesse aprono con il prossimo episodio.", "Bets open with the next episode."))); return out; }
    const [pMin, pMax] = io.posta || [10, 2000];
    out.push(el("p", null, L(`Punta da ${pMin} a ${pMax} punti su un impero: restano bloccati fino alla fine della stagione. Accanto a ogni impero la quota (×) e i territori: più è piccolo, più paga. Una scommessa a stagione.`, `Stake ${pMin} to ${pMax} points on an empire: they stay locked until the season ends. Next to each empire: odds (×) and territories. The smaller it is, the more it pays. One bet per season.`)));
    const sel = el("select"); sel.setAttribute("aria-label", L("Impero", "Empire"));
    const lista = Object.keys(Q).sort((a, b) => Q[a].q - Q[b].q);
    const totali = regioni.conteggi(META, ultimo.mappa || G.state.owner);
    // probabilità di vittoria accanto alla quota (Andrea 01/12): cambia con la forza, quindi anche con le scommesse
    const prob = (q) => Math.max(1, Math.round(90 / q));
    for (const o of lista) sel.append(new Option(`×${dec(String(Q[o].q))} · ${EN ? EN.nome(Q[o].n) : Q[o].n} (${totali[o] || 0}) · ${prob(Q[o].q)}%`, o));
    if (scO && lista.includes(scO)) sel.value = scO;
    sel.onchange = () => { scO = sel.value; upd(); };
    const posta = el("input"); posta.type = "number"; posta.min = String(pMin); posta.max = String(Math.min(pMax, io.punti)); posta.step = "5";
    posta.value = String(Math.max(pMin, Math.min(50, io.punti))); posta.setAttribute("aria-label", L("Punti da puntare", "Points to stake"));
    const ok = el("button", "spok"); ok.type = "button";
    const msg = el("p", "spmsg");
    const upd = () => { const p = Math.floor(+posta.value || 0), q = Q[sel.value] ? Q[sel.value].q : 1; ok.textContent = L(`Scommetti ${p} punti (vincita ${Math.round(p * q)})`, `Bet ${p} points (pays ${Math.round(p * q)})`); ok.disabled = !(p >= pMin && p <= pMax && p <= io.punti); };
    posta.oninput = upd; upd();
    ok.onclick = async () => {
      const o = sel.value, punti = Math.floor(+posta.value);
      if (!await window.AM_UTENTE.conferma(L("Conferma la scommessa", "Confirm your bet"),
        L(`Punti impegnati fino alla fine della stagione: ${punti}.`, `Points held until the season ends: ${punti}.`), L("Scommetti", "Place bet"))) return;
      ok.disabled = true;
      const r = await api("scommessa", { id: myId, o, posta: punti });
      if (r && r.ok) { scO = null; aggiornaScommesseLive(); await spRender(true); return; }
      msg.textContent = L("Non riuscito: ", "Failed: ") + ((r && r.errore) || ""); ok.disabled = false;
    };
    if (io.punti < pMin) { out.push(el("p", "spmsg", L(`Servono almeno ${pMin} punti: fai i pronostici per guadagnarli.`, `You need at least ${pMin} points: make predictions to earn them.`))); return out; }
    const riga = el("div", "spbet"); riga.append(posta, ok);
    out.push(sel, riga, msg);
    return out;
  }

  // ---------- il tuo paese ----------
  let mio = null;
  try { mio = localStorage.getItem("alea.mio") || null; } catch (e) { /* senza memoria */ }
  const mioOk = () => mio && G.state && G.state.owner[mio] != null;
  const mioNome = () => nomeT(mio);
  // situazione del paese ora: libero, capitale o parte di un impero
  function mioStato() {
    if (!mioOk()) return "";
    const o = G.state.owner[mio], n = contaTerritori(o), rank = ra().findIndex((r) => r.o === o) + 1;
    const pos = rank ? L(` · ${rank}° per territori`, ` · #${rank} by territory`) : "";
    const since = G.state.since && G.state.since[mio];
    if (o === mio && n === 1) return L(`${cap(G.sog(mioNome()))} è indipendente${pos}.`, `${cap(mioNome())} is independent${pos}.`);
    if ((o === mio || G.capital(o) === mio) && nameIt(o) === origIt(mio)) return L(`${cap(G.sog(mioNome()))} controlla ${terr(n)}${pos}.`, `${cap(mioNome())} controls ${terr(n)}${pos}.`);
    if (o === mio || G.capital(o) === mio) return L(`${cap(G.sog(mioNome()))} guida ${G.sog(nameIt(o))}: ${terr(n)}${pos}.`, `${cap(mioNome())} leads ${NP(o)}: ${terr(n)}${pos}.`);
    return L(`${cap(G.sog(mioNome()))} fa parte ${G.pa("di", nameIt(o))} (${terr(n)}${pos})${since ? ` dal round ${since}` : ""}.`, `${cap(mioNome())} is part of ${NP(o)} (${terr(n)}${pos})${since ? ` since round ${since}` : ""}.`);
  }
  function mioBtn() {
    const b = $("#bMio");
    if (!mioOk()) { b.replaceChildren(ICO("stella"), L("Il tuo paese", "Your country")); b.title = L("Scegli un paese da seguire", "Pick a country to follow"); return; }
    b.replaceChildren(ICO("stella"), flagImg(G.state.owner[mio]), mioNome());
    b.title = mioStato();
  }
  function mioMenu() {
    const sel = $("#mioSel");
    const ids = territoriVisibili().sort((a, b) => nomeT(a).localeCompare(nomeT(b), LOC));
    sel.replaceChildren(new Option(L("— nessuno —", "— none —"), ""), ...ids.map((id) => new Option(nomeT(id), id)));
    sel.onchange = () => { const v = sel.value, keep = mio; mio = v || null; $("#mioStato").textContent = mioStato(); mio = keep; };
    sel.value = M.idVisibile(mio) || "";
    const puoAdottare = !libera && window.AM_UTENTE?.pronto();
    $("#mioP").textContent = puoAdottare
      ? L("Adotta un paese per sbloccare le missioni e guadagnare 15 punti per ogni territorio conquistato dal suo impero.",
          "Adopt a country to unlock missions and earn 15 points for each territory its empire takes.")
      : L("Ricevi un avviso quando succede qualcosa al paese che segui.", "Get an update when something happens to the country you follow.");
    $("#mioStato").textContent = mioStato();
    mioMissioni();
    $("#mioBox").classList.remove("hidden");
    sel.focus();
  }
  // adozione legata al profilo (Andrea 23/11, feedback di Manuel): dividendo, missioni, sostenitori (functions/api)
  function mioMissioni() {
    const box = $("#mioMis"), U = window.AM_UTENTE, a = U && U.io && U.io.adozione;
    box.replaceChildren();
    if (!a || !a.missioni || a.paese !== mio) return;
    box.append(el("h4", null, L(`Missioni di oggi · ${a.sostenitori} ${a.sostenitori === 1 ? "sostenitore" : "sostenitori"}`, `Today's missions · ${a.sostenitori} supporter${a.sostenitori === 1 ? "" : "s"}`)));
    const ul = el("ul");
    for (const m of a.missioni) {
      const li = el("li", m.fatta ? "ok" : "");
      li.append(el("span", null, (m.fatta ? "✓ " : "") + (EN ? m.en : m.it)), el("b", null, m.fatta ? L("fatta", "done") : `${m.prog[0]}/${m.prog[1]} · +${m.premio}`));
      ul.append(li);
    }
    box.append(ul);
  }
  async function mioServer(v) {
    const U = window.AM_UTENTE;
    if (!U || !U.id || !U.io) return true;
    const r = await U.api("paese", { id: U.id, paese: v || null });
    if (r && r.ok) { U.load(); return true; }
    if (r && r.errore) toastMio(r.errore);
    return false;
  }
  function toastMio(t) { window.AM_UTENTE?.toast(t, "stella"); }
  // dal profilo: il paese adottato su un altro dispositivo; e cosa si è incassato
  if (window.AM_UTENTE) window.AM_UTENTE.on((io) => {
    const a = io && io.adozione;
    if (a && a.paese && a.paese !== mio) { mio = a.paese; try { localStorage.setItem("alea.mio", mio); } catch (e) { /* niente */ } if (G.state) mioBtn(); }
    if (a && (a.dividendo || a.premio)) toastMio(L(`Il tuo paese ti ha reso ${a.dividendo + a.premio} punti${a.premio ? ` (missioni +${a.premio})` : ""}`, `Your country earned you ${a.dividendo + a.premio} points${a.premio ? ` (missions +${a.premio})` : ""}`));
    if (!$("#mioBox").classList.contains("hidden")) mioMissioni();
  });
  async function mioSet(v) {
    const U = window.AM_UTENTE;
    if (!libera && U?.pronto() && (v || null) !== (U.io?.adozione?.paese || null) && !(await mioServer(v))) return;
    mio = v || null;
    try { if (mio) localStorage.setItem("alea.mio", mio); else localStorage.removeItem("alea.mio"); } catch (e) { /* senza memoria */ }
    mioBtn();
    window.GD_ADESSO?.ridisegna();
    if (mioOk()) { M.focus([mio], REDUCE ? 0 : 900, { top: 90, bottom: 120, maxZoom: 8 }); M.pulse(mio, "#ffd36b"); }
  }
  // dopo ogni passo dell'episodio: cosa è successo al tuo paese (cambio di padrone, il suo impero che conquista)
  let mioPrima = null, mioInizio = null;
  async function mioDopo(o) {
    if (!mioOk()) return;
    const now = G.state.owner[mio], prima = mioPrima;
    mioPrima = now;
    let tx = null;
    if (prima != null && now !== prima) {
      tx = now === mio ? L(`${cap(G.sog(mioNome()))} torna ${G.plur(mioNome()) ? "liberi" : "libero"}`, `${cap(mioNome())} is free again`)
        : L(`${cap(G.sog(mioNome()))} passa sotto ${G.sog(nameIt(now))}`, `${cap(mioNome())} falls under ${NP(now)}`);
    } else if (o && o.win === now && o.taken && o.taken.length && !o.taken.includes(mio)) {
      const n = o.taken.length;
      tx = L(`L'impero ${G.pa("di", mioNome())} conquista ${n > 1 ? terr(n) : G.sog(nomeT(o.taken[0]))}`, `The empire of ${mioNome()} conquers ${n > 1 ? terr(n) : nomeT(o.taken[0])}`);
    } else if (o && o.lose === now && o.taken && o.taken.length && !o.taken.includes(mio)) {
      tx = L(`L'impero ${G.pa("di", mioNome())} perde ${terr(o.taken.length)}`, `The empire of ${mioNome()} loses ${terr(o.taken.length)}`);
    }
    mioBtn();
    if (tx && !skipping) { roundLog.e.push("★ " + tx); await news({ type: "mio", tx, ids: [mio] }); }
  }
  function mioRiepilogo() {
    const p = $("#sumMio");
    if (!mioOk()) { p.classList.add("hidden"); return; }
    const was = mioInizio, now = G.state.owner[mio];
    const cambio = was != null && was !== now ? L(` All'inizio dell'episodio era con ${G.sog(nameIt(was))}.`, ` At the start of the episode it was with ${NP(was)}.`) : "";
    p.replaceChildren(ICO("stella"), mioStato() + cambio);
    p.classList.remove("hidden");
  }

  // ---------- modalità libera ----------
  function freeLoad() { try { const s = JSON.parse(localStorage.getItem(FREE_KEY)); return s && s.state && s.state.owner ? s : null; } catch (e) { return null; } }
  function freeSave() {
    try { localStorage.setItem(FREE_KEY, JSON.stringify({ stagione: libera.stagione, episodio: libera.episodio, state: G.state })); }
    catch (e) { window.AM_UTENTE?.toast(L("Salvataggio non riuscito. Il gioco resta aperto.", "Could not save. Your game stays open.")); }
  }
  function freeMenu() {
    const s = freeLoad();
    $("#fResume").classList.toggle("hidden", !s);
    $("#fCont").classList.toggle("primary", !s);
    if (s) $("#fResume").textContent = L(`Riprendi la tua partita (stagione ${s.stagione}, round ${s.state.round - 1})`, `Resume your game (season ${s.stagione}, round ${s.state.round - 1})`);
    $("#freeBox").classList.remove("hidden");
    (s ? $("#fResume") : $("#fCont")).focus();
  }
  async function freeStart(kind) {
    if (playing) return;
    if (kind !== "resume" && kind !== "scenario" && freeLoad()) {
      const ok = await window.AM_UTENTE.conferma(
        L("Sostituire la partita salvata?", "Replace your saved game?"),
        L("La nuova partita prenderà il posto del salvataggio attuale.", "The new game will replace your current save."),
        L("Sostituisci", "Replace")
      );
      if (!ok || playing) return;
    }
    if (kind === "resume") {
      const s = freeLoad(); if (!s) return;
      libera = { stagione: s.stagione, episodio: s.episodio }; G.state = s.state;
    } else if (kind === "cont") {
      // stato alla fine dell'episodio ufficiale di oggi
      if (dir) G.state = P.clone(G.state); // il mondo com'è adesso
      else { G.state = P.clone(ep.inizio); for (const p of ep.passi) P.apply(G.state, p.patch); }
      libera = { stagione: ep.stagione, episodio: 0 };
    } else {
      G.newGame("storia"); libera = { stagione: 1, episodio: 0 };
      if (kind === "scenario") {
        const a = "ITA", b = "FRA";
        const x = G.state.owner[a], y = G.state.owner[b];
        libera.scenario = { a, b, ultimo: "" };
        freeCoda = [];
        G.setRel(x, y, { t: "war", n: 0, s: {} });
        setMode(false, true);
      }
    }
    $("#freeBox").classList.add("hidden");
    $("#live").classList.remove("on"); $("#liveTxt").textContent = L("GIOCHI TU", "YOU PLAY");
    const b = el("button", "newep", L("Torna alla diretta", "Back to the live show")); b.type = "button"; b.onclick = () => location.reload();
    $("#next").replaceChildren(b); $("#next").classList.remove("hidden");
    if (libera.scenario) {
      G.buildAdj(); M.rebuild(); M.home(650); updateBoard();
      $("#epMeta").textContent = L("Allenamento sul mondo intero", "Practice on the full world");
      window.GD_ADESSO?.ridisegna();
      freeBar();
      return;
    }
    await freeNext();
  }

  function scenarioBar() {
    const s = libera.scenario, finito = libera.episodio >= 3 || G.state.over;
    const x = G.state.owner[s.a], y = G.state.owner[s.b];
    const padre = $("#sbGo").parentElement;
    $("#scenarioExtra")?.remove();
    const azioni = el("div", "btns"); azioni.id = "scenarioExtra";
    padre.append(azioni);
    const esito = x === y ? L("Un solo impero controlla entrambi i territori.", "One empire controls both territories.")
      : G.atWar(x, y) ? L("Italia e Francia sono ancora in guerra.", "Italy and France are still at war.")
        : L("La guerra tra Italia e Francia si è fermata.", "The war between Italy and France has stopped.");
    const gioca = (tipo) => {
      if (playing) return;
      azioni.remove(); stepHide();
      if (tipo) freeCoda.unshift({ n: 0, tipo, a: s.a, b: s.b, nome: L("Allenamento", "Practice") });
      freeNext();
    };
    const pulsante = (testo, azione) => { const b = el("button", null, testo); b.type = "button"; b.onclick = azione; azioni.append(b); };
    if (finito) {
      stepBar(L("Allenamento completato", "Practice complete"), [s.ultimo, esito].filter(Boolean).join(" "), L("Riprova", "Play again"), () => { azioni.remove(); freeStart("scenario"); });
      pulsante(L("Torna alla diretta", "Back to the live show"), () => location.reload());
      return;
    }
    stepBar(L(`Allenamento · turno ${libera.episodio + 1}/3`, `Practice · turn ${libera.episodio + 1}/3`),
      [s.ultimo || esito, L("Prova a sostenere l’Italia o a proporre una pace.", "Try supporting Italy or proposing peace.")].join(" "),
      L("Proponi la pace", "Propose peace"), () => gioca("mediazione"));
    pulsante(L("Sostieni l’Italia (+15% forza)", "Support Italy (+15% strength)"), () => gioca("sostegno"));
    pulsante(L("Osserva un turno", "Watch a turn"), () => gioca());
  }

  async function freeNext() {
    if (playing) return;
    stepHide(); $("#summary").classList.add("hidden");
    if (G.state.over) { G.newGame("storia"); libera.stagione++; libera.episodio = 0; } // stagione finita: mondo nuovo
    G.settings.showNames = "never"; window.GD_GENERA[ultimo && ultimo.live && window.GD_GENERA.regoleLive ? "regoleLive" : "regole"](G);
    if (libera.scenario) G.settings.fightsPerRound = 1;
    G.buildAdj();
    $("#epMeta").textContent = L("I dadi rotolano…", "Rolling the dice…");
    await Promise.race([loadGeneratore(), new Promise((r) => setTimeout(r, 15000))]); // bandiere composte come nell'app
    await new Promise((r) => setTimeout(r, 30)); // lascia disegnare la pagina prima dei calcoli
    const cq = freeCoda; freeCoda = [];
    // un round per volta (Andrea 14/11; prima 5)
    const g = window.GD_GENERA(G, P, 1, { pre: () => {
      const eventi = INTV && cq.length ? INTV.applica(G, cq).eventi : [];
      if (libera.scenario) libera.scenario.ultimo = eventi[0] ? T(eventi[0].text) : L("Hai osservato il turno.", "You watched the turn.");
      return eventi;
    } });
    libera.episodio++;
    ep = { v: 1, id: "libera", stagione: libera.stagione, episodio: libera.episodio, at: new Date().toISOString(), round: g.round, inizio: g.inizio, passi: g.passi, fine: g.fine };
    if (!libera.scenario) freeSave();
    await preloadFlags(3000);
    play();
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
  // testi fissi della pagina in inglese (in italiano restano quelli di index.html)
  function staticEN() {
    document.documentElement.lang = "en";
    const set = (sel, txt) => { const e = $(sel); if (!e) return; if (e.dataset.ico && window.GD_ICO) window.GD_ICO.label(e, e.dataset.ico, txt); else e.textContent = txt; };
    const attr = (sel, a, v) => { const e = $(sel); if (e) e.setAttribute(a, v); };
    const md = document.querySelector('meta[name="description"]'); if (md) md.content = "A world at war, decided by dice. Always on: watch battles live and change history.";
    attr("#map", "aria-label", "World map of the empires"); attr("#side", "aria-label", "Panels"); attr("#ctrl", "aria-label", "Episode controls");
    attr("#next", "title", "Next episode"); attr("#bSpeed", "aria-label", "Speed"); attr("#bSkip", "aria-label", "Skip to the end of the episode");
    attr("#bRoutes", "aria-label", "Trade routes on the map"); attr("#bRoutes", "title", "Trade routes (T)");
    set("#tabBoard", "Empires"); set("#tabFeed", "Log"); set("#tabTrade", "Routes"); set("#tabHist", "History"); set("#hist .ph span", "History of the season");
    set("#board .ph span", "Empires"); set("#feedBox .ph span", "Log"); set("#feedBox .hint", "N to close"); set("#trade .ph span", "Routes");
    set("#trade .legend .k.mare", "Sea"); set("#trade .legend .k.terra", "Land"); set("#trade .legend .k.aria", "Air"); set("#trade .legend .k.nero", "Smuggling");
    set("#trade .legend span:last-child", "value in billions per year · T shows/hides");
    set("#introK", "LOADING…");
    set("#introP", "Every minute, two neighbouring powers are drawn at random. Three dice each. The winner takes the territory at stake.");
    $("#introAgisci").replaceChildren("Tap a country on the globe to learn about it. Use ", B("Act"), " to spend free points and intervene.");
    set("#bWatch", "▶ Replay the latest battles"); set("#bMap", "Watch live"); set("#introB", "Other game modes");
    set("#sumK", "END OF EPISODE"); set("#sumH", "How the world has changed");
    const h3 = document.querySelectorAll("#summary h3"); if (h3[0]) h3[0].textContent = "Most territories"; if (h3[1]) h3[1].textContent = "Key moments";
    set("#bExplore", "Explore the map"); set("#tabSpect", "Viewers"); set("#spH", "Viewers"); set("#pronH", "Your prediction"); set("#pronQ", "Who will gain the most territory before the next world update?"); set("#bShare", "Share"); set("#mioK", "YOUR COUNTRY"); set("#mioH", "Follow a country"); set("#mioOk", "Follow this country"); set("#mioNo", "Close");
    const ms = $("#mioSel"); if (ms) ms.setAttribute("aria-label", "Country to follow"); set("#bReplay", "Replay"); set("#mSezModi", "Game modes"); set("#mLiveS", "watching"); set("#mSezClass", "Rankings and stats"); set("#mSezAltro", "More"); set("#mFree", "Imperium Mundi Singleplayer"); set("#mPot", "Imperium Mundi Multiplayer"); set("#bLive", "Back to the live show");
    set("#freeK", "FREE PLAY"); set("#freeH", "Play yourself: go as far as you like");
    set("#freeP", "You roll the dice: one round at a time, played right here on your device. The official game does not change.");
    attr("#bMode", "aria-label", "Step by step or automatic");
    set("#tabLead", "Leaders"); set("#ldH", "Leaders"); set("#ldA", "In power"); set("#ldB", "The most feared of the season"); attr("#stepBar", "aria-label", "Next step");
    set("#fCont", "Start from today's world"); set("#fNew", "New world"); set("#fScenario", "Practice · 3 turns"); set("#fBack", "Cancel");
  }
  // ---------- schermata iniziale (Andrea 17/11): alla prima visita si presenta Alea Mundi, poi "Bentornato" e una frase
  // che incuriosisce, presa da quello che è successo davvero nel mondo (senza svelarlo: lo scopri entrando) ----------
  function benvenuto() {
    let gia = false;
    try { gia = localStorage.getItem("alea.gia") === "1"; } catch (e) { /* niente */ }
    const h1 = $("#intro h1"), p = $("#introP");
    $("#bMap").addEventListener("click", () => { try { localStorage.setItem("alea.gia", "1"); } catch (e) { /* niente */ } }, { once: true });
    if (!gia) return;
    $("#introAgisci").hidden = true;
    // il logo resta; "Bentornato" va nella riga sotto (Andrea 01/12)
    const saluto = $("#introSaluto");
    if (saluto) { saluto.textContent = L("Bentornato", "Welcome back"); saluto.hidden = false; }
    p.textContent = curiosita();
    let prima = JSON.stringify(vistoProfilo());
    if (window.AM_UTENTE) window.AM_UTENTE.on(() => { const ora = JSON.stringify(vistoProfilo()); if (ora !== prima && !$("#intro").classList.contains("hidden")) { prima = ora; p.textContent = curiosita(); } });
  }
  // ---------- giro delle novità (Andrea 18/11): entrando nel mondo il globo va sulle cose più importanti successe
  // mentre eri via, una alla volta, con la notizia sopra (come un evento in diretta). Le altre restano in "Mentre eri via".
  const PESA_GIRO = { nucleare: 7, elim: 6, nome: 5, fall: 5, civil: 5, rival: 4, coup: 4, rise: 3, fed: 3, epidemia: 3, coal: 3, plan: 3, war: 3, exit: 2, merge: 2, reborn: 2 };
  let giroStop = false, giroOn = false;
  const vistoProfilo = () => (window.AM_UTENTE && window.AM_UTENTE.visto ? window.AM_UTENTE.visto(ep && ep.stagione) : null);
  function novita() {
    const st = G.state, ch = st.chron || [];
    const v = vistoProfilo();
    if (!v || v.s !== ep.stagione || v.r > st.round) return { tutte: 0, scelte: [] }; // prima visita o mondo azzerato
    const nuove = ch.map((c, i) => ({ c, i })).filter((x) => x.c.r > v.r && x.c.o != null && G.ownedBy(x.c.o).length);
    const scelte = nuove.map((x) => ({ ...x, p: PESA_GIRO[x.c.k] || 1 })).sort((a, b) => b.p - a.p || b.i - a.i).slice(0, 6).sort((a, b) => a.i - b.i).map((x) => x.c);
    return { tutte: nuove.length, scelte };
  }
  // Andrea 03/12: il giro di 6 notizie "non diceva niente". Ora un solo riquadro con 3 frasi: il tuo paese e la puntata,
  // il cambiamento più grosso (il globo va lì), chi comanda adesso.
  function frasiRientro(scelte) {
    const st = G.state, c = counts(), out = [];
    const U = window.AM_UTENTE, io = U && U.io, sc = io && io.scommessa;
    const terr = (n) => L(`${n} ${n === 1 ? "territorio" : "territori"}`, `${n} ${n === 1 ? "territory" : "territories"}`);
    let uno = "";
    if (mioOk()) { const o = st.owner[mio]; uno = L(`Il paese che segui sta con ${G.sog(G.name(o))} (${terr(c[o] || 0)}).`, `The country you follow is with ${NP(o)} (${terr(c[o] || 0)}).`); }
    if (sc) { const nm = EN ? EN.nome(sc.n) : sc.n; uno += (uno ? " " : "") + L(`La tua puntata: ${nm}, quota ${dec(String(sc.quota))}.`, `Your bet: ${nm}, odds ${sc.quota}.`); }
    if (uno) out.push(uno);
    const top = scelte.map((x, i) => ({ x, i, p: PESA_GIRO[x.k] || 1 })).sort((a, b) => b.p - a.p || b.i - a.i)[0];
    const ids = top ? (top.x.ids || (top.x.o != null ? G.ownedBy(top.x.o) : [])) : [];
    if (top) out.push(T(top.x.t, top.x));
    const ord = Object.keys(c).sort((a, b) => c[b] - c[a]), big = ord[0], sec = ord[1];
    if (big) out.push(sec ? L(`Comanda ${G.sog(G.name(big))} con ${terr(c[big])}, poi ${G.sog(G.name(sec))} con ${c[sec]}.`, `${cap(NP(big))} leads with ${terr(c[big])}, then ${NP(sec)} with ${c[sec]}.`)
      : L(`Comanda ${G.sog(G.name(big))} con ${terr(c[big])}.`, `${cap(NP(big))} leads with ${terr(c[big])}.`));
    return { tx: out.join(" "), ids, k: top ? top.x.k : "mio" };
  }
  async function giroNovita(nv) {
    if (!dir || dir.occ) return;
    dir.occ = true; giroOn = true; giroStop = false; // i momenti in diretta aspettano la fine del riquadro
    document.body.classList.add("giro-notizie");
    try {
      await W(700);
      const n = nv.tutte || nv.scelte.length, r = frasiRientro(nv.scelte);
      if (!giroStop) await news({ type: r.k, tx: r.tx, ids: r.ids, kk: L(`Mentre eri via · ${n} ${n === 1 ? "novità" : "novità"}`, `While you were away · ${n} ${n === 1 ? "update" : "updates"}`) });
    } catch (err) { console.error(err); } finally {
      dir.occ = false; giroOn = false; giroStop = false;
      document.body.classList.remove("giro-notizie");
    }
  }
  function curiosita() {
    const st = G.state, ch = st.chron || [];
    const v = vistoProfilo();
    const nuove = v && v.s === ep.stagione && v.r <= st.round ? ch.filter((c) => c.r > v.r) : [];
    const vivo = (o) => o != null && G.ownedBy(o).length > 0;
    const pesa = { elim: 6, fall: 5, civil: 5, rival: 4, coup: 4, rise: 3, epidemia: 3, coal: 3, plan: 3, war: 3, exit: 2, merge: 2, reborn: 2 };
    const top = nuove.filter((c) => vivo(c.o)).sort((a, b) => (pesa[b.k] || 1) - (pesa[a.k] || 1))[0];
    if (nuove.length > 1 && top) {
      const N = G.name(top.o), n = EN ? NP(top.o) : G.sog(N), k = top.k, In = (x) => cap(G.prep("in", x)), Da = (x) => G.prep("da", x);
      const frase = { elim: L(`Un impero è caduto. ${cap(n)} ne sa qualcosa.`, `An empire has fallen. ${cap(n)} knows something.`),
        fall: L(`Un impero è caduto. ${cap(n)} ne sa qualcosa.`, `An empire has fallen. ${cap(n)} knows something.`),
        civil: L(`C'è aria di guerra civile, e riguarda ${n}.`, `Civil war is in the air, and it involves ${n}.`),
        coup: L(`${In(N)} non comanda più chi comandava prima.`, `In ${n}, the people in charge are not the ones you left.`),
        epidemia: L(`Qualcosa viaggia lungo le rotte. È partito ${Da(N)}?`, `Something is travelling along the trade routes. Did it start in ${n}?`),
        rival: L(`Una vecchia rivalità si è riaccesa. Al centro c'è ${n}.`, `An old rivalry has flared up. ${cap(n)} is at the centre of it.`) }[k];
      return L(`Mentre eri via sono successe ${nuove.length} cose. `, `${nuove.length} things happened while you were away. `) + (frase || L(`Una riguarda ${n}.`, `One of them involves ${n}.`));
    }
    // niente di nuovo: una domanda sul mondo di adesso
    const c = counts(), ord = Object.keys(c).sort((a, b) => c[b] - c[a]), big = ord[0], sec = ord[1];
    const ganci = [
      big && L(`${cap(G.sog(G.name(big)))} controlla ${c[big]} territori. Quanto può durare?`, `${cap(NP(big))} controls ${c[big]} territories. How long can it last?`),
      sec && L(`Al secondo posto c'è ${G.sog(G.name(sec))}, e non ha nessuna voglia di restarci.`, `${cap(NP(sec))} is second and has no intention of staying there.`),
      L("Da qualche parte qualcuno sta preparando una guerra. Indovina chi.", "Somewhere, someone is preparing a war. Guess who."),
      L(`Restano ${ord.length} imperi. Domani saranno di meno.`, `${ord.length} empires remain. Tomorrow there will be fewer.`),
    ].filter(Boolean);
    return ganci[Math.floor(Math.random() * ganci.length)];
  }
  async function start() {
    document.title = NOME;
    // prima parola nel colore della modalità, "Mundi" sempre oro (Andrea 29/11)
    const [parola, ...resto] = NOME.split(" "), logo = $(".logo"), w = document.createElement("span"), m = document.createElement("span");
    w.className = "logo-w"; w.textContent = parola; m.className = "logo-m"; m.textContent = resto.join(" ");
    logo.replaceChildren(w, " ", m);
    if (EN) staticEN();
    const bl = $("#bLang"); bl.textContent = EN ? "IT" : "EN"; bl.setAttribute("aria-label", EN ? "Passa all'italiano" : "Switch to English"); bl.title = bl.getAttribute("aria-label");
    G.settings.showNames = "never";
    if (window.GD_GENERA) window.GD_GENERA.regole(G); else G.settings.events.economy = true; // regole della partita pubblica
    bindControls();
    try {
      ultimo = await getJSON("dati/ultimo.json");
      if (!/^episodi\/S\d{2}E\d{3}\.json$/.test(String(ultimo.file))) throw new Error("percorso episodio non valido");
      const minuti = Math.round((ultimo.diretta?.cadenza || 0) / 60000);
      if (minuti >= 3) $("#introP").textContent = L(`Ogni ${minuti} minuti due potenze si sfidano. Guarda lo scontro o punta le tue monete sulla vittoria. Le stesse monete servono per le carte in Imperium Mundi.`,
        `Two powers battle every ${minuti} minutes. Watch or bet your coins on a winner. Use those same coins for cards in Imperium Mundi.`);
      if (ultimo.live && window.GD_GENERA && window.GD_GENERA.regoleLive) {
        window.GD_GENERA.regoleLive(G);
        if (ultimo.diretta?.classica) window.GD_GENERA.regoleDirettaClassica(G);
      }
      ep = await getJSON("dati/" + ultimo.file);
      if (!valid(ep)) throw new Error("episodio non valido");
      setBandiere(ep);
    } catch (e) {
      $("#introK").textContent = L("SEGNALE ASSENTE", "NO SIGNAL");
      $("#introP").textContent = L("Non riesco a caricare l'ultimo episodio. Riprovo da solo tra un minuto.", "The latest episode could not be loaded. Retrying automatically in a minute.");
      const r = $("#bMap");
      r.textContent = L("Riprova", "Retry"); r.disabled = false; r.onclick = () => location.reload();
      r.focus();
      setTimeout(() => location.reload(), 60000);
      return;
    }
    G.state = P.clone(ep.inizio);
    startCounts = counts();
    G.buildAdj();
    // mappa dell'app (js/map.js): stessa grafica del gioco sul PC
    const tipOf = (click) => (id, e) => { if (playing && !waiting && !click) return; showTip(id && G.state.owner[id], e ? e.clientX : 0, e ? e.clientY : 0, click); };
    // clic: durante lo scontro la schedina veloce; a mappa ferma (pausa tra gli scontri, esplorazione) la scheda completa
    const onClick = (id, e) => { if (mira) { mira(id); return; } if (playing && !waiting) return tipOf(true)(id, e); const o = id && G.state.owner[id]; if (o != null) openScheda(o, id); else closeScheda(); };
    M.init($("#map"), onClick, null); // niente hover (Andrea 23/11): tutto col clic
    M.setHover = () => {};
    $("#scX").onclick = closeScheda;
    updateBoard(); setMeta(); mioBtn();
    aggiornaScommesseLive();
    loadIo().then(() => { spPunti(); if (openPaneId === "spect") spRender(false); });
    const at = new Date(ep.at), fresh = Date.now() - at.getTime() < 20 * 60 * 1000;
    $("#live").classList.add("on"); $("#liveTxt").textContent = "LIVE"; void fresh; // il mondo è sempre acceso (Andrea 17/11): sempre LIVE
    const ROMA = { timeZone: "Europe/Rome" };
    const ora = at.toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit", ...ROMA });
    const oggi = at.toLocaleDateString("it", ROMA) === new Date().toLocaleDateString("it", ROMA);
    // bandiere pronte prima di partire (al massimo 6 secondi di attesa): niente mappa che si riempie a pezzi
    $("#introK").textContent = L("CARICAMENTO BANDIERE…", "LOADING FLAGS…");
    await preloadFlags(6000);
    M.rebuild(); // disegna gli imperi a bandiere già pronte (senza, la mappa restava vuota fino al primo scontro)
    const quando = oggi ? L("OGGI", "TODAY") : at.toLocaleDateString(LOC, { day: "numeric", month: "short", ...ROMA }).toUpperCase();
    $("#introK").textContent = ep.live ? L(`STAGIONE ${ep.stagione} · IN DIRETTA`, `SEASON ${ep.stagione} · LIVE`) : L(`STAGIONE ${ep.stagione} · ${EPI(1)} ${ep.episodio} · ${quando} ALLE ${ora}`, `SEASON ${ep.stagione} · ${EPI(1)} ${ep.episodio} · ${quando} AT ${ora}`);
    $("#bWatch").disabled = false; $("#bMap").disabled = false;
    $("#bMap").focus();
    if (ep.live) { lastCheck = Date.now(); avviaDiretta(); } else setInterval(checkNew, 5 * 60 * 1000);
    benvenuto();
    tickNext(); setInterval(tickNext, 1000);
    const saveData = navigator.connection && navigator.connection.saveData;
    if (!saveData) setTimeout(loadGeneratore, 4000);
  }
  start();
})();
