// Ripartenza da zero (Andrea 04/12): solo il globo col mondo 2026 e due nazioni che si sfidano ogni 3 minuti.
// Nessuna API, nessun menu: i pezzi si aggiungono uno alla volta, dopo il suo OK.
// Le azioni sono simulate in pagina (monete finte, 250 a testa): servono a provare il flusso, non toccano il server.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map;
  const CADENZA = 3 * 60 * 1000, ANNUNCIO = 6000, ESITO = 6000;
  // costi di prova (da decidere con Andrea)
  const COSTO = { alleanza: 20, isola: 20, attacco: 50, unione: 200 }, PASSO_MONETE = [10, 50, 100, 250], MIN_MONETE = 10, DURATA = 5;
  // nessun tetto di monete (Andrea 04/12), ma l effetto rende sempre meno: 10 monete +5%, 40 +10%, 100 +16%, 250 +25%.
  // È un boost a tempo: dura DURATA sfide, poi sparisce (valori di prova, da decidere)
  const effetto = (m) => 0.05 * Math.sqrt(m / 10);
  const box = document.getElementById("zSfida"), scheda = document.getElementById("zScheda"), velo = document.getElementById("zVelo");
  let timer = null, inCorso = false, aperta = null, monete = 10000, scelta = null, mesi = 0;
  // profilo in alto a destra (Andrea 04/12): livello e monete; nel laboratorio XP di prova
  let xp = 1200;
  function profilo() {
    const L = window.AM_LIVELLI, st = L ? L.stato(xp) : { livello: 1, da: 0, a: null };
    document.getElementById("zpLv").textContent = st.livello;
    document.getElementById("zpBar").style.width = st.a == null ? "100%" : `${Math.round(((xp - st.da) / (st.a - st.da)) * 100)}%`;
    document.getElementById("zpMon").textContent = monete.toLocaleString("it-IT");
  }
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo != null) e.textContent = testo; return e; };
  const bottone = (cls, testo, fn) => { const b = el("button", cls, testo); b.type = "button"; if (fn) b.onclick = fn; return b; };
  const bandiera = (o, cls) => { const src = G.flagSrc(o); if (!src) return el("span"); const i = el("img", cls); i.src = src; i.alt = ""; return i; };
  const regioni = window.GD_REGIONI_VISIBILI;
  const fmtPop = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2).replace(".", ",") + " Mld" : n >= 1e6 ? Math.round(n / 1e6) + " M" : Math.round(n / 1e3) + " k");
  const fmtN = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  const regime = (o) => (G.isNs && G.isNs(o) ? "Regime nazionalsocialista" : G.govInfo(G.gov(o)).n || "");
  const nomi = (set) => [...set].map((o) => G.name(o)).join(", ");

  // forza: Sostieni la alza, Crea disordini la abbassa (vale anche per i dadi delle sfide)
  const spinte = []; // { o, d (variazione), fino (mese del mondo in cui finisce) }
  const spinta = (o) => spinte.filter((x) => x.o === o && x.fino > mesi).reduce((t, x) => t + x.d, 0);
  const molt0 = G.multiplier.bind(G);
  G.multiplier = (o, role) => Math.round(molt0(o, role) * Math.max(0.5, 1 + spinta(o)) * 100) / 100;

  // alleanze (Andrea 04/12): ogni alleato che confina con il territorio della battaglia tira un dado in più, fino a 3;
  // contano sempre i 3 dadi migliori tra tutti quelli tirati (più alleati = più probabilità di sostituire i dadi bassi)
  const MAX_ALLEATI = 3;
  const vicinoAlFronte = (f, al, escludi) => {
    const own = G.state.owner, out = new Set();
    for (const n of G.adj[f.d] || []) { const x = own[n]; if (al.has(x) && x !== escludi && escludi2(x, f)) out.add(x); }
    return [...out].slice(0, MAX_ALLEATI);
  };
  let escludi2 = () => true;
  // chi difende: i suoi alleati vicini al territorio attaccato (non chi attacca)
  G.helpers = (f) => { if (!f?.d) return []; escludi2 = () => true; return vicinoAlFronte(f, new Set([...(G.allies(f.do) || []), ...(G.alleatiDifesa?.(f.do) || [])]), f.ao); };
  // chi attacca: i suoi alleati vicini al fronte, senza trattati con chi difende
  G.helpersA = (f) => { if (!f?.d) return []; escludi2 = (x) => !G.blocks(x, f.do); return vicinoAlFronte(f, new Set(G.allies(f.ao) || []), f.do); };
  // durata di prova: un'alleanza accettata vale DURATA_ALLEANZA sfide, poi finisce da sola
  const DURATA_ALLEANZA = 10, scadenze = [];
  const alleaRel = (a, b) => G.setRel(a, b, { t: "ally" });
  const rompiRel = (a, b) => { if (G.state.dip) delete G.state.dip[G.rkey(a, b)]; };
  window.addEventListener("zero:sfida", () => {
    for (let i = scadenze.length - 1; i >= 0; i--) if (scadenze[i].fino <= mesi) { const x = scadenze.splice(i, 1)[0]; if (G.rel(x.a, x.b)?.t === "ally") rompiRel(x.a, x.b); }
  });

  // ---------- sfida ogni 3 minuti: tabellone di battaglia in basso (Andrea 04/12, seconda versione) ----------
  // Come un tabellone: nomi in alto ai due lati, dadi veri (con i puntini) rossi per chi attacca e blu per chi difende,
  // punteggi uno di fronte all'altro al centro che contano fino al totale, striscia dell'esito nel colore di chi vince.
  const PUNTI_DADO = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  function faccia(e, v) {
    const celle = [];
    for (let i = 1; i <= 9; i++) celle.push(el("i", PUNTI_DADO[v]?.includes(i) ? "on" : null));
    e.replaceChildren(...celle);
  }
  const dado = (cls) => el("span", "zbdado" + (cls ? " " + cls : ""));
  const punti = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(".", ",");
  function lato(o, colore) {
    const d = el("div", "zblato " + colore), nome = el("div", "zbnaz");
    nome.append(bandiera(o), el("b", null, G.name(o)));
    d.append(nome, el("div", "zbfz", "forza ×" + fmtN(G.multiplier(o, colore === "blu" ? "d" : "a"))));
    return d;
  }
  async function lanciaDadi(cont, valori, alleato, tieni, chi) {
    // tutti i dadi rotolano insieme, poi si fermano uno alla volta con un piccolo rimbalzo
    const tutti = [...valori, ...(alleato || [])];
    const els = tutti.map((_, i) => dado("rotola" + (i >= valori.length ? " alleato" : "")));
    els.forEach((e, i) => { e.style.animationDelay = `${-i * 0.11}s`; faccia(e, 1 + Math.floor(Math.random() * 6)); });
    // Andrea 04/12 ("come capisco chi è di chi?"): i dadi degli alleati vanno su una riga a parte, ognuno con sotto la bandiera
    // e il nome dell'alleato che l'ha tirato
    const n = valori.length, riga = el("div", "zballeati");
    for (let i = n; i < els.length; i++) {
      const o = chi?.[i - n], c = el("span", "zbal");
      c.title = o ? G.name(o) : "";
      c.append(els[i], o ? bandiera(o, "zbalb") : el("span"), el("span", "zbaln", o ? G.name(o) : ""));
      riga.append(c);
    }
    cont.replaceChildren(...els.slice(0, n), ...(els.length > n ? [riga] : []));
    const giro = setInterval(() => { for (const e of els) if (e.classList.contains("rotola")) faccia(e, 1 + Math.floor(Math.random() * 6)); }, 90);
    await pausa(800);
    for (let i = 0; i < els.length; i++) { els[i].classList.remove("rotola"); els[i].classList.add("fermo"); faccia(els[i], tutti[i]); await pausa(220); }
    clearInterval(giro);
    // il dado scartato (il più basso, se il dado alleato è più alto) si spegne
    if (tieni) els.forEach((e, i) => { if (!tieni[i]) (i >= n ? e.parentNode : e).classList.add("scartato"); });
  }
  // il punteggio sale da 0 al totale in poco meno di un secondo
  function conta(e, fine) {
    return new Promise((ok) => {
      const t0 = performance.now(), dur = 800;
      const passo = (t) => { const k = Math.min(1, (t - t0) / dur), v = fine * (1 - (1 - k) ** 3); e.textContent = punti(v); if (k < 1) requestAnimationFrame(passo); else ok(); };
      requestAnimationFrame(passo);
    });
  }
  async function sfida(forzata) {
    if (inCorso) return false;
    inCorso = true;
    try {
      const f = forzata || G.pickFight();
      if (!f) return false;
      window.dispatchEvent(new Event("zero:sfida")); // comincia un nuovo mese nel mondo
      M.setAnnuncio({ a: f.ao, d: f.do });
      // Andrea 04/12: zoom sul confine tra le due nazioni; carri, fanteria e jet si scontrano (scena del sito, web/js/battaglia.js)
      const r = G.roll(f), vinceA = r.winner === "a";
      const pf = window.GD_FX?.puntiConfine?.(f.a, f.d)?.filter(Boolean);
      if (pf?.length === 2 && window.GD_GLOBO?.on) {
        const dist = d3.geoDistance(...pf);
        GD_GLOBO.versoCoordinate(pf, 1100, dist < 0.026 ? Math.min(10, 0.13 / Math.max(dist, 0.013)) : Math.min(8, 0.5 / dist));
      } else if (window.GD_GLOBO?.on) GD_GLOBO.verso([f.a, f.d], 1100);
      else M.focus([f.a, f.d], 1100, { top: 80, bottom: 260, maxZoom: 9 });
      M.setFight?.({ a: f.a, d: f.d });
      window.GD_FX?.inizio?.(f.a, f.d, { vinceA }); // l'esito è già deciso: la scena lo racconta
      // riga 1: i due nomi; riga 2: dadi | punteggio – punteggio | dadi; riga 3: esito
      const A = lato(f.ao, "rosso"), D = lato(f.do, "blu");
      const dA = el("div", "zbdadi rosso"), dD = el("div", "zbdadi blu");
      const pA = el("div", "zbpunti rosso", "–"), pD = el("div", "zbpunti blu", "–");
      for (const c of [dA, dD]) c.replaceChildren(dado("coperto"), dado("coperto"), dado("coperto"));
      const tab = el("div", "zbtab"); tab.append(dA, pA, el("div", "zbsep", ":"), pD, dD);
      const esito = el("div", "zbesito");
      esito.append(el("span", "zt", "Chi vincerà?"), bottone("zpunta", "Punta"));
      box.className = "zsfida zbatt";
      const testa = el("div", "zbtesta2"); testa.append(A, el("div", "zbvs", "sfida"), D);
      // X per chiuderlo a mano (la battaglia continua, si nasconde solo il riquadro)
      const x = bottone("zx", "×", () => { box.hidden = true; }); x.setAttribute("aria-label", "Chiudi");
      box.replaceChildren(x, testa, tab, esito); box.hidden = false;
      box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra");
      await pausa(ANNUNCIO);
      // dadi: i territori lampeggiano sul globo
      let acceso = true;
      const lampo = setInterval(() => { acceso = !acceso; M.setAnnuncio(acceso ? { a: f.ao, d: f.do } : null); }, 380);
      esito.replaceChildren(el("span", "zt", "Si tirano i dadi"));
      await Promise.all([lanciaDadi(dA, r.A, r.ax, r.ka, r.ahelp), lanciaDadi(dD, r.D, r.dx, r.kd, r.help)]);
      clearInterval(lampo); M.setAnnuncio({ a: f.ao, d: f.do });
      await Promise.all([conta(pA, r.apts), conta(pD, r.dpts)]);
      (vinceA ? pA : pD).classList.add("vince"); (vinceA ? pD : pA).classList.add("perde");
      esito.className = "zbesito " + (vinceA ? "rosso" : "blu");
      const rects = M.snapshot ? M.snapshot([f.a, f.d]) : null;
      const out = vinceA ? G.apply(f, r) : null;
      if (out) { M.rebuild(); if (rects && M.conquestFrom) M.conquestFrom(out.taken, out.prev, rects, 1000, { origine: f.a, contro: false }); }
      window.GD_FX?.esito?.({ taken: out ? out.taken : [], vinto: vinceA, elim: out?.elim });
      if (vinceA) esito.replaceChildren(el("b", null, out?.taken?.length ? `${G.name(f.ao)} conquista il territorio` : `${G.name(f.ao)} vince ma non sfonda: il confine regge`)); // stallo del live: vittoria senza conquista
      else esito.replaceChildren(el("b", null, r.winner === "tie" ? `Pareggio: ${G.name(f.do)} resiste` : `${G.name(f.do)} resiste`));
      M.setAnnuncio(null); if (!out) M.rebuild(); // dopo una conquista il ridisegno lo fa già l animazione
      if (aperta && !scelta) apri(aperta); // durante la scelta la tendina non si ridisegna (il clic andrebbe alla scelta)
      await pausa(ESITO);
      box.hidden = true;
      window.GD_FX?.stop?.(); M.setFight?.(null);
      return true;
    } finally { inCorso = false; }
  }
  function programma() { clearInterval(timer); timer = setInterval(sfida, CADENZA); }

  // ---------- tendina della nazione (a sinistra) ----------
  function apri(id, inquadra) {
    if (scelta) { scelta.tocca(id); return; }
    const o = id && G.state.owner[id];
    if (o == null) { scheda.classList.remove("aperta"); M.setSpot?.(null); aperta = null; return; }
    M.setSpot?.(o, null); // tutto il territorio della nazione, non la sola regione
    aperta = id;
    // clic su una nazione (Andrea 04/12): il globo si sposta e zooma su tutto il suo territorio
    if (inquadra) { const ids = G.ownedBy(o); if (window.GD_GLOBO?.on) GD_GLOBO.verso(ids, 900); else M.focus(ids, 900, { top: 80, bottom: 80 }); }
    const ter = regioni ? regioni.territori(GD.META, G.state.owner, G.ownedBy(o)).length : G.ownedBy(o).length;
    const t = G.totals(o), testa = el("div", "zbtesta"), nome = el("div");
    nome.append(el("h2", null, G.name(o)), el("div", "zsreg", regime(o)));
    const x = bottone("zx", "×", () => apri(null)); x.setAttribute("aria-label", "Chiudi");
    testa.append(bandiera(o), nome, x);
    // etichetta sopra (singolare o plurale), dato sotto
    const num = el("div", "zsnum");
    for (const [k, v] of [[ter === 1 ? "Territorio" : "Territori", String(ter)], [t.pop === 1 ? "Abitante" : "Abitanti", fmtPop(t.pop)], ["Forza", "×" + fmtN(G.multiplier(o))]]) { const c = el("div"); c.append(el("span", null, k), el("b", null, v)); num.append(c); }
    const az = el("div", "zsaz");
    az.append(bottone("zbok pro", "Aiuta", () => azioni(o, true)), bottone("zbok contro", "Ostacola", () => azioni(o, false)), bottone("zbok attacca", "Attacca subito", () => scegli(o, "attacco")));
    // riga Alleati (Andrea 04/12): bandiera e nome di ogni alleato; a destra le sfide che restano, se l'alleanza scade
    const alleati = el("div", "zsalleati");
    const lista = (G.allies?.(o) || []).filter((x) => G.ownedBy(x).length);
    alleati.append(el("span", "zsetich", "Alleati"));
    if (!lista.length) alleati.append(el("div", "zsnessuno", "Nessuno"));
    for (const x of lista) {
      const r = el("div", "zsall"), sc = scadenze.find((v) => (v.a === o && v.b === x) || (v.a === x && v.b === o));
      r.append(bandiera(x), el("span", null, G.name(x)));
      if (sc) r.append(el("em", null, sc.fino - mesi === 1 ? "ancora 1 sfida" : `ancora ${sc.fino - mesi} sfide`));
      alleati.append(r);
    }
    // riga Stagione: quota di questa nazione e Punta (una puntata a stagione)
    const stag = el("div", "zsstag"), qo = quote().get(o);
    stag.append(el("span", "zsetich", "Vincitore della stagione"));
    const rr = el("div", "zsstriga");
    rr.append(el("span", null, "Quota"), el("b", null, "×" + fmtN(qo || 0)));
    if (puntata?.o === o) rr.append(el("em", null, `Hai puntato ${puntata.posta.toLocaleString("it-IT")}`));
    else if (puntata) rr.append(el("em", null, "Hai già puntato"));
    else rr.append(bottone("zspunta", "Punta", () => punta(o, qo)));
    stag.append(rr);
    scheda.replaceChildren(testa, num, alleati, stag, az, pannelloScelta, el("div", "zbfine"));
    scheda.classList.add("aperta");
  }

  // ---------- box al centro: Aiuta / Ostacola ----------
  velo.onclick = (e) => { if (e.target === velo) chiudiBox(); };
  function chiudiBox() { velo.hidden = true; velo.replaceChildren(); }
  // stile sala operativa (Andrea 04/12): angoli dritti, filo dorato, righe separate da linee, costo a destra, monete in alto
  function boxCentro(cls, o, corpo, piede) {
    const b = el("div", "zbox " + cls), testa = el("div", "zbtesta");
    testa.append(bandiera(o), el("h2", null, G.name(o)), bottone("zx", "×", chiudiBox));
    testa.lastChild.setAttribute("aria-label", "Chiudi");
    b.append(testa, ...corpo, piede || el("div", "zbfine"));
    velo.replaceChildren(b); velo.hidden = false;
  }
  const sezione = (t) => { const d = el("div", "zbsez"); d.append(el("span", null, t)); return d; }; // niente saldo qui (Andrea 04/12): le monete stanno nel profilo in alto
  function voce(nome, desc, costo, fn) {
    const b = bottone("zbvoce", null, fn);
    b.append(el("b", null, nome), el("span", "zbcosto", costo), el("span", "zbdesc", desc));
    return b;
  }
  function azioni(o, buone) {
    const voci = buone
      ? [...[], voce("Sostieni", `Più forte per ${DURATA} sfide`, `da ${PASSO_MONETE[0]} monete`, () => dona(o, true)), voce("Proponi alleanza", `Scegli le nazioni amiche sul globo: alleate per ${DURATA_ALLEANZA} sfide`, `${COSTO.alleanza} a nazione`, () => scegli(o, "alleanza"))]
      : [voce("Crea disordini", `Più debole per ${DURATA} sfide`, `da ${PASSO_MONETE[0]} monete`, () => dona(o, false)), (() => { const senza = !(G.allies?.(o) || []).some((x) => G.ownedBy(x).length); const v = voce("Isola", senza ? "Non ha alleati da staccare" : "Rompi le sue alleanze con le nazioni che scegli", `${COSTO.isola} a nazione`, senza ? null : () => scegli(o, "isola")); if (senza) { v.disabled = true; v.classList.add("spenta"); } return v; })()];
    // Unisci (Andrea 04/12, "esempio storico Austria-Ungheria"): solo con un alleato confinante
    if (buone && alleatiVicini(o).size) voci.push(voce("Unisci", "Diventa una sola nazione con gli alleati confinanti che scegli", `${COSTO.unione} a nazione`, () => scegli(o, "unione")));
    boxCentro(buone ? "pro" : "contro", o, [sezione(buone ? "Aiuta" : "Ostacola"), ...voci]);
  }
  // Sostieni / Crea disordini: scegli quante monete, vedi subito la forza prima e dopo
  function dona(o, su) {
    let quante = PASSO_MONETE[0];
    const chips = el("div", "zbchips"), prima = G.multiplier(o), anteprima = el("div", "zbforza"), ok = bottone(su ? "zbok pro" : "zbok contro", "");
    const base = molt0(o), dopo = () => Math.round(base * Math.max(0.5, 1 + spinta(o) + (su ? 1 : -1) * effetto(quante)) * 100) / 100;
    const aggiorna = () => {
      for (const c of chips.children) if (c.dataset.v) c.classList.toggle("on", Number(c.dataset.v) === quante && !libero.value);
      libero.classList.toggle("on", !!libero.value);
      anteprima.replaceChildren(el("span", null, "Forza"), el("b", null, "×" + fmtN(prima)), el("i", null, "diventa"), el("b", su ? "su" : "giu", "×" + fmtN(dopo())), el("span", "zbdurata", `per ${DURATA} sfide`));
      ok.textContent = quante < MIN_MONETE ? `Minimo ${MIN_MONETE} monete` : quante > monete ? "Monete insufficienti" : `Conferma ${quante} monete`;
      ok.disabled = quante < MIN_MONETE || quante > monete;
    };
    for (const v of PASSO_MONETE) { const c = bottone(null, String(v), () => { quante = v; libero.value = ""; aggiorna(); }); c.dataset.v = v; chips.append(c); }
    // importo a scelta (Andrea 04/12): quinta casella dove scrivere il numero
    const libero = el("input", "zblibero"); libero.type = "number"; libero.min = MIN_MONETE; libero.step = 1; libero.inputMode = "numeric"; libero.placeholder = "Altro"; libero.setAttribute("aria-label", "Altro importo");
    libero.oninput = () => { quante = libero.value ? Math.max(0, Math.floor(Number(libero.value) || 0)) : PASSO_MONETE[0]; aggiorna(); };
    chips.append(libero);
    ok.onclick = () => {
      monete -= quante; profilo();
      spinte.push({ o, d: (su ? 1 : -1) * effetto(quante), fino: mesi + DURATA });
      chiudiBox(); if (aperta) apri(aperta);
      avviso(su ? `Hai sostenuto ${G.name(o)} con ${quante} monete per ${DURATA} sfide` : `Hai creato disordini in ${G.name(o)} con ${quante} monete per ${DURATA} sfide`);
    };
    aggiorna();
    const piede = el("div", "zbpiede"); piede.append(bottone("zbtesto", "Indietro", () => azioni(o, su)), ok);
    boxCentro(su ? "pro" : "contro", o, [sezione(su ? "Sostieni: quante monete?" : "Crea disordini: quante monete?"), chips, anteprima], piede);
  }

  // ---------- scommessa sul vincitore della stagione (Andrea 04/12: sempre in vista, non in un menù nascosto) ----------
  // Pannello fisso a destra sotto il profilo: le 5 nazioni più grandi con la quota; tocchi una riga e scegli quanto puntare.
  // Una sola puntata a stagione, come sul sito. Nel laboratorio la quota si calcola qui dai territori (sul sito la dà il server).
  let puntata = null; // { o, posta, quota }
  const pannelloStag = el("aside", "zstag"); document.body.append(pannelloStag);
  function quote() {
    const tutti = G.owners().map((o) => ({ o, n: G.ownedBy(o).length })).filter((x) => x.n);
    const pesi = tutti.map((x) => x.n ** 1.5), somma = pesi.reduce((t, v) => t + v, 0) || 1;
    return new Map(tutti.map((x, i) => [x.o, Math.max(1.2, Math.min(99, Math.round((0.9 / (pesi[i] / somma)) * 10) / 10))]));
  }
  // ricerca per nome (Andrea 04/12): filtra l'elenco mentre scrivi, senza maiuscole e accenti
  const piano = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const cerca = el("input", "zstcerca"); cerca.type = "search"; cerca.placeholder = "Cerca una nazione"; cerca.setAttribute("aria-label", "Cerca una nazione");
  const filtra = () => {
    const t = piano(cerca.value.trim()), lista = pannelloStag.querySelector(".zstlista");
    if (!lista) return;
    let n = 0;
    for (const r of lista.children) if (r.dataset.nome != null) { const ok = !t || r.dataset.nome.includes(t); r.hidden = !ok; n += ok; }
    lista.querySelector(".zsvuota")?.remove();
    if (!n) lista.append(el("div", "zsvuota zstvuota", "Nessuna nazione con questo nome"));
  };
  cerca.oninput = filtra;
  let firmaStag = "", stagAperto = false; // Andrea 04/12: di base chiuso, una riga sola; si apre toccandolo
  function disegnaStagione() {
    const q = quote(), primi = [...q.keys()].sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length); // tutte, con scorrimento (Andrea 04/12)
    const firma = JSON.stringify([primi.map((o) => [o, G.ownedBy(o).length, q.get(o)]), puntata, stagAperto]);
    if (firma === firmaStag) return;
    firmaStag = firma;
    // riga sempre visibile: titolo, poi la tua puntata (se c'è) o chi è in testa, e Apri / Chiudi
    const testa = bottone("zsttesta", null, () => { stagAperto = !stagAperto; firmaStag = ""; disegnaStagione(); });
    testa.setAttribute("aria-expanded", String(stagAperto));
    const chi = puntata ? puntata.o : primi[0], riass = el("span", "zstriass");
    if (chi != null) riass.append(bandiera(chi, "zstb"), el("b", null, G.name(chi)),
      el("span", "zstq", puntata ? `${Math.round(puntata.posta * puntata.quota).toLocaleString("it-IT")}` : "×" + fmtN(q.get(chi))));
    testa.append(el("span", "zsttit", puntata ? "La tua puntata" : "Vincitore della stagione"), el("span", "zstapri", stagAperto ? "Chiudi" : "Apri"), riass);
    pannelloStag.classList.toggle("aperto", stagAperto);
    const kids = [testa];
    if (!stagAperto) { pannelloStag.replaceChildren(testa); return; }
    if (puntata) {
      const m = el("div", "zstmia");
      m.append(el("span", "zstet", "La tua puntata"), bandiera(puntata.o, "zstb"), el("b", null, G.name(puntata.o)),
        el("span", "zstvin", `${puntata.posta.toLocaleString("it-IT")} → ${Math.round(puntata.posta * puntata.quota).toLocaleString("it-IT")} se vince`));
      kids.push(m);
    }
    const lista = el("div", "zstlista");
    for (const o of primi) {
      const n = G.ownedBy(o).length;
      // Andrea 04/12: toccando una nazione prima si apre la sua tendina a sinistra con lo zoom sul territorio
      const r = bottone("zstriga" + (puntata?.o === o ? " mia" : "") + (G.state.owner[aperta] === o ? " vista" : ""), null, () => {
        const cap = G.capital?.(o); apri(cap && G.state.owner[cap] === o ? cap : G.ownedBy(o)[0], true); firmaStag = ""; disegnaStagione();
      });
      r.dataset.nome = piano(G.name(o));
      r.append(bandiera(o, "zstb"), el("span", "zstnome", G.name(o)), el("span", "zstter", n === 1 ? "1 terr." : `${n} terr.`), el("b", "zstq", "×" + fmtN(q.get(o))));
      lista.append(r);
    }
    kids.push(cerca, lista, el("div", "zstpiede", puntata ? "Una puntata a stagione: aspetta la fine" : "Tocca una nazione per puntare"));
    const su = pannelloStag.querySelector(".zstlista")?.scrollTop || 0, scrive = document.activeElement === cerca;
    const sel = scrive ? [cerca.selectionStart, cerca.selectionEnd] : null;
    pannelloStag.replaceChildren(...kids);
    filtra();
    lista.scrollTop = su; // il ridisegno non riporta in cima
    if (scrive) { cerca.focus(); try { cerca.setSelectionRange(...sel); } catch {} }
  }
  function punta(o, quota) {
    let quante = PASSO_MONETE[1];
    const chips = el("div", "zbchips"), anteprima = el("div", "zbforza"), ok = bottone("zbok pro", "");
    const libero = el("input", "zblibero"); libero.type = "number"; libero.min = MIN_MONETE; libero.step = 1; libero.inputMode = "numeric"; libero.placeholder = "Altro"; libero.setAttribute("aria-label", "Altro importo");
    const aggiorna = () => {
      for (const c of chips.children) if (c.dataset.v) c.classList.toggle("on", Number(c.dataset.v) === quante && !libero.value);
      libero.classList.toggle("on", !!libero.value);
      anteprima.replaceChildren(el("span", null, "Quota"), el("b", null, "×" + fmtN(quota)), el("i", null, "se vince ricevi"), el("b", "su", Math.round(quante * quota).toLocaleString("it-IT")), el("span", "zbdurata", "monete"));
      ok.textContent = quante < MIN_MONETE ? `Minimo ${MIN_MONETE} monete` : quante > monete ? "Monete insufficienti" : `Punta ${quante} monete`;
      ok.disabled = quante < MIN_MONETE || quante > monete;
    };
    for (const v of PASSO_MONETE) { const c = bottone(null, String(v), () => { quante = v; libero.value = ""; aggiorna(); }); c.dataset.v = v; chips.append(c); }
    libero.oninput = () => { quante = libero.value ? Math.max(0, Math.floor(Number(libero.value) || 0)) : PASSO_MONETE[1]; aggiorna(); };
    chips.append(libero);
    ok.onclick = () => {
      monete -= quante; profilo();
      puntata = { o, posta: quante, quota };
      chiudiBox(); disegnaStagione(); if (aperta) apri(aperta);
      avviso(`Hai puntato ${quante} monete su ${G.name(o)}`);
    };
    aggiorna();
    const piede = el("div", "zbpiede"); piede.append(bottone("zbtesto", "Indietro", chiudiBox), ok);
    boxCentro("pro", o, [sezione("Vincitore della stagione: quanto punti?"), chips, anteprima], piede);
  }
  window.addEventListener("zero:sfida", () => setTimeout(disegnaStagione, 0));
  setInterval(disegnaStagione, 3000); // dopo conquiste e fusioni la classifica cambia

  // ---------- scelta delle nazioni sul globo: alleanza, isola, attacco ----------
  // Andrea 04/12: l azione in corso sta tutta nella tendina (chi agisce, nazioni scelte, costo, Indietro, Conferma)
  const pannelloScelta = el("div", "zsscelta"), testaScelta = el("div", "ztscelta");
  testaScelta.hidden = true;
  document.body.append(testaScelta);
  const TITOLO = { alleanza: "Proponi alleanza", isola: "Isola", attacco: "Attacca subito", unione: "Unisci" };
  const ATTESA = 5, attesa = new Map(); // "tipo|chi propone|a chi" → mese del mondo da cui si può riproporre
  const chiave = (tipo, o, x) => `${tipo}|${o}|${x}`;
  const traQuanto = (tipo, o, x) => Math.max(0, (attesa.get(chiave(tipo, o, x)) || 0) - mesi);
  const alleatiVicini = (o) => { const v = vicini(o), al = new Set((G.allies?.(o) || []).filter((x) => v.has(x))); return al; };
  // nazioni confinanti con o (per l'attacco)
  function vicini(o) {
    const v = new Set();
    for (const a of G.ownedBy(o)) for (const d of G.adj[a] || []) { const od = G.state.owner[d]; if (od != null && od !== o) v.add(od); }
    return v;
  }
  function scegli(o, tipo) {
    // la tendina resta aperta (Andrea 04/12): si vede sempre su quale nazione stai agendo; i suoi pulsanti si nascondono
    chiudiBox(); document.body.classList.add("in-scelta");
    const attacco = tipo === "attacco", unione = tipo === "unione", uno = attacco, amm = attacco ? vicini(o) : unione ? alleatiVicini(o) : null;
    scelta = { o, tipo, sel: new Set() };
    testaScelta.textContent = unione ? `Tocca sul globo gli alleati con cui unire ${G.name(o)}, poi premi Conferma` : attacco ? `Tocca sul globo la nazione che ${G.name(o)} deve attaccare, poi premi Conferma` : tipo === "alleanza" ? `Tocca sul globo le nazioni da alleare con ${G.name(o)}, poi premi Conferma` : `Tocca sul globo le nazioni da staccare da ${G.name(o)}, poi premi Conferma`;
    testaScelta.hidden = false;
    scelta.tocca = (id) => {
      if (scelta.voli) return; // offerte già partite: il globo non cambia la scelta
      const x = id && G.state.owner[id];
      if (x == null) return;
      if (x === o) return avviso(`Questa è ${G.name(o)}: scegli un'altra nazione`);
      if (attacco && !amm.has(x)) return avviso(`${G.name(x)} non confina con ${G.name(o)}`);
      if (unione && !amm.has(x)) return avviso(`${G.name(x)} non è un alleato confinante di ${G.name(o)}`);
      if (tipo === "alleanza" && (G.allies?.(o) || []).includes(x)) return avviso(`${G.name(x)} è già alleato di ${G.name(o)}`);
      if ((tipo === "alleanza" || tipo === "unione") && traQuanto(tipo, o, x)) {
        const n = traQuanto(tipo, o, x);
        return avviso(`Puoi riproporlo a ${G.name(x)} tra ${n} ${n === 1 ? "sfida" : "sfide"}`);
      }
      if (tipo === "isola" && !(G.allies?.(o) || []).includes(x)) return avviso(`${G.name(x)} non è alleato di ${G.name(o)}`);
      if (uno) scelta.sel = new Set(scelta.sel.has(x) ? [] : [x]);
      else if (scelta.sel.has(x)) scelta.sel.delete(x); else scelta.sel.add(x);
      disegnaBarra(); M.render();
    };
    disegnaBarra(); M.render();
  }
  function costoScelta() { return scelta.tipo === "attacco" ? (scelta.sel.size ? COSTO.attacco : 0) : scelta.sel.size * COSTO[scelta.tipo]; }
  function disegnaBarra() {
    const n = scelta.sel.size, costo = costoScelta(), amico = scelta.tipo === "alleanza" || scelta.tipo === "unione", volo = !!scelta.voli;
    const sez = el("div", "zbsez"); sez.append(el("span", null, TITOLO[scelta.tipo]));
    const lista = el("div", "zslista");
    if (!n) lista.append(el("div", "zsvuota", scelta.tipo === "attacco" ? "Nessuna nazione scelta: toccala sul globo" : "Nessuna nazione scelta: toccale sul globo"));
    for (const x of scelta.sel) {
      const r = el("div", "zsriga"); r.append(bandiera(x), el("span", null, G.name(x)));
      if (volo) {
        // dopo la conferma: stato di ogni offerta (in volo, poi la risposta)
        const v = scelta.voli.get(x);
        r.append(v.esito == null ? el("em", "zsstato", "in volo") : el("em", "zsstato " + (v.esito ? "si" : "no"), v.rotta ? "Rompe l'alleanza" : RISPOSTA[scelta.tipo][v.esito ? 0 : 1]));
      } else {
        r.append(bottone("zx piccola", "×", () => { scelta.sel.delete(x); disegnaBarra(); M.render(); }));
        r.lastChild.setAttribute("aria-label", "Togli " + G.name(x));
      }
      lista.append(r);
    }
    const tot = el("div", "zstot"); tot.append(el("span", null, volo ? "Pagato" : "Costo"), el("b", null, `${costo} monete`));
    const piede = el("div", "zbpiede");
    if (!volo) {
      const ok = bottone("zbok " + (amico ? "pro" : "contro"), costo > monete ? "Monete insufficienti" : "Conferma", conferma);
      ok.disabled = !n || costo > monete;
      piede.append(bottone("zbindietro", "Indietro", indietroScelta), ok);
    } else {
      const finito = [...scelta.voli.values()].every((v) => v.esito != null);
      const fatto = bottone("zbok " + (amico ? "pro" : "contro"), finito ? "Fatto" : "In attesa delle risposte", () => { const o = scelta.nuova ?? scelta.o; fineScelta(); apri(G.ownedBy(o)[0]); });
      fatto.disabled = !finito;
      piede.append(el("span"), fatto);
    }
    pannelloScelta.replaceChildren(sez, lista, tot, piede);
  }
  // Indietro (Andrea 04/12, tocco sbagliato): torna da dove sei partito, il box delle azioni o la tendina
  function indietroScelta() {
    const { o, tipo } = scelta;
    fineScelta();
    if (tipo === "alleanza") azioni(o, true);
    else if (tipo === "isola") azioni(o, false);
    else apri(G.ownedBy(o)[0]);
  }
  function fineScelta() { document.body.classList.remove("in-scelta"); scelta = null; pannelloScelta.replaceChildren(); testaScelta.hidden = true; M.render(); }
  // ---------- offerte in volo (Andrea 04/12): alla conferma parte un aereo per ogni nazione scelta, tutti insieme;
  // il volo dura in base alla distanza tra le capitali; all'arrivo la nazione risponde. Le monete si pagano comunque
  const RISPOSTA = { alleanza: ["Accetta", "Rifiuta"], isola: ["Rompe", "Resta"], unione: ["Accetta", "Rifiuta"] };
  const CEN = window.GD_CENTRI || {};
  const sede = (o) => CEN[G.capital?.(o)] || CEN[G.ownedBy(o)[0]];
  // quanto è probabile che x accetti l'alleanza con o: regime simile e nazione più piccola aiutano; guerra e rivalità quasi la escludono
  function probAlleanza(o, x) {
    let p = 0.55;
    try { if (G.compat && G.ideo) p += G.compat(G.ideo(o), G.ideo(x)) ? 0.2 : -0.2; } catch (e) { /* niente */ }
    if (G.totals(x).pop < G.totals(o).pop) p += 0.1;
    if (G.atWar?.(o, x) || G.rival?.(o, x)) p *= 0.15;
    return Math.max(0.05, Math.min(0.95, p));
  }
  function conferma() {
    const { o, tipo, sel } = scelta, costo = costoScelta();
    monete -= costo; profilo();
    if (tipo === "attacco") {
      fineScelta();
      // attacco subito: un territorio di o contro uno confinante del bersaglio
      const b = [...sel][0];
      for (const a of G.ownedBy(o)) for (const d of G.adj[a] || []) if (G.state.owner[d] === b) {
        programma(); sfida(G.pickFight({ a, d })).then((ok) => { if (!ok) avviso("C'è già una sfida in corso: riprova tra poco"); });
        return;
      }
      return;
    }
    const da = sede(o), ora = performance.now();
    if (tipo === "alleanza" || tipo === "unione") for (const x of sel) attesa.set(chiave(tipo, o, x), mesi + ATTESA);
    scelta.voli = new Map();
    for (const x of sel) {
      const a = sede(x), dist = da && a ? d3.geoDistance(da, a) : 0.3;
      const p = tipo === "alleanza" ? probAlleanza(o, x) : tipo === "unione" ? probAlleanza(o, x) * 0.6 : 1 - probAlleanza(o, x) * 0.8;
      scelta.voli.set(x, { da, a, t0: ora, dur: 2000 + 6000 * Math.min(1, dist / 1.6), esito: null, ok: Math.random() < p });
    }
    testaScelta.textContent = tipo === "unione" ? "Le proposte sono in viaggio: aspetta le risposte" : tipo === "alleanza" ? "Le offerte sono in viaggio: aspetta le risposte" : "Le richieste sono in viaggio: aspetta le risposte";
    disegnaBarra(); anima();
  }
  function fondi(a, b) {
    const st = G.state, own = st.owner, META = GD.META;
    const ia0 = G.ownedBy(a), ib0 = G.ownedBy(b), ids = [...ia0, ...ib0];
    const fa = META[G.founder(a)] ? G.founder(a) : ia0[0], fb = META[G.founder(b)] ? G.founder(b) : ib0[0];
    const [lead, big, partner] = META[fa].pop >= META[fb].pop ? [a, fa, fb] : [b, fb, fa];
    const gv = G.gov(lead);
    const presi = new Set(G.owners().filter((x) => x !== a && x !== b).map((x) => G.name(x)));
    const nm = G.uniqueTitle(G.mergeName(big, partner, gv), lead, presi, partner);
    const prima = {}; for (const id of ids) prima[id] = own[id];
    const rects = M.snapshot ? M.snapshot(ids) : null;
    const nid = G.newNation("merge", nm, null, big);
    st.nations[nid].gov = gv;
    st.nations[nid].parts = [{ o: a, ids: ia0 }, { o: b, ids: ib0 }];
    st.nations[nid].flagMembers = G.foundingMembers(nid);
    for (const id of ids) own[id] = nid;
    st.eliminated = st.eliminated || {};
    st.eliminated[a] = { round: st.round, by: nid }; st.eliminated[b] = { round: st.round, by: nid };
    G.buildAdj();
    // il colore nuovo si allarga su tutti e due i paesi, poi la bandiera nuova viene piantata
    const e = M.flagEntry(G.flagSrc(nid));
    const mostra = () => { M.rebuild(); if (rects && M.conquestFrom) M.conquestFrom(ids, prima, rects, 1000, { origine: null, contro: false }); };
    if (e.ready) mostra(); else { e.img.addEventListener("load", mostra); setTimeout(mostra, 1500); }
    if (aperta) aperta = ids[0];
    return nid;
  }
  // il globo si ridisegna a ogni fotogramma finché ci sono aerei in volo
  function anima() {
    if (!scelta?.voli) return;
    const ora = performance.now();
    let cambiato = false;
    for (const [x, v] of scelta.voli) if (v.esito == null && ora - v.t0 >= v.dur) {
      v.esito = v.ok; cambiato = true;
      // se va molto male (Andrea 04/12): chi rifiuta l'unione può rompere l'alleanza con effetto immediato
      if (!v.ok && scelta.tipo === "unione" && Math.random() < 0.35) { rompiRel(scelta.o, x); v.rotta = true; }
      if (!v.ok) continue;
      if (scelta.tipo === "unione") { scelta.nuova = fondi(scelta.nuova ?? scelta.o, x); }
      else if (scelta.tipo === "alleanza") { alleaRel(scelta.o, x); scadenze.push({ a: scelta.o, b: x, fino: mesi + DURATA_ALLEANZA }); }
      else if (G.rel(scelta.o, x)?.t === "ally") rompiRel(scelta.o, x); // Isola: chi rompe perde l'alleanza
    }
    if (cambiato) {
      disegnaBarra();
      if ([...scelta.voli.values()].every((v) => v.esito != null)) {
        const si = [...scelta.voli].filter(([, v]) => v.esito).map(([x]) => G.name(x));
        testaScelta.textContent = scelta.tipo === "unione"
          ? (scelta.nuova ? `Nasce ${G.name(scelta.nuova)}` : "Nessuno ha accettato l'unione")
          : scelta.tipo === "alleanza"
          ? (si.length ? `Hanno accettato: ${si.join(", ")}` : "Nessuna nazione ha accettato")
          : (si.length ? `Hanno rotto con ${G.name(scelta.o)}: ${si.join(", ")}` : `Nessuna nazione ha rotto con ${G.name(scelta.o)}`);
      }
    }
    M.render();
    if ([...scelta.voli.values()].some((v) => v.esito == null)) requestAnimationFrame(anima);
  }
  // aereo del sito (Andrea 04/12: "prendi quelli che sono attualmente su Alea Mundi"): stesso modello, andatura che
  // accelera dopo il decollo e rallenta all'arrivo, quota che sale e scende, ombra a terra e scia di condensazione
  const andatura = (t) => t - Math.sin(Math.PI * 2 * t) * 0.63 / (2 * Math.PI);
  // Andrea 04/12 ("enormi, animazione stranissima"): aereo piccolo (circa 26 px), sulla rotta senza salti di quota,
  // ombra leggera sotto e scia corta che segue la rotta; niente sfocature
  function disegnaAereoSito(X, v, k, proietta, via) {
    const f = andatura(k), q = proietta(via(f));
    if (!q || !window.GD_GLOBO?.spriteAereo) return;
    const n = proietta(via(Math.min(1, f + 0.01))) || q, pr = proietta(via(Math.max(0, f - 0.01))) || q;
    const ang = Math.atan2(n[1] - pr[1], n[0] - pr[0]), L = 26, H = L * 66 / 68;
    // scia: puntini che si affievoliscono dietro l'aereo, sulla rotta
    X.fillStyle = "#e5f1f3";
    for (let i = 1; i <= 10; i++) {
      const sp = proietta(via(Math.max(0, f - i * 0.012)));
      if (!sp) continue;
      X.globalAlpha = 0.5 * (1 - i / 11); X.beginPath(); X.arc(sp[0], sp[1], 1.4, 0, Math.PI * 2); X.fill();
    }
    X.globalAlpha = 0.35; X.fillStyle = "#000";
    X.beginPath(); X.ellipse(q[0] + 2, q[1] + 3, L * 0.32, L * 0.12, ang, 0, Math.PI * 2); X.fill();
    X.globalAlpha = 1;
    X.translate(q[0], q[1]); X.rotate(ang);
    X.drawImage(GD_GLOBO.spriteAereo(), -L / 2, -H / 2, L, H);
  }
  // disegno degli aerei sul globo: scia tratteggiata dalla capitale di chi offre, aereo che punta verso la meta
  M.overlayGlobo = (X, puntoId, forma, proietta) => {
    if (!scelta?.voli) return;
    const ora = performance.now(), colore = scelta.tipo === "alleanza" || scelta.tipo === "unione" ? "#ffd36b" : "#ff8f80";
    for (const v of scelta.voli.values()) {
      if (!v.da || !v.a || v.esito != null) continue;
      const k = Math.min(1, (ora - v.t0) / v.dur), via = d3.geoInterpolate(v.da, v.a);
      X.save();
      X.strokeStyle = colore; X.lineWidth = 1.5; X.setLineDash([4, 4]); X.globalAlpha = 0.8;
      X.beginPath();
      let su = false;
      for (let i = 0; i <= 24; i++) { const p = proietta(via(andatura(k) * i / 24)); if (!p) { su = false; continue; } if (su) X.lineTo(p[0], p[1]); else { X.moveTo(p[0], p[1]); su = true; } }
      X.stroke();
      X.setLineDash([]);
      disegnaAereoSito(X, v, k, proietta, via);
      X.restore();
    }
  };
  // evidenziazione sul globo: durante la scelta le nazioni scelte, altrimenti la nazione aperta
  // dopo le risposte: in oro chi accetta (o rompe), in rosso chi rifiuta; in volo restano in oro
  M.evidenziaImpero = (spot) => {
    if (!scelta) return spot != null ? new Set([spot]) : null;
    if (!scelta.voli) return { oro: scelta.sel, bianco: new Set([scelta.o]) };
    const oro = new Set(), rosso = new Set();
    for (const [x, v] of scelta.voli) (v.esito === false ? rosso : oro).add(x);
    return { oro, rosso, bianco: new Set([scelta.o]) };
  };

  // ---------- vista piatta come cartina fisica (Andrea 04/12: "come il globo, ma come una cartina normale") ----------
  // Stessa immagine del globo (img/terra-r.jpg) riproiettata una volta sola nella proiezione della mappa piatta,
  // sopra solo confini sottili, l'evidenza della nazione scelta e le bandierine: niente colori politici.
  let spotPiatto = null;
  const setSpotZ = M.setSpot;
  M.setSpot = function (o, ...resto) { spotPiatto = o; return setSpotZ.call(M, o, ...resto); };
  let texP = null;
  function texturaPiatta(pr) {
    if (texP?.pr === pr) return texP.pronta ? texP : null;
    const t = texP = { pr, pronta: false }, img = new Image();
    img.onload = () => {
      if (texP !== t) return;
      const SW = 2048, SH = 1024, src = document.createElement("canvas"); src.width = SW; src.height = SH;
      const sx = src.getContext("2d", { willReadFrequently: true }); sx.drawImage(img, 0, 0, SW, SH);
      const dati = sx.getImageData(0, 0, SW, SH).data;
      const [[x0, y0], [x1, y1]] = d3.geoPath(pr).bounds(G.settings.projection === "mercator" ? { type: "MultiPoint", coordinates: [[-180, -57], [180, 83]] } : { type: "Sphere" });
      const OW = 2048, sc = OW / (x1 - x0), OH = Math.round((y1 - y0) * sc);
      const out = document.createElement("canvas"); out.width = OW; out.height = OH;
      const ox = out.getContext("2d"), px = ox.createImageData(OW, OH), d = px.data;
      let riga = 0;
      (function pezzo() {
        if (texP !== t) return;
        const fino = Math.min(OH, riga + 180), centro = pr.translate()[0];
        for (; riga < fino; riga++) {
          const ll = pr.invert([centro, y0 + (riga + 0.5) / sc]);
          if (!ll || !Number.isFinite(ll[1]) || Math.abs(ll[1]) > 90) continue;
          const sin = (pr([-180, ll[1]])[0] - x0) * sc, des = (pr([180, ll[1]])[0] - x0) * sc;
          const da = Math.max(0, Math.ceil(sin - 0.5)), fi = Math.min(OW, Math.ceil(des - 0.5)), passo = SW / (des - sin);
          const v = Math.min(SH - 1, Math.max(0, Math.floor((90 - ll[1]) / 180 * SH)));
          for (let c = da; c < fi; c++) {
            const u = Math.min(SW - 1, Math.floor((c + 0.5 - sin) * passo)), i = (riga * OW + c) * 4, j = (v * SW + u) * 4;
            d[i] = dati[j]; d[i + 1] = dati[j + 1]; d[i + 2] = dati[j + 2]; d[i + 3] = 255;
          }
        }
        if (riga < OH) return setTimeout(pezzo, 0);
        ox.putImageData(px, 0, 0);
        Object.assign(t, { canvas: out, x: x0, y: y0, w: x1 - x0, h: y1 - y0, pronta: true });
        M.render();
      })();
    };
    img.src = "img/terra-r.jpg";
    return null;
  }
  // Cartina nitida anche da vicino (Andrea 04/12, "guarda cosa si crea": da vicino si sgranava). Sulla cartina rettangolare
  // la longitudine è lineare e la latitudine no: l'immagine (equirettangolare) si disegna a strisce orizzontali sottili,
  // ognuna al suo posto. Da lontano l'immagine intera (img/terra-r.jpg, 4096 px); da vicino i tasselli del globo
  // (img/rilievo/<L>/<x>-<y>.jpg: livello 3 = 15 px/grado, 4 = 30, 5 = 60), caricati solo dove si guarda.
  const fondoImg = new Image(); let fondoOk = false;
  fondoImg.onload = () => { fondoOk = true; M.render(); };
  fondoImg.src = "img/terra-r.jpg";
  const TASP = new Map();
  function tasselloP(L, i, j) {
    const key = L + "/" + i + "-" + j;
    let t = TASP.get(key);
    if (!t) {
      t = { img: new Image(), ok: false };
      t.img.onload = () => { t.ok = true; M.render(); };
      t.img.src = "img/rilievo/" + key + ".jpg";
      TASP.set(key, t);
      if (TASP.size > 200) TASP.delete(TASP.keys().next().value);
    }
    return t;
  }
  // disegna la fascia di immagine tra le longitudini lo0..lo1 e le latitudini la0 (nord)..la1 (sud), a strisce
  function strisce(X, img, sx, sy, sw, sh, lo0, lo1, la0, la1, pr, passo) {
    const xa = pr([lo0, 0])[0], xb = pr([lo1, 0])[0];
    const yLat = (la) => pr([0, Math.max(-85, Math.min(85, la))])[1];
    const n = Math.max(1, Math.ceil(sh / passo));
    for (let q = 0; q < n; q++) {
      const r0 = sy + (q * sh) / n, r1 = sy + ((q + 1) * sh) / n;
      const lt = la0 + ((r0 - sy) / sh) * (la1 - la0), lb = la0 + ((r1 - sy) / sh) * (la1 - la0);
      if (lt < -86 || lb > 86) continue;
      const yt = yLat(lt), yb = yLat(lb);
      X.drawImage(img, sx, r0, sw, r1 - r0, xa, yt, xb - xa + 0.4, yb - yt + 0.4);
    }
  }
  function cartinaFisica(X, k, v) {
    const pr = M.proiezionePiatta(), xl = (lon) => pr([lon, 0])[0];
    const pxGrado = ((xl(180) - xl(-180)) / 360) * k * (window.devicePixelRatio || 1);
    // zona visibile in gradi
    const lonDi = (x) => -180 + ((x - xl(-180)) / (xl(180) - xl(-180))) * 360;
    const latDi = (y) => pr.invert([xl(0), y])[1];
    const L0 = Math.max(-180, lonDi(v.x)), L1 = Math.min(180, lonDi(v.x + v.w));
    const N = Math.min(85, latDi(v.y)), S = Math.max(-85, latDi(v.y + v.h));
    let pieno = false;
    if (pxGrado > 13) {
      const L = pxGrado > 40 ? 5 : pxGrado > 20 ? 4 : 3, nx = 2 ** L, ny = 2 ** (L - 1), tw = 360 / nx, th = 180 / ny;
      const i0 = Math.max(0, Math.floor((L0 + 180) / tw)), i1 = Math.min(nx - 1, Math.floor((L1 + 180) / tw));
      const j0 = Math.max(0, Math.floor((90 - N) / th)), j1 = Math.min(ny - 1, Math.floor((90 - S) / th));
      // finché i tasselli non arrivano sotto resta l'immagine intera
      const lista = [];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) lista.push([i, j, tasselloP(L, i, j)]);
      pieno = lista.length && lista.every(([, , t]) => t.ok);
      if (!pieno && fondoOk) disegnaFondo();
      for (const [i, j, t] of lista) if (t.ok) strisce(X, t.img, 0, 0, 675, 675, -180 + i * tw, -180 + (i + 1) * tw, 90 - j * th, 90 - (j + 1) * th, pr, 12);
      return;
    }
    if (fondoOk) disegnaFondo();
    function disegnaFondo() {
      // solo la parte visibile dell'immagine intera
      const W = fondoImg.width, H = fondoImg.height;
      const c0 = Math.max(0, Math.floor(((L0 + 180) / 360) * W) - 2), c1 = Math.min(W, Math.ceil(((L1 + 180) / 360) * W) + 2);
      const r0 = Math.max(0, Math.floor(((90 - N) / 180) * H) - 2), r1 = Math.min(H, Math.ceil(((90 - S) / 180) * H) + 2);
      if (c1 <= c0 || r1 <= r0) return;
      strisce(X, fondoImg, c0, r0, c1 - c0, r1 - r0, -180 + (c0 / W) * 360, -180 + (c1 / W) * 360, 90 - (r0 / H) * 180, 90 - (r1 / H) * 180, pr, 6);
    }
  }
  // Ai lati il mondo continua (Andrea 04/12, "proviamo la 1"): a sinistra e a destra si ridisegna la cartina spostata di
  // un giro intero, un po' più scura; serve solo da contorno, i clic restano sulla cartina vera al centro.
  M.disegnaPiatto = (X, k, v) => {
    const mare = X.createLinearGradient(0, v.y, 0, v.y + v.h);
    mare.addColorStop(0, "#0b1426"); mare.addColorStop(0.5, "#10203a"); mare.addColorStop(1, "#0b1426");
    X.save(); X.fillStyle = mare; X.fillRect(v.x - 1, v.y - 1, v.w + 2, v.h + 2); X.restore();
    const prq = M.proiezionePiatta(), bx0 = prq([-180, 0])[0], Wm = prq([180, 0])[0] - bx0;
    for (const off of [-Wm, Wm]) {
      if (v.x + v.w < bx0 + off || v.x > bx0 + off + Wm) continue;
      X.save(); X.translate(off, 0);
      mondoPiatto(X, k, { x: v.x - off, y: v.y, w: v.w, h: v.h }, true);
      X.restore();
    }
    mondoPiatto(X, k, v, false);
  };
  function mondoPiatto(X, k, { x, y, w, h }, copia) {
    const own = G.state.owner;
    X.save();
    // tutto resta dentro il rettangolo della cartina (Andrea 04/12: confini e Groenlandia uscivano dai bordi)
    const prq = M.proiezionePiatta(), [bx0, by0] = prq([-180, 83]), [bx1, by1] = prq([180, -57]);
    X.beginPath(); X.rect(bx0, by0, bx1 - bx0, by1 - by0); X.clip();
    X.imageSmoothingQuality = "high";
    cartinaFisica(X, k, { x, y, w, h });
    const tex = fondoOk;
    X.lineJoin = "round";
    const ids = Object.keys(own).filter((id) => M.idVisibile(id) === id);
    const di = (lista, contorno) => { for (const id of lista) { const p = M.contornoVisibile(id); if (p) { if (contorno) X.stroke(p); else X.fill(p); } } };
    const diNazioni = (set) => ids.filter((id) => set.has(own[id]));
    // finché la cartina non è pronta le terre restano visibili in un colore neutro
    if (!tex) { X.fillStyle = "#3d5a3a"; di(ids, false); }
    // confini: sottili e chiari, come sul globo
    X.strokeStyle = "rgba(255,255,255,0.45)"; X.lineWidth = 0.7 / k; di(ids, true);
    // nazione toccata / scelta in corso: stessi colori del globo (oro, bianco, rosso)
    const ev = M.evidenziaImpero?.(spotPiatto);
    if (ev) {
      const g = ev instanceof Set ? { oro: ev } : ev;
      if (g.oro?.size) { const l = diNazioni(g.oro); X.fillStyle = "rgba(240,181,74,0.32)"; di(l, false); X.strokeStyle = "#f0b54a"; X.lineWidth = 2 / k; di(l, true); }
      if (g.rosso?.size) { const l = diNazioni(g.rosso); X.fillStyle = "rgba(217,68,47,0.32)"; di(l, false); X.strokeStyle = "#ff6b55"; X.lineWidth = 2 / k; di(l, true); }
      if (g.bianco?.size) { X.strokeStyle = "#ffffff"; X.lineWidth = 2.4 / k; di(diNazioni(g.bianco), true); }
    }
    // sfida in corso: chi attacca in rosso, chi difende in blu
    const f = M.fightOwners?.() || M.annuncioOwners?.();
    if (f) {
      X.lineWidth = 2.4 / k;
      X.strokeStyle = "#ff5a47"; di(diNazioni(new Set([f[0]])), true);
      X.strokeStyle = "#5b9bff"; di(diNazioni(new Set([f[1]])), true);
    }
    // bandierine: una per nazione, sulla capitale; le più grandi prima, quelle che si sovrappongono si saltano
    const occ = [], FW = 18 / k, FH = 12 / k, ASTA = 10 / k;
    const nazioni = G.owners().map((o) => ({ o, n: G.ownedBy(o).length })).sort((a, b) => b.n - a.n);
    for (const { o } of nazioni) {
      const cap = G.capital?.(o), id = cap && own[cap] === o ? cap : G.ownedBy(o)[0];
      const pt = id && M.labelOf(M.idVisibile(id));
      if (!pt) continue;
      const e = M.flagEntry(G.flagSrc(o));
      if (!e.ready) continue;
      const box = [pt[0] - 1 / k, pt[1] - ASTA - 1 / k, pt[0] + FW + 2 / k, pt[1]];
      if (box[2] < x || box[0] > x + w || box[3] < y || box[1] > y + h) continue;
      if (occ.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
      occ.push(box);
      X.fillStyle = "rgba(0,0,0,0.35)"; X.beginPath(); X.ellipse(pt[0], pt[1], 2.5 / k, 1 / k, 0, 0, 2 * Math.PI); X.fill();
      X.strokeStyle = "#d8dde3"; X.lineWidth = 1.2 / k; X.beginPath(); X.moveTo(pt[0], pt[1]); X.lineTo(pt[0], pt[1] - ASTA); X.stroke();
      const r = M.fitFlag(e.img, pt[0] + 0.6 / k, pt[1] - ASTA, FW, FH);
      X.drawImage(e.lods?.[256] || e.img, ...r);
      X.strokeStyle = "rgba(0,0,0,0.5)"; X.lineWidth = 0.6 / k; X.strokeRect(...r);
    }
    if (copia) { X.fillStyle = "rgba(6,10,20,0.35)"; X.fillRect(bx0, by0, bx1 - bx0, by1 - by0); }
    X.restore();
  }

  // ---------- avviso breve in alto ----------
  const avvisoEl = el("div", "zavviso"); avvisoEl.hidden = true; document.body.append(avvisoEl);
  let avvisoT = 0;
  function avviso(t) { avvisoEl.textContent = t; avvisoEl.hidden = false; avvisoEl.classList.remove("scatta"); void avvisoEl.offsetWidth; avvisoEl.classList.add("scatta"); clearTimeout(avvisoT); avvisoT = setTimeout(() => { avvisoEl.hidden = true; }, 3500); }

  // ---------- avvio ----------
  G.newGame("storia");
  // stesse regole di battaglia del live vero: somma dei 3 dadi × forza (senza, la forza quasi non contava)
  if (window.GD_GENERA?.regoleLive) window.GD_GENERA.regoleLive(G);
  profilo();
  // immagine del profilo (Andrea 04/12): clic sul quadrato, scegli una foto; viene ritagliata quadrata e rimpicciolita.
  // Nel laboratorio resta solo in questo browser (localStorage), non va su nessun server.
  {
    const ava = document.getElementById("zpAva"), file = document.getElementById("zpFile"), CHIAVE = "zero-avatar";
    const mostra = (url) => { ava.textContent = ""; ava.style.backgroundImage = `url("${url}")`; ava.classList.add("foto"); };
    const salvata = localStorage.getItem(CHIAVE);
    if (salvata) mostra(salvata);
    ava.onclick = () => file.click();
    file.onchange = () => {
      const f = file.files?.[0]; file.value = "";
      if (!f || !f.type.startsWith("image/")) return;
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        const L = 160, c = document.createElement("canvas"); c.width = c.height = L;
        const lato = Math.min(img.width, img.height);
        c.getContext("2d").drawImage(img, (img.width - lato) / 2, (img.height - lato) / 2, lato, lato, 0, 0, L, L);
        URL.revokeObjectURL(url);
        const dati = c.toDataURL("image/jpeg", 0.85);
        try { localStorage.setItem(CHIAVE, dati); } catch {}
        mostra(dati);
      };
      img.onerror = () => { URL.revokeObjectURL(url); avviso("Immagine non valida"); };
      img.src = url;
    };
  }
  G.settings.allyDice = true; // dadi degli alleati: nel motore sono spenti di base
  G.settings.stallo = 0; // Andrea 04/12: niente stallo, ogni vittoria di chi attacca è una conquista
  G.buildAdj();
  G.settings.projection = "mercator"; // Andrea 04/12: cartina rettangolare, come quella di scuola
  M.copriSchermo = () => true;
  M.init(document.getElementById("map"), (id) => apri(id, true), null);
  M.setHover = () => {};
  M.bandieraGlobo = () => true; // bandierine su tutti i territori, non solo sulle isole
  if (window.GD_SIMBOLI) window.GD_SIMBOLI.set(false); // niente feste e animazioni
  document.getElementById("zOra").onclick = () => { programma(); sfida(); };
  // cambio visuale (Andrea 04/12): Globo | Mappa, la scelta attiva in oro
  {
    const vista = document.getElementById("zVista");
    const segna = () => { const g = !!window.GD_GLOBO?.on; for (const x of vista.children) x.classList.toggle("on", (x.dataset.v === "globo") === g); };
    vista.onclick = (e) => {
      const v = e.target.closest("button")?.dataset.v;
      if (!v || !window.GD_GLOBO) return;
      if ((v === "globo") !== !!GD_GLOBO.on) GD_GLOBO.set(v === "globo");
      segna();
    };
    segna();
  }

  // accanto al logo: pallino rosso, stagione, data del mondo (una sfida = un mese) e ora vera
  const due = (n) => String(n).padStart(2, "0");
  const testo = el("span"), stagione = el("b");
  let EN = false;
  try { EN = (localStorage.getItem("alea.lang") || (/^it/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
  fetch("dati/ultimo.json").then((r) => r.json()).then((u) => { if (u.stagione) stagione.textContent = (EN ? "Season " : "Stagione ") + u.stagione; }).catch(() => {});
  document.getElementById("zData").replaceChildren(el("i", "zrec"), stagione, testo);
  const scriviData = () => { const ora = new Date(); testo.textContent = `${due((mesi % 12) + 1)}/${2026 + Math.floor(mesi / 12)} ${due(ora.getHours())}:${due(ora.getMinutes())}:${due(ora.getSeconds())}`; };
  scriviData(); setInterval(scriviData, 1000);
  window.addEventListener("zero:sfida", () => { mesi++; scriviData(); });

  // bandiere pronte prima di mostrare il mondo (al massimo 6 s)
  const srcs = new Set();
  for (const o of G.owners()) { const s = G.flagSrc(o); if (s) srcs.add(s); }
  const pronta = (s) => new Promise((r) => { const e = M.flagEntry ? M.flagEntry(s) : null, i = e ? e.img : new Image(); if (e && e.ready) return r(); if (!e) i.src = s; i.addEventListener("load", r); i.addEventListener("error", r); });
  Promise.race([Promise.all([...srcs].map(pronta)), pausa(6000)]).then(() => { storiaItalia(); M.rebuild(); if (window.GD_GLOBO) GD_GLOBO.set(true); programma(); });

  // laboratorio: l'Italia ha già fatto 5 battaglie e le ha vinte tutte (si ritirano i dadi finché vince lei)
  function storiaItalia() {
    for (const [a, d] of [["ITA", "FRA"], ["AUT", "ITA"], ["ITA", "CHE"], ["ITA", "SVN"], ["FRA", "ITA"]]) {
      if (G.state.owner[a] == null || G.state.owner[d] == null || G.state.owner[a] === G.state.owner[d]) continue;
      const f = G.pickFight({ a, d });
      if (!f) continue;
      const itaA = G.state.owner[a] === G.state.owner.ITA;
      let r = G.roll(f);
      for (let i = 0; i < 200 && (r.winner === "a") !== itaA; i++) r = G.roll(f);
      if (r.winner === "a") G.apply(f, r);
      window.dispatchEvent(new Event("zero:sfida"));
    }
  }
})();
