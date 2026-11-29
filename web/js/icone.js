// Icone disegnate di Alea Mundi (Andrea 17/11): un solo set in linea, al posto delle emoji che cambiano aspetto
// su Windows, iPhone e Android. Griglia 24x24, tratto 1.8 arrotondato, colore = currentColor (segue il testo).
// Uso: GD_ICO.el("casa") → <svg>; GD_ICO.label(bottone, "dado", "Agisci") → icona + testo;
// in HTML: <button data-ico="dado">Agisci</button> riceve l'icona all'avvio.
// Le forme sono costanti di questo file: nessun dato esterno finisce in innerHTML.
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const f = (n) => Math.round(n * 100) / 100;
  const pt = (cx, cy, r, a) => f(cx + r * Math.cos(a)) + " " + f(cy + r * Math.sin(a));
  // forme calcolate: simbolo radioattivo, virus, esplosione, fiocco
  function radio() {
    let d = "";
    for (const c of [-150, -30, 90]) {
      const a0 = (c - 30) * Math.PI / 180, a1 = (c + 30) * Math.PI / 180;
      d += `M${pt(12, 12, 3, a0)}L${pt(12, 12, 9, a0)}A9 9 0 0 1 ${pt(12, 12, 9, a1)}L${pt(12, 12, 3, a1)}A3 3 0 0 0 ${pt(12, 12, 3, a0)}Z`;
    }
    return `<path d="${d}" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>`;
  }
  function virus() {
    let d = "";
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; d += `M${pt(12, 12, 5.5, a)}L${pt(12, 12, 8.5, a)}`; }
    let c = "";
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; c += `<circle cx="${f(12 + 9.3 * Math.cos(a))}" cy="${f(12 + 9.3 * Math.sin(a))}" r="1.3" fill="currentColor" stroke="none"/>`; }
    return `<circle cx="12" cy="12" r="5.5"/><path d="${d}"/>${c}<circle cx="10.5" cy="11" r="1" fill="currentColor" stroke="none"/><circle cx="13.5" cy="13.5" r="0.9" fill="currentColor" stroke="none"/>`;
  }
  function boom() {
    const R = [9.5, 4.6, 8.2, 4.2, 10, 4.8, 8.6, 4.3, 9.2, 4.5, 7.8, 4.4];
    let d = "";
    R.forEach((r, i) => { d += (i ? "L" : "M") + pt(12, 12, r, -Math.PI / 2 + i * TAU / R.length); });
    return `<path d="${d}Z"/><path d="M12 9.5v3M12 14.6v.01"/>`;
  }
  function neve() {
    let d = "";
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6; d += `M12 12L${pt(12, 12, 9, a)}`;
      const m = pt(12, 12, 6.6, a).split(" ").map(Number);
      d += `M${pt(m[0], m[1], 2.2, a + 2.5)}L${m[0]} ${m[1]}L${pt(m[0], m[1], 2.2, a - 2.5)}`;
    }
    return `<path d="${d}"/>`;
  }
  const P = (d) => `<path d="${d}"/>`;
  const PF = (d) => `<path d="${d}" fill="currentColor"/>`;
  const S = {
    casa: P("M3 11.5 12 4l9 7.5M5.5 9.5V20h4.5v-5.5h4V20h4.5V9.5"),
    menu: P("M4 7h16M4 12h16M4 17h16"),
    chiudi: P("M6 6l12 12M18 6 6 18"),
    stella: PF("M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"),
    dado: `<rect x="3.5" y="3.5" width="17" height="17" rx="4"/>` + [[8.3, 8.3], [15.7, 8.3], [12, 12], [8.3, 15.7], [15.7, 15.7]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.35" fill="currentColor" stroke="none"/>`).join(""),
    spade: P("M4 4l10.5 10.5M4 4h3l9.5 9.5M12 17.2l5.2-5.2M15.6 15.6l4.2 4.2M20 4 9.5 14.5M20 4h-3l-4.3 4.3M12 17.2 6.8 12M8.4 15.6l-4.2 4.2"),
    play: PF("M7 4.8v14.4L19 12z"),
    pausa: `<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>`,
    avanti: PF("M5 5v14l10-7z") + P("M18.5 5v14"),
    missile: P("M12 2.8c2.9 2.4 4 5.8 4 9.7l-1.4 3.3H9.4L8 12.5c0-3.9 1.1-7.3 4-9.7zM8 12.5l-2.8 3V18l3.6-1.5M16 12.5l2.8 3V18l-3.6-1.5M10.6 18.6 12 21.4l1.4-2.8") + `<circle cx="12" cy="9" r="1.5"/>`,
    pugno: P("M7.5 11V8.3a1.6 1.6 0 0 1 3.2 0V10M10.7 10V7a1.6 1.6 0 0 1 3.2 0v3M13.9 10V8a1.6 1.6 0 0 1 3.2 0v3.5M17.1 11.5a1.6 1.6 0 0 1 2.4 1.4v1.3A6.8 6.8 0 0 1 12.7 21h-.9a5.8 5.8 0 0 1-5.8-5.8V12.6a1.6 1.6 0 0 1 3.2 0V14"),
    fuoco: P("M12 2.8c.9 3.6 5.5 5.4 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.7 1.4-4.3 2.6-5.4.2 2 1.2 3.2 2.3 3.5C11 8.6 10.8 5.6 12 2.8z"),
    bomba: `<circle cx="10" cy="14.5" r="6.2"/>` + P("M14.5 10l2.4-2.4M16.9 7.6c.8-.9 2.2-1 3 0M20.5 2.8v1.6M22.2 4.6h-1.6M21.7 3.3l-1 1"),
    colomba: P("M3 14.5c3.2 0 5.2-1.2 7.2-4.3 1-1.6 2.1-3 4-3 2.4 0 3.2 1.8 3.2 1.8l3.1.6-3.1 1.5c0 4.1-3 7.3-8.1 7.3H7.2L3.4 20.4l1.8-3.6C4 16.2 3 15.4 3 14.5zM10.2 10.2C9.2 7.2 7.3 5.2 4.3 4.2c0 3.2 1.6 6 4.3 7.4"),
    pacco: P("M3.5 7.6 12 3.4l8.5 4.2v8.8L12 20.6l-8.5-4.2zM3.5 7.6 12 11.8l8.5-4.2M12 11.8v8.8M7.8 5.5l8.4 4.2"),
    occhio: P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z") + `<circle cx="12" cy="12" r="3"/>`,
    giornale: P("M4 5h13v14H6.2A2.2 2.2 0 0 1 4 16.8zM17 9h3v7.8a2.2 2.2 0 0 1-2.2 2.2M7 8.5h7M7 12h7M7 15.5h4.5"),
    megafono: P("M3.5 10v4h3l9 5V5l-9 5zM18.5 9a4 4 0 0 1 0 6M6.5 14l1.2 5.5h2.6L9.2 15"),
    regalo: `<rect x="3.5" y="8" width="17" height="4" rx="1"/>` + P("M5 12v8.5h14V12M12 8v12.5M12 8C10.5 4.8 7 4.2 7 6.5S10 8 12 8c2 0 5 .8 5-1.5S13.5 4.8 12 8"),
    elmo: P("M4.5 14.5a7.5 7.5 0 0 1 15 0M2.5 14.5h19l-2 2.6h-15zM7.5 17.1v1.4a2.5 2.5 0 0 0 2.5 2.5h4a2.5 2.5 0 0 0 2.5-2.5v-1.4M12 7v3"),
    stretta: `<circle cx="9" cy="12" r="5.2"/><circle cx="15" cy="12" r="5.2"/>`,
    nucleare: radio(),
    virus: virus(),
    medaglia: P("M8 2.8l4 6 4-6M5.8 2.8h4.4M13.8 2.8h4.4") + `<circle cx="12" cy="15" r="5.8"/>` + P("M12 12.2l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3z"),
    esplosione: boom(),
    ancora: `<circle cx="12" cy="5" r="2"/>` + P("M12 7v14M8 10.5h8M4.5 13.5a7.5 7.5 0 0 0 15 0M3 15l1.5-1.5L6 15M18 15l1.5-1.5L21 15"),
    scudo: P("M12 3l8 3v5.8c0 5-3.5 8.1-8 9.2-4.5-1.1-8-4.2-8-9.2V6z"),
    lente: `<circle cx="10.5" cy="10.5" r="6"/>` + P("M15 15l5.5 5.5"),
    siringa: P("M18 2.8l3.2 3.2M19.6 4.4l-3 3M16.6 7.4l-9.1 9.1-3.3.6.6-3.3 9.1-9.1zM13.4 4.2l6.4 6.4M4.8 19.2l-2 2M9.8 11.5l1.4 1.4M7.6 13.7l1.4 1.4"),
    martello: P("M4.5 19.5l9-9M12 7.5l3.4-3.4a1.4 1.4 0 0 1 2 0l2.5 2.5a1.4 1.4 0 0 1 0 2L16.5 12z") + P("M3 21h7"),
    rovina: P("M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M12 4l-1.4 5 2.6 3-2 4 .8 4"),
    germoglio: P("M12 21v-9M12 12C12 8 9 5.8 4.8 5.8c0 4 3 6.2 7.2 6.2zM12 10c0-3 2.2-5.2 6.4-5.2 0 3-2.2 5.2-6.4 5.2zM7.5 21h9"),
    forbici: `<circle cx="6" cy="6.5" r="2.6"/><circle cx="6" cy="17.5" r="2.6"/>` + P("M8.3 7.8 20 18M8.3 16.2 20 6"),
    livelli: P("m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"),
    mappa: P("M3 6.2 9 4l6 2.2L21 4v13.8L15 20l-6-2.2L3 20zM9 4v13.8M15 6.2V20"),
    persona: `<circle cx="12" cy="8" r="4"/>` + P("M4 21a8 8 0 0 1 16 0"),
    fiocco: neve(),
    matita: P("M4 20l1-4.2L16.2 4.6a2 2 0 0 1 2.9 0l.3.3a2 2 0 0 1 0 2.9L8.2 19zM14.2 6.6l3.2 3.2"),
    ok: P("M5 12.5l4.5 4.5L19 7"),
    lucchetto: `<rect x="5" y="11" width="14" height="10" rx="2"/>` + P("M8 11V8a4 4 0 0 1 8 0v3M12 15v2"),
    fulmine: PF("M13.2 2.5 4.5 13.8h6.4l-1 7.7 8.6-11.3h-6.4z"),
    paracadute: P("M3 11.5a9 9 0 0 1 18 0zM3 11.5l9 8 9-8M8.2 11.5 12 19.5l3.8-8M12 19.5v2"),
    teschio: P("M12 3a8 8 0 0 0-8 8c0 2.9 1.4 4.5 3 5.6V20.5h10v-3.9c1.6-1.1 3-2.7 3-5.6a8 8 0 0 0-8-8zM10 20.5v-2.2M14 20.5v-2.2") + `<circle cx="9" cy="11.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="15" cy="11.5" r="1.7" fill="currentColor" stroke="none"/>`,
    globo: `<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/>` + P("M3 12h18M4.6 7.5h14.8M4.6 16.5h14.8"),
    corona: P("M3.5 18.5h17M4.5 15.8 3.3 7.3l5 3.9L12 5l3.7 6.2 5-3.9-1.2 8.5z"),
    elenco: P("M9 6.5h11M9 12h11M9 17.5h11") + [6.5, 12, 17.5].map((y) => `<circle cx="4.8" cy="${y}" r="1.2" fill="currentColor" stroke="none"/>`).join(""),
    rotta: `<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/>` + P("M8.2 18H14a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.8"),
    libro: P("M4.5 5.2A2.2 2.2 0 0 1 6.7 3h12.8v14.5H6.7a2.2 2.2 0 0 0-2.2 2.2zM4.5 19.7A2.2 2.2 0 0 0 6.7 21h12.8v-3.5M8.5 7.5h7"),
    colonne: P("M3 9.5 12 4l9 5.5zM5.5 9.5V18M10 9.5V18M14 9.5V18M18.5 9.5V18M3.5 18h17M2.5 21h19"),
    grafico: P("M4 4v16h16M7.5 15l4-4.5 3 3 5-5.5"),
    coppa: P("M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H5a3 3 0 0 0 3.3 4.4M16 5.5h3a3 3 0 0 1-3.3 4.4M12 13v3.5M9.5 16.5h5v4h-5z"),
    freccia: P("M5 12h14M13 6l6 6-6 6"),
    schermo: P("M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"),
    finestra: P("M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5"),
  };
  const NS = "http://www.w3.org/2000/svg";
  function el(nome, cls) {
    const s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.setAttribute("class", "ico" + (cls ? " " + cls : ""));
    s.innerHTML = S[nome] || S.stella; // solo forme costanti di questo file
    return s;
  }
  // icona + testo dentro un elemento (sostituisce il contenuto)
  function label(e, nome, testo) { if (!e) return e; e.replaceChildren(el(nome), document.createTextNode(testo)); return e; }
  function avvia() { for (const e of document.querySelectorAll("[data-ico]")) if (!e.querySelector(":scope > svg.ico")) e.prepend(el(e.dataset.ico)); }
  window.GD_ICO = { el, label, avvia, nomi: Object.keys(S) };
  avvia(); // gli script stanno in fondo alla pagina: gli elementi esistono già
  document.addEventListener("DOMContentLoaded", avvia);
})();
