// Laboratorio del nuovo Live (Andrea 04/12): mondo 2026 fermo, nessuna API, nessun timer.
// Ogni dinamica parte solo dal pannello dei comandi, così si guarda un pezzo alla volta.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map;
  const info = document.getElementById("labInfo"), pannello = document.getElementById("labPanel");
  let sfida = null, dadi = null;
  const nome = (o) => (o == null ? "—" : G.name(o));
  const scrivi = (t) => { info.innerHTML = t; };

  function mondoNuovo() {
    G.newGame("storia"); G.buildAdj();
    sfida = dadi = null; M.setAnnuncio(null); M.setFight && M.setFight(null);
    M.rebuild(); scrivi("Mondo 2026 pronto. Tutto fermo.");
  }
  function sorteggio() {
    sfida = G.pickFight(); dadi = null;
    if (!sfida) return scrivi("Nessuna sfida possibile.");
    M.setAnnuncio({ a: sfida.ao, d: sfida.do });
    scrivi(`<b class="rosso">${nome(sfida.ao)}</b> attacca <b class="blu">${nome(sfida.do)}</b> per il territorio ${sfida.d}`);
  }
  function inquadra() { if (sfida) M.focus([sfida.a, sfida.d], 900, { top: 120, bottom: 160 }); }
  function tira() {
    if (!sfida) sorteggio();
    if (!sfida) return;
    dadi = G.roll(sfida);
    const vince = dadi.winner === "a" ? nome(sfida.ao) : dadi.winner === "d" ? nome(sfida.do) : "nessuno (pareggio)";
    scrivi(`<b class="rosso">${nome(sfida.ao)}</b> ${dadi.A.join(" ")} = ${dadi.apts} &nbsp;contro&nbsp; ${dadi.dpts} = ${dadi.D.join(" ")} <b class="blu">${nome(sfida.do)}</b><br>vince <b>${vince}</b>`);
  }
  function conquista() {
    if (!sfida || !dadi) return scrivi("Prima Sorteggio e Tira i dadi.");
    G.apply(sfida, dadi);
    M.setAnnuncio(null); M.rebuild();
    scrivi(`Fatto. ${sfida.d} ora è di <b>${nome(G.state.owner[sfida.d])}</b>.`);
    sfida = dadi = null;
  }
  function completa() { sorteggio(); tira(); conquista(); }
  function vista() { if (window.GD_GLOBO) GD_GLOBO.set(!GD_GLOBO.on); }

  const comandi = [
    ["Sorteggio", sorteggio], ["Inquadra la sfida", inquadra], ["Tira i dadi", tira], ["Conquista", conquista],
    ["Battaglia completa", completa], ["Globo / mappa", vista], ["Nuovo mondo 2026", mondoNuovo],
    ["Tutorial", () => window.LAB_TUTORIAL.avvia()],
  ];
  const tit = document.createElement("b"); tit.textContent = "Comandi"; pannello.append(tit);
  for (const [t, fn] of comandi) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = t;
    b.onclick = () => { try { fn(); } catch (e) { scrivi("Errore: " + e.message); console.error(e); } };
    pannello.append(b);
  }

  G.newGame("storia"); G.buildAdj();
  M.init(document.getElementById("map"), (id) => {
    const o = id && G.state.owner[id];
    if (o != null) scrivi(`${nome(o)} · ${id}`);
  }, null);
  M.setHover = () => {};
  // niente feste, capodanno, olimpiadi e simboli animati sul globo (Andrea 04/12)
  if (window.GD_SIMBOLI) window.GD_SIMBOLI.set(false);
  const srcs = new Set();
  for (const o of G.owners()) { const s = G.flagSrc(o); if (s) srcs.add(s); }
  Promise.race([Promise.all([...srcs].map((s) => new Promise((r) => { const e = M.flagEntry ? M.flagEntry(s) : null, i = e ? e.img : new Image(); if (e && e.ready) return r(); i.onload = i.onerror = r; if (!e) i.src = s; }))),
    new Promise((r) => setTimeout(r, 6000))]).then(() => { M.rebuild(); if (window.GD_GLOBO) GD_GLOBO.set(true); scrivi(""); window.LAB_TUTORIAL.avvia(); });
  window.LAB = { G, M, sorteggio, tira, conquista };
})();
