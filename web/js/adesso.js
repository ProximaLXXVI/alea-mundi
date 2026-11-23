// Striscia "Adesso" (Andrea 16/11): azioni a tempo in volo con il conto alla rovescia all'impatto, chi le ha lanciate e i
// pulsanti per difendere o rinforzare; pulsante per lanciarne una. Sulla mappa e sul globo un mirino sul bersaglio.
// Voli presidenziali trapelati (23/11): "Segui" sul globo e "Attentato" (azione a tempo, esito al turno dopo).
// Usa l'API degli spettatori (functions/api): senza archivio o fuori dal mondo live la striscia non compare.
(function () {
  "use strict";
  const ICO = (n) => (window.GD_ICO ? window.GD_ICO.el(n) : document.createTextNode(""));
  const GD = window.GD, G = GD.game;
  let LANG = "it";
  try { LANG = localStorage.getItem("alea.lang") || ""; } catch (e) { /* niente */ }
  if (LANG !== "it" && LANG !== "en") LANG = /^it\b/i.test(navigator.language || "") ? "it" : "en";
  const EN = LANG === "en";
  const L = (it, en) => (EN ? en : it);
  const nomeT = (id) => { const n = G.origName ? G.origName(id) : id; return EN && window.GD_EN ? window.GD_EN.nome(n) || n : n; };
  const nomeO = (o) => { const n = G.name(o); return EN && window.GD_EN ? window.GD_EN.t(n) || n : n; };
  let myId = null;
  try { myId = localStorage.getItem("alea.id"); } catch (e) { /* niente */ }

  let dati = null, box = null, lista = null, msg = null, attivo = false, viaggi = [], prossimo = null, epId = null, piani = [], acc = null;
  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

  async function api(path, body) {
    try {
      const r = await fetch("api/" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "omit" } : { cache: "no-store", credentials: "omit" });
      const j = await r.json().catch(() => null);
      return r.ok ? j : { errore: (j && j.errore) || "errore " + r.status, stato: r.status };
    } catch (e) { return null; }
  }

  // stile in web/css/sala.css (la CSP del sito non ammette stili scritti nella pagina)
  function crea() {
    box = el("section"); box.id = "adesso"; box.setAttribute("aria-label", L("Adesso: azioni in volo", "Now: actions in flight")); box.hidden = true;
    const head = el("div", "head");
    const tit = el("span", "tit", L("● ADESSO", "● NOW")), apri = el("button", "apri"); apri.type = "button";
    head.append(tit, apri);
    // si chiude e si riapre toccando il titolo (sul telefono parte chiusa); la scelta resta nel browser
    let chiuso = window.innerWidth < 760;
    try { const v = localStorage.getItem("alea.adesso"); if (v) chiuso = v === "chiuso"; } catch (e) { /* niente */ }
    const metti = () => { box.classList.toggle("chiuso", chiuso); apri.textContent = chiuso ? L(`mostra (${lista ? lista.children.length : 0})`, `show (${lista ? lista.children.length : 0})`) : L("nascondi", "hide"); apri.setAttribute("aria-expanded", String(!chiuso)); };
    head.onclick = () => { chiuso = !chiuso; try { localStorage.setItem("alea.adesso", chiuso ? "chiuso" : "aperto"); } catch (e) { /* niente */ } metti(); };
    box.metti = metti;
    const b = el("button", "lancia"); b.append(ICO("missile"), L("Lancia un missile", "Launch a missile")); b.type = "button"; b.onclick = scegli;
    head.append(b);
    lista = el("ul"); msg = el("div", "msg");
    msg.setAttribute("role", "status");
    box.append(head, lista, msg);
    box.metti();
    document.body.append(box);
  }

  const due = (n) => String(n).padStart(2, "0");
  function conta(q) {
    const s = Math.max(0, Math.round((new Date(q) - Date.now()) / 1000));
    if (s <= 0) return L("in arrivo", "any moment"); // scaduto ma il turno non è ancora arrivato (Andrea 23/11: "tutto a zero")
    return s >= 3600 ? `${Math.floor(s / 3600)}:${due(Math.floor((s % 3600) / 60))}:${due(s % 60)}` : `${due(Math.floor(s / 60))}:${due(s % 60)}`;
  }
  function disegna() {
    if (!box) return;
    const volo = (dati && dati.volo) || [];
    box.hidden = !attivo;
    lista.replaceChildren();
    pronostico();
    accelera();
    pianiDaFinanziare();
    crisiAperte();
    // voli presidenziali trapelati (Andrea 23/11): si seguono sul globo e si può organizzare un attentato
    const ora = Date.now();
    for (const v of viaggi) {
      if (ora > new Date(v.arriva).getTime()) continue;
      const preso = volo.some((x) => x.tipo === "attentato" && String(x.a) === String(v.a) && String(x.da) === String(v.da));
      const li = el("li", "leak"), r = el("div", "riga"), parte = new Date(v.parte).getTime() > ora;
      r.append((() => { const t = el("b"); t.append(ICO("occhio"), L("Fuga di notizie", "Leak")); return t; })(), document.createTextNode(` · ${v.capo || L("il presidente", "the president")} (${nomeO(v.o)}): ${nomeT(v.da)} → ${nomeT(v.a)}`));
      const cd = el("span", "cd", conta(parte ? v.parte : v.arriva)); cd.dataset.q = parte ? v.parte : v.arriva; cd.title = parte ? L("al decollo", "to take-off") : L("all'atterraggio", "to landing");
      r.append(cd);
      const bt = el("div", "bt");
      const seg = el("button", "dif"); seg.append(ICO("occhio"), L("Segui", "Follow")); seg.type = "button"; seg.onclick = () => { if (window.GD_GLOBO) window.GD_GLOBO.verso([v.da, v.a], 900); };
      bt.append(seg);
      if (!preso) {
        const T = (dati && dati.tipi && dati.tipi.attentato) || { costo: 1000 };
        const a = el("button", "att"); a.append(ICO("teschio"), L(`Attentato (${T.costo})`, `Assassination (${T.costo})`)); a.type = "button"; a.title = T[EN ? "en" : "it"] || "";
        a.onclick = async () => {
          if (a.dataset.ok !== "1") { a.dataset.ok = "1"; a.replaceChildren(ICO("teschio"), L(`Confermi? ${T.costo} punti`, `Confirm? ${T.costo} points`)); setTimeout(() => { if (a.isConnected) { a.dataset.ok = ""; a.replaceChildren(ICO("teschio"), L(`Attentato (${T.costo})`, `Assassination (${T.costo})`)); } }, 4000); return; }
          const res = await api("attacco", { id: myId, tipo: "attentato", a: v.a, da: v.da });
          if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load();
          avviso(res && res.ok ? L(`Attentato organizzato: esito al prossimo turno. Ti restano ${res.punti} punti.`, `Assassination set up: outcome next turn. ${res.punti} points left.`) : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
          aggiorna();
        };
        bt.append(a);
      }
      li.append(r, bt);
      lista.append(li);
    }
    for (const x of volo) {
      const li = el("li"), r = el("div", "riga"), o = G.state && G.state.owner[x.a];
      r.append((() => { const t = el("b"); t.append(ICO(x.tipo === "nucleare" ? "nucleare" : x.tipo === "attentato" ? "teschio" : "missile"), x.nome); return t; })(), document.createTextNode((x.da && G.state.owner[x.da] != null ? ` · ${nomeO(G.state.owner[x.da])}` : "") + ` → ${nomeT(x.a)}` + (o != null ? ` (${nomeO(o)})` : "")));
      const cd = el("span", "cd", x.quando ? conta(x.quando) : "—"); cd.dataset.q = x.quando || "";
      r.append(cd);
      const tot = x.att + x.dif, bar = el("div", "bar"), i = el("i");
      i.style.width = `${Math.round((x.att / Math.max(1, tot)) * 100)}%`; bar.append(i);
      bar.title = L(`Attacco ${x.att} · Difesa ${x.dif}: probabilità di colpire ${Math.round((x.att / Math.max(1, tot)) * 100)}%`, `Attack ${x.att} · Defence ${x.dif}: chance to hit ${Math.round((x.att / Math.max(1, tot)) * 100)}%`);
      const bt = el("div", "bt");
      const d = el("button", "dif"); d.append(ICO("scudo"), L(`Difendi +10 (${x.dif})`, `Defend +10 (${x.dif})`)); d.type = "button"; d.onclick = () => rinforza(x.n, "dif");
      const a = el("button", "att"); a.append(ICO("spade"), L(`Rinforza +10 (${x.att})`, `Reinforce +10 (${x.att})`)); a.type = "button"; a.onclick = () => rinforza(x.n, "att");
      bt.append(d, a);
      li.append(r, bar, bt);
      lista.append(li);
    }
    const es = (dati && dati.esiti) || [];
    if (!volo.length && es.length) {
      const x = es[0], li = el("li", "esito");
      if (x.tipo === "attentato") li.textContent = x.esito === "colpito" ? L(`Ultimo attentato (${x.nome}) sul volo verso ${nomeT(x.a)}: riuscito`, `Last assassination attempt (${x.nome}) on the flight to ${nomeT(x.a)}: succeeded`) : L(`Ultimo attentato (${x.nome}) sul volo verso ${nomeT(x.a)}: sventato dalla scorta`, `Last assassination attempt (${x.nome}) on the flight to ${nomeT(x.a)}: foiled by the escort`);
      else if (x.tipo === "nucleare") li.textContent = L(`Ultima testata (${x.nome}) su ${nomeT(x.a)}: ${{ colpito: "colpito", intercettato: "intercettata", rifiutato: "il leader si è rifiutato di lanciare", fermo: "nessuno poteva lanciarla" }[x.esito] || x.esito}`, `Last warhead (${x.nome}) on ${nomeT(x.a)}: ${{ colpito: "hit", intercettato: "intercepted", rifiutato: "the leader refused to launch", fermo: "nobody could launch it" }[x.esito] || x.esito}`);
      else li.textContent = x.esito === "colpito" ? L(`Ultimo impatto: il missile di ${x.nome} ha colpito ${nomeT(x.a)}`, `Last impact: ${x.nome}'s missile hit ${nomeT(x.a)}`) : L(`Ultimo missile: ${x.nome} su ${nomeT(x.a)}, intercettato`, `Last missile: ${x.nome} on ${nomeT(x.a)}, intercepted`);
      lista.append(li);
    }
    if (box.metti) box.metti();
    if (window.GD_SIMBOLI && window.GD_SIMBOLI.setMirini) window.GD_SIMBOLI.setMirini(volo.map((x) => ({ a: x.a, quando: x.quando })));
  }
  // ---------- pronostico live (Andrea 23/11): chi guadagna più territori nel prossimo turno ----------
  // Una riga compatta: 5 bandiere (i più grandi); scelto, resta solo la scelta col conto alla rovescia. Esito dal server
  // (functions/api: 100 punti se giusto + bonus serie, 25 se cresciuto) appena esce il turno.
  let esitoVisto = null;
  function pronostico() {
    const U = window.AM_UTENTE, io = U && U.io;
    if (!io || !G.state || !G.ranking) return;
    const li = el("li", "pron"), r = el("div", "riga");
    const x = io.esito;
    if (x && esitoVisto !== x.ep + x.o) {
      const nm = EN && window.GD_EN ? window.GD_EN.nome(x.n) || x.n : x.n, gs = (x.crescita > 0 ? "+" : "") + x.crescita;
      const es = el("div", "pesito" + (x.giusto ? " ok" : ""));
      es.textContent = x.giusto ? L(`Indovinato! ${nm} è cresciuto più di tutti (${gs}): +${x.punti} punti`, `Spot on! ${nm} grew the most (${gs}): +${x.punti} points`)
        : x.punti ? L(`${nm} è cresciuto (${gs}) ma non è il primo: +${x.punti} punti`, `${nm} grew (${gs}) but not the most: +${x.punti} points`)
        : L(`${nm}: ${gs} territori, niente punti stavolta`, `${nm}: ${gs} territories, no points this time`);
      li.append(es);
      setTimeout(() => { esitoVisto = x.ep + x.o; }, 20000);
    }
    const scelta = io.attesa && io.ep === epId ? io.attesa.o : null;
    const t = el("b"); t.append(ICO("coppa"), L("Pronostico", "Prediction")); r.append(t);
    if (scelta != null) {
      r.append(document.createTextNode(L(` · ${nomeO(scelta)}: esito tra`, ` · ${nomeO(scelta)}: result in`)));
      if (prossimo) { const cd = el("span", "cd", conta(prossimo)); cd.dataset.q = prossimo; r.append(cd); }
      const cambia = el("button", "pcambia", L("cambia", "change")); cambia.type = "button"; cambia.onclick = () => { io.attesa = null; disegna(); };
      r.append(cambia);
      li.append(r); lista.append(li); return;
    }
    r.append(document.createTextNode(L(" · chi guadagna più territori nella prossima mezz'ora? +100", " · who gains the most territory in the next half hour? +100")));
    const bt = el("div", "pscelta");
    for (const q of G.ranking("count").slice(0, 5)) {
      const b = el("button"); b.type = "button"; b.title = nomeO(q.o);
      const src = G.flagSrc ? G.flagSrc(q.o) : null;
      if (src) { const im = el("img"); im.src = src; im.alt = ""; b.append(im); }
      b.append(el("span", null, nomeO(q.o)));
      b.onclick = async () => {
        const res = await api("pronostico", { id: myId, o: q.o, n: G.name(q.o) });
        if (res && res.ok) { io.attesa = { o: q.o, n: G.name(q.o) }; io.ep = epId; avviso(L(`Pronostico su ${nomeO(q.o)}: esito al prossimo turno`, `Prediction on ${nomeO(q.o)}: result next turn`)); }
        else avviso(L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
        disegna();
      };
      bt.append(b);
    }
    li.append(r, bt); lista.append(li);
  }
  // ---------- acceleratore del tempo (Andrea 23/11: "tramite monete velocizzo il tempo") ----------
  // Salvadanaio comune: 300 punti (anche da più spettatori) fanno partire subito il prossimo turno per tutti: missili,
  // piani, interventi e pronostici arrivano prima. Si riempie da qui; il server lo avvia appena può (functions/api).
  function accelera() {
    if (!acc || !acc.attivo) return;
    const li = el("li", "acc"), r = el("div", "riga");
    const t = el("b"); t.append(ICO("fulmine"), L("Accelera il tempo", "Speed up time")); r.append(t);
    const ora = Date.now(), daQ = acc.daQuando ? new Date(acc.daQuando).getTime() : 0;
    if (acc.stato === "avviato") { r.append(document.createTextNode(L(" · il prossimo turno sta partendo: un paio di minuti", " · the next turn is starting: a couple of minutes"))); li.append(r); lista.append(li); return; }
    r.append(document.createTextNode(acc.raccolti >= acc.costo ? L(" · pieno! parte appena possibile", " · full! starting as soon as possible") : L(` · ${acc.raccolti}/${acc.costo}: il prossimo turno parte subito, per tutti. Turno normale tra`, ` · ${acc.raccolti}/${acc.costo}: the next turn starts right away, for everyone. Normal turn in`)));
    if (acc.prossimo && acc.raccolti < acc.costo) { const cd = el("span", "cd", conta(acc.prossimo)); cd.dataset.q = acc.prossimo; r.append(cd); }
    const bar = el("div", "bar pbar"), i = el("i"); i.style.width = `${Math.round((acc.raccolti / Math.max(1, acc.costo)) * 100)}%`; bar.append(i);
    li.append(r, bar);
    if (acc.raccolti < acc.costo) {
      const bt = el("div", "bt"), manca = acc.costo - acc.raccolti;
      for (const v of [50, manca]) {
        if (v <= 0 || (v === 50 && manca <= 50)) continue;
        const b = el("button", v === manca ? "att" : "dif"); b.type = "button"; b.append(ICO("fulmine"), v === manca ? L(`Riempi (${manca})`, `Fill (${manca})`) : "+50");
        b.onclick = async () => {
          const res = await api("accelera", { id: myId, punti: v });
          if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load();
          avviso(res && res.ok ? (res.acc && res.acc.stato === "avviato" ? L("Il tempo accelera: il prossimo turno parte ora!", "Time speeds up: the next turn starts now!") : res.acc && res.acc.raccolti >= res.acc.costo ? L("Salvadanaio pieno: il turno parte appena possibile.", "Pot full: the turn starts as soon as possible.") : L(`Messi ${res.messi} punti.`, `${res.messi} points added.`)) : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
          aggiorna();
        };
        bt.append(b);
      }
      li.append(bt);
    }
    if (daQ > ora && acc.raccolti >= acc.costo) li.append(el("div", "esito", L("Si può accelerare tra poco: un turno alla volta", "It can speed up shortly: one turn at a time")));
    lista.append(li);
  }
  // piani coordinati da finanziare (23/11): barra dei punti raccolti e pulsanti per metterne
  const NOMI_AZ = { sostegno: L("sostegno", "support"), ricostruzione: L("ricostruzione", "reconstruction"), scudo: L("scudo", "shield"), ispettori: L("ispettori", "inspectors"), crisi: L("disordini", "unrest"), epidemia: L("epidemia", "epidemic"), golpe: L("golpe", "coup"), guerracivile: L("guerra civile", "civil war"), blocco: L("blocco", "blockade") };
  function pianiDaFinanziare() {
    for (const p of piani) {
      const o = G.state && G.state.owner[p.a];
      if (o == null) continue;
      const fav = ["sostegno", "ricostruzione", "scudo", "ispettori"].includes(p.tipi[0]);
      const li = el("li", "piano"), r = el("div", "riga");
      const t = el("b"); t.append(ICO("stretta"), p.nome); r.append(t);
      r.append(document.createTextNode(L(` · piano ${fav ? "a favore" : "contro"} ${nomeO(o)}: ${p.tipi.map((k) => NOMI_AZ[k] || k).join(", ")}`, ` · plan ${fav ? "for" : "against"} ${nomeO(o)}: ${p.tipi.map((k) => NOMI_AZ[k] || k).join(", ")}`)));
      if (p.stato === "aperto" && p.scade) { const cd = el("span", "cd", conta(p.scade)); cd.dataset.q = p.scade; cd.title = L("scade", "expires"); r.append(cd); }
      const bar = el("div", "bar pbar"), i = el("i"); i.style.width = `${Math.round((p.raccolti / Math.max(1, p.costo)) * 100)}%`; bar.append(i);
      bar.title = L(`${p.raccolti} di ${p.costo} punti · ${p.chi} spettatori`, `${p.raccolti} of ${p.costo} points · ${p.chi} viewers`);
      li.append(r, bar);
      if (p.stato === "aperto") {
        const bt = el("div", "bt"), manca = p.costo - p.raccolti;
        for (const v of [50, 200, manca]) {
          if (v <= 0 || (v === manca && manca <= 200)) continue;
          const b = el("button", "dif"); b.type = "button"; b.append(ICO("stretta"), v === manca ? L(`Completa (${manca})`, `Complete (${manca})`) : `+${v}`);
          b.onclick = async () => {
            const res = await api("quota", { id: myId, n: p.n, punti: v });
            if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load();
            avviso(res && res.ok ? (res.partito ? L("Piano completato: parte entro mezz'ora!", "Plan complete: it starts within half an hour!") : L(`Messi ${res.messi} punti nel piano.`, `${res.messi} points added to the plan.`)) : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete"));
            aggiorna();
          };
          bt.append(b);
        }
        if (manca > 0 && manca <= 200) { const b = el("button", "att"); b.type = "button"; b.append(ICO("stretta"), L(`Completa (${manca})`, `Complete (${manca})`)); b.onclick = async () => { const res = await api("quota", { id: myId, n: p.n, punti: manca }); if (res && res.ok && window.AM_UTENTE) window.AM_UTENTE.load(); avviso(res && res.ok ? L("Piano completato: parte entro mezz'ora!", "Plan complete: it starts within half an hour!") : L("Non riuscito: ", "Failed: ") + ((res && res.errore) || "rete")); aggiorna(); }; bt.append(b); }
        li.append(bt);
      } else li.append(el("div", "esito", L("Finanziato: parte entro mezz'ora", "Funded: starts within half an hour")));
      lista.append(li);
    }
  }
  // Andrea 23/11: i due interventi usano le capitali delle potenze in crisi.
  function crisiAperte() {
    const stato = G.state;
    if (!stato || (window.GD_SITO && window.GD_SITO.libera())) return;
    for (const c of stato.crisi || []) {
      const turni = c.until - stato.round, a = G.capital(c.a), b = G.capital(c.b);
      if (turni <= 0 || !a || !b || stato.owner[a] !== c.a || stato.owner[b] !== c.b || G.rel(c.a, c.b)) continue;
      const li = el("li", "piano"), r = el("div", "riga"), titolo = el("b");
      const x = nomeO(c.a), y = nomeO(c.b);
      titolo.append(ICO("fuoco"), L(`Tensione tra ${x} e ${y}`, `Tension between ${x} and ${y}`));
      r.append(titolo, document.createTextNode(L(` · ${turni} ${turni === 1 ? "turno" : "turni"}`, ` · ${turni} ${turni === 1 ? "turn" : "turns"}`)));
      const bt = el("div", "bt");
      const azioni = [
        ["incidente", "att", "spade", L("Spingi alla guerra (45)", "Push for war (45)")],
        ["mediazione", "dif", "stretta", L("Calma le acque (35)", "Ease tensions (35)")],
      ];
      for (const [tipo, classe, icona, testo] of azioni) {
        const tasto = el("button", classe);
        tasto.type = "button";
        tasto.append(ICO(icona), testo);
        tasto.onclick = async () => {
          for (const t of bt.children) t.disabled = true;
          const id = window.AM_UTENTE ? window.AM_UTENTE.id : myId;
          const res = await api("intervento", { id, tipo, a, b });
          if (res && res.ok && window.AM_UTENTE) await window.AM_UTENTE.load();
          if (!res || !res.ok) for (const t of bt.children) t.disabled = false;
          avviso(res && res.ok ? L("Intervento in coda.", "Intervention queued.") : L("Intervento non riuscito. ", "Intervention failed. ") + ((res && res.errore) || L("Rete non raggiungibile.", "Network unreachable.")));
        };
        bt.append(tasto);
      }
      li.append(r, bt);
      lista.append(li);
    }
  }
  function tic() {
    if (!box || box.hidden) return;
    for (const c of box.querySelectorAll(".cd")) {
      if (!c.dataset.q) continue;
      c.textContent = conta(c.dataset.q);
      c.classList.toggle("ultimi", new Date(c.dataset.q) - Date.now() < 5 * 60e3);
    }
  }
  async function aggiorna() {
    const j = await api("attacchi");
    const [pj, aj] = await Promise.all([api("piani"), api("accelera")]);
    acc = aj && !aj.errore ? aj : null;
    piani = pj && Array.isArray(pj.piani) ? pj.piani : [];
    let live = false;
    try { const u = await (await fetch("dati/ultimo.json", { cache: "no-store" })).json(); live = !!(u && u.live && !u.stagioneFinita); prossimo = u && u.prossimo; if (epId && u && u.id !== epId && window.AM_UTENTE) window.AM_UTENTE.load(); epId = u && u.id; /* turno nuovo: esito del pronostico */ viaggi = Array.isArray(u && u.viaggi) ? u.viaggi.filter((v) => v && v.da && v.a && v.parte && v.arriva) : []; } catch (e) { /* niente */ }
    attivo = !!(j && !j.errore && live && myId);
    dati = attivo ? j : null;
    disegna();
  }
  function avviso(t) { if (msg) { msg.textContent = t; clearTimeout(avviso.t); avviso.t = setTimeout(() => (msg.textContent = ""), 5000); } }
  async function rinforza(n, lato) {
    const r = await api("rinforzo", { id: myId, n, lato, punti: 10 });
    if (r && r.ok && window.AM_UTENTE) window.AM_UTENTE.load(); // punti nel badge
    avviso(r && r.ok ? (lato === "dif" ? L(`Difesa rinforzata. Ti restano ${r.punti} punti.`, `Defence reinforced. ${r.punti} points left.`) : L(`Attacco rinforzato. Ti restano ${r.punti} punti.`, `Attack reinforced. ${r.punti} points left.`)) : L("Non riuscito: ", "Failed: ") + ((r && r.errore) || "rete"));
    aggiorna();
  }
  function scegli() {
    const old = box.querySelector(".scegli");
    if (old) { old.remove(); return; }
    if (!G.state) return;
    const T = (dati && dati.tipi && dati.tipi.missile) || { costo: 40 };
    const w = el("div", "scegli"), s = el("select");
    s.setAttribute("aria-label", L("Bersaglio", "Target"));
    const ids = Object.keys(G.state.owner).filter((id) => G.state.owner[id] != null).sort((a, b) => nomeT(a).localeCompare(nomeT(b), EN ? "en" : "it"));
    for (const id of ids) { const o = el("option", null, `${nomeT(id)} · ${nomeO(G.state.owner[id])}`); o.value = id; s.append(o); }
    const ok = el("button", "lancia", L(`Lancia (${T.costo} punti) · impatto entro mezz'ora`, `Launch (${T.costo} points) · impact within half an hour`)); ok.type = "button";
    ok.onclick = async () => {
      const r = await api("attacco", { id: myId, tipo: "missile", a: s.value });
      w.remove();
      if (r && r.ok && window.AM_UTENTE) window.AM_UTENTE.load(); // punti nel badge
      avviso(r && r.ok ? L(`Missile lanciato su ${nomeT(s.value)}! Ti restano ${r.punti} punti.`, `Missile launched at ${nomeT(s.value)}! ${r.punti} points left.`) : L("Non riuscito: ", "Failed: ") + ((r && r.errore) || "rete"));
      aggiorna();
    };
    w.append(el("div", null, L("Scegli il bersaglio: tutti vedranno il tuo lancio e potranno difenderlo o rinforzarlo.", "Pick the target: everyone will see your launch and can defend or reinforce it.")), s, ok);
    box.append(w);
    s.focus();
  }

  function avvia() {
    crea();
    aggiorna();
    setInterval(tic, 1000);
    if (window.AM_UTENTE) window.AM_UTENTE.on(() => disegna()); // profilo caricato: pronostico ed esito
    setInterval(() => { if (!document.hidden) aggiorna(); }, 30000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) aggiorna(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia); else avvia();
  window.GD_ADESSO = { aggiorna, ridisegna: disegna };
})();
