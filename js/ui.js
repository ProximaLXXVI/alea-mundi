// Alea Mundi — interfaccia, flusso degli scontri, personalizzazione
(function () {
  const GD = window.GD;
  const G = GD.game, M = GD.map, META = GD.META;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const nf = new Intl.NumberFormat("it-IT");
  const fmtN = (n) => nf.format(Math.round(n));
  const fmtPts = (n) => n.toLocaleString("it-IT", { maximumFractionDigits: 2 });
  const fmtBig = (n) => (n >= 1e9 ? (n / 1e9).toLocaleString("it-IT", { maximumFractionDigits: 2 }) + " Mld" : n >= 1e6 ? (n / 1e6).toLocaleString("it-IT", { maximumFractionDigits: 1 }) + " M" : n >= 1e3 ? Math.round(n / 1e3) + " k" : fmtN(n));
  const flagBg = (el, id) => {
    const src = G.flagSrc(id);
    el.style.backgroundImage = `url("${src}")`;
    if (el.classList.contains("bigflag") && src) {
      const im = new Image();
      im.onload = () => { const r = im.naturalWidth / im.naturalHeight; if (r > 0) el.style.aspectRatio = String(Math.max(1, Math.min(2.2, r))); };
      im.src = src;
    }
  };
  const flagDiv = (id, cls = "flag") => `<div class="${cls}" style='background-image:url("${G.flagSrc(id)}")'></div>`;
  const CAT = { dep: "Territorio dipendente", df: "Stato de facto", nr: "Stato non riconosciuto", ind: "Regione indipendentista" };

  let busy = false, auto = false, playing = false, hurry = false, forced = null, modalOpen = false, boardMetric = "pop";
  const PACE = 1.5; // ritmo generale: >1 = più calmo
  let paused = false, waiters = [], abortFlow = false, exitAfter = false;
  const ABORT = { abort: true };
  const release = () => waiters.splice(0).forEach((r) => r());
  async function W(ms) {
    let left = (ms * PACE) / (G.settings.speed * (hurry ? 4 : 1));
    for (;;) {
      if (abortFlow) throw ABORT;
      if (paused) { await new Promise((r) => waiters.push(r)); continue; }
      if (left <= 0) return;
      const st = Math.min(left, 80);
      await new Promise((r) => setTimeout(r, st));
      left -= st;
    }
  }
  // un flusso (scontro, fine round, simulazione) interrotto da "salva ed esci" rimette a posto lo schermo
  const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { if (e !== ABORT) throw e; resetFlow(); } };
  const PAUSE_ICO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const PLAY_ICO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  function setPause(on) {
    paused = on;
    document.body.classList.toggle("paused", on);
    $("#pauseBox").classList.toggle("hidden", !on);
    $("#btnPause").innerHTML = on ? PLAY_ICO : PAUSE_ICO;
    $("#btnPause").title = on ? "Riprendi (P)" : "Pausa (P)";
    if (on) $("#pauseInfo").textContent = `Round ${G.state.round} · scontro ${Math.min(G.state.fight + 1, G.settings.fightsPerRound)} di ${G.settings.fightsPerRound}`;
    else release();
  }
  function togglePause() { if (paused) setPause(false); else if (busy || playing) setPause(true); }
  function resetFlow() {
    abortFlow = false;
    busy = false; playing = false; hurry = false; simRunning = false;
    setPause(false);
    for (const s of ["#fight", "#dice", "#banner", "#news", "#ticker"]) $(s).classList.add("hidden");
    document.body.classList.remove("fighting", "newsOn", "sim");
    M.setFight(null);
    updatePill(); updateBoard();
    if (exitAfter) { exitAfter = false; saveAndExit(); }
  }
  // salva ed esci in qualsiasi momento: lo scontro in corso (non ancora deciso) viene annullato, il resto è già salvato
  function requestExit() {
    if (modalOpen) closeModal();
    if (busy) { exitAfter = true; playing = false; abortFlow = true; paused = false; document.body.classList.remove("paused"); $("#pauseBox").classList.add("hidden"); release(); }
    else { playing = false; setPause(false); saveAndExit(); }
  }

  // ---------------- suoni (sintetizzati) ----------------
  let ac = null;
  function audio() { if (!G.settings.sound) return null; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} return ac; }
  const sfx = {
    roll() {
      const a = audio(); if (!a) return;
      for (let i = 0; i < 7; i++) {
        const t = a.currentTime + i * 0.055 + Math.random() * 0.02;
        const b = a.createBuffer(1, a.sampleRate * 0.03, a.sampleRate), d = b.getChannelData(0);
        for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / d.length, 3);
        const s = a.createBufferSource(); s.buffer = b;
        const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800 + Math.random() * 1500; f.Q.value = 2;
        const g = a.createGain(); g.gain.value = 0.35;
        s.connect(f).connect(g).connect(a.destination); s.start(t);
      }
    },
    tone(freqs, dur = 0.5, vol = 0.12, type = "triangle") {
      const a = audio(); if (!a) return;
      freqs.forEach((fq, i) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = type; o.frequency.value = fq;
        const t = a.currentTime + i * 0.07;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
      });
    },
    win() { this.tone([392, 523, 659], 0.6); },
    tick() { this.tone([1250], 0.05, 0.05, "square"); },
    lock() { this.tone([660, 990], 0.35, 0.09); },
    hold() { this.tone([330, 262], 0.5, 0.1); },
    news() { this.tone([784, 988], 0.7, 0.07, "sine"); },
  };

  // ---------------- piccoli componenti ----------------
  let toastT;
  function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add("hidden"), ms); }
  let savedT;
  function savedBlink() { const s = $("#saved"); s.style.opacity = 1; clearTimeout(savedT); savedT = setTimeout(() => (s.style.opacity = 0), 1400); }

  function updatePill() {
    const st = G.state, n = G.settings.fightsPerRound;
    const imp = G.owners().length;
    $("#pill").innerHTML = st.over ? `PARTITA FINITA<span class="sep">·</span>ROUND ${st.over.round}` : `ROUND ${st.round}<span class="sep">·</span>SCONTRO ${Math.min(st.fight + 1, n)}/${n}`;
    document.body.classList.toggle("playing", playing || busy);
    $("#btnPause").classList.toggle("hidden", !(playing || busy || paused));
    $("#btnNext").disabled = playing || busy || !!st.over;
    $("#btnNext").textContent = st.over ? "PARTITA FINITA" : playing || busy ? "ROUND IN CORSO…" : st.fight > 0 ? "RIPRENDI ROUND" : "AVVIA ROUND";
    document.querySelectorAll("#speed button").forEach((b) => b.classList.toggle("on", +b.dataset.s === G.settings.speed));
  }

  function boardValue(r, m) { return m === "area" ? fmtBig(r.area) + " km²" : m === "pop" ? fmtBig(r.pop) : m === "count" ? r.count : r.w; }
  function updateBoard() {
    const rows = G.ranking(boardMetric).slice(0, 5);
    $("#boardRows").innerHTML = rows.map((r, i) => `<div class="row${r.o === G.settings.fav ? " fav" : ""}" data-o="${esc(r.o)}"><span class="n">${i + 1}</span>${flagDiv(r.o)}<span class="nm">${esc(G.name(r.o))}</span><span class="v">${boardValue(r, boardMetric)}</span></div>`).join("");
    const st = G.state;
    updateFav();
    updateFeed();
    updateLegend();
    $("#boardFoot").textContent = `${G.owners().length} imperi in vita · ${st.total} scontri`;
  }

  // riquadro "paese che segui" (in basso a destra)
  function updateFav() {
    const f = G.settings.fav, el = $("#fav");
    if (!f) { el.innerHTML = `<div class="note">☆ Clicca un paese sulla mappa e premi <b>Segui</b> per tenerlo d'occhio qui.</div>`; return; }
    const rows = G.ranking("pop");
    const i = rows.findIndex((r) => r.o === f);
    const n = G.ownedBy(f).length;
    const st = G.state.stats[f] || { w: 0 };
    el.innerHTML = `${flagDiv(f)}<div style="min-width:0"><div class="wl" style="margin:0">Segui</div><div class="nm">${esc(G.name(f))}</div>` +
      (i >= 0 ? `<div class="r">#${i + 1} per popolazione · ×${G.multiplier(f, "a").toLocaleString("it-IT")}</div><div class="s">${n} ${n === 1 ? "territorio" : "territori"} · ${st.w} vittorie</div>` : `<div class="r">eliminato</div>`) + `</div>`;
  }

  // testo di una conquista dal registro: un paese, oppure un intero impero
  // testo della conquista: tutto l'impero ("annette X") o solo un pezzo ("conquista la parte sudamericana di X")
  const CONT_ADJ = { Europe: "europea", Africa: "africana", Asia: "asiatica", "North America": "nordamericana", "South America": "sudamericana", Oceania: "oceanica" };
  function conqText(taken, lose, lostName, partial, html = true) {
    const b = (x) => (html ? `<b>${esc(x)}</b>` : x);
    if (!partial) return `annette ${b(lostName)}` + (taken.length > 1 ? ` (${taken.length} territori)` : "");
    const cs = new Set(taken.map((x) => META[x] && META[x].cont)), c = cs.size === 1 ? [...cs][0] : null;
    const rest = G.ownedBy(lose).some((x) => META[x] && META[x].cont === c);
    const part = c && CONT_ADJ[c] && !rest ? `la parte ${CONT_ADJ[c]}` : taken.length > 1 ? `${taken.length} territori` : G.origName(taken[0]);
    const di = G.di(lostName), i = di.lastIndexOf(lostName);
    return `conquista ${b(part)} ${html ? esc(di.slice(0, i)) + b(lostName) : di}`;
  }
  const takeText = (l) => (G.settings.takes === "empire" || l.t.length > 1 ? conqText(l.t, l.w === l.ao ? l.do : l.ao, l.ln || G.name(l.w === l.ao ? l.do : l.ao), !!l.p, false) : "conquista " + esc(l.t.map((x) => G.origName(x)).join(", ")));
  // cronaca (in basso a sinistra): ultime conquiste ed eventi
  function updateFeed() {
    const st = G.state;
    // at = numero dello scontro in cui è successo (le notizie di fine round vengono dopo gli scontri)
    const fights = st.log.slice(0, 6).map((l, i) => ({
      at: l.at ?? st.total - i, k: 0, o: l.w,
      html: `<b>${esc(G.name(l.w))}</b> ${l.t.length ? takeText(l) : "respinge " + esc(G.name(l.w === l.ao ? l.do : l.ao))}`,
    }));
    const news = st.news.filter((n) => !n.minor).slice(0, 4).map((n) => ({ at: n.at ?? -1, k: 1, o: n.o, html: esc(n.text) }));
    const all = [...fights, ...news].sort((a, b) => b.at - a.at || b.k - a.k).slice(0, 4);
    $("#feedRows").innerHTML = all.length ? all.map((x) => `<div class="it${x.k ? " ev" : ""}">${flagDiv(x.o)}<span>${x.html}</span></div>`).join("") : `<div class="note">Ancora nessuno scontro.</div>`;
  }

  // ---------------- viste della mappa ----------------
  const IDEO_COL = { con: "#3987e5", naz: "#d95926", isl: "#199e70", lib: "#c98500", soc: "#d55181", mon: "#9085e9", com: "#e66767", mil: "#7d8b4a" };
  GD.viewColors = () => {
    const E = G.ev();
    if (!window.GD_LORE || !E.on || !E.politics) return null;
    const out = {};
    for (const o of G.owners()) out[o] = IDEO_COL[G.ideo(o)];
    return out;
  };
  function setView(v) {
    G.settings.view = v; G.saveSettings();
    M.setView(v);
    document.querySelectorAll("#view button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    updateLegend();
  }
  function updateLegend() {
    const el = $("#legend"), v = G.settings.view, L = window.GD_LORE, E = G.ev();
    if (v === "ideo" && L && E.on && E.politics) {
      const cnt = {};
      for (const o of G.owners()) { const i = G.ideo(o); cnt[i] = (cnt[i] || 0) + 1; }
      el.innerHTML = `<div class="wl">Chi governa</div>` + Object.keys(IDEO_COL).sort((a, b) => (cnt[b] || 0) - (cnt[a] || 0)).map((i) => `<div class="it"><span class="sw" style="background:${IDEO_COL[i]}"></span>${esc(L.IDEO[i].n)}<span class="n">${cnt[i] || 0}</span></div>`).join("");
    } else if (v === "dip" && E.on && E.diplomacy) {
      const d = G.state.dip || {}, c = { ally: 0, war: 0, pt: 0 };
      for (const k in d) { const r = d[k]; if (r.until != null && r.until < G.state.round) continue; if (r.t === "ally") c.ally++; else if (r.t === "war") c.war++; else c.pt++; }
      el.innerHTML = `<div class="wl">Diplomazia</div>
        <div class="it"><span class="ln" style="border-color:#7fc8ff"></span>Alleanza<span class="n">${c.ally}</span></div>
        <div class="it"><span class="ln" style="border-color:#ff6e5f;border-top-style:dashed"></span>Guerra<span class="n">${c.war}</span></div>
        <div class="it"><span class="ln" style="border-color:rgba(255,255,255,.6);border-top-style:dotted"></span>Pace o armistizio<span class="n">${c.pt}</span></div>`;
    } else { el.classList.add("hidden"); return; }
    el.classList.remove("hidden");
  }

  // ---------------- storia della partita ----------------
  const HCOL = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"];
  function openHistory() {
    const st = G.state, hist = st.hist || [], chron = (st.chron || []).slice().reverse();
    const peak = {};
    for (const [, s] of hist) for (const o in s) peak[o] = Math.max(peak[o] || 0, s[o]);
    const series = Object.keys(peak).sort((a, b) => peak[b] - peak[a]).slice(0, 6);
    let chart = `<div class="note" style="text-align:center;margin:20px 0">Il grafico si riempie giocando: un punto a round.</div>`;
    if (hist.length >= 2 && series.length) {
      const W = 1000, H = 320, pl = 36, pr = 170, pt = 14, pb = 28;
      const r0 = hist[0][0], r1 = hist[hist.length - 1][0], ymax = Math.max(...series.map((o) => peak[o]));
      const X = (r) => pl + ((r - r0) / Math.max(1, r1 - r0)) * (W - pl - pr), Y = (v) => pt + (1 - v / ymax) * (H - pt - pb);
      const step = ymax > 40 ? 20 : ymax > 20 ? 10 : 5;
      let g = "";
      for (let v = 0; v <= ymax; v += step) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.08)"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end" fill="#8ea3b0" font-size="11" font-family="monospace">${v}</text>`;
      g += `<text x="${pl}" y="${H - 6}" fill="#8ea3b0" font-size="11" font-family="monospace">round ${r0}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end" fill="#8ea3b0" font-size="11" font-family="monospace">round ${r1}</text>`;
      const labels = [];
      series.forEach((o, si) => {
        let first = hist.findIndex(([, s]) => s[o]), last = -1;
        hist.forEach(([, s], i) => { if (s[o]) last = i; });
        const pts = [];
        for (let i = first; i <= Math.min(hist.length - 1, last + 1); i++) pts.push([X(hist[i][0]), Y(hist[i][1][o] || 0)]);
        g += `<path d="M${pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L")}" fill="none" stroke="${HCOL[si]}" stroke-width="2" stroke-linejoin="round"/>`;
        const lp = [X(hist[last][0]), Y(hist[last][1][o])];
        g += `<circle cx="${lp[0]}" cy="${lp[1]}" r="4" fill="${HCOL[si]}" stroke="#13262f" stroke-width="2"/>`;
        labels.push({ y: lp[1], x: lp[0], t: G.name(o) });
      });
      // etichette dirette a destra, senza sovrapposizioni
      labels.sort((a, b) => a.y - b.y);
      for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
      for (const l of labels) g += `<text x="${W - pr + 8}" y="${l.y + 4}" fill="#e8eef2" font-size="12">${esc(l.t.length > 24 ? l.t.slice(0, 23) + "…" : l.t)}</text>`;
      g += `<line id="hx" y1="${pt}" y2="${H - pb}" stroke="rgba(255,255,255,.35)" visibility="hidden"/><rect id="hov" x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}" fill="transparent"/>`;
      chart = `<div class="hleg">${series.map((o, si) => `<span><i style="background:${HCOL[si]}"></i>${flagDiv(o)}${esc(G.name(o))} <small style="color:var(--muted)">max ${peak[o]}</small></span>`).join("")}</div>
        <div class="hchart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Territori dei 6 imperi più grandi nel tempo">${g}</svg><div class="tt glass hidden" id="htt"></div></div>`;
      setTimeout(() => {
        const svg = document.querySelector(".hchart svg"), tt = $("#htt"), hx = document.getElementById("hx");
        if (!svg) return;
        svg.addEventListener("mousemove", (ev) => {
          const b = svg.getBoundingClientRect(), x = ((ev.clientX - b.left) / b.width) * W;
          if (x < pl || x > W - pr) { tt.classList.add("hidden"); hx.setAttribute("visibility", "hidden"); return; }
          const r = r0 + ((x - pl) / (W - pl - pr)) * (r1 - r0);
          let i = 0; for (let j = 0; j < hist.length; j++) if (Math.abs(hist[j][0] - r) < Math.abs(hist[i][0] - r)) i = j;
          const [rr, s] = hist[i];
          hx.setAttribute("x1", X(rr)); hx.setAttribute("x2", X(rr)); hx.setAttribute("visibility", "visible");
          const rows = series.map((o, si) => [o, si, s[o] || 0]).filter((q) => q[2]).sort((a, b2) => b2[2] - a[2]);
          tt.innerHTML = `<div class="label" style="margin-bottom:4px">Round ${rr}</div>` + (rows.length ? rows.map(([o, si, v]) => `<div><i style="width:10px;height:10px;border-radius:3px;background:${HCOL[si]}"></i>${esc(G.name(o))}<span class="v">${v}</span></div>`).join("") : '<div class="note">nessuno dei 6 sopra i 3 territori</div>');
          tt.classList.remove("hidden");
          const px = (X(rr) / W) * b.width;
          tt.style.left = (px > b.width * 0.6 ? px - tt.offsetWidth - 12 : px + 12) + "px"; tt.style.top = "10px";
        });
        svg.addEventListener("mouseleave", () => { tt.classList.add("hidden"); hx.setAttribute("visibility", "hidden"); });
      }, 0);
    }
    const ICON = { rise: "var(--gold2)", elim: "var(--lose)", civil: "var(--lose)", war: "var(--lose)", breach: "var(--lose)", coup: "var(--gold2)", merge: "var(--win)", fed: "var(--win)", unrest: "var(--lose)", reborn: "var(--win)" };
    openModal(`<h1>Storia della partita</h1>
      <div class="label">Territori dei 6 imperi più grandi</div>${chart}
      <div class="newslist chron"><div class="label" style="color:var(--gold);margin-bottom:4px">Momenti chiave</div>${chron.length ? chron.slice(0, 200).map((c) => `<div><span class="r">R${c.r}</span>${flagDiv(c.o)}<span style="color:${ICON[c.k] || "var(--text)"}">${esc(c.t)}</span></div>`).join("") : '<div class="note">Ancora nessun momento chiave.</div>'}</div>
      <div class="mbtns"><button class="btn primary" id="mClose">CHIUDI</button></div>`);
    $("#mClose").onclick = closeModal;
  }

  // ---------------- scontro ----------------
  function cardHTML(role, o, terr, extra = "") {
    const t = G.totals(o);
    let m = G.multiplier(o, role === "A" ? "a" : "d");
    const from = G.settings.takes === "empire" ? (t.count > 1 ? ` · <b>${t.count}</b> territori` : "") : terr && G.name(terr) !== G.name(o) ? ` · ${role === "A" ? "da" : "difende"} <b>${esc(G.name(terr))}</b>` : "";
    const help = role === "D" && terr ? G.helpers({ do: o, d: terr }) : [];
    if (help.length) m = Math.round(m * (1 + 0.1 * help.length) * 100) / 100;
    const mods = help.map((x) => `<span class="chip good">Alleato: ${esc(G.name(x))} ×1,1</span>`).join("") + G.activeMods(o).map((x) => `<span class="chip ${x.m > 1 ? "good" : "bad"}">${esc(x.label)} ×${x.m}</span>`).join("");
    const b = G.bonus(o) !== 1 ? `<span class="chip good">Bonus ×${G.bonus(o)}</span>` : "";
    return `${flagDiv(o)}<div style="min-width:0"><div class="role">${extra || (role === "A" ? "Attaccante" : "Difensore")}</div><div class="nm">${esc(G.name(o))}</div><div class="sub">POP. <b>${fmtN(t.pop)}</b>${from}</div><div class="mult">×${m.toLocaleString("it-IT")}</div>${mods || b ? `<div class="mods">${mods}${b}</div>` : ""}</div>`;
  }
  function setCard(sel, role, o, terr, state, label) {
    const el = $(sel);
    el.className = `card glass ${role === "A" ? "atk" : "def"} ${state || ""}`;
    el.innerHTML = cardHTML(role, o, terr, label);
  }
  function emptyCard(sel, label) {
    const el = $(sel);
    el.className = "card glass def empty";
    el.innerHTML = `<div class="flag"></div><div><div class="role">${label}</div><div class="nm" style="color:var(--muted)">…</div></div>`;
  }

  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function setFace(d, v) {
    if (G.settings.sides > 6) { d.className = d.className.replace(/\bnum\b/, "") + " num"; d.textContent = v; return; }
    const on = PIPS[v] || [];
    d.querySelectorAll("i").forEach((p, i) => (p.style.visibility = on.includes(i) ? "visible" : "hidden"));
  }
  function makeDie() {
    const d = document.createElement("div");
    d.className = "die" + (G.settings.sides > 6 ? " num" : "");
    if (G.settings.sides <= 6) d.innerHTML = "<i></i>".repeat(9);
    return d;
  }

  async function animateRoll(r) {
    const s = G.settings;
    const dA = $("#dA"), dD = $("#dD"), dM = $("#dM");
    dA.innerHTML = dD.innerHTML = dM.innerHTML = "";
    const A = r.A.map(() => dA.appendChild(makeDie())), D = r.D.map(() => dD.appendChild(makeDie()));
    const pairs = s.diceMode === "sum" ? 1 : Math.min(A.length, D.length);
    const mids = Array.from({ length: Math.max(A.length, D.length, 1) }, () => dM.appendChild(document.createElement("div")));
    for (const p of ["#ptsA", "#ptsD"]) { $(p).classList.remove("win"); $(p + " .v").textContent = "0"; $(p + " .f").textContent = ""; }
    const all = [...A, ...D];
    all.forEach((d) => d.classList.add("roll"));
    sfx.roll();
    const iv = setInterval(() => all.forEach((d) => setFace(d, 1 + Math.floor(Math.random() * s.sides))), 65);
    await W(1000);
    clearInterval(iv);
    A.forEach((d, i) => { d.classList.remove("roll"); setFace(d, r.A[i]); });
    D.forEach((d, i) => { d.classList.remove("roll"); setFace(d, r.D[i]); });
    await W(200);
    let ca = 0, cd = 0;
    if (s.diceMode === "sum") {
      mids[0].innerHTML = `<span class="sum">${r.ap} : ${r.dp}</span>`; mids[0].classList.add("show");
      ca = r.ap; cd = r.dp;
    } else {
      for (let i = 0; i < pairs; i++) {
        const w = r.res[i], v = r.val ? r.val[i] : 1;
        if (w === "a") { A[i].classList.add("win"); D[i].classList.add("lose"); mids[i].textContent = `← +${v}`; ca += v; }
        else if (w === "d") { D[i].classList.add("win"); A[i].classList.add("lose"); mids[i].textContent = `+${v} →`; cd += v; }
        else { mids[i].textContent = v ? `+${v} →` : "="; cd += v; }
        mids[i].classList.add("show");
        $("#ptsA .v").textContent = ca; $("#ptsD .v").textContent = cd;
        await W(480);
      }
      A.slice(pairs).forEach((d) => d.classList.add("extra"));
      D.slice(pairs).forEach((d) => d.classList.add("extra"));
    }
    await W(150);
    $("#ptsA .v").textContent = fmtPts(r.apts); $("#ptsA .f").textContent = `${r.ap} × ${fmtPts(r.ma)}`;
    $("#ptsD .v").textContent = fmtPts(r.dpts); $("#ptsD .f").textContent = `${r.dp} × ${fmtPts(r.md)}`;
    if (r.winner === "a") $("#ptsA").classList.add("win");
    if (r.winner === "d") $("#ptsD").classList.add("win");
  }

  function banner(html) { const b = $("#banner"); b.innerHTML = html; b.classList.remove("hidden"); b.style.animation = "none"; void b.offsetWidth; b.style.animation = ""; }

  // roulette: n passi con pause crescenti (rallenta), l'ultimo è sempre il risultato vero
  async function roulette(n, minMs, maxMs, rnd, target, show) {
    let prev = null;
    for (let i = 0; i < n; i++) {
      const final = i === n - 1;
      let c = final ? target : rnd();
      for (let k = 0; k < 5 && !final && prev && c.t === prev.t && !c.fixed; k++) c = rnd();
      prev = c;
      show(c, final);
      if (final) { sfx.lock(); break; }
      sfx.tick();
      const left = n - 2 - i; // passi rimasti prima del risultato: veloce all'inizio, rallenta negli ultimi 6
      const x = n > 8 ? Math.max(0, 1 - left / 6) : i / (n - 2 || 1);
      await W(minMs + (maxMs - minMs) * x * x);
    }
  }
  function spinCard(sel, role, o, terr, final) {
    if (final) { setCard(sel, role, o, terr); return; }
    const el = $(sel);
    el.className = `card glass ${role === "A" ? "atk" : "def"} spin`;
    el.innerHTML = `${flagDiv(o)}<div style="min-width:0"><div class="role">${role === "A" ? "Attaccante" : "Difensore"}</div><div class="nm">${esc(G.name(o))}</div>${!G.settings.takes === "empire" && terr && G.name(terr) !== G.name(o) ? `<div class="sub">${esc(G.origName(terr))}</div>` : ""}</div>`;
  }

  const runFight = guard(runFight0);
  async function runFight0() {
    if (busy || G.state.over || modalOpen) return;
    const s = G.settings;
    const f = G.pickFight(forced);
    forced = null;
    if (!f) { toast("Nessuno scontro possibile"); return; }
    busy = true; hurry = false; updatePill();
    closeDrawers();
    document.body.classList.add("fighting");
    $("#fight").classList.remove("hidden"); $("#dice").classList.add("hidden"); $("#banner").classList.add("hidden");
    emptyCard("#cardA", "Attaccante");
    emptyCard("#cardD", "Difensore");
    $("#cardA").classList.replace("def", "atk");
    const own = G.state.owner;

    // 1. Roulette dell'attaccante: si illuminano imperi in giro per il mondo, sempre più lentamente
    if (s.camera) await M.home(1100);
    const byO = {};
    for (const id in own) (byO[own[id]] = byO[own[id]] || []).push(id);
    const owners = Object.keys(byO);
    const pickT = (o) => byO[o][Math.floor(Math.random() * byO[o].length)];
    const ST = G.storia() && f.why; // modalita Storia: chi attacca non e un sorteggio, niente roulette
    await roulette(owners.length > 1 && !ST ? 14 : 1, 110, 520, () => { const o = owners[Math.floor(Math.random() * owners.length)]; return { o, t: pickT(o) }; }, { o: f.ao, t: f.a }, (c, final) => {
      M.setFight({ a: c.t, d: null });
      M.pulse(c.t, "#ff9466");
      spinCard("#cardA", "A", c.o, c.t, final);
    });
    await W(500);

    // 2. Roulette del difensore tra i territori confinanti
    let neigh = (G.adj[f.a] || []).filter((n) => own[n] !== f.ao);
    if (G.settings.takes === "empire") {
      // tutti gli imperi confinanti con l'attaccante, ognuno rappresentato da un suo territorio di confine
      const rep1 = {};
      for (const [x, n] of G.frontier(f.ao)) if (rep1[own[n]] == null || n === f.d) rep1[own[n]] = n;
      rep1[f.do] = f.d;
      neigh = Object.values(rep1);
    }
    if (s.camera) await M.focus(G.settings.takes === "empire" ? [...G.ownedBy(f.ao), ...neigh] : [f.a, ...neigh], 1200, { maxZoom: 14 });
    // giro completo intorno all'attaccante: tutti i confinanti si illuminano, poi rallenta fino al difensore
    const c0 = GD.centroid(f.a) || [0, 0];
    const ang = (x) => { const p = GD.centroid(x) || c0; return Math.atan2(p[1] - c0[1], p[0] - c0[0]); };
    const ring = neigh.slice().sort((x, y) => ang(x) - ang(y));
    const start = Math.floor(Math.random() * ring.length), seq = [];
    if (ring.length > 1) {
      for (let i = 0; i < ring.length; i++) seq.push(ring[(start + i) % ring.length]);
      for (let j = start; seq.length < ring.length * 3; j++) { seq.push(ring[j % ring.length]); if (ring[j % ring.length] === f.d) break; }
    }
    // tanti confinanti: non si illuminano tutti, al massimo 10 passi (4 sparsi lungo il giro + gli ultimi 6 fino al difensore)
    if (seq.length > 10) { const head = seq.slice(0, -6), tail = seq.slice(-6); seq.length = 0; for (let i = 0; i < 4; i++) seq.push(head[Math.floor((i * head.length) / 4)]); seq.push(...tail); }
    let si = 0;
    await roulette(ring.length > 1 && !ST ? seq.length : 1, 140, 600, () => { const t = seq[si++] || f.d; return { o: own[t], t, fixed: true }; }, { o: f.do, t: f.d }, (c, final) => {
      M.setFight({ a: f.a, d: c.t });
      M.pulse(c.t, "#62d9e0");
      spinCard("#cardD", "D", c.o, c.t, final);
    });
    if (ST) { banner(`<span class="g">Perché</span> · ${esc(f.why)}`); await W(1600); } else await W(600);
    if (s.camera) await M.focus(G.settings.takes === "empire" ? [...G.takeBlock(f.a, f.ao), ...G.takeBlock(f.d, f.do)] : [f.a, f.d], 1200, G.settings.takes === "empire" ? { maxZoom: 14 } : {}); else await W(400);
    $("#dice").classList.remove("hidden");
    let r, tries = 0;
    for (;;) {
      r = G.roll(f);
      await animateRoll(r);
      tries++;
      if (r.winner !== "tie") break;
      if (s.tieRule !== "reroll" || tries >= 10) { r.winner = s.tieRule === "attacker" ? "a" : "d"; break; }
      banner(`<span class="g">Pareggio</span> · si rilancia`);
      await W(900);
      $("#banner").classList.add("hidden");
    }
    await W(250);
    const rects = M.snapshot([f.a, f.d]);
    const lostName = G.name(r.winner === "a" ? f.do : f.ao);
    const out = G.apply(f, r);
    const wA = r.winner === "a";
    setCard("#cardA", "A", f.ao, f.a, wA ? "win" : "lose", wA ? "Vincitore" : "Sconfitto");
    setCard("#cardD", "D", f.do, f.d, wA ? "lose" : "win", wA ? "Sconfitto" : "Vincitore");
    if (out.taken.length) {
      const what = out.taken.length > 1 ? `${out.taken.length} territori` : esc(G.origName(out.taken[0]));
      banner(G.settings.takes === "empire" ? `<span class="w">${esc(G.name(out.win))}</span> ${conqText(out.taken, out.lose, lostName, !out.elim && G.ownedBy(out.lose).length > 0, false).replace(/^annette (.*) \((\d+) territori\)$/, "annette $1 · $2 territori")}` : `<span class="w">${esc(G.name(out.win))}</span> conquista ${what}`);
      M.rebuild();
      M.conquestFrom(out.taken, out.prev, rects, 1000 / s.speed);
      sfx.win();
    } else {
      banner(`<span class="w">${esc(G.name(out.win))}</span> respinge l'attacco`);
      sfx.hold();
    }
    if (out.elim) setTimeout(() => toast(`${G.name(out.elim)} è stato eliminato`), 300);
    for (const e of (out.dip || []).filter((x) => !x.minor)) {
      await W(1200);
      $("#fight").classList.add("hidden");
      await showNews(e, false, 1600);
      $("#fight").classList.remove("hidden");
    }
    if (out.asc) {
      await W(1600);
      M.rebuild();
      $("#fight").classList.add("hidden");
      await showNews(out.asc, false);
      $("#fight").classList.remove("hidden");
    }
    savedBlink();
    updateBoard();
    await W(2400);
    $("#fight").classList.add("hidden");
    document.body.classList.remove("fighting");
    M.setFight(null);
    busy = false;
    updatePill();
    if (G.state.over) { playing = false; updatePill(); return victory(); }
    if (G.state.fight >= s.fightsPerRound) return endRound();
    if (playing) setTimeout(() => (playing && !modalOpen ? runFight() : stopRound()), 1000 / s.speed);
  }
  function startRound() {
    if (playing || busy || G.state.over || modalOpen || !$("#start").classList.contains("hidden")) return;
    playing = true; updatePill();
    if (G.state.fight >= G.settings.fightsPerRound) return endRound();
    runFight();
  }
  function stopRound() { playing = false; updatePill(); }

  // "Ultim'ora" in basso: eventi di fine round e ascese degli imperi
  // tempo di lettura in base alla lunghezza; Invio o un clic sulla notizia passano subito alla successiva
  const readMs = (s) => Math.max(4500, Math.min(9000, 3000 + 45 * String(s || "").length));
  let newsNext = null;
  async function showNews(e, moveCam, ms = 2000) {
    const n = $("#news");
    const K = { secession: "Indipendenza", revolt: "Rivolta", civil: "Guerra civile", merge: "Unione", coup: "Cambio di regime", boom: "Fortuna", crisis: "Sventura", rise: "Nuovo nome", fall: "Crollo", election: "Elezioni", govcrisis: "Crisi di governo", war: "Guerra", ally: "Alleanze", peace: "Pace", truce: "Armistizio", breach: "Tradimento", fed: "Nasce un'unione", exit: "Uscita dall'unione", unrest: "Disordini", reborn: "Rinascita" };
    n.innerHTML = `${flagDiv(e.o)}<div><div class="k">${K[e.type] || "Notizia"}</div><div class="t">${esc(e.text)}</div><div class="nh">Invio per continuare</div></div>`;
    n.classList.remove("hidden"); n.style.animation = "none"; void n.offsetWidth; n.style.animation = "";
    document.body.classList.add("newsOn");
    sfx.news();
    M.flash(e.ids || [], ["crisis", "war", "breach", "civil"].includes(e.type) ? "#e58b8b" : ["ally", "peace", "truce"].includes(e.type) ? "#7fc8ff" : "#f5c76b", 2600 / G.settings.speed);
    if (moveCam && G.settings.camera) await M.focus(e.ids, 900, { top: 80, maxZoom: 10 });
    const w = W(ms === "read" ? readMs(e.text) : ms);
    w.catch(() => {}); // se si interrompe la partita l'errore passa dalla gara qui sotto
    await Promise.race([w, new Promise((res) => { newsNext = res; n.onclick = res; })]);
    newsNext = null; n.onclick = null;
    n.classList.add("hidden");
    document.body.classList.remove("newsOn");
  }

  const endRound = guard(endRound0);
  async function endRound0() {
    const round = G.state.round;
    busy = true; updatePill();
    const events = G.endRound();
    M.rebuild();
    for (const e of events.filter((x) => !x.minor).slice(0, 6)) await showNews(e, true, "read");
    busy = false; playing = false;
    updateBoard(); updatePill();
    if (G.state.over) return victory();
    roundSummary(round, events);
  }

  // ---------------- modali ----------------
  function openModal(html) { $("#modal").innerHTML = html; $("#modalWrap").classList.remove("hidden"); modalOpen = true; }
  function closeModal() { $("#modalWrap").classList.add("hidden"); modalOpen = false; }
  function lbHTML(title, rows, val) {
    return `<div class="lb"><div class="label">${title}</div>${rows.map((r, i) => `<div class="row" data-o="${esc(r.o)}"><span class="n">${i + 1}</span>${flagDiv(r.o)}<span class="nm">${esc(G.name(r.o))}</span><span class="v mono">${val(r)}</span></div>`).join("")}</div>`;
  }
  let autoNextT;
  function roundSummary(round, events) {
    const top = (m) => G.ranking(m).slice(0, 5);
    const fights = G.state.log.filter((l) => l.r === round);
    const news = [
      ...fights.slice().reverse().map((l) => `<div>${flagDiv(l.w)}<span><b>${esc(G.name(l.w))}</b> ${l.t.length ? takeText(l) : "respinge " + esc(G.name(l.w === l.ao ? l.do : l.ao))} <span class="mono" style="color:var(--muted)">(${l.w === l.ao ? fmtPts(l.ap) + " : " + fmtPts(l.dp) : fmtPts(l.dp) + " : " + fmtPts(l.ap)})</span></span></div>`),
      ...events.filter((e) => !e.minor).map((e) => `<div>${flagDiv(e.o)}<span style="color:var(--gold2)">${esc(e.text)}</span></div>`),
    ];
    const minori = events.filter((e) => e.minor).length;
    if (minori) news.push(`<div class="note">… e altre ${minori} notizie minori dal mondo (Menu → Registro)</div>`);
    openModal(`<h1>Round ${round}</h1>
      <div class="cols2">${lbHTML("Popolazione", top("pop"), (r) => fmtBig(r.pop))}${lbHTML("Più vittorie", top("w"), (r) => r.w)}</div>
      <div class="newslist">${news.join("")}</div>
      <div class="mbtns four"><button class="btn" id="mExit">SALVA ED ESCI</button><button class="btn" id="mMap">GUARDA LA MAPPA</button><button class="btn" id="mSim">SIMULA 10 ROUND</button><button class="btn primary" id="mNext">PROSSIMO ROUND</button></div>`);
    $("#mExit").onclick = () => { clearInterval(autoNextT); closeModal(); saveAndExit(); };
    $("#mNext").onclick = () => { clearInterval(autoNextT); closeModal(); startRound(); };
    $("#mMap").onclick = () => { clearInterval(autoNextT); closeModal(); M.home(900); };
    $("#mSim").onclick = () => { clearInterval(autoNextT); closeModal(); simulateVisible(10); };
    if (G.settings.autoNextRound) {
      let n = 5;
      const tick = () => { const b = $("#mNext"); if (!b) return clearInterval(autoNextT); if (n <= 0) { clearInterval(autoNextT); b.click(); } else b.textContent = `PROSSIMO ROUND (${n--})`; };
      tick(); autoNextT = setInterval(tick, 1000);
    }
  }
  function saveAndExit() {
    const ok = G.save();
    M.setFight(null); M.home(900);
    showStart(ok ? "Partita salvata." : "Attenzione: salvataggio non riuscito (spazio del browser pieno).");
  }
  function showStart(msg) {
    closeDrawers();
    const st = G.state;
    const can = st && !st.over && st.total > 0;
    const lead = can ? G.ranking("pop")[0] : null;
    $("#startSave").innerHTML = (msg ? `<div class="note" style="color:var(--win);margin-bottom:12px">${esc(msg)}</div>` : "") +
      (can ? `<div class="save">${flagDiv(lead.o)}<div><b>Partita in corso${st.mode === "storia" ? " · Storia" : ""} · Round ${st.round}</b><div class="note">${G.owners().length} imperi · ${st.total} scontri · in testa ${esc(G.name(lead.o))}</div></div></div>` : "");
    $("#startBtns").innerHTML = (can ? '<button class="btn primary" id="sCont">CONTINUA PARTITA</button><button class="btn" id="sNew">NUOVA PARTITA CLASSICA</button>' : '<button class="btn primary" id="sNew">NUOVA PARTITA CLASSICA</button>') + '<button class="btn" id="sStoria" title="Attacca chi ha un motivo: dittature aggressive, democrazie che combattono i regimi, terre perdute, rivoluzioni dopo le sconfitte">NUOVA PARTITA STORIA</button><button class="btn" id="sSet">IMPOSTAZIONI</button>' + (window.aleaApp ? '<button class="btn" id="sQuit">ESCI DAL GIOCO</button>' : "");
    $("#start").classList.remove("hidden");
    if (can) $("#sCont").onclick = () => { hideStart(); startRound(); };
    const ask = () => !can || confirm("Iniziare una nuova partita? Quella salvata verrà sostituita e nomi e bandiere personalizzati torneranno quelli originali.");
    $("#sNew").onclick = () => { if (!ask()) return; hideStart(); newGame("classica"); startRound(); };
    $("#sStoria").onclick = () => { if (!ask()) return; hideStart(); newGame("storia"); startRound(); };
    $("#sSet").onclick = () => { hideStart(true); openMenu(); };
    if ($("#sQuit")) $("#sQuit").onclick = () => { G.save(); window.aleaApp.quit(); };
  }
  function hideStart(toMenu) { $("#start").classList.add("hidden"); if (!toMenu) closeDrawers(); }
  function victory() {
    const o = G.state.over.winner;
    M.focusOwner(o, 1200);
    openModal(`<div class="victory"><div class="label" style="color:var(--gold)">Vittoria</div>${flagDiv(o)}<h1>${esc(G.name(o))} domina il mondo</h1>
      <p class="note" style="font-size:15px">Round ${G.state.over.round} · ${G.state.over.total} scontri · ${fmtBig(G.totals(o).area)} km² · ${fmtBig(G.totals(o).pop)} abitanti</p></div>
      <div class="mbtns"><button class="btn" id="mClose">GUARDA LA MAPPA</button><button class="btn primary" id="mNew">NUOVA PARTITA</button></div>`);
    $("#mClose").onclick = closeModal;
    $("#mNew").onclick = () => { closeModal(); newGame(); startRound(); };
  }

  // ---------------- partita ----------------
  function newGame(mode) {
    G.newGame(mode || (G.state && G.state.mode) || "classica"); forced = null;
    M.rebuild(); M.home(900);
    updateBoard(); updatePill();
    toast(`Nuova partita${G.storia() ? " Storia" : ""} · ${G.owners().length} paesi in gara`);
  }
  // ---------------- simulazione passo passo (si vede tutto, ma veloce) ----------------
  let simStop = false, simRunning = false;
  const simulateVisible = guard(simulateVisible0);
  async function simulateVisible0(rounds) {
    if (busy || playing || G.state.over || modalOpen) return;
    const s = G.settings;
    busy = true; playing = true; simRunning = true; simStop = false;
    document.body.classList.add("sim");
    updatePill(); closeDrawers();
    const r0 = G.state.round;
    const moments = [];
    const t = $("#ticker");
    const tick = (r, html) => { t.innerHTML = `<span class="k">SIMULAZIONE · ROUND ${G.state.round} · ${r}/${rounds}</span><span class="l">${html}</span><span class="x">Esc ferma</span>`; };
    t.classList.remove("hidden");
    tick(1, "Si parte…");
    if (s.camera) await M.home(900);
    let done = 0;
    for (let r = 0; r < rounds && !G.state.over && !simStop; r++) {
      while (G.state.fight < s.fightsPerRound && !G.state.over && !simStop) {
        const f = G.pickFight();
        if (!f) break;
        let res, k = 0;
        do { res = G.roll(f); k++; } while (res.winner === "tie" && s.tieRule === "reroll" && k < 20);
        if (res.winner === "tie") res.winner = s.tieRule === "attacker" ? "a" : "d";
        M.setFight({ a: f.a, d: f.d });
        await W(320);
        const rects = M.snapshot([f.a, f.d]);
        const lostName = G.name(res.winner === "a" ? f.do : f.ao);
        const out = G.apply(f, res);
        M.rebuild();
        M.conquestFrom(out.taken, out.prev, rects, 700 / s.speed);
        const pts = res.winner === "a" ? `${fmtPts(res.apts)} : ${fmtPts(res.dpts)}` : `${fmtPts(res.dpts)} : ${fmtPts(res.apts)}`;
        const what = !out.taken.length ? `respinge <b>${esc(G.name(out.lose))}</b>` : G.settings.takes === "empire" ? conqText(out.taken, out.lose, lostName, !out.elim && G.ownedBy(out.lose).length > 0) : `conquista <b>${esc(out.taken.map((x) => G.origName(x)).join(", "))}</b>`;
        tick(r + 1, `${flagDiv(out.win)}<b class="w">${esc(G.name(out.win))}</b> ${what} <span class="mono" style="color:var(--muted)">(${pts})</span>`);
        if (out.taken.length) sfx.tick();
        // momenti chiave
        const big = out.taken.reduce((a, x) => a + META[x].pop, 0);
        if (big >= 20e6) moments.push({ o: out.win, text: G.settings.takes === "empire" ? `${G.name(out.win)} ${conqText(out.taken, out.lose, lostName, !out.elim && G.ownedBy(out.lose).length > 0, false)}` : `${G.name(out.win)} conquista ${out.taken.map((x) => G.origName(x)).join(", ")}` });
        if (out.elim) moments.push({ o: out.win, text: `${G.name(out.elim)} viene eliminato da ${G.name(out.win)}` });
        updateBoard(); updatePill();
        await W(650);
        for (const e of (out.dip || []).filter((x) => !x.minor)) { moments.push({ o: e.o, text: e.text, gold: true }); await showNews(e, false, 1000); }
        if (out.asc) { moments.push({ o: out.asc.o, text: out.asc.text, gold: true }); M.rebuild(); await showNews(out.asc, false, 1100); }
        done++;
      }
      if (G.state.over || simStop) break;
      const ev = G.endRound();
      M.rebuild(); updateBoard(); updatePill();
      for (const e of ev) if (!e.minor) moments.push({ o: e.o, text: e.text, gold: true });
      for (const e of ev.filter((x) => !x.minor).slice(0, 4)) await showNews(e, false, 2200);
    }
    M.setFight(null);
    t.classList.add("hidden");
    busy = false; playing = false; simRunning = false;
    document.body.classList.remove("sim");
    updatePill(); updateBoard(); savedBlink();
    if (G.state.over) return victory();
    simSummary(r0, G.state.round - 1, done, moments, simStop);
  }
  function simSummary(r0, r1, fights, moments, stopped) {
    const top = (m) => G.ranking(m).slice(0, 5);
    const list = moments.slice(-18).reverse();
    openModal(`<h1>${stopped ? "Simulazione interrotta" : "Simulazione completata"}</h1>
      <p class="note" style="text-align:center;margin:-8px 0 16px;font-size:14px">Round ${r0}${r1 > r0 ? "–" + r1 : ""} · ${fights} scontri · ${G.owners().length} imperi in vita</p>
      <div class="cols2">${lbHTML("Popolazione", top("pop"), (r) => fmtBig(r.pop))}${lbHTML("Più vittorie", top("w"), (r) => r.w)}</div>
      <div class="newslist moments"><div class="label" style="color:var(--gold);margin-bottom:4px">Momenti chiave</div>${list.length ? list.map((m) => `<div>${flagDiv(m.o)}<span${m.gold ? ' style="color:var(--gold2)"' : ""}>${esc(m.text)}</span></div>`).join("") : '<div class="note">Niente di clamoroso: piccoli scambi di territori.</div>'}</div>
      <div class="mbtns four"><button class="btn" id="mExit">SALVA ED ESCI</button><button class="btn" id="mMap">GUARDA LA MAPPA</button><button class="btn" id="mSim">SIMULA 10 ROUND</button><button class="btn primary" id="mNext">PROSSIMO ROUND</button></div>`);
    $("#mExit").onclick = () => { closeModal(); saveAndExit(); };
    $("#mNext").onclick = () => { closeModal(); startRound(); };
    $("#mMap").onclick = () => { closeModal(); M.home(900); };
    $("#mSim").onclick = () => { closeModal(); simulateVisible(10); };
  }

  function simulate(n) {
    if (busy) return;
    const r0 = G.state.round;
    const ev = G.simulate(n);
    M.rebuild(); updateBoard(); updatePill(); savedBlink();
    if (G.state.over) return victory();
    simSummary(r0, G.state.round - 1, ev.fights, ev.news.filter((e) => !e.minor).map((e) => ({ o: e.o, text: e.text, gold: true })), false);
  }

  // ---------------- menu e impostazioni ----------------
  const getP = (path) => path.split(".").reduce((o, k) => o[k], G.settings);
  function setP(path, v) {
    const ks = path.split("."); let o = G.settings;
    for (const k of ks.slice(0, -1)) o = o[k];
    o[ks[ks.length - 1]] = v;
    G.saveSettings();
    onSetting(path);
  }
  function onSetting(path) {
    if (path === "seaLinks" || path === "seaKm") G.buildAdj();
    if (path === "projection") { M.build(G.settings.projection); M.rebuild(); }
    if (path === "multBasis") renderTiers();
    if (path === "quality") M.applyQuality();
    if (path === "sides") { /* nulla */ }
    updatePill(); M.refresh();
  }
  const fSel = (label, path, opts, note) => `<label class="field"><span>${label}${note ? `<small>${note}</small>` : ""}</span><select data-p="${path}">${opts.map(([v, l]) => `<option value="${v}"${String(getP(path)) === String(v) ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
  const fNum = (label, path, min, max, step = 1, note) => `<label class="field"><span>${label}${note ? `<small>${note}</small>` : ""}</span><input type="number" data-p="${path}" min="${min}" max="${max}" step="${step}" value="${getP(path)}"></label>`;
  const fTog = (label, path, note) => `<label class="field"><span>${label}${note ? `<small>${note}</small>` : ""}</span><span class="sw"><input type="checkbox" data-p="${path}"${getP(path) ? " checked" : ""}><i></i></span></label>`;
  const fRange = (label, path, min, max, step, unit) => `<label class="field"><span>${label} <b class="mono" data-v="${path}">${getP(path)}${unit}</b></span><input type="range" data-p="${path}" data-u="${unit}" min="${min}" max="${max}" step="${step}" value="${getP(path)}"></label>`;

  function openMenu() {
    const s = G.settings;
    const el = $("#menu");
    el.innerHTML = `<button class="btn small x" data-close>✕</button>
      <h2>Alea Mundi</h2><div class="note">Ogni scontro: dadi contro dadi, moltiplicati per la forza dell'impero.</div>
      <div class="btnrow" style="margin-top:14px"><button class="btn primary" id="mnNew">NUOVA PARTITA</button><button class="btn" id="mnExit">SALVA ED ESCI</button><button class="btn" id="mnSim50">Salta 50 round (istantaneo)</button></div>
      <div class="btnrow"><button class="btn small" id="mnExp">Esporta partita</button><button class="btn small" id="mnImp">Importa</button><button class="btn small" id="mnLog">Registro</button><button class="btn small" id="mnHist">Storia</button></div>
      <div class="btnrow"><button class="btn small" id="mnFlags">Importa bandiere</button></div><div class="note">Raccolta bandiere: ${GD.flagLib.size()} salvate. Il nome del file deve essere il nome dello stato (es. "Regno d'Oman e Iran.png"): ogni volta che uno stato prende quel nome, anche in partite nuove, usa quella bandiera.</div>

      <details class="sec" open><summary>Partita</summary>
        ${fNum("Scontri per round", "fightsPerRound", 1, 50)}
        ${fTog("Round successivo automatico", "autoNextRound", "Il riepilogo riparte da solo dopo 5 secondi")}
        ${fSel("Chi attacca", "attackerPick", [["empire", "Un impero a caso"], ["country", "Più territori, più attacchi"], ["pop", "Più popolazione, più attacchi"], ["area", "Più superficie, più attacchi"], ["underdog", "Favorisce i piccoli"]])}
      </details>
      <details class="sec"><summary>Dadi</summary>
        ${fNum("Dadi attaccante", "atkDice", 1, 8)}
        ${fNum("Dadi difensore", "defDice", 1, 8)}
        ${fSel("Facce", "sides", [[4, "d4"], [6, "d6"], [8, "d8"], [10, "d10"], [12, "d12"], [20, "d20"]])}
        ${fSel("Calcolo", "diceMode", [["diff", "Coppie, vale la differenza (originale)"], ["pairs", "Coppie, +1 a coppia vinta"], ["sum", "Somma dei dadi"]], "Il dado più alto contro il più alto, ecc. Es. 6 contro 4 = +2")}
        ${fSel("Dadi uguali", "pairTie", [["none", "Nessun punto"], ["defender", "Punto al difensore (solo +1 a coppia)"]])}
        ${fSel("Pareggio finale", "tieRule", [["reroll", "Si rilancia"], ["defender", "Vince il difensore"], ["attacker", "Vince l'attaccante"]])}
      </details>
      <details class="sec"><summary>Moltiplicatore</summary>
        ${fSel("Basato su", "multBasis", [["pop", "Popolazione"], ["area", "Superficie"], ["count", "Numero territori"], ["none", "Nessuno"]])}
        <div id="tiersBox"></div>
        ${fRange("Bonus difesa ×", "defenseBonus", 1, 1.5, 0.05, "")}
      </details>
      <details class="sec"><summary>Conquista</summary>
        ${fSel("Chi vince prende", "takes", [["empire", "Tutto l'impero (l'impero è un pezzo unico)"], ["country", "Solo il paese dello scontro (originale, partite lunghe)"]])}
        ${fTog("Il difensore che vince contrattacca", "defenderTakes", "Prende il paese da cui è partito l'attacco")}
        ${fTog("Collegamenti via mare", "seaLinks")}
        ${fRange("Distanza massima via mare", "seaKm", 50, 1500, 50, " km")}
      </details>
      <details class="sec"><summary>Eventi casuali</summary>
        ${fTog("Eventi attivi", "events.on", "A fine round, con nomi e bandiere generati")}
        ${fSel("Frequenza", "events.freq", [[0.5, "Rari"], [1, "Normali"], [2, "Frequenti"], [3, "Caos"]])}
        ${fTog("Secessioni", "events.secession", "Regioni e stati non riconosciuti si staccano")}
        ${fTog("Rivolte", "events.revolt", "Un territorio conquistato si libera")}
        ${fTog("Guerre civili", "events.civil", "Gli imperi grandi e instabili si spaccano: la fazione ribelle ha un'ideologia opposta a chi governa")}
        ${fTog("Unioni", "events.merge", "Due piccoli confinanti si fondono")}
        ${fTog("Politica interna", "events.politics", "Ogni paese ha chi governa (liberali, conservatori, socialdemocratici, nazionalisti, comunisti, islamisti, militari, monarchici): elezioni, crisi di governo, stabilità. Il nome segue chi governa (Italia nazionalista con terre romane → Nuovo Impero Romano; Russia comunista → Unione Sovietica)")}
        ${fTog("Diplomazia", "events.diplomacy", "Guerre, alleanze (se attacchi uno, i suoi alleati ti dichiarano guerra e lo aiutano nei dadi se confinano), armistizi e trattati di pace. Alleanze solide (da 20 round, almeno 3 paesi) possono fondersi in un unico stato: Unione Europea, Unione Africana…")}
        ${fTog("Colpi di stato e rivoluzioni", "events.coup", "Svolte autoritarie, rivoluzioni comuniste o islamiche, giunte militari: il nome segue il nuovo regime")}
        ${fTog("Fortuna e sventura", "events.fortune", "Epidemie, boom economici… (×0,8 / ×1,25)")}
        ${fTog("Nomi realistici degli imperi", "ascent", "Il nome segue governo e conquiste: unioni storiche vere (Gran Colombia, Federazione Araba…), due popoli uniti (Regno Unito di X e Y), da 15 territori titoli storici o federazioni, da 40 dominio mondiale")}
      </details>
      <details class="sec"><summary>Mondo</summary>
        <div class="note">Si applica alla prossima partita. Partono come paesi a sé solo gli stati veri. Dipendenze (Groenlandia, Porto Rico…) e territori annessi partono dentro il paese madre e possono staccarsi con le secessioni; Hong Kong, Macao, Åland, Gibilterra e Falkland mai.</div>
        ${fTog("Stati de facto", "include.df", "Kosovo, Taiwan, Somaliland, Cipro del Nord…")}
        ${fTog("Stati non riconosciuti", "include.nr", "Transnistria, Abcasia, Ossezia del Sud, Artsakh…")}
        ${fSel("Proiezione", "projection", [["naturalEarth", "Natural Earth"], ["equalEarth", "Equal Earth"], ["mercator", "Mercatore"]])}
      </details>
      <details class="sec"><summary>Grafica e suoni</summary>
        ${fTog("Camera segue gli scontri", "camera")}
        ${fTog("Oscura gli altri paesi", "dimOthers")}
        ${fSel("Nomi sulla mappa", "showNames", [["fight", "Solo i due che si scontrano"], ["always", "Sempre"], ["never", "Mai"]])}
        ${fTog("Suoni", "sound")}
        ${fSel("Qualità grafica", "quality", [["bassa", "Bassa (più fluida)"], ["media", "Media"], ["alta", "Alta (schermi 4K)"]], "Se la mappa scatta, prova Bassa · tasto F = contatore fps")}
      </details>
      <div class="btnrow" style="margin-top:18px"><button class="btn small" id="mnReset">Impostazioni originali</button><button class="btn small" id="mnResetC">Cancella personalizzazioni</button></div>
      <p class="note" style="margin-top:16px">Tasti: <b>Spazio</b> avvia il round (durante: accelera) · <b>P</b> pausa · <b>H</b> mondo · <b>V</b> vista (bandiere, ideologie, alleanze) · <b>S</b> storia · <b>M</b> menu · <b>1–5</b> velocità · <b>Esc</b> chiudi</p>`;
    el.classList.add("open");
    $("#country").classList.remove("open");
    renderTiers();
    el.querySelectorAll("[data-p]").forEach((inp) => {
      const p = inp.dataset.p;
      const ev = inp.type === "range" ? "input" : "change";
      inp.addEventListener(ev, () => {
        let v = inp.type === "checkbox" ? inp.checked : inp.value;
        if (inp.type === "number" || inp.type === "range" || (typeof getP(p) === "number")) v = +v;
        if (inp.type === "number") v = Math.max(+inp.min, Math.min(+inp.max, v || +inp.min));
        setP(p, v);
        const lab = el.querySelector(`[data-v="${p}"]`);
        if (lab) lab.textContent = v + (inp.dataset.u || "");
      });
    });
    $("#mnNew").onclick = () => { if (confirm("Iniziare una nuova partita? Quella in corso verrà sostituita e nomi e bandiere personalizzati torneranno quelli originali.")) { closeDrawers(); newGame(); startRound(); } };
    $("#mnSim50").onclick = () => { closeDrawers(); simulate(50); };
    $("#mnExit").onclick = () => { closeDrawers(); requestExit(); };
    $("#mnExp").onclick = exportGame;
    $("#mnImp").onclick = () => $("#fileImport").click();
    $("#mnFlags").onclick = () => $("#fileFlags").click();
    $("#mnLog").onclick = openLog;
    $("#mnHist").onclick = () => { closeDrawers(); openHistory(); };
    $("#mnReset").onclick = () => { if (confirm("Ripristinare le impostazioni originali?")) { G.resetSettings(); G.buildAdj(); M.build(G.settings.projection); M.rebuild(); openMenu(); updatePill(); } };
    $("#mnResetC").onclick = () => { if (confirm("Cancellare tutti i nomi e le bandiere personalizzati?")) { G.custom = {}; G.saveCustom(); M.rebuild(); updateBoard(); toast("Personalizzazioni cancellate"); } };
  }

  function renderTiers() {
    const box = $("#tiersBox");
    if (!box) return;
    const b = G.settings.multBasis;
    if (b === "none") { box.innerHTML = `<div class="note">Nessun moltiplicatore: contano solo i dadi (e i bonus).</div>`; return; }
    const tiers = G.settings.tiers[b];
    const unit = { pop: "abitanti", area: "km²", count: "territori" }[b];
    box.innerHTML = `<table class="tiers"><tr><td class="label">da (${unit})</td><td class="label">molt.</td><td></td></tr>
      ${tiers.map((t, i) => `<tr><td><input type="number" data-i="${i}" data-k="0" value="${t[0]}" step="any"></td><td><input type="number" data-i="${i}" data-k="1" value="${t[1]}" step="0.05"></td><td><button class="btn small" data-del="${i}">✕</button></td></tr>`).join("")}
      </table><div class="btnrow"><button class="btn small" id="tAdd">+ Soglia</button></div>`;
    box.querySelectorAll("input").forEach((inp) => inp.addEventListener("change", () => {
      tiers[+inp.dataset.i][+inp.dataset.k] = +inp.value; G.saveSettings();
    }));
    box.querySelectorAll("[data-del]").forEach((bt) => (bt.onclick = () => { tiers.splice(+bt.dataset.del, 1); G.saveSettings(); renderTiers(); }));
    $("#tAdd").onclick = () => { const l = tiers[tiers.length - 1] || [0, 1]; tiers.push([l[0] * 2 || 1, Math.round((l[1] + 0.1) * 100) / 100]); G.saveSettings(); renderTiers(); };
  }

  function openLog() {
    const st = G.state;
    const items = [
      ...st.news.map((n) => ({ r: n.r, k: 1, html: `<span style="color:var(--gold2)">${esc(n.text)}</span>` })),
      ...st.log.slice(0, 150).map((l) => ({ r: l.r, k: 0, html: `<b>${esc(G.name(l.ao))}</b> attacca ${esc(G.origName(l.d))} (${esc(G.name(l.do))}) · ${fmtPts(l.ap)} : ${fmtPts(l.dp)} → ${l.t.length ? `<b>${esc(G.name(l.w))}</b> ${takeText(l)}` : `<b>${esc(G.name(l.w))}</b> resiste`}` })),
    ].sort((a, b) => b.r - a.r || b.k - a.k);
    const el = $("#menu");
    el.innerHTML = `<button class="btn small x" data-close>✕</button><h2>Registro</h2><button class="btn small" id="lgBack">← Menu</button><div id="log" style="margin-top:12px">${items.map((i) => `<div><span class="mono" style="color:var(--muted)">R${i.r}</span> ${i.html}</div>`).join("") || '<div class="note">Ancora nessuno scontro.</div>'}</div>`;
    $("#lgBack").onclick = openMenu;
  }

  function exportGame() {
    const blob = new Blob([JSON.stringify(G.exportAll())], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `alea-mundi-round${G.state.round}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------------- pannello paese ----------------
  let panelId = null, genP = null;
  function openEntity(id) {
    if (!id) return;
    panelId = id;
    const st = G.state;
    const isC = !!META[id];
    const owner = isC ? st.owner[id] : null;
    const owned = G.ownedBy(id);
    const t = G.totals(id);
    const m = isC ? META[id] : null;
    const nat = G.nation(id);
    const el = $("#country");
    const fr = owned.length ? [...new Set(G.frontier(id).map(([, d]) => d))].sort((a, b) => G.origName(a).localeCompare(G.origName(b))) : [];
    el.innerHTML = `<button class="btn small x" data-close>✕</button>
      <div class="label">${isC ? (m.cat ? CAT[m.cat] : "Paese") : "Nazione nata in partita"}${nat && nat.born ? ` · round ${nat.born}` : ""}</div>
      <div class="flag bigflag" id="cpFlag"></div>
      <input class="namein" id="cpName" style="font-size:${G.name(id).length > 34 ? 15 : G.name(id).length > 24 ? 18 : 22}px" value="${esc(G.name(id))}" spellcheck="false" title="Clicca per rinominare">
      <div class="note" style="margin-top:4px">${isC && G.name(id) !== m.n ? `Nome originale: ${esc(m.n)}` : isC && m.en !== m.n ? esc(m.en) : ""}</div>
      <div class="btnrow" style="margin-top:10px"><button class="btn small" id="cpUp">Carica bandiera</button><button class="btn small" id="cpGen">Crea bandiera</button><button class="btn small" id="cpRst">Ripristina</button><button class="btn small${G.settings.fav === id ? " on" : ""}" id="cpFav">${G.settings.fav === id ? "★ Seguito" : "☆ Segui"}</button></div>
      <div id="genBox"></div>
      ${isC ? `<div class="stats"><div class="stat"><div class="k">Abitanti</div><div class="v">${fmtBig(m.pop)}</div></div><div class="stat"><div class="k">Superficie</div><div class="v">${fmtBig(m.area)} km²</div></div></div>` : ""}
      ${owner && owner !== id ? `<h3>Fa parte di</h3><div class="owner" data-open="${esc(owner)}">${flagDiv(owner)}<div><b>${esc(G.name(owner))}</b><div class="note">${G.ownedBy(owner).length === 1 ? "1 territorio" : G.ownedBy(owner).length + " territori"}</div></div></div>
        <div class="btnrow"><button class="btn small" id="cpFree">Rendi indipendente</button></div>` : ""}
      ${owner == null && isC ? `<div class="note">Fuori gioco in questa partita (vedi Menu → Mondo).</div>` : ""}
      ${owned.length ? `<h3>Impero</h3>
        <div class="stats"><div class="stat"><div class="k">Territori</div><div class="v">${t.count}</div></div><div class="stat"><div class="k">Moltiplicatore</div><div class="v">×${G.multiplier(id, "a").toLocaleString("it-IT")}</div></div>
        <div class="stat"><div class="k">Popolazione</div><div class="v">${fmtBig(t.pop)}</div></div><div class="stat"><div class="k">Superficie</div><div class="v">${fmtBig(t.area)} km²</div></div>
        <div class="stat"><div class="k">Vittorie</div><div class="v">${(st.stats[id] || {}).w || 0}</div></div><div class="stat"><div class="k">Sconfitte</div><div class="v">${(st.stats[id] || {}).l || 0}</div></div></div>
        ${polHTML(id)}
        <div class="card" style="padding:0;min-height:0">${G.activeMods(id).map((x) => `<span class="chip ${x.m > 1 ? "good" : "bad"}">${esc(x.label)} ×${x.m} fino al round ${x.until}</span>`).join(" ")}</div>
        ${fRangeLocal()}
        ${fr.length ? `<h3>Fai attaccare</h3><div class="field"><select id="cpTarget" style="max-width:none;flex:1;min-width:0">${fr.map((d) => `<option value="${d}">${esc(G.origName(d))} — ${esc(G.name(st.owner[d]))}</option>`).join("")}</select><button class="btn small primary" id="cpAtk">ATTACCA</button></div>` : ""}
        <h3>Territori</h3><div class="terr">${owned.sort((a, b) => META[b].area - META[a].area).map((x) => `<span data-open="${x}">${esc(G.origName(x))}</span>`).join("")}</div>` : ""}
      ${st.eliminated[id] && !owned.length ? `<h3>Storia</h3><div class="note">Eliminato al round ${st.eliminated[id].round} da ${esc(G.name(st.eliminated[id].by))}.</div>` : ""}`;
    flagBg($("#cpFlag"), id);
    el.classList.add("open");
    $("#menu").classList.remove("open");
    $("#cpName").addEventListener("change", (e) => {
      const v = e.target.value.trim();
      const orig = isC ? m.n : nat ? nat.n : id;
      G.setCustom(id, { name: v && v !== orig ? v : null });
      e.target.value = G.name(id);
      refreshAll();
    });
    $("#cpFav").onclick = () => { G.settings.fav = G.settings.fav === id ? null : id; G.saveSettings(); updateBoard(); openEntity(id); };
    $("#cpUp").onclick = () => $("#fileFlag").click();
    $("#cpGen").onclick = () => toggleGen(id);
    $("#cpRst").onclick = async () => {
      const nm = G.name(id);
      if (G.libFlag(id) && confirm(`Togliere la bandiera di «${nm}» dalla raccolta? Non verrà più usata nemmeno nelle prossime partite.`)) await GD.flagLib.del(nm);
      G.setCustom(id, { name: null, flag: null }); refreshAll(); openEntity(id);
    };
    const fb = $("#cpFree");
    if (fb) fb.onclick = () => { G.state.owner[id] = id; delete G.state.eliminated[id]; G.save(); M.rebuild(); M.pulse(id); refreshAll(); openEntity(id); };
    const ab = $("#cpAtk");
    if (ab) ab.onclick = () => {
      const d = $("#cpTarget").value;
      const a = owned.find((x) => (G.adj[x] || []).includes(d));
      forced = { a, d };
      closeDrawers();
      runFight();
    };
    const bonus = $("#cpBonus");
    if (bonus) bonus.addEventListener("input", () => { G.setCustom(id, { bonus: +bonus.value === 1 ? null : +bonus.value }); $("#cpBonusV").textContent = "×" + bonus.value; });
    el.querySelectorAll("[data-open]").forEach((x) => (x.onclick = () => { const o = x.dataset.open; if (META[o]) M.focus([o], 800, { top: 90, maxZoom: 12 }); else M.focusOwner(o, 800); openEntity(o); }));
  }
  // politica interna e diplomazia di un impero
  function polHTML(o) {
    const L = window.GD_LORE, E = G.ev();
    if (!L || !E.on || (!E.politics && !E.diplomacy)) return "";
    const st = G.state, gv = G.gov(o), p = G.pol(o), ide = G.ideo(o), dem = G.isDemGov(gv);
    let h = "";
    if (E.politics) {
      const sc = p.stab >= 60 ? "var(--win)" : p.stab >= 35 ? "var(--gold2)" : "#e58b8b";
      h += `<h3>Politica</h3><div class="stats">
        <div class="stat"><div class="k">Governo</div><div class="v" style="font-size:14px">${esc(G.govInfo(gv).n || L.GOVN[gv] || gv)}</div></div>
        <div class="stat"><div class="k">Al potere</div><div class="v" style="font-size:14px">${esc(gv === "Z" ? "Sistema di governo" : L.IDEO[ide].n)}<small style="display:block;color:var(--muted);font-size:11px">dal round ${p.since}</small></div></div>
        <div class="stat"><div class="k">Elezioni</div><div class="v" style="font-size:14px">${dem && p.next ? "round " + p.next : "nessuna"}</div></div>
        <div class="stat"><div class="k">Stabilità</div><div class="v" style="font-size:14px;color:${sc}">${Math.round(p.stab)}%</div></div></div>`;
    }
    if (E.diplomacy && st.dip) {
      const rows = [];
      const chip = (x, cls, extra) => `<span class="chip ${cls}" data-open="${esc(x)}" style="cursor:pointer">${esc(G.name(x))}${extra ? " · " + extra : ""}</span>`;
      for (const k in st.dip) {
        const r = st.dip[k];
        if (r.until != null && r.until < st.round) continue;
        const i = k.indexOf("|"), a = k.slice(0, i), b = k.slice(i + 1);
        if (a !== o && b !== o) continue;
        const x = a === o ? b : a;
        if (r.t === "war") rows.push([0, chip(x, "bad", r.civil ? "guerra civile" : (r.n || 0) + " battaglie")]);
        else if (r.t === "ally") rows.push([1, chip(x, "good", "fino al round " + r.until)]);
        else rows.push([2, chip(x, "", (r.t === "peace" ? "pace" : "armistizio") + " fino al round " + r.until)]);
      }
      const grp = (n, t) => { const l = rows.filter((r) => r[0] === n).map((r) => r[1]); return l.length ? `<div class="note" style="margin:6px 0 2px">${t}</div>${l.join(" ")}` : ""; };
      h += `<h3>Diplomazia</h3>${rows.length ? grp(1, "Alleati") + grp(0, "In guerra con") + grp(2, "Trattati") : '<div class="note">Nessuna alleanza, guerra o trattato in corso.</div>'}`;
    }
    return h;
  }
  function fRangeLocal() {
    const b = G.bonus(panelId);
    return `<label class="field"><span>Bonus forza <b class="mono" id="cpBonusV">×${b}</b><small>Moltiplica la forza di questo impero</small></span><input type="range" id="cpBonus" min="0.5" max="3" step="0.1" value="${b}"></label>`;
  }

  function toggleGen(id) {
    const box = $("#genBox");
    if (box.innerHTML) { box.innerHTML = ""; return; }
    genP = GD.randomFlag(M.flagAvg(id));
    const opts = (o, v) => Object.entries(o).map(([k, l]) => `<option value="${k}"${k === v ? " selected" : ""}>${l}</option>`).join("");
    const draw = () => {
      box.innerHTML = `<h3>Crea bandiera</h3><div class="gen">
        <select id="gL">${opts(GD.FLAG_LAYOUTS, genP.layout)}</select><select id="gE">${opts(GD.FLAG_EMBLEMS, genP.emblem)}</select>
        <div class="cols"><span class="note">Colori</span>${genP.colors.map((c, i) => `<input type="color" data-c="${i}" value="${c}">`).join("")}</div>
        <div class="cols"><span class="note">Simbolo</span><input type="color" id="gEC" value="${genP.emblemColor}"><input type="number" id="gS" min="2" max="12" value="${genP.stars}" title="Numero di stelle" style="width:52px;background:#0f222d;border:1px solid var(--line2);border-radius:6px;padding:4px"></div>
        <div class="flag pv" id="gPv"></div></div>
        <div class="btnrow"><button class="btn small" id="gR">Casuale</button><button class="btn small primary" id="gOk">USA QUESTA</button></div>`;
      $("#gPv").style.backgroundImage = `url("${GD.flagSVG(genP)}")`;
      $("#gL").onchange = (e) => { genP.layout = e.target.value; draw(); };
      $("#gE").onchange = (e) => { genP.emblem = e.target.value; draw(); };
      box.querySelectorAll("[data-c]").forEach((c) => (c.oninput = () => { genP.colors[+c.dataset.c] = c.value; $("#gPv").style.backgroundImage = `url("${GD.flagSVG(genP)}")`; }));
      $("#gEC").oninput = (e) => { genP.emblemColor = e.target.value; $("#gPv").style.backgroundImage = `url("${GD.flagSVG(genP)}")`; };
      $("#gS").onchange = (e) => { genP.stars = +e.target.value; draw(); };
      $("#gR").onclick = () => { genP = GD.randomFlag(); draw(); };
      $("#gOk").onclick = () => { if (!G.setCustom(id, { flag: GD.flagSVG(genP) })) toast("Spazio di salvataggio pieno"); box.innerHTML = ""; refreshAll(); flagBg($("#cpFlag"), id); };
    };
    draw();
  }

  // carica bandiera: per i nomi nati in partita va nella raccolta (vale anche nelle partite future), per i paesi originali resta personalizzazione della partita
  $("#fileFlag").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file || !panelId) return;
    const id = panelId, src = await GD.flagLib.fileToFlag(file);
    if (!src) return toast("Immagine non leggibile");
    const nm = G.name(id);
    if (!G.isOrigName(nm) && (await GD.flagLib.set(nm, src))) {
      if (G.custom[id] && G.custom[id].flag) G.setCustom(id, { flag: null });
      toast(`Bandiera salvata nella raccolta: «${nm}» la userà sempre`);
    } else {
      if (!G.setCustom(id, { flag: src })) return toast("Immagine troppo grande per il salvataggio");
      toast("Bandiera aggiornata");
    }
    refreshAll(); flagBg($("#cpFlag"), id);
  });
  // importa più bandiere insieme: il nome del file è il nome dello stato
  $("#fileFlags").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    let ok = 0, skip = [];
    for (const f of files) {
      const nm = GD.flagLib.nameFromFile(f.name);
      if (!nm || G.isOrigName(nm)) { skip.push(nm || f.name); continue; }
      const src = await GD.flagLib.fileToFlag(f);
      if (src && (await GD.flagLib.set(nm, src))) ok++; else skip.push(nm);
    }
    refreshAll();
    if ($("#menu").classList.contains("open")) openMenu();
    toast(`${ok} bandiere salvate nella raccolta` + (skip.length ? ` · saltate: ${skip.slice(0, 3).join(", ")}${skip.length > 3 ? "…" : ""}` : ""), 5000);
  });
  // all'avvio: le bandiere caricate prima della raccolta passano nella raccolta e vengono portate al formato 3:2
  async function migrateFlags() {
    await GD.flagLib.ready;
    let ch = 0;
    // una volta sola: tolte le bandiere fatte con ChatGPT (raccolta e immagini caricate), ora le fa il generatore
    try {
      if (!localStorage.getItem("aleamundi.noChatGPT")) {
        if (GD.flagLib.size()) { await GD.flagLib.clear(); ch++; }
        for (const id of Object.keys(G.custom)) if (G.custom[id].flag && /^data:image\/(png|jpe?g|webp)/.test(G.custom[id].flag)) { G.setCustom(id, { flag: null }); ch++; }
        localStorage.setItem("aleamundi.noChatGPT", "1");
      }
    } catch (e) {}
    for (const id of Object.keys(G.custom)) {
      const c = G.custom[id];
      if (!c || !c.flag || !/^data:image\//.test(c.flag)) continue;
      const src = await GD.flagLib.refit(c.flag), nm = G.name(id);
      if (!G.isOrigName(nm) && !GD.flagLib.get(nm) && (await GD.flagLib.set(nm, src))) { G.setCustom(id, { flag: null }); ch++; }
      else if (src !== c.flag) { G.setCustom(id, { flag: src }); ch++; }
    }
    if (ch || GD.flagLib.size()) refreshAll();
  }
  $("#fileImport").addEventListener("change", (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    file.text().then((txt) => {
      try { G.importAll(JSON.parse(txt)); M.build(G.settings.projection); M.rebuild(); refreshAll(); closeDrawers(); toast("Partita importata"); }
      catch (err) { toast("File non valido"); }
    });
  });

  function refreshAll() { M.rebuild(); updateBoard(); updatePill(); }
  function closeDrawers() { $("#menu").classList.remove("open"); $("#country").classList.remove("open"); panelId = null; }

  // ---------------- tooltip ----------------
  function onHover(id, e) {
    const tip = $("#tip");
    if (!id || !e) { tip.classList.add("hidden"); return; }
    const o = G.state.owner[id];
    if (o == null) tip.innerHTML = `<div><b>${esc(G.name(id))}</b><small>fuori gioco</small></div>`;
    else {
      // il territorio conquistato porta il nome dell'impero
      const t = G.totals(o);
      const L = window.GD_LORE, E = G.ev();
      let pl = "";
      if (L && E.on && E.politics) pl += `${esc(G.govInfo(G.gov(o)).n || "")} · ${esc(L.IDEO[G.ideo(o)].n)}`;
      if (L && E.on && E.diplomacy && G.state.dip) {
        const al = G.allies(o), wr = G.wars(o);
        if (al.length) pl += `<br><span style="color:#7fc8ff">Alleati: ${esc(al.map((x) => G.name(x)).join(", "))}</span>`;
        if (wr.length) pl += `<br><span style="color:#ff8f80">In guerra con: ${esc(wr.slice(0, 4).map((x) => G.name(x)).join(", "))}${wr.length > 4 ? " e altri " + (wr.length - 4) : ""}</span>`;
      }
      tip.innerHTML = `${flagDiv(o)}<div><b>${esc(G.name(o))}</b><small>${t.count > 1 ? t.count + " territori · " : ""}${fmtBig(t.pop)} ab. · ${fmtBig(t.area)} km²</small>${pl ? `<small>${pl}</small>` : ""}</div>`;
    }
    tip.classList.remove("hidden");
    const x = Math.min(e.clientX + 16, window.innerWidth - tip.offsetWidth - 10), y = Math.min(e.clientY + 16, window.innerHeight - tip.offsetHeight - 10);
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }

  // ---------------- avvio ----------------
  function init() {
    if (!G.load()) G.newGame();
    M.init($("#map"), (id) => { if (id) openEntity(G.state.owner[id] ?? id); }, onHover);
    M.rebuild();
    migrateFlags();
    setView(G.settings.view || "flags");
    document.querySelectorAll("#view button").forEach((b) => (b.onclick = () => setView(b.dataset.v)));
    updateBoard(); updatePill();
    $("#btnNext").onclick = startRound;
    $("#btnPause").innerHTML = PAUSE_ICO;
    $("#btnPause").onclick = togglePause;
    $("#pResume").onclick = () => setPause(false);
    $("#pExit").onclick = requestExit;
    if (window.aleaApp) {
      for (const b of ["#btnMin", "#pMin"]) { $(b).classList.remove("hidden"); $(b).onclick = () => { if (busy || playing) setPause(true); window.aleaApp.minimize(); }; }
    }
    document.addEventListener("visibilitychange", () => { if (document.hidden && (busy || playing) && !paused) setPause(true); });
    $("#btnSim").onclick = () => simulateVisible(10);
    $("#btnMenu").onclick = () => ($("#menu").classList.contains("open") ? closeDrawers() : openMenu());
    $("#btnHome").onclick = () => M.home();
    let mouseT;
    document.addEventListener("mousemove", () => { document.body.classList.add("mouse"); clearTimeout(mouseT); mouseT = setTimeout(() => document.body.classList.remove("mouse"), 2500); });
    $("#fav").onclick = () => { const f = G.settings.fav; if (!f) return; if (G.ownedBy(f).length) M.focusOwner(f, 900); openEntity(f); };
    document.querySelectorAll("#speed button").forEach((b) => (b.onclick = () => { G.settings.speed = +b.dataset.s; G.saveSettings(); updatePill(); }));
    $("#boardTabs").addEventListener("click", (e) => { const m = e.target.dataset.m; if (!m) return; boardMetric = m; document.querySelectorAll("#boardTabs button").forEach((b) => b.classList.toggle("on", b.dataset.m === m)); updateBoard(); });
    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) closeDrawers();
      const row = e.target.closest(".row[data-o]");
      if (row) { const o = row.dataset.o; if (modalOpen) closeModal(); M.focusOwner(o, 900); openEntity(o); }
    });
    $("#modalWrap").addEventListener("click", (e) => { if (e.target.id === "modalWrap") closeModal(); });
    document.addEventListener("keydown", (e) => {
      if (e.target.matches && e.target.matches("input,select,textarea")) return;
      if (newsNext && e.key === "Enter") { e.preventDefault(); newsNext(); return; }
      if (e.key === "p" || e.key === "P" || e.code === "Pause") { e.preventDefault(); togglePause(); return; }
      if (e.code === "Space" && paused) { e.preventDefault(); setPause(false); return; }
      if (e.code === "Space") {
        e.preventDefault();
        if (!$("#start").classList.contains("hidden")) { const b = $("#sCont") || $("#sNew"); if (b) b.click(); }
        else if (busy) hurry = true;
        else if (modalOpen) ($("#mNext") ? $("#mNext").click() : closeModal());
        else startRound();
      }
      else if (e.key === "h" || e.key === "H") M.home();
      else if (e.key === "f" || e.key === "F") M.toggleFps();
      else if (e.key === "v" || e.key === "V") { const vs = ["flags", "ideo", "dip"]; setView(vs[(vs.indexOf(G.settings.view) + 1) % 3]); }
      else if ((e.key === "s" || e.key === "S") && !busy && !modalOpen) openHistory();
      else if (e.key === "m" || e.key === "M") $("#btnMenu").click();
      else if (e.key === "Escape") { if (simRunning) simStop = true; closeDrawers(); if (modalOpen && !$("#mNext")) closeModal(); }
      else if ("12345".includes(e.key)) { G.settings.speed = [0.5, 1, 2, 4, 8][+e.key - 1]; G.saveSettings(); updatePill(); }
    });
    window.GD.debug = { runFight, startRound, simulate, openEntity, showStart, openHistory, setView, togglePause, requestExit, isPaused: () => paused };
    showStart();
  }
  init();
})();
