// Nuova interfaccia (Andrea 17/11, spunto GeoGuessr): menu ☰ con i pannelli (Imperi, Registro, Tratte, Storia, Leader,
// Spettatori, Gioca tu, La tua potenza, lingua) e pulsante verde "Agisci": due tocchi, prima l'azione poi il bersaglio.
// Usa window.GD_SITO (sito.js: bersagli, pannelli, modalità libera), window.AM_UTENTE (profilo e API), window.GD_INTERVENTI.
// Tutto il testo va in pagina con textContent. Stile in web/css/tema.css.
(function () {
  "use strict";
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en";
  const L = (it, en) => (EN ? en : it);
  const $ = (s) => document.querySelector(s);
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const GD = window.GD, G = GD.game;
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const conIco = (e, n, t) => { e.replaceChildren(ICO(n), document.createTextNode(t)); return e; };

  // ---------- menu ☰ ----------
  const side = $("#side"), bMenu = $("#bMenu");
  const bg = el("div", "sidebg"); document.body.append(bg);
  const aperto = () => side.classList.contains("open");
  function titolo() {
    const t = document.querySelector(".tab[aria-selected='true']");
    $("#sideTit").textContent = t ? t.textContent : L("Menu", "Menu");
    side.classList.toggle("inpane", !!t);
  }
  function apri(v) {
    side.classList.toggle("open", v); bg.classList.toggle("on", v);
    bMenu.setAttribute("aria-expanded", String(v));
    if (!v && window.GD_SITO && window.GD_SITO.pane()) window.GD_SITO.openPane(null);
    titolo();
  }
  bMenu.onclick = () => apri(!aperto());
  bg.onclick = () => apri(false);
  $("#sideX").onclick = () => apri(false);
  $("#sideBack").onclick = () => { if (window.GD_SITO && window.GD_SITO.pane()) { window.GD_SITO.openPane(null); titolo(); } else apri(false); };
  $("#mFree").onclick = () => { apri(false); const b = $("#bFree"); if (b && !b.disabled) b.click(); };
  // ---------- ritorno alla schermata iniziale (Andrea 17/11: "da nessuna modalità torno all'inizio") ----------
  // logo cliccabile, prima voce del menu, "✕ Esci" in vista nella partita tutta tua (che resta salvata: "Riprendi")
  function casa() {
    apri(false);
    if (window.GD_SITO && window.GD_SITO.libera()) { location.assign("./"); return; }
    for (const id of ["summary", "roundCard", "bollettino", "mioBox", "freeBox", "agBox", "meBox"]) { const o = document.getElementById(id); if (o) o.classList.add("hidden"); }
    const sc = document.getElementById("scX"); if (sc && !document.getElementById("scheda").classList.contains("hidden")) sc.click();
    const i = document.getElementById("intro"); i.classList.remove("hidden");
    const b = document.getElementById("bMap"); if (b) b.focus();
  }
  const logo = document.querySelector(".logo");
  logo.setAttribute("role", "link"); logo.tabIndex = 0; logo.title = L("Schermata iniziale", "Home screen"); logo.setAttribute("aria-label", "Alea Mundi · " + logo.title);
  logo.onclick = casa; logo.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); casa(); } };
  const mCasa = conIco(el("button", "mcasa"), "casa", L("Schermata iniziale", "Home screen")); mCasa.type = "button"; mCasa.onclick = casa;
  const esci = conIco(el("button", "esci hidden"), "chiudi", L("Esci", "Exit")); esci.type = "button"; esci.title = L("Torna alla schermata iniziale (la partita resta salvata)", "Back to the home screen (your game is saved)"); esci.onclick = casa;
  $(".brand").append(esci);
  setInterval(() => esci.classList.toggle("hidden", !(window.GD_SITO && window.GD_SITO.libera())), 700);
  // "Il tuo paese" anche nel menu (sul telefono il pulsante in alto non c'è)
  const mMio = conIco(el("button"), "stella", L("Il tuo paese", "Your country")); mMio.type = "button";
  mMio.onclick = () => { apri(false); $("#bMio").click(); };
  $("#menuX").prepend(mMio);
  $("#menuX").prepend(mCasa);
  // un pannello aperto da tastiera (N) o da sito.js apre anche il menu
  new MutationObserver(() => { titolo(); if (document.querySelector(".tab[aria-selected='true']") && !aperto()) apri(true); })
    .observe($("#side .tabs"), { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && aperto()) { e.stopPropagation(); apri(false); } }, true);
  if (EN) { conIco($("#mFree"), "dado", "Play yourself"); conIco($("#mPot"), "spade", "Your power"); $("#sideBack").setAttribute("aria-label", "Back"); $("#sideX").setAttribute("aria-label", "Close the menu"); }
  titolo();

  // ---------- Agisci: due tocchi ----------
  const INTV = window.GD_INTERVENTI || { TIPI: {}, ATTACCHI: {} };
  // nomi delle icone disegnate (web/js/icone.js)
  const ICONA = { missile: "missile", sostegno: "pugno", crisi: "fuoco", sabotaggio: "bomba", tregua: "colomba", contrabbando: "pacco", denuncia: "occhio", fuga: "giornale", opposizione: "megafono", aiuti: "regalo", mercenari: "elmo", mediazione: "stretta",
    nucleare: "nucleare", epidemia: "virus", golpe: "medaglia", guerracivile: "esplosione", blocco: "ancora", scudo: "scudo", ispettori: "lente", vaccino: "siringa", ricostruzione: "martello", alleanza: "stretta" };
  const icona = (k, cls) => { const s = el("span", cls); s.append(ICO(ICONA[k] || "stella")); return s; };
  const NOME = {
    missile: L("Missile", "Missile"), sostegno: L("Sostieni", "Back"), crisi: L("Disordini", "Unrest"), sabotaggio: L("Sabotaggio", "Sabotage"),
    tregua: L("Tregua", "Truce"), contrabbando: L("Contrabbando", "Smuggling"), denuncia: L("Denuncia", "Expose"), fuga: L("Fuga di notizie", "Leak"),
    opposizione: L("Opposizione", "Opposition"), aiuti: L("Aiuti", "Aid"), mercenari: L("Mercenari", "Mercenaries"), mediazione: L("Mediazione", "Mediation"),
    nucleare: L("Nucleare", "Nuclear"), epidemia: L("Epidemia", "Epidemic"), golpe: L("Colpo di stato", "Coup"), guerracivile: L("Guerra civile", "Civil war"), blocco: L("Blocco totale", "Total blockade"),
    scudo: L("Scudo antimissile", "Missile shield"), ispettori: L("Ispettori", "Inspectors"), vaccino: L("Vaccino", "Vaccine"), ricostruzione: L("Ricostruzione", "Reconstruction"), alleanza: L("Alleanza imposta", "Forced alliance"),
  };
  // azioni bonus (Andrea 17/11): seconda scheda, costano molto di più e fanno molto di più
  const MALE_B = ["nucleare", "epidemia", "golpe", "guerracivile", "blocco"];
  const BENE_B = ["scudo", "ispettori", "vaccino", "ricostruzione", "alleanza"];
  const ATT = (k) => !!(INTV.ATTACCHI && INTV.ATTACCHI[k]); // azioni a tempo (missile, nucleare)
  let scheda = "base";
  const MALE = ["missile", "crisi", "sabotaggio", "contrabbando", "fuga", "opposizione"];
  const BENE = ["sostegno", "aiuti", "tregua", "mediazione", "mercenari", "denuncia"];
  const bA = $("#bAgisci");
  let live = false;
  fetch("dati/ultimo.json", { cache: "no-store" }).then((r) => r.json()).then((u) => { live = !!(u && u.live && !u.stagioneFinita); }).catch(() => {});
  const U = () => window.AM_UTENTE;
  const punti = () => (U() && U().io ? U().io.punti : 0);
  function mostra() { bA.classList.toggle("hidden", !(U() && U().io) && !(window.GD_SITO && window.GD_SITO.libera())); }
  if (U()) U().on(mostra);
  setInterval(mostra, 3000);

  let box = null, corpo = null;
  function crea() {
    box = el("div", "overlay hidden agbox"); box.id = "agBox"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", L("Agisci sul mondo", "Act on the world"));
    const b = el("div", "box");
    const x = el("button", "mex", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = chiudi;
    corpo = el("div");
    b.append(x, corpo); box.append(b);
    box.addEventListener("click", (e) => { if (e.target === box) chiudi(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box && !box.classList.contains("hidden")) { e.stopPropagation(); chiudi(); } }, true);
    document.body.append(box);
  }
  function chiudi() { if (box) box.classList.add("hidden"); bA.focus(); }
  bA.onclick = () => {
    if (window.GD_SITO && window.GD_SITO.libera()) { apri(true); window.GD_SITO.openPane("spect"); titolo(); return; }
    if (!box) crea();
    passo1(); box.classList.remove("hidden");
    if (U()) U().load().then(() => { if (box && !box.classList.contains("hidden") && corpo.dataset.passo === "1") passo1(); });
  };
  const costo = (k) => (ATT(k) ? INTV.ATTACCHI[k].costo : INTV.TIPI[k].costo);
  const desc = (k) => { const T = ATT(k) ? INTV.ATTACCHI[k] : INTV.TIPI[k]; return T ? (EN ? T.en : T.it) : ""; };
  function moneta(n) { const s = el("span", "coin"); s.append(el("i"), document.createTextNode(String(n))); return s; }

  function passo1() {
    corpo.dataset.passo = "1";
    const kids = [];
    const h = el("div", "aghead");
    h.append(el("h2", null, L("Cosa vuoi fare?", "What will you do?")), moneta(punti()));
    kids.push(h, el("p", "agsub", L("Scegli un'azione: il mondo reagirà a modo suo.", "Pick an action: the world will react in its own way.")));
    // due schede: azioni normali e azioni bonus (più care, più forti)
    const tabs = el("div", "agtabs"); tabs.setAttribute("role", "tablist");
    for (const [k, t] of [["base", L("Azioni", "Actions")], ["bonus", "Bonus"]]) {
      const b = el("button", "agtab" + (k === "bonus" ? " oro" : "")); if (k === "bonus") conIco(b, "stella", t); else b.textContent = t; b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(scheda === k));
      b.onclick = () => { scheda = k; passo1(); };
      tabs.append(b);
    }
    kids.push(tabs);
    if (scheda === "bonus") kids.push(el("p", "agsub", L("Azioni pesanti: costano molto di più e cambiano la partita. Il mondo se le ricorda.", "Heavy actions: they cost much more and change the game. The world remembers them.")));
    const gruppo = (tit, cls, lista) => {
      kids.push(el("h3", "aggr " + cls, tit));
      const g = el("div", "aggrid");
      for (const k of lista) {
        if (!ATT(k) && !INTV.TIPI[k]) continue;
        if (ATT(k) && !live) continue;
        const c = costo(k), b = el("button", "agcard " + cls); b.type = "button";
        b.append(icona(k, "agic"), el("b", null, NOME[k] || k), el("small", null, desc(k)), moneta(c));
        b.disabled = punti() < c;
        if (b.disabled) b.title = L(`Servono ${c} punti`, `You need ${c} points`);
        b.onclick = () => passo2(k);
        g.append(b);
      }
      kids.push(g);
    };
    if (scheda === "bonus") { gruppo(L("Colpisci", "Strike"), "male", MALE_B); gruppo(L("Aiuta", "Help"), "bene", BENE_B); }
    else { gruppo(L("Colpisci", "Strike"), "male", MALE); gruppo(L("Aiuta", "Help"), "bene", BENE); }
    corpo.replaceChildren(...kids);
  }

  function bersagli(k) {
    const st = G.state;
    if (!st) return [];
    if (ATT(k)) {
      return Object.keys(st.owner).filter((id) => st.owner[id] != null).map((id) => { const t = nomeTerr(id), s = G.name(st.owner[id]); return { v: id, t, s: s === t ? "" : s, o: st.owner[id] }; }).sort((a, b) => a.t.localeCompare(b.t, EN ? "en" : "it"));
    }
    return (window.GD_SITO ? window.GD_SITO.bersagli(k) : []).map(([v, t]) => { const id = String(v).split("|")[0]; return { v, t, s: "", o: st.owner[id] }; });
  }
  // ---------- bersaglio sul globo (Andrea 18/11): scelta l'azione si tocca il paese sulla mappa, poi si conferma.
  // Così un tocco sbagliato dal telefono non fa partire niente. "Elenco" resta per chi preferisce cercare per nome. ----------
  const nomeTerr = (id) => { const n = G.origName ? G.origName(id) : id; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
  // imperi coinvolti da un bersaglio (capitale, coppia in guerra "a|b", tratta commerciale)
  function coinvolti(k, v) {
    const st = G.state;
    if (ATT(k)) return [st.owner[v]];
    if (k === "sabotaggio" || k === "denuncia") { const t = ((st.eco && st.eco.r) || []).find((r) => String(r.id) === String(v)); return t ? [st.owner[t.a], st.owner[t.b], t.hn != null ? st.owner[t.hn] : null] : []; }
    return String(v).split("|").map((id) => st.owner[id]);
  }
  let bar = null;
  function miraFine() { if (bar) bar.classList.add("hidden"); if (window.GD_SITO && window.GD_SITO.mira) window.GD_SITO.mira(null); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && bar && !bar.classList.contains("hidden")) { e.stopPropagation(); miraFine(); } }, true);
  function passo2(k) {
    const lista = bersagli(k);
    if (!lista.length || !(window.GD_SITO && window.GD_SITO.mira)) return passoLista(k);
    if (!bar) { bar = el("div", "agmira hidden"); bar.setAttribute("role", "status"); document.body.append(bar); }
    const txt = el("span", "agmt"), lst = el("button", "agmb", L("Elenco", "List")), no = el("button", "agmb", L("Annulla", "Cancel"));
    lst.type = no.type = "button";
    const male = MALE.includes(k) || MALE_B.includes(k);
    const base = k === "sabotaggio" || k === "denuncia" ? L("Tocca un paese della tratta", "Tap a country on the route") : male ? L("Tocca il paese da colpire", "Tap the country to strike") : L("Tocca il paese da aiutare", "Tap the country to help");
    txt.textContent = base;
    lst.onclick = () => { miraFine(); passoLista(k); box.classList.remove("hidden"); };
    no.onclick = () => { miraFine(); bA.focus(); };
    const tit = el("span", "agmh"); tit.append(icona(k, "agic"), el("b", null, NOME[k] || k));
    const btn = el("span", "agmbs"); btn.append(lst, no);
    bar.replaceChildren(tit, txt, btn);
    bar.classList.remove("hidden");
    chiudi(); // via la finestra: si vede il globo
    window.GD_SITO.mira((id) => {
      const o = id ? G.state.owner[id] : null;
      if (o == null) { txt.textContent = L("Lì non c'è nessun paese. ", "No country there. ") + base; return; }
      const cand = bersagli(k).filter((x) => coinvolti(k, x.v).includes(o));
      if (!cand.length) { txt.textContent = L(`Su ${G.name(o)} questa azione adesso non si può usare. `, `This action can't be used on ${G.name(o)} right now. `) + base; return; }
      miraFine();
      passo3(k, ATT(k) ? [cand.find((c) => c.v === id) || cand[0]] : cand);
    });
  }
  // conferma: bandiera e nome del bersaglio (se il paese ne ha più di uno si sceglie qui), poi il pulsante
  function passo3(k, cand) {
    if (!box) crea();
    corpo.dataset.passo = "3";
    const c = costo(k), kids = [];
    const h = el("div", "aghead"), back = el("button", "agback", "‹"); back.type = "button"; back.setAttribute("aria-label", L("Cambia paese", "Change country")); back.onclick = () => passo2(k);
    const t = el("h2"); t.append(icona(k, "agic"), document.createTextNode(" " + (NOME[k] || k)));
    h.append(back, t, moneta(c));
    kids.push(h, el("p", "agsub", desc(k)));
    const ok = el("button", "agok"); ok.type = "button";
    const msg = el("p", "agmsg"); msg.setAttribute("role", "status");
    let scelto = cand.length === 1 ? cand[0] : null;
    const etichetta = () => { ok.disabled = !scelto; ok.replaceChildren(document.createTextNode(scelto ? (ATT(k) ? L("Lancia", "Launch") : L("Conferma", "Confirm")) + " · " : L("Scegli il bersaglio", "Pick the target"))); if (scelto) ok.append(moneta(c)); };
    const ul = el("div", "aglist"); ul.setAttribute("role", "listbox");
    const righe = [];
    for (const x of cand) {
      const r = riga(x); r.setAttribute("aria-selected", String(x === scelto));
      if (cand.length > 1) r.onclick = () => { scelto = x; for (const y of righe) y.setAttribute("aria-selected", String(y === r)); etichetta(); };
      righe.push(r); ul.append(r);
    }
    const cambia = el("button", "agmb agcambia", L("Cambia paese", "Change country")); cambia.type = "button"; cambia.onclick = () => passo2(k);
    ok.onclick = () => esegui(k, scelto, ok, msg);
    etichetta();
    kids.push(el("p", "agsub", cand.length > 1 ? L("Quale?", "Which one?") : L("Confermi?", "Confirm?")), ul, msg, ok, cambia);
    corpo.replaceChildren(...kids);
    box.classList.remove("hidden");
    setTimeout(() => (scelto ? ok : righe[0]).focus(), 50);
  }
  function riga(x) {
    const r = el("button", "agrow"); r.type = "button"; r.setAttribute("role", "option"); r.setAttribute("aria-selected", "false");
    const src = x.o != null && G.flagSrc ? G.flagSrc(x.o) : null;
    if (src) { const i = el("img", "flag"); i.alt = ""; i.loading = "lazy"; i.src = src; r.append(i); } else r.append(el("span", "flag"));
    const tx = el("span", "agt"); tx.append(el("b", null, x.t)); if (x.s) tx.append(el("small", null, x.s)); r.append(tx);
    return r;
  }
  async function esegui(k, scelto, ok, msg) {
    if (!scelto || !U()) return;
    ok.disabled = true;
    const id = U().id;
    let r;
    if (ATT(k)) r = await U().api("attacco", { id, tipo: k, a: scelto.v });
    else { const [a, b2] = INTV.TIPI[k].due ? String(scelto.v).split("|") : [String(scelto.v), null]; r = await U().api("intervento", { id, tipo: k, a, b: b2 }); }
    if (!r || !r.ok) { msg.textContent = L("Non riuscito: ", "Failed: ") + ((r && r.errore) || ""); ok.disabled = false; return; }
    chiudi();
    toast(k === "nucleare" ? L(`Programma nucleare avviato contro ${scelto.t}. Tra circa 3 ore un nemico deciderà se premere il bottone: chiunque può finanziarlo o difendersi.`, `Nuclear programme launched against ${scelto.t}. In about 3 hours an enemy will decide whether to press the button: anyone can fund it or defend.`)
      : k === "missile" ? L(`Missile in volo verso ${scelto.t}! Impatto tra circa 2 ore: chiunque può difenderlo o rinforzarlo.`, `Missile flying to ${scelto.t}! Impact in about 2 hours: anyone can defend or reinforce it.`)
      : L(`Fatto! Lo vedrai in onda entro mezz'ora.`, `Done! You will see it on air within half an hour.`), ICONA[k]);
    U().load();
    if (window.GD_ADESSO) window.GD_ADESSO.aggiorna();
  }
  // elenco con ricerca (prima era l'unico modo): una riga porta comunque alla conferma
  function passoLista(k) {
    if (!box) crea();
    corpo.dataset.passo = "2";
    const c = costo(k), lista = bersagli(k), kids = [];
    const h = el("div", "aghead"), back = el("button", "agback", "‹"); back.type = "button"; back.setAttribute("aria-label", L("Indietro", "Back")); back.onclick = passo1;
    const t = el("h2"); t.append(icona(k, "agic"), document.createTextNode(" " + (NOME[k] || k)));
    h.append(back, t, moneta(c));
    kids.push(h, el("p", "agsub", desc(k)));
    if (!lista.length) { kids.push(el("p", "agvuoto", INTV.TIPI[k] && INTV.TIPI[k].due ? L("Nessuna guerra in corso adesso.", "No wars right now.") : L("Nessun bersaglio disponibile adesso.", "No target available right now."))); corpo.replaceChildren(...kids); return; }
    const cerca = el("input", "agcerca"); cerca.type = "search"; cerca.placeholder = L("Cerca…", "Search…"); cerca.setAttribute("aria-label", L("Cerca il bersaglio", "Search target")); cerca.autocomplete = "off";
    const ul = el("div", "aglist"); ul.setAttribute("role", "listbox");
    const righe = [];
    for (const x of lista) {
      const r = riga(x);
      r.onclick = () => passo3(k, [x]);
      r.dataset.q = (x.t + " " + x.s).toLowerCase();
      righe.push(r); ul.append(r);
    }
    cerca.oninput = () => { const q = cerca.value.trim().toLowerCase(); for (const r of righe) r.hidden = !!q && !r.dataset.q.includes(q); };
    kids.push(cerca, ul);
    corpo.replaceChildren(...kids);
    setTimeout(() => cerca.focus(), 50);
  }
  // ---------- "Mentre eri via" (Andrea 17/11): si entra subito nel mondo; qui si recupera solo quello che interessa ----------
  // Notizie dalla cronaca della partita (G.state.chron: eventi grossi) dopo l'ultima volta che si è aperto l'elenco
  // (alea.visto = { s: stagione, r: round }). Filtri per tipo; un tocco porta il globo sul paese e ne apre la scheda.
  // Le battaglie dell'ultimo turno si rivedono da qui. I controlli di riproduzione compaiono solo mentre si rivede.
  const SITO = () => window.GD_SITO;
  const KI = { elim: "spade", fall: "rovina", rival: "fuoco", civil: "esplosione", coup: "medaglia", rise: "germoglio", exit: "forbici", reborn: "colomba", merge: "stretta", plan: "mappa", coal: "scudo", leader: "persona", eq: "fiocco", war: "spade", attacco: "missile", viewer: "dado", epidemia: "virus", nome: "corona", nucleare: "nucleare", fed: "stretta", election: "persona", govcrisis: "fuoco", crisis: "fuoco" };
  const FILTRI = [
    ["tutte", L("Tutte", "All"), null],
    ["guerre", L("Guerre", "Wars"), ["elim", "fall", "rival", "civil", "war", "attacco", "nucleare"]],
    ["stati", L("Nuovi stati", "New states"), ["rise", "exit", "reborn", "merge", "fed", "nome"]],
    ["politica", L("Politica", "Politics"), ["coup", "leader", "plan", "coal", "eq", "election", "govcrisis", "viewer"]],
    ["epidemie", L("Epidemie", "Epidemics"), ["epidemia", "crisis"]],
  ];
  // mondo sempre acceso: la base del conteggio si legge una volta all'apertura (quello che è successo mentre eri via);
  // mentre sei dentro al mondo e guardi, il segno si sposta da solo, così alla prossima visita contano solo le novità
  const vistoLS = () => { try { return JSON.parse(localStorage.getItem("alea.visto")) || null; } catch (e) { return null; } };
  let base = vistoLS();
  const visto = () => base;
  const segna = (st, sito) => { try { localStorage.setItem("alea.visto", JSON.stringify({ s: sito && sito.stagione(), r: st.round })); } catch (e) { /* niente */ } };
  setInterval(() => {
    const sito = SITO();
    if (!sito || !sito.diretta || !sito.diretta() || sito.libera() || document.hidden || !G.state) return;
    if (!document.getElementById("intro").classList.contains("hidden")) return;
    segna(G.state, sito);
  }, 5000);
  function nuove() {
    const st = G.state, sg = SITO() && SITO().stagione();
    if (!st || !st.chron) return [];
    const v = visto(), da = v && v.s === sg && v.r <= st.round ? v.r : -1; // mondo azzerato: il segno vecchio non vale
    return st.chron.filter((c) => c.r > da).slice(-80);
  }
  const cu = el("button", "cub hidden"); cu.type = "button"; cu.id = "bCu"; cu.setAttribute("aria-haspopup", "dialog");
  const cuT = el("span"), cuN = el("b", "cun hidden");
  cu.append(cuT, cuN);
  document.body.append(cu);
  function aggiornaCu() {
    const sito = SITO(), inIntro = !document.getElementById("intro").classList.contains("hidden");
    const gioca = !!(sito && sito.playing()), lib = !!(sito && sito.libera());
    document.getElementById("ctrl").classList.toggle("nascosto", !gioca && !lib);
    cu.classList.toggle("hidden", inIntro || gioca || lib || !G.state);
    const n = nuove().length, v = visto();
    cuN.textContent = n ? String(n) : ""; cuN.classList.toggle("hidden", !n);
    { const t = v ? L("Mentre eri via", "While you were away") : L("Ultime notizie", "Latest news"); if (cuT.dataset.t !== t) { cuT.dataset.t = t; conIco(cuT, "giornale", t); } }
    cu.classList.toggle("pulsa", n > 0);
  }
  setInterval(aggiornaCu, 700);
  let cuBox = null, filtro = "tutte";
  function apriCu() {
    if (!cuBox) {
      cuBox = el("div", "overlay hidden cubox"); cuBox.id = "cuBox"; cuBox.setAttribute("role", "dialog"); cuBox.setAttribute("aria-label", L("Mentre eri via", "While you were away"));
      const b = el("div", "box"), x = el("button", "mex", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = () => cuBox.classList.add("hidden");
      b.append(x, el("div", "cucorpo")); cuBox.append(b);
      cuBox.addEventListener("click", (e) => { if (e.target === cuBox) cuBox.classList.add("hidden"); });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !cuBox.classList.contains("hidden")) { e.stopPropagation(); cuBox.classList.add("hidden"); } }, true);
      document.body.append(cuBox);
    }
    const lista = nuove(), v = visto(), st = G.state, sito = SITO();
    const tutte = lista.length ? lista : (st.chron || []).slice(-15); // niente di nuovo: le ultime notizie
    const anno = (r) => 2025 + r;
    const corpo = cuBox.querySelector(".cucorpo"), kids = [];
    kids.push(el("div", "k", lista.length ? L(`${lista.length} NOTIZIE`, `${lista.length} STORIES`) : L("NIENTE DI NUOVO", "NOTHING NEW")));
    kids.push(el("h2", null, v && lista.length ? L("Mentre eri via", "While you were away") : L("Le ultime notizie", "Latest news")));
    if (tutte.length) kids.push(el("p", "agsub", tutte.length > 1 ? L(`Dal ${anno(tutte[0].r)} al ${anno(tutte[tutte.length - 1].r)}. Tocca una notizia per vedere dove è successo.`, `From ${anno(tutte[0].r)} to ${anno(tutte[tutte.length - 1].r)}. Tap a story to see where it happened.`) : L("Tocca la notizia per vedere dove è successo.", "Tap the story to see where it happened.")));
    const chips = el("div", "cuchips");
    for (const [k, t, tipi] of FILTRI) {
      const n = tipi ? tutte.filter((c) => tipi.includes(c.k)).length : tutte.length;
      const b = el("button", null, `${t} · ${n}`); b.type = "button"; b.setAttribute("aria-pressed", String(filtro === k)); b.disabled = !n && k !== "tutte";
      b.onclick = () => { filtro = k; apriCu(); };
      chips.append(b);
    }
    kids.push(chips);
    const tipi = (FILTRI.find((f) => f[0] === filtro) || FILTRI[0])[2];
    const vis = tutte.filter((c) => !tipi || tipi.includes(c.k)).slice().reverse();
    const ul = el("div", "culist");
    let annoPrec = null;
    for (const c of vis) {
      if (anno(c.r) !== annoPrec) { annoPrec = anno(c.r); ul.append(el("div", "cuanno", String(annoPrec))); }
      const vivo = G.ownedBy && G.ownedBy(c.o).length > 0;
      const r = el("button", "curow" + (vivo ? "" : " spento")); r.type = "button";
      const src = c.o != null && G.flagSrc ? G.flagSrc(c.o) : null;
      r.append((() => { const s = el("span", "cuic"); s.append(ICO(KI[c.k] || "stella")); return s; })(), el("span", "cut", sito ? sito.T(c.t) : c.t));
      if (src) { const i = el("img", "flag"); i.alt = ""; i.loading = "lazy"; i.src = src; r.append(i); } else r.append(el("span"));
      r.disabled = !vivo;
      if (!vivo) r.title = L("Questo impero non c'è più", "This empire no longer exists");
      r.onclick = () => { cuBox.classList.add("hidden"); if (sito) sito.openScheda(c.o); };
      ul.append(r);
    }
    if (!vis.length) ul.append(el("p", "agvuoto", L("Nessuna notizia di questo tipo.", "No stories of this kind.")));
    kids.push(ul);
    if (!(sito && sito.diretta && sito.diretta())) { // mondo sempre acceso: non ci sono turni da rivedere
      const g = el("button", "agok", L("▶ Rivedi le battaglie dell'ultimo turno", "▶ Replay the last turn's battles")); g.type = "button";
      g.onclick = () => { cuBox.classList.add("hidden"); if (sito) sito.guarda(); };
      kids.push(g);
    }
    corpo.replaceChildren(...kids);
    cuBox.classList.remove("hidden");
    // letto: da adesso contano solo le notizie nuove
    base = { s: sito && sito.stagione(), r: st.round };
    segna(st, sito);
    aggiornaCu();
  }
  cu.onclick = () => { filtro = "tutte"; apriCu(); };

  function toast(t, ico) {
    const x = el("div", "metoast"); x.setAttribute("role", "status");
    if (ico) x.append(ICO(ico)); x.append(t);
    document.body.append(x);
    setTimeout(() => x.classList.add("via"), 4200);
    setTimeout(() => x.remove(), 5000);
  }
})();
