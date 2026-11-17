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
  // "Il tuo paese" anche nel menu (sul telefono il pulsante in alto non c'è)
  const mMio = el("button", null, L("★ Il tuo paese", "★ Your country")); mMio.type = "button";
  mMio.onclick = () => { apri(false); $("#bMio").click(); };
  $("#menuX").prepend(mMio);
  // un pannello aperto da tastiera (N) o da sito.js apre anche il menu
  new MutationObserver(() => { titolo(); if (document.querySelector(".tab[aria-selected='true']") && !aperto()) apri(true); })
    .observe($("#side .tabs"), { subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && aperto()) { e.stopPropagation(); apri(false); } }, true);
  if (EN) { $("#mFree").textContent = "🎲 Play yourself"; $("#mPot").textContent = "⚔ Your power"; $("#sideBack").setAttribute("aria-label", "Back"); $("#sideX").setAttribute("aria-label", "Close the menu"); }
  titolo();

  // ---------- Agisci: due tocchi ----------
  const INTV = window.GD_INTERVENTI || { TIPI: {}, ATTACCHI: {} };
  const ICONA = { missile: "🚀", sostegno: "💪", crisi: "🔥", sabotaggio: "🧨", tregua: "🕊️", contrabbando: "📦", denuncia: "🔦", fuga: "📰", opposizione: "📣", aiuti: "🎁", mercenari: "⚔️", mediazione: "🤝" };
  const NOME = {
    missile: L("Missile", "Missile"), sostegno: L("Sostieni", "Back"), crisi: L("Disordini", "Unrest"), sabotaggio: L("Sabotaggio", "Sabotage"),
    tregua: L("Tregua", "Truce"), contrabbando: L("Contrabbando", "Smuggling"), denuncia: L("Denuncia", "Expose"), fuga: L("Fuga di notizie", "Leak"),
    opposizione: L("Opposizione", "Opposition"), aiuti: L("Aiuti", "Aid"), mercenari: L("Mercenari", "Mercenaries"), mediazione: L("Mediazione", "Mediation"),
  };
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
  const costo = (k) => (k === "missile" ? (INTV.ATTACCHI && INTV.ATTACCHI.missile ? INTV.ATTACCHI.missile.costo : 40) : INTV.TIPI[k].costo);
  const desc = (k) => { const T = k === "missile" ? INTV.ATTACCHI && INTV.ATTACCHI.missile : INTV.TIPI[k]; return T ? (EN ? T.en : T.it) : ""; };
  function moneta(n) { const s = el("span", "coin"); s.append(el("i"), document.createTextNode(String(n))); return s; }

  function passo1() {
    corpo.dataset.passo = "1";
    const kids = [];
    const h = el("div", "aghead");
    h.append(el("h2", null, L("Cosa vuoi fare?", "What will you do?")), moneta(punti()));
    kids.push(h, el("p", "agsub", L("Scegli un'azione: il mondo reagirà a modo suo.", "Pick an action: the world will react in its own way.")));
    const gruppo = (tit, cls, lista) => {
      kids.push(el("h3", "aggr " + cls, tit));
      const g = el("div", "aggrid");
      for (const k of lista) {
        if (k !== "missile" && !INTV.TIPI[k]) continue;
        if (k === "missile" && !live) continue;
        const c = costo(k), b = el("button", "agcard " + cls); b.type = "button";
        b.append(el("span", "agic", ICONA[k] || "•"), el("b", null, NOME[k] || k), el("small", null, desc(k)), moneta(c));
        b.disabled = punti() < c;
        if (b.disabled) b.title = L(`Servono ${c} punti`, `You need ${c} points`);
        b.onclick = () => passo2(k);
        g.append(b);
      }
      kids.push(g);
    };
    gruppo(L("Colpisci", "Strike"), "male", MALE);
    gruppo(L("Aiuta", "Help"), "bene", BENE);
    corpo.replaceChildren(...kids);
  }

  function bersagli(k) {
    const st = G.state;
    if (!st) return [];
    if (k === "missile") {
      const nomeT = (id) => { const n = G.origName ? G.origName(id) : id; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
      return Object.keys(st.owner).filter((id) => st.owner[id] != null).map((id) => { const t = nomeT(id), s = G.name(st.owner[id]); return { v: id, t, s: s === t ? "" : s, o: st.owner[id] }; }).sort((a, b) => a.t.localeCompare(b.t, EN ? "en" : "it"));
    }
    return (window.GD_SITO ? window.GD_SITO.bersagli(k) : []).map(([v, t]) => { const id = String(v).split("|")[0]; return { v, t, s: "", o: st.owner[id] }; });
  }
  function passo2(k) {
    corpo.dataset.passo = "2";
    const c = costo(k), lista = bersagli(k), kids = [];
    const h = el("div", "aghead"), back = el("button", "agback", "‹"); back.type = "button"; back.setAttribute("aria-label", L("Indietro", "Back")); back.onclick = passo1;
    const t = el("h2"); t.append(el("span", "agic", ICONA[k] || "•"), document.createTextNode(" " + (NOME[k] || k)));
    h.append(back, t, moneta(c));
    kids.push(h, el("p", "agsub", desc(k)));
    if (!lista.length) { kids.push(el("p", "agvuoto", INTV.TIPI[k] && INTV.TIPI[k].due ? L("Nessuna guerra in corso adesso.", "No wars right now.") : L("Nessun bersaglio disponibile adesso.", "No target available right now."))); corpo.replaceChildren(...kids); return; }
    const cerca = el("input", "agcerca"); cerca.type = "search"; cerca.placeholder = L("Cerca…", "Search…"); cerca.setAttribute("aria-label", L("Cerca il bersaglio", "Search target")); cerca.autocomplete = "off";
    const ul = el("div", "aglist"); ul.setAttribute("role", "listbox");
    const ok = el("button", "agok"); ok.type = "button"; ok.disabled = true;
    const msg = el("p", "agmsg"); msg.setAttribute("role", "status");
    let scelto = null;
    const etichetta = () => { ok.replaceChildren(document.createTextNode(scelto ? (k === "missile" ? L("Lancia", "Launch") : L("Conferma", "Confirm")) + " · " : L("Scegli il bersaglio", "Pick the target"))); if (scelto) ok.append(moneta(c)); };
    const righe = [];
    for (const x of lista) {
      const r = el("button", "agrow"); r.type = "button"; r.setAttribute("role", "option"); r.setAttribute("aria-selected", "false");
      const src = x.o != null && G.flagSrc ? G.flagSrc(x.o) : null;
      if (src) { const i = el("img", "flag"); i.alt = ""; i.loading = "lazy"; i.src = src; r.append(i); } else r.append(el("span", "flag"));
      const tx = el("span", "agt"); tx.append(el("b", null, x.t)); if (x.s) tx.append(el("small", null, x.s)); r.append(tx);
      r.onclick = () => { scelto = x; for (const y of righe) y.setAttribute("aria-selected", String(y === r)); ok.disabled = false; etichetta(); };
      r.dataset.q = (x.t + " " + x.s).toLowerCase();
      righe.push(r); ul.append(r);
    }
    cerca.oninput = () => { const q = cerca.value.trim().toLowerCase(); for (const r of righe) r.hidden = !!q && !r.dataset.q.includes(q); };
    ok.onclick = async () => {
      if (!scelto || !U()) return;
      ok.disabled = true;
      const io = U().io, id = U().id;
      let r;
      if (k === "missile") r = await U().api("attacco", { id, tipo: "missile", a: scelto.v });
      else { const [a, b2] = INTV.TIPI[k].due ? String(scelto.v).split("|") : [String(scelto.v), null]; r = await U().api("intervento", { id, tipo: k, a, b: b2 }); }
      if (!r || !r.ok) { msg.textContent = L("Non riuscito: ", "Failed: ") + ((r && r.errore) || ""); ok.disabled = false; return; }
      void io;
      chiudi();
      toast(k === "missile" ? L(`🚀 Missile in volo verso ${scelto.t}! Impatto tra circa 2 ore: chiunque può difenderlo o rinforzarlo.`, `🚀 Missile flying to ${scelto.t}! Impact in about 2 hours: anyone can defend or reinforce it.`)
        : L(`${ICONA[k] || ""} Fatto! Lo vedrai in onda all'inizio del prossimo turno.`, `${ICONA[k] || ""} Done! You will see it on air at the start of the next turn.`));
      U().load();
      if (window.GD_ADESSO) window.GD_ADESSO.aggiorna();
    };
    etichetta();
    kids.push(cerca, ul, msg, ok);
    corpo.replaceChildren(...kids);
    setTimeout(() => cerca.focus(), 50);
  }
  function toast(t) {
    const x = el("div", "metoast", t); x.setAttribute("role", "status");
    document.body.append(x);
    setTimeout(() => x.classList.add("via"), 4200);
    setTimeout(() => x.remove(), 5000);
  }
})();
