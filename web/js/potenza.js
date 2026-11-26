// Alea Mundi — "La tua potenza" (pagina potenza.html): la tua potenza contro i bot sul mondo intero, a turni simultanei.
// Regole e bot in js/potenza-motore.js (GD_POT); mappa e bandiere quelle del sito (js/map.js, js/game.js).
(function () {
  "use strict";
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const GD = window.GD, G = GD.game, M = GD.map, META = GD.META, POT = window.GD_POT;
  const $ = (s) => document.querySelector(s);
  let LANG = "";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  const EN = LANG === "en" && window.GD_EN ? window.GD_EN : null;
  const L = (it, en) => (EN ? en : it);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NT = (id) => (EN ? META[id].en || META[id].n : META[id].n); // nome del territorio
  const COL = ["#ffd36b", "#5fd4ff", "#ff6b6b", "#7ee08a", "#c79bff", "#ff9a52"]; // colori delle potenze (badge e frecce)
  const TOUCH = matchMedia("(pointer: coarse)").matches;
  G.save = () => {}; // questa pagina non tocca la partita salvata dell'app
  const urlPartita = new URL(location.href);
  const tipoOnline = ["solo", "multi"].includes(urlPartita.searchParams.get("gioco")) ? urlPartita.searchParams.get("gioco") : null;
  let sala = null, manoInviata = false, richiestaSala = false, serverOff = 0;
  // livello del profilo (Andrea 25/11): carte e bandiere sbloccate. null = non ancora noto
  const LV = window.AM_LIVELLI;
  let mioLivello = null;

  // ---------- bandiere preimpostate (5 libere, 5 da sbloccare con una donazione: per ora bloccate) ----------
  const svg = (body) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">${body}</svg>`);
  const star = (cx, cy, r, f) => { let d = ""; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.4 : r; d += (k ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1); } return `<path d="${d}Z" fill="${f}"/>`; };
  const PRESET = [
    { n: L("Bande d'oro", "Golden bands"), s: svg(`<rect width="300" height="200" fill="#123b2a"/><path d="M0 200 L300 0 L300 60 L90 200Z" fill="#e8b422"/><path d="M0 140 L210 0 L120 0 L0 80Z" fill="#111"/>`) },
    { n: L("Croce boreale", "Boreal cross"), s: svg(`<rect width="300" height="200" fill="#e9e6ef"/><rect x="80" width="44" height="200" fill="#5b2b8c"/><rect y="78" width="300" height="44" fill="#5b2b8c"/>`) },
    { n: L("Sole nascente", "Rising sun"), s: svg(`<rect width="300" height="200" fill="#0f2d5c"/><circle cx="150" cy="200" r="90" fill="#ff8a1e"/>${[...Array(9)].map((_, k) => { const a = Math.PI + ((k + 0.5) * Math.PI) / 9; return `<path d="M150 200 L${150 + 220 * Math.cos(a - 0.06)} ${200 + 220 * Math.sin(a - 0.06)} L${150 + 220 * Math.cos(a + 0.06)} ${200 + 220 * Math.sin(a + 0.06)}Z" fill="#ff8a1e" opacity="0.5"/>`; }).join("")}`) },
    { n: L("Stella del mare", "Sea star"), s: svg(`<rect width="300" height="200" fill="#0b7a75"/><rect y="66" width="300" height="68" fill="#f4f1e8"/>${star(150, 100, 30, "#0b7a75")}`) },
    { n: L("Quarti", "Quarters"), s: svg(`<rect width="300" height="200" fill="#f4f1e8"/><rect width="150" height="100" fill="#c1272d"/><rect x="150" y="100" width="150" height="100" fill="#c1272d"/>`) },
    { n: L("Corona imperiale", "Imperial crown"), locked: true, s: svg(`<rect width="300" height="200" fill="#4a0e3c"/><rect x="8" y="8" width="284" height="184" fill="none" stroke="#e8b422" stroke-width="6"/><path d="M95 130 L105 70 L130 100 L150 60 L170 100 L195 70 L205 130Z" fill="#e8b422"/><rect x="95" y="132" width="110" height="14" fill="#e8b422"/>`) },
    { n: L("Mezzaluna e stelle", "Crescent and stars"), locked: true, s: svg(`<rect width="300" height="200" fill="#0d4f3c"/><circle cx="130" cy="100" r="50" fill="#f4f1e8"/><circle cx="148" cy="100" r="42" fill="#0d4f3c"/>${star(200, 80, 14, "#f4f1e8")}${star(215, 118, 10, "#f4f1e8")}`) },
    { n: L("Tridente", "Trident"), locked: true, s: svg(`<rect width="300" height="200" fill="#08306b"/><rect y="150" width="300" height="50" fill="#1d5fa8"/><path d="M146 40 h8 v120 h-8Z M120 50 q0 40 30 40 q30 0 30 -40 h-8 q0 30 -22 30 q-22 0 -22 -30Z M146 30 l4 -14 l4 14Z" fill="#e8b422"/>`) },
    { n: L("Rosa dei venti", "Compass rose"), locked: true, s: svg(`<rect width="300" height="200" fill="#1a1a2e"/><path d="M150 25 L163 87 L225 100 L163 113 L150 175 L137 113 L75 100 L137 87Z" fill="#d9d9e6"/><path d="M150 60 L157 93 L190 100 L157 107 L150 140 L143 107 L110 100 L143 93Z" fill="#c1272d"/>`) },
    { n: L("Monte e sole", "Mountain and sun"), locked: true, s: svg(`<rect width="300" height="200" fill="#7fb7e6"/><circle cx="210" cy="70" r="28" fill="#ffd36b"/><path d="M0 200 L110 60 L170 140 L210 100 L300 200Z" fill="#2f4858"/><path d="M110 60 L132 88 L118 84 L102 92 L95 80Z" fill="#fff"/>`) },
  ];
  let bandiera = PRESET[0].s, presetSel = 0, caricamentoBandiera = 0;

  // ---------- mondo: territori, confini, aree ----------
  const mappa = window.GD_POT_MAPPA;
  const topoPaesi = window.GEO_DATA.topology;
  const topoRegioni = { ...topoPaesi, objects: { countries: { type: "GeometryCollection", geometries: mappa.geometrie } } };
  let mondo = null, statoBase;
  function preparaMondo(prossimo = mappa.mondo) {
    if (!statoBase) inizializzaMappa();
    const compatta = prossimo === mappa.mondo;
    G.state = structuredClone(statoBase);
    G.state.owner = Object.fromEntries(prossimo.ids.map((id) => [id, id]));
    G.adj = prossimo.adj;
    window.GEO_DATA.topology = compatta ? topoRegioni : topoPaesi;
    if (mondo && (mondo === mappa.mondo) !== compatta) M.build(G.settings.projection);
    mondo = prossimo;
  }
  function inizializzaMappa() {
    G.newGame("classica");
    statoBase = G.state;
    for (const id of mappa.mondo.ids) {
      META[id] = { ...mappa.mondo.meta[id], land: mappa.mondo.terra[id] };
      window.GD_CENTRI[id] = window.GD_CENTRI[mappa.centri[id]];
    }
  }

  // ---------- partita ----------
  let s = null, giocatori = null, piano = null, sel = null, carta = null, timer = 0, tEnd = 0, anim = false, mostra = null;
  let ME = 0;
  const oid = (i) => "P" + i;
  // stato visibile sulla mappa: proprietari e truppe (durante l'animazione cambiano un passo alla volta)
  function sync(own, tr) {
    const o = {};
    for (const id in own) o[id] = own[id] === null ? id : oid(own[id]);
    G.state.owner = o;
    mostra = { own: Object.assign({}, own), tr: Object.assign({}, tr) };
  }
  function inizia(cfg) {
    preparaMondo();
    giocatori = cfg.giocatori;
    caricaPartita(POT.nuova(mondo, giocatori, { modo: cfg.modo, seed: cfg.seed }));
  }
  function caricaPartita(stato) {
    s = stato;
    G.state.nations = {};
    s.pl.forEach((p) => {
      if (!p.bandiera) p.bandiera = PRESET[p.preset]?.s || (META[p.casa] && window.FLAG_DATA[META[p.casa].f]) || GD.fallbackFlag(p.casa);
      G.state.nations[oid(p.i)] = { n: p.nome, flag: p.bandiera, home: p.casa };
    });
    sync(s.own, s.tr);
    M.rebuild();
    preload().then(() => M.rebuild());
    $("#setup").classList.add("hidden"); $("#fine").classList.add("hidden");
    $("#pStanza").classList.add("hidden");
    for (const x of ["#hud", "#bPronto", "#potList", "#carte"]) $(x).hidden = false;
    listaCapitali.hidden = true; hCapitali.setAttribute("aria-expanded", "false");
    if (s.fine) fine();
    else nuovoTurno();
    M.focus([s.pl[ME].casa, ...mondo.adj[s.pl[ME].casa]], 1200, { top: 90, bottom: 140, maxZoom: 6 });
  }
  function preload() {
    const srcs = s.pl.map((p) => p.bandiera);
    return Promise.race([Promise.all(srcs.map((src) => new Promise((res) => { const e = M.flagEntry(src), img = e.img; if (e.ready) return res(); if (img.decode) img.decode().then(res, res); else img.onload = img.onerror = res; }))), new Promise((r) => setTimeout(r, 4000))]);
  }

  function nuovoTurno() {
    piano = { metti: {}, ordini: [], carte: [] };
    sel = null; carta = null;
    const spareggio = s.modo === "rapida" && s.turno > s.turni;
    $("#hTurnoLabel").textContent = spareggio ? L("Spareggio", "Tiebreak") : L("Turno", "Turn");
    $("#hTurno").textContent = !spareggio && (s.modo === "rapida" || s.modo === "capitali")
      ? `${s.turno}/${s.turni}` : String(s.turno);
    const sec = cfgTempo;
    clearInterval(timer);
    if (sala) {
      $("#hTempo").hidden = sala.chiude == null;
      if (sala.chiude != null) {
        const aggiorna = () => {
          const r = Math.max(0, Math.ceil((sala.chiude - (Date.now() + serverOff)) / 1000));
          $("#hTimer").textContent = r;
          $("#hTimer").classList.toggle("poco", r <= 10);
          if (!r) $("#bPronto").disabled = true;
        };
        aggiorna();
        timer = setInterval(aggiorna, 250);
      }
    } else if (sec) {
      tEnd = Date.now() + sec * 1000;
      timer = setInterval(() => { const r = Math.max(0, Math.ceil((tEnd - Date.now()) / 1000)); $("#hTimer").textContent = r; $("#hTimer").classList.toggle("poco", r <= 10); if (!r) pronto(); }, 250);
      $("#hTempo").hidden = false;
    } else $("#hTempo").hidden = true;
    $("#bPronto").disabled = manoInviata || !!(sala && s.pl[ME].fuori);
    if (s.pl[ME].fuori) {
      hint(L("La tua potenza è stata eliminata: guardi la fine della partita.", "Your power has been eliminated: watching the rest of the game."));
      if (!sala) setTimeout(pronto, 600);
    }
    else if (manoInviata) messaggioAttesa();
    else hint(primoAiuto());
    render();
  }
  const primoAiuto = () => {
    if (s.turno === 1) return L("Tocca un tuo territorio per piazzare i rinforzi, poi un territorio confinante per attaccarlo. Quando hai finito: Pronto.", "Tap one of your territories to place reinforcements, then a bordering territory to attack it. When done: Ready.");
    if (s.modo === "rapida" && s.turno > s.turni) return L("Parità al primo posto. Vince chi chiude il turno con più territori di tutti.", "Tied for first. The player with the most territories at the end of the turn wins.");
    return L("Piazza i rinforzi, dai gli ordini, gioca le carte. Poi Pronto.", "Place reinforcements, give orders, play cards. Then Ready.");
  };

  // quanto resta da piazzare / energia ancora libera, contando il piano
  const rinfTot = () => POT.rinforzi(s, mondo, ME);
  const rinfUsati = () => Object.values(piano.metti).reduce((a, b) => a + b, 0);
  const enUsata = () => piano.carte.reduce((a, c) => a + POT.CARTE[c.c].costo, 0) + piano.ordini.filter((o) => o.para).length * POT.CARTE.paracadutisti.costo
    + piano.ordini.filter((o) => o.ponte).length * POT.CARTE.ponte.costo;
  const cartaOrdine = (k, o) => (k === "paracadutisti" && o.para) || (k === "ponte" && o.ponte);
  const enLibera = () => Math.max(0, s.pl[ME].energia - (manoInviata ? 0 : enUsata()));
  const usciti = (id) => piano.ordini.filter((o) => o.da === id).reduce((a, o) => a + o.n, 0);
  const extra = (id) => (piano.metti[id] || 0) + piano.carte.filter((c) => c.c === "rinforzi" && c.t === id).length * 5;
  const disp = (id) => s.tr[id] + extra(id) - 1 - usciti(id);

  function render() {
    renderCapitali();
    $("#hRinf").textContent = `+${rinfTot() - rinfUsati()}`;
    $("#hRinf").classList.toggle("todo", rinfTot() - rinfUsati() > 0);
    $("#hEnN").textContent = String(enLibera());
    $("#hPortafoglio").hidden = !sala;
    if (sala) $("#hSaldo").textContent = String(sala.punti);
    renderLista(); renderCarte(); renderSel();
    M.refresh();
  }
  function renderLista() {
    const box = $("#potList"); box.replaceChildren();
    const c = classificaPartita(), tot = Object.keys(s.own).length;
    for (const r of c) {
      const p = s.pl[r.p], row = el("div", "prow" + (r.p === ME ? " p-mio" : "") + (p.fuori ? " out" : ""));
      const f = el("img", "pflag"); f.src = p.bandiera; f.alt = "";
      const sw = el("i", "psw"); sw.style.background = COL[r.p];
      row.append(sw, f, el("span", "pn", p.nome), (() => { const t = el("span", "pt mono"); if (p.fuori) t.append(ICO("teschio")); else t.textContent = s.modo === "capitali" ? contiCapitali(r.p) : `${r.terr} · ${r.truppe}`; return t; })());
      row.title = L(`${r.terr} territori su ${tot}, ${r.truppe} truppe`, `${r.terr} of ${tot} territories, ${r.truppe} troops`);
      box.append(row);
    }
  }
  function classificaPartita() {
    const classifica = POT.classifica(s);
    if (s.modo === "capitali") classifica.sort((a, b) => POT.contaCapitali(s, b.p) - POT.contaCapitali(s, a.p));
    return classifica;
  }
  const contiCapitali = (p) => {
    const n = POT.contaCapitali(s, p);
    return n === 1 ? L("1 capitale", "1 capital") : L(`${n} capitali`, `${n} capitals`);
  };

  const hCapitali = $("#hCapitali"), listaCapitali = $("#listaCapitali");
  hCapitali.onclick = () => {
    listaCapitali.hidden = !listaCapitali.hidden;
    hCapitali.setAttribute("aria-expanded", String(!listaCapitali.hidden));
  };
  function renderCapitali() {
    hCapitali.hidden = s.modo !== "capitali";
    if (hCapitali.hidden) { listaCapitali.hidden = true; return; }
    const n = POT.contaCapitali(s, ME);
    hCapitali.textContent = L(`Capitali ${n}/2`, `Capitals ${n}/2`);
    listaCapitali.replaceChildren(el("p", "prow", L("Mantieni due capitali per un turno intero. Al turno 18 contano prima le capitali, poi i territori e le truppe.", "Hold two capitals for a full turn. At turn 18, capitals count first, then territories and troops.")));
    for (const p of s.pl) {
      const b = el("button", "prow", `${NT(p.casa)} · ${s.pl[s.own[p.casa]]?.nome || L("Neutrale", "Neutral")}`);
      b.type = "button";
      b.onclick = () => { M.focus([p.casa], 650, { maxZoom: 4 }); };
      listaCapitali.append(b);
    }
  }
  function renderCarte() {
    const box = $("#carte"); box.replaceChildren();
    const ordine = Object.keys(POT.CARTE);
    if (LV) ordine.sort((a, b) => LV.livelloCarta(a) - LV.livelloCarta(b)); // nell'ordine in cui si sbloccano
    for (const k of ordine) {
      const C = POT.CARTE[k], b = el("button", "carta");
      b.type = "button";
      const usata = piano.carte.some((c) => c.c === k) || piano.ordini.some((o) => cartaOrdine(k, o));
      const bloccata = !POT.permessa(s, ME, k);
      b.disabled = anim || manoInviata || s.pl[ME].fuori || bloccata || (!usata && enLibera() < C.costo);
      b.setAttribute("aria-pressed", String(carta === k || usata));
      b.title = EN ? C.den : C.dit;
      const prezzo = el("b", "cc mono");
      if (bloccata) {
        // carta non ancora sbloccata: si vede il livello che serve
        const l = LV ? LV.livelloCarta(k) : 0;
        b.classList.add("bloccata");
        prezzo.append(ICO("lucchetto"), L(` Livello ${l}`, ` Level ${l}`));
        b.title = L(`Si sblocca al livello ${l} del profilo. `, `Unlocks at profile level ${l}. `) + b.title;
      } else if (sala) prezzo.textContent = L(`${C.costo} monete`, `${C.costo} coins`);
      else prezzo.append(ICO("fulmine"), String(C.costo));
      b.append(prezzo, el("span", null, EN ? C.en : C.it));
      b.onclick = () => {
        if (usata) { // annulla la carta già giocata
          piano.carte = piano.carte.filter((c) => c.c !== k);
          piano.ordini = piano.ordini.filter((o) => !cartaOrdine(k, o));
          carta = null; hint(L("Carta annullata.", "Card cancelled.")); render(); return;
        }
        carta = carta === k ? null : k;
        hint(carta ? cartaAiuto(k) : primoAiuto()); render();
      };
      box.append(b);
    }
  }
  function cartaAiuto(k) {
    const B = POT.CARTE[k].bersaglio;
    if (B === "mio") return L("Scegli un tuo territorio.", "Choose one of your territories.");
    if (B === "vicino") return L("Scegli un territorio nemico o neutrale che confina con te.", "Choose an enemy or neutral territory bordering you.");
    if (B === "potenza") return L("Scegli un territorio della potenza da colpire.", "Choose a territory of the power to target.");
    if (B === "costa") return L("Scegli un territorio sul mare: per questo turno niente attacchi via mare da lì o verso lì.", "Choose a coastal territory: no attacks by sea to or from it this turn.");
    if (B === "debole") return L("Scegli un territorio di un'altra potenza con 1 o 2 truppe.", "Choose another power's territory with 1 or 2 troops.");
    if (B === "ponte") return sel ? L(`Scegli un tuo territorio lontano da ${NT(sel)} dove far arrivare le truppe.`, `Choose one of your territories far from ${NT(sel)} to fly the troops to.`) : L("Prima scegli il tuo territorio da cui partono le truppe, poi quello di arrivo.", "First choose your territory the troops leave from, then the destination.");
    return sel ? L(`Scegli un territorio a due passi da ${NT(sel)}.`, `Choose a territory two steps from ${NT(sel)}.`) : L("Prima scegli un tuo territorio da cui partire, poi il bersaglio a due passi.", "First choose one of your territories to launch from, then the target two steps away.");
  }
  function hint(t, ico) { const h = $("#hint"); h.replaceChildren(); if (ico && t) h.append(ICO(ico)); h.append(t || ""); h.hidden = !t; }

  // pannello del territorio selezionato: rinforzi e ordini che partono da lì
  function renderSel() {
    const box = $("#selBox");
    if (!sel || s.own[sel] !== ME || anim) { box.hidden = true; return; }
    box.replaceChildren();
    const head = el("div", "sh");
    const titolo = el("h2", null, NT(sel));
    titolo.id = "selTitolo";
    head.append(titolo, el("span", "mono", `${s.tr[sel] + extra(sel)} ${L("truppe", "troops")}${usciti(sel) ? ` (${usciti(sel)} ${L("in uscita", "leaving")})` : ""}`));
    const x = el("button", "sx"); x.append(ICO("chiudi")); x.setAttribute("aria-label", L("Chiudi", "Close")); x.type = "button"; x.onclick = () => { sel = null; render(); }; head.append(x);
    box.append(head);
    const libere = rinfTot() - rinfUsati();
    const rb = el("div", "srow");
    rb.append(el("span", null, L("Rinforzi", "Reinforce")));
    const add = (n, t) => { const b = el("button", null, t); b.type = "button"; b.disabled = n > 0 ? !libere : !(piano.metti[sel] > 0); b.onclick = () => { const m = n > 0 ? Math.min(n, libere) : Math.max(n, -(piano.metti[sel] || 0)); piano.metti[sel] = (piano.metti[sel] || 0) + m; if (!piano.metti[sel]) delete piano.metti[sel]; render(); }; rb.append(b); };
    add(-1, "−"); add(1, "+1"); add(5, "+5"); add(999, L("tutti", "all"));
    box.append(rb);
    const ord = piano.ordini.filter((o) => o.da === sel);
    for (const o of ord) {
      const r = el("div", "srow ord");
      const q = s.own[o.a];
      r.append((() => { const t = el("span"); t.append(ICO(o.para ? "paracadute" : q === ME ? "freccia" : "spade"), (o.ponte ? L("Ponte aereo → ", "Airlift → ") : "") + NT(o.a)); return t; })());
      const n = el("b", "mono", String(o.n));
      const st = (d) => { const b = el("button", null, d > 0 ? "+" : "−"); b.type = "button"; b.onclick = () => { o.n = Math.max(1, Math.min(o.n + d, o.n + disp(sel), o.para ? POT.OPZ.paraMax : o.ponte ? POT.OPZ.ponteMax : 1e9)); render(); }; return b; };
      const del = el("button"); del.append(ICO("chiudi")); del.setAttribute("aria-label", L("Togli", "Remove")); del.type = "button"; del.onclick = () => { piano.ordini = piano.ordini.filter((y) => y !== o); render(); };
      r.append(st(-1), n, st(1), del);
      box.append(r);
    }
    if (!ord.length) box.append(el("p", "smsg", L("Tocca un territorio confinante per attaccarlo o spostarci truppe.", "Tap a bordering territory to attack it or move troops there.")));
    box.hidden = false;
  }

  // clic sulla mappa
  function clic(id) {
    if (!s || anim || manoInviata || s.fine || !id || s.own[id] === undefined) return;
    if (s.pl[ME].fuori) return;
    const mio = s.own[id] === ME;
    if (carta) {
      const C = POT.CARTE[carta], B = C.bersaglio;
      if (B === "salto") {
        if (mio && (!sel || POT.distanze(mondo)(sel, id) !== 2)) { sel = id; hint(cartaAiuto(carta)); render(); return; }
        if (!sel) { hint(cartaAiuto(carta)); return; }
        if (POT.distanze(mondo)(sel, id) !== 2 || mio) { hint(L("Serve un territorio a due passi esatti.", "It must be exactly two steps away.")); return; }
        const n = Math.min(POT.OPZ.paraMax, disp(sel));
        if (n < 1) { hint(L("Non ci sono truppe libere qui.", "No free troops here.")); return; }
        piano.ordini.push({ da: sel, a: id, n, para: true }); carta = null; hint(primoAiuto()); render(); return;
      }
      if (B === "ponte") {
        if (!mio) { hint(cartaAiuto(carta)); return; }
        if (!sel || sel === id) { sel = id; hint(cartaAiuto(carta)); render(); return; }
        if (mondo.adj[sel].includes(id)) { hint(L("Per un territorio confinante basta un normale spostamento. Il ponte aereo serve per quelli lontani.", "A bordering territory only needs a normal move. The airlift is for distant ones.")); return; }
        const n = Math.min(POT.OPZ.ponteMax, disp(sel));
        if (n < 1) { hint(L("Non ci sono truppe libere qui.", "No free troops here.")); return; }
        piano.ordini.push({ da: sel, a: id, n, ponte: true }); carta = null; hint(primoAiuto()); render(); return;
      }
      let t = id;
      if (B === "costa" && !POT.haMare(mondo, id)) { hint(L(`${NT(id)} non ha collegamenti via mare.`, `${NT(id)} has no sea links.`)); return; }
      if (B === "debole" && (mio || s.own[id] === null || s.tr[id] > 2)) { hint(cartaAiuto(carta)); return; }
      if (B === "mio" && !mio) { hint(cartaAiuto(carta)); return; }
      if (B === "vicino" && (mio || !mondo.adj[id].some((x) => s.own[x] === ME))) { hint(cartaAiuto(carta)); return; }
      if (B === "potenza") { if (s.own[id] === null || mio) { hint(cartaAiuto(carta)); return; } t = s.own[id]; }
      piano.carte.push({ c: carta, t }); carta = null; hint(primoAiuto()); render(); return;
    }
    if (mio && sel !== id) {
      // territorio mio: se confina con quello selezionato e ho truppe, sposto; altrimenti lo seleziono
      if (sel && mondo.adj[sel].includes(id) && disp(sel) > 0 && !piano.ordini.some((o) => o.da === sel && o.a === id)) {
        piano.ordini.push({ da: sel, a: id, n: disp(sel) }); render(); return;
      }
      sel = id; render(); return;
    }
    if (mio) { sel = null; render(); return; }
    if (!sel) { hint(L("Prima tocca un tuo territorio che confina con questo.", "First tap one of your territories bordering this one.")); return; }
    if (!mondo.adj[sel].includes(id)) { hint(L(`${NT(id)} non confina con ${NT(sel)}. Per saltare un territorio usa i Paracadutisti.`, `${NT(id)} does not border ${NT(sel)}. Use Paratroopers to skip one.`)); return; }
    const gia = piano.ordini.find((o) => o.da === sel && o.a === id);
    if (gia) { gia.n += Math.max(0, disp(sel)); render(); return; }
    const n = disp(sel);
    if (n < 1) { hint(L("Non ci sono truppe libere: aggiungi rinforzi o togli un altro ordine.", "No free troops: add reinforcements or remove another order.")); return; }
    piano.ordini.push({ da: sel, a: id, n }); hint(""); render();
  }

  // ---------- turno: piani dei bot, risoluzione, animazione ----------
  async function pronto() {
    if (anim || manoInviata || !s || s.fine) return;
    if (sala) return inviaOrdini();
    anim = true; clearInterval(timer); $("#bPronto").disabled = true; sel = null; carta = null;
    hint(L("Gli ordini partono…", "Orders under way…"));
    renderSel(); renderCarte();
    const piani = s.pl.map((p) => (p.fuori ? null : p.i === ME ? piano : POT.bot(s, mondo, p.i)));
    const prima = { own: Object.assign({}, s.own), tr: Object.assign({}, s.tr) };
    const ev = POT.turno(s, mondo, piani);
    await anima(prima, ev);
    sync(s.own, s.tr); M.rebuild(); anim = false;
    if (s.fine) return fine();
    nuovoTurno();
  }
  let frecce = []; // ordini in corso, disegnati sulla mappa
  const wait = (ms) => new Promise((r) => setTimeout(r, skip ? 0 : ms));
  let skip = false;
  async function anima(prima, ev) {
    skip = false;
    const v = prima, nm = (i) => s.pl[i].nome;
    mostra = { own: Object.assign({}, v.own), tr: Object.assign({}, v.tr) };
    const mio = (e) => e.p === ME || e.q === ME;
    const linee = [];
    for (const e of ev) {
      if (e.k === "carta") {
        const C = POT.CARTE[e.c], cn = EN ? C.en : C.it;
        if (e.c === "rinforzi") mostra.tr[e.t] += 5;
        if (e.c === "kamikaze") mostra.tr[e.t] = Math.max(1, mostra.tr[e.t] - e.n);
        if (e.c === "insurrezione" && e.preso) { mostra.own[e.t] = e.p; G.state.owner[e.t] = oid(e.p); M.rebuild(); }
        if (e.c === "insurrezione" && !e.preso && (e.p === ME || e.q === ME)) { hint(L(`Insurrezione fallita a ${NT(e.t)}.`, `Uprising failed in ${NT(e.t)}.`), "fulmine"); await wait(700); }
        const dove = typeof e.t === "string" ? NT(e.t) : nm(e.t);
        linee.push(`${nm(e.p)}: ${cn} → ${dove}`);
        if (typeof e.t === "string") { M.pulse(e.t, COL[e.p]); }
        if (mio(e) || e.t === ME || (typeof e.t === "string" && (v.own[e.t] === ME))) { hint(`${nm(e.p)}: ${cn} → ${dove}`, "fulmine"); await wait(900); }
      } else if (e.k === "rinforzi") {
        for (const id in e.metti) mostra.tr[id] += e.metti[id];
      } else if (e.k === "attacco" || e.k === "sposta" || e.k === "scudo" || e.k === "tregua" || e.k === "blocco") {
        // partenza (le truppe escono tutte insieme: qui una alla volta, per farle vedere)
        mostra.tr[e.da] = Math.max(1, mostra.tr[e.da] - (e.n || 0));
        frecce = [{ da: e.da, a: e.a, p: e.p, n: e.n }];
        M.refresh();
        if (e.k === "sposta") { mostra.tr[e.a] += e.n; await wait(120); continue; }
        if (e.k === "blocco") {
          mostra.tr[e.da] += e.n || 0;
          if (mio(e)) { hint(L(`Blocco navale: l'attacco via mare di ${nm(e.p)} verso ${NT(e.a)} non parte.`, `Naval blockade: ${nm(e.p)}'s sea attack on ${NT(e.a)} is stopped.`), "ancora"); await wait(900); }
          continue;
        }
        if (e.k === "scudo" || e.k === "tregua") {
          mostra.tr[e.da] += e.n || 0;
          if (mio(e)) { hint(e.k === "scudo" ? L(`Lo scudo protegge ${NT(e.a)}: l'attacco ${s.pl[e.p] ? "di " + nm(e.p) : ""} rimbalza.`, `The shield protects ${NT(e.a)}: the attack bounces off.`) : L(`Tregua: ${nm(e.p)} non può attaccare ${NT(e.a)}.`, `Truce: ${nm(e.p)} cannot attack ${NT(e.a)}.`)); await wait(900); }
          continue;
        }
        const chi = e.q == null ? L("neutrale", "neutral") : nm(e.q);
        const rilevante = mio(e) || e.preso && (e.n >= 6 || e.q != null);
        if (rilevante) M.flash([e.a], COL[e.p], 900);
        await wait(rilevante ? (mio(e) ? 650 : 260) : 40);
        if (e.preso) { mostra.own[e.a] = e.p; mostra.tr[e.a] = e.resta; G.state.owner[e.a] = oid(e.p); if (rilevante) M.rebuild(); }
        else mostra.tr[e.a] = e.restaD;
        if (mio(e)) {
          const txt = e.preso ? L(`${nm(e.p)} conquista ${NT(e.a)} (${chi}): ${e.n} contro ${e.difesa}, restano ${e.resta}`, `${nm(e.p)} takes ${NT(e.a)} (${chi}): ${e.n} vs ${e.difesa}, ${e.resta} left`)
            : L(`${nm(e.p)} respinto a ${NT(e.a)} (${chi}): ${e.n} contro ${e.difesa}, la difesa tiene con ${e.restaD}`, `${nm(e.p)} repelled at ${NT(e.a)} (${chi}): ${e.n} vs ${e.difesa}, defence holds with ${e.restaD}`);
          hint(txt, e.para ? "paracadute" : "spade"); await wait(700);
        }
      } else if (e.k === "eliminato") {
        hint(L(`${nm(e.p)} è eliminata da ${nm(e.da)}`, `${nm(e.p)} is eliminated by ${nm(e.da)}`), "teschio"); await wait(1400);
      }
    }
    frecce = [];
  }

  function fine() {
    clearInterval(timer);
    const c = classificaPartita(), w = s.pl[s.fine.p], tot = Object.keys(s.own).length;
    const perche = {
      capitali: L("ha difeso due capitali per un turno intero", "held two capitals for a full turn"),
      tempoCapitali: L("vince allo scadere per capitali e territori", "wins on capitals and territory at the turn limit"),
      maggioranza: L("ha conquistato la maggioranza del mondo", "has conquered most of the world"),
      tempo: L("ha più territori allo scadere", "holds the most territories at the end"),
      spareggio: L("chiude lo spareggio con più territori di tutti", "ends the tiebreak with the most territories"),
      eliminazione: L("ha eliminato tutte le altre potenze", "has eliminated every other power"),
    }[s.fine.perche] || "";
    $("#fK").textContent = s.fine.p === ME ? L("VITTORIA", "VICTORY") : L("FINE DELLA PARTITA", "GAME OVER");
    $("#fH").textContent = `${w.nome} ${perche}`;
    const ol = $("#fRank"); ol.replaceChildren();
    for (const r of c) { const li = el("li", r.p === ME ? "p-mio" : ""), f = el("img"); f.src = s.pl[r.p].bandiera; f.alt = ""; li.append(f, el("span", null, s.pl[r.p].nome), el("span", "mono", s.modo === "capitali" ? `${contiCapitali(r.p)} · ${r.terr}` : `${r.terr}/${tot} · ${r.truppe}`)); ol.append(li); }
    $("#fine").classList.remove("hidden");
    $("#bPronto").hidden = true; hint("");
  }

  // ---------- disegno sopra la mappa: truppe e frecce ----------
  let bersagliTruppe = [];
  M.bersaglioGlobo = (x, y) => bersagliTruppe.find((b) => Math.abs(b.x - x) <= b.w / 2 && Math.abs(b.y - y) <= 9)?.id;
  M.bandieraGlobo = (id) => !mostra || mostra.own[id] != null;
  M.overlay = (X, k) => disegnaMappa(X, k, (id) => M.labelOf(id), (ids, contorno) => {
    for (const id of ids) {
      const p = M.pathOf(id);
      if (p) { if (contorno) X.stroke(p); else X.fill(p); }
    }
  });
  M.overlayGlobo = (X, punto, traccia) => {
    bersagliTruppe = [];
    disegnaMappa(X, 1, punto, (ids, contorno) => {
      X.beginPath();
      for (const id of ids) traccia(id);
      if (contorno) X.stroke(); else X.fill();
    }, bersagliTruppe);
  };

  function disegnaMappa(X, k, punto, disegna, bersagli) {
    if (!mostra) return;
    const items = [], territori = Array.from({ length: COL.length }, () => []), neutrali = [];
    for (const id in mostra.own) {
      const o = mostra.own[id];
      (o == null ? neutrali : territori[o]).push(id);
      const p = punto(id);
      if (!p || (bersagli && (p[0] < 0 || p[0] > innerWidth || p[1] < 0 || p[1] > innerHeight))) continue;
      const n = mostra.tr[id] + (!anim && o === ME && piano ? extra(id) : 0);
      items.push({ id, x: p[0], y: p[1], o, n, pri: o === ME ? 3 : o != null ? 2 : 1 });
    }
    items.sort((a, b) => Number(b.id === sel) - Number(a.id === sel) || b.pri - a.pri || b.n - a.n);
    const placed = [], R = 10 / k;
    X.save();
    // neutrali in ombra, potenze con il bordo del loro colore: si vede subito chi ha cosa
    X.fillStyle = "rgba(4, 8, 14, 0.58)";
    disegna(neutrali, false);
    X.lineWidth = 2 / k; X.lineJoin = "round";
    territori.forEach((ids, o) => { X.strokeStyle = COL[o]; disegna(ids, true); });
    if (sel && !anim && mondo === mappa.mondo) {
      const a = punto(sel);
      X.strokeStyle = "rgba(225, 235, 250, 0.65)";
      X.lineWidth = 1.5 / k;
      X.setLineDash([4 / k, 5 / k]);
      for (const vicino of mondo.adj[sel]) {
        if (!POT.viaMare(mondo, sel, vicino)) continue;
        const b = punto(vicino);
        if (!a || !b) continue;
        X.beginPath(); X.moveTo(a[0], a[1]); X.lineTo(b[0], b[1]); X.stroke();
      }
      X.setLineDash([]);
    }
    // frecce degli ordini (miei in pianificazione, quello in corso durante l'animazione)
    const ord = anim ? frecce : piano ? piano.ordini.map((o) => ({ ...o, p: ME })) : [];
    for (const o of ord) {
      const a = punto(o.da), b = punto(o.a); if (!a || !b) continue;
      freccia(X, a, b, COL[o.p], k, o.para);
    }
    X.font = `700 ${11 / k}px ui-monospace, Consolas, monospace`; X.textAlign = "center"; X.textBaseline = "middle";
    for (const it of items) {
      const sx = it.x * k, sy = it.y * k;
      if (placed.some((q) => Math.abs(q[0] - sx) < 19 && Math.abs(q[1] - sy) < 15) && it.id !== sel) continue;
      placed.push([sx, sy]);
      const t = String(it.n), w = Math.max(R * 2, (t.length * 7 + 8) / k);
      bersagli?.push({ id: it.id, x: it.x, y: it.y, w });
      X.beginPath(); X.roundRect ? X.roundRect(it.x - w / 2, it.y - R * 0.8, w, R * 1.6, R * 0.8) : X.rect(it.x - w / 2, it.y - R * 0.8, w, R * 1.6);
      X.fillStyle = it.o == null ? "rgba(20,28,40,0.85)" : COL[it.o]; X.fill();
      if (it.id === sel) { X.lineWidth = 2.5 / k; X.strokeStyle = "#fff"; X.stroke(); }
      X.fillStyle = it.o == null ? "#cfd8e3" : "#071018"; X.fillText(t, it.x, it.y + 0.5 / k);
    }
    X.restore();
  }
  function freccia(X, a, b, col, k, para) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L0 = Math.hypot(dx, dy) || 1, ux = dx / L0, uy = dy / L0;
    const s0 = 12 / k, e0 = 14 / k, ax = a[0] + ux * s0, ay = a[1] + uy * s0, bx = b[0] - ux * e0, by = b[1] - uy * e0;
    X.strokeStyle = col; X.fillStyle = col; X.lineWidth = 3 / k; X.globalAlpha = 0.95;
    if (para) X.setLineDash([6 / k, 5 / k]);
    X.beginPath(); X.moveTo(ax, ay); X.lineTo(bx, by); X.stroke(); X.setLineDash([]);
    const h = 9 / k; X.beginPath(); X.moveTo(bx + ux * h, by + uy * h); X.lineTo(bx - uy * h * 0.6, by + ux * h * 0.6); X.lineTo(bx + uy * h * 0.6, by - ux * h * 0.6); X.closePath(); X.fill();
    X.globalAlpha = 1;
  }

  // suggerimento al passaggio
  function tip(id, e) {
    const t = $("#tip");
    if (!id || !s || !e) { t.hidden = true; return; }
    const o = (mostra || s).own[id], n = (mostra || s).tr[id];
    t.textContent = `${NT(id)} · ${o == null ? L("neutrale", "neutral") : s.pl[o].nome} · ${n} ${L("truppe", "troops")}`;
    t.style.left = Math.min(innerWidth - 220, e.clientX + 14) + "px"; t.style.top = e.clientY + 14 + "px"; t.hidden = false;
  }

  // ---------- creazione della potenza ----------
  let cfgTempo = 60, ultimaCfg = null;
  const chiaveSala = `alea.stanza.${tipoOnline}`;
  const codiceValido = /^[A-HJ-NP-Z2-9]{8}$/;
  function ultimoCodice() {
    try { return localStorage.getItem(chiaveSala) || ""; } catch { return ""; }
  }
  function memorizzaSala(codice) {
    if (codice) urlPartita.searchParams.set("stanza", codice);
    else urlPartita.searchParams.delete("stanza");
    history.replaceState(null, "", urlPartita);
    if (codice) { try { localStorage.setItem(chiaveSala, codice); } catch { /* memoria non disponibile */ } }
  }
  function idOnline() {
    try {
      let id = localStorage.getItem("alea.id");
      if (!/^[0-9a-f]{32}$/.test(id || "")) {
        id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("");
        localStorage.setItem("alea.id", id);
      }
      return id;
    } catch { return ""; }
  }
  async function apiStanza(via, corpo) {
    const id = idOnline();
    if (!id) return { errore: "profilo" };
    const endpoint = "api/potenza/" + via;
    try {
      const r = await fetch(corpo ? endpoint : `${endpoint}?id=${id}&da=${s?.turno || 0}`, corpo ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...corpo, id }),
      } : { cache: "no-store" });
      return await r.json();
    } catch { return { errore: "rete" }; }
  }
  function erroreStanza(codice) {
    return {
      stanza: L("Stanza non disponibile per questo profilo.", "Room unavailable for this profile."),
      posti: L("La stanza è piena o la partita è già iniziata.", "The room is full or the game has started."),
      attesa: L("Servono almeno due giocatori per iniziare.", "At least two players are needed to start."),
      turno: L("Il turno è già chiuso.", "This turn is already closed."),
      carte: L("Una carta non è valida o il saldo disponibile è cambiato.", "A card is invalid or your available balance changed."),
      saldo_turno: L("Saldo o turno cambiato. Controlla gli ordini.", "Your balance or the turn changed. Check your orders."),
      profilo: L("Profilo monete non disponibile in questo browser.", "Your coin profile is unavailable in this browser."),
      bandiera: L("La bandiera non è stata salvata. Carica di nuovo l’immagine.", "Your flag could not be saved. Upload the image again."),
    }[codice] || L("Servizio temporaneamente non disponibile. Riprova.", "Service temporarily unavailable. Try again.");
  }
  function messaggioAttesa() {
    const attivi = sala.membri.filter((m) => !s.pl[m.posto].fuori);
    const pronti = attivi.filter((m) => m.pronto).length;
    hint(L(`Ordini confermati · ${pronti}/${attivi.length} pronti`, `Orders submitted · ${pronti}/${attivi.length} ready`));
  }
  async function applicaSala(dati) {
    const nuova = sala?.codice !== dati.codice || !s;
    sala = dati;
    serverOff = dati.ora - Date.now();
    ME = dati.posto;
    manoInviata = !!dati.membri.find((m) => m.posto === ME)?.pronto;
    memorizzaSala(dati.codice);
    if (dati.fase === "attesa") {
      $("#setup").classList.add("hidden");
      $("#pStanza").classList.remove("hidden");
      $("#stCodice").textContent = dati.codice;
      $("#stSpiega").textContent = L("Condividi il codice con chi vuoi invitare. I posti liberi saranno occupati dai bot.",
        "Share the code with the people you want to invite. Bots will fill any empty seats.");
      $("#stMembri").replaceChildren(...dati.membri.map((m) => el("li", null, m.nome)));
      $("#stAvvia").hidden = !dati.capo;
      $("#stAvvia").disabled = dati.membri.length < 2;
      return;
    }
    if (nuova) {
      preparaMondo(dati.mondo);
      caricaPartita(dati.partita);
      return;
    }
    if (dati.turno === s.turno) {
      if (dati.partita.pl[ME].energia !== s.pl[ME].energia || $("#hSaldo").textContent !== String(dati.punti)) {
        s.pl[ME].energia = dati.partita.pl[ME].energia;
        render();
      }
      if (manoInviata && !s.fine) {
        $("#bPronto").disabled = true;
        messaggioAttesa();
        renderCarte();
      }
      return;
    }
    const prima = { own: s.own, tr: s.tr }, potenze = s.pl;
    s = dati.partita;
    for (const p of s.pl) p.bandiera = potenze[p.i].bandiera;
    clearInterval(timer);
    if (dati.ultimo) {
      anim = true;
      try { await anima(prima, dati.ultimo.eventi); } finally { anim = false; }
    }
    sync(s.own, s.tr);
    M.rebuild();
    if (s.fine) fine();
    else {
      nuovoTurno();
      if (dati.ultimo?.premio) hint(L(`+${dati.ultimo.premio} monete per il turno concluso.`, `+${dati.ultimo.premio} coins for the completed turn.`));
    }
  }
  async function aggiornaSala(via, corpo) {
    if (richiestaSala || anim) return;
    richiestaSala = true;
    const errore = $(sala?.fase === "attesa" ? "#stStato" : "#pStato");
    errore.textContent = "";
    try {
      const dati = await apiStanza(via, corpo);
      if (dati.errore) {
        if (s && sala) hint(erroreStanza(dati.errore));
        else errore.textContent = erroreStanza(dati.errore);
        return false;
      }
      await applicaSala(dati);
      return true;
    } finally { richiestaSala = false; }
  }
  async function inviaOrdini() {
    if (richiestaSala || s.pl[ME].fuori) return;
    sel = null;
    carta = null;
    $("#bPronto").disabled = true;
    renderSel();
    const ok = await aggiornaSala("ordini", { codice: sala.codice, turno: s.turno, piano });
    if (!ok && !s.fine) $("#bPronto").disabled = false;
  }
  function impostazioniOnline() {
    const casa = $("#fCasa").value || null;
    return { nome: $("#fNome").value.trim().slice(0, 32) || L("Impero di Atlantide", "Empire of Atlantis"),
      casa, casaPaese: mappa.centri[casa] || null, preset: presetSel, bandiera: presetSel < 0 ? bandiera : null };
  }
  function lasciaSala() {
    clearInterval(timer);
    sala = null;
    s = null;
    mostra = null;
    preparaMondo();
    M.rebuild();
    ME = 0;
    manoInviata = false;
    memorizzaSala(null);
    $("#pStanza").classList.add("hidden");
    $("#fine").classList.add("hidden");
    $("#setup").classList.remove("hidden");
    for (const x of ["#hud", "#bPronto", "#potList", "#listaCapitali", "#carte", "#selBox"]) $(x).hidden = true;
    $("#bRiprendi").hidden = !codiceValido.test(ultimoCodice());
    hint("");
  }
  function setup() {
    const pr = $("#fPreset"); pr.replaceChildren();
    const sbloccate = LV && mioLivello ? LV.stato(LV.SOGLIE[mioLivello - 1]).bandiere : [];
    PRESET.forEach((p, i) => {
      const daLivello = LV && i === LV.SBLOCCHI[7].bandiera, chiusa = !!p.locked && !sbloccate.includes(i);
      const b = el("button", "pf" + (chiusa ? " lock" : "")); b.type = "button";
      const im = el("img"); im.src = p.s; im.alt = p.n; b.append(im);
      if (chiusa) { const t = el("span", "lk"); t.append(ICO("lucchetto")); b.append(t); }
      b.title = !chiusa ? p.n : daLivello ? L(`${p.n}: si sblocca al livello 7 del profilo`, `${p.n}: unlocks at profile level 7`)
        : L(`${p.n}: si sblocca con una donazione libera (presto)`, `${p.n}: unlocked with a free donation (soon)`);
      b.setAttribute("aria-pressed", String(i === presetSel));
      b.disabled = chiusa;
      b.onclick = () => {
        caricamentoBandiera = 0;
        $("#fFile").value = "";
        $("#fFlagStatus").textContent = "";
        presetSel = i; bandiera = p.s;
        setup();
      };
      pr.append(b);
    });
    if (presetSel < 0) { const b = el("button", "pf"); b.type = "button"; b.setAttribute("aria-pressed", "true"); const im = el("img"); im.src = bandiera; im.alt = L("La tua bandiera", "Your flag"); b.append(im); pr.append(b); }
    const sc = $("#fCasa");
    if (!sc.options.length) {
      sc.append(new Option(L("A caso", "Random"), ""));
      [...mappa.mondo.ids].sort((a, b) => NT(a).localeCompare(NT(b), EN ? "en" : "it")).forEach((id) => sc.append(new Option(NT(id), id)));
    }
  }
  // Il file resta un'immagine anche nel caso di SVG e viene ricodificato prima dell'invio.
  $("#fFile").addEventListener("change", async ({ target }) => {
    const file = target.files?.[0], status = $("#fFlagStatus");
    if (!file) return;
    const richiesta = Symbol();
    caricamentoBandiera = richiesta;
    status.textContent = L("Caricamento della bandiera…", "Loading your flag…");
    try {
      if (file.size > 4e6) {
        status.textContent = L("Scegli un’immagine fino a 4 MB.", "Choose an image up to 4 MB.");
        return;
      }
      const src = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const img = new Image();
      img.src = src;
      await img.decode();
      if (caricamentoBandiera !== richiesta) return;
      const cv = document.createElement("canvas");
      const disegna = (larghezza) => {
        cv.width = larghezza; cv.height = larghezza * 2 / 3;
        const x = cv.getContext("2d"), sc = Math.min(cv.width / img.width, cv.height / img.height);
        const w = img.width * sc, h = img.height * sc;
        x.drawImage(img, 0, 0, 1, 1, 0, 0, cv.width, cv.height);
        x.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
      };
      disegna(360);
      let immagine = cv.toDataURL("image/webp", 0.9);
      // Alcuni browser esportano PNG quando manca il codificatore WebP.
      if (immagine.length > 390000) { disegna(270); immagine = cv.toDataURL("image/png"); }
      if (!["data:image/png;base64,", "data:image/webp;base64,"].some((tipo) => immagine.startsWith(tipo))) throw new Error("formato bandiera");
      bandiera = immagine;
      presetSel = -1;
      setup();
      status.textContent = L("Bandiera caricata.", "Flag uploaded.");
    } catch {
      if (caricamentoBandiera === richiesta) status.textContent = L("L’immagine non si apre. Prova un altro file.", "The image could not be opened. Try another file.");
    } finally {
      if (caricamentoBandiera === richiesta) {
        caricamentoBandiera = 0;
        target.value = "";
      }
    }
  });
  const BOTN = [["Impero", "Empire"], ["Regno", "Kingdom"], ["Repubblica", "Republic"], ["Confederazione", "Confederation"], ["Dominio", "Dominion"], ["Unione", "Union"]];
  $("#bInizia").onclick = () => {
    if (caricamentoBandiera) return;
    if (tipoOnline) return aggiornaSala("crea", { ...impostazioniOnline(), tipo: tipoOnline,
      posti: +$("#fBot").value + 1, modo: $("#fModo").value, secondi: +$("#fTempo").value, tutte: !!$("#fTutte")?.checked });
    const nome = ($("#fNome").value || "").trim().slice(0, 32) || L("Impero di Atlantide", "Empire of Atlantis");
    const nb = +$("#fBot").value, casa = $("#fCasa").value || null;
    cfgTempo = +$("#fTempo").value;
    const g = [{ nome, bandiera, casa }];
    if (LV && mioLivello) g[0].carte = LV.carte(mioLivello); // carte del livello del profilo (anche contro i bot sul dispositivo)
    for (let i = 0; i < nb; i++) g.push({ bot: true, nome: null });
    ultimaCfg = { giocatori: g, modo: $("#fModo").value, seed: Math.floor(Math.random() * 2 ** 31) };
    avvia(ultimaCfg);
  };
  function avvia(cfg) {
    inizia({ ...cfg, giocatori: cfg.giocatori.map((x) => ({ ...x })) });
    // nomi dei bot: dal paese di partenza ("Impero del Brasile")
    s.pl.forEach((p, i) => {
      if (!p.bot) return;
      const t = BOTN[(i * 7 + s.seed) % BOTN.length];
      p.nome = EN ? `${t[1]} of ${NT(p.casa)}` : `${t[0]} ${G.pa("di", META[p.casa].n)}`;
      G.state.nations[oid(i)].n = p.nome;
    });
    render();
  }
  $("#bRivincita").onclick = () => { if (tipoOnline) { lasciaSala(); $("#bInizia").click(); } else if (ultimaCfg) avvia({ ...ultimaCfg, seed: Math.floor(Math.random() * 2 ** 31) }); };
  $("#bNuova").onclick = lasciaSala;
  $("#bRiprendi").onclick = () => aggiornaSala(ultimoCodice());
  $("#bEntra").onclick = () => {
    if (caricamentoBandiera) return;
    const codice = $("#fCodice").value.trim().toUpperCase();
    if (!codiceValido.test(codice)) { $("#pStato").textContent = L("Inserisci un codice stanza di 8 caratteri.", "Enter an 8-character room code."); return; }
    aggiornaSala("entra", { ...impostazioniOnline(), codice });
  };
  $("#stAvvia").onclick = () => aggiornaSala("avvia", { codice: sala.codice });
  $("#stEsci").onclick = lasciaSala;
  $("#bPronto").onclick = () => { if (anim) { skip = true; return; } pronto(); };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { carta = null; sel = null; if (s) { hint(primoAiuto()); render(); } }
    if (e.key === "Enter" && s && !s.fine && $("#setup").classList.contains("hidden")) { if (anim) skip = true; else pronto(); }
  });

  // testi in inglese
  if (EN) {
    const set = (q, t) => { const e = $(q); if (!e) return; if (e.dataset.ico && window.GD_ICO) window.GD_ICO.label(e, e.dataset.ico, t); else e.textContent = t; };
    document.documentElement.lang = "en";
    set("#hTempoLabel", "Time"); set("#hRinfLabel", "Reinforcements");
    set("#hEnLabel", "Energy"); set("#hSaldoLabel", "Balance");
    set("#subT", "YOUR POWER"); set("#sK", "YOUR POWER"); set("#sH", "Found your power and conquer the world");
    set("#sP", "Turn-based game: each turn everyone places reinforcements, gives orders and plays cards at the same time; then all battles are resolved together, by the dice.");
    set("#lNome", "Name of your power"); set("#lBand", "Flag"); set("#lUpl", "Upload your flag"); set("#lCasa", "Starting country"); set("#lBot", "Opponents (bots)");
    set("#lModo", "Game"); set("#lTempo", "Time per turn"); set("#bInizia", "Start the game"); set("#bIndietro", "Back to Live"); set("#bCasa", "Back to Live");
    set("#stLive", "Back to Live"); set("#fineLive", "Back to Live");
    set("#sNote", "For now against bots, on your device. Coming soon: rooms with friends."); set("#bRivincita", "Rematch"); set("#bNuova", "New power"); set("#bPronto", "Ready ▶");
    $("#fModo").options[2].text = "Capitals: capture two and hold them for a turn";
    $("#fModo").options[0].text = "Quick: most territories after 10 turns, tiebreak if tied"; $("#fModo").options[1].text = "Classic: two thirds of the world or elimination";
    $("#fTempo").options[0].text = "60 seconds"; $("#fTempo").options[1].text = "90 seconds"; $("#fTempo").options[2].text = "No limit";
    $("#fNome").placeholder = "Empire of Atlantis";
  }

  window.GD_POTUI = { clic: (id) => clic(id), stato: () => s, piano: () => piano }; // per le prove automatiche (build/shot-potenza.js)
  // ---------- avvio ----------
  G.settings.showNames = "never";
  preparaMondo();
  M.init($("#map"), (id) => clic(id), (id, e) => tip(id, e));
  const testata = $(".top"), messaggio = $("#hint");
  const misuraPannelli = new ResizeObserver(() => {
    document.body.style.setProperty("--pot-top", (Math.ceil(testata.getBoundingClientRect().bottom) + 8) + "px");
    document.body.style.setProperty("--pot-avviso", Math.ceil(messaggio.getBoundingClientRect().height) + "px");
  });
  misuraPannelli.observe(testata);
  misuraPannelli.observe(messaggio);
  M.rebuild();
  setup();
  // livello del profilo per carte e bandiere: senza profilo si parte dal livello 1, senza rete nessun limite sul dispositivo
  (async () => {
    const id = (() => { try { return localStorage.getItem("alea.id") || ""; } catch { return ""; } })();
    if (!LV) return;
    if (!/^[0-9a-f]{32}$/.test(id)) { mioLivello = 1; setup(); return; }
    try {
      const r = await fetch(`api/io?id=${id}&crea=0`, { cache: "no-store" });
      if (r.status === 404) mioLivello = 1;
      else if (r.ok) mioLivello = (await r.json()).esperienza?.livello || 1;
    } catch { /* senza rete: nessun limite */ }
    if (mioLivello) setup();
  })();
  if (tipoOnline) {
    const multi = tipoOnline === "multi", titolo = multi ? "Risiko Multiplayer" : "Risiko Singleplayer";
    $("#sK").textContent = titolo;
    $("#subT").textContent = titolo;
    $("#fModo").options[2].remove();
    $("#fModo").options[1].text = L("Classica: elimina tutte le altre potenze", "Classic: eliminate every other power");
    $("#sNote").textContent = L("Usi le stesse monete del Live. Guadagni monete a ogni turno in cui confermi gli ordini.",
      "Use the same coins as Live. Earn coins each turn you submit orders.");
    $("#hEn").title = L("Monete spendibili in carte in questo turno", "Coins you can spend on cards this turn");
    $("#hEnLabel").textContent = L("Carte", "Cards");
    $("#bRiprendi").hidden = !codiceValido.test(ultimoCodice());
    $("#bRiprendi").textContent = L("Riprendi ultima partita", "Resume last game");
    $("#bRivincita").hidden = multi;
    if (!multi) $("#fTempo").value = "0";
    if (multi) {
      $("#lBot").textContent = L("Posti in stanza", "Seats in room");
      for (const o of $("#fBot").options) { const n = Number(o.value); o.value = n; o.text = String(n + 1); }
      $("#fTempo").options[2].remove();
      $("#bInizia").textContent = L("Crea stanza", "Create room");
      $("#pCodice").hidden = false;
      $("#lCodice").textContent = L("Codice stanza", "Room code");
      $("#bEntra").textContent = L("Entra", "Join");
      $("#stTitolo").textContent = L("Stanza Multiplayer", "Multiplayer room");
      $("#stAvvia").textContent = L("Avvia partita", "Start game");
      $("#stEsci").textContent = L("Torna alla scelta", "Back to setup");
      // il creatore della stanza può dare tutte le carte a tutti (altrimenti ognuno ha quelle del suo livello)
      const tutte = el("label", "fld tutte"), cb = el("input");
      cb.type = "checkbox"; cb.id = "fTutte";
      tutte.append(cb, el("span", null, L("Tutte le carte per tutti (senza i livelli dei profili)", "All cards for everyone (ignore profile levels)")));
      $("#bInizia").parentElement.before(tutte);
    }
    const codice = urlPartita.searchParams.get("stanza");
    if (codiceValido.test(codice || "")) aggiornaSala(codice);
    setInterval(() => {
      if (!sala || sala.fase === "fine" || document.hidden) return;
      if (multi || manoInviata || s?.pl[ME].fuori || (sala.chiude != null && sala.chiude <= Date.now() + serverOff)) aggiornaSala(sala.codice);
    }, 2500);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && sala && sala.fase !== "fine") aggiornaSala(sala.codice);
    });
  }
})();
