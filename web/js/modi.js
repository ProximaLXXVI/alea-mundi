// Pop-up delle modalità (Andrea 29/11): il menu ☰ apre al centro le tre modalità, quella in corso in grigio
// e non selezionabile, più un piccolo pulsante per il menu della modalità in corso (impostazioni e il resto).
// Uso: GD_MODI.apri({ attuale: "live" | "solo" | "multi", menu: funzione o null })
(function () {
  "use strict";
  let EN = false;
  try { EN = (localStorage.getItem("alea.lang") || (/^it/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
  const L = (it, en) => (EN ? en : it);
  const MODI = [
    { k: "live", w: "Alea", href: "./", sotto: L("Il mondo in diretta", "The live world") },
    { k: "solo", w: "Imperium", href: "potenza.html?gioco=solo", sotto: L("Singleplayer · contro i bot", "Singleplayer · against bots") },
    { k: "multi", w: "Imperium", href: "potenza.html?gioco=multi", sotto: L("Multiplayer · con gli amici", "Multiplayer · with friends") },
  ];
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  let dlg, bMenu, menuFn = null;

  function crea() {
    dlg = el("dialog", "modi-dlg"); dlg.id = "modiDlg"; dlg.setAttribute("aria-labelledby", "modiTit");
    const tit = el("h2", "modi-tit", L("Modalità", "Modes")); tit.id = "modiTit";
    const x = el("button", "modi-x", "×"); x.type = "button"; x.setAttribute("aria-label", L("Chiudi", "Close")); x.onclick = () => dlg.close();
    const lista = el("div", "modi-lista");
    for (const m of MODI) {
      const b = el("a", "modi-b m-" + m.k); b.href = m.href; b.dataset.modo = m.k;
      const logo = el("span", "modi-logo");
      logo.append(el("span", "logo-w", m.w), " ", el("span", "logo-m", "Mundi"));
      b.append(logo, el("small", "modi-sotto", m.sotto), el("small", "modi-qui", L("Sei qui", "You are here")));
      lista.append(b);
    }
    bMenu = el("button", "modi-menu"); bMenu.type = "button";
    bMenu.onclick = () => { dlg.close(); if (menuFn) menuFn(); };
    dlg.append(x, tit, lista, bMenu);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // tocco fuori dal riquadro
    document.body.append(dlg);
  }

  function apri({ attuale, menu, etichettaMenu }) {
    if (!dlg) crea();
    menuFn = menu || null;
    for (const b of dlg.querySelectorAll(".modi-b")) {
      const qui = b.dataset.modo === attuale;
      b.classList.toggle("qui", qui);
      if (qui) { b.setAttribute("aria-disabled", "true"); b.setAttribute("aria-current", "page"); b.tabIndex = -1; b.onclick = (e) => e.preventDefault(); }
      else { b.removeAttribute("aria-disabled"); b.removeAttribute("aria-current"); b.removeAttribute("tabindex"); b.onclick = null; }
    }
    bMenu.hidden = !menuFn;
    bMenu.textContent = etichettaMenu || L("Menu e impostazioni", "Menu and settings");
    dlg.showModal();
  }

  window.GD_MODI = { apri, chiudi: () => dlg?.open && dlg.close() };
})();
