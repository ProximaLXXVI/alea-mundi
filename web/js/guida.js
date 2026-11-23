// Guida al primo ingresso (Andrea 23/11, feedback di Manuel: "senza una introduzione vai un po' a caso").
// Cinque passi con l'elemento evidenziato e un cartello accanto: il mondo, il pronostico, Agisci, il tuo paese, le
// notizie. Parte una volta sola dopo la schermata iniziale (alea.guida nel browser); si rivede dal menu "Come si gioca".
(function () {
  "use strict";
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const L = (it, en) => (LANG === "en" ? en : it);
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const vis = (q) => { const e = typeof q === "string" ? document.querySelector(q) : q; if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== "hidden" ? e : null; };
  const PASSI = [
    { q: null, t: L("Un mondo sempre acceso", "A world that never sleeps"), d: L("Ogni mezz'ora gli imperi si fanno la guerra a colpi di dadi, nascono e cadono stati, arrivano cicloni e scoperte. Trascina per girare il globo, tocca un paese per aprire la sua scheda.", "Every half hour empires go to war with dice, states rise and fall, cyclones and discoveries arrive. Drag to spin the globe, tap a country to open its card.") },
    { q: "#adesso", t: L("Adesso: pronostici e azioni in volo", "Now: predictions and actions in flight"), d: L("Indovina chi guadagnerà più territori nella prossima mezz'ora: +100 punti. Qui vedi anche missili in volo, piani da finanziare e puoi accelerare il tempo.", "Guess who gains the most territory in the next half hour: +100 points. Here you also see missiles in flight, plans to fund, and you can speed up time.") },
    { q: "#bAgisci", t: L("Agisci: cambia la storia", "Act: change history"), d: L("Spendi i punti per aiutare o colpire un paese, accendere o spegnere guerre, lanciare missili. Con il piano coordinato fai più azioni insieme, anche con altri spettatori.", "Spend points to help or strike a country, start or stop wars, launch missiles. With a coordinated plan you combine actions, even with other viewers.") },
    { q: ["#bMio", "#bMenu"], t: L("Adotta un paese", "Adopt a country"), d: L("Scegli il tuo paese: guadagni punti ogni volta che il suo impero conquista e hai 3 missioni al giorno. Lo trovi in alto o nel menu.", "Pick your country: you earn points whenever its empire conquers, and get 3 missions a day. It's at the top or in the menu.") },
    { q: "#bCu", t: L("Notizie e TG", "News and TV news"), d: L("Tutto quello che è successo, anche mentre eri via, e il TG di Alea Mundi con le notizie più grosse. Buona partita!", "Everything that happened, even while you were away, and the Alea Mundi news with the big stories. Enjoy!") },
  ];
  let i = 0, buco = null, card = null;
  function chiudi() {
    if (buco) buco.remove(); if (card) card.remove(); buco = card = null;
    try { localStorage.setItem("alea.guida", "1"); } catch (e) { /* niente */ }
    removeEventListener("resize", mostra);
  }
  function mostra() {
    const p = PASSI[i];
    let e = null;
    for (const q of [].concat(p.q || [])) if ((e = vis(q))) break;
    if (p.q && !e) { if (++i >= PASSI.length) return chiudi(); return mostra(); } // elemento non visibile adesso: si salta
    const W = innerWidth, H = innerHeight;
    const d = Math.min(W, H) * (W < 760 ? 0.8 : 0.62); // il globo: un cerchio al centro
    const r = e ? e.getBoundingClientRect() : { left: (W - d) / 2, top: (H - d) / 2, width: d, height: d };
    const pad = 8;
    Object.assign(buco.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px", borderRadius: e ? "16px" : "50%" });
    card.replaceChildren();
    card.append(el("small", null, `${i + 1} / ${PASSI.length}`), el("h3", null, p.t), el("p", null, p.d));
    const bt = el("div", "gbt");
    const salta = el("button", "gsalta", L("Salta", "Skip")); salta.type = "button"; salta.onclick = chiudi;
    const ok = el("button", "gok", i < PASSI.length - 1 ? L("Avanti", "Next") : L("Inizia", "Start")); ok.type = "button";
    ok.onclick = () => { if (++i >= PASSI.length) chiudi(); else mostra(); };
    bt.append(salta, ok); card.append(bt);
    // cartello sotto o sopra l'elemento, dentro lo schermo
    const cw = Math.min(360, W - 32);
    card.style.width = cw + "px";
    const sotto = r.top + r.height + pad + 12, ch = card.offsetHeight || 200;
    const top = sotto + ch < H - 8 ? sotto : Math.max(8, r.top - pad - 12 - ch);
    card.style.top = (e ? top : Math.min(H - ch - 16, r.top + r.height * 0.62)) + "px";
    card.style.left = Math.max(16, Math.min(W - cw - 16, r.left + r.width / 2 - cw / 2)) + "px";
    ok.focus();
  }
  function avvia() {
    if (buco) return;
    i = 0;
    buco = el("div", "gbuco"); card = el("div", "gcard"); card.setAttribute("role", "dialog"); card.setAttribute("aria-label", L("Come si gioca", "How to play"));
    document.body.append(buco, card);
    addEventListener("resize", mostra);
    mostra();
  }
  // prima visita: appena si entra nel mondo (schermata iniziale chiusa, niente finestre aperte)
  let visto = false;
  try { visto = localStorage.getItem("alea.guida") === "1"; } catch (e) { /* niente */ }
  if (!visto) {
    const t = setInterval(() => {
      const intro = document.getElementById("intro"), G = window.GD && window.GD.game;
      if (!G || !G.state || !intro || !intro.classList.contains("hidden")) return;
      if (document.querySelector(".overlay:not(.hidden)")) return;
      clearInterval(t);
      setTimeout(avvia, 1500);
    }, 1000);
  }
  // "Come si gioca" nel menu
  const menu = document.getElementById("menuX");
  if (menu) {
    const b = el("button", null, L("Come si gioca", "How to play")); b.type = "button";
    if (window.GD_ICO) b.prepend(window.GD_ICO.el("libro"));
    b.onclick = () => { const x = document.getElementById("bMenu"); if (x && x.getAttribute("aria-expanded") === "true") x.click(); setTimeout(avvia, 300); };
    menu.append(b);
  }
  window.GD_GUIDA = { avvia };
})();
