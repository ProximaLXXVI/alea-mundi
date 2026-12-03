// Nuova interfaccia (Andrea 17/11, spunto GeoGuessr): menu ☰ con i pannelli (Imperi, Registro, Tratte, Storia, Leader,
// Spettatori, Gioca tu, La tua potenza, lingua) e azioni nella scheda del paese.
// Usa window.GD_SITO (sito.js: bersagli, pannelli, modalità libera), window.AM_UTENTE (profilo e API), window.GD_INTERVENTI.
// Tutto il testo va in pagina con textContent. Stile in web/css/tema.css.
(function () {
  "use strict";
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en";
  const L = (it, en) => (EN ? en : it);
  const traduci = (s) => EN && s ? window.GD_EN?.t(s) || s : s;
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
  // ☰ apre al centro le tre modalità; da lì un pulsante piccolo apre questo menu (Andrea 29/11)
  bMenu.onclick = () => {
    if (aperto() || !window.GD_MODI) return apri(!aperto());
    window.GD_MODI.apri({ attuale: "live", menu: () => apri(true), etichettaMenu: L("Menu del Live e impostazioni", "Live menu and settings") });
  };
  bg.onclick = () => apri(false);
  $("#sideX").onclick = () => apri(false);
  $("#sideBack").onclick = () => { if (window.GD_SITO && window.GD_SITO.pane()) { window.GD_SITO.openPane(null); titolo(); } else apri(false); };
  $("#mFree").onclick = () => { apri(false); const b = $("#bFree"); if (b && !b.disabled) b.click(); };
  // ---------- ritorno alla schermata iniziale (Andrea 17/11: "da nessuna modalità torno all'inizio") ----------
  // logo cliccabile, prima voce del menu, "✕ Esci" in vista nella partita tutta tua (che resta salvata: "Riprendi")
  function casa() {
    apri(false);
    if (window.GD_SITO && window.GD_SITO.libera()) { location.assign("./"); return; }
    for (const id of ["summary", "roundCard", "bollettino", "mioBox", "freeBox", "azionePaese", "meBox"]) { const o = document.getElementById(id); if (o) o.classList.add("hidden"); }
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
  if (EN) $("#mAltriS").textContent = "More games";
  if (EN) { conIco($("#mFree"), "dado", "Play yourself"); conIco($("#mPot"), "spade", "Your power"); $("#sideBack").setAttribute("aria-label", "Back"); $("#sideX").setAttribute("aria-label", "Close the menu"); }
  titolo();

  // ---------- azioni del paese ----------
  const INTV = window.GD_INTERVENTI || { TIPI: {}, ATTACCHI: {} };
  // nomi delle icone disegnate (web/js/icone.js)
  const ICONA = { missile: "missile", sostegno: "pugno", crisi: "fuoco", sabotaggio: "bomba", tregua: "colomba", contrabbando: "pacco", denuncia: "occhio", fuga: "giornale", opposizione: "megafono", aiuti: "regalo", mercenari: "elmo", mediazione: "stretta", incidente: "fulmine",
    piano: "stretta", nucleare: "nucleare", epidemia: "virus", golpe: "medaglia", guerracivile: "esplosione", blocco: "ancora", scudo: "scudo", ispettori: "lente", vaccino: "siringa", ricostruzione: "martello", alleanza: "stretta", spedizione: "lente" };
  const icona = (k, cls) => { const s = el("span", cls); s.append(ICO(ICONA[k] || "stella")); return s; };
  const NOME = {
    missile: L("Missile", "Missile"), sostegno: L("Sostieni", "Back"), crisi: L("Disordini", "Unrest"), sabotaggio: L("Sabotaggio", "Sabotage"),
    tregua: L("Tregua", "Truce"), contrabbando: L("Contrabbando", "Smuggling"), denuncia: L("Denuncia", "Expose"), fuga: L("Fuga di notizie", "Leak"),
    opposizione: L("Opposizione", "Opposition"), aiuti: L("Aiuti", "Aid"), mercenari: L("Mercenari", "Mercenaries"), mediazione: L("Negoziati", "Talks"), incidente: L("Incidente di confine", "Border incident"),
    nucleare: L("Nucleare", "Nuclear"), epidemia: L("Epidemia", "Epidemic"), golpe: L("Colpo di stato", "Coup"), guerracivile: L("Guerra civile", "Civil war"), blocco: L("Blocco totale", "Total blockade"),
    scudo: L("Scudo antimissile", "Missile shield"), ispettori: L("Ispettori", "Inspectors"), vaccino: L("Vaccino", "Vaccine"), ricostruzione: L("Ricostruzione", "Reconstruction"), alleanza: L("Alleanza imposta", "Forced alliance"),
    spedizione: L("Spedizione", "Expedition"),
  };
  // Andrea 23/11 ("non so qual è una cosa buona e qual è una cattiva"): ogni azione ha il suo colore. Verde = aiuta il
  // paese, rosso = lo danneggia, blu = diplomazia (accordi, il paese decide), ottone = traffici e affari.
  const ATT = (k) => !!INTV.ATTACCHI[k];
  const NATURA = {
    bene: ["potenziamento", "aiuti", "sostegno", "vaccino", "scudo", "ricostruzione", "ispettori", "denuncia", "diretta-sostegno", "rinforzo-dif", "protezione"],
    male: ["guerra", "crisi", "epidemia", "golpe", "guerracivile", "missile", "nucleare", "incidente", "sabotaggio", "blocco", "opposizione", "fuga", "attentato", "deviazione", "escalation", "rinforzo-att"],
    dipl: ["negoziati", "alleanza", "mediazione", "tregua", "proposta-coalizione", "proposta-patto", "proposta-unione"],
  };
  const natura = (k) => (NATURA.bene.includes(k) ? "bene" : NATURA.male.includes(k) ? "male" : NATURA.dipl.includes(k) ? "dipl" : "affari");
  const ETICHETTA = { bene: L("Aiuta", "Helps"), male: L("Danneggia", "Harms"), dipl: L("Diplomazia", "Diplomacy"), affari: L("Affari", "Business") };
  const etichetta = (k) => el("i", "agtag " + natura(k), ETICHETTA[natura(k)]);
  const U = () => window.AM_UTENTE;
  const punti = () => U()?.io?.punti || 0;
  let ritornoFocus;
  let box = null, corpo = null;
  function crea() {
    box = el("div", "overlay hidden agbox"); box.id = "azionePaese"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", L("Azione sul paese", "Country action"));
    const b = el("div", "box");
    const x = el("button", "mex", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = chiudi;
    corpo = el("div");
    b.append(x, corpo); box.append(b);
    box.addEventListener("click", (e) => { if (e.target === box) chiudi(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box && !box.classList.contains("hidden") && !$("#confermaAlea[open]")) { e.stopPropagation(); chiudi(); } }, true);
    document.body.append(box);
  }
  function chiudi() {
    if (box) box.classList.add("hidden");
    if (ritornoFocus?.isConnected) ritornoFocus.focus({ preventScroll: true });
  }
  function tornaPaese(ctx) {
    chiudi();
    window.GD_SITO?.openScheda(ctx.o, dettagliMappa.get(ctx)?.id, { fermo: true, azioni: true });
  }
  const importoLive = (n) => n.toLocaleString(EN ? "en-GB" : "it-IT") + L(" monete", " coins");
  const oraLive = (at) => new Date(at).toLocaleTimeString(EN ? "en-GB" : "it-IT", { hour: "2-digit", minute: "2-digit" });
  const percentoFronte = (f) => (f * 100).toLocaleString(EN ? "en-GB" : "it-IT", { maximumFractionDigits: 3 }) + "%";

  function pulsantiLive(ctx) {
    const griglia = el("div", "aggrid");
    const T = INTV.TIPI.potenziamento, D = INTV.TIPI.crisi;
    const azioni = [
      ["potenziamento", L("Sostieni", "Support"), L("Aumenta la forza per 5 round.", "Boost strength for 5 rounds."), T.min + "–" + importoLive(T.max)],
      ["crisi", NOME.crisi, L("Riduce la forza del 15% per 5 round.", "Reduce strength by 15% for 5 rounds."), importoLive(D.costo)],
      ["incidente", NOME.incidente, L("Aumenta la probabilità di uno scontro.", "Make a battle more likely."), importoLive(INTV.COSTO_FRONTE_LIVE)],
      ["negoziati", L("Negoziati", "Negotiations"), L("Riduce la probabilità di uno scontro.", "Make a battle less likely."), importoLive(INTV.COSTO_FRONTE_LIVE)],
      ["guerra", L("Guerra immediata", "Immediate war"), L("Forza lo scontro con un confinante e blocca la partenza per 5 round.", "Force a battle with a neighbour and lock the starting territory for 5 rounds."), importoLive(INTV.TIPI.guerra.costo)],
    ];
    const prossimo = window.GD_SITO?.azioniLive?.().r?.prossimo;
    if (prossimo?.sostegniAperti && [prossimo.fronte.a, prossimo.fronte.d].includes(ctx.o)) {
      azioni.splice(1, 0, ["sostegno", L("Sostieni in battaglia", "Back in battle"), L("Rafforza il paese nello scontro annunciato.", "Boost the country in its announced battle."), (prossimo.min || prossimo.costo) + "–" + importoLive(prossimo.max || prossimo.costo)]);
    }
    const disponibili = [...azioniMappa.values()].filter((a) =>
      ["missili", "diplomazia", "paese"].includes(a.gruppo) && a.id !== "crisi" && a.quando(ctx));
    for (const a of disponibili) azioni.push([a.id, a.titolo(ctx), a.anteprima(ctx).effetto, importoLive(a.costo(ctx))]);
    for (const [tipo, nome, effetto, prezzo] of azioni) {
      const b = el("button", "agcard " + natura(tipo));
      b.type = "button"; b.dataset.azione = tipo;
      b.append(el("b", null, nome), el("small", null, effetto), el("small", "agcosto", prezzo));
      b.onclick = () => {
        ritornoFocus = b;
        const azione = tipo === "crisi" ? azioniMappa.get(tipo) : disponibili.find((a) => a.id === tipo);
        if (azione?.bersagli) selezionaContesto(ctx, azione);
        else if (azione) confermaContesto(ctx, azione, []);
        else apriAzioneLive(tipo, nome, ctx);
      };
      griglia.append(b);
    }
    return griglia;
  }
  async function apriAzioneLive(tipo, nome, ctx) {
    if (!box) crea();
    corpo.dataset.passo = "live-azione";
    const indietro = el("button", "agback", "‹"), h = el("div", "aghead"), contenuto = el("div");
    indietro.type = "button"; indietro.setAttribute("aria-label", L("Indietro", "Back"));
    indietro.onclick = () => tornaPaese(ctx);
    h.append(indietro, el("h2", null, nome));
    contenuto.setAttribute("aria-busy", "true");
    corpo.replaceChildren(h, contenuto);
    box.classList.remove("hidden");
    indietro.focus();
    const visibile = () => contenuto.isConnected && !box.classList.contains("hidden");
    const sito = window.GD_SITO, u = U();
    const info = (testo) => el("p", "agsub", testo);
    const numero = (x) => x.toLocaleString(EN ? "en-GB" : "it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const messaggio = el("p", "agmsg");
    messaggio.setAttribute("role", "status");
    if (tipo === "potenziamento") {
      // sostegno a un paese (Andrea 01/12): l'utente sceglie le monete e vede solo la forza che sale
      contenuto.removeAttribute("aria-busy");
      const o = ctx.o, attuale = G.multiplier(o), T = INTV.TIPI.potenziamento;
      const territorio = G.capital(o) || G.ownedBy(o)[0];
      const monete = el("input");
      monete.type = "number"; monete.min = T.min; monete.max = T.max; monete.step = 1; monete.inputMode = "numeric"; monete.value = 50;
      const importo = el("label", "live-importo", L("Monete", "Coins"));
      importo.append(monete);
      const rapidi = el("div", "lampo-azioni");
      for (const n of [10, 50, 100, 250, 500]) {
        const b = el("button", "agmb", String(n));
        b.type = "button"; b.onclick = () => { monete.value = n; aggiorna(); };
        rapidi.append(b);
      }
      const anteprima = el("p", "agforza");
      const ok = el("button", "agok");
      ok.type = "button";
      const aggiorna = () => {
        const n = Math.floor(Number(monete.value) || 0), b = INTV.bonusSostegno(n);
        anteprima.replaceChildren(L("Forza ", "Strength "), el("b", null, "×" + numero(attuale)), " → ", el("b", "su", "×" + numero(attuale * (1 + b))),
          L(` per ${T.round} round`, ` for ${T.round} rounds`));
        ok.textContent = L(`Sostieni · ${n} monete`, `Back · ${n} coins`);
        ok.disabled = !(n >= T.min && n <= T.max);
      };
      monete.oninput = aggiorna;
      ok.onclick = async () => {
        if (!u?.pronto()) { u?.richiedi(() => ok.click()); return; }
        if (!monete.reportValidity()) return;
        const n = Number(monete.value);
        if ((u.io?.punti || 0) < n) { messaggio.textContent = L("Monete insufficienti.", "Not enough coins."); return; }
        const conferma = await u.conferma(nome, L(`${n} monete a ${G.name(o)}. La forza sale dal prossimo turno del mondo.`, `${n} coins to ${G.name(o)}. Strength rises from the next world turn.`),
          L(`Conferma · ${n} monete`, `Confirm · ${n} coins`));
        if (!conferma || !visibile()) return;
        ok.disabled = true;
        const r = await u.api("intervento", { id: u.id, tipo: "potenziamento", a: territorio, monete: n });
        if (!visibile()) return;
        if (r?.ok) {
          await u.load();
          if (visibile()) contenuto.replaceChildren(info(L(`Sostegno confermato. La forza ${G.pa ? G.pa("di", G.name(o)) : "di " + G.name(o)} sale al prossimo turno del mondo.`, `Support confirmed. ${G.name(o)} gets stronger at the next world turn.`)));
        } else { ok.disabled = false; messaggio.textContent = L("Sostegno non disponibile: controlla il saldo e riprova.", "Support unavailable: check your balance and try again."); }
      };
      aggiorna();
      contenuto.append(anteprima, importo, rapidi, ok, messaggio);
      return;
    }
    if (tipo === "guerra") {
      // guerra forzata (Andrea 01/12): immediata, non si ferma; poi 5 round di attesa per i due paesi
      const partenza = dettagliMappa.get(ctx)?.id;
      const query = new URLSearchParams({ o: ctx.o, ...(partenza ? { ta: partenza } : {}) });
      const v = await u?.api("diretta/guerra?" + query);
      if (!visibile()) return;
      contenuto.removeAttribute("aria-busy");
      if (!v?.vicini) { contenuto.append(info(L("Guerra forzata non disponibile adesso.", "Forced war unavailable right now."))); return; }
      if (v.bloccato) {
        contenuto.append(info(L(`${G.name(ctx.o)} è già in una guerra forzata: riprova tra ${v.bloccato} round.`, `${G.name(ctx.o)} is already in a forced war: try again in ${v.bloccato} rounds.`)));
        return;
      }
      if (!v.vicini.length) { contenuto.append(info(L("Nessun paese confinante.", "No neighbouring country."))); return; }
      contenuto.append(info(L(`${G.name(ctx.o)} contro un confinante. La guerra parte subito, non si può fermare e il loro scontro è il primo sorteggio libero. ${v.costo} monete. Poi ${v.attesa} round di attesa per tutti e due.`,
        `${G.name(ctx.o)} against a neighbour. The war starts at once, cannot be stopped, and their battle is the next free draw. ${v.costo} coins. Then ${v.attesa} rounds of waiting for both.`)));
      const lista = el("div", "aglist");
      for (const x of v.vicini) {
        const b = el("button", "agrow agguerra");
        b.type = "button"; b.disabled = !!x.bloccato;
        const n = G.name(x.o), confine = nomeTerr(x.ta) + " → " + nomeTerr(x.td);
        b.append(el("b", null, n), el("small", null, confine), el("small", null, x.bloccato ? L(`In attesa · ${x.bloccato} round`, `Waiting · ${x.bloccato} rounds`) : L(`Guerra · ${v.costo} monete`, `War · ${v.costo} coins`)));
        b.onclick = async () => {
          if (!u?.pronto()) { u?.richiedi(() => b.click()); return; }
          if ((u.io?.punti || 0) < v.costo) { messaggio.textContent = L("Monete insufficienti.", "Not enough coins."); return; }
          const conferma = await u.conferma(nome, confine + " · " + L("Partenza bloccata per 5 round.", "Starting territory locked for 5 rounds."),
            L(`Conferma · ${v.costo} monete`, `Confirm · ${v.costo} coins`));
          if (!conferma || !visibile()) return;
          lista.inert = true;
          const r = await u.api("diretta/guerra", { id: u.id, o: ctx.o, q: x.o, ta: x.ta });
          if (!visibile()) return;
          if (r?.ok) {
            await u.load();
            if (visibile()) contenuto.replaceChildren(info(L(`Guerra dichiarata tra ${G.name(ctx.o)} e ${n}. Il loro scontro è alle ${oraLive(r.at)}.`, `War declared between ${G.name(ctx.o)} and ${n}. Their battle is at ${oraLive(r.at)}.`)));
          } else {
            lista.inert = false;
            messaggio.textContent = r?.errore === "attesa" ? L(`Uno dei due paesi è già in una guerra forzata: riprova tra ${r.round} round.`, `One of the two countries is already in a forced war: try again in ${r.round} rounds.`)
              : r?.errore === "confine" ? L("I due paesi non confinano più.", "The two countries no longer border each other.")
              : L("Guerra non disponibile: controlla il saldo e riprova.", "War unavailable: check your balance and try again.");
          }
        };
        lista.append(b);
      }
      contenuto.append(lista, messaggio);
      return;
    }
    if (tipo === "sostegno") {
      const prima = sito.azioniLive?.();
      const r = await prima?.aggiorna() || prima?.r;
      if (!visibile()) return;
      contenuto.removeAttribute("aria-busy");
      const p = r?.prossimo;
      const lato = p?.fronte?.a === ctx.o ? "a" : p?.fronte?.d === ctx.o ? "d" : null;
      if (!lato || !p.sostegniAperti || p.apre <= sito.azioniLive().ora) {
        contenuto.append(info(L("Sostegni chiusi per questo paese.", "Support is closed for this country.")));
        return;
      }
      const mio = r.mieiAiuti?.find((x) => x.k === p.k);
      if (mio) { contenuto.append(info(L("Hai già sostenuto una potenza in questo scontro.", "You already backed a side in this battle."))); return; }
      const monete = el("input");
      monete.type = "number"; monete.min = p.min || p.costo; monete.max = p.max || p.costo; monete.step = 1;
      monete.inputMode = "numeric"; monete.value = p.costo;
      const importo = el("label", "live-importo", L("Monete", "Coins"));
      importo.append(monete);
      const ok = el("button", "agok", L("Sostieni", "Back")); ok.type = "button";
      ok.onclick = async () => {
        if (!monete.reportValidity()) return;
        if (!u?.pronto()) { u?.richiedi(() => ok.click()); return; }
        const n = Number(monete.value);
        if (!await u.conferma(nome, G.name(ctx.o) + " · " + importoLive(n), L("Conferma", "Confirm")) || !visibile()) return;
        ok.disabled = true;
        const riuscito = await sito.azioniLive().sostieni(p, r.turno, lato, n);
        if (riuscito && visibile()) contenuto.replaceChildren(info(L("Sostegno inviato.", "Support sent.")));
        else ok.disabled = false;
      };
      contenuto.append(info(L("Monete più alte aumentano il bonus solo per questo scontro.", "More coins add a bigger bonus for this battle.")), importo, ok);
      return;
    }
    const v = await u?.api("diretta/fronti?o=" + encodeURIComponent(ctx.o));
    if (!visibile()) return;
    contenuto.removeAttribute("aria-busy");
    if (!v?.fronti?.length) { contenuto.append(info(L("Nessun fronte disponibile per il sorteggio successivo.", "No eligible front for the following draw."))); return; }
    contenuto.append(info(L(`Sorteggio delle ${oraLive(v.at)} · ${v.costo} monete · stima sui confini attuali.`,
      `Draw at ${oraLive(v.at)} · ${v.costo} coins · estimate based on current borders.`)));
    const cerca = el("input", "agcerca");
    cerca.type = "search"; cerca.placeholder = L("Cerca una potenza", "Find a power");
    cerca.setAttribute("aria-label", cerca.placeholder);
    const lista = el("div", "aglist"), msg = el("p", "agmsg");
    msg.setAttribute("role", "status");
    const conferma = async (f, testo) => {
      if (!u?.pronto()) { u?.richiedi(() => conferma(f, testo)); return; }
      if ((u.io?.punti || 0) < v.costo) { msg.textContent = L("Monete insufficienti.", "Not enough coins."); return; }
      const ok = await u.conferma(nome, L(`${testo}. Se il fronte sparisce, recuperi le monete.`, `${testo}. If the front disappears, your coins are refunded.`),
        L(`Conferma · ${v.costo} monete`, `Confirm · ${v.costo} coins`));
      if (!ok || !visibile()) return;
      lista.inert = true;
      const r = await u.api("diretta/fronti", { id: u.id, tipo, fronte: f.chiave, k: v.k, turno: v.turno, versione: v.versione, prima: f.attuale, dopo: f[tipo] });
      if (!visibile()) return;
      if (r?.ok) {
        await u.load();
        if (!visibile()) return;
        const stati = {
          attesa: L("Azione confermata.", "Action confirmed."),
          applicato: L("Effetto applicato al sorteggio.", "Effect applied to the draw."),
          rimborsato: L("Monete rimborsate.", "Coins refunded."),
        };
        contenuto.replaceChildren(info(stati[r.stato] || stati.attesa));
      } else if (["aggiornato", "aggiornato_o_saldo", "scaduto", "limite"].includes(r?.errore)) {
        await u.load();
        u.toast(L("La selezione è cambiata. Controlla le probabilità e il saldo.", "The selection changed. Check the probabilities and your balance."));
        if (visibile()) apriAzioneLive(tipo, nome, ctx);
      } else {
        lista.inert = false;
        msg.textContent = r?.errore === "duplicato" ? L("Hai già scelto un’azione per questo sorteggio.", "You already chose an action for this draw.")
          : L("Azione non disponibile. Riprova.", "Action unavailable. Try again.");
      }
    };
    for (const f of [...v.fronti].sort((a, b) => b.attuale - a.attuale)) {
      const nomi = [f.a, f.d].map((o) => G.name(o)).join(" · ");
      const odds = `${percentoFronte(f.attuale)} → ${percentoFronte(f[tipo])}`;
      const tensione = !Number.isFinite(f.ostilita) ? "" : L("Ostilità", "Hostility") + ` ${f.ostilita}%` +
        (tipo === "negoziati" ? ` → ${f.ostilitaDopoNegoziati}%` : "");
      const b = el("button", "agrow agfronte");
      b.type = "button"; b.dataset.nomi = nomi.toLocaleLowerCase(); b.disabled = f.n >= v.max;
      const dettagli = [odds, tensione].filter(Boolean).join(" · ");
      b.append(el("b", null, nomi), el("small", null, b.disabled ? L("Limite raggiunto", "Limit reached") : dettagli));
      b.onclick = () => conferma(f, `${nomi} · ${dettagli}`);
      lista.append(b);
    }
    cerca.oninput = () => {
      const q = cerca.value.trim().toLocaleLowerCase();
      for (const b of lista.children) b.hidden = !b.dataset.nomi.includes(q);
    };
    contenuto.append(cerca, lista, msg);
  }

  const costo = (k) => (ATT(k) ? INTV.ATTACCHI[k].costo : INTV.TIPI[k].costo);
  const prossimoAggiornamento = () => window.GD_ADESSO?.prossimoAggiornamento?.() ?? L("al prossimo aggiornamento del mondo", "at the next world update");
  const azioneRapida = (k) => ["missile", "nucleare", "scudo"].includes(k) && window.GD_ADESSO?.lanciRapidi?.();
  const usaScudo = (k) => k === "missile" || k === "nucleare";
  function avvisoScudo(avviso, o) {
    const attivo = o != null && (window.GD_ADESSO?.scudoRapido?.(o) || G.state?.scudo?.[o] >= G.state?.round);
    avviso.hidden = !attivo;
    avviso.textContent = attivo ? L("Scudo antimissile attivo sul bersaglio. Rischio di intercettazione elevato.",
      "The target has an active missile shield. High interception risk.") : "";
  }
  const desc = (k) => {
    if (k === "mercenari" && window.GD_SITO?.direttaClassica()) return L("Mercenari: rinforzo temporaneo fino al successivo aggiornamento.", "Mercenaries: temporary reinforcement until the following update.");
    if (azioneRapida(k) && ATT(k)) return k === "missile" ?
      L("Il leader decide al lancio. Se accetta, il missile arriva in tre minuti.", "The leader decides at launch. If accepted, the missile arrives in three minutes.") :
      L("Serve uranio. Se il leader accetta, la testata arriva in sei–otto minuti.", "Requires uranium. If the leader accepts, the warhead arrives in six to eight minutes.");
    const T = ATT(k) ? INTV.ATTACCHI[k] : INTV.TIPI[k];
    return T ? (EN ? T.en : T.it) : "";
  };
  const rifiutoLancio = () => L("Il leader ha rifiutato il lancio. Punti restituiti.", "The leader refused the launch. Points refunded.");
  const testoLancioRapido = (r) => r.stato === "in volo" ? L("Lancio in volo", "Launch in flight") : L("Scudo attivo", "Shield active");
  function moneta(n) { const s = el("span", "coin"); s.append(el("i"), document.createTextNode(String(n))); return s; }


  const nomeTerr = (id) => { const visibile = GD.map.idVisibile(id); const n = G.origName ? G.origName(visibile) : visibile; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
  const DA = (k) => !!(ATT(k) && INTV.ATTACCHI[k].da); // si sceglie chi lancia
  const ROTTA = (k) => k === "sabotaggio" || k === "denuncia";
  const capOf = (o) => G.capital(o) || G.ownedBy(o)[0];
  let bar = null;
  function miraFine() { if (bar) bar.classList.add("hidden"); if (window.GD_SITO && window.GD_SITO.mira) window.GD_SITO.mira(null); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && bar && !bar.classList.contains("hidden")) { e.stopPropagation(); miraFine(); } }, true);
  function pianoScegli(a, o, scelte0, quota0) {
    if (!box) crea();
    corpo.dataset.passo = "piano";
    const P = INTV.PIANO, scelte = scelte0 ? scelte0.slice() : [], kids = [];
    const h = el("div", "aghead"), back = el("button", "agback", "‹"); back.type = "button"; back.setAttribute("aria-label", L("Indietro", "Back")); back.onclick = () => tornaPaese({ o });
    const t = el("h2"); t.append(icona("piano", "agic"), document.createTextNode(" " + G.name(o)));
    h.append(back, t, moneta(punti()));
    kids.push(h, el("p", "agsub", L("Scegli da 2 a 4 azioni, tutte a favore o tutte contro. Partono insieme e in più spostano la stabilità del governo.", "Pick 2 to 4 actions, all for or all against. They start together and also shift the government's stability.")));
    const dir = scelte.length ? (P.FAVORE.includes(scelte[0]) ? "f" : "c") : null;
    for (const [d, tit, lista, cls] of [["f", L("A favore", "For"), P.FAVORE, "bene"], ["c", L("Contro", "Against"), P.CONTRO, "male"]]) {
      kids.push(el("h3", "aggr " + cls, tit));
      const g = el("div", "agpianogrid");
      for (const k of lista) {
        const b = el("button", "agrow"); b.type = "button"; b.setAttribute("aria-pressed", String(scelte.includes(k)));
        b.append(icona(k, "agic"), el("span", "agt", NOME[k] || k), moneta(costo(k)));
        b.disabled = (dir && dir !== d) || (!scelte.includes(k) && scelte.length >= 4);
        b.onclick = () => { const i = scelte.indexOf(k); if (i >= 0) scelte.splice(i, 1); else scelte.push(k); pianoScegli(a, o, scelte); };
        g.append(b);
      }
      kids.push(g);
    }
    const cp = INTV.costoPiano ? INTV.costoPiano(scelte) : null, msg = el("p", "agmsg"); msg.setAttribute("role", "status");
    if (cp) {
      const min = Math.ceil(cp.costo * P.MIN_QUOTA);
      let quota = Math.max(min, Math.min(cp.costo, quota0 || cp.costo, punti()));
      kids.push(el("p", "agsub", L(`Totale ${cp.costo} punti invece di ${cp.pieno} (sconto ${Math.round(cp.sconto * 100)}%).`, `Total ${cp.costo} points instead of ${cp.pieno} (${Math.round(cp.sconto * 100)}% off).`)));
      const qb = el("div", "agquote");
      for (const f of [P.MIN_QUOTA, 0.5, 1]) {
        const v = Math.ceil(cp.costo * f), b = el("button", "agmb", f === 1 ? L(`Tutto io · ${v}`, `All me · ${v}`) : L(`La mia quota ${Math.round(f * 100)}% · ${v}`, `My share ${Math.round(f * 100)}% · ${v}`)); b.type = "button";
        b.setAttribute("aria-pressed", String(quota === v)); b.disabled = v > punti();
        b.onclick = () => pianoScegli(a, o, scelte, v);
        qb.append(b);
      }
      kids.push(qb);
      const ok = el("button", "agok"); ok.type = "button";
      ok.textContent = quota >= cp.costo ? L(`Fai partire il piano · ${quota} punti`, `Launch the plan · ${quota} points`) : L(`Apri il piano · metti ${quota}, gli altri ${cp.costo - quota}`, `Open the plan · you put ${quota}, others ${cp.costo - quota}`);
      ok.disabled = punti() < quota;
      ok.onclick = async () => {
        const u = U();
        if (!u?.pronto()) { u?.richiedi(() => ok.click()); return; }
        if (!await u.conferma(L("Piano coordinato", "Coordinated plan"), G.name(o) + " · " + importoLive(quota), L("Conferma", "Confirm"))) return;
        ok.disabled = true;
        const r = await u.api("piano", { id: U().id, a, tipi: scelte, quota });
        if (!r || !r.ok) { msg.textContent = L("Non riuscito: ", "Failed: ") + ((r && r.errore) || ""); ok.disabled = false; return; }
        chiudi();
        toast(r.partito ? L(`Piano su ${G.name(o)} finanziato. Parte ${prossimoAggiornamento()}.`, `Plan on ${G.name(o)} funded. It starts ${prossimoAggiornamento()}.`) : L(`Piano su ${G.name(o)} aperto: chiunque può finanziarlo da Adesso, dove trovi la scadenza.`, `Plan on ${G.name(o)} open: anyone can fund it from Now, where you can see the deadline.`), "stretta");
        U().load();
        if (window.GD_ADESSO) window.GD_ADESSO.aggiorna();
      };
      kids.push(msg, ok);
    } else kids.push(el("p", "agvuoto", L("Scegli almeno 2 azioni.", "Pick at least 2 actions.")));
    corpo.replaceChildren(...kids);
    box.classList.remove("hidden");
  }
  // ---------- "Mentre eri via" (Andrea 17/11): si entra subito nel mondo; qui si recupera solo quello che interessa ----------
  // Notizie dalla cronaca della partita (G.state.chron: eventi grossi) dopo l'ultima volta che si è aperto l'elenco
  // (alea.visto = { s: stagione, r: round }). Filtri per tipo; un tocco porta il globo sul paese e ne apre la scheda.
  // Le battaglie dell'ultimo turno si rivedono da qui. I controlli di riproduzione compaiono solo mentre si rivede.
  const SITO = () => window.GD_SITO;
  const KI = { scienza: "fulmine", stretto: "ancora", prezzo: "grafico", scoperta: "lente", elim: "spade", fall: "rovina", rival: "fuoco", civil: "esplosione", coup: "medaglia", rise: "germoglio", exit: "forbici", reborn: "colomba", merge: "stretta", plan: "mappa", coal: "scudo", leader: "persona", eq: "fiocco", war: "spade", attacco: "missile", viewer: "dado", epidemia: "virus", nome: "corona", nucleare: "nucleare", leak: "occhio", attentato: "teschio", fed: "stretta", election: "persona", govcrisis: "fuoco", crisis: "fuoco", crisi: "fuoco" };
  const FILTRI = [
    ["tutte", L("Tutte", "All"), null],
    ["guerre", L("Guerre", "Wars"), ["elim", "fall", "rival", "civil", "war", "attacco", "nucleare"]],
    ["stati", L("Nuovi stati", "New states"), ["rise", "exit", "reborn", "merge", "fed", "nome", "associato", "indipendenza"]],
    ["politica", L("Politica", "Politics"), ["coup", "leader", "plan", "coal", "eq", "election", "govcrisis", "viewer", "autonomia", "blocco"]],
    ["epidemie", L("Calamità", "Disasters"), ["epidemia", "crisis"]],
    ["scoperte", L("Scoperte", "Discoveries"), ["scoperta", "scienza"]],
    ["economia", L("Economia", "Economy"), ["stretto", "prezzo"]],
    ["battaglie", L("Battaglie", "Battles"), "feed"], // il vecchio Registro (Andrea 23/11: un solo flusso di notizie)
  ];
  // mondo sempre acceso: la base del conteggio si legge una volta all'apertura (quello che è successo mentre eri via);
  // mentre sei dentro al mondo e guardi, il segno si sposta da solo, così alla prossima visita contano solo le novità
  // il segno sta nel profilo (web/js/utente.js, Andrea 18/11): visto dal telefono vale anche sul PC
  const stag = () => SITO() && SITO().stagione && SITO().stagione();
  const vistoP = () => (U() && U().visto ? U().visto(stag()) : null);
  let base = vistoP(), aperto0 = false;
  // il profilo arriva dopo l'avvio: se lì il segno è più avanti (visto da un altro dispositivo), vale quello
  setTimeout(() => { if (U()) U().on(() => { if (aperto0) return; const v = vistoP(); if (v && (!base || base.s !== v.s || v.r > base.r)) base = v; }); }, 0);
  const visto = () => base;
  const segna = (st, sito) => { if (U() && U().segnaVisto) U().segnaVisto(sito && sito.stagione(), st.round); };
  setInterval(() => {
    const sito = SITO();
    if (!sito || !sito.diretta || !sito.diretta() || sito.libera() || !sito.presente() || !G.state) return;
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
    { const t = L("Notizie", "News"); if (cuT.dataset.t !== t) { cuT.dataset.t = t; conIco(cuT, "giornale", t); } }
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
    // un solo flusso (Andrea 23/11): il TG si apre da qui
    if (window.GD_TG) { const tg = el("button", "agok cutg"); tg.type = "button"; conIco(tg, "megafono", L("Guarda il TG", "Watch the news")); tg.onclick = () => { cuBox.classList.add("hidden"); window.GD_TG.apri(); }; kids.push(tg); }
    const righeFeed = [...document.querySelectorAll("#feed li")];
    const chips = el("div", "cuchips");
    for (const [k, t, tipi] of FILTRI) {
      const n = tipi === "feed" ? righeFeed.length : tipi ? tutte.filter((c) => tipi.includes(c.k)).length : tutte.length;
      const b = el("button", null, `${t} · ${n}`); b.type = "button"; b.setAttribute("aria-pressed", String(filtro === k)); b.disabled = !n && k !== "tutte";
      b.onclick = () => { filtro = k; apriCu(); };
      chips.append(b);
    }
    kids.push(chips);
    const tipi = (FILTRI.find((f) => f[0] === filtro) || FILTRI[0])[2];
    const vis = tipi === "feed" ? [] : tutte.filter((c) => !tipi || tipi.includes(c.k)).slice().reverse();
    const ul = el("div", "culist");
    if (tipi === "feed") { const f = el("ul", "cufeed"); for (const li of righeFeed) f.append(li.cloneNode(true)); ul.append(f); }
    let annoPrec = null;
    for (const c of vis) {
      if (anno(c.r) !== annoPrec) { annoPrec = anno(c.r); ul.append(el("div", "cuanno", String(annoPrec))); }
      const vivo = G.ownedBy && G.ownedBy(c.o).length > 0;
      const r = el("button", "curow" + (vivo ? "" : " spento")); r.type = "button";
      const src = c.o != null && G.flagSrc ? G.flagSrc(c.o) : null;
      r.append((() => { const s = el("span", "cuic"); s.append(ICO(KI[c.k] || "stella")); return s; })(), el("span", "cut", sito ? sito.T(c.t, c) : c.t));
      r.append(src ? window.GD.flagView(src) : el("span"));
      r.disabled = !vivo;
      if (!vivo) r.title = L("Questo impero non c'è più", "This empire no longer exists");
      r.onclick = () => { cuBox.classList.add("hidden"); if (sito) sito.openScheda(c.o); };
      ul.append(r);
    }
    if (!vis.length && tipi !== "feed") ul.append(el("p", "agvuoto", L("Nessuna notizia di questo tipo.", "No stories of this kind.")));
    kids.push(ul);
    if (!(sito && sito.diretta && sito.diretta())) { // mondo sempre acceso: non ci sono turni da rivedere
      const g = el("button", "agok", L("▶ Rivedi le ultime battaglie", "▶ Replay the latest battles")); g.type = "button";
      g.onclick = () => { cuBox.classList.add("hidden"); if (sito) sito.guarda(); };
      kids.push(g);
    }
    corpo.replaceChildren(...kids);
    cuBox.classList.remove("hidden");
    // letto: da adesso contano solo le notizie nuove
    base = { s: sito && sito.stagione(), r: st.round }; aperto0 = true;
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
  // Le azioni del motore e quelle aggiunte da altri moduli condividono la stessa scheda.
  const azioniMappa = new Map(), dettagliMappa = new WeakMap();
  const gruppiMappa = {
    fronte: L("Fronte", "Front"), crisi: L("Crisi", "Crisis"), diplomazia: L("Diplomazia", "Diplomacy"),
    paese: L("Paese", "Country"), rotta: L("Rotta", "Route"), missili: L("Missili", "Missiles"),
  };

  function registra(azione) {
    if (!azione || typeof azione.id !== "string" || !Object.hasOwn(gruppiMappa, azione.gruppo)) return;
    if (!["quando", "titolo", "costo", "anteprima", "conferma"].every((k) => typeof azione[k] === "function")) return;
    azioniMappa.set(azione.id, azione);
  }

  function apriContesto(ctx, azioneId, destinazione) {
    if (!ctx?.stato || ctx.o == null || window.GD_SITO?.libera?.()) return false;
    const disponibili = [...azioniMappa.values()].filter((x) => x.quando(ctx));
    if (!disponibili.length) return false;
    const diretta = azioneId && disponibili.find((a) => a.id === azioneId);
    if (diretta && !diretta.bersagli) { confermaContesto(ctx, diretta, []); return true; }
    if (!box) crea();
    corpo.dataset.passo = "contesto";
    const dettagli = dettagliMappa.get(ctx);
    if (dettagli) delete dettagli.scelti;
    const h = el("div", "aghead");
    h.append(el("h2", null, G.name(ctx.o)), moneta(punti()));
    const figli = destinazione ? [] : [h];
    for (const gruppo of Object.keys(gruppiMappa)) {
      const scelte = disponibili.filter((x) => x.gruppo === gruppo);
      if (!scelte.length) continue;
      figli.push(el("h3", "aggr bene", gruppiMappa[gruppo]));
      const griglia = el("div", "aggrid");
      for (const azione of scelte) {
        const b = el("button", "agcard " + natura(azione.id));
        b.type = "button";
        b.dataset.azione = azione.id;
        b.append(etichetta(azione.id), el("b", null, azione.titolo(ctx)), el("small", null, azione.anteprima(ctx).effetto), el("small", "agcosto", importoLive(azione.costo(ctx))));
        b.onclick = () => {
          ritornoFocus = b;
          if (azione.bersagli) selezionaContesto(ctx, azione);
          else confermaContesto(ctx, azione, []);
        };
        griglia.append(b);
      }
      figli.push(griglia);
    }
    if (destinazione) {
      if (INTV.PIANO) {
        const b = el("button", "agcard agpiano"); b.type = "button";
        b.append(el("b", null, L("Piano coordinato", "Coordinated plan")), el("small", null, L("Combina da 2 a 4 azioni e scegli la tua quota.", "Combine 2 to 4 actions and choose your share.")), el("small", "agcosto", L("Costo secondo le azioni", "Cost depends on actions")));
        b.onclick = () => { ritornoFocus = b; pianoScegli(capOf(ctx.o), ctx.o); };
        figli.push(b);
      }
      destinazione.replaceChildren(...figli);
      return true;
    }
    const scheda = el("button", "agmb", L("Scheda del paese", "Country details"));
    scheda.type = "button";
    scheda.onclick = () => { chiudi(); window.GD_SITO?.openScheda(ctx.o); };
    corpo.replaceChildren(...figli, scheda);
    box.classList.remove("hidden");
    corpo.querySelector("button")?.focus();
    return true;
  }

  function selezionaContesto(ctx, azione, iniziali = []) {
    const sito = window.GD_SITO;
    if (!sito?.mira) return;
    const scelti = iniziali.slice(), multipli = !!azione.bersagli.multipli;
    const max = multipli ? Math.max(1, Number(azione.bersagli.max) || 1) : 1;
    if (!bar) { bar = el("div", "agmira hidden"); bar.setAttribute("role", "status"); document.body.append(bar); }
    const titolo = el("strong", null, azione.titolo(ctx));
    const testo = el("span", "agmt", multipli ? L("Tocca i paesi da invitare", "Tap the countries to invite") : L("Tocca l’altro paese", "Tap the other country"));
    const elenco = el("span", "agmbs");
    const avanti = el("button", "agmb", L("Continua", "Continue"));
    const annulla = el("button", "agmb", L("Annulla", "Cancel"));
    avanti.type = annulla.type = "button";
    const aggiorna = () => {
      elenco.replaceChildren(...scelti.map((id) => {
        const b = el("button", "agmb", G.name(id) + " ×");
        b.type = "button";
        b.setAttribute("aria-label", L("Rimuovi ", "Remove ") + G.name(id));
        b.onclick = () => { scelti.splice(scelti.indexOf(id), 1); aggiorna(); };
        return b;
      }));
      avanti.disabled = !scelti.length;
    };
    const termina = () => { miraFine(); confermaContesto(ctx, azione, scelti); };
    avanti.onclick = termina;
    annulla.onclick = () => { miraFine(); if (dettagliMappa.get(ctx)?.scheda) tornaPaese(ctx); else apriContesto(ctx); };
    bar.replaceChildren(titolo, testo, elenco, avanti, annulla);
    aggiorna();
    bar.classList.remove("hidden");
    chiudi();
    sito.closeScheda?.();
    sito.mira((id) => {
      const o = id && G.state.owner[id];
      if (o == null || o === ctx.o) { testo.textContent = L("Scegli un paese diverso", "Choose a different country"); return; }
      if (!multipli) { scelti.splice(0, scelti.length, o); termina(); return; }
      const i = scelti.indexOf(o);
      if (i >= 0) scelti.splice(i, 1);
      else if (scelti.length < max) scelti.push(o);
      else { testo.textContent = L(`Massimo ${max} paesi`, `Up to ${max} countries`); return; }
      aggiorna();
    });
  }

  function confermaContesto(ctx, azione, scelti) {
    if (!box) crea();
    corpo.dataset.passo = "contesto-conferma";
    let dettagli = dettagliMappa.get(ctx);
    if (!dettagli) { dettagli = {}; dettagliMappa.set(ctx, dettagli); }
    dettagli.scelti = scelti.slice();
    const { coinvolti, effetto, bandiera } = azione.anteprima(ctx);
    const paesi = [...new Set([...(coinvolti || []), ...scelti])].filter((o) => o != null);
    const costoAzione = azione.costo(ctx), titolo = azione.titolo(ctx);
    const h = el("div", "aghead");
    h.append(el("h2", null, titolo), etichetta(azione.id), moneta(costoAzione));
    const messaggio = el("p", "agmsg");
    messaggio.setAttribute("role", "status");
    const ok = el("button", "agok", L("Conferma", "Confirm") + " · " + importoLive(costoAzione));
    const annulla = el("button", "agmb", L("Annulla", "Cancel"));
    ok.type = annulla.type = "button";
    annulla.onclick = () => { if (dettagli.scheda) tornaPaese(ctx); else chiudi(); };
    const modifica = el("button", "agmb", L("Cambia paesi", "Change countries"));
    modifica.type = "button"; modifica.hidden = !azione.bersagli;
    modifica.onclick = () => selezionaContesto(ctx, azione, scelti);
    let invio = false;
    const invia = async () => {
      if (invio) return;
      if (punti() < costoAzione) { messaggio.textContent = L("Punti insufficienti", "Not enough points"); return; }
      invio = true; ok.disabled = annulla.disabled = modifica.disabled = true;
      messaggio.textContent = L("Invio in corso", "Sending");
      try {
        const esito = await azione.conferma(ctx, scelti.slice());
        const stato = {
          inviata: L("Azione inviata", "Action sent"),
          "in attesa": L("In attesa", "Pending"),
          accettato: L("Azione accettata", "Action accepted"),
        }[esito?.stato];
        if (!stato || esito?.ok === false) throw new Error(esito?.errore || L("Azione non riuscita", "Action failed"));
        messaggio.textContent = esito.dettaglio || stato;
        const fine = el("button", "agok", L("Torna al globo", "Back to the globe"));
        fine.type = "button"; fine.onclick = chiudi;
        ok.replaceWith(fine); annulla.remove(); modifica.remove(); fine.focus();
        U()?.load(); window.GD_ADESSO?.aggiorna();
      } catch (errore) {
        messaggio.textContent = traduci(errore.message) || L("Azione non riuscita", "Action failed");
        invio = false; ok.disabled = annulla.disabled = modifica.disabled = false;
      }
    };
    ok.onclick = () => {
      const u = U();
      if (!u || u.stato === "disservizio") { messaggio.textContent = L("Interventi temporaneamente sospesi", "Interventions temporarily unavailable"); return; }
      if (u.pronto()) invia();
      else u.richiedi(invia);
    };
    const dettagliAnteprima = [el("p", "agsub", paesi.map((o) => G.name(o)).join(" · ")), el("p", "agsub", effetto)];
    if (usaScudo(azione.id)) {
      const scudo = el("p", "agmsg");
      avvisoScudo(scudo, scelti[0]);
      dettagliAnteprima.push(scudo);
      if (window.GD_ADESSO) {
        ok.disabled = true;
        window.GD_ADESSO.aggiornaLanciRapidi().finally(() => { avvisoScudo(scudo, scelti[0]); ok.disabled = false; });
      }
    }
    if (bandiera) {
      dettagliAnteprima.push(window.GD.flagView(bandiera, "flag union-flag",
        L("Anteprima bandiera comune", "Common flag preview")));
    }
    corpo.replaceChildren(h, ...dettagliAnteprima, messaggio, annulla, modifica, ok);
    box.classList.remove("hidden");
    annulla.focus();
  }


  // Costi del contratto server/proposte.js. Usa il modulo condiviso quando presente.
  const tariffeProposte = { coalizione: [60, 15, 6], patto: [40, 10, 6], unione: [150, 30, 5] };
  const nomiProposte = {
    coalizione: L("Proponi coalizione", "Propose coalition"),
    patto: L("Proponi patto difensivo", "Propose defence pact"),
    unione: L("Proponi unione", "Propose union"),
  };
  function datiProposta(ctx) {
    let dati = dettagliMappa.get(ctx);
    if (!dati) { dati = {}; dettagliMappa.set(ctx, dati); }
    return dati;
  }

  for (const [tipo, [base, perPaese, max]] of Object.entries(tariffeProposte)) {
    const unione = tipo === "unione";
    registra({
      id: "proposta-" + tipo, gruppo: "diplomazia",
      quando: (c) => !c.volo && !sullaRotta(c) && (!unione || G.allies(c.o).length >= 2),
      titolo: () => nomiProposte[tipo],
      costo(c) {
        const n = Math.max(unione ? 2 : 1, datiProposta(c).scelti?.length || 0);
        return window.GD_PROPOSTE?.costo?.(tipo, n) ?? base + perPaese * n;
      },
      anteprima(c) {
        const scelti = datiProposta(c).scelti || [];
        if (unione && scelti.length) {
          const p = G.POT?.idoneaUnione?.([c.o, ...scelti]);
          return { coinvolti: [c.o, ...scelti], effetto: p?.ok ? p.nome + " · " + p.territori.length + L(" territori", " territories") :
            p?.motivo ? (traduci(p.motivo)) : L("I governi valuteranno la fusione", "The governments will consider merging"), bandiera: p?.bandiera };
        }
        return { coinvolti: [c.o], effetto: tipo === "coalizione" ?
          L("Gli inviti partono insieme. Le risposte dei singoli governi compaiono in Adesso.", "All invitations go out together. Responses from each government appear in Now.") :
          L("Se accettano, i governi si difendono a vicenda quando un membro viene attaccato.", "If they agree, the governments defend one another when a member is attacked.") };
      },
      bersagli: { multipli: true, max },
      async conferma(ctx, scelti) {
        if (unione) {
          const p = G.POT?.idoneaUnione?.([ctx.o, ...scelti]);
          if (p && !p.ok) throw new Error(traduci(p.motivo));
        }
        const dati = datiProposta(ctx), u = U(), da = capOf(ctx.o);
        const invitati = scelti.map((o) => capOf(o));
        if (!da || invitati.some((i) => !i)) throw new Error(L("Un paese non è più disponibile", "A country is no longer available"));
        const chiavi = (dati.chiaviProposte ||= new Map()), k = [tipo, da, ...invitati.slice().sort()].join("|");
        if (!chiavi.has(k)) chiavi.set(k, crypto.randomUUID());
        const res = await u.api("proposta", { id: u.id, chiave: chiavi.get(k), tipo, da, invitati });
        if (!res?.ok) throw new Error(res?.errore || L("Proposta non inviata", "Proposal not sent"));
        return { ...res, stato: res.proposta?.stato === "partita" ? "accettato" : "inviata" };
      },
    });
  }

  function nellaScheda(o, id, destinazione) {
    const stato = G.state;
    if (!stato || !G.ownedBy(o).length) { destinazione.replaceChildren(); return; }
    const crisi = (stato.crisi || []).find((x) => x.a === o || x.b === o);
    const d = crisi ? (crisi.a === o ? crisi.b : crisi.a) : undefined;
    const ctx = { o, d, stato };
    dettagliMappa.set(ctx, { id: stato.owner[id] === o ? id : G.capital(o), crisi, scheda: true });
    if (window.GD_SITO?.liveQuindici?.()) { destinazione.replaceChildren(pulsantiLive(ctx)); return; }
    if (!apriContesto(ctx, null, destinazione)) destinazione.replaceChildren(el("p", "muted", L("Nessuna azione disponibile.", "No actions available.")));
  }
  window.AM_AZIONI = Object.assign(window.AM_AZIONI || {}, { registra, apri: apriContesto, nellaScheda });

  window.addEventListener("alea:tocco-globo", (event) => {
    if (!window.GD_SITO?.diretta?.() || window.GD_SITO?.libera?.()) return;
    const { id, fronte: f, volo, rotta } = event.detail, stato = G.state;
    if (id && !volo && (!rotta || window.GD_SITO.direttaClassica())) return;
    const o = stato?.owner[volo?.a || id || rotta?.a];
    if (o == null) return;
    const fronte = f && (stato.owner[f.a] === o || stato.owner[f.d] === o) ? f : undefined;
    const crisi = (stato.crisi || []).find((x) => x.a === o || x.b === o);
    const d = fronte ? stato.owner[stato.owner[fronte.a] === o ? fronte.d : fronte.a] :
      crisi ? (crisi.a === o ? crisi.b : crisi.a) : undefined;
    const ctx = { o, d, fronte, volo: volo || undefined, stato };
    dettagliMappa.set(ctx, { id, rotta, crisi });
    if (apriContesto(ctx)) event.preventDefault();
  });

  // Adatta i contratti esistenti al registro senza duplicare il flusso di conferma.
  function registraTipo(k, gruppo, quando, titolo) {
    const T = INTV.ATTACCHI[k] || INTV.TIPI[k];
    if (!T) return;
    registra({
      id: k, gruppo, quando,
      titolo: titolo || (() => NOME[k] || k),
      costo: () => T.costo,
      anteprima: (ctx) => {
        const dettagli = dettagliMappa.get(ctx), r = dettagli?.rotta;
        const q = r && ROTTA(k) ? [ctx.stato.owner[r.a], ctx.stato.owner[r.b]] : [ctx.o, T.due && k !== "alleanza" ? ctx.d : null].filter((o) => o != null);
        const bersaglio = dettagli?.scelti?.[0];
        let effetto = desc(k);
        if (T.ostilita && bersaglio != null) {
          const prima = G.ostilitaTra(ctx.o, bersaglio);
          const colpito = Math.min(100, prima + T.ostilita.colpito), intercettato = Math.min(100, prima + T.ostilita.intercettato);
          effetto += L(` Ostilità registrata ${prima}% → ${colpito}% all’impatto o ${intercettato}% dopo l’intercetto.`,
            ` Recorded hostility ${prima}% → ${colpito}% on impact or ${intercettato}% if intercepted.`);
        }
        return { coinvolti: q, effetto };
      },
      bersagli: DA(k) || (T.due && k === "alleanza") ? { multipli: false, max: 1 } : undefined,
      async conferma(ctx, scelti) {
        const v = dettagliMappa.get(ctx), u = U();
        const a = capOf(ctx.o), secondo = scelti[0] ?? ctx.d, b = secondo == null ? null : capOf(secondo);
        const payload = { id: u.id, tipo: k, a: k === "crisi" ? a : v?.id || a };
        if (ATT(k)) { payload.da = T.ostilita ? a : v?.id || a; payload.a = b; }
        else if (ROTTA(k)) payload.a = String(v.rotta.id);
        else if (T.due) payload.b = b;
        if (!payload.a || (ATT(k) && !payload.da) || (T.due && !payload.b))
          throw new Error(L("Bersaglio non più disponibile", "Target unavailable"));
        if (azioneRapida(k)) {
          const r = await u.api(k === "scudo" ? "lanci/scudo" : "lanci", k === "scudo" ? { id: u.id, o: ctx.o } : payload);
          if (!r?.ok || r.stato === "rifiutato") {
            if (r?.stato === "rifiutato") { U().load(); window.GD_ADESSO?.aggiornaLanciRapidi(); }
            throw new Error(r?.stato === "rifiutato" ? rifiutoLancio() : r?.errore || L("Azione non riuscita", "Action failed"));
          }
          window.GD_ADESSO?.aggiornaLanciRapidi();
          return { ...r, stato: "accettato", dettaglio: testoLancioRapido(r) };
        }
        const res = await u.api(ATT(k) ? "attacco" : "intervento", payload);
        if (!res?.ok) throw new Error(res?.errore || L("Azione non riuscita", "Action failed"));
        return { ...res, stato: res.stato || "in attesa", dettaglio: L(`In coda. Elaborazione ${prossimoAggiornamento()}.`, `Queued. Processing ${prossimoAggiornamento()}.`) };
      },
    });
  }

  const sullaRotta = (c) => !!dettagliMappa.get(c)?.rotta;
  const sulPaese = (c) => !sullaRotta(c) && !c.volo;
  registraTipo("sostegno", "fronte", (c) => !!c.fronte || sulPaese(c), (c) =>
    !c.fronte ? NOME.sostegno : c.stato.owner[c.fronte.d] === c.o ? L("Rinforza la difesa", "Reinforce the defence") : L("Sostieni l’offensiva", "Back the offensive"));
  registraTipo("tregua", "fronte", (c) => !!c.fronte && G.atWar(c.o, c.d));
  registraTipo("mediazione", "crisi", (c) => !c.fronte && !!dettagliMappa.get(c)?.crisi);
  registraTipo("incidente", "crisi", (c) => !c.fronte && !!dettagliMappa.get(c)?.crisi, () => L("Spingi verso la guerra", "Push towards war"));
  registraTipo("alleanza", "diplomazia", sulPaese);
  registraTipo("crisi", "paese", sulPaese);
  registraTipo("opposizione", "paese", sulPaese);
  registraTipo("ricostruzione", "paese", sulPaese);
  registraTipo("sabotaggio", "rotta", (c) => sullaRotta(c) && G.routeLive(dettagliMappa.get(c).rotta));
  registraTipo("denuncia", "rotta", (c) => dettagliMappa.get(c)?.rotta?.k === "nero");
  for (const k of ["missile", "nucleare", "scudo"]) registraTipo(k, "missili", sulPaese);

  for (const [lato, titolo] of [["dif", L("Rinforza la difesa", "Reinforce defence")], ["att", L("Rinforza il lancio", "Reinforce launch")]]) {
    registra({
      id: "rinforzo-" + lato, gruppo: "missili",
      quando: (c) => c.volo?.n != null,
      titolo: () => titolo, costo: () => 10,
      anteprima: (c) => ({
        coinvolti: [c.o, c.d].filter(Boolean),
        effetto: lato === "dif" ? L("Aumenta la possibilità di intercettare il lancio", "Increases the chance to intercept") :
          L("Aumenta la possibilità che il lancio raggiunga il bersaglio", "Increases the chance to reach the target"),
      }),
      async conferma(c) {
        const u = U(), via = c.volo.rapido ? (lato === "dif" ? "lanci/difendi" : "lanci/rinforza") : "rinforzo";
        const res = await u.api(via, { id: u.id, n: c.volo.n, lato, punti: 10 });
        if (!res?.ok) throw new Error(res?.errore || L("Rinforzo non riuscito", "Reinforcement failed"));
        return { ...res, stato: "accettato" };
      },
    });
  }

})();
