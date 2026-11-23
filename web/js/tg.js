// TG di Alea Mundi (Andrea 23/11: "vorremmo implementare un vero e proprio TG"). Edizione in stile telegiornale:
// sigla, il conduttore in studio (illustrazioni generate con Codex, build/capitali-ai.py: tg-0, tg-1), i servizi sulle
// notizie più importanti degli ultimi turni (cronaca del mondo, G.state.chron) con la città in finestra com'è adesso
// (GD_CAPITALI.foto: regime, guerra, missili…), l'esclusiva sulla fuga di notizie se c'è un volo presidenziale
// (GD_MILITARI.voli), sottopancia, notizie che scorrono, "in diretta". La voce è quella del dispositivo (sintesi
// vocale del browser, italiano o inglese) e si può spegnere. Pulsante "TG" sopra le ultime notizie.
(function () {
  "use strict";
  const GD = window.GD, G = GD && GD.game;
  if (!G) return;
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en", L = (it, en) => (EN ? en : it);
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const SITO = () => window.GD_SITO;
  const T = (s) => { const x = SITO(); return x && x.T ? x.T(s) : s; };
  const nomeO = (o) => { const n = G.name(o); return EN && window.GD_EN ? window.GD_EN.t(n) || n : n; };
  const nomeT = (id) => { const n = G.origName ? G.origName(id) : id; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
  const MESI = EN ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] : ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  // categorie del sottopancia (stesse parole della cronaca del sito)
  const CAT = {
    attentato: L("ATTENTATO", "ASSASSINATION"), leak: L("ESCLUSIVA · FUGA DI NOTIZIE", "EXCLUSIVE · LEAK"), nucleare: L("ATTACCO NUCLEARE", "NUCLEAR STRIKE"), attacco: L("MISSILI", "MISSILES"),
    war: L("GUERRA", "WAR"), elim: L("CADE UN IMPERO", "AN EMPIRE FALLS"), fall: L("COLLASSO", "COLLAPSE"), coup: L("COLPO DI STATO", "COUP"), civil: L("GUERRA CIVILE", "CIVIL WAR"),
    peace: L("PACE", "PEACE"), truce: L("ARMISTIZIO", "ARMISTICE"), ally: L("DIPLOMAZIA", "DIPLOMACY"), coal: L("COALIZIONE", "COALITION"), epidemia: L("EPIDEMIA", "EPIDEMIC"),
    rise: L("NUOVO STATO", "NEW STATE"), secession: L("INDIPENDENZA", "INDEPENDENCE"), election: L("ELEZIONI", "ELECTIONS"), leader: L("AL POTERE", "IN POWER"), crisis: L("CALAMITÀ", "DISASTER"),
    plan: L("PIANO DI CONQUISTA", "CONQUEST PLAN"), rival: L("RIVALITÀ", "RIVALRY"), trade: L("ECONOMIA", "ECONOMY"), embargo: L("EMBARGO", "EMBARGO"), blockade: L("BLOCCO NAVALE", "NAVAL BLOCKADE"),
  };
  const PESO = { attentato: 10, leak: 9, nucleare: 9, elim: 8, coup: 7, civil: 7, war: 6, attacco: 6, fall: 6, rise: 5, peace: 5, epidemia: 5, coal: 5, truce: 4, ally: 4, secession: 4, election: 3, leader: 3, crisis: 3, plan: 3 };

  // ---------- notizie dell'edizione ----------
  function servizi() {
    const st = G.state; if (!st) return [];
    const r = st.round || 0, out = [];
    // esclusiva: volo presidenziale trapelato, non ancora atterrato
    const ora = Date.now();
    for (const v of window.GD_MILITARI ? window.GD_MILITARI.voli() : []) {
      if (ora > new Date(v.arriva).getTime()) continue;
      const di = EN ? "of " + nomeO(v.o) : G.pa ? G.pa("di", G.name(v.o)) : "di " + G.name(v.o);
      const chi = v.capo ? `${v.capo}, ${L("presidente", "president")} ${di}` : L(`Il presidente ${di}`, `The president ${di}`);
      const quando = new Date(v.parte).getTime() > ora ? L("sta per decollare", "is about to take off") : L("è in volo", "is in the air");
      out.push({ k: "leak", o: v.o, id: v.da, t: L(`${chi} ${quando}: da ${nomeT(v.da)} a ${nomeT(v.a)}. La rotta è trapelata.`, `${chi} ${quando}: from ${nomeT(v.da)} to ${nomeT(v.a)}. The route has leaked.`) });
    }
    const chron = (st.chron || []).filter((c) => c.r >= r - 4 && c.k !== "leak");
    const scelte = chron.map((c, i) => ({ c, p: (PESO[c.k] || 1) * 10 + i / chron.length })).sort((a, b) => b.p - a.p).slice(0, 6).map((x) => x.c);
    scelte.sort((a, b) => (PESO[b.k] || 1) - (PESO[a.k] || 1) || b.r - a.r);
    for (const c of scelte) out.push({ k: c.k, o: c.o, t: T(c.t), r: c.r });
    return out.slice(0, 7);
  }
  function anno() { return 2025 + ((G.state && G.state.round) || 0); }
  function mese() { const x = SITO(); let m = null; try { m = x && x.mese ? x.mese() : null; } catch (e) { /* niente */ } return m == null ? new Date().getMonth() : m; }

  // ---------- voce ----------
  let voce = true;
  try { voce = localStorage.getItem("alea.tg.voce") !== "0"; } catch (e) { /* niente */ }
  const SS = window.speechSynthesis;
  function parla(testo, fatto) {
    const ms = Math.max(4200, testo.length * 62);
    if (!voce || !SS || !window.SpeechSynthesisUtterance) { return setTimeout(fatto, ms); }
    try {
      SS.cancel();
      const u = new SpeechSynthesisUtterance(testo), vs = SS.getVoices(), lingua = EN ? "en" : "it";
      u.voice = vs.find((v) => v.lang && v.lang.toLowerCase().startsWith(lingua) && /natural|google|neural/i.test(v.name)) || vs.find((v) => v.lang && v.lang.toLowerCase().startsWith(lingua)) || null;
      u.lang = EN ? "en-GB" : "it-IT"; u.rate = 1.04; u.pitch = 1;
      let finito = false; const fine = () => { if (finito) return; finito = true; clearTimeout(sic); setTimeout(fatto, 700); };
      const sic = setTimeout(fine, ms + 6000); // se la voce non risponde
      u.onend = fine; u.onerror = fine;
      SS.speak(u);
      return sic;
    } catch (e) { return setTimeout(fatto, ms); }
  }
  // sigla: tre note brevi (Web Audio), solo con la voce accesa
  function sigla() {
    if (!voce) return;
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)(), t = A.currentTime;
      [[523.25, 0], [659.25, 0.16], [783.99, 0.32], [1046.5, 0.5]].forEach(([f, d]) => {
        const o = A.createOscillator(), g = A.createGain(); o.type = "triangle"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.18, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.6);
        o.connect(g); g.connect(A.destination); o.start(t + d); o.stop(t + d + 0.65);
      });
      setTimeout(() => A.close(), 1500);
    } catch (e) { /* niente */ }
  }

  // ---------- interfaccia ----------
  let ov = null, Q = {}, voci = [], i = 0, timer = 0, pausa = false;
  function costruisci() {
    ov = el("div", "tgov hidden"); ov.id = "tg"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", L("TG di Alea Mundi", "Alea Mundi News"));
    const tv = el("div", "tgtv");
    Q.studio = el("img", "tgstudio"); Q.studio.alt = "";
    Q.win = el("div", "tgwin"); Q.cv = el("canvas"); Q.cv.width = 640; Q.cv.height = 360; Q.dove = el("div", "tgdove"); Q.win.append(Q.cv, Q.dove);
    const logo = el("div", "tglogo"); logo.append(el("b", null, "TG"), el("span", null, "ALEA MUNDI")); Q.ed = el("small"); logo.append(Q.ed);
    const live = el("div", "tglive"); live.append(el("i"), document.createTextNode(L("IN DIRETTA", "LIVE")));
    Q.low = el("div", "tglow"); Q.cat = el("div", "tgcat"); Q.tit = el("div", "tgtit"); Q.low.append(Q.cat, Q.tit);
    Q.tick = el("div", "tgtick"); Q.tickIn = el("div", "tgtickin"); Q.tick.append(el("b", null, L("ULTIM'ORA", "BREAKING")), Q.tickIn);
    Q.dots = el("div", "tgdots");
    Q.sig = el("div", "tgsigla"); Q.sig.append(el("b", null, "TG"), el("span", null, "ALEA MUNDI"));
    tv.append(Q.studio, Q.win, logo, live, Q.low, Q.tick, Q.dots, Q.sig);
    const ctl = el("div", "tgctl");
    const bt = (ico, lab, fn) => { const b = el("button"); b.type = "button"; b.append(ICO(ico)); b.setAttribute("aria-label", lab); b.title = lab; b.onclick = fn; ctl.append(b); return b; };
    bt("avanti", L("Notizia precedente", "Previous story"), () => vai(i - 1)).classList.add("indietro");
    Q.bp = bt("pausa", L("Pausa", "Pause"), () => { pausa = !pausa; Q.bp.replaceChildren(ICO(pausa ? "play" : "pausa")); if (pausa) { clearTimeout(timer); if (SS) SS.cancel(); } else vai(i); });
    bt("avanti", L("Notizia successiva", "Next story"), () => vai(i + 1));
    Q.bv = bt(voce ? "megafono" : "chiudi", L("Voce", "Voice"), () => { voce = !voce; try { localStorage.setItem("alea.tg.voce", voce ? "1" : "0"); } catch (e) { /* niente */ } Q.bv.replaceChildren(ICO(voce ? "megafono" : "chiudi")); Q.bv.classList.toggle("spento", !voce); if (!voce && SS) SS.cancel(); });
    Q.bv.classList.toggle("spento", !voce);
    bt("chiudi", L("Chiudi il TG", "Close the news"), chiudi).classList.add("x");
    ov.append(tv, ctl);
    ov.addEventListener("click", (e) => { if (e.target === ov) chiudi(); });
    document.addEventListener("keydown", (e) => { if (!ov.classList.contains("hidden") && e.key === "Escape") { e.stopPropagation(); chiudi(); } }, true);
    document.body.append(ov);
  }
  function finestra(v) {
    const X = Q.cv.getContext("2d");
    X.fillStyle = "#0b1422"; X.fillRect(0, 0, 640, 360);
    Q.dove.replaceChildren();
    if (!v || v.o == null || !window.GD_CAPITALI) { Q.win.classList.add("vuota"); return; }
    Q.win.classList.remove("vuota");
    let f = null; try { f = window.GD_CAPITALI.foto(v.o, v.id ? { id: v.id } : undefined); } catch (e) { /* niente */ }
    if (f && f.cv) { const copia = () => { try { X.drawImage(f.cv, 0, 0, 640, 360); } catch (e) { /* niente */ } }; copia(); setTimeout(copia, 700); setTimeout(copia, 1800); }
    const src = G.flagSrc ? G.flagSrc(v.o) : null;
    if (src) { const im = el("img"); im.src = src; im.alt = ""; Q.dove.append(im); }
    Q.dove.append(el("span", null, f && f.nome ? f.nome : nomeO(v.o)));
  }
  function vai(n) {
    clearTimeout(timer); if (SS) SS.cancel();
    if (n < 0) n = 0;
    if (n >= voci.length) return chiudi();
    i = n;
    const v = voci[i];
    Q.dots.replaceChildren(...voci.map((_, j) => el("i", j === i ? "on" : j < i ? "ok" : "")));
    Q.sig.classList.toggle("on", v.tipo === "sigla");
    Q.low.classList.remove("entra"); void Q.low.offsetWidth; Q.low.classList.add("entra");
    Q.cat.textContent = v.cat || ""; Q.cat.classList.toggle("rosso", !!v.rosso); Q.tit.textContent = v.titolo || "";
    finestra(v.tipo === "servizio" ? v : null);
    if (v.tipo === "sigla") sigla();
    if (pausa) return;
    timer = parla(v.voce || v.titolo || "", () => { if (!pausa && !ov.classList.contains("hidden")) vai(i + 1); });
  }
  function apri() {
    if (!ov) costruisci();
    const s = servizi(), y = anno(), m = MESI[mese()], ora = new Date();
    const ed = `${String(ora.getHours()).padStart(2, "0")}:${ora.getMinutes() < 30 ? "00" : "30"}`;
    Q.ed.textContent = L(`Edizione delle ${ed} · ${m} ${y}`, `${ed} edition · ${m} ${y}`);
    const F = window.GD_FOTO || {}, k = (G.state && G.state.round) % 2 ? "tg-1" : "tg-0";
    Q.studio.src = F[k] ? "img/capitali/" + F[k].f : F["tg-0"] ? "img/capitali/" + F["tg-0"].f : "";
    voci = [{ tipo: "sigla", cat: "", titolo: "", voce: "" }];
    voci.push({ tipo: "apertura", cat: L("IN STUDIO", "IN THE STUDIO"), titolo: L(`Buonasera. Ecco le notizie dal mondo, ${m} ${y}.`, `Good evening. Here is the world news, ${m} ${y}.`), voce: L(`Buonasera, questo è il TG di Alea Mundi. Ecco le notizie dal mondo, ${m} ${y}.`, `Good evening, this is Alea Mundi News. Here is the world news, ${m} ${y}.`) });
    if (!s.length) voci.push({ tipo: "apertura", cat: L("IN STUDIO", "IN THE STUDIO"), titolo: L("Una giornata tranquilla: nessuna notizia importante nel mondo.", "A quiet day: no major news around the world.") });
    for (const n of s) voci.push({ tipo: "servizio", o: n.o, id: n.id, cat: CAT[n.k] || L("DAL MONDO", "WORLD"), rosso: ["attentato", "leak", "nucleare", "attacco", "war", "elim", "coup", "civil"].includes(n.k), titolo: n.t, voce: n.t.replace(/·/g, ",") });
    voci.push({ tipo: "chiusura", cat: L("IN STUDIO", "IN THE STUDIO"), titolo: L("È tutto. Grazie per averci seguito, alla prossima edizione.", "That's all. Thank you for watching, see you at the next edition."), voce: L("È tutto. Grazie per averci seguito, alla prossima edizione.", "That's all. Thank you for watching, see you at the next edition.") });
    // notizie che scorrono: tutte le altre della cronaca recente
    const r = (G.state && G.state.round) || 0, altre = (G.state.chron || []).filter((c) => c.r >= r - 6).slice(-14).reverse().map((c) => T(c.t));
    Q.tickIn.textContent = (altre.length ? altre : [L("Nessun'altra notizia", "No other news")]).join("   •   ");
    Q.tickIn.style.animationDuration = Math.max(25, Q.tickIn.textContent.length / 6) + "s";
    pausa = false; Q.bp.replaceChildren(ICO("pausa"));
    ov.classList.remove("hidden");
    vai(0);
  }
  function chiudi() { clearTimeout(timer); if (SS) SS.cancel(); if (ov) ov.classList.add("hidden"); }

  // pulsante "TG" sopra le ultime notizie
  const b = el("button", "cub tgb hidden"); b.type = "button"; b.id = "bTg"; b.setAttribute("aria-haspopup", "dialog");
  b.append(ICO("megafono"), el("span", null, "TG")); b.title = L("Il TG di Alea Mundi", "Alea Mundi News");
  b.onclick = apri;
  document.body.append(b);
  setInterval(() => {
    const intro = document.getElementById("intro"), cu = document.getElementById("bCu");
    b.classList.toggle("hidden", !G.state || (intro && !intro.classList.contains("hidden")) || !cu || cu.classList.contains("hidden"));
  }, 700);
  window.GD_TG = { apri, chiudi };
})();
