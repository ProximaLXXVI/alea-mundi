// Tutorial del nuovo Live, versione di laboratorio (Andrea 04/12): simulazione sul mondo 2026, visuale ferma,
// 6 passi con testi a prova di bambino. Il box della sfida resta in basso al centro: da lì Sostieni e Punta.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map;
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const MONETE = 250;
  const num = (v) => Number(v).toLocaleString("it-IT");

  // --- monete in alto ---
  const borsa = el("div", "tmonete"); borsa.innerHTML = `<i></i><b>${MONETE}</b> monete`; document.body.append(borsa);

  // --- box della sfida ---
  const box = el("section", "tsfida"); box.hidden = true; document.body.append(box);
  function lato(o, colore, quota) {
    const c = el("div", "tlato " + colore);
    const img = el("img"); img.src = G.flagSrc(o); img.alt = "";
    const forza = G.multiplier(o, colore === "rosso" ? "a" : "d");
    c.append(img, el("strong", null, G.name(o)), el("span", "tforza", (colore === "rosso" ? "Attacca" : "Difende") + " · forza ×" + num(forza)));
    const s = el("div", "triga tsost"); s.append(el("em", null, "Sostieni"));
    for (const n of [10, 50, 100]) s.append(el("button", null, String(n)));
    const p = el("div", "triga tpunta"); p.append(el("em", null, "Punta")); p.append(el("button", "tq", "quota ×" + num(quota)));
    c.append(s, p);
    return c;
  }
  function mostraSfida(f) {
    box.replaceChildren(lato(f.ao, "rosso", 1.8), el("div", "tvs", "VS"), lato(f.do, "blu", 2.1), el("div", "tdadi"));
    box.hidden = false;
  }

  // --- scheda del paese semplice ---
  const scheda = el("aside", "tscheda"); scheda.hidden = true; document.body.append(scheda);
  const AZIONI = [
    ["Sostegno", "La nazione diventa più forte per 5 battaglie.", "10–500"],
    ["Disordini", "La nazione diventa più debole per 5 battaglie.", "30"],
    ["Guerra subito", "La nazione attacca un vicino che scegli tu.", "100"],
    ["Proponi alleanza", "Chiedi ai vicini di diventare amici.", "50"],
    ["Rompi alleanza", "Finisce l'amicizia con un paese.", "40"],
    ["Nucleare", "Un aereo colpisce un paese in 5 minuti.", "1500"],
    ["Contraerea", "Abbatte un aereo nucleare in volo.", "—"],
  ];
  function mostraScheda(o) {
    const img = el("img"); img.src = G.flagSrc(o); img.alt = "";
    const testa = el("div", "ttesta"); testa.append(img, el("strong", null, G.name(o)));
    const numeri = el("div", "tnum");
    for (const [v, k] of [[G.ownedBy(o).length, "territori"], ["×" + num(G.multiplier(o, "a")), "forza"]]) {
      const d = el("div"); d.append(el("b", null, String(v)), el("span", null, k)); numeri.append(d);
    }
    const az = el("div", "tazioni");
    for (const [t, d, c] of AZIONI) { const b = el("button"); b.append(el("strong", null, t), el("span", null, d), el("em", null, c + " monete")); az.append(b); }
    scheda.replaceChildren(testa, numeri, az); scheda.hidden = false;
  }

  // --- riquadro del tutorial ---
  const card = el("div", "tcard"); card.hidden = true; document.body.append(card);
  const mano = el("div", "tmano", "👆"); mano.hidden = true; document.body.append(mano);
  let passo = 0, sfida = null;
  const reset = () => {
    box.hidden = true; scheda.hidden = true; mano.hidden = true; M.setAnnuncio(null);
    for (const x of document.querySelectorAll(".tluce")) x.classList.remove("tluce");
  };
  function sfidaItaliaFrancia() {
    if (!sfida) sfida = G.pickFight({ a: "ITA", d: "FRA" }) || G.pickFight();
    M.setAnnuncio({ a: sfida.ao, d: sfida.do });
    return sfida;
  }
  async function battaglia() {
    const f = sfidaItaliaFrancia(); mostraSfida(f);
    const d = box.querySelector(".tdadi");
    let r, giri = 0;
    do r = G.roll(f); while (r.winner !== "a" && ++giri < 50); // nella simulazione vince chi attacca
    for (let i = 0; i < 3; i++) {
      await new Promise((ok) => setTimeout(ok, 600));
      if (passo !== 5) return;
      const c = el("div", "tcoppia"); c.innerHTML = `<b class="rosso">${r.A[i]}</b><b class="blu">${r.D[i]}</b>`; d.append(c);
    }
    await new Promise((ok) => setTimeout(ok, 800));
    if (passo !== 5) return;
    G.apply(f, r); M.setAnnuncio(null); M.rebuild();
    d.append(el("div", "tvince", "Vince " + G.name(f.ao) + ": il territorio è suo!"));
  }

  const PASSI = [
    { t: "Questo è il mondo nel 2026", d: "Ogni bandiera è una nazione. Col tempo le nazioni si sfidano e diventano imperi. Trascina il globo per girarlo.",
      fai: () => { mano.hidden = false; } },
    { t: "Ogni 3 minuti e mezzo, una sfida", d: "Due nazioni vicine si sfidano per un territorio. Rossa attacca, blu difende.",
      fai: () => mostraSfida(sfidaItaliaFrancia()) },
    { t: "Aiuta chi vuoi", d: "Dai monete a una delle due. Più monete, più forza.",
      fai: () => { mostraSfida(sfidaItaliaFrancia()); box.querySelectorAll(".tsost").forEach((x) => x.classList.add("tluce")); } },
    { t: "Indovina chi vince", d: "Punta le tue monete. Se indovini, ne vinci di più.",
      fai: () => { mostraSfida(sfidaItaliaFrancia()); box.querySelectorAll(".tpunta").forEach((x) => x.classList.add("tluce")); } },
    { t: "Vince chi tira meglio", d: "Tre dadi contro tre. Chi vince prende il territorio.",
      fai: () => battaglia() },
    { t: "Cambia il mondo", d: "Tocca una nazione per aiutarla o metterla in difficoltà. Parti con 250 monete.",
      fai: () => { mostraScheda(G.state.owner.ITA ?? G.owners()[0]); borsa.classList.add("tluce"); } },
  ];
  function vai(n) {
    passo = n; reset();
    const p = PASSI[n - 1];
    card.replaceChildren(el("small", null, `${n} / ${PASSI.length}`), el("h3", null, p.t), el("p", null, p.d));
    const riga = el("div", "tbtn");
    const indietro = el("button", "tsalta", n > 1 ? "Indietro" : "Salta");
    indietro.type = "button"; indietro.onclick = () => (n > 1 ? vai(n - 1) : chiudi());
    const avanti = el("button", "tavanti", n < PASSI.length ? "Avanti" : "Entra in diretta");
    avanti.type = "button"; avanti.onclick = () => (n < PASSI.length ? vai(n + 1) : chiudi());
    riga.append(indietro, avanti); card.append(riga);
    card.hidden = false;
    p.fai();
  }
  function chiudi() { reset(); card.hidden = true; passo = 0; }
  function avvia() { G.newGame("storia"); G.buildAdj(); M.rebuild(); sfida = null; vai(1); }
  window.LAB_TUTORIAL = { avvia, vai, chiudi, mostraSfida, mostraScheda };
})();
