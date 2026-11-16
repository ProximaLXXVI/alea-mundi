// Vista globo (Andrea 17/11): la Terra come una sfera nello spazio, stile semplice. Bandiere sugli imperi, gira da sola quando
// nessuno la tocca, si trascina e si avvicina con rotella o due dita; durante le battaglie si gira verso il fronte.
// Avvicinandosi compaiono i simboli (web/js/simboli.js). Si accende con il pulsante 🌍 o il tasto G; la mappa piatta resta sotto.
(function () {
  "use strict";
  const GD = window.GD, G = GD.game, M = GD.map, CEN = window.GD_CENTRI || {};
  const KEY = "alea.globo";
  let on = false, cv = null, X = null, w = 0, h = 0, dpr = 1;
  let rot = [-12, -28, 0], zoom = 1, R0 = 300, raf = 0, lastTouch = 0, anim = null;
  let feats = null, emp = { key: "", list: [] }, stars = null;
  let onClick = null, onHover = null;
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // territori come geometrie (una volta sola), uniti per impero quando cambia la partita
  function geo() {
    if (feats) return;
    const topo = window.GEO_DATA.topology;
    feats = {};
    for (const f of topojson.feature(topo, topo.objects.countries).features) feats[f.id] = f;
  }
  function imperi() {
    const st = G.state, key = st.round + "|" + st.total + "|" + (st.fight || 0) + "|" + Object.keys(st.owner).length;
    if (emp.key === key) return emp.list;
    const topo = window.GEO_DATA.topology, per = {};
    const gs = topo.objects.countries.geometries;
    for (const g of gs) { const o = st.owner[g.id]; if (o != null) (per[o] = per[o] || []).push(g); }
    const list = [];
    for (const o in per) list.push({ o, geo: per[o].length === 1 ? topojson.feature(topo, per[o][0]) : topojson.merge(topo, per[o]), n: per[o].length });
    emp = { key, list };
    return list;
  }
  function proiezione() {
    return d3.geoOrthographic().translate([w / 2, h / 2 + 10]).scale(R0 * zoom).rotate(rot).clipAngle(90).precision(0.6);
  }
  // [lon, lat] → schermo, null se dall'altra parte del globo
  function punto(proj, ll) {
    if (!ll) return null;
    const c = proj.invert([w / 2, h / 2 + 10]);
    if (c && d3.geoDistance(ll, c) > Math.PI / 2 - 0.02) return null;
    return proj(ll);
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    R0 = Math.min(w, h) * 0.38;
    stars = null;
    render();
  }
  function cielo() {
    // stelle disegnate una volta su una tela a parte
    const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height;
    const x = c.getContext("2d"), n = Math.round((w * h) / 2600);
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const g = x.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.75);
    g.addColorStop(0, "#14205a"); g.addColorStop(1, "#060a24");
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < n; i++) { x.globalAlpha = 0.25 + rnd() * 0.6; x.fillStyle = "#fff"; x.beginPath(); x.arc(rnd() * c.width, rnd() * c.height, (rnd() * 1.1 + 0.3) * dpr, 0, Math.PI * 2); x.fill(); }
    x.globalAlpha = 1;
    return c;
  }

  function render() { if (on && !raf) raf = requestAnimationFrame(disegna); }
  function disegna(now) {
    raf = 0;
    if (!on || !G.state) return;
    geo();
    const fermo = now - lastTouch > 160; // bandiere vere solo a globo fermo, a tinta unita mentre gira (fluido anche sul telefono)
    // rotazione automatica lenta quando nessuno tocca e non c'è una battaglia da seguire
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / anim.dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      rot = [anim.r0[0] + (anim.r1[0] - anim.r0[0]) * e, anim.r0[1] + (anim.r1[1] - anim.r0[1]) * e, 0];
      zoom = anim.z0 + (anim.z1 - anim.z0) * e;
      if (t >= 1) anim = null;
    } else if (!reduce && now - lastTouch > 4000 && zoom < 1.6) rot[0] += 0.04;
    const proj = proiezione(), path = d3.geoPath(proj, X), R = R0 * zoom;
    X.setTransform(1, 0, 0, 1, 0, 0);
    if (!stars) stars = cielo();
    X.drawImage(stars, 0, 0);
    X.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = w / 2, cy = h / 2 + 10;
    // alone azzurro e oceano con un po' di luce
    const halo = X.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.22);
    halo.addColorStop(0, "rgba(80,170,255,0.55)"); halo.addColorStop(1, "rgba(80,170,255,0)");
    X.fillStyle = halo; X.beginPath(); X.arc(cx, cy, R * 1.22, 0, Math.PI * 2); X.fill();
    const sea = X.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
    sea.addColorStop(0, "#2f8fe0"); sea.addColorStop(1, "#0b3f8a");
    X.fillStyle = sea; X.beginPath(); X.arc(cx, cy, R, 0, Math.PI * 2); X.fill();
    // reticolo leggero
    X.beginPath(); path(d3.geoGraticule10()); X.strokeStyle = "rgba(255,255,255,0.06)"; X.lineWidth = 0.6; X.stroke();
    // imperi: bandiera stesa sul riquadro dell'impero (come sulla mappa piatta), tagliata sulla forma
    const fw = M.fightOwners ? M.fightOwners() : null;
    for (const e of imperi()) {
      const src = G.flagSrc(e.o), fe = M.flagEntry(src);
      X.beginPath(); path(e.geo);
      const b = path.bounds(e.geo);
      if (!isFinite(b[0][0]) || b[1][0] - b[0][0] < 0.5) continue;
      if (fermo && fe.ready && b[1][0] - b[0][0] > 6) {
        X.save(); X.clip();
        X.drawImage(fe.lods[256] || fe.img, b[0][0], b[0][1], b[1][0] - b[0][0], b[1][1] - b[0][1]);
        X.restore();
      } else { X.fillStyle = fe.dom || fe.avg || "#6a8a5a"; X.fill(); }
      X.beginPath(); path(e.geo);
      const inF = fw && (e.o === fw[0] || e.o === fw[1]);
      X.strokeStyle = inF ? (e.o === fw[0] ? "#ff9466" : "#62d9e0") : "rgba(10,20,30,0.75)";
      X.lineWidth = inF ? 2.4 : 0.7; X.lineJoin = "round"; X.stroke();
    }
    // ombra sul lato in ombra: la sfera sembra tonda
    const sh = X.createRadialGradient(cx - R * 0.4, cy - R * 0.4, R * 0.2, cx, cy, R * 1.02);
    sh.addColorStop(0, "rgba(255,255,255,0.10)"); sh.addColorStop(0.65, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,30,0.45)");
    X.fillStyle = sh; X.beginPath(); X.arc(cx, cy, R, 0, Math.PI * 2); X.fill();
    // simboli (monumenti da vicino, trincee, stretti chiusi, Mondiali): stesse regole della mappa piatta
    if (window.GD_SIMBOLI) window.GD_SIMBOLI.draw(X, 1, now, !!fw, (ll) => punto(proj, ll), Math.max(1, zoom * 1.4));
    const vivo = anim || (!reduce && now - lastTouch > 4000 && zoom < 1.6) || !fermo;
    if (vivo) render();
    else if (!fermo) setTimeout(render, 170);
  }

  // ---------- comandi: trascina per girare, rotella o due dita per avvicinarsi ----------
  function comandi() {
    let drag = null;
    const pts = new Map();
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, r: rot.slice(), z: zoom, d: null, moved: 0 }; anim = null; lastTouch = performance.now(); });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) { hover(e); return; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      lastTouch = performance.now();
      if (pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (!drag.d) drag.d = d / zoom;
        zoom = Math.max(0.7, Math.min(12, d / drag.d));
      } else {
        const k = 0.25 / zoom, dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
        rot = [drag.r[0] + dx * k, Math.max(-85, Math.min(85, drag.r[1] - dy * k)), 0];
      }
      render();
    });
    const fine = (e) => {
      pts.delete(e.pointerId);
      if (drag && drag.moved < 5 && pts.size === 0 && onClick) onClick(trova(e.clientX, e.clientY), e);
      if (!pts.size) drag = null;
      lastTouch = performance.now(); render();
    };
    cv.addEventListener("pointerup", fine);
    cv.addEventListener("pointercancel", fine);
    cv.addEventListener("pointerleave", () => onHover && onHover(null));
    cv.addEventListener("wheel", (e) => { e.preventDefault(); anim = null; zoom = Math.max(0.7, Math.min(12, zoom * Math.exp(-e.deltaY * 0.0015))); lastTouch = performance.now(); render(); }, { passive: false });
  }
  // territorio sotto il puntatore
  function trova(x, y) {
    const ll = proiezione().invert([x, y]);
    if (!ll || d3.geoDistance(ll, proiezione().invert([w / 2, h / 2 + 10])) > Math.PI / 2) return null;
    for (const id in feats) if (G.state.owner[id] != null && d3.geoContains(feats[id], ll)) return id;
    return null;
  }
  let hv = 0;
  function hover(e) {
    if (hv || !onHover) return;
    hv = requestAnimationFrame(() => { hv = 0; onHover(trova(e.clientX, e.clientY), e); });
  }

  // gira il globo verso dei territori (battaglie, notizie, scheda dell'impero)
  function verso(ids, dur = 900, z) {
    const pts = (ids || []).map((id) => CEN[id]).filter(Boolean);
    if (!pts.length) return;
    const c = d3.geoCentroid({ type: "MultiPoint", coordinates: pts });
    let spread = 0;
    for (const p of pts) spread = Math.max(spread, d3.geoDistance(p, c));
    const z1 = z || Math.max(1, Math.min(4, 0.9 / Math.max(0.2, spread * 1.6)));
    const r1 = [-c[0], -c[1], 0];
    // giro più corto in longitudine
    let d0 = r1[0] - rot[0]; d0 = ((d0 + 540) % 360) - 180; r1[0] = rot[0] + d0;
    anim = { t0: performance.now(), dur: reduce ? 1 : dur, r0: rot.slice(), r1, z0: zoom, z1 };
    lastTouch = performance.now();
    render();
  }

  function set(v) {
    on = !!v;
    try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* niente */ }
    if (cv) cv.style.display = on ? "block" : "none";
    const b = document.getElementById("bGlobe");
    if (b) { b.setAttribute("aria-pressed", String(on)); b.classList.toggle("on", on); }
    if (on) { resize(); render(); }
  }

  // aggancio alla mappa: stessi clic e passaggi del mouse della mappa piatta, e il globo segue le inquadrature
  const init0 = M.init;
  M.init = function (canvas, click, hov) {
    onClick = click; onHover = hov;
    init0.call(M, canvas, click, hov);
    cv = document.createElement("canvas");
    cv.id = "globo";
    cv.setAttribute("aria-label", "Globo con gli imperi");
    cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:none;touch-action:none;cursor:grab";
    canvas.after(cv);
    X = cv.getContext("2d");
    comandi();
    let rs;
    window.addEventListener("resize", () => { clearTimeout(rs); rs = setTimeout(() => on && resize(), 120); });
    let v = false;
    try { v = localStorage.getItem(KEY) === "1"; } catch (e) { /* niente */ }
    set(v);
  };
  const focus0 = M.focus, render0 = M.render, home0 = M.home;
  M.focus = function (ids, dur, opts) { if (on) verso(ids, dur || 900); return focus0.call(M, ids, dur, opts); };
  M.home = function (dur) { if (on) { anim = { t0: performance.now(), dur: dur || 900, r0: rot.slice(), r1: [rot[0], -20, 0], z0: zoom, z1: 1 }; render(); } return home0.call(M, dur); };
  M.render = function () { render0.call(M); if (on) render(); };

  // pulsante 🌍 accanto alle tratte e tasto G
  function pulsante() {
    const r = document.getElementById("bRoutes");
    if (!r || document.getElementById("bGlobe")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "bGlobe"; b.className = "mono"; b.textContent = "🌍";
    let en = false;
    try { en = (localStorage.getItem("alea.lang") || (/^it\b/i.test(navigator.language || "") ? "it" : "en")) === "en"; } catch (e) { /* niente */ }
    b.title = en ? "Globe (G)" : "Globo (G)"; b.setAttribute("aria-label", en ? "Globe view" : "Vista globo"); b.setAttribute("aria-pressed", String(on));
    b.onclick = () => set(!on);
    r.after(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pulsante); else pulsante();
  window.addEventListener("keydown", (e) => {
    if ((e.key === "g" || e.key === "G") && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) set(!on);
  });

  window.GD_GLOBO = { set, get on() { return on; }, verso };
})();
