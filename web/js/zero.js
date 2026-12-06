// Ripartenza da zero (Andrea 04/12): solo il globo col mondo 2026 e due nazioni che si sfidano ogni 3 minuti.
// Nessuna API, nessun menu: i pezzi si aggiungono uno alla volta, dopo il suo OK.
// Le azioni sono simulate in pagina (monete finte, 250 a testa): servono a provare il flusso, non toccano il server.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map;
  // Live (Andrea 05/12): di base la pagina gioca nel mondo vero (dati/ultimo.json, /api: sfide, monete, scommesse condivisi,
  // web/js/zero-live.js). Con ?sim resta la simulazione del laboratorio: mondo, sfide e monete solo in questa pagina.
  const LIVE = !/[?&]sim/.test(location.search);
  const LAB = /^(127\.0\.0\.1|localhost)$/.test(location.hostname); // pulsanti del laboratorio e voce edge-tts solo in locale
  window.ZERO_LIVE = LIVE;
  const CADENZA = 210000, ANNUNCIO = 6000, ESITO = 6000;
  // costi di prova (da decidere con Andrea)
  const COSTO = { alleanza: 20, isola: 20, attacco: 50, unione: 200 }, PASSO_MONETE = [10, 50, 100, 250], MIN_MONETE = 10, DURATA = 5;
  // nessun tetto di monete (Andrea 04/12), ma l effetto rende sempre meno: 10 monete +5%, 40 +10%, 100 +16%, 250 +25%.
  // È un boost a tempo: dura DURATA sfide, poi sparisce (valori di prova, da decidere)
  const effetto = (m) => 0.05 * Math.sqrt(m / 10);
  const box = document.getElementById("zSfida"), scheda = document.getElementById("zScheda"), velo = document.getElementById("zVelo");
  let timer = null, inCorso = false, aperta = null, monete = 10000, scelta = null, mesi = 0;
  // profilo in alto a destra (Andrea 04/12): livello e monete; nel laboratorio XP di prova
  let xp = 1200;
  const API = () => window.ZERO_API; // collegamento al server (web/js/zero-live.js), solo nel Live
  function profilo() {
    if (LIVE && API()?.io) { monete = API().monete(); xp = API().xp(); }
    const L = window.AM_LIVELLI, st = L ? L.stato(xp) : { livello: 1, da: 0, a: null };
    document.getElementById("zpLv").textContent = st.livello;
    document.getElementById("zpBar").style.width = st.a == null ? "100%" : `${Math.round(((xp - st.da) / (st.a - st.da)) * 100)}%`;
    document.getElementById("zpMon").textContent = monete.toLocaleString("it-IT");
  }
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo != null) e.textContent = testo; return e; };
  const bottone = (cls, testo, fn) => { const b = el("button", cls, testo); b.type = "button"; if (fn) b.onclick = fn; return b; };
  const bandiera = (o, cls) => { const src = G.flagSrc(o); if (!src) return el("span"); const i = el("img", cls); i.src = src; i.alt = ""; i.dataset.paese = o; return i; };
  const regioni = window.GD_REGIONI_VISIBILI;
  const fmtPop = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2).replace(".", ",") + " Mld" : n >= 1e6 ? Math.round(n / 1e6) + " M" : Math.round(n / 1e3) + " k");
  const fmtN = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  const regime = (o) => (G.isNs && G.isNs(o) ? "Regime nazionalsocialista" : G.govInfo(G.gov(o)).n || "");
  const nomi = (set) => [...set].map((o) => G.name(o)).join(", ");

  // forza: Sostieni la alza, Crea disordini la abbassa (vale anche per i dadi delle sfide)
  const spinte = []; // { o, d (variazione), fino (mese del mondo in cui finisce) }
  const spinta = (o) => spinte.filter((x) => x.o === o && x.fino > mesi).reduce((t, x) => t + x.d, 0);
  const molt0 = G.multiplier.bind(G);
  if (!LIVE) G.multiplier = (o, role) => Math.round(molt0(o, role) * (1 + bonusRisorse(o)) * Math.max(0.5, 1 + spinta(o)) * 100) / 100;
  // ---------- risorse in percentuale (Andrea 05/12) ----------
  // Ogni territorio ha la sua quota della produzione mondiale (valori reali approssimati, ordine di grandezza); la quota
  // di una nazione è la somma dei suoi territori, quindi cambia con le conquiste. Forza: +1% ogni 5 punti di quota
  // mondiale sommati (massimo +10%). Alleanze: due alleati si scambiano in automatico le risorse che all'altro mancano
  // (sotto l'1%): +1% di forza per ogni risorsa ricevuta (massimo +4%). Valori provvisori.
  const QUOTE_RIS = Object.fromEntries(Object.entries({
    petrolio: "USA 15 SAU 11 RUS 11 CAN 6 IRQ 5 CHN 5 ARE 4 IRN 4 BRA 4 KWT 3 NOR 2 KAZ 2 MEX 2 QAT 2 NGA 1.5 LBY 1.3 DZA 1.3 AGO 1.2 OMN 1 VEN 0.8 COL 0.8 GBR 0.7 AZE 0.7",
    gas: "USA 25 RUS 15 IRN 6 CHN 5.6 CAN 4.5 QAT 4.4 AUS 3.8 NOR 3 SAU 2.8 DZA 2.4 TKM 2 MYS 1.8 EGY 1.5 IDN 1.5 ARE 1.4 UZB 1.2 ARG 1 NGA 1 OMN 1 AZE 0.9",
    cereali: "CHN 21 USA 15 IND 11 RUS 5 BRA 5 IDN 3 ARG 3 UKR 2.5 FRA 2 CAN 2 BGD 2 VNM 1.6 PAK 1.6 DEU 1.5 AUS 1.5 TUR 1.3 MEX 1.2 THA 1.2 MMR 1 POL 1 EGY 0.8",
    uranio: "KAZ 43 CAN 15 NAM 11 AUS 8 UZB 7 RUS 5 NER 4 CHN 3 IND 1 UKR 1 ZAF 0.5 USA 0.5",
    minerali: "CHN 40 COD 15 AUS 12 CHL 7 IDN 4 MMR 4 USA 4 ARG 3 ZWE 2 BRA 2 RUS 2 ZAF 2 MDG 1 PHL 1 BOL 1",
    acqua: "BRA 15 RUS 10 CAN 7 USA 6.5 CHN 6.5 COL 5 IDN 4.6 PER 4.4 IND 3.6 COD 2.8 VEN 2.8 BGD 2.8 MMR 2.3 CHL 2 PNG 1.8 NOR 0.9",
  }).map(([k, t]) => { const m = {}, a = t.split(" "); for (let i = 0; i < a.length; i += 2) m[a[i]] = Number(a[i + 1]); return [k, m]; }));
  const NOMI_RIS = { petrolio: "Petrolio", gas: "Gas", cereali: "Cereali", uranio: "Uranio", minerali: "Minerali critici", acqua: "Acqua dolce" };
  const COL_RIS = { petrolio: "#8a8f98", gas: "#4cc9f0", cereali: "#f2c14e", uranio: "#7bd88f", minerali: "#b388ff", acqua: "#5fa8ff" };
  const SOGLIA_RIS = 1; // sotto l'1% la risorsa "manca"
  function quotaRis(o) {
    const q = {}; for (const k in QUOTE_RIS) q[k] = 0;
    for (const id of G.ownedBy(o)) for (const k in QUOTE_RIS) q[k] += QUOTE_RIS[k][id] || 0;
    return q;
  }
  // cosa riceve o dagli alleati: per ogni risorsa che gli manca, l'alleato che ne ha di più
  function scambiRis(o) {
    const mia = quotaRis(o), out = new Map();
    for (const a of (G.allies?.(o) || []).filter((x) => G.ownedBy(x).length)) {
      const sua = quotaRis(a);
      for (const k in sua) if (mia[k] < SOGLIA_RIS && sua[k] >= SOGLIA_RIS && (!out.has(k) || out.get(k).pct < sua[k])) out.set(k, { da: a, pct: sua[k] });
    }
    return out;
  }
  // cosa porterebbe x a o (risorse che a o mancano): serve per scegliere gli alleati
  function portaRis(o, x) {
    const mia = quotaRis(o), sua = quotaRis(x);
    return Object.keys(sua).filter((k) => mia[k] < SOGLIA_RIS && sua[k] >= SOGLIA_RIS).sort((a, b) => sua[b] - sua[a]).map((k) => ({ k, pct: sua[k] }));
  }
  // strato Risorse sul globo e sulla Mappa (Andrea 05/12)
  let stratoRis = false;
  const legendaRis = el("div", "zlegris"); legendaRis.hidden = true;
  legendaRis.append(el("span", "zsetich", "Risorse"));
  for (const k in NOMI_RIS) { const r = el("span", "zsrisc"); r.style.setProperty("--c", COL_RIS[k]); r.append(el("i"), el("span", null, NOMI_RIS[k])); legendaRis.append(r); }
  legendaRis.append(el("span", "zlegnota", "Colore della risorsa principale della regione. Tocca una regione per le percentuali"));
  document.body.append(legendaRis);
  const PER_TERR = {}; // territorio → [[risorsa, quota]]
  for (const k in QUOTE_RIS) for (const id in QUOTE_RIS[k]) (PER_TERR[id] ||= []).push([k, QUOTE_RIS[k][id]]);
  for (const id in PER_TERR) PER_TERR[id].sort((a, b) => b[1] - a[1]);
  function disegnaRisorse(X, forma, u) {
    if (!stratoRis) return;
    X.save(); X.lineJoin = "round";
    for (const id in PER_TERR) {
      const f = forma(id); if (!f) continue;
      const c = COL_RIS[PER_TERR[id][0][0]];
      X.globalAlpha = 0.38; X.fillStyle = c; X.fill(f);
      X.globalAlpha = 0.95; X.strokeStyle = c; X.lineWidth = 1.6 * u; X.stroke(f);
    }
    X.restore();
  }
  function bonusRisorse(o) {
    const q = quotaRis(o), tot = Object.values(q).reduce((t, v) => t + v, 0);
    return Math.min(0.10, tot / 5 / 100) + Math.min(0.04, scambiRis(o).size * 0.01);
  }
  const fmtPct = (v) => (v >= 1 ? String(Math.round(v)) : String(Math.round(v * 10) / 10).replace(".", ",")) + "%";
  if (!LIVE) G.risMod = () => 1; // nel laboratorio le risorse contano solo qui (niente doppio bonus dal motore)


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
  if (!LIVE) G.helpers = (f) => { if (!f?.d) return []; escludi2 = () => true; return vicinoAlFronte(f, new Set([...(G.allies(f.do) || []), ...(G.alleatiDifesa?.(f.do) || [])]), f.ao); };
  // chi attacca: i suoi alleati vicini al fronte, senza trattati con chi difende
  if (!LIVE) G.helpersA = (f) => { if (!f?.d) return []; escludi2 = (x) => !G.blocks(x, f.do); return vicinoAlFronte(f, new Set(G.allies(f.ao) || []), f.do); };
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
  // dado 3D nello stile del logo (Andrea 05/12): corpo blu notte con filo oro, puntini rossi per chi attacca e blu per chi
  // difende; sei facce vere (opposte fanno 7), il lancio è una rotazione con giri interi che finisce sulla faccia uscita
  const FACCE_DADO = [[1, "rotateY(0deg)"], [6, "rotateY(180deg)"], [2, "rotateY(90deg)"], [5, "rotateY(-90deg)"], [3, "rotateX(90deg)"], [4, "rotateX(-90deg)"]];
  const POSA = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
  function dado(cls) {
    const d = el("span", "zbdado" + (cls ? " " + cls : "")), cubo = el("span", "zcubo");
    for (const [v, t] of FACCE_DADO) {
      const f = el("span", "zfac"); f.style.setProperty("--r", t);
      for (let i = 1; i <= 9; i++) f.append(el("i", PUNTI_DADO[v].includes(i) ? "on" : null));
      cubo.append(f);
    }
    d.append(cubo);
    return d;
  }
  // gira il cubo sulla faccia v (giri = rotazione in più, multipli di 360: stessa faccia, ma ci arriva girando)
  function faccia(e, v, gx = 0, gy = 0) { const [x, y] = POSA[v] || POSA[1]; e.firstChild.style.transform = `rotateX(${x + gx}deg) rotateY(${y + gy}deg)`; }
  const punti = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(".", ",");
  function lato(o, colore, forza) {
    const d = el("div", "zblato " + colore), nome = el("div", "zbnaz");
    nome.append(bandiera(o), el("b", null, G.name(o))); nome.dataset.paese = o;
    const mod = window.ZERO_MOD?.(o) || 1;
    d.append(nome, el("div", "zbfz" + (mod > 1.001 ? " su" : mod < 0.999 ? " giu" : ""), "forza ×" + fmtN(forza ?? G.multiplier(o, colore === "blu" ? "d" : "a"))));
    return d;
  }
  async function lanciaDadi(cont, valori, alleato, tieni, chi, finiti) {
    // lancio (Andrea 05/12): i dadi cadono dall'alto girando su sé stessi, rimbalzano e si fermano sulla faccia uscita,
    // uno dopo l'altro di poco; sotto un'ombra che si stringe quando toccano il riquadro
    const tutti = [...valori, ...(alleato || [])];
    const els = tutti.map((_, i) => dado(i >= valori.length ? "alleato" : null));
    // Andrea 04/12 ("come capisco chi è di chi?"): i dadi degli alleati vanno su una riga a parte, ognuno con sotto la bandiera
    // e il nome dell'alleato che l'ha tirato
    const n = valori.length, riga = el("div", "zballeati");
    for (let i = n; i < els.length; i++) {
      const o = chi?.[i - n], c = el("span", "zbal");
      c.title = o ? G.name(o) : "";
      c.append(els[i], o ? bandiera(o, "zbalb") : el("span"), el("span", "zbaln", o ? G.name(o) : ""));
      riga.append(c);
    }
    const caso = () => Math.floor(Math.random() * 360);
    for (const e of els) { e.firstChild.style.transition = "none"; e.firstChild.style.transform = `rotateX(${caso()}deg) rotateY(${caso()}deg)`; }
    cont.replaceChildren(...els.slice(0, n), ...(els.length > n ? [riga] : []));
    void cont.offsetWidth;
    const DUR = 1150, PASSO = 120;
    els.forEach((e, i) => {
      const segno = () => (Math.random() < 0.5 ? -1 : 1), gx = segno() * (2 + Math.floor(Math.random() * 2)) * 360, gy = segno() * (1 + Math.floor(Math.random() * 2)) * 360;
      e.style.animationDelay = `${i * PASSO}ms`;
      e.firstChild.style.transition = `transform ${DUR}ms cubic-bezier(0.15, 0.75, 0.25, 1) ${i * PASSO}ms`;
      e.classList.add("lancia");
      faccia(e, tutti[i], gx, gy);
    });
    // Andrea 06/12: il totale compare appena si ferma il terzo dado del paese (gli alleati possono finire dopo)
    const fineTre = pausa(DUR + (n - 1) * PASSO + 40).then(() => finiti?.());
    await pausa(DUR + (els.length - 1) * PASSO + 120);
    await fineTre;
    for (const e of els) { e.classList.remove("lancia"); e.classList.add("fermo"); }
    // il dado scartato (il più basso, se il dado alleato è più alto) si spegne
    if (tieni) els.forEach((e, i) => { if (!tieni[i]) (i >= n ? e.parentNode : e).classList.add("scartato"); });
  }
  // punti a coppie (Andrea 06/12): sul dado che vince la sua coppia "+differenza", gli altri si spengono
  async function segnaCoppie(dA, dD, r, pari) { // pari: lancio finito in parità, sul globo non salta nessun mezzo
    const a = [...dA.querySelectorAll(":scope > .zbdado")], d = [...dD.querySelectorAll(":scope > .zbdado")];
    for (let i = 0; i < Math.min(a.length, d.length, r.A.length, r.D.length); i++) {
      if (i) await pausa(380);
      const x = r.A[i], y = r.D[i], v = Math.abs(x - y);
      const [su, giu] = x > y ? [a[i], d[i]] : y > x ? [d[i], a[i]] : [null, null];
      if (su) { su.append(el("span", "zbcoppia", "+" + v)); giu.classList.add("scartato"); if (!pari) window.GD_FX?.perdita?.(x > y ? "d" : "a"); } // sul globo salta un mezzo di chi perde la coppia
      else { a[i].classList.add("scartato"); d[i].classList.add("scartato"); }
    }
  }
  // il punteggio sale da 0 al totale in poco meno di un secondo
  function conta(e, fine) {
    return new Promise((ok) => {
      const t0 = performance.now(), dur = 350;
      const passo = (t) => { const k = Math.min(1, (t - t0) / dur), v = fine * (1 - (1 - k) ** 3); e.textContent = punti(v); if (k < 1) requestAnimationFrame(passo); else ok(); };
      requestAnimationFrame(passo);
    });
  }
  // srv (Live): la sfida l'ha già giocata il server; r = i suoi dadi, applica() cambia il mondo come ha deciso lui
  async function sfida(forzata, srv) {
    if (inCorso) return false;
    inCorso = true;
    try {
      const f = forzata || G.pickFight();
      if (!f) return false;
      window.dispatchEvent(new Event("zero:sfida")); // comincia un nuovo mese nel mondo
      if (aperta && !scelta) apri(null); // Andrea 06/12: la battaglia ha la precedenza, la scheda del paese si chiude
      M.setAnnuncio({ a: f.ao, d: f.do });
      // Andrea 04/12: zoom sul confine tra le due nazioni; carri, fanteria e jet si scontrano (scena del sito, web/js/battaglia.js)
      const r = srv ? srv.r : G.roll(f), vinceA = r.winner === "a";
      const pf = window.GD_FX?.puntiConfine?.(f.a, f.d)?.filter(Boolean);
      if (pf?.length === 2 && window.GD_GLOBO?.on) {
        const dist = d3.geoDistance(...pf);
        // Andrea 06/12 (mezzi nuovi): più vicino, si vedono il fronte e i due schieramenti; in mare restano in vista le due coste
        GD_GLOBO.versoCoordinate(pf, 1100, Math.max(6, Math.min(24, 0.7 / Math.max(dist, 0.029))));
      } else if (window.GD_GLOBO?.on) GD_GLOBO.verso([f.a, f.d], 1100);
      else if (pf?.length === 2) {
        // Mappa (Andrea 04/12): zoom sul tratto di confine, come sul globo
        const [p1, p2] = pf.map((ll) => M.project(ll)), mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
        const mezzo = Math.max(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 1.2, 7);
        M.focus([], 1100, { box: [mx - mezzo * 1.6, my - mezzo, mx + mezzo * 1.6, my + mezzo], top: 80, bottom: 260, maxZoom: 40 });
      } else M.focus([f.a, f.d], 1100, { top: 80, bottom: 260, maxZoom: 9 });
      M.setFight?.({ a: f.a, d: f.d });
      window.GD_FX?.inizio?.(f.a, f.d, { vinceA }); // l'esito è già deciso: la scena lo racconta
      // riga 1: i due nomi; riga 2: dadi | punteggio – punteggio | dadi; riga 3: esito
      const A = lato(f.ao, "rosso", srv?.ma), D = lato(f.do, "blu", srv?.md);
      const dA = el("div", "zbdadi rosso"), dD = el("div", "zbdadi blu");
      const pA = el("div", "zbpunti rosso", "–"), pD = el("div", "zbpunti blu", "–");
      for (const c of [dA, dD]) c.replaceChildren(dado("coperto"), dado("coperto"), dado("coperto"));
      // Andrea 06/12: punteggio sotto bandiera e nome; al centro i dadi a coppie (1 contro 1, 2 contro 2, 3 contro 3)
      A.append(pA); D.append(pD);
      const tab = el("div", "zbtab zbcoppie"); tab.append(dA, dD);
      const esito = el("div", "zbesito");
      esito.append(el("span", "zt", "Chi vincerà?"));
      if (!srv) esito.append(bottone("zpunta", "Punta"));
      box.className = "zsfida zbatt";
      const testa = el("div", "zbtesta2 zbtestabatt"); testa.append(A, tab, D); // dadi a coppie tra i due paesi
      // X per chiuderlo a mano (la battaglia continua, si nasconde solo il riquadro)
      const x = bottone("zx", "×", () => { box.hidden = true; }); x.setAttribute("aria-label", "Chiudi");
      box.replaceChildren(x, testa, esito); box.hidden = false;
      box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra");
      await pausa(srv ? 1500 : ANNUNCIO); // nel Live il riquadro della sfida era già in vista prima (zero-live.js)
      // dadi: i territori lampeggiano sul globo
      let acceso = true;
      const lampo = setInterval(() => { acceso = !acceso; M.setAnnuncio(acceso ? { a: f.ao, d: f.do } : null); }, 380);
      esito.replaceChildren(el("span", "zt", "Si tirano i dadi"));
      // Andrea 06/12: nel Live il pareggio non esiste, a punti uguali si rilanciano i dadi (lanci pari in r.rilanci)
      for (const x of r.rilanci || []) {
        const rx = { ...r, A: x.A, D: x.D };
        await Promise.all([lanciaDadi(dA, x.A, r.ax, r.ka, r.ahelp), lanciaDadi(dD, x.D, r.dx, r.kd, r.help)]);
        if (r.coppie) { await segnaCoppie(dA, dD, rx, true); await pausa(350); }
        await Promise.all([conta(pA, x.ta), conta(pD, x.td)]);
        esito.replaceChildren(el("b", null, "Pareggio: si rilanciano i dadi"));
        await pausa(1800);
        pA.textContent = pD.textContent = "–";
        esito.replaceChildren(el("span", "zt", "Si tirano di nuovo i dadi"));
      }
      await Promise.all([lanciaDadi(dA, r.A, r.ax, r.ka, r.ahelp), lanciaDadi(dD, r.D, r.dx, r.kd, r.help)]);
      clearInterval(lampo); M.setAnnuncio({ a: f.ao, d: f.do });
      // Andrea 06/12: prima la differenza di ogni coppia (una alla volta), poi il totale
      if (r.coppie || r.res?.length) { await segnaCoppie(dA, dD, r); await pausa(350); }
      await Promise.all([conta(pA, r.apts), conta(pD, r.dpts)]);
      (vinceA ? pA : pD).classList.add("vince"); (vinceA ? pD : pA).classList.add("perde");
      // Andrea 06/12 ("far capire meglio chi vince"): etichetta VINCE sotto il vincitore, l'altro si spegne
      if (r.winner !== "tie") { const [w, l] = vinceA ? [A, D] : [D, A]; w.classList.add("vincitore"); w.append(el("span", "zbvince", "Vince")); l.classList.add("sconfitto"); }
      esito.className = "zbesito " + (vinceA ? "rosso" : "blu");
      const rects = M.snapshot ? M.snapshot([f.a, f.d]) : null;
      const out = srv ? srv.applica() : r.winner !== "tie" ? G.apply(f, r) : null;
      if (out?.taken?.length) { M.rebuild(); if (rects && M.conquestFrom) M.conquestFrom(out.taken, out.prev, rects, 1000, { origine: vinceA ? f.a : f.d, contro: !vinceA }); }
      window.GD_FX?.esito?.({ taken: out ? out.taken : [], vinto: vinceA, elim: out?.elim });
      window.dispatchEvent(new CustomEvent("zero:esito", { detail: { a: f.ao, d: f.do, vinceA, presi: out?.taken?.length || 0, ids: out?.taken || [] } }));
      // Andrea 06/12: presa la capitale, passa di mano tutto il paese
      if (out?.capitale) { const [w, l] = vinceA ? [f.ao, f.do] : [f.do, f.ao]; esito.replaceChildren(el("b", null, `${maiusc(G.ar(G.name(w)))} prende la capitale: tutto il paese ${G.pa("di", G.name(l))} passa ${G.pa("a", G.name(w))}`)); }
      else if (!vinceA && out?.taken?.length) esito.replaceChildren(el("b", null, `${maiusc(G.ar(G.name(f.do)))} respinge l'attacco e conquista ${G.origName(out.taken[0])}`));
      else if (vinceA) esito.replaceChildren(el("b", null, out?.taken?.length ? `${G.name(f.ao)} conquista il territorio` : `${G.name(f.ao)} vince ma non sfonda: il confine regge`)); // stallo del live: vittoria senza conquista
      else esito.replaceChildren(el("b", null, r.winner === "tie" ? `Pareggio: ${G.name(f.do)} resiste` : `${G.name(f.do)} resiste`));
      M.setAnnuncio(null); if (!out?.taken?.length) M.rebuild(); // dopo una conquista il ridisegno lo fa già l animazione
      if (aperta && !scelta) apri(aperta); // durante la scelta la tendina non si ridisegna (il clic andrebbe alla scelta)
      await pausa(ESITO);
      box.hidden = true;
      window.GD_FX?.stop?.(); M.setFight?.(null);
      return true;
    } finally { inCorso = false; }
  }
  function programma() { clearInterval(timer); timer = setInterval(sfida, CADENZA); }

  // Andrea 06/12: in ogni riquadro, toccando bandiera o nome di un paese si va sul suo territorio (con la sua scheda).
  // Vale per [data-paese] e per il nome scritto subito dopo una bandiera; le righe della stagione lo fanno già da sole.
  document.addEventListener("click", (e) => {
    let t = e.target.closest?.("[data-paese]");
    if (!t && e.target.previousElementSibling?.dataset?.paese) t = e.target.previousElementSibling;
    if (!t || t.closest(".zstriga, .zstriass, #zLab, #labTempo")) return;
    const o = t.dataset.paese;
    if (!G.ownedBy(o).length) return;
    e.preventDefault(); e.stopPropagation();
    const ids = G.ownedBy(o);
    if (inCorso) { if (window.GD_GLOBO?.on) GD_GLOBO.verso(ids, 900); else M.focus(ids, 900, { top: 80, bottom: 80 }); return; } // durante la battaglia solo lo zoom
    const cap = G.capital?.(o); apri(cap && G.state.owner[cap] === o ? cap : ids[0], true);
  }, true);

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
    for (const [k, v] of [[ter === 1 ? "Territorio" : "Territori", String(ter)], [t.pop === 1 ? "Abitante" : "Abitanti", fmtPop(t.pop)], ["Forza", "×" + fmtN(Math.round(G.multiplier(o) * (window.ZERO_MOD?.(o) || 1) * 100) / 100)]]) {
      const c = el("div"), b = el("b", null, v), mod = k === "Forza" ? window.ZERO_MOD?.(o) || 1 : 1;
      if (mod > 1.001) b.className = "su"; else if (mod < 0.999) b.className = "giu";
      c.append(el("span", null, k), b);
      if (mod !== 1) c.append(el("em", "zsmod" + (mod > 1 ? " su" : " giu"), window.ZERO_MOD_TESTO(o)));
      num.append(c);
    }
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
      const da = [...scambiRis(o)].filter(([, v]) => v.da === x).map(([k]) => NOMI_RIS[k].toLowerCase());
      if (da.length) { const t = el("span", "zsporta"); t.append("Ti dà ", el("b", null, da.join(", "))); r.append(t); }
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
    // riga Risorse (Andrea 05/12): le quote della nazione, poi quelle che arrivano dagli alleati, e quanto valgono in forza
    const risR = el("div", "zsris"), qr = quotaRis(o), sc = scambiRis(o), bon = bonusRisorse(o);
    const testaR = el("div", "zsristesta");
    testaR.append(el("span", "zsetich", "Risorse"), el("span", "zsrisbon", bon > 0 ? "forza +" + Math.round(bon * 100) + "%" : ""));
    risR.append(testaR);
    const chips = el("div", "zsrischips");
    for (const k of Object.keys(qr).filter((k) => qr[k] > 0).sort((a, b) => qr[b] - qr[a])) {
      const c = el("span", "zsrisc"); c.style.setProperty("--c", COL_RIS[k]);
      c.append(el("i"), el("span", null, NOMI_RIS[k]), el("b", null, fmtPct(qr[k]))); chips.append(c);
    }
    for (const [k, v] of sc) {
      const c = el("span", "zsrisc scambio"); c.style.setProperty("--c", COL_RIS[k]); c.title = `${NOMI_RIS[k]} ${G.pa("da", G.name(v.da))}`;
      c.append(el("i"), el("span", null, NOMI_RIS[k]), el("em", null, "da " + G.name(v.da))); chips.append(c);
    }
    if (!chips.children.length) chips.append(el("span", "zsnessuno", "Nessuna"));
    risR.append(chips);
    const qui = PER_TERR[id] || PER_TERR[M.idVisibile(id)];
    if (qui && G.ownedBy(o).length > 1) {
      const rg = el("div", "zsrisreg");
      rg.append(el("span", "zsetich", "In " + G.origName(id)));
      const cc = el("div", "zsrischips");
      for (const [k, v] of qui) { const c = el("span", "zsrisc"); c.style.setProperty("--c", COL_RIS[k]); c.append(el("i"), el("span", null, NOMI_RIS[k]), el("b", null, fmtPct(v))); cc.append(c); }
      rg.append(cc); risR.append(rg);
    }
    const attivi = spinte.filter((x) => x.o === o && x.ev && x.fino > mesi);
    const eventiR = el("div", "zsalleati");
    if (attivi.length) {
      eventiR.append(el("span", "zsetich", "Eventi"));
      for (const x of attivi) {
        const r = el("div", "zsall zsev");
        r.append(el("span", x.d > 0 ? "su" : "giu", pct(x.d)), el("span", null, `${x.ev} in ${G.origName(x.regione)}${x.vicino ? " (vicino)" : ""}`), el("em", null, "ancora " + sfideN(x.fino - mesi)));
        eventiR.append(r);
      }
    }
    // Andrea 06/12: Alleati e Risorse a tendina, chiuse di partenza; nella testata quanti sono, un tocco apre e richiude
    const nRis = Object.keys(qr).filter((k) => qr[k] > 0).length + sc.size;
    tendina(alleati, "alleati", lista.length ? (lista.length === 1 ? "1 alleato" : `${lista.length} alleati`) : "Nessuno", !lista.length);
    tendina(risR, "risorse", (nRis ? (nRis === 1 ? "1 risorsa" : `${nRis} risorse`) : "Nessuna") + (Math.round(bon * 100) > 0 ? " · forza +" + Math.round(bon * 100) + "%" : ""), !nRis);
    scheda.replaceChildren(testa, num, alleati, risR, ...(attivi.length ? [eventiR] : []), stag, az, pannelloScelta, el("div", "zbfine"));
    scheda.classList.add("aperta");
  }

  // sezione a tendina della scheda: la prima riga (etichetta) diventa il pulsante, il resto si mostra solo da aperta.
  // Lo stato resta tra un ridisegno e l'altro della scheda (dopo una battaglia la scheda si ridisegna)
  const tendineAperte = new Set();
  function tendina(sez, chiave, riassunto, vuota) {
    const [capo, ...resto] = [...sez.children];
    if (vuota) { // niente da aprire: riga fissa con etichetta e "Nessuno"
      const riga = el("div", "zstbtn vuota"); riga.append(el("span", "zsetich", (capo.classList.contains("zsetich") ? capo : capo.querySelector(".zsetich") || capo).textContent), el("span", "zstriass2", riassunto));
      sez.classList.add("zstend"); sez.replaceChildren(riga); return;
    }
    const corpo = el("div", "zstcorpo"); corpo.append(...resto);
    const aperta0 = tendineAperte.has(chiave);
    const btn = bottone("zstbtn", null, () => {
      const ora = !sez.classList.contains("aperta");
      sez.classList.toggle("aperta", ora); btn.setAttribute("aria-expanded", String(ora));
      if (ora) tendineAperte.add(chiave); else tendineAperte.delete(chiave);
    });
    const etich = capo.classList.contains("zsetich") ? capo : capo.querySelector(".zsetich") || capo;
    btn.append(el("span", "zsetich", etich.textContent), el("span", "zstriass2", riassunto), el("span", "zstfreccia", "Apri"));
    btn.setAttribute("aria-expanded", String(aperta0));
    sez.classList.add("zstend"); sez.classList.toggle("aperta", aperta0);
    sez.replaceChildren(btn, corpo);
  }

  // ---------- box al centro: Aiuta / Ostacola ----------
  velo.onclick = (e) => { if (e.target === velo) chiudiBox(); };
  function chiudiBox() { velo.hidden = true; velo.replaceChildren(); }
  // X di un riquadro azione: chiude riquadro, scelta sul globo e scheda del paese
  function chiudiTutto() { if (scelta) fineScelta(); chiudiBox(); apri(null); }
  // stile sala operativa (Andrea 04/12): angoli dritti, filo dorato, righe separate da linee, costo a destra, monete in alto
  function boxCentro(cls, o, corpo, piede) {
    const b = el("div", "zbox " + cls), testa = el("div", "zbtesta");
    testa.append(bandiera(o), el("h2", null, G.name(o)), bottone("zx", "×", chiudiTutto)); // Andrea 05/12: la X chiude tutto, anche la scheda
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
    if (!LIVE && buone && alleatiVicini(o).size) voci.push(voce("Unisci", "Diventa una sola nazione con gli alleati confinanti che scegli", `${COSTO.unione} a nazione`, () => scegli(o, "unione")));
    boxCentro(buone ? "pro" : "contro", o, [sezione(buone ? "Aiuta" : "Ostacola"), ...voci]);
  }
  // Sostieni / Crea disordini: scegli quante monete, vedi subito la forza prima e dopo
  function dona(o, su) {
    let quante = PASSO_MONETE[0];
    const chips = el("div", "zbchips"), prima = G.multiplier(o), anteprima = el("div", "zbforza"), ok = bottone(su ? "zbok pro" : "zbok contro", "");
    const base = molt0(o) * (1 + bonusRisorse(o)), dopo = () => LIVE ? Math.round(prima * (1 + (su ? 1 : -1) * (window.GD_INTERVENTI?.bonusSostegno?.(quante) || 0)) * 100) / 100
      : Math.round(base * Math.max(0.5, 1 + spinta(o) + (su ? 1 : -1) * effetto(quante)) * 100) / 100;
    const MAX_LIVE = window.GD_INTERVENTI?.TIPI?.potenziamento?.max || 10000;
    const aggiorna = () => {
      for (const c of chips.children) if (c.dataset.v) c.classList.toggle("on", Number(c.dataset.v) === quante && !libero.value);
      libero.classList.toggle("on", !!libero.value);
      anteprima.replaceChildren(el("span", null, "Forza"), el("b", null, "×" + fmtN(prima)), el("i", null, "diventa"), el("b", su ? "su" : "giu", "×" + fmtN(dopo())), el("span", "zbdurata", `per ${DURATA} sfide`));
      const troppe = LIVE && quante > MAX_LIVE;
      ok.textContent = quante < MIN_MONETE ? `Minimo ${MIN_MONETE} monete` : troppe ? `Massimo ${MAX_LIVE} monete` : quante > monete ? "Monete insufficienti" : `Conferma ${quante} monete`;
      ok.disabled = quante < MIN_MONETE || quante > monete || troppe;
    };
    for (const v of PASSO_MONETE) { const c = bottone(null, String(v), () => { quante = v; libero.value = ""; aggiorna(); }); c.dataset.v = v; chips.append(c); }
    // importo a scelta (Andrea 04/12): quinta casella dove scrivere il numero
    const libero = el("input", "zblibero"); libero.type = "number"; libero.min = MIN_MONETE; libero.step = 1; libero.inputMode = "numeric"; libero.placeholder = "Altro"; libero.setAttribute("aria-label", "Altro importo");
    libero.oninput = () => { quante = libero.value ? Math.max(0, Math.floor(Number(libero.value) || 0)) : PASSO_MONETE[0]; aggiorna(); };
    chips.append(libero);
    ok.onclick = async () => {
      if (LIVE) {
        ok.disabled = true;
        const r = su ? await API().sostieni(o, quante) : await API().disordini(o, quante);
        if (!r.ok) { ok.disabled = false; avviso(r.errore || (su ? "Sostegno non disponibile: riprova" : "Disordini non disponibili: riprova")); return; }
        profilo(); chiudiBox(); if (aperta) apri(aperta);
        avviso(su ? `Hai sostenuto ${G.ar(G.name(o))} con ${quante} monete: più forte dalla prossima sfida per ${DURATA} turni` : `Disordini ${G.prep("in", G.name(o))} con ${quante} monete: più debole dalla prossima sfida per ${DURATA} turni`, true);
        return;
      }
      monete -= quante; profilo();
      spinte.push({ o, d: (su ? 1 : -1) * effetto(quante), fino: mesi + DURATA });
      chiudiBox(); if (aperta) apri(aperta);
      avviso(su ? `Hai sostenuto ${G.ar(G.name(o))} con ${quante} monete per ${DURATA} sfide` : `Hai creato disordini ${G.prep("in", G.name(o))} con ${quante} monete per ${DURATA} sfide`, true);
    };
    aggiorna();
    const piede = el("div", "zbpiede"); piede.append(bottone("zbtesto", "Indietro", () => azioni(o, su)), ok);
    boxCentro(su ? "pro" : "contro", o, [sezione(su ? "Sostieni: quante monete?" : "Crea disordini: quante monete?"), chips, anteprima], piede);
  }

  // Crea disordini nel Live: il server ha un costo fisso (interventi.js, "crisi": forza −15% per 5 turni)
  function disordiniLive(o) {
    const T = window.GD_INTERVENTI?.TIPI?.crisi || { costo: 30, m: 0.85, round: 5 }, prima = G.multiplier(o);
    const anteprima = el("div", "zbforza"), ok = bottone("zbok contro", T.costo > monete ? "Monete insufficienti" : `Conferma ${T.costo} monete`);
    anteprima.append(el("span", null, "Forza"), el("b", null, "×" + fmtN(prima)), el("i", null, "diventa"), el("b", "giu", "×" + fmtN(Math.round(prima * T.m * 100) / 100)), el("span", "zbdurata", `per ${T.round} turni`));
    ok.disabled = T.costo > monete;
    ok.onclick = async () => {
      ok.disabled = true;
      const r = await API().disordini(o);
      if (!r.ok) { ok.disabled = false; avviso(r.errore || "Disordini non disponibili: riprova"); return; }
      profilo(); chiudiBox(); if (aperta) apri(aperta);
      avviso(`Disordini ${G.prep("in", G.name(o))}: valgono dal prossimo turno del mondo`, true);
    };
    const piede = el("div", "zbpiede"); piede.append(bottone("zbtesto", "Indietro", () => azioni(o, false)), ok);
    boxCentro("contro", o, [sezione("Crea disordini"), anteprima], piede);
  }

  // ---------- scommessa sul vincitore della stagione (Andrea 04/12: sempre in vista, non in un menù nascosto) ----------
  // Pannello fisso a destra sotto il profilo: le 5 nazioni più grandi con la quota; tocchi una riga e scegli quanto puntare.
  // Una sola puntata a stagione, come sul sito. Nel laboratorio la quota si calcola qui dai territori (sul sito la dà il server).
  let puntata = null; // { o, posta, quota }
  const pannelloStag = el("aside", "zstag"); document.body.append(pannelloStag);
  function quote() {
    if (LIVE && API()?.quote) { const q = API().quote(); if (q.size) return q; }
    const tutti = G.owners().map((o) => ({ o, n: G.ownedBy(o).length })).filter((x) => x.n);
    const pesi = tutti.map((x) => x.n ** 1.5 * G.multiplier(x.o) ** 3), somma = pesi.reduce((t, v) => t + v, 0) || 1;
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
  // aggiornamenti sulla nazione puntata (Andrea 05/12): dopo ogni sfida che la riguarda la linguetta lo dice e lampeggia
  let notizia = null;
  window.addEventListener("zero:esito", (e) => {
    const d = e.detail, o = puntata?.o;
    if (o == null || (d.a !== o && d.d !== o)) return;
    // articoli (Andrea 06/12): "la Francia conquista un territorio della Spagna"
    const nl = G.name(d.a === o ? d.d : d.a), io = maiusc(G.ar(G.name(o))), lui = G.ar(nl), diLui = G.pa("di", nl), daLui = G.pa("da", nl), vinto = (d.a === o) === d.vinceA;
    let t;
    if (d.a === o) t = vinto ? (d.presi > 1 ? `${io} conquista ${d.presi} territori ${diLui}` : `${io} conquista un territorio ${diLui}`) : (d.presi ? `${io} attacca ${lui}, viene respinta e perde un territorio` : `${io} attacca ${lui} ma viene respinta`);
    else if (vinto) t = d.presi ? `${io} respinge l'attacco ${diLui} e le prende un territorio` : `${io} respinge l'attacco ${diLui}`;
    else t = G.ownedBy(o).length ? `${io} perde un territorio contro ${lui}` : `${io} è stata eliminata ${daLui}: puntata persa`;
    notizia = { t, buona: vinto, q: G.ownedBy(o).length ? quote().get(o) : null };
    firmaStag = ""; disegnaStagione();
    pannelloStag.classList.remove("novita"); void pannelloStag.offsetWidth; pannelloStag.classList.add("novita");
  });
  let firmaStag = "", stagAperto = false, persaAperta = true; // Andrea 04/12: di base chiuso, una riga sola; si apre toccandolo
  function disegnaStagione() {
    const q = quote(), primi = [...q.keys()].sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length); // tutte, con scorrimento (Andrea 04/12)
    const firma = JSON.stringify([primi.map((o) => [o, G.ownedBy(o).length, q.get(o)]), puntata, stagAperto, notizia]);
    if (firma === firmaStag) return;
    firmaStag = firma;
    // puntata persa (Andrea 06/12): niente più "se vince ricevi"; linguetta rossa con freccia, il messaggio esce da destra
    // verso sinistra e rientra al contrario
    const persa = !!puntata && !G.ownedBy(puntata.o).length;
    pannelloStag.classList.toggle("persa", persa && !stagAperto);
    if (persa && !stagAperto) {
      // la freccia cambia solo la classe: gli elementi restano gli stessi, così l'apertura e la chiusura scorrono
      const segna = () => {
        pannelloStag.classList.toggle("estesa", persaAperta);
        freccia.textContent = persaAperta ? "›" : "‹";
        freccia.setAttribute("aria-expanded", String(persaAperta));
        freccia.setAttribute("aria-label", persaAperta ? "Chiudi" : "Puntata persa");
      };
      const freccia = bottone("zstpfreccia", null, () => { persaAperta = !persaAperta; segna(); });
      const corpo = bottone("zstpcorpo", null, () => { stagAperto = true; firmaStag = ""; disegnaStagione(); });
      const riga = el("span", "zstpnome");
      riga.append(bandiera(puntata.o, "zstb"), el("b", null, G.name(puntata.o)));
      corpo.append(el("span", "zstptit", "Puntata persa"), riga,
        el("span", "zstptxt", `è stata eliminata: ${puntata.posta.toLocaleString("it-IT")} monete perse`));
      pannelloStag.replaceChildren(corpo, freccia);
      segna();
      return;
    }
    pannelloStag.classList.remove("estesa");
    // riga sempre visibile: titolo, poi la tua puntata (se c'è) o chi è in testa, e Apri / Chiudi
    const testa = bottone("zsttesta", null, () => { stagAperto = !stagAperto; firmaStag = ""; disegnaStagione(); });
    testa.setAttribute("aria-expanded", String(stagAperto));
    const chi = puntata ? puntata.o : primi[0], riass = el("span", "zstriass");
    if (chi != null) riass.append(bandiera(chi, "zstb"), el("b", null, G.name(chi)),
      el("span", "zstq", "×" + fmtN(puntata ? puntata.quota : q.get(chi))));
    // Andrea 05/12 ("spiega cos'è 8550 e quanto ho puntato"): cifre con le parole accanto
    if (puntata) {
      const pp = el("span", "zstpunt");
      pp.append(el("span", null, "Puntati"), el("b", null, puntata.posta.toLocaleString("it-IT")), el("span", null, "· se vince ricevi"), el("b", "oro", Math.round(puntata.posta * puntata.quota).toLocaleString("it-IT")), el("span", null, "monete"));
      riass.append(pp);
    }
    testa.append(el("span", "zsttit", puntata ? "La tua puntata" : "Vincitore della stagione"), el("span", "zstapri", stagAperto ? "Chiudi" : "Apri"), riass);
    // ultimo aggiornamento sulla nazione puntata: verde se le va bene, rosso se le va male, con la quota di adesso
    if (puntata && notizia) {
      const n = el("span", "zstnews " + (notizia.buona ? "buona" : "cattiva"));
      n.append(el("span", null, notizia.t), el("b", null, notizia.q ? "quota ora ×" + fmtN(notizia.q) : ""));
      testa.append(n);
    }
    pannelloStag.classList.toggle("aperto", stagAperto);
    const kids = [testa];
    if (!stagAperto) { pannelloStag.replaceChildren(testa); return; }
    // Andrea 06/12: niente riquadro ripetuto, la puntata è già nella testata e la riga è evidenziata nella lista
    if (false) {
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
    ok.onclick = async () => {
      if (LIVE) {
        ok.disabled = true;
        const r = await API().scommetti(o, quante);
        if (!r.ok) { ok.disabled = false; avviso(r.errore || "Puntata non disponibile: riprova"); return; }
        puntata = API().puntata() || { o, posta: quante, quota }; notizia = null; profilo();
        chiudiBox(); disegnaStagione(); if (aperta) apri(aperta);
        avviso(`Hai puntato ${quante} monete ${G.pa("su", G.name(o))}`, true);
        return;
      }
      monete -= quante; profilo();
      puntata = { o, posta: quante, quota }; notizia = null;
      chiudiBox(); disegnaStagione(); if (aperta) apri(aperta);
      avviso(`Hai puntato ${quante} monete ${G.pa("su", G.name(o))}`, true);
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
    testaScelta.textContent = unione ? `Tocca sul globo gli alleati con cui unire ${G.ar(G.name(o))}, poi premi Conferma` : attacco ? `Tocca sul globo la nazione che ${G.ar(G.name(o))} deve attaccare, poi premi Conferma` : tipo === "alleanza" ? `Tocca sul globo le nazioni da alleare con ${G.ar(G.name(o))}, poi premi Conferma` : `Tocca sul globo le nazioni da staccare ${G.pa("da", G.name(o))}, poi premi Conferma`;
    testaScelta.hidden = false;
    scelta.tocca = (id) => {
      if (scelta.voli) return; // offerte già partite: il globo non cambia la scelta
      const x = id && G.state.owner[id];
      if (x == null) return;
      if (x === o) return avviso(`Questa è ${G.name(o)}: scegli un'altra nazione`);
      if (attacco && !amm.has(x)) return avviso(`${maiusc(G.ar(G.name(x)))} non confina con ${G.ar(G.name(o))}`);
      if (unione && !amm.has(x)) return avviso(`${maiusc(G.ar(G.name(x)))} non è un alleato confinante ${G.pa("di", G.name(o))}`);
      if (tipo === "alleanza" && (G.allies?.(o) || []).includes(x)) return avviso(`${maiusc(G.ar(G.name(x)))} è già alleato ${G.pa("di", G.name(o))}`);
      if (LIVE && tipo === "alleanza" && !vicini(o).has(x)) return avviso(`${maiusc(G.ar(G.name(x)))} non confina con ${G.ar(G.name(o))}: l'alleanza si propone ai confinanti`);
      if (LIVE && tipo === "alleanza" && !scelta.sel.has(x) && scelta.sel.size >= 6) return avviso("Al massimo 6 nazioni per proposta");
      if ((tipo === "alleanza" || tipo === "unione") && traQuanto(tipo, o, x)) {
        const n = traQuanto(tipo, o, x);
        return avviso(`Puoi riproporlo ${G.pa("a", G.name(x))} tra ${n} ${n === 1 ? "sfida" : "sfide"}`);
      }
      if (tipo === "isola" && !(G.allies?.(o) || []).includes(x)) return avviso(`${maiusc(G.ar(G.name(x)))} non è alleato ${G.pa("di", G.name(o))}`);
      if (uno) scelta.sel = new Set(scelta.sel.has(x) ? [] : [x]);
      else if (scelta.sel.has(x)) scelta.sel.delete(x); else scelta.sel.add(x);
      disegnaBarra(); M.render();
    };
    disegnaBarra(); M.render();
  }
  function costoScelta() {
    if (LIVE) { const n = scelta.sel.size, PR = window.GD_PROPOSTE; if (!n) return 0;
      return scelta.tipo === "attacco" ? (window.GD_INTERVENTI?.TIPI?.guerra?.costo || 100) : scelta.tipo === "alleanza" ? PR.costo("alleanza", n) : n * PR.costo("interrompi", 1); }
    return scelta.tipo === "attacco" ? (scelta.sel.size ? COSTO.attacco : 0) : scelta.sel.size * COSTO[scelta.tipo]; }
  function disegnaBarra() {
    const n = scelta.sel.size, costo = costoScelta(), amico = scelta.tipo === "alleanza" || scelta.tipo === "unione", volo = !!scelta.voli;
    const sez = el("div", "zbsez"); sez.append(el("span", null, TITOLO[scelta.tipo]));
    const xs = bottone("zx piccola", "×", chiudiTutto); xs.setAttribute("aria-label", "Chiudi tutto"); sez.append(xs);
    const lista = el("div", "zslista");
    if (!n) lista.append(el("div", "zsvuota", scelta.tipo === "attacco" ? "Nessuna nazione scelta: toccala sul globo" : "Nessuna nazione scelta: toccale sul globo"));
    for (const x of scelta.sel) {
      const r = el("div", "zsriga"); r.append(bandiera(x), el("span", null, G.name(x)));
      if (scelta.tipo === "alleanza") {
        const pr = portaRis(scelta.o, x), t = el("span", "zsporta");
        if (pr.length) t.append("Porta ", el("b", null, pr.map((v) => NOMI_RIS[v.k].toLowerCase() + " " + fmtPct(v.pct)).join(", ")));
        else t.append("Nessuna risorsa nuova");
        r.append(t);
      }
      if (volo) {
        // dopo la conferma: stato di ogni offerta (in volo, poi la risposta)
        const v = scelta.voli.get(x);
        r.append(v.esito == null ? el("em", "zsstato", "in volo") : v.esito === "attesa" ? el("em", "zsstato", "risponde al prossimo turno") : el("em", "zsstato " + (v.esito ? "si" : "no"), v.rotta ? "Rompe l'alleanza" : RISPOSTA[scelta.tipo][v.esito ? 0 : 1] + (v.motivo ? " · " + v.motivo : "")));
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
  async function confermaLive() {
    const { o, tipo, sel } = scelta;
    if (scelta.invio) return;
    scelta.invio = true; disegnaBarra();
    const r = tipo === "attacco" ? await API().guerra(o, [...sel][0]) : tipo === "alleanza" ? await API().alleanza(o, [...sel]) : await API().isola(o, [...sel]);
    if (!scelta) return;
    scelta.invio = false;
    if (!r.ok) { disegnaBarra(); avviso(r.errore || "Azione non disponibile: riprova"); return; }
    profilo();
    if (tipo === "attacco") {
      fineScelta();
      avviso(`Guerra dichiarata tra ${G.ar(G.name(o))} e ${G.ar(G.name([...sel][0]))}: la loro sfida è la prossima libera`, true);
      return;
    }
    // alleanza: il server risponde subito (Andrea 05/12), l'aereo atterra con la risposta vera di ogni governo
    const risp = tipo === "alleanza" ? new Map((r.proposta?.invitati || []).map((y) => [y.o, y.stato === "si"])) : null;
    const motivi = new Map((r.proposta?.invitati || []).map((y) => [y.o, y.motivo]));
    const fatti = new Set(risp ? [...sel].filter((x) => risp.get(x)) : r.fatti || sel), da = sede(o), ora = performance.now();
    scelta.voli = new Map();
    for (const x of sel) {
      const a = sede(x), dist = da && a ? d3.geoDistance(da, a) : 0.3;
      scelta.voli.set(x, { da, a, t0: ora, dur: 2000 + 6000 * Math.min(1, dist / 1.6), esito: null, ok: fatti.has(x), motivo: motivi.get(x) });
    }
    testaScelta.textContent = tipo === "alleanza" ? "Le offerte sono in viaggio: aspetta le risposte" : "Le richieste sono in viaggio";
    disegnaBarra(); anima();
  }
  function conferma() {
    if (LIVE) return confermaLive();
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
      if (!v.ok && scelta.tipo === "unione" && Math.random() < 0.35) { rompiRel(scelta.o, x); v.rotta = true; cronaca(TITOLI_NEWS.rifiuto(x, scelta.o), x, "diplomazia", null, "rival", "rottura"); }
      if (!v.ok) continue;
      if (scelta.tipo === "unione") { const n1 = G.name(scelta.nuova ?? scelta.o), n2 = G.name(x); scelta.nuova = fondi(scelta.nuova ?? scelta.o, x); cronaca(TITOLI_NEWS.unione(n1, n2, G.name(scelta.nuova)), scelta.nuova, "nascita", null, "rise", "unione"); }
      else if (scelta.tipo === "alleanza") { alleaRel(scelta.o, x); if (!LIVE) scadenze.push({ a: scelta.o, b: x, fino: mesi + DURATA_ALLEANZA }); cronaca(TITOLI_NEWS.alleanza(scelta.o, x), scelta.o, "diplomazia", null, "ally", "alleanza"); }
      else if (G.rel(scelta.o, x)?.t === "ally") { rompiRel(scelta.o, x); cronaca(TITOLI_NEWS.rottura(x, scelta.o), x, "diplomazia", null, "rival", "rottura"); } // Isola: chi rompe perde l'alleanza
    }
    if (cambiato) {
      disegnaBarra();
      if ([...scelta.voli.values()].every((v) => v.esito != null)) {
        const si = [...scelta.voli].filter(([, v]) => v.esito).map(([x]) => G.name(x));
        testaScelta.textContent = scelta.tipo === "unione"
          ? (scelta.nuova ? `Nasce ${G.name(scelta.nuova)}` : "Nessuno ha accettato l'unione")
          : scelta.tipo === "alleanza"
          ? (si.length ? `Hanno accettato: ${si.join(", ")}` : "Nessuna nazione ha accettato")
          : (si.length ? `Hanno rotto con ${G.ar(G.name(scelta.o))}: ${si.join(", ")}` : `Nessuna nazione ha rotto con ${G.ar(G.name(scelta.o))}`);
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
  // tratte delle risorse tra alleati (Andrea 05/12: "linee leggere che non intasino il globo"): una linea sottile e
  // tenue da chi dà a chi riceve, colorata con la risorsa principale scambiata; con la tendina aperta le tratte di
  // quella nazione si accendono e un punto segna chi riceve
  let tratteT = 0, tratteC = [];
  // percorsi realistici (Andrea 05/12: "tratte veritiere, con pattern reali"): la risorsa parte dalla regione che la
  // produce di più; tra paesi confinanti va via terra (oleodotto, ferrovia) passando dal confine; altrimenti via mare
  // da porto vero a porto vero sulla griglia del mare del sito (js/mare-rotta.js: coste, stretti, canali, mai sopra la
  // terra), con il tratto via terra dalla regione al porto e dal porto alla capitale di chi riceve
  const percorsi = new Map(), daFare = [];
  const CEN_ = () => window.GD_CENTRI || {};
  const dist = (a, b) => d3.geoDistance(CEN_()[a], CEN_()[b]);
  function calcolaPercorso(t) {
    const C = CEN_(), PORTI = window.GD_PORTI || {}, ROTTA = window.GD_MARE_ROTTA;
    const mieDa = G.ownedBy(t.da).filter((id) => C[id]), mieA = G.ownedBy(t.a).filter((id) => C[id]);
    if (!mieDa.length || !mieA.length) return null;
    const q = QUOTE_RIS[t.k] || {};
    const prod = mieDa.slice().sort((x, y) => (q[y] || 0) - (q[x] || 0))[0];
    const capA = G.capital?.(t.a), dest = capA && G.state.owner[capA] === t.a && C[capA] ? capA : mieA[0];
    // via terra: la coppia di regioni di confine più vicina alla regione che produce
    let conf = null;
    for (const x of mieDa) for (const y of G.adj[x] || []) if (G.state.owner[y] === t.a && C[y]) { const d = dist(prod, x) + dist(y, dest); if (!conf || d < conf.d) conf = { x, y, d }; }
    if (conf) return { modo: "terra", pts: [prod, conf.x, conf.y, dest].filter((v, i, a) => v !== a[i - 1]).map((id) => C[id]) };
    // via mare: il porto più vicino alla produzione e quello più vicino alla capitale di chi riceve
    const vicino = (lista, da) => lista.filter((id) => PORTI[id]?.length).sort((x, y) => dist(da, x) - dist(da, y))[0];
    const pA = vicino(mieDa, prod), pB = vicino(mieA, dest);
    const r = pA && pB && ROTTA ? ROTTA.route(pA, pB) : null;
    if (r?.pts?.length) return { modo: "mare", pts: [...(prod !== pA ? [C[prod]] : []), ...r.pts, ...(dest !== pB ? [C[dest]] : [])] };
    return null; // senza un percorso vero la tratta non si disegna
  }
  // i percorsi via mare si calcolano uno alla volta, senza bloccare la pagina
  function prossimoPercorso() {
    const t = daFare.shift();
    if (!t) return;
    percorsi.set(t.ch, calcolaPercorso(t));
    M.render?.();
    setTimeout(prossimoPercorso, 40);
  }
  function tratteRis() {
    const ora = performance.now();
    if (ora - tratteT < 1000) return tratteC;
    tratteT = ora;
    const coppie = new Map();
    for (const o of G.owners()) for (const [k, v] of scambiRis(o)) {
      const ch = v.da + ">" + o + ">" + k + ">" + G.ownedBy(v.da).length + ">" + G.ownedBy(o).length;
      if (!coppie.has(v.da + ">" + o)) coppie.set(v.da + ">" + o, { da: v.da, a: o, k, ch });
    }
    tratteC = [...coppie.values()];
    const vuota = !daFare.length;
    for (const t of tratteC) if (!percorsi.has(t.ch) && !daFare.some((x) => x.ch === t.ch)) daFare.push(t);
    if (vuota && daFare.length) setTimeout(prossimoPercorso, 0);
    return tratteC;
  }
  window.GD_TRATTE = () => tratteRis().map((t) => ({ ...t, percorso: percorsi.get(t.ch) })); // per controllo dal browser
  function disegnaTratte(X, proietta, u, salto) {
    const mia = aperta ? G.state.owner[aperta] : null;
    X.save(); X.lineCap = "round"; X.lineJoin = "round";
    for (const accese of [false, true]) for (const t of tratteRis()) {
      const su = mia != null && (t.da === mia || t.a === mia);
      if (su !== accese) continue;
      const pc = percorsi.get(t.ch);
      if (!pc) continue;
      X.beginPath();
      let prima = null;
      for (let j = 0; j < pc.pts.length; j++) {
        const a = pc.pts[j], b = pc.pts[j + 1] || a, n = b === a ? 1 : Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
        for (let i = 0; i < n; i++) {
          // tratto dritto in lon/lat, come la rotta è stata controllata sulle coste
          const p = proietta([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
          if (!p || (prima && salto && Math.abs(p[0] - prima[0]) > salto)) { prima = p; if (p) X.moveTo(p[0], p[1]); continue; }
          if (prima) X.lineTo(p[0], p[1]); else X.moveTo(p[0], p[1]);
          prima = p;
        }
      }
      // alone scuro sotto (si stacca dal terreno), poi la linea del colore della risorsa: tratteggio largo via mare,
      // fitto via terra (oleodotti e ferrovie)
      const al = su ? 1 : mia != null ? 0.25 : 0.75;
      X.setLineDash([]); X.strokeStyle = "rgba(0,0,0,0.45)"; X.globalAlpha = al; X.lineWidth = (su ? 4 : 3) * u; X.stroke();
      X.setLineDash(pc.modo === "mare" ? [6 * u, 4 * u] : [2 * u, 2.5 * u]); X.strokeStyle = COL_RIS[t.k]; X.globalAlpha = al; X.lineWidth = (su ? 2.2 : 1.5) * u; X.stroke();
      X.setLineDash([]);
      if (su) { const q = proietta(pc.pts[pc.pts.length - 1]); if (q) { X.fillStyle = COL_RIS[t.k]; X.beginPath(); X.arc(q[0], q[1], 3 * u, 0, Math.PI * 2); X.fill(); } }
    }
    X.restore();
  }
  M.overlayGlobo = (X, puntoId, forma, proietta) => {
    const nowE = performance.now();
    disegnaRisorse(X, forma, 1);
    disegnaTratte(X, proietta, 1, 0);
    for (const e of eventiVivi()) { const q = proietta(window.GD_CENTRI[e.id]); if (q) segnoEvento(X, q, e.ev.d > 0, 1, nowE); }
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
  // conquista sulla Mappa (Andrea 04/12): come sul globo, il colore del vincitore si allarga dal confine come una macchia,
  // poi la bandiera nuova viene piantata con un rimbalzo
  let conqPiatta = null;
  const conquestZ = M.conquestFrom;
  M.conquestFrom = function (ids, prima, rects, dur, opz) {
    const vinc = ids?.length ? G.state.owner[ids[0]] : null;
    if (vinc != null) { conqIds = new Set(ids); conqFino = performance.now() + 3900; }
    if (vinc != null) conqPiatta = { ids: ids.slice(), vinc, origine: opz?.origine ?? null, t0: performance.now(), colore: M.flagAvg?.(vinc) || "#f0b54a" };
    return conquestZ.apply(M, arguments);
  };
  function saltoPiatto() {
    const t = (performance.now() - conqPiatta.t0 - 1050) / 600;
    if (t < 0) return { nascosta: true };
    if (t >= 1) return null;
    return { dy: Math.abs(Math.cos(t * Math.PI * 1.5)) * (1 - t) * 34, a: Math.min(1, t / 0.12) };
  }
  function disegnaConquistaPiatta(X, k, now) {
    const c = conqPiatta;
    if (!c) return false;
    const eta = now - c.t0, FINE = 3900, ALLARGA = 1500;
    if (eta >= FINE) { conqPiatta = null; return false; }
    const fade = Math.min(1, (FINE - eta) / 700), kk = Math.min(1, eta / ALLARGA), allarga = 1 - (1 - kk) ** 3;
    const o = c.origine != null ? M.labelOf(M.idVisibile(c.origine)) : null;
    for (const id of c.ids) {
      const pth = M.contornoVisibile(M.idVisibile(id)), lab = M.labelOf(M.idVisibile(id));
      if (!pth || !lab) continue;
      const da = o || lab, raggio = Math.hypot(lab[0] - da[0], lab[1] - da[1]) * 2 + 40 / k;
      X.save(); X.clip(pth);
      X.fillStyle = c.colore; X.globalAlpha = (kk < 1 ? 0.5 : 0.5 - 0.3 * Math.min(1, (eta - ALLARGA) / 1200)) * fade;
      X.beginPath(); X.arc(da[0], da[1], raggio * allarga, 0, 2 * Math.PI); X.fill();
      if (kk < 1) { X.globalAlpha = 0.9 * (1 - kk * 0.5); X.strokeStyle = "#fff4d6"; X.lineWidth = 3 / k; X.beginPath(); X.arc(da[0], da[1], raggio * allarga, 0, 2 * Math.PI); X.stroke(); }
      X.restore();
      X.save(); X.strokeStyle = c.colore; X.globalAlpha = 0.95 * fade * Math.min(1, kk * 1.5); X.lineWidth = 2.5 / k; X.stroke(pth); X.restore();
    }
    return true;
  }
  M.disegnaPiatto = (X, k, v) => {
    const mare = X.createLinearGradient(0, v.y, 0, v.y + v.h);
    mare.addColorStop(0, "#0b1426"); mare.addColorStop(0.5, "#10203a"); mare.addColorStop(1, "#0b1426");
    X.save(); X.fillStyle = mare; X.fillRect(v.x - 1, v.y - 1, v.w + 2, v.h + 2); X.restore();
    // Andrea 05/12: il mondo una volta sola, dentro una cornice; fuori resta il fondo scuro della pagina (niente copie ai lati)
    const prq = M.proiezionePiatta(), bx0 = prq([-180, 0])[0], bx1 = prq([180, 0])[0], by0 = prq([0, 83])[1], by1 = prq([0, -57])[1];
    mondoPiatto(X, k, v, false);
    X.save();
    X.fillStyle = "#05080f";
    X.fillRect(v.x - 1, v.y - 1, v.w + 2, by0 - v.y + 1); // sopra
    X.fillRect(v.x - 1, by1, v.w + 2, v.y + v.h - by1 + 1); // sotto
    X.fillRect(v.x - 1, by0, bx0 - v.x + 1, by1 - by0); // sinistra
    X.fillRect(bx1, by0, v.x + v.w - bx1 + 1, by1 - by0); // destra
    X.strokeStyle = "rgba(201, 138, 35, 0.75)"; X.lineWidth = 1.2 / k; X.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    X.restore();
    const now = performance.now();
    let anima = disegnaConquistaPiatta(X, k, now);
    if (window.GD_FX?.attivo?.()) {
      const mt = X.getTransform(), dpr = window.devicePixelRatio || 1;
      const Pf = (ll) => { const q = ll && M.project(ll); return q ? [(mt.a * q[0] + mt.e) / dpr, (mt.d * q[1] + mt.f) / dpr] : null; };
      const pr = M.proiezionePiatta(), pxGrado = ((pr([180, 0])[0] - pr([-180, 0])[0]) / 360) * k;
      X.save(); X.setTransform(dpr, 0, 0, dpr, 0, 0);
      GD_FX.centro = null; // sulla Mappa i razzi salgono verso l'alto dello schermo
      GD_FX.draw(X, Pf, now, pxGrado * 57.3);
      X.restore();
      anima = true;
    }
    if (eventiAttivi.length) anima = true; // i segni degli eventi pulsano
    if (anima) M.render(); // prossimo fotogramma finché c'è qualcosa che si muove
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
      // conquista (Andrea 05/12): la bandiera della nazione che vince cade dall'alto e rimbalza, come sul globo
      const sb = conqPiatta && conqPiatta.vinc === o ? saltoPiatto() : null;
      if (sb?.nascosta) continue;
      const box = [pt[0] - 1 / k, pt[1] - ASTA - 1 / k, pt[0] + FW + 2 / k, pt[1]];
      if (box[2] < x || box[0] > x + w || box[3] < y || box[1] > y + h) continue;
      if (occ.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
      occ.push(box);
      X.fillStyle = "rgba(0,0,0,0.35)"; X.beginPath(); X.ellipse(pt[0], pt[1], 2.5 / k, 1 / k, 0, 0, 2 * Math.PI); X.fill();
      if (sb) { X.save(); X.globalAlpha = sb.a; X.translate(0, -sb.dy / k); }
      X.strokeStyle = "#d8dde3"; X.lineWidth = 1.2 / k; X.beginPath(); X.moveTo(pt[0], pt[1]); X.lineTo(pt[0], pt[1] - ASTA); X.stroke();
      const r = M.fitFlag(e.img, pt[0] + 0.6 / k, pt[1] - ASTA, FW, FH);
      X.drawImage(e.lods?.[256] || e.img, ...r);
      X.strokeStyle = "rgba(0,0,0,0.5)"; X.lineWidth = 0.6 / k; X.strokeRect(...r);
      if (sb) X.restore();
    }
    if (!copia) disegnaRisorse(X, (id) => M.contornoVisibile(M.idVisibile(id)), 1 / k);
    if (!copia) disegnaTratte(X, (c) => M.project(c), 1 / k, (bx1 - bx0) / 2);
    if (!copia) for (const e of eventiVivi()) { const q = M.project(window.GD_CENTRI[e.id]); if (q) segnoEvento(X, q, e.ev.d > 0, 1 / k, performance.now()); }
    if (copia) { X.fillStyle = "rgba(6,10,20,0.35)"; X.fillRect(bx0, by0, bx1 - bx0, by1 - by0); }
    X.restore();
  }

  // ---------- eventi nel mondo (Andrea 05/12) ----------
  // Ogni 6 ore (nel laboratorio: ogni 3 sfide, o con "Evento ora") capita un evento in una regione: colpisce la nazione che
  // la possiede adesso e, più leggero, le nazioni che confinano con quella regione. La forza cambia per un certo numero di
  // sfide, quindi cambiano anche le quote della stagione (chi ha già puntato tiene la sua). Valori provvisori.
  const EVENTI = [
    { nome: "Incidente nucleare", d: -0.30, per: 8, dv: -0.10, perV: 4, testo: "radiazioni" },
    { nome: "Terremoto", d: -0.20, per: 5, dv: -0.05, perV: 3, testo: "scosse" },
    { nome: "Epidemia", d: -0.15, per: 6, dv: -0.10, perV: 6, testo: "contagio" },
    { nome: "Rivolta", d: -0.25, per: 4, dv: 0, perV: 0 },
    { nome: "Scoperta di petrolio", d: 0.20, per: 8, dv: 0.05, perV: 4, testo: "commerci" },
    { nome: "Boom economico", d: 0.15, per: 6, dv: 0.05, perV: 3, testo: "commerci" },
  ];
  const eventiAttivi = []; // { id (regione), o, ev, fino }
  const pct = (d) => (d > 0 ? "+" : "−") + Math.round(Math.abs(d) * 100) + "%";
  const sfideN = (n) => (n === 1 ? "1 sfida" : n + " sfide");
  function evento() {
    const own = G.state.owner, ids = Object.keys(own).filter((id) => own[id] != null && M.idVisibile(id) === id && window.GD_CENTRI?.[id]);
    if (!ids.length) return;
    const id = ids[Math.floor(Math.random() * ids.length)], o = own[id], ev = EVENTI[Math.floor(Math.random() * EVENTI.length)];
    const vicine = [...new Set((G.adj[id] || []).map((n) => own[n]).filter((x) => x != null && x !== o))];
    spinte.push({ o, d: ev.d, fino: mesi + ev.per, ev: ev.nome, regione: id });
    if (ev.dv) for (const x of vicine) spinte.push({ o: x, d: ev.dv, fino: mesi + ev.perV, ev: ev.nome, regione: id, vicino: true });
    eventiAttivi.push({ id, o, ev, fino: mesi + ev.per });
    annunciaEvento(id, o, ev, ev.dv ? vicine : []);
    cronaca(TITOLI_NEWS.evento(ev.nome, o, G.origName(id)), o, "evento", id, ev.d > 0 ? "scoperta" : "crisis", { "Incidente nucleare": "nucleare", "Terremoto": "terremoto", "Epidemia": "epidemia", "Rivolta": "proteste", "Scoperta di petrolio": "petrolio", "Boom economico": "economia" }[ev.nome]);
    firmaStag = ""; disegnaStagione(); if (aperta && !scelta) apri(aperta);
    M.refresh?.();
  }
  // annuncio in alto al centro: cosa, dove, chi e di quanto; si chiude da solo
  const boxEvento = el("div", "zevento"); boxEvento.hidden = true; document.body.append(boxEvento);
  let eventoT = 0;
  function annunciaEvento(id, o, ev, vicine) {
    const buono = ev.d > 0, testa = el("div", "zevtesta");
    testa.append(el("span", "zevtipo " + (buono ? "buono" : "cattivo"), buono ? "Evento favorevole" : "Evento avverso"), bottone("zx", "×", () => { boxEvento.hidden = true; }));
    const titolo = el("h3", null, `${ev.nome} in ${G.origName(id)}`);
    const chi = el("div", "zevriga");
    chi.append(bandiera(o, "zstb"), el("b", null, G.name(o)), el("span", buono ? "su" : "giu", `forza ${pct(ev.d)}`), el("em", null, `per ${sfideN(ev.per)}`));
    const kids = [testa, titolo, chi];
    if (vicine.length) {
      const v = el("div", "zevvicine");
      v.append(el("span", null, `Confinanti (${ev.testo}): forza ${pct(ev.dv)} per ${sfideN(ev.perV)}`));
      const fl = el("div", "zevflag"); for (const x of vicine.slice(0, 8)) { const b = bandiera(x, "zstb"); b.title = G.name(x); fl.append(b); }
      v.append(fl); kids.push(v);
    }
    boxEvento.className = "zevento " + (buono ? "buono" : "cattivo");
    boxEvento.replaceChildren(...kids); boxEvento.hidden = false;
    boxEvento.classList.remove("entra"); void boxEvento.offsetWidth; boxEvento.classList.add("entra");
    clearTimeout(eventoT); eventoT = setTimeout(() => { boxEvento.hidden = true; }, 9000);
  }
  // segno sulla regione finché l'evento dura: cerchi rossi o verdi che pulsano
  function segnoEvento(X, p, buono, u, now) {
    const c = buono ? "95,209,122" : "255,90,71", f = (now / 1400) % 1;
    X.save();
    X.strokeStyle = `rgba(${c},${0.9 * (1 - f)})`; X.lineWidth = 2 * u; X.beginPath(); X.arc(p[0], p[1], (6 + 16 * f) * u, 0, 2 * Math.PI); X.stroke();
    X.strokeStyle = `rgba(${c},0.9)`; X.lineWidth = 1.5 * u; X.beginPath(); X.arc(p[0], p[1], 6 * u, 0, 2 * Math.PI); X.stroke();
    X.fillStyle = `rgb(${c})`; X.beginPath(); X.arc(p[0], p[1], 2.5 * u, 0, 2 * Math.PI); X.fill();
    X.restore();
  }
  const eventiVivi = () => { for (let i = eventiAttivi.length - 1; i >= 0; i--) if (eventiAttivi[i].fino <= mesi) eventiAttivi.splice(i, 1); return eventiAttivi; };
  let contaEventi = 0;
  if (!LIVE) window.addEventListener("zero:sfida", () => { if (++contaEventi % 3 === 0) setTimeout(evento, 2500); }); // nel Live gli eventi li fa il server

  // ---------- fine della stagione: esito della scommessa (Andrea 05/12) ----------
  // A fine 6° giorno un box a schermo: sconfitta sobria, vittoria tanto più spettacolare quanto più era improbabile.
  // Livelli per quota: <2 (più del 50%) · 2-5 · 5-20 · 20 e oltre (5% o meno: "impresa leggendaria").
  const finaleEl = el("div", "zfine"); finaleEl.hidden = true; document.body.append(finaleEl);
  const fuoco = document.createElement("canvas"); fuoco.className = "zfinecv";
  let particelle = [], fuocoRaf = 0, fuocoFino = 0, livelloFine = 0;
  function livelloDi(quota) { return quota >= 20 ? 4 : quota >= 5 ? 3 : quota >= 2 ? 2 : 1; }
  const TITOLI = { 0: "Scommessa persa", 1: "Hai vinto", 2: "Bella vincita", 3: "Grande colpo", 4: "Impresa leggendaria" };
  function finale(esito) {
    const { vinto, quota, posta, vincitore, mia, prova } = esito;
    const liv = vinto ? livelloDi(quota) : 0, vincita = vinto ? Math.round(posta * quota) : 0;
    livelloFine = liv;
    const box = el("div", "zfinebox liv" + liv);
    box.append(el("div", "zfinetesta", `Fine della stagione ${(stagione.textContent.match(/[0-9]+/) || [""])[0]}`.trim()));
    box.append(el("h2", "zfinetit", TITOLI[liv]));
    // chi ha vinto la stagione
    const v = el("div", "zfineriga");
    v.append(el("span", "zfineet", "Vince la stagione"), bandiera(vincitore, "zfineb"), el("b", null, G.name(vincitore)));
    box.append(v);
    if (mia != null) {
      const m = el("div", "zfineriga");
      m.append(el("span", "zfineet", "La tua puntata"), bandiera(mia, "zfineb"), el("b", null, G.name(mia)),
        el("em", null, `quota ×${fmtN(quota)} · probabilità ${Math.max(1, Math.round(100 / quota))}%`));
      box.append(m);
      const soldi = el("div", "zfinesoldi " + (vinto ? "vinto" : "perso"));
      const cifra = el("b", null, vinto ? "+0" : "−" + posta.toLocaleString("it-IT"));
      soldi.append(cifra, el("span", null, "monete"));
      box.append(soldi);
      if (vinto) {
        // la vincita sale da 0 alla cifra finale, più lenta quanto più è grande l'impresa
        const t0 = performance.now(), dur = [0, 900, 1300, 1900, 2800][liv];
        const passo = (t) => { const k = Math.min(1, (t - t0) / dur), val = Math.round(vincita * (1 - (1 - k) ** 3)); cifra.textContent = "+" + val.toLocaleString("it-IT"); if (k < 1) requestAnimationFrame(passo); };
        setTimeout(() => requestAnimationFrame(passo), 500);
        if (!prova) { monete += vincita; profilo(); }
      }
    } else box.append(el("div", "zfinenota", "Non avevi puntato su questa stagione"));
    const ok = bottone("zbok " + (vinto ? "pro" : "contro"), "Continua", chiudiFinale);
    const piede = el("div", "zbpiede"); piede.append(ok); box.append(piede);
    const raggi = el("div", "zfineraggi");
    finaleEl.className = "zfine liv" + liv;
    finaleEl.replaceChildren(raggi, fondoPila, pila, fuoco, box); finaleEl.hidden = false;
    avviaFuochi(liv, quota);
  }
  function chiudiFinale() { finaleEl.hidden = true; finaleEl.style.transform = ""; cancelAnimationFrame(fuocoRaf); fuocoRaf = 0; particelle = []; }
  // particelle: monete che girano e cadono, coriandoli oro/bianco/rosso, fuochi d'artificio (solo l'impresa leggendaria)
  const rnd = (a, b) => a + Math.random() * (b - a);
  function moneta(x, y, vx, vy) { return { k: "m", x, y, vx, vy, r: rnd(7, 12), g: rnd(0, 6), vg: rnd(4, 9) }; }
  function coriandolo(x, y, vx, vy) { const c = ["#f0b54a", "#ffe4a3", "#ffffff", "#d9442f", "#c98a23"][Math.floor(Math.random() * 5)]; return { k: "c", x, y, vx, vy, w: rnd(5, 9), h: rnd(9, 15), a: rnd(0, 6), va: rnd(-6, 6), c }; }
  function scoppio(x, y) {
    const c = ["#f0b54a", "#ffd36b", "#fff4d6", "#ff7a55"][Math.floor(Math.random() * 4)];
    for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2, s = rnd(160, 380); particelle.push({ k: "s", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vita: rnd(0.9, 1.5), t: 0, c }); }
  }
  // Andrea 05/12: le monete che scendono si ammucchiano e, in base alla probabilità della vittoria, occupano lo schermo
  // (vittoria facile un mucchietto, impresa leggendaria quasi tutto). Terza versione ("non è realistico"): il mucchio ha
  // una forma a collina morbida che si alza piano; tutto quello che c'è sotto la superficie viene riempito di monete fitte
  // (posate direttamente, dal basso verso l'alto), mentre una parte delle monete cade dall'alto girando, rimbalza e si
  // ferma sulla superficie. In basso il mucchio è più scuro (ombra), in cima brillano i riflessi.
  const pila = document.createElement("canvas"); pila.className = "zfinecv";
  const fondoPila = document.createElement("canvas"); fondoPila.className = "zfinecv";
  // quanto schermo coprono: 1,5 → 6% · 3,2 → 25% · 9 → 60% · 75 → 90%
  const copertura = (quota) => Math.min(0.92, 0.04 + 0.9 * (1 - 1 / Math.max(1, quota)) ** 4);
  function sprite(w, h, f) { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d")); return c; }
  // faccia della moneta (tre tinte d'oro) e bordo zigrinato
  const FACCE = ["#fff4c2|#f0b54a|#9a6a14", "#ffeaa8|#e3a53a|#8a5c10", "#fff8d8|#f4c35e|#a87618"].map((t) => {
    const [a, b, c] = t.split("|");
    return sprite(64, 64, (X) => {
      const gr = X.createRadialGradient(22, 20, 2, 32, 32, 31);
      gr.addColorStop(0, a); gr.addColorStop(0.55, b); gr.addColorStop(1, c);
      X.fillStyle = gr; X.beginPath(); X.arc(32, 32, 30, 0, Math.PI * 2); X.fill();
      X.strokeStyle = "#6e4a0c"; X.lineWidth = 2.5; X.stroke();
      X.strokeStyle = "rgba(110,74,12,0.55)"; X.lineWidth = 2; X.beginPath(); X.arc(32, 32, 21, 0, Math.PI * 2); X.stroke();
      X.fillStyle = "rgba(110,74,12,0.35)"; X.font = "bold 22px Cinzel, Georgia, serif"; X.textAlign = "center"; X.textBaseline = "middle"; X.fillText("A", 32, 33);
      X.fillStyle = "rgba(255,255,255,0.35)"; X.beginPath(); X.ellipse(22, 18, 9, 4, -0.6, 0, Math.PI * 2); X.fill();
    });
  });
  const BORDO = sprite(64, 10, (X) => {
    const gr = X.createLinearGradient(0, 0, 0, 10); gr.addColorStop(0, "#d79a2c"); gr.addColorStop(0.5, "#8a5c10"); gr.addColorStop(1, "#5a3a06");
    X.fillStyle = gr; X.fillRect(0, 0, 64, 10);
    X.fillStyle = "rgba(0,0,0,0.25)"; for (let x = 1; x < 64; x += 3) X.fillRect(x, 0, 1, 10);
  });
  function disegnaMoneta3d(X, x, y, r, giro, ang, faccia) {
    const c = Math.cos(giro), lato = Math.abs(c), sp = r * 0.16;
    X.save(); X.translate(x, y); X.rotate(ang);
    if (lato < 0.98) X.drawImage(BORDO, -r, (c > 0 ? 1 : -1) * r * lato * 0.5 - sp / 2, r * 2, sp);
    X.scale(1, Math.max(0.06, lato));
    X.drawImage(FACCE[faccia], -r, -r, r * 2, r * 2);
    if (c < 0) { X.fillStyle = "rgba(60,36,0,0.22)"; X.beginPath(); X.arc(0, 0, r, 0, Math.PI * 2); X.fill(); }
    X.restore();
  }
  function avviaFuochi(liv, quota) {
    const W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
    for (const c of [fuoco, pila, fondoPila]) { c.width = W * dpr; c.height = H * dpr; }
    const XP = pila.getContext("2d"), XF = fondoPila.getContext("2d");
    for (const c of [XP, XF]) { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); }
    particelle = [];
    if (liv >= 2) for (let i = 0; i < (liv === 2 ? 90 : 140); i++) particelle.push(coriandolo(W / 2 + rnd(-60, 60), H * 0.45, rnd(-520, 520), rnd(-900, -300)));
    const F = liv ? copertura(quota) : 0, R0 = 11 + 5 * F;
    // forma del mucchio: collina con la cima arrotondata; più è grande, più è larga e piatta in cima
    const meta = Math.min(1.15, 0.3 + F * 1.25) * W * 0.5, esp = 1.6 + 3 * F, cx = W / 2;
    const forma = (x) => { const d = Math.min(1, Math.abs(x - cx) / meta); return Math.pow(1 - d * d, esp * 0.5); };
    let media = 0; for (let x = 0; x < W; x += 8) media += forma(x); media /= Math.ceil(W / 8);
    const Hfin = Math.min(H * 0.97, H * (0.12 + 0.95 * F), (F * H) / Math.max(0.15, media)); // cima bassa per le vittorie piccole
    const durata = [0, 2600, 3400, 5000, 7200][liv] || 1, inizio = performance.now() + 250;
    const altezza = (x, now) => { const k = Math.min(1, Math.max(0, (now - inizio) / durata)); return Hfin * (1 - (1 - k) ** 2) * forma(x); };
    // riempimento: colonne larghe poco meno di una moneta; ognuna si riempie dal basso fino quasi alla superficie
    const CW = R0 * 0.8, nc = Math.ceil(W / CW) + 1, pieno = new Float32Array(nc);
    const luci = [];
    function posa(x, y, r, chiaro) {
      const ang = rnd(-0.35, 0.35), giro = rnd(0.55, 1.1) * (Math.random() < 0.5 ? 1 : -1);
      XP.save(); XP.globalAlpha = 0.3; XP.fillStyle = "#241300"; XP.beginPath(); XP.ellipse(x + 1.5, y + r * 0.25, r, r * 0.3, ang, 0, Math.PI * 2); XP.fill(); XP.restore();
      disegnaMoneta3d(XP, x, y, r, giro, ang, Math.floor(Math.random() * FACCE.length));
      if (chiaro && Math.random() < 0.06) luci.push({ x: x + rnd(-r, r) * 0.4, y: y - r * 0.15, t0: performance.now() + rnd(0, 1500), s: rnd(3, 6) });
    }
    function riempi(now) {
      let fatti = 0;
      for (let c = 0; c < nc && fatti < 900; c++) {
        const x0 = c * CW, sup = altezza(x0 + CW / 2, now);
        while (pieno[c] < sup - R0 * 0.25 && fatti < 900) {
          const r = R0 * rnd(0.8, 1.15);
          posa(x0 + CW / 2 + rnd(-CW * 0.7, CW * 0.7), H - pieno[c] - rnd(0, r * 0.25), r, sup - pieno[c] < R0 * 1.2);
          pieno[c] += r * rnd(0.2, 0.3); fatti++;
        }
      }
    }
    // monete che cadono dall'alto: poche rispetto a quelle del mucchio, ma sono quelle che si vedono arrivare
    const totale = liv ? Math.round(40 + 520 * F) : 0;
    let uscite = 0;
    fuocoFino = performance.now() + (liv === 4 ? 7500 : 0);
    let prima = performance.now(), prossimoScoppio = 0, scossa = 0;
    const X = fuoco.getContext("2d");
    cancelAnimationFrame(fuocoRaf);
    const giro = (now) => {
      const dt = Math.min(0.033, (now - prima) / 1000); prima = now;
      if (now > inizio && uscite < totale) {
        const k = Math.min(1, (now - inizio) / durata), dovute = Math.min(totale, Math.ceil(k * totale));
        for (; uscite < dovute; uscite++) {
          const x = cx + (Math.random() + Math.random() - 1) * meta;
          particelle.push({ k: "m", x, y: rnd(-120, -20), vx: rnd(-25, 25), vy: rnd(150, 420), r: R0 * rnd(0.85, 1.15), g: rnd(0, 6.3), vg: rnd(6, 16) * (Math.random() < 0.5 ? 1 : -1), ang: rnd(-0.5, 0.5), va: rnd(-2, 2), f: Math.floor(Math.random() * FACCE.length), rimb: 0 });
        }
      }
      riempi(now);
      // fondo scuro appena sotto la superficie (copre eventuali spazi)
      XF.clearRect(0, 0, W, H);
      const cima = altezza(cx, now);
      if (cima > 2) {
        XF.beginPath(); XF.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) XF.lineTo(x, H - Math.max(0, altezza(x, now) - R0 * 0.8));
        XF.lineTo(W, H); XF.closePath();
        const g = XF.createLinearGradient(0, H - cima, 0, H); g.addColorStop(0, "#6e4a0e"); g.addColorStop(1, "#2a1a02");
        XF.fillStyle = g; XF.fill();
      }
      if (liv === 4 && now < fuocoFino && now > prossimoScoppio) { scoppio(rnd(W * 0.15, W * 0.85), rnd(H * 0.1, H * 0.35)); prossimoScoppio = now + rnd(350, 700); }
      X.setTransform(dpr, 0, 0, dpr, 0, 0); X.clearRect(0, 0, W, H);
      // ombra sul mucchio: più scura in basso, come la luce che arriva dall'alto
      if (cima > 2) {
        X.beginPath(); X.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) X.lineTo(x, H - altezza(x, now));
        X.lineTo(W, H); X.closePath();
        const g = X.createLinearGradient(0, H - cima, 0, H); g.addColorStop(0, "rgba(30,15,0,0)"); g.addColorStop(0.45, "rgba(30,15,0,0.12)"); g.addColorStop(1, "rgba(20,10,0,0.5)");
        X.fillStyle = g; X.fill();
      }
      if (liv >= 3 && uscite < totale) { scossa = (liv === 4 ? 2 : 0.9) * Math.random(); finaleEl.style.transform = `translate(${rnd(-scossa, scossa)}px, ${rnd(-scossa, scossa)}px)`; }
      else if (scossa) { scossa = 0; finaleEl.style.transform = ""; }
      const vivi = [];
      for (const p of particelle) {
        if (p.k === "s") {
          p.t += dt; if (p.t > p.vita) continue;
          p.vx *= 0.96; p.vy = p.vy * 0.96 + 120 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          X.globalAlpha = 1 - p.t / p.vita; X.fillStyle = p.c; X.beginPath(); X.arc(p.x, p.y, 2.2, 0, Math.PI * 2); X.fill();
          vivi.push(p); continue;
        }
        if (p.k === "m") {
          p.vy += 1500 * dt; p.vx *= 0.995; p.x += p.vx * dt; p.y += p.vy * dt; p.g += p.vg * dt; p.ang += p.va * dt;
          const suolo = H - altezza(p.x, now);
          if (p.vy > 0 && p.y + p.r * 0.3 >= suolo) {
            if (p.rimb < 1 && p.vy > 380) {
              // rimbalzo: perde quasi tutta la velocità e scivola verso il basso del fianco
              const pend = (altezza(p.x + 6, now) - altezza(p.x - 6, now)) / 12;
              p.rimb++; p.y = suolo - p.r * 0.3; p.vy = -p.vy * rnd(0.15, 0.28); p.vx = -pend * 260 + rnd(-60, 60); p.vg *= 0.5;
            } else { posa(p.x, suolo - p.r * 0.2, p.r, true); continue; }
          }
          X.globalAlpha = 1; disegnaMoneta3d(X, p.x, p.y, p.r, p.g, p.ang, p.f);
        } else {
          p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y > H + 30) continue;
          p.a += p.va * dt; X.save(); X.translate(p.x, p.y); X.rotate(p.a); X.scale(1, Math.abs(Math.cos(p.a * 1.7)) + 0.2);
          X.fillStyle = p.c; X.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); X.restore();
        }
        vivi.push(p);
      }
      particelle = vivi;
      // riflessi: stelline a quattro punte che si accendono e si spengono sulle monete in superficie
      X.globalCompositeOperation = "lighter";
      for (const l of luci) {
        const e = ((now - l.t0) % 2600) / 2600; if (now < l.t0 || e > 0.25) continue;
        const a = Math.sin((e / 0.25) * Math.PI), s = l.s * (0.6 + a);
        X.globalAlpha = a; X.fillStyle = "#fffbe6";
        X.beginPath(); X.moveTo(l.x, l.y - s * 2); X.lineTo(l.x + s * 0.3, l.y - s * 0.3); X.lineTo(l.x + s * 2, l.y); X.lineTo(l.x + s * 0.3, l.y + s * 0.3);
        X.lineTo(l.x, l.y + s * 2); X.lineTo(l.x - s * 0.3, l.y + s * 0.3); X.lineTo(l.x - s * 2, l.y); X.lineTo(l.x - s * 0.3, l.y - s * 0.3); X.closePath(); X.fill();
      }
      X.globalCompositeOperation = "source-over"; X.globalAlpha = 1;
      if (!finaleEl.hidden) fuocoRaf = requestAnimationFrame(giro); else fuocoRaf = 0;
    };
    fuocoRaf = requestAnimationFrame(giro);
  }
  // fine stagione vera (nel laboratorio con il tasto): vince chi ha più territori; si paga e la puntata riparte da zero
  function fineStagione() {
    const p = puntata;
    const vincitore = G.owners().filter((o) => G.ownedBy(o).length).sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length)[0];
    finale({ vinto: !!p && p.o === vincitore, quota: p ? p.quota : 1, posta: p ? p.posta : 0, vincitore, mia: p ? p.o : null });
    puntata = null; notizia = null; firmaStag = ""; disegnaStagione(); if (aperta && !scelta) apri(aperta);
  }
  // prova: ogni clic mostra un esito diverso (sconfitta, poi le vittorie dalla più facile alla più rara)
  const PROVE = [{ vinto: false, quota: 3.4 }, { vinto: true, quota: 1.5 }, { vinto: true, quota: 3.2 }, { vinto: true, quota: 9 }, { vinto: true, quota: 75 }];
  let prova = 0;
  function provaFinale() {
    const tutte = G.owners().filter((o) => G.ownedBy(o).length).sort((a, b) => G.ownedBy(b).length - G.ownedBy(a).length);
    const x = PROVE[prova++ % PROVE.length], mia = x.vinto ? tutte[0] : tutte[1] ?? tutte[0];
    finale({ ...x, posta: 500, vincitore: tutte[0], mia, prova: true });
  }

  // ---------- avviso breve in alto ----------
  const avvisoEl = el("div", "zavviso"); avvisoEl.hidden = true; document.body.append(avvisoEl);
  let avvisoT = 0;
  // notifiche (Andrea 05/12): a sinistra sotto il logo, come una chat (la più recente in basso), ognuna cancellabile e
  // "Cancella tutte"; spariscono quando è aperta la scheda di un paese e tornano quando si chiude. Con la scheda aperta
  // (anche durante una scelta sul globo) la notifica nuova compare per un attimo come avviso al centro.
  const notifEl = el("aside", "znotif"), notifLista = el("div", "znlista"), notifTesta = el("div", "zntesta");
  notifEl.setAttribute("aria-label", "Notifiche"); notifLista.setAttribute("role", "log");
  notifTesta.append(el("span", null, "Notifiche"), bottone("zncanc", "Cancella tutte", () => { notifiche.length = 0; disegnaNotif(); }));
  notifEl.append(notifTesta, notifLista); notifEl.hidden = true; document.body.append(notifEl);
  const notifiche = []; let notifN = 0;
  const schedaAperta = () => scheda.classList.contains("aperta");
  // registro delle notifiche (Andrea 05/12): si apre col pulsante a sinistra dell immagine del profilo; chiuso, le notifiche
  // nuove compaiono come avviso breve e il pulsante conta quelle non ancora viste
  let regAperto = false, regVisti = 0;
  const regBtn = el("button", "zpreg"); regBtn.type = "button"; regBtn.setAttribute("aria-expanded", "false");
  const regN = el("b", "zpregn");
  regBtn.append(el("span", null, "Registro"), regN);
  regBtn.onclick = (e) => { e.stopPropagation(); regAperto = !regAperto; disegnaNotif(); };
  document.getElementById("zProfilo")?.prepend(regBtn);
  document.addEventListener("click", (e) => { if (regAperto && !notifEl.contains(e.target) && !regBtn.contains(e.target)) { regAperto = false; disegnaNotif(); } });
  function disegnaNotif(nuova) {
    // Andrea 05/12: la sezione resta anche dopo "Cancella tutte" (vuota, con una riga che lo dice); sparisce solo con la scheda aperta
    if (regAperto) regVisti = notifN;
    const nuove = notifiche.filter((n) => n.n > regVisti).length;
    regN.textContent = nuove ? String(nuove) : ""; regN.hidden = !nuove;
    regBtn.classList.toggle("on", regAperto); regBtn.setAttribute("aria-expanded", String(regAperto));
    notifEl.hidden = !regAperto || schedaAperta();
    if (notifEl.hidden) return;
    if (!notifiche.length) { notifLista.replaceChildren(el("div", "znvuota", "Nessuna notifica")); return; }
    notifLista.replaceChildren(...notifiche.map((n) => {
      const r = el("div", "znriga " + (n.ok ? "ok" : "ko") + (nuova && n === notifiche.at(-1) ? " nuova" : ""));
      const x = bottone("znx", "×", () => { const i = notifiche.indexOf(n); if (i >= 0) notifiche.splice(i, 1); disegnaNotif(); });
      x.setAttribute("aria-label", "Cancella notifica");
      r.append(el("span", "zntesto", n.t), el("small", "znora", `${String(n.ora.getHours()).padStart(2, "0")}:${String(n.ora.getMinutes()).padStart(2, "0")}`), x);
      return r;
    }));
    notifLista.scrollTop = notifLista.scrollHeight;
  }
  new MutationObserver(() => disegnaNotif()).observe(scheda, { attributes: true, attributeFilter: ["class"] });
  function avviso(t, ok) {
    notifiche.push({ t, ok: !!ok, ora: new Date(), n: ++notifN }); if (notifiche.length > 30) notifiche.shift();
    disegnaNotif(true);
    if (!notifEl.hidden) return;
    avvisoEl.textContent = t; avvisoEl.hidden = false; avvisoEl.classList.toggle("ok", !!ok); avvisoEl.classList.remove("scatta"); void avvisoEl.offsetWidth; avvisoEl.classList.add("scatta"); clearTimeout(avvisoT); avvisoT = setTimeout(() => { avvisoEl.hidden = true; }, 3500); }

  // nel laboratorio le notifiche partono già piene, per vederle subito (Andrea 05/12)
  if (LAB) setTimeout(() => {
    if (notifiche.length) return;
    const ora = Date.now();
    [["Hai sostenuto Lussemburgo con 500 monete", true], ["Alleanza rifiutata dalla Spagna", false], ["Puntata registrata: 100 monete sul Belgio", true], ["Disordini in Algeria: forza ridotta per 5 sfide", false]]
      .forEach(([t, ok], k) => notifiche.push({ t, ok, ora: new Date(ora - (4 - k) * 60000), n: ++notifN }));
    disegnaNotif();
  }, 1500);

  // ---------- avvio ----------
  G.newGame("storia");
  // stesse regole di battaglia del live vero (Andrea 06/12): dado 1 contro dado 1, 2 contro 2, 3 contro 3, chi è più alto
  // prende la differenza; poi × forza
  if (window.GD_GENERA?.regoleLive) window.GD_GENERA.regoleLive(G);
  Object.assign(G.settings, { diceMode: "diff", ordineLancio: true, allyDice: false });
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
  if (!LIVE) { G.settings.allyDice = true; // dadi degli alleati: nel motore sono spenti di base
  G.settings.defenderTakes = true; G.settings.defTake = "one"; } // Andrea 05/12: il difensore che vince prende la regione da cui è partito l'attacco, solo quella
  if (!LIVE) G.settings.stallo = 0; // Andrea 04/12: niente stallo, ogni vittoria di chi attacca è una conquista
  G.buildAdj();
  G.settings.projection = "mercator"; // Andrea 04/12: cartina rettangolare, come quella di scuola
  M.copriSchermo = () => true;
  M.init(document.getElementById("map"), (id) => apri(id, true), null);
  M.setHover = () => {};
  // Andrea 05/12 (doppia bandiera): durante la conquista sui territori presi si vede solo la bandiera piantata
  let conqFino = 0, conqIds = new Set();
  M.bandieraGlobo = () => true; // bandierine su tutti i territori, non solo sulle isole
  // sul globo cade la bandierina definitiva: nascosta finché il colore si allarga, poi giù dall'alto con un rimbalzo
  M.saltoBandiera = (id) => {
    if (!conqIds.has(id) || performance.now() >= conqFino) return null;
    const t = (performance.now() - (conqFino - 3900) - 1050) / 600;
    if (t < 0) return { nascosta: true };
    if (t >= 1) return null;
    return { dy: Math.abs(Math.cos(t * Math.PI * 1.5)) * (1 - t) * 34, a: Math.min(1, t / 0.12) };
  };
  if (window.GD_SIMBOLI) window.GD_SIMBOLI.set(false); // niente feste e animazioni
  // tratte commerciali del mondo sul globo (Andrea 05/12: "non vedo le tratte"): navi, aerei e convogli accesi di base,
  // senza toccare le preferenze salvate dal sito; e satelliti (Andrea 06/12); voli e mezzi militari restano spenti
  if (window.GD_GLOBO?.accendi) for (const k of ["mare", "aria", "terra", "satelliti"]) GD_GLOBO.accendi(k);
  if (LIVE) for (const b of ["zOra", "zEvento", "zFine"]) document.getElementById(b).hidden = true; // nel Live le fa il server
  if (!LAB) document.getElementById("zLab").hidden = true; // sul sito niente pannello LAB
  document.getElementById("zOra").onclick = () => { programma(); sfida(); };
  document.getElementById("zEvento").onclick = () => evento();
  document.getElementById("zFine").onclick = () => fineStagione();
  document.getElementById("zProvaFine").onclick = () => provaFinale();
  // cambio visuale (Andrea 04/12): Globo | Mappa, la scelta attiva in oro
  {
    const vista = document.getElementById("zVista");
    // su telefono (Andrea 05/12): tendina sotto il logo, si apre col tasto con il disegno della mappa
    const apri = el("button", "zvapri"); apri.type = "button"; apri.setAttribute("aria-label", "Visuale della mappa"); apri.setAttribute("aria-expanded", "false");
    const NS = "http://www.w3.org/2000/svg", ico = document.createElementNS(NS, "svg"); ico.setAttribute("viewBox", "0 0 24 24"); ico.setAttribute("aria-hidden", "true");
    const tr = document.createElementNS(NS, "path"); tr.setAttribute("d", "M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z M9 4v13.5 M15 6.5V20"); ico.append(tr); apri.append(ico);
    apri.onclick = (e) => { e.stopPropagation(); const a = vista.classList.toggle("aperta"); apri.setAttribute("aria-expanded", String(a)); };
    vista.prepend(apri);
    document.addEventListener("click", (e) => { if (!vista.contains(e.target) && vista.classList.contains("aperta")) { vista.classList.remove("aperta"); apri.setAttribute("aria-expanded", "false"); } });
    const segna = () => { const g = !!window.GD_GLOBO?.on; for (const x of vista.children) if (x.dataset.v) x.classList.toggle("on", (x.dataset.v === "globo") === g); };
    vista.onclick = (e) => {
      if (e.target.closest(".zvapri")) return;
      const st = e.target.closest("button")?.dataset.s;
      if (st === "musica") { // Andrea 06/12: il pulsante Musica apre il cursore del volume (web/js/musica.js)
        const a = volPop.hidden; volPop.hidden = !a; e.target.closest("button").setAttribute("aria-expanded", String(a));
        return;
      }
      if (st === "risorse") {
        stratoRis = !stratoRis;
        e.target.closest("button").classList.toggle("on", stratoRis); e.target.closest("button").setAttribute("aria-pressed", String(stratoRis));
        legendaRis.hidden = !stratoRis;
        M.refresh?.(); if (window.GD_GLOBO?.on) GD_GLOBO.set(true);
        return;
      }
      const v = e.target.closest("button")?.dataset.v;
      if (!v || !window.GD_GLOBO) return;
      if ((v === "globo") !== !!GD_GLOBO.on) GD_GLOBO.set(v === "globo");
      segna();
    };
    segna();
    // volume della musica (Andrea 06/12): cursore da 0 (spenta) a 100, sopra il pulsante Musica
    const bm = vista.querySelector('[data-s="musica"]');
    const volPop = el("div", "zvol"); volPop.hidden = true;
    const volTit = el("span", "zvoltit", "Volume musica"), volVal = el("b", "zvolval");
    const volIn = document.createElement("input"); volIn.type = "range"; volIn.min = "0"; volIn.max = "100"; volIn.step = "5"; volIn.setAttribute("aria-label", "Volume musica");
    const volSegna = () => {
      const v = window.GD_MUSICA?.volume ?? 0;
      volIn.value = String(v); volVal.textContent = v ? v + "%" : "Spenta";
      volIn.style.setProperty("--p", v + "%");
      if (bm) { bm.classList.toggle("on", v > 0); bm.setAttribute("aria-pressed", String(v > 0)); }
    };
    volIn.oninput = () => { if (window.GD_MUSICA) GD_MUSICA.volume = +volIn.value; volSegna(); };
    volPop.append(volTit, volIn, volVal);
    volPop.onclick = (e) => e.stopPropagation();
    vista.append(volPop);
    document.addEventListener("click", (e) => { if (!volPop.hidden && !vista.contains(e.target)) { volPop.hidden = true; bm?.setAttribute("aria-expanded", "false"); } });
    volSegna();
  }

  // accanto al logo: pallino rosso, stagione, data del mondo (una sfida = un mese) e ora vera
  const due = (n) => String(n).padStart(2, "0");
  const testo = el("span"), stagione = el("b");
  let EN = false;
  try { EN = (localStorage.getItem("alea.lang") || (/^it/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
  // Live (Andrea 06/12: "la data resta 01/2026"): il mese del mondo viene dal round del server (un round = un mese), riletto ogni minuto
  const leggiUltimo = () => fetch("dati/ultimo.json", { cache: "no-store" }).then((r) => r.json()).then((u) => {
    if (u.stagione) stagione.replaceChildren(el("span", "zlungo", EN ? "Season " : "Stagione "), el("span", "zcorto", "S"), String(u.stagione));
    if (LIVE && Number.isFinite(u.round)) { mesi = u.round; scriviData(); }
  }).catch(() => {});
  leggiUltimo(); if (LIVE) setInterval(leggiUltimo, 60000);
  document.getElementById("zData").replaceChildren(el("i", "zrec"), stagione, testo);
  const scriviData = () => { const ora = new Date(); testo.replaceChildren(`${due((mesi % 12) + 1)}/${2026 + Math.floor(mesi / 12)} ${due(ora.getHours())}:${due(ora.getMinutes())}`, el("span", "zlungo", `:${due(ora.getSeconds())}`)); };
  scriviData(); setInterval(scriviData, 1000);
  window.addEventListener("zero:sfida", () => { mesi++; scriviData(); });

  // ---------- Ultim'ora e notizie (Andrea 05/12: "dove vedere le ultime notizie rilevanti") ----------
  // striscia in basso al centro con le ultime notizie che scorrono; toccandola si apre l'elenco (ultime 30, con data
  // del mondo e bandiera; una notizia apre la tendina della nazione con lo zoom) e il tasto "Guarda il TG"
  const notizie = []; // { t, o, id, data, tipo }
  // titoli in stile giornalistico (Andrea 05/12): articoli giusti (l'Italia, gli Stati Uniti), verbo
  // al plurale quando serve, più versioni per ogni fatto scelte a caso
  const uno = (v) => v[Math.floor(Math.random() * v.length)];
  const maiusc = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  const sog = (o) => G.sog(G.name(o)), diN = (o) => G.pa("di", G.name(o)), aN = (o) => G.pa("a", G.name(o));
  const vb = (o, s, p) => (G.plur(G.name(o)) ? p : s);
  // Andrea 05/12: tono da agenzia, professionale e imparziale; più grave per le notizie negative, sobrio per le positive
  const TITOLI_NEWS = {
    conquista: (a, b, reg) => uno([
      `${reg} passa sotto il controllo ${diN(a)}`,
      `Scontri al confine: ${sog(a)} ${vb(a, "conquista", "conquistano")} ${reg}, finora territorio ${diN(b)}`,
      `${maiusc(sog(a))} ${vb(a, "avanza", "avanzano")} in ${reg}, ${sog(b)} ${vb(b, "arretra", "arretrano")}`,
    ]),
    contrattacco: (d, a, reg) => uno([
      `${maiusc(sog(d))} ${vb(d, "respinge", "respingono")} l'attacco ${diN(a)} e ${vb(d, "conquista", "conquistano")} ${reg}`,
      `Controffensiva ${diN(d)}: ${reg}, da cui era partito l'attacco, passa sotto il suo controllo`,
    ]),
    avanzata: (a, b, n) => uno([
      `${maiusc(sog(a))} ${vb(a, "conquista", "conquistano")} ${n} regioni ${diN(b)}`,
      `Offensiva ${diN(a)}: ${n} regioni ${diN(b)} passano sotto il suo controllo`,
    ]),
    caduta: (a, b, reg) => uno([
      `${maiusc(sog(b))} ${vb(b, "cessa", "cessano")} di esistere come Stato: l'ultima regione, ${reg}, passa ${aN(a)}`,
      `Con la perdita di ${reg}, ${sog(b)} ${vb(b, "perde", "perdono")} l'ultimo territorio. Il controllo passa ${aN(a)}`,
    ]),
    evento: (nome, o, reg) => uno(({
      "Incidente nucleare": [`Incidente in una centrale nucleare in ${reg}: le autorità ${diN(o)} avviano l'evacuazione dell'area`, `Allerta radiazioni in ${reg}, i paesi confinanti monitorano la situazione`],
      "Terremoto": [`Terremoto in ${reg}: danni e vittime, i soccorsi sono al lavoro`, `Forte scossa in ${reg}, ${sog(o)} ${vb(o, "dichiara", "dichiarano")} lo stato di emergenza`],
      "Epidemia": [`Epidemia in ${reg}: ${sog(o)} ${vb(o, "rafforza", "rafforzano")} i controlli alle frontiere`, `Aumentano i contagi in ${reg}, le autorità sanitarie invitano i paesi vicini alla cautela`],
      "Rivolta": [`Proteste in ${reg} contro il governo ${diN(o)}: scontri nelle principali città`, `Disordini in ${reg}, il governo ${diN(o)} annuncia misure straordinarie`],
      "Scoperta di petrolio": [`Scoperto un importante giacimento di petrolio in ${reg}`, `Nuove riserve di petrolio in ${reg}: attesi benefici per l'economia ${diN(o)}`],
      "Boom economico": [`Economia in crescita in ${reg}: i dati superano le attese`, `Dati positivi per l'economia ${diN(o)}, trainata da ${reg}`],
    })[nome] || [`${nome} in ${reg}`]),
    alleanza: (a, b) => uno([
      `${maiusc(sog(a))} e ${sog(b)} firmano un accordo di alleanza`,
      `Accordo tra ${sog(a)} e ${sog(b)}: i due paesi ora sono alleati`,
    ]),
    rottura: (x, o) => uno([
      `${maiusc(sog(x))} ${vb(x, "interrompe", "interrompono")} l'alleanza con ${sog(o)}`,
      `Si chiude l'alleanza tra ${sog(x)} e ${sog(o)}`,
    ]),
    rifiuto: (x, o) => uno([
      `${maiusc(sog(x))} ${vb(x, "respinge", "respingono")} la proposta di unione ${diN(o)} e ${vb(x, "interrompe", "interrompono")} l'alleanza`,
      `No all'unione: ${sog(x)} ${vb(x, "chiude", "chiudono")} anche l'alleanza con ${sog(o)}`,
    ]),
    unione: (n1, n2, nuova) => uno([
      `${maiusc(G.sog(n1))} e ${G.sog(n2)} si uniscono in un solo Stato: nasce ${G.sog(nuova)}`,
      `Nasce ${G.sog(nuova)}, dall'unione ${G.pa("di", n1)} e ${G.pa("di", n2)}`,
    ]),
  };
  const CAT_NEWS = { guerra: "Guerra", caduta: "Cade uno Stato", evento: "Dal mondo", diplomazia: "Diplomazia", nascita: "Nuovo Stato" };
  const striscia = el("button", "zultima"); striscia.type = "button"; striscia.hidden = true;
  const strEt = el("b", null, "ULTIM'ORA"), strVia = el("span", "zultvia"), strTesto = el("span", "zulttesto");
  strVia.append(strTesto); striscia.append(strEt, strVia);
  const pannelloNews = el("div", "znews"); pannelloNews.hidden = true;
  document.body.append(striscia, pannelloNews);
  const dataMondo = () => `${String((mesi % 12) + 1).padStart(2, "0")}/${2026 + Math.floor(mesi / 12)}`;
  // tipo: guerra, caduta, evento, diplomazia, nascita · k: categoria per il TG del sito (G.chron)
  function cronaca(t, o, tipo, id, k, foto) {
    notizie.unshift({ t, o, id: id ?? G.capital?.(o) ?? G.ownedBy(o)[0], data: dataMondo(), tipo, k, foto });
    if (notizie.length > 30) notizie.length = 30;
    if (k) try { G.chron(o, t, k); } catch (e) { /* niente */ }
    scriviStriscia(); if (!pannelloNews.hidden) scriviNews();
  }
  function scriviStriscia() {
    striscia.hidden = !notizie.length;
    // divisorio evidente tra una notizia e l altra (Andrea 06/12): trattino rosso tra due spazi
    const ultime = notizie.slice(0, 6).map((n) => n.t);
    strTesto.replaceChildren(...ultime.flatMap((t, i) => i ? [el("i", "zultsep"), t] : [t]));
    strTesto.style.animationDuration = Math.max(18, ultime.join("").length / 7 + ultime.length * 2) + "s";
    striscia.classList.remove("nuova"); void striscia.offsetWidth; striscia.classList.add("nuova");
  }
  function scriviNews() {
    const testa = el("div", "znewstesta");
    testa.append(el("span", "zsetich", "Ultime notizie"), bottone("zx", "×", () => { pannelloNews.hidden = true; }));
    const lista = el("div", "znewslista");
    for (const n of notizie) {
      const r = el("button", "znewsriga " + n.tipo); r.type = "button";
      const vivo = n.o != null && G.ownedBy(n.o).length;
      const tx = el("span", "znewst"); tx.append(el("small", "znewscat", CAT_NEWS[n.tipo] || ""), el("span", null, n.t));
      r.append(el("span", "znewsdata", n.data), vivo ? bandiera(n.o, "zstb") : el("span", "zstb"), tx);
      if (vivo) r.onclick = () => { const id = G.state.owner[n.id] === n.o ? n.id : G.ownedBy(n.o)[0]; pannelloNews.hidden = true; apri(id, true); };
      else r.disabled = true;
      lista.append(r);
    }
    const tg = bottone("znewstg", "Guarda il TG", () => { pannelloNews.hidden = true; window.GD_TG?.apri(); });
    if (!window.GD_TG) tg.disabled = true;
    pannelloNews.replaceChildren(testa, lista, tg);
  }
  const TONO_NEWS = (n) => (n.tipo === "guerra" || n.tipo === "caduta" ? "negativo" : n.tipo === "evento" ? (n.k === "crisis" ? "negativo" : "positivo") : n.tipo === "nascita" || n.k === "ally" ? "positivo" : "neutro");
  const K_TIPO = { guerra: "war", caduta: "elim", evento: "crisis", diplomazia: "ally", nascita: "rise" };
  window.GD_TG_FONTE = () => notizie.filter((n) => n.o != null && G.ownedBy(n.o).length).map((n) => ({ k: n.k || K_TIPO[n.tipo], o: n.o, id: G.state.owner[n.id] === n.o ? n.id : undefined, t: n.t, tono: TONO_NEWS(n), foto: n.foto }));
  if (LAB) window.GD_TG_VOCE = (t, g, tono) => `/__lab/voce?g=${g === "m" ? "m" : "f"}&tono=${tono || "neutro"}&t=${encodeURIComponent(t)}`;
  striscia.onclick = () => { if (pannelloNews.hidden) { scriviNews(); pannelloNews.hidden = false; } else pannelloNews.hidden = true; };
  window.addEventListener("zero:esito", (e) => {
    const d = e.detail;
    if (!d.presi) return; // le sfide respinte senza conquista non fanno notizia
    const reg = d.ids?.length ? G.origName(d.ids[0]) : G.name(d.d), dove = d.ids?.[0];
    if (!d.vinceA) {
      if (!G.ownedBy(d.a).length) cronaca(TITOLI_NEWS.caduta(d.d, d.a, reg), d.d, "caduta", dove, "elim", "caduta");
      else cronaca(TITOLI_NEWS.contrattacco(d.d, d.a, reg), d.d, "guerra", dove, "war", "guerra");
      return;
    }
    if (!G.ownedBy(d.d).length) cronaca(TITOLI_NEWS.caduta(d.a, d.d, reg), d.a, "caduta", dove, "elim", "caduta");
    else cronaca(d.presi > 1 ? TITOLI_NEWS.avanzata(d.a, d.d, d.presi) : TITOLI_NEWS.conquista(d.a, d.d, reg), d.a, "guerra", dove, "war", "guerra");
  });

  // bandiere pronte prima di mostrare il mondo (al massimo 6 s)
  const srcs = new Set();
  const pronta = (s) => new Promise((r) => { const e = M.flagEntry ? M.flagEntry(s) : null, i = e ? e.img : new Image(); if (e && e.ready) return r(); if (!e) i.src = s; i.addEventListener("load", r); i.addEventListener("error", r); });
  // schermata iniziale (Andrea 05/12): barra che avanza con le bandiere caricate, poi "Entra nel gioco"
  const intro = document.getElementById("zIntro"), inBarra = document.getElementById("zinBarra"), inTesto = document.getElementById("zinTesto"), inPct = document.getElementById("zinPct"), inEntra = document.getElementById("zinEntra");
  let caricate = 0, mostrato = 0;
  const avanza = (v, t) => { mostrato = Math.max(mostrato, v); if (inBarra) inBarra.style.width = mostrato + "%"; if (inPct) inPct.textContent = Math.round(mostrato) + "%"; if (t && inTesto) inTesto.textContent = t; };
  avanza(LIVE ? 10 : 25, LIVE ? "Mi collego al mondo" : "Carico la mappa del mondo");
  const contaB = (pr) => pr.then(() => { caricate++; avanza(25 + (caricate / Math.max(1, srcs.size)) * 65, `Bandiere delle nazioni ${caricate}/${srcs.size}`); });
  // Live: prima il mondo vero dal server (zero-live.js); se non arriva si riprova da soli tra un minuto
  (LIVE ? API().carica(avanza).catch((e) => {
    console.error(e);
    if (inTesto) inTesto.textContent = "Segnale assente: riprovo da solo tra un minuto";
    setTimeout(() => location.reload(), 60000);
    return Promise.reject(e);
  }) : Promise.resolve()).then(() => {
    for (const o of G.owners()) { const s = G.flagSrc(o); if (s) srcs.add(s); }
    return Promise.race([Promise.all([...srcs].map((x) => contaB(pronta(x)))), pausa(6000)]);
  }).then(() => {
    if (!LIVE) { storiaItalia(); allenzeIniziali(); }
    profilo(); bentornato(); disegnaStagione();
    M.rebuild(); if (window.GD_GLOBO) GD_GLOBO.set(true);
    avanza(100, "Pronto");
    if (inEntra) setTimeout(() => { inEntra.hidden = false; inEntra.focus(); }, 350);
  });
  // profilo del giocatore (Andrea 05/12): nuovo giocatore → presentazione in 4 passi e scelta del nome;
  // giocatore con profilo → "Bentornato" con livello, monete e ultima visita. Nel laboratorio sta solo in questo browser.
  const PROF_K = "zero-profilo";
  let prof = null;
  try { prof = JSON.parse(localStorage.getItem(PROF_K) || "null"); } catch (e) { prof = null; }
  const salvaProf = () => { try { localStorage.setItem(PROF_K, JSON.stringify(prof)); } catch (e) { /* niente */ } };
  function nomeProfilo() {
    const n = prof?.nome || (LIVE && API()?.io?.nome) || "Giocatore", ava = document.getElementById("zpAva");
    document.querySelector(".zpnome").textContent = n;
    if (!ava.classList.contains("foto")) ava.textContent = n.charAt(0).toUpperCase();
  }
  nomeProfilo();
  const faTempo = (ms) => { const m = Math.round(ms / 60000); return m < 2 ? "poco fa" : m < 60 ? `${m} minuti fa` : m < 120 ? "un'ora fa" : m < 1440 ? `${Math.round(m / 60)} ore fa` : m < 2880 ? "ieri" : `${Math.round(m / 1440)} giorni fa`; };
  // Live: il profilo è quello del server (stesso codice nel browser del sito, alea.id); il nome scelto vale come profilo
  function bentornato() {
  if (LIVE) { const io = API().io; prof = io?.scelto ? { nome: io.nome, visto: prof?.visto } : null; nomeProfilo(); }
  if (prof && intro) {
    const L = window.AM_LIVELLI, lv = L ? L.stato(xp).livello : 1;
    intro.querySelector(".zinmotto").textContent = `Bentornato, ${prof.nome}`;
    const info = el("p", "zininfo");
    info.append(el("span", null, "Livello "), el("b", null, String(lv)), el("i", null, "·"), el("b", null, monete.toLocaleString("it-IT")), el("span", null, " monete"));
    if (prof.visto) info.append(el("i", null, "·"), el("span", null, "ultima visita " + faTempo(Date.now() - prof.visto)));
    intro.querySelector(".zinmotto").after(info);
    inEntra.textContent = "Continua";
  } else if (inEntra) inEntra.textContent = "Inizia";
  }
  if (!LIVE) bentornato();
  const PASSI = [
    ["Benvenuto in Alea Mundi", "Ogni pochi minuti due nazioni confinanti si sfidano ai dadi. Chi vince conquista territori, chi perde tutto scompare dalla mappa."],
    ["Tu muovi i fili", "Tocca una nazione. Con le monete puoi sostenerla o crearle disordini. Puoi anche cercarle alleati, isolarla dagli altri o fonderla con un alleato in un’unica nazione."],
    ["La stagione", "Dura 6 giorni. Punta sulla nazione che alla fine avrà più territori: più la vittoria è improbabile, più monete vinci."],
  ];
  function presentazione() {
    const ov = el("div", "zbenv"), box = el("div", "zbenvbox");
    ov.append(box); document.body.append(ov);
    let i = 0;
    const passo = () => {
      const testa = el("div", "zbenvtesta");
      testa.append(el("span", "zbenvnum", `${i + 1}/${PASSI.length + 1}`));
      if (i < PASSI.length) testa.append(bottone("zbenvsalta", "Salta", () => { i = PASSI.length; passo(); }));
      const kids = [testa];
      if (i < PASSI.length) {
        kids.push(el("h2", null, PASSI[i][0]), el("p", null, PASSI[i][1]));
        const az = el("div", "zbenvaz");
        if (i > 0) az.append(bottone("zbenvind", "Indietro", () => { i--; passo(); }));
        az.append(bottone("zbenvok", "Avanti", () => { i++; passo(); }));
        kids.push(az);
      } else {
        // account (Andrea 06/12): Google oppure nome + PIN, così monete e partite si ritrovano su altri dispositivi
        const io = LIVE ? API()?.io : null;
        kids.push(el("h2", null, "Crea il tuo profilo"), el("p", null, "Così ritrovi monete e partite anche su altri dispositivi."));
        if (io?.googleAttivo) kids.push(bottone("zacgoogle", "Entra con Google", () => API().google()), el("div", "zacoppure", "oppure"));
        const campo = el("input", "zbenvnome"); campo.type = "text"; campo.maxLength = 20; campo.placeholder = "Il tuo nome"; campo.autocomplete = "nickname";
        const pin = LIVE ? campoPin() : null;
        const az = el("div", "zbenvaz"), vai = bottone("zbenvok", "Inizia a giocare", async () => {
          const nome = campo.value.trim();
          if (LIVE) {
            vai.disabled = true;
            const r = await API().profiloPin(nome, pin.value);
            if (!r.ok) { vai.disabled = false; return avviso(r.errore || "Nome non disponibile: scegline un altro"); }
          }
          prof = { nome, creato: Date.now(), visto: Date.now() }; salvaProf(); nomeProfilo();
          ov.classList.add("esce"); setTimeout(() => ov.remove(), 500);
          avviso(`Benvenuto, ${nome}: tocca una nazione per iniziare`, true);
        });
        const pronto = () => { vai.disabled = campo.value.trim().length < 2 || (pin && !/^[0-9]{4,6}$/.test(pin.value)); };
        pronto();
        campo.oninput = pronto; if (pin) pin.oninput = pronto;
        for (const c of [campo, pin]) if (c) c.onkeydown = (e) => { if (e.key === "Enter" && !vai.disabled) vai.click(); };
        az.append(bottone("zbenvind", "Indietro", () => { i--; passo(); }), vai);
        kids.push(campo);
        if (pin) kids.push(pin, el("p", "zacnota", "Il PIN (da 4 a 6 cifre) serve per entrare da un altro dispositivo."));
        kids.push(az);
        if (LIVE) kids.push(bottone("zaclink", "Hai già un profilo? Entra", () => { ov.remove(); accesso(); }));
        setTimeout(() => campo.focus(), 50);
      }
      box.replaceChildren(...kids);
      box.classList.remove("entra"); void box.offsetWidth; box.classList.add("entra");
    };
    passo();
  }
  // ---------- account (Andrea 06/12) ----------
  const campoPin = (ph) => { const p = el("input", "zbenvnome zacpin"); p.type = "password"; p.inputMode = "numeric"; p.maxLength = 6; p.autocomplete = "off"; p.placeholder = ph || "PIN (4-6 cifre)"; return p; };
  // finestra semplice nello stile della presentazione: titolo, testo, contenuto, pulsanti
  function finestra(titolo, testo, corpo, azioni) {
    const ov = el("div", "zbenv"), box = el("div", "zbenvbox entra");
    const chiudi = () => { ov.classList.add("esce"); setTimeout(() => ov.remove(), 400); };
    const testa = el("div", "zbenvtesta"); testa.append(el("span", "zbenvnum", "Account"), bottone("zbenvsalta", "Chiudi", chiudi));
    box.append(testa, el("h2", null, titolo));
    if (testo) box.append(el("p", null, testo));
    box.append(...corpo);
    if (azioni?.length) { const az = el("div", "zbenvaz"); az.append(...azioni); box.append(az); }
    ov.append(box); ov.addEventListener("click", (e) => { if (e.target === ov) chiudi(); });
    document.body.append(ov);
    return chiudi;
  }
  // entra in un profilo che hai già (da un altro dispositivo): Google oppure nome + PIN
  function accesso() {
    const io = API()?.io, corpo = [];
    if (io?.googleAttivo) corpo.push(bottone("zacgoogle", "Entra con Google", () => API().google()), el("div", "zacoppure", "oppure"));
    const nome = el("input", "zbenvnome"); nome.type = "text"; nome.maxLength = 40; nome.placeholder = "Nome del profilo"; nome.autocomplete = "username";
    const pin = campoPin("PIN");
    const entra = bottone("zbenvok", "Entra", async () => {
      entra.disabled = true;
      const r = await API().accedi(nome.value.trim(), pin.value);
      if (!r.ok) { entra.disabled = false; return avviso(r.errore || "Nome o PIN sbagliati"); }
      API().usaProfilo(r.id);
    });
    const pronto = () => { entra.disabled = nome.value.trim().length < 2 || !/^[0-9]{4,6}$/.test(pin.value); };
    pronto(); nome.oninput = pronto; pin.oninput = pronto;
    pin.onkeydown = (e) => { if (e.key === "Enter" && !entra.disabled) entra.click(); };
    corpo.push(nome, pin, el("p", "zacnota", "Il profilo di questo dispositivo verrà sostituito da quello in cui entri."));
    finestra("Entra nel tuo profilo", null, corpo, [entra]);
    setTimeout(() => nome.focus(), 50);
  }
  // il tuo account: come è collegato, collega Google, imposta nome e PIN, entra in un altro profilo
  function account() {
    const io = API()?.io || {}, corpo = [];
    const stato = io.google ? "Collegato a Google" + (io.pin ? " e protetto da PIN" : "") : io.pin ? "Protetto da nome e PIN" : "Solo su questo dispositivo: collega Google o imposta un PIN per non perderlo";
    corpo.push(el("p", "zacstato" + (io.google || io.pin ? " ok" : ""), stato));
    let chiudi = null;
    if (io.googleAttivo && !io.google) corpo.push(bottone("zacgoogle", "Collega Google", () => API().google()));
    if (!io.pin) {
      const pin = campoPin();
      const salva = bottone("zbenvind zacsalva", "Imposta il PIN", async () => {
        salva.disabled = true;
        const r = await API().profiloPin(io.nome || prof?.nome || "", pin.value);
        if (!r.ok) { salva.disabled = false; return avviso(r.errore || "PIN non salvato"); }
        avviso("PIN salvato: ora puoi entrare anche da altri dispositivi", true); chiudi?.();
      });
      salva.disabled = true; pin.oninput = () => { salva.disabled = !/^[0-9]{4,6}$/.test(pin.value); };
      corpo.push(el("p", "zacnota", `Nome del profilo: ${io.nome || prof?.nome || "—"}`), pin, salva);
    }
    chiudi = finestra("Il tuo account", null, corpo, [bottone("zbenvind", "Entra in un altro profilo", () => { chiudi(); setTimeout(accesso, 420); })]);
  }
  // tornando da Google con un profilo nuovo senza nome: si chiede solo il nome
  function soloNome() {
    const nome = el("input", "zbenvnome"); nome.type = "text"; nome.maxLength = 20; nome.placeholder = "Il tuo nome"; nome.autocomplete = "nickname";
    let chiudi = null;
    const ok = bottone("zbenvok", "Inizia a giocare", async () => {
      ok.disabled = true;
      const r = await API().nome(nome.value.trim());
      if (!r.ok) { ok.disabled = false; return avviso(r.errore || "Nome non disponibile: scegline un altro"); }
      prof = { nome: nome.value.trim(), creato: Date.now(), visto: Date.now() }; salvaProf(); nomeProfilo(); chiudi();
      avviso(`Benvenuto, ${prof.nome}: tocca una nazione per iniziare`, true);
    });
    ok.disabled = true; nome.oninput = () => { ok.disabled = nome.value.trim().length < 2; };
    nome.onkeydown = (e) => { if (e.key === "Enter" && !ok.disabled) ok.click(); };
    chiudi = finestra("Come ti chiami?", "Account Google collegato. È il nome che vedranno gli altri giocatori.", [nome], [ok]);
    setTimeout(() => nome.focus(), 50);
  }
  const MSG_GOOGLE = { ok: ["Account Google collegato", true], annullato: ["Accesso con Google annullato"], errore: ["Accesso con Google non riuscito: riprova"],
    altro: ["Questo profilo è già collegato a un altro account Google"], spento: ["Accesso con Google non disponibile in questo momento"], scaduto: ["Accesso con Google scaduto: riprova"] };
  if (LIVE) document.querySelector("#zProfilo .zpliv")?.addEventListener("click", (e) => { e.stopPropagation(); account(); });
  if (LIVE) { const n = document.querySelector("#zProfilo .zpliv"); if (n) { n.title = "Il tuo account"; n.setAttribute("role", "button"); n.tabIndex = 0; n.onkeydown = (e) => { if (e.key === "Enter") account(); }; } }
  // laboratorio: ripartire come un giocatore nuovo
  document.getElementById("zNuovo")?.addEventListener("click", () => { try { localStorage.removeItem(PROF_K); } catch (e) { /* niente */ } location.reload(); });
  if (inEntra) inEntra.onclick = () => {
    const g = LIVE ? window.ZERO_GOOGLE : null;
    if (prof) { prof.visto = Date.now(); salvaProf(); } else if (g === "ok" && !API()?.io?.scelto) setTimeout(soloNome, 500); else setTimeout(presentazione, 500);
    if (g && MSG_GOOGLE[g] && !(g === "ok" && !prof)) setTimeout(() => avviso(...MSG_GOOGLE[g]), 900);
    // un tocco sblocca audio e voce del TG per tutta la sessione
    try { const A = new (window.AudioContext || window.webkitAudioContext)(); A.resume().then(() => A.close()); } catch (e) { /* niente */ }
    intro.classList.add("esce"); if (LIVE) API().avvia(window.ZERO); else programma(); // le sfide automatiche partono quando si entra setTimeout(() => intro.remove(), 900);
  };

  // per zero-live.js: la diretta vera usa la stessa sfida, la stessa tendina e gli stessi avvisi
  window.ZERO = {
    sfida, avviso, profilo, cronaca, finale, apri, // apri: per le prove dal browser (scheda del paese)
    occupato: () => inCorso,
    aggiorna() { firmaStag = ""; disegnaStagione(); if (aperta && !scelta) apri(aperta); },
    puntata(p) { if (p !== undefined) { puntata = p; firmaStag = ""; disegnaStagione(); } return puntata; },
  };

  // laboratorio (Andrea 05/12: "abilitamene già alcune"): alleanze di partenza tra paesi con risorse complementari,
  // così le tratte delle risorse si vedono subito. Restano finché qualcuno non le rompe.
  function allenzeIniziali() {
    const COPPIE = [["ITA", "DZA"], ["DEU", "NOR"], ["USA", "SAU"], ["CHN", "RUS"], ["JPN", "AUS"], ["FRA", "MAR"], ["IND", "ARE"], ["BRA", "ARG"], ["GBR", "CAN"], ["KOR", "IDN"]];
    for (const [a, b] of COPPIE) { const oa = G.state.owner[a], ob = G.state.owner[b]; if (oa != null && ob != null && oa !== ob && G.rel(oa, ob)?.t !== "ally") alleaRel(oa, ob); }
  }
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
