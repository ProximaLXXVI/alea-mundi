// Guida della diretta. La versione 2 si apre anche per chi ha già completato la guida precedente.
(function () {
  "use strict";
  const VERSIONE = "2", CHIAVE = "alea.guida";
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
      titolo: L("Una battaglia ogni 30 secondi", "A battle every 30 seconds"),
      testo: L("I dadi si tirano da soli. Il fronte avanza e, se sfonda, passa un territorio. Anche chi difende può conquistare terreno.",
        "Dice roll automatically. A breakthrough changes who controls a territory. Defenders can gain ground too."),
    },
    {
      mira: ["#frontiLive .opzioni", "#frontiLive", "#fight"],
      titolo: L("Scegli il prossimo fronte", "Choose the next front"),
      testo: L("Mentre girano i dadi, scegli uno dei due fronti proposti. Se siete in più, decide il voto.",
        "While the dice roll, pick one of the two proposed fronts. With multiple viewers, the vote decides."),
    },
    {
      titolo: L("Tocca un paese per agire", "Tap a country to act"),
      testo: L("Con punti gratuiti puoi sostenere un fronte, aprire crisi e guerre, proporre coalizioni con più paesi, lanciare missili e costruire scudi.",
        "Use free points to support a front, start crises and wars, propose coalitions with several countries, launch missiles or build shields."),
    },
    {
      mira: ["#corsa", "#epMeta"],
      titolo: L("Corsa alla vittoria", "Race to victory"),
      testo: L("In alto vedi chi si avvicina alla vittoria. Tocca «Fermalo» per vedere dove intervenire sul globo.",
        "Check the top of the screen for whoever is closest to victory. Tap “Stop it” to see where to intervene."),
    },
  ];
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
    osserva.disconnect();
    cancelAnimationFrame(frame);
    frame = null;
    removeEventListener("resize", programma);
    removeEventListener("keydown", esci);
    try { localStorage.setItem(CHIAVE, VERSIONE); } catch (e) { /* memoria non disponibile */ }
  }

  function esci(e) {
    if (e.key === "Escape" && card && !menuAperto()) chiudi();
  }

  function inquadra() {
    const G = window.GD?.game, globo = window.GD_GLOBO;
    if (!G?.state || !globo?.on || menuAperto()) return;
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

    const W = innerWidth, H = innerHeight, pad = 8;
    const bersaglio = (PASSI[passo].mira || []).map(visibile).find(Boolean);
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
    const p = PASSI[passo], bottoni = el("div", "gbt");
    const salta = el("button", "gsalta", L("Salta", "Skip"));
    const avanti = el("button", "gok", passo < PASSI.length - 1 ? L("Avanti", "Next") : L("Inizia", "Start"));
    salta.type = avanti.type = "button";
    salta.onclick = chiudi;
    avanti.onclick = () => { if (++passo === PASSI.length) chiudi(); else mostra(); };
    bottoni.append(salta, avanti);
    card.replaceChildren(el("small", null, `${passo + 1} / ${PASSI.length}`), el("h3", null, p.titolo), el("p", null, p.testo), bottoni);
    inquadra();
    posiziona();
    if (!card.hidden) avanti.focus({ preventScroll: true });
  }

  function avvia() {
    if (card || menuAperto()) return false;
    clearInterval(timer);
    passo = 0;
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

  let visto = false;
  try { visto = localStorage.getItem(CHIAVE) === VERSIONE; } catch (e) { /* memoria non disponibile */ }
  if (!visto) {
    timer = setInterval(() => {
      if (!window.GD_SITO?.diretta?.() || window.GD_SITO.libera() || !window.GD_GLOBO?.on) return;
      if (!document.getElementById("intro")?.classList.contains("hidden") || document.querySelector(".overlay:not(.hidden), dialog[open]")) return;
      avvia();
    }, 800);
  }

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
