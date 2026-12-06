// Guida della diretta. La versione 2 si apre anche per chi ha già completato la guida precedente.
(function () {
  "use strict";
  const CHIAVE = "alea.guida";
  const live15 = () => !!window.GD_SITO?.liveQuindici?.();
  const versione = () => live15() ? "5" : "3";
  let lingua;
  try { lingua = localStorage.getItem("alea.lang"); } catch (e) { /* memoria non disponibile */ }
  const inglese = lingua === "en" || (lingua !== "it" && !/^it\b/i.test(navigator.language || ""));
  const L = (it, en) => inglese ? en : it;
  const el = (t, c, testo) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    if (testo) e.textContent = testo;
    return e;
  };
  const PASSI = [
    {
      titolo: L("Il mondo va avanti", "The world keeps moving"),
      testo: L("Politica ed economia continuano a cambiare. Ci sono scoperte e carestie, anche quando sei via.",
        "Politics and the economy keep changing. Discoveries and famines happen even while you’re away."),
    },
    {
      mira: ["#fight .tally", "#fight"],
      titolo: L("Una battaglia al minuto", "One battle per minute"),
      testo: L("Vengono sorteggiati un attaccante e un vicino. Tre dadi a testa. Chi vince prende il territorio in gioco.",
        "An attacker and a neighbour are drawn at random. Three dice each. The winner takes the territory at stake."),
    },
    {
      mira: ["#fight"],
      titolo: L("Anche chi difende conquista", "Defenders can conquer too"),
      testo: L("Se vince il difensore, prende il territorio da cui è partito l’attacco.", "When the defender wins, they take the territory the attack came from."),
    },
    {
      titolo: L("Tocca un paese per agire", "Tap a country to act"),
      testo: L("Con punti gratuiti puoi sostenere un fronte, aprire crisi e guerre, proporre coalizioni con più paesi, lanciare missili e costruire scudi.",
        "Use free points to support a front, start crises and wars, propose coalitions with several countries, launch missiles or build shields."),
    },
    {
      titolo: L("Panoramica e azioni", "Overview and actions"),
      testo: L("Tocca un territorio per aprire la scheda. In Azioni vedi costi ed effetti, in Panoramica trovi i dati del paese.",
        "Tap a territory to open its panel. Actions shows costs and effects. Overview shows the country’s stats."),
    },
  ];
  const passiLive15 = [
    PASSI[0],
    { ...PASSI[1], titolo: L("Una battaglia ogni 3 minuti e mezzo", "One battle every 3 and a half minutes") },
    { ...PASSI[2], testo: L("Tocca la potenza che vuoi sostenere o dalla cui scheda vuoi cambiare la probabilità di un fronte.",
      "Tap a power to back it or change the odds of a future front from its panel.") },
    PASSI[4],
    { mira: [".mercato-live"], titolo: L("Puntate facoltative", "Optional bets"),
      testo: L("Dopo i sostegni si fissano le quote. Hai un minuto e mezzo per puntare sulla potenza che secondo te vincerà. Il pareggio non esiste: a punti uguali si rilanciano i dadi.",
        "Odds are locked after the support window. You have a minute and a half to bet on the power you think will win. There are no draws: on equal points the dice are rolled again.") },
    { titolo: L("Le tue monete", "Your coins"),
      testo: L("Le monete del Live servono anche per giocare le carte in Singleplayer e Multiplayer. Guadagni monete anche giocando i turni.",
        "Live coins also pay for cards in Singleplayer and Multiplayer. You can earn coins by playing turns too.") },
  ];
  // Tutorial nuovo (Andrea 04/12): simulazione sul mondo 2026, visuale ferma, testi a prova di bambino.
  // Durante la guida il mondo vero resta da parte (G.state salvato) e torna com'era alla chiusura.
  let sim = null;
  const SIM = {
    entra() {
      const G = window.GD?.game, M = window.GD?.map;
      if (!G || sim) return;
      sim = { stato: G.state };
      document.body.classList.add("guida-sim");
      M.setFight?.(null);
      G.state = null; G.newGame("storia"); G.buildAdj(); M.rebuild();
      sim.f = G.pickFight({ a: "ITA", d: "FRA" });
      sim.box = el("section", "gsfida"); sim.box.hidden = true; document.body.append(sim.box);
    },
    esci() {
      const G = window.GD?.game, M = window.GD?.map;
      if (!sim) return;
      sim.box.remove();
      M.setAnnuncio(null); G.state = sim.stato; G.buildAdj(); M.rebuild(); sim = null;
      document.body.classList.remove("guida-sim");
    },
    // box della sfida (Andrea 04/12): piccolo, in basso al centro; da qui Sostieni e Punta, qui i dadi
    sfida(p) {
      const f = sim?.f, G = window.GD.game;
      window.GD.map.setAnnuncio(p.sfida && f ? { a: f.ao, d: f.do } : null);
      sim.box.hidden = !p.sfida;
      if (!p.sfida || !f) return;
      const lato = (o, cl, quota) => {
        const c = el("div", "glato " + cl), nome = el("div", "gnome"), img = el("img");
        img.src = G.flagSrc(o); img.alt = ""; nome.append(img, el("strong", null, G.name(o)));
        const az = el("div", "gaz");
        az.append(el("button", "gsost" + (p.luce === "sost" ? " gluce" : ""), L("Sostieni", "Support")),
          el("button", "gpunta" + (p.luce === "punta" ? " gluce" : ""), L("Punta ×", "Bet ×") + quota));
        c.append(nome, az); return c;
      };
      sim.box.replaceChildren(lato(f.ao, "rosso", "1,8"), el("div", "gvs", "VS"), lato(f.do, "blu", "2,1"));
    },
    async dadi() {
      const G = window.GD.game, f = sim?.f; if (!f) return;
      let r, n = 0; do r = G.roll(f); while (r.winner !== "a" && ++n < 50);
      const vs = sim.box.querySelector(".gvs"); vs.replaceChildren(); vs.classList.add("gdadi");
      for (let i = 0; i < 3; i++) {
        await new Promise((ok) => setTimeout(ok, 600)); if (!sim || passi[passo] !== PASSI_NUOVI[4]) return;
        const c = el("span", "gcoppia"); c.append(el("b", "r", String(r.A[i])), el("b", "b", String(r.D[i]))); vs.append(c);
      }
      await new Promise((ok) => setTimeout(ok, 700)); if (!sim || passi[passo] !== PASSI_NUOVI[4]) return;
      G.apply(f, r); window.GD.map.setAnnuncio(null); window.GD.map.rebuild();
      sim.box.append(el("div", "gvince", L("Vince l'Italia: il territorio è suo!", "Italy wins: the territory is hers!")));
    },
  };
  const PASSI_NUOVI = [
    { titolo: L("Questo è il mondo nel 2026", "This is the world in 2026"),
      testo: L(["Ogni bandiera è una nazione.", "Col tempo le nazioni diventano imperi.", "Trascina il globo per girarlo."],
        ["Each flag is a nation.", "Over time nations become empires.", "Drag the globe to spin it."]), verso: ["ITA"], z: 1 },
    { titolo: L("Ogni 3 minuti e mezzo, una sfida", "Every 3 and a half minutes, a battle"),
      testo: L(["Due nazioni vicine si sfidano.", "Rossa attacca, blu difende."], ["Two neighbouring nations fight.", "Red attacks, blue defends."]),
      verso: ["ITA", "FRA"], z: 2.3, sfida: true },
    { titolo: L("Aiuta chi vuoi", "Help who you like"),
      testo: L(["Tocca Sostieni e dai monete.", "Più monete, più forza."], ["Tap Support and give coins.", "More coins, more strength."]),
      verso: ["ITA", "FRA"], z: 2.3, sfida: true, luce: "sost" },
    { titolo: L("Indovina chi vince", "Guess who wins"),
      testo: L(["Tocca Punta e scommetti.", "Se indovini, vinci più monete."], ["Tap Bet and place your coins.", "Guess right and win more."]),
      verso: ["ITA", "FRA"], z: 2.3, sfida: true, luce: "punta" },
    { titolo: L("Vince chi tira meglio", "Best roll wins"),
      testo: L(["Tre dadi contro tre.", "Chi vince prende il territorio."], ["Three dice against three.", "The winner takes the territory."]),
      verso: ["ITA", "FRA"], z: 2.3, sfida: true, dadi: true },
    { titolo: L("Cambia il mondo", "Change the world"),
      testo: L(["Tocca una nazione per aiutarla.", "Le tue monete sono qui in alto."], ["Tap a nation to help it.", "Your coins are up here."]),
      verso: ["ITA"], z: 1.6, mira: "#bMe" },
  ];
  const nuovo = () => passi === PASSI_NUOVI;
  let passi = PASSI;
  let passo = 0, buco, card, osserva, frame, timer;
  const visibile = (selettore) => {
    const e = document.querySelector(selettore);
    if (!e || e.closest("[hidden], .hidden")) return null;
    const r = e.getBoundingClientRect();
    return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== "hidden" ? r : null;
  };
  const menuAperto = () => !!document.querySelector(".overlay:not(.hidden), dialog[open], #side.open, #scheda:not(.hidden), .agmira:not(.hidden), #livelliMappa:not([hidden]):not(.hidden), .tgov:not(.hidden)");

  function chiudi() {
    if (!card) return;
    buco.remove(); card.remove(); buco = card = null;
    SIM.esci();
    osserva.disconnect();
    cancelAnimationFrame(frame);
    frame = null;
    removeEventListener("resize", programma);
    removeEventListener("keydown", esci);
    try { localStorage.setItem(CHIAVE, versione()); } catch (e) { /* memoria non disponibile */ }
  }

  function esci(e) {
    if (e.key === "Escape" && card && !menuAperto()) chiudi();
  }

  function inquadra() {
    const G = window.GD?.game, globo = window.GD_GLOBO;
    if (!G?.state || !globo?.on || menuAperto()) return;
    if (nuovo()) { const p = passi[passo]; globo.verso(p.verso, 700, p.z); return; }
    const proprietari = G.state.owner;
    const paese = proprietari.ITA != null ? "ITA" : Object.keys(proprietari).find((id) => window.GD_CENTRI?.[id]);
    const alFronte = (passo === 1 || passo === 2) && window.GD.map?.fightOwners?.();
    const corsa = passo === 4 && document.getElementById("corsa")?._c;
    const prossimo = passo === 2 && window.GD_SITO?.lampo?.()?.dati?.prossimi?.[0];
    const ids = prossimo?.a && prossimo?.d ? [prossimo.a, prossimo.d] :
      alFronte ? alFronte.filter((o) => o != null).map((o) => G.capital(o)).filter(Boolean) :
      corsa?.dove?.length ? corsa.dove : [paese].filter(Boolean);
    globo.verso(ids, 550, passo === 0 ? 1 : passo === 3 ? 2.3 : undefined);
  }

  function posiziona() {
    if (!card) return;
    const nascosta = menuAperto();
    if (card.hidden !== nascosta) card.hidden = buco.hidden = nascosta;
    if (nascosta) return;
    if (nuovo()) {
      // riquadro piccolo in alto a sinistra, niente velo: il globo resta tutto visibile; contorno solo sulle monete
      const W0 = innerWidth, l = Math.min(330, W0 - 24), m = passi[passo].mira && visibile(passi[passo].mira);
      buco.hidden = !m;
      if (m) Object.assign(buco.style, { left: m.left - 6 + "px", top: m.top - 6 + "px", width: m.width + 12 + "px", height: m.height + 12 + "px", borderRadius: "16px", boxShadow: "none" });
      Object.assign(card.style, { boxSizing: "border-box", width: l + "px", left: (W0 < 760 ? (W0 - l) / 2 : 16) + "px", top: (W0 < 760 ? 118 : 96) + "px" });
      return;
    }

    const W = innerWidth, H = innerHeight, pad = 8;
    const bersaglio = (passi[passo].mira || []).map(visibile).find(Boolean);
    const d = Math.min(W, H) * (passo === 3 ? 0.35 : 0.72);
    const r = bersaglio || { left: (W - d) / 2, top: (H - d) / 2, width: d, height: d };
    const x = Math.max(2, r.left - pad), y = Math.max(2, r.top - pad);
    Object.assign(buco.style, {
      left: x + "px", top: y + "px", width: Math.min(W - x - 2, r.left + r.width + pad - x) + "px",
      height: Math.min(H - y - 2, r.top + r.height + pad - y) + "px", borderRadius: bersaglio ? "16px" : "50%",
    });
    const larghezza = Math.min(360, W - 24);
    card.style.boxSizing = "border-box";
    card.style.width = larghezza + "px";
    const h = card.offsetHeight, sotto = r.top + r.height + 12, sopra = r.top - h - 12;
    const top = sotto + h <= H - 10 ? sotto : sopra >= 10 ? sopra : bersaglio && r.top > H / 2 ? 10 : H - h - 10;
    card.style.top = Math.max(8, top) + "px";
    card.style.left = Math.max(12, Math.min(W - larghezza - 12, r.left + r.width / 2 - larghezza / 2)) + "px";
  }

  function programma() {
    if (frame != null) return;
    frame = requestAnimationFrame(() => { frame = null; posiziona(); });
  }

  function mostra() {
    const p = passi[passo], bottoni = el("div", "gbt");
    const salta = el("button", "gsalta", L("Salta", "Skip"));
    const avanti = el("button", "gok", passo < passi.length - 1 ? L("Avanti", "Next") : L("Inizia", "Start"));
    salta.type = avanti.type = "button";
    salta.onclick = chiudi;
    avanti.onclick = () => { if (++passo === passi.length) chiudi(); else mostra(); };
    bottoni.append(salta, avanti);
    // testo nuovo: una frase per riga (Andrea 04/12: niente a capo a caso)
    const testo = el("p", Array.isArray(p.testo) ? "grighe" : null);
    if (Array.isArray(p.testo)) for (const riga of p.testo) testo.append(el("span", null, riga)); else testo.textContent = p.testo;
    card.replaceChildren(el("small", null, `${passo + 1} / ${passi.length}`), el("h3", null, p.titolo), testo, bottoni);
    if (nuovo()) {
      if (passo > 0) { const indietro = el("button", "gsalta", L("Indietro", "Back")); indietro.type = "button"; indietro.onclick = () => { passo--; mostra(); }; salta.replaceWith(indietro); }
      SIM.sfida(p);
      if (p.dadi) SIM.dadi();
    }
    inquadra();
    posiziona();
    if (!card.hidden) avanti.focus({ preventScroll: true });
  }

  function avvia() {
    if (card || menuAperto()) return false;
    // prima il profilo, poi la guida (Andrea 04/12: da ospite non vedi le tue monete)
    const U = window.AM_UTENTE;
    if (live15() && U && !U.pronto()) { U.richiedi(() => setTimeout(avvia, 300)); return false; }
    clearInterval(timer);
    passi = live15() ? PASSI_NUOVI : PASSI;
    passo = 0;
    if (nuovo()) SIM.entra();
    buco = el("div", "gbuco");
    buco.setAttribute("aria-hidden", "true");
    card = el("div", "gcard");
    card.style.transition = "none";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", L("Come si gioca", "How to play"));
    document.body.append(buco, card);
    osserva = new MutationObserver((record) => {
      if (record.some(({ target }) => target instanceof Element && !target.closest(".gcard, .gbuco"))) programma();
    });
    osserva.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "open"] });
    addEventListener("resize", programma);
    addEventListener("keydown", esci);
    mostra();
    return true;
  }

  timer = setInterval(() => {
    if (!window.GD_SITO?.diretta?.() || window.GD_SITO.libera() || !window.GD_GLOBO?.on) return;
    if (!document.getElementById("intro")?.classList.contains("hidden") || document.querySelector(".overlay:not(.hidden), dialog[open]")) return;
    try { if (localStorage.getItem(CHIAVE) === versione()) { clearInterval(timer); return; } } catch (e) { /* memoria non disponibile */ }
    avvia();
  }, 800);

  const menu = document.getElementById("menuX");
  if (menu) {
    const b = el("button", null, L("Come si gioca", "How to play"));
    b.type = "button";
    if (window.GD_ICO) b.prepend(window.GD_ICO.el("libro"));
    b.onclick = () => {
      const x = document.getElementById("bMenu");
      if (x?.getAttribute("aria-expanded") === "true") x.click();
      avvia();
    };
    menu.append(b);
  }
  window.GD_GUIDA = { avvia };
})();
