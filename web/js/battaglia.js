// Effetti delle battaglie sul globo (Andrea 17/11: "le animazioni durante le battaglie, la sensazione del casino"):
// lampi d'artiglieria dal territorio che attacca a quello che difende, crateri di luce, fumo nel vento, un'armata di
// carri armati e caccia che avanza (in mare, tra territori senza confine di terra: navi da guerra con la scia) (e ripiega se respinta), fuoco sui territori conquistati, esplosione e tremolio quando cade un impero.
//
// Leggero per ogni PC (Andrea: "accessibile a tutti"): particelle in un vettore a dimensione fissa, immagini sfumate
// disegnate una volta e poi solo copiate (niente shadowBlur), si disegna solo quello che è sul lato visibile del globo.
// La qualità si regola da sola: se i fotogrammi rallentano si dimezzano le particelle, se c'è margine si risale.
// Chi ha chiesto meno animazioni sul dispositivo vede solo il fronte che pulsa.
// Missili (Andrea 22/11: "molto più veri missili e le varie animazioni annesse"): razzi veri (corpo, ogiva, fiamma
// dell'ugello) su traiettoria balistica con scia di fumo che si allarga e svanisce; impatto con lampo, onda d'urto,
// detriti, fuoco e fumo; intercettazione in volo con il razzo della contraerea; testata nucleare che vola e poi il fungo.
// API: GD_FX.inizio(a, d) · GD_FX.perdita("a" | "d") · GD_FX.esito({ taken, vinto, elim, a, d }) · GD_FX.stop() · GD_FX.draw(X, P, now, R) · GD_FX.attivo()
//      GD_FX.lancio(da, a, "missile" | "nucleare", colpito) · GD_FX.nucleare(id)
(function () {
  "use strict";
  const CEN = window.GD_CENTRI || {};
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

  // ---- qualità automatica: 2 alta, 1 media, 0 bassa ----
  let Q = (navigator.hardwareConcurrency || 4) <= 2 ? 0 : 1, lento = 0, svelto = 0;
  const MAXP = [50, 90, 140];
  const RITMO = [2400, 2100, 1850]; // Andrea 04/12: meno colpi ma più visibili (prima 1550, 1350, 1150) // millisecondi tra un colpo e l'altro (Andrea 18/11: "troppi missili, diventa un mappazzone")

  // ---- immagini sfumate (una volta sola) ----
  function bolla(r, stops) {
    const c = document.createElement("canvas"); c.width = c.height = r * 2;
    const x = c.getContext("2d"), g = x.createRadialGradient(r, r, 0, r, r, r);
    for (const [o, col] of stops) g.addColorStop(o, col);
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return c;
  }
  function voluta(chiara) {
    const tela = document.createElement("canvas");
    tela.width = tela.height = 120;
    const c = tela.getContext("2d");
    for (let i = 0; i < 16; i++) {
      const angolo = i * 2.39996, d = (i % 6) * 5.2, r = 17 + (i % 4) * 3;
      const x = 60 + Math.cos(angolo) * d, y = 60 + Math.sin(angolo) * d;
      const g = c.createRadialGradient(x - r * .19, y - r * .22, r * .04, x, y, r);
      g.addColorStop(0, chiara ? "rgba(227,198,168,.62)" : "rgba(159,133,117,.66)");
      g.addColorStop(.63, chiara ? "rgba(174,151,134,.43)" : "rgba(75,65,68,.53)");
      g.addColorStop(1, "transparent");
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return tela;
  }

  let IMG = null;
  function immagini() {
    if (IMG) return IMG;
    IMG = {
      lampo: bolla(32, [[0, "rgba(255,255,230,1)"], [0.25, "rgba(255,210,120,0.9)"], [0.6, "rgba(255,110,40,0.35)"], [1, "rgba(255,80,20,0)"]]),
      fuoco: bolla(24, [[0, "rgba(255,240,170,1)"], [0.35, "rgba(255,150,40,0.85)"], [0.75, "rgba(220,60,20,0.35)"], [1, "rgba(160,30,10,0)"]]),
      fumo: bolla(32, [[0, "rgba(70,70,78,0.55)"], [0.6, "rgba(60,60,66,0.28)"], [1, "rgba(50,50,56,0)"]]),
      fumoChiaro: bolla(32, [[0, "rgba(190,185,175,0.45)"], [0.6, "rgba(160,155,150,0.2)"], [1, "rgba(140,140,140,0)"]]),
      nubeOmbra: voluta(false), nubeLuce: voluta(true),
      fiamma: bolla(16, [[0, "rgba(255,255,240,1)"], [0.3, "rgba(255,220,120,0.95)"], [0.65, "rgba(255,120,30,0.45)"], [1, "rgba(255,60,10,0)"]]),
      razzo: razzo(),
      scafoA: scafo("#5d6a3c", "#2f371d", "#8b9662", ROSSO), torrettaA: torretta("#65723f", "#2f371d", "#95a06a", ROSSO),
      scafoD: scafo("#9a8b66", "#584d36", "#c9b98f", BLU), torrettaD: torretta("#a39470", "#584d36", "#d3c49b", BLU),
      blindatoA: blindato("#64713f", "#2f371d", "#929d68", ROSSO), blindatoD: blindato("#a59672", "#584d36", "#d0c197", BLU),
      fanteriaA: fanteria("#6b7547", "#3a4126", "#9aa476", ROSSO), fanteriaD: fanteria("#a8976f", "#5e5239", "#d6c79d", BLU),
      soldatoA0: soldato("#6b7547", "#3a4126", "#9aa476", ROSSO, 0), soldatoA1: soldato("#6b7547", "#3a4126", "#9aa476", ROSSO, 1),
      soldatoD0: soldato("#a8976f", "#5e5239", "#d6c79d", BLU, 0), soldatoD1: soldato("#a8976f", "#5e5239", "#d6c79d", BLU, 1),
      caduto: soldato("#3b3a33", "#1f1e1a", "#4c4a42", "#3b3a33", 0),
      jetA: jet(false, "#4f5a3a", "#9aa57c", ROSSO), jetD: jet(false, "#7d735c", "#d5cbab", BLU), jetOmbra: jet(true),
      relitto: scafo("#2b2924", "#111010", "#3b3832", "#2b2924"), relittoT: torretta("#33302a", "#111010", "#45413a", "#33302a"),
      naveA: nave("#5b6672", "#2c333b", "#8d98a4", ROSSO), naveD: nave("#8c949c", "#4a5158", "#c3c9cf", BLU),
      torrettaNaveA: cannoneNave("#6a7581", "#2c333b", "#9aa5b1"), torrettaNaveD: cannoneNave("#a3a9af", "#4a5158", "#d2d7dc"),
      relittoNave: nave("#2b2924", "#111010", "#3b3832", "#2b2924"), relittoNaveT: cannoneNave("#33302a", "#111010", "#45413a"),
      scia: bolla(24, [[0, "rgba(240,248,255,0.85)"], [0.5, "rgba(210,230,245,0.4)"], [1, "rgba(200,225,245,0)"]]),
    };
    return IMG;
  }
  // razzo visto di lato, muso a destra (unità 24×6, disegnato a 4x): corpo metallico cilindrico, ogiva rossa, alette, ugello
  function razzo() {
    const c = document.createElement("canvas"); c.width = 96; c.height = 24;
    const x = c.getContext("2d"); x.scale(4, 4);
    const g = x.createLinearGradient(0, 1.8, 0, 4.2); g.addColorStop(0, "#8d96a1"); g.addColorStop(0.35, "#ffffff"); g.addColorStop(0.7, "#cfd5dc"); g.addColorStop(1, "#5d6570");
    x.fillStyle = g; x.fillRect(3, 1.8, 15, 2.4);
    x.fillStyle = "rgba(40,45,55,0.35)"; x.fillRect(9, 1.8, 0.3, 2.4); x.fillRect(14, 1.8, 0.3, 2.4);
    const o = x.createLinearGradient(0, 1.8, 0, 4.2); o.addColorStop(0, "#8a2a22"); o.addColorStop(0.35, "#e0574a"); o.addColorStop(1, "#6e1f19");
    x.fillStyle = o; x.beginPath(); x.moveTo(18, 1.8); x.quadraticCurveTo(23.6, 2.3, 23.8, 3); x.quadraticCurveTo(23.6, 3.7, 18, 4.2); x.closePath(); x.fill();
    x.fillStyle = "#3a414c"; x.beginPath(); x.moveTo(3, 1.8); x.lineTo(0.8, 0.2); x.lineTo(2.2, 0.2); x.lineTo(6, 1.8); x.closePath(); x.moveTo(3, 4.2); x.lineTo(0.8, 5.8); x.lineTo(2.2, 5.8); x.lineTo(6, 4.2); x.closePath(); x.fill();
    x.fillStyle = "#1f242b"; x.fillRect(2.2, 2.1, 0.9, 1.8);
    return c;
  }

  // ---- mezzi (Andrea 06/12: "migliorare i modelli di carri armati, jet, navi e truppe"): visti dall'alto, muso a destra,
  // disegnati una volta sola a 8 pixel per unità (nitidi anche grandi). Ogni mezzo porta il colore del suo lato come i
  // contorni sul globo: striscia rossa chi attacca, blu chi difende. Mimetica: verde oliva chi attacca, sabbia chi difende.
  const ROSSO = "#e8432e", BLU = "#3f86ff", S8 = 8;
  function tela(w, h) { const c = document.createElement("canvas"); c.width = w * S8; c.height = h * S8; const x = c.getContext("2d"); x.scale(S8, S8); return [c, x]; }
  function liscio(x, y0, y1, scuro, col, luce) {
    const g = x.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, scuro); g.addColorStop(0.22, luce); g.addColorStop(0.55, col); g.addColorStop(1, scuro);
    return g;
  }
  const bordo = (x, w = 0.16) => { x.strokeStyle = "rgba(0,0,0,0.55)"; x.lineWidth = w; x.stroke(); };
  // carro armato (unità 16×10, perno della torretta al centro): cingoli con le maglie, parafanghi, scafo smussato,
  // griglie del motore dietro, fari davanti, striscia del lato
  function scafo(col, scuro, luce, seg) {
    const [c, x] = tela(16, 10);
    for (const y of [0.35, 7.25]) {
      x.fillStyle = "#1c1d19"; x.beginPath(); x.roundRect(0.3, y, 15.4, 2.4, 0.9); x.fill();
      x.fillStyle = "rgba(255,255,255,0.13)"; for (let i = 0.9; i < 15.2; i += 0.75) x.fillRect(i, y + 0.15, 0.28, 2.1);
    }
    x.fillStyle = scuro; x.fillRect(0.9, 1.9, 14.4, 0.6); x.fillRect(0.9, 7.5, 14.4, 0.6); // parafanghi
    x.fillStyle = liscio(x, 2.2, 7.8, scuro, col, luce);
    x.beginPath(); x.moveTo(1.0, 2.3); x.lineTo(13.6, 2.3); x.lineTo(15.5, 3.6); x.lineTo(15.5, 6.4); x.lineTo(13.6, 7.7); x.lineTo(1.0, 7.7); x.closePath(); x.fill(); bordo(x);
    x.fillStyle = "rgba(255,255,255,0.18)"; x.beginPath(); x.moveTo(13.6, 2.3); x.lineTo(15.5, 3.6); x.lineTo(15.5, 6.4); x.lineTo(13.6, 7.7); x.closePath(); x.fill(); // piastra frontale
    x.fillStyle = "rgba(0,0,0,0.38)"; for (let i = 0; i < 3; i++) x.fillRect(1.4 + i * 0.62, 3.0, 0.3, 4.0); // griglie
    x.fillStyle = "#fff3c4"; x.fillRect(15.0, 2.9, 0.4, 0.5); x.fillRect(15.0, 6.6, 0.4, 0.5); // fari
    x.fillStyle = seg; x.fillRect(3.25, 2.3, 0.75, 5.4); x.fillStyle = "rgba(255,255,255,0.55)"; x.fillRect(3.25, 2.3, 0.14, 5.4);
    return c;
  }
  function torretta(col, scuro, luce, seg) {
    const [c, x] = tela(16, 10);
    x.fillStyle = scuro; x.fillRect(9.6, 4.62, 5.6, 0.76); // cannone
    x.fillStyle = "#2b2c26"; x.fillRect(12.2, 4.48, 0.9, 1.04); x.fillRect(15.0, 4.38, 0.95, 1.24); // evacuatore e freno di bocca
    x.fillStyle = liscio(x, 2.6, 7.4, scuro, col, luce);
    x.beginPath(); x.moveTo(4.0, 5); x.lineTo(4.7, 3.0); x.lineTo(8.7, 2.6); x.lineTo(10.9, 3.9); x.lineTo(10.9, 6.1); x.lineTo(8.7, 7.4); x.lineTo(4.7, 7.0); x.closePath(); x.fill(); bordo(x);
    x.fillStyle = "rgba(0,0,0,0.5)"; x.beginPath(); x.arc(6.6, 4.0, 0.78, 0, TAU); x.fill();
    x.strokeStyle = luce; x.lineWidth = 0.18; x.stroke();
    x.fillStyle = "rgba(0,0,0,0.4)"; x.beginPath(); x.arc(6.5, 6.1, 0.5, 0, TAU); x.fill();
    x.fillStyle = "#1d1e1a"; x.fillRect(8.6, 3.2, 0.9, 0.5); // ottica
    x.fillStyle = seg; x.fillRect(4.45, 3.9, 0.75, 2.2);
    return c;
  }
  // blindato a otto ruote con la torretta piccola
  function blindato(col, scuro, luce, seg) {
    const [c, x] = tela(16, 10);
    x.fillStyle = "#1b1d1c";
    for (const y of [1.1, 7.0]) for (const ax of [2.2, 5.2, 8.6, 11.6]) { x.beginPath(); x.roundRect(ax, y, 2.0, 1.9, 0.6); x.fill(); }
    x.fillStyle = liscio(x, 2.2, 7.8, scuro, col, luce);
    x.beginPath(); x.moveTo(1.2, 2.4); x.lineTo(11.8, 2.2); x.lineTo(15.6, 4.1); x.lineTo(15.6, 5.9); x.lineTo(11.8, 7.8); x.lineTo(1.2, 7.6); x.closePath(); x.fill(); bordo(x);
    x.fillStyle = "rgba(0,0,0,0.3)"; x.fillRect(1.8, 3.2, 2.6, 3.6);
    x.fillStyle = seg; x.fillRect(4.8, 2.3, 0.9, 5.4);
    x.fillStyle = scuro; x.fillRect(9.2, 4.65, 4.6, 0.7);
    x.fillStyle = liscio(x, 3.5, 6.5, scuro, col, luce); x.beginPath(); x.arc(8.6, 5, 1.6, 0, TAU); x.fill(); bordo(x, 0.12);
    x.fillStyle = "rgba(0,0,0,0.45)"; x.beginPath(); x.arc(8.2, 4.6, 0.45, 0, TAU); x.fill();
    return c;
  }
  // squadra di fanteria: cinque soldati a cuneo con elmetto, zaino e fucile; fascia al braccio del colore del lato
  function fanteria(col, scuro, luce, seg) {
    const [c, x] = tela(16, 10);
    for (const [px, py] of [[12.0, 5], [8.8, 2.5], [8.8, 7.5], [5.4, 1.5], [5.4, 8.5]]) {
      x.fillStyle = "rgba(0,0,0,0.3)"; x.beginPath(); x.ellipse(px + 0.25, py + 0.3, 1.5, 1.2, 0, 0, TAU); x.fill();
      x.strokeStyle = "#141412"; x.lineWidth = 0.32; x.lineCap = "round"; x.beginPath(); x.moveTo(px + 0.2, py + 0.3); x.lineTo(px + 2.5, py + 0.3); x.stroke(); // fucile
      x.fillStyle = scuro; x.beginPath(); x.roundRect(px - 1.4, py - 0.72, 0.85, 1.44, 0.25); x.fill(); // zaino
      x.strokeStyle = scuro; x.lineWidth = 0.42; x.beginPath(); x.moveTo(px - 0.05, py - 1.05); x.lineTo(px + 1.0, py + 0.15); x.moveTo(px - 0.05, py + 1.05); x.lineTo(px + 0.85, py + 0.35); x.stroke(); // braccia
      x.fillStyle = col; x.beginPath(); x.ellipse(px - 0.15, py, 0.72, 1.32, 0, 0, TAU); x.fill(); bordo(x, 0.12); // spalle
      x.fillStyle = seg; x.fillRect(px - 0.45, py - 1.38, 0.6, 0.38); // fascia al braccio
      const g = x.createRadialGradient(px - 0.12, py - 0.2, 0.05, px, py, 0.7); g.addColorStop(0, luce); g.addColorStop(1, scuro);
      x.fillStyle = g; x.beginPath(); x.arc(px, py, 0.64, 0, TAU); x.fill(); bordo(x, 0.1); // elmetto
    }
    return c;
  }
  // soldato singolo visto dall'alto (Andrea 06/12: "ogni militare un'entità singola"): elmetto, spalle, zaino, fucile e
  // fascia al braccio del colore del lato; p = passo della camminata (0 o 1: i piedi si alternano)
  function soldato(col, scuro, luce, seg, p) {
    const [c, x] = tela(5, 4), px = 2.1, py = 2, f = p ? 0.42 : -0.42;
    x.fillStyle = "rgba(0,0,0,0.3)"; x.beginPath(); x.ellipse(px + 0.25, py + 0.3, 1.45, 1.15, 0, 0, TAU); x.fill();
    x.fillStyle = "#1d1c19"; x.beginPath(); x.ellipse(px + f, py - 0.42, 0.42, 0.24, 0, 0, TAU); x.ellipse(px - f, py + 0.42, 0.42, 0.24, 0, 0, TAU); x.fill(); // scarponi
    x.strokeStyle = "#141412"; x.lineWidth = 0.3; x.lineCap = "round"; x.beginPath(); x.moveTo(px + 0.2, py + 0.3); x.lineTo(px + 2.4, py + 0.25); x.stroke(); // fucile
    x.fillStyle = scuro; x.beginPath(); x.roundRect(px - 1.35, py - 0.7, 0.85, 1.4, 0.25); x.fill(); // zaino
    x.strokeStyle = scuro; x.lineWidth = 0.4; x.beginPath(); x.moveTo(px - 0.05, py - 1.0); x.lineTo(px + 1.0, py + 0.15); x.moveTo(px - 0.05, py + 1.0); x.lineTo(px + 0.85, py + 0.35); x.stroke(); // braccia
    x.fillStyle = col; x.beginPath(); x.ellipse(px - 0.15, py, 0.7, 1.28, 0, 0, TAU); x.fill(); bordo(x, 0.12); // spalle
    x.fillStyle = seg; x.fillRect(px - 0.45, py - 1.34, 0.6, 0.36); // fascia al braccio
    const g = x.createRadialGradient(px - 0.12, py - 0.2, 0.05, px, py, 0.68); g.addColorStop(0, luce); g.addColorStop(1, scuro);
    x.fillStyle = g; x.beginPath(); x.arc(px, py, 0.62, 0, TAU); x.fill(); bordo(x, 0.1); // elmetto
    return c;
  }
  // nave da guerra (cacciatorpediniere): scafo affusolato con la prua a punta, ponte, sovrastruttura, fumaiolo, radar,
  // ponte di volo a poppa; bandiera di poppa del colore del lato
  function nave(col, scuro, luce, seg) {
    const [c, x] = tela(16, 10);
    x.fillStyle = liscio(x, 2.7, 7.3, scuro, col, luce);
    x.beginPath(); x.moveTo(0.4, 3.2); x.lineTo(10.4, 2.7); x.quadraticCurveTo(14.8, 3.3, 15.9, 5); x.quadraticCurveTo(14.8, 6.7, 10.4, 7.3); x.lineTo(0.4, 6.8); x.closePath(); x.fill(); bordo(x);
    x.fillStyle = "rgba(255,255,255,0.12)"; x.beginPath(); x.moveTo(10.4, 3.3); x.quadraticCurveTo(14, 3.8, 15, 5); x.quadraticCurveTo(14, 6.2, 10.4, 6.7); x.closePath(); x.fill();
    x.fillStyle = "#3b4047"; x.fillRect(0.8, 3.6, 2.8, 2.8); x.strokeStyle = "rgba(255,255,255,0.7)"; x.lineWidth = 0.15; x.beginPath(); x.arc(2.2, 5, 0.9, 0, TAU); x.stroke(); // ponte di volo
    x.fillStyle = liscio(x, 3.6, 6.4, scuro, luce, "#e6e9ec"); x.beginPath(); x.roundRect(4.2, 3.6, 4.8, 2.8, 0.4); x.fill(); bordo(x, 0.12); // sovrastruttura
    x.fillStyle = "#2a2f35"; x.beginPath(); x.ellipse(5.3, 5, 0.75, 0.55, 0, 0, TAU); x.fill(); // fumaiolo
    x.strokeStyle = "#20252b"; x.lineWidth = 0.22; x.beginPath(); x.moveTo(7.6, 3.8); x.lineTo(7.6, 6.2); x.moveTo(6.9, 5); x.lineTo(8.3, 5); x.stroke(); // radar
    x.fillStyle = "rgba(0,0,0,0.35)"; x.fillRect(9.4, 4.3, 0.9, 1.4); // lanciamissili
    x.fillStyle = seg; x.fillRect(0.4, 3.25, 0.55, 3.5);
    return c;
  }
  function cannoneNave(col, scuro, luce) {
    const [c, x] = tela(16, 10);
    x.fillStyle = scuro; x.fillRect(8.5, 4.68, 4.0, 0.64);
    x.fillStyle = liscio(x, 3.6, 6.4, scuro, luce, col); x.beginPath(); x.moveTo(6.8, 4); x.lineTo(8.8, 3.8); x.lineTo(9.4, 5); x.lineTo(8.8, 6.2); x.lineTo(6.8, 6); x.closePath(); x.fill(); bordo(x, 0.12);
    return c;
  }
  // caccia (unità 20×16): ala a delta con i bordi d'attacco chiari, due derive, prese d'aria, abitacolo con riflesso,
  // estremità delle ali e derive del colore del lato; ombra = sagoma nera
  function jet(ombra, scuro = "#5d666f", chiaro = "#b5bdc5", seg = "#fff") {
    const [c, x] = tela(20, 16);
    const sagoma = () => { x.beginPath(); x.moveTo(19.6, 8); x.lineTo(16.2, 7.15); x.lineTo(12.4, 6.9); x.lineTo(7.2, 1.0); x.lineTo(5.2, 1.0); x.lineTo(6.6, 6.9); x.lineTo(3.4, 7.0); x.lineTo(1.5, 4.2); x.lineTo(0.4, 4.2); x.lineTo(1.1, 7.3); x.lineTo(1.1, 8.7); x.lineTo(0.4, 11.8); x.lineTo(1.5, 11.8); x.lineTo(3.4, 9.0); x.lineTo(6.6, 9.1); x.lineTo(5.2, 15.0); x.lineTo(7.2, 15.0); x.lineTo(12.4, 9.1); x.lineTo(16.2, 8.85); x.closePath(); };
    sagoma();
    if (ombra) { x.fillStyle = "#000"; x.fill(); return c; }
    const g = x.createLinearGradient(0, 1, 0, 15); g.addColorStop(0, scuro); g.addColorStop(0.45, chiaro); g.addColorStop(0.55, chiaro); g.addColorStop(1, scuro);
    x.fillStyle = g; x.fill(); bordo(x, 0.22);
    x.fillStyle = "rgba(255,255,255,0.35)"; x.beginPath(); x.moveTo(12.4, 6.9); x.lineTo(7.2, 1.0); x.lineTo(7.8, 1.0); x.lineTo(12.9, 6.9); x.closePath(); x.moveTo(12.4, 9.1); x.lineTo(7.2, 15.0); x.lineTo(7.8, 15.0); x.lineTo(12.9, 9.1); x.closePath(); x.fill();
    x.fillStyle = "rgba(0,0,0,0.3)"; x.fillRect(9.5, 6.6, 2.2, 0.5); x.fillRect(9.5, 8.9, 2.2, 0.5); // prese d'aria
    x.fillStyle = "#cfd8df"; x.fillRect(2.0, 7.75, 13.8, 0.5);
    x.fillStyle = seg; x.fillRect(5.2, 1.0, 2.0, 0.9); x.fillRect(5.2, 14.1, 2.0, 0.9); x.fillRect(0.4, 4.2, 1.1, 0.8); x.fillRect(0.4, 11.0, 1.1, 0.8);
    const v = x.createLinearGradient(13.5, 7.2, 15.5, 8.8); v.addColorStop(0, "#0f2638"); v.addColorStop(0.5, "#4f87ad"); v.addColorStop(1, "#0f2638");
    x.fillStyle = v; x.beginPath(); x.ellipse(14.6, 8, 1.9, 0.72, 0, 0, TAU); x.fill();
    x.fillStyle = "rgba(255,255,255,0.7)"; x.fillRect(14.2, 7.62, 1.3, 0.2);
    return c;
  }
  // bandiera piantata dal vincitore: la stessa immagine già pronta delle bandiere sulla mappa (js/map.js, M.flagEntry)
  function bandieraImg(src) {
    const e = src && window.GD?.map?.flagEntry?.(src);
    return e?.ready && e.lods?.[256] ? { cv: e.lods[256], ar: e.ar || 1.5 } : null;
  }
  // ---- particelle: { k, ll, ox, oy, vx, vy, t0, vita, s, ... } ----
  let P = [], fronte = null, fuochi = [], fine = 0, scossa = null, prossimoColpo = 0, esitoT = 0;
  const llDi = (id) => CEN[id] || null;
  const deltaLon = (a, b) => (b - a + 540) % 360 - 180;
  const fronti = new Map(), coste = new Map(), mari = new Set(); // mari: coppie senza confine di terra (scontro navale)
  let geometrie;
  function campioniCosta(id, topo) {
    if (coste.has(id)) return coste.get(id);
    const punti = window.topojson.mesh(topo, topo.objects.countries, (a, b) => a === b && a.id === id).coordinates.flat();
    const passo = Math.max(1, Math.ceil(punti.length / 500));
    const campioni = punti.filter((_, i) => i % passo === 0);
    coste.set(id, campioni);
    return campioni;
  }
  function puntiConfine(a, d) {
    const topo = window.GEO_DATA?.topology, tj = window.topojson, d3 = window.d3;
    if (!topo || !tj || !d3) return [llDi(a), llDi(d)];
    const key = a < d ? a + "|" + d : d + "|" + a;
    if (!fronti.has(key)) {
      const [x, y] = key.split("|");
      geometrie ||= new Map(tj.feature(topo, topo.objects.countries).features.map((f) => [f.id, f]));
      const confini = tj.mesh(topo, topo.objects.countries, (p, q) =>
        (p.id === x && q.id === y) || (p.id === y && q.id === x)).coordinates;
      let punti = null;
      if (confini.length) mari.delete(key); else mari.add(key);
      if (confini.length) {
        const lunghezza = (coordinates) => d3.geoLength({ type: "LineString", coordinates });
        const linea = confini.reduce((b, l) => lunghezza(l) > lunghezza(b) ? l : b);
        const meta = lunghezza(linea) / 2;
        let percorsa = 0;
        for (let i = 1; i < linea.length; i++) {
          const p = linea[i - 1], q = linea[i], s = d3.geoDistance(p, q);
          if (!s || percorsa + s < meta) { percorsa += s; continue; }
          const c = d3.geoInterpolate(p, q)((meta - percorsa) / s);
          const fattore = Math.max(0.1, Math.cos(c[1] * Math.PI / 180));
          const dx = deltaLon(p[0], q[0]) * fattore, dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
          const dentro = (id) => {
            for (const distanza of [0.35, 0.18, 0.08, 0.03, 0.008]) for (const lato of [1, -1]) {
              const lon = c[0] - lato * distanza * dy / (len * fattore);
              const punto = [((lon + 540) % 360) - 180, c[1] + lato * distanza * dx / len];
              if (d3.geoContains(geometrie.get(id), punto)) return punto;
            }
            return c;
          };
          punti = [dentro(x), dentro(y)];
          break;
        }
      }
      if (!punti) {
        let distanza = Infinity;
        for (const p of campioniCosta(x, topo)) for (const q of campioniCosta(y, topo)) {
          const s = d3.geoDistance(p, q);
          if (s < distanza) { distanza = s; punti = [p, q]; }
        }
      }
      if (fronti.size >= 240) fronti.delete(fronti.keys().next().value);
      fronti.set(key, punti || [llDi(x), llDi(y)]);
    }
    const [p, q] = fronti.get(key);
    return a < d ? [p, q] : [q, p];
  }
  const vicino = (ll, r) => [ll[0] + rnd(-r, r), ll[1] + rnd(-r, r) * 0.7];
  function aggiungi(p) { if (P.length >= MAXP[Q]) P.shift(); P.push(p); }

  function colpo(now, daDifesa) {
    const f = fronte, r = f.r;
    const ampiezza = Math.max(0.45, r);
    const da = vicino(daDifesa ? f.d : f.a, ampiezza * 0.65);
    const a = vicino(daDifesa ? f.a : f.d, ampiezza);
    aggiungi({ k: "razzo", tipo: "art", da, a, gi: interp(da, a), t0: now, vita: rnd(1250, 1550), h: rnd(12, 20), dif: daDifesa, fine: 1 });
  }
  function impatto(ll, now, forza) {
    aggiungi({ k: "lampo", ll, t0: now, vita: 215, s: 13 * forza });
    aggiungi({ k: "onda", ll, t0: now + 40, vita: 520, r: 15 * forza });
    const n = Q === 0 ? 2 : Q === 1 ? 3 : 4;
    for (let i = 0; i < n * forza; i++) { const ang = rnd(0, TAU), v = rnd(20, 55) * forza; aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 40, t0: now, vita: rnd(350, 650) }); }
    for (let i = 0; i < 2; i++) aggiungi({
      k: "fumo", ll, ox: (i === 0 ? -3 : 4) * forza, oy: 0, t0: now + 110 + i * 130,
      vita: rnd(1100, 1650), s: rnd(6, 10) * forza, chiaro: i === 0,
    });
  }
  const interp = (a, b) => (window.d3 && d3.geoInterpolate ? d3.geoInterpolate(a, b) : (e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e]);
  const gradi = (a, b) => (window.d3 && d3.geoDistance ? (d3.geoDistance(a, b) * 180) / Math.PI : Math.hypot(a[0] - b[0], a[1] - b[1]));
  // impatto di un missile vero: lampo forte, onda d'urto, detriti, fuoco che resta un po', fumo nero che sale.
  // alt > 0: esplosione in volo (abbattuto), senza onda né fuoco a terra
  function impattoGrande(ll, now, alt) {
    aggiungi({ k: "lampo", ll, t0: now, vita: 420, s: 42, alt });
    if (alt) {
      for (let i = 0; i < 10; i++) { const ang = rnd(0, TAU), v = rnd(40, 110); aggiungi({ k: "scintilla", ll, alt, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 20, t0: now, vita: rnd(500, 900) }); }
      aggiungi({ k: "fumo", ll, alt, ox: 0, oy: 0, t0: now + 80, vita: 2600, s: 12, chiaro: true });
      return;
    }
    aggiungi({ k: "onda", ll, t0: now, vita: 900, r: 34 });
    for (let i = 0; i < 14; i++) { const ang = rnd(0, TAU), v = rnd(40, 120); aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 70, t0: now, vita: rnd(600, 1100) }); }
    for (let i = 0; i < 3; i++) aggiungi({ k: "fumo", ll: vicino(ll, 0.15), ox: rnd(-3, 3), oy: 0, t0: now + i * 160, vita: rnd(3600, 4800), s: rnd(14, 20), chiaro: false });
    fuochi.push({ ll, t0: now, vita: 4200 });
    if (!reduce) scossa = { t0: now, vita: 380 };
  }

  // ---- armata (Andrea 06/12): da 3 a 8 mezzi per lato secondo territori e forza del paese, da 1 a 3 jet per lato. Ogni
  // coppia di dadi persa fa saltare un mezzo di chi l'ha persa (FX.perdita, chiamata da web/js/zero.js mentre segna le
  // coppie). Al verdetto chi vince avanza, chi perde in parte brucia e in parte si ritira, e il vincitore pianta la bandiera.
  // Le posizioni sono in "passi" (la misura di un mezzo sullo schermo) lungo l'asse da chi attacca a chi difende: la
  // formazione resta leggibile a ogni ingrandimento del globo.
  let armata = null;
  const angVerso = (a, b, f) => { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return a + d * f; };
  const verso = (v, meta, passo) => (Math.abs(meta - v) <= passo ? meta : v + Math.sign(meta - v) * passo);
  function forzaDi(o) {
    const G = window.GD?.game;
    if (!G || o == null) return 1;
    let m = 1;
    try { m = G.multiplier(o, "a") || 1; } catch (e) { /* regole senza moltiplicatore */ }
    return (G.ownedBy(o).length || 1) * m;
  }
  const quanti = (s) => Math.max(3, Math.min(Q ? 8 : 5, Math.round(3 + 1.4 * Math.log2(Math.max(1, s)))));
  const quantiJet = (s) => (Q === 0 ? 1 : s >= 8 ? 3 : s >= 3 ? 2 : 1);
  // prima fila carri e blindati, dietro fanteria e blindati; in mare tutte navi su due file
  function schiera(lato, n, navale, now) {
    const nFr = Math.ceil(n / 2), out = [];
    for (let i = 0; i < n; i++) {
      const fila = i < nFr ? 0 : 1, nFila = fila ? n - nFr : nFr, pos = fila ? i - nFr : i;
      const tipo = navale ? "nave" : fila === 0 ? (pos % 3 === 1 ? "blindato" : "carro") : (pos % 2 ? "blindato" : "fanteria");
      out.push({ lato, tipo, fila, corsia: (pos - (nFila - 1) / 2) * (navale ? 1.9 : 1.55) + (fila ? 0.45 : 0) + rnd(-0.12, 0.12),
        entra: now + 1200 + i * 170 + (lato === "D" ? 120 : 0), x: null, ang: null, tor: null, prossimo: now + rnd(900, 2600),
        sosta: 0, lampo: 0, rinc: 0, fase: rnd(0, TAU), morto: 0, esploso: false, fuga: false, lim: rnd(0.55, 1) });
      // fanteria (Andrea 06/12): non più una squadra disegnata in blocco ma soldati sparsi, ognuno col suo passo
      if (tipo === "fanteria") out[i].soldati = Array.from({ length: Q ? 6 : 4 }, () => ({ dx: rnd(-1.0, 0.8), dy: rnd(-1.0, 1.0),
        x: null, y: null, vel: rnd(0.7, 1.35), sosta: 0, prossimo: now + rnd(1500, 4500), fase: rnd(0, TAU), ang: null, lampo: 0, morto: 0, ll: null }));
    }
    return out;
  }
  function creaArmata(a, d, now, vinceA, navale, oa, od, ida, idd) {
    const fa = forzaDi(oa), fd = forzaDi(od);
    const jets = [];
    for (let i = 0; i < quantiJet(fa); i++) jets.push({ daA: true, t0: now + 700 + i * 1100, dur: 0 });
    for (let i = 0; i < quantiJet(fd); i++) jets.push({ daA: false, t0: now + 1250 + i * 1100, dur: 0 });
    return { a, d, cosl: Math.max(0.2, Math.cos(a[1] * Math.PI / 180)), carri: schiera("A", quanti(fa), navale, now), difesa: schiera("D", quanti(fd), navale, now),
      jets, t0: now, ult: now, vinceA, navale, oa, od, ida, idd, U: 0, bandiera: null };
  }
  // misure della scena in questo fotogramma: U = gradi per passo, gap = distanza tra i due punti del fronte in passi
  // La misura del passo si fissa quando la telecamera ha finito di avvicinarsi (~1,2 s): da lì i mezzi stanno fermi sul
  // terreno e crescono o calano con lo zoom come oggetti veri
  function misure(A, Pf, Lc, now) {
    const q0 = Pf(A.a), q1 = Pf([A.a[0], A.a[1] + 0.05]);
    if (!q0 || !q1) return null;
    const k = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) / 0.05 || 1;
    if (!A.U && now - A.t0 >= 1150) A.U = Lc / k;
    const U = A.U || Lc / k;
    const dx = (A.d[0] - A.a[0]) * A.cosl, dy = A.d[1] - A.a[1], L = Math.hypot(dx, dy) || 1e-6;
    const ux = dx / L, uy = dy / L;
    return { U, k, gap: L / U, geo: (x, y) => [A.a[0] + (ux * x - uy * y) * U / A.cosl, A.a[1] + (uy * x + ux * y) * U] };
  }
  // posto di partenza di un mezzo: dentro il suo paese (a terra) o fuori dai due paesi (in mare). Si prova la casella
  // della formazione, poi caselle più strette e più vicine al fronte; se nessuna va bene il mezzo non entra in scena
  function posto(A, u, m) {
    const att = u.lato === "A", g = m.gap, d3 = window.d3, geo = geometrie;
    const casa = A.navale ? (att ? g * 0.3 - u.fila * 1.5 : g * 0.7 + u.fila * 1.5) : att ? -(1.6 + u.fila * 1.7) : g + 1.6 + u.fila * 1.7;
    const fronte = A.navale ? g / 2 : att ? 0 : g;
    // territori di un paese (tutti, non solo quello del fronte): un mezzo può stare in uno qualsiasi
    // (Andrea 06/12) e nei confinanti del territorio del fronte che non sono del nemico: terra vicina, mai il mare
    const terre = (o, id, nemico) => {
      const G = window.GD?.game, own = G?.state?.owner || {};
      const ids = new Set(G && o != null ? G.ownedBy(o) : [id]); ids.add(id);
      for (const t of G?.adj?.[id] || []) if (own[t] !== nemico) ids.add(t);
      return [...ids].map((t) => geo.get(t)).filter(Boolean);
    };
    const ok = (x, y) => {
      if (!d3 || !geo) return true;
      const ll = m.geo(x, y);
      A.terre ||= { A: terre(A.oa, A.ida, A.od), D: terre(A.od, A.idd, A.oa) };
      if (A.navale) return !A.terre.A.concat(A.terre.D).some((f) => d3.geoContains(f, ll));
      const fs = A.terre[u.lato];
      return !fs.length || fs.some((f) => d3.geoContains(f, ll));
    };
    // dal lato opposto della formazione o più indietro, se da questo c'è il mare o il nemico
    const c = u.corsia, sg = Math.sign(c) || 1, dietro = att ? -1 : 1;
    const prove = [[casa, c], [fronte + (casa - fronte) * 0.6, c], [casa, c * 0.55], [casa + dietro * 1.6, c], [casa, -c - sg * 0.8],
      [casa + dietro * 1.6, -c], [casa + dietro * 3.2, c * 0.5], [casa + dietro * 3.2, -c * 0.5], [fronte + (casa - fronte) * 0.3, c * 0.25]];
    for (const [x, y] of prove) if (ok(x, y)) { u.casa = x; u.corsia = y; return true; }
    return false;
  }
  // dove sta ogni mezzo (in passi, x da chi attacca verso chi difende) a seconda della fase
  function meta(A, u, gap, now) {
    const att = u.lato === "A", esito = A.esitoT, vinto = A.vinto;
    if (A.navale) {
      const casa = u.casa;
      if (!esito) return Math.max(0.8, Math.min(gap - 0.8, casa + (att ? 1 : -1) * u.lim * Math.min(1.2, gap * 0.08)));
      if (u.fuga) return att ? 0.8 : gap - 0.8;
      return (att === vinto) ? (att ? gap * 0.62 - u.fila * 1.4 : gap * 0.38 + u.fila * 1.4) : casa;
    }
    if (att) {
      const casa = u.casa;
      if (!esito) return casa + u.lim * Math.min(2.2, Math.max(0.6, gap * 0.4));
      if (u.fuga) return -12;
      return vinto ? gap + 1.4 + u.fila * 1.3 : casa;
    }
    const casa = u.casa;
    if (!esito) return casa;
    if (u.fuga) return gap + 14;
    return vinto ? casa : Math.min(gap * 0.4, gap - 1.2) - 1.2 - u.fila * 1.2;
  }
  function spara(da, a, now) { aggiungi({ k: "traccia", da, a, t0: now, vita: rnd(170, 240) }); }
  function unita(X, IM, q, u, Lc, now) {
    X.save(); X.translate(q[0], q[1]);
    X.fillStyle = "rgba(0,0,0,0.32)"; X.beginPath(); X.ellipse(Lc * 0.06, Lc * 0.09, Lc * 0.5, Lc * 0.3, u.ang, 0, TAU); X.fill();
    const rinc = now - u.rinc < 160 ? (1 - (now - u.rinc) / 160) * Lc * 0.07 : 0; // rinculo allo sparo
    X.rotate(u.ang);
    const lato = u.lato, carro = u.tipo === "carro", nv = u.tipo === "nave";
    X.drawImage(IM[(carro ? "scafo" : u.tipo) + lato], -Lc / 2, -Lc * 0.3125, Lc, Lc * 0.625);
    if (carro || nv) {
      if (nv) X.translate(Lc * 0.3, 0); // cannone sulla prua
      X.rotate(u.tor - u.ang); X.translate(-rinc, 0);
      X.drawImage(IM[(nv ? "torrettaNave" : "torretta") + lato], -Lc / 2, -Lc * 0.3125, Lc, Lc * 0.625);
    }
    if (now - u.lampo < 90) { X.globalCompositeOperation = "lighter"; const s = Lc * 0.32; X.drawImage(IM.lampo, Lc * (nv ? 0.32 : 0.5) - s, -s, s * 2, s * 2); }
    X.restore();
  }
  // soldati di una squadra: ognuno segue la squadra con un suo scarto che cambia piano, il suo passo e le sue soste;
  // fermo si gira verso il nemico e ogni tanto spara; in marcia i piedi si alternano
  function soldati(X, IM, u, A, m, Pf, L, now, dt, lb) {
    const Ls = L * 0.55, spara0 = !u.fuga && lb && (!A.esitoT || (u.lato === "A") === A.vinto);
    for (const s of u.soldati) {
      if (s.morto) continue;
      const tx = u.x + s.dx + 0.3 * Math.sin(now / 1900 + s.fase), ty = u.corsia + s.dy + 0.35 * Math.sin(now / 2600 + s.fase * 2);
      if (s.x == null) { s.x = tx; s.y = ty; }
      const fermo = now < s.sosta;
      if (!fermo && !A.esitoT && Math.random() < 0.0009 * dt) s.sosta = now + rnd(400, 1400); // si ferma a mirare
      const v = (A.esitoT ? (u.fuga ? 0.0048 : 0.003) : 0.0014) * s.vel * dt * (fermo ? 0 : 1);
      const ddx = tx - s.x, ddy = ty - s.y, dd = Math.hypot(ddx, ddy), px = s.x, py = s.y;
      if (dd > 1e-4) { const k = Math.min(1, v / dd); s.x += ddx * k; s.y += ddy * k; }
      const ll = m.geo(s.x, s.y), q = Pf(ll); if (!q) continue;
      const mosso = Math.hypot(s.x - px, s.y - py) > 2e-4;
      let ang;
      if (mosso) { const q2 = Pf(m.geo(s.x + (s.x - px) * 40, s.y + (s.y - py) * 40)); ang = q2 ? Math.atan2(q2[1] - q[1], q2[0] - q[0]) : s.ang; }
      else { const qb = lb && Pf(vicino(lb, 0)); ang = qb ? Math.atan2(qb[1] - q[1], qb[0] - q[0]) : u.ang; }
      s.ang = s.ang == null ? ang : angVerso(s.ang, ang ?? s.ang, 0.12);
      if (spara0 && !mosso && now > s.prossimo) {
        s.prossimo = now + rnd(1600, 4200); s.lampo = now;
        if (Math.random() < 0.45) spara(ll, vicino(lb, m.U * 0.45), now);
      }
      s.llOra = ll;
      X.save(); X.translate(q[0], q[1]); X.rotate(s.ang || 0);
      const fr = mosso ? Math.floor(now / 170 + s.fase * 3) % 2 : 0;
      X.drawImage(IM["soldato" + u.lato + fr], -Ls * 0.42, -Ls * 0.4, Ls, Ls * 0.8);
      if (now - s.lampo < 80) { X.globalCompositeOperation = "lighter"; const z = Ls * 0.3; X.drawImage(IM.lampo, Ls * 0.55 - z, Ls * 0.05 - z, z * 2, z * 2); }
      X.restore();
    }
  }
  // soldati colpiti: cadono uno alla volta di traverso e restano a terra, poi svaniscono
  function caduti(X, IM, u, Pf, L, now) {
    const Ls = L * 0.55;
    for (const s of u.soldati || []) {
      if (!s.ll || now < s.morto) continue;
      const dopo = now - s.morto, a = Math.max(0, 1 - Math.max(0, dopo - 3500) / 2500); if (a <= 0) continue;
      const q = Pf(s.ll); if (!q) continue;
      const giu = Math.min(1, dopo / 260);
      X.save(); X.translate(q[0], q[1]); X.rotate((s.ang || 0) + giu * 1.35 * (s.fase > Math.PI ? 1 : -1)); X.globalAlpha *= 0.85 * a;
      X.drawImage(IM.caduto, -Ls * 0.42, -Ls * 0.4, Ls, Ls * 0.8); X.restore();
    }
  }
  // relitto: scafo annerito, torretta di traverso, fuoco che tremola e fumo; la nave affonda piano; la fanteria lascia
  // solo fumo e un fuoco che si spegne
  function relitto(X, IM, q, u, Lc, now, Pf) {
    const nv = u.tipo === "nave", fant = u.tipo === "fanteria", dopo = now - u.morto;
    if (fant && u.soldati) { caduti(X, IM, u, Pf, Lc, now); return; }
    if (!fant) {
      const giu = nv ? Math.min(1, dopo / 6000) : 0;
      X.save(); X.translate(q[0], q[1]); X.rotate((u.ang || 0) + giu * 0.5); X.globalAlpha *= 1 - giu * 0.75;
      X.drawImage(IM[nv ? "relittoNave" : "relitto"], -Lc / 2, -Lc * 0.3125, Lc, Lc * 0.625);
      X.rotate(0.9); X.globalAlpha *= 0.85; X.drawImage(IM[nv ? "relittoNaveT" : "relittoT"], -Lc / 2 + Lc * 0.15, -Lc * 0.3125 + Lc * 0.1, Lc, Lc * 0.625);
      X.restore();
    }
    const spegne = fant ? Math.max(0, 1 - dopo / 2500) : 1;
    if (spegne <= 0) return;
    const f = (0.6 + 0.4 * Math.sin(now / 90 + u.fase * 5)) * spegne;
    X.save(); X.globalCompositeOperation = "lighter"; X.globalAlpha *= 0.85 * f; const s = Lc * 0.3; X.drawImage(IM.fuoco, q[0] - s, q[1] - s * 1.7, s * 2, s * 2.5); X.restore();
    if (Math.random() < 0.025 * (Q + 1) * spegne) aggiungi({ k: "fumo", ll: u.llMorto, ox: rnd(-1, 1), oy: 0, t0: now, vita: rnd(1800, 2600), s: Lc * 0.16, chiaro: false });
  }
  function passaggio(j, A, now, gap) {
    // il jet attraversa la scena da dietro le sue linee fin oltre quelle nemiche, con una curva leggera
    const s = j.daA ? 1 : -1, y = rnd(-3, 3);
    j.S = [j.daA ? -11 : gap + 11, y]; j.E = [j.daA ? gap + 11 : -11, y + rnd(-2, 2)];
    j.M = [(j.S[0] + j.E[0]) / 2, y + rnd(-2.5, 2.5)];
    j.t0 = now; j.dur = rnd(2500, 3100); j.bombe = 0; j.bersaglio = j.daA ? gap + 1.6 : -1.6; j.s = s;
  }
  // bandiera del vincitore piantata dove arrivano i suoi mezzi: l'asta sale, il drappo sventola
  function disegnaBandiera(X, A, m, Pf, Lc, now) {
    const b = A.bandiera, img = bandieraImg(b.src);
    if (!img || now < b.t0) return;
    const g = m.gap, bx = A.navale ? (A.bandieraLato ? g * 0.62 : g * 0.38) : A.bandieraLato ? g + 2.2 : Math.min(g * 0.4, g - 1.2) - 1.8;
    const q = Pf(m.geo(bx, 0)); if (!q) return;
    const e = Math.min(1, (now - b.t0) / 550), alto = Lc * 2.3 * (1 - (1 - e) ** 3), w = Lc * 1.55, h = w / img.ar;
    X.save();
    X.fillStyle = "rgba(0,0,0,0.35)"; X.beginPath(); X.ellipse(q[0] + Lc * 0.1, q[1], Lc * 0.35, Lc * 0.12, 0, 0, TAU); X.fill();
    X.strokeStyle = "#e9edf2"; X.lineWidth = Math.max(1.5, Lc * 0.07); X.lineCap = "round";
    X.beginPath(); X.moveTo(q[0], q[1]); X.lineTo(q[0], q[1] - alto); X.stroke();
    if (e > 0.6) {
      const N = 10, sw = img.cv.width / N, top = q[1] - alto;
      X.globalAlpha *= Math.min(1, (e - 0.6) / 0.4);
      for (let i = 0; i < N; i++) {
        const onda = Math.sin(now / 160 - i * 0.7) * h * 0.08 * (i / N);
        X.drawImage(img.cv, i * sw, 0, sw, img.cv.height, q[0] + i * w / N, top + onda, w / N + 0.6, h);
      }
      X.strokeStyle = "rgba(0,0,0,0.35)"; X.lineWidth = 0.6; X.strokeRect(q[0], top, w, h);
    }
    X.restore();
  }
  function disegnaArmata(X, Pf, now, IM) {
    const A = armata, dt = Math.min(80, now - A.ult); A.ult = now;
    const svanisce = fine ? Math.max(0, Math.min(1, (fine - now) / 1400)) : 1, alpha = Math.min(1, (now - A.t0) / 600) * svanisce;
    if (alpha <= 0) return;
    const W = X.canvas.clientWidth || X.canvas.width, H = X.canvas.clientHeight || X.canvas.height;
    const Lc0 = Math.max(20, Math.min(44, Math.min(W, H) * 0.05));
    const m = misure(A, Pf, Lc0, now); if (!m || !A.U) return;
    const Lc = Math.max(10, Math.min(64, A.U * m.k)), Ln = Lc * 1.3, Lj = Lc * 1.45;
    const gap = m.gap, tutti = A.carri.concat(A.difesa);
    const vivo = (u) => now >= u.entra && !u.esploso && !(u.morto && now >= u.morto);
    const nemici = (u) => (u.lato === "A" ? A.difesa : A.carri).filter(vivo);
    const muore = (u, ll) => { if (!u.esploso && u.soldati) { u.esploso = true; u.llMorto = ll; let t = now; for (const s of u.soldati) if (!s.morto) { s.ll = s.llOra || ll; s.morto = t; t += rnd(90, 320); } impatto(ll, now, 0.7); return; }
      if (!u.esploso) { u.esploso = true; u.llMorto = ll; impatto(ll, now, u.tipo === "fanteria" ? 0.9 : 1.5); if (u.tipo !== "fanteria") aggiungi({ k: "fumo", ll, ox: 0, oy: 0, t0: now + 150, vita: 2600, s: Lc * 0.22, chiaro: false }); } };
    X.save(); X.globalAlpha = alpha;
    // relitti sotto a tutto
    for (const u of tutti) if (u.esploso) { const q = Pf(u.llMorto); if (q) relitto(X, IM, q, u, u.tipo === "nave" ? Ln : Lc, now, Pf); }
    const lista = [];
    for (const u of tutti) {
      if (now < u.entra || u.esploso) continue;
      if (u.assente) continue;
      if (u.x == null) { if (!posto(A, u, m)) { u.assente = true; continue; } u.x = u.casa + (A.navale ? 0 : u.lato === "A" ? -1.2 : 1.2); }
      const prima = u.x, obiettivo = meta(A, u, gap, now);
      // andatura: avanza a strappi prima del verdetto, poi deciso; chi si ritira va più svelto
      const fermo = !A.esitoT && now < u.sosta, passo = (A.esitoT ? (u.fuga ? 0.0042 : 0.0026) : 0.0011) * dt * (fermo ? 0 : 1);
      u.x = verso(u.x, obiettivo, passo);
      const y = u.corsia, ll = m.geo(u.x, y), q = Pf(ll);
      if (!q) continue;
      if (u.morto && now >= u.morto) { muore(u, ll); continue; }
      const mosso = Math.abs(u.x - prima) > 1e-4;
      // direzione: verso dove va; fermo, verso il nemico
      const avanti = mosso ? Math.sign(u.x - prima) : u.lato === "A" ? 1 : -1, qv = Pf(m.geo(u.x + avanti * 0.3, y));
      if (qv) { const ang = Math.atan2(qv[1] - q[1], qv[0] - q[0]); u.ang = u.ang == null ? ang : angVerso(u.ang, ang, 0.08); }
      const ne = nemici(u), b = ne.length ? ne[Math.floor(now / 3500 + u.fase * 3) % ne.length] : null;
      const lb = b && b.x != null ? m.geo(b.x, b.corsia) : null, qb = lb && Pf(lb);
      const at = qb ? Math.atan2(qb[1] - q[1], qb[0] - q[0]) : u.ang;
      u.tor = u.tor == null ? at : angVerso(u.tor, u.fuga ? u.ang : at, 0.06);
      // scomparsa di chi fugge oltre il bordo della scena
      const via = u.fuga ? Math.max(0, Math.min(1, u.lato === "A" ? (u.x + 11) / 4 : (gap + 13 - u.x) / 4)) : 1;
      lista.push({ u, q, ll, mosso, avanti, via, lb });
      // sparo: sosta breve, lampo, rinculo, tracciante; dopo il verdetto spara solo chi vince
      if (!u.fuga && lb && now > u.prossimo && (!A.esitoT || (u.lato === "A") === A.vinto)) {
        const perde = A.vinceA != null && (u.lato === "A") !== A.vinceA;
        u.prossimo = now + (perde ? rnd(2600, 4400) : rnd(1400, 2800)); u.sosta = now + rnd(450, 900); u.lampo = u.rinc = now;
        spara(ll, vicino(lb, m.U * 0.25), now);
      }
    }
    lista.sort((p, q) => p.q[1] - q.q[1]);
    for (const { u, q, mosso, avanti, via, ll, lb } of lista) {
      const L = u.tipo === "nave" ? Ln : u.tipo === "fanteria" ? Lc * 0.95 : Lc;
      X.globalAlpha = alpha * via;
      if (u.soldati) { soldati(X, IM, u, A, m, Pf, L, now, dt, lb); continue; } // fanteria: soldati singoli, niente polvere
      // polvere dei cingoli o scia bianca della nave
      if (mosso) for (let k = 1; k <= 3; k++) {
        const qd = Pf(m.geo(u.x - avanti * 0.32 * k, u.corsia)); if (!qd) continue;
        const s = L * (0.18 + k * 0.1);
        X.globalAlpha = alpha * via * ((u.tipo === "nave" ? 0.55 : 0.3) - k * (u.tipo === "nave" ? 0.13 : 0.08));
        X.drawImage(u.tipo === "nave" ? IM.scia : IM.fumoChiaro, qd[0] - s, qd[1] - s, s * 2, s * 2);
      }
      X.globalAlpha = alpha * via;
      unita(X, IM, q, u, L, now);
    }
    X.globalAlpha = alpha;
    // jet: passaggi prima del verdetto, poi un passaggio di chi ha vinto
    for (const j of A.jets) {
      if (!j.dur && now >= j.t0 + 1150) passaggio(j, A, now, gap);
      if (!j.dur || now >= j.t0 + j.dur) continue;
      const e = (now - j.t0) / j.dur, k1 = 1 - e;
      const pos = (t) => { const k = 1 - t; return [k * k * j.S[0] + 2 * k * t * j.M[0] + t * t * j.E[0], k * k * j.S[1] + 2 * k * t * j.M[1] + t * t * j.E[1]]; };
      const p0 = pos(e), p1 = pos(Math.min(1, e + 0.01)), ll = m.geo(p0[0], p0[1]), q = Pf(ll), q2 = Pf(m.geo(p1[0], p1[1]));
      if (!q || !q2 || k1 < 0) continue;
      const giu = Math.exp(-Math.pow((e - 0.5) / 0.18, 2)), Hh = (2.4 - 1.2 * giu) * Lc, fa = Math.min(1, e * 7, (1 - e) * 7);
      const ang = Math.atan2(q2[1] - q[1], q2[0] - q[0]);
      X.globalAlpha = alpha * fa * (0.2 + 0.22 * giu); X.save(); X.translate(q[0] + Hh * 0.3, q[1] + Hh * 0.4); X.rotate(ang); X.drawImage(IM.jetOmbra, -Lj / 2, -Lj * 0.4, Lj, Lj * 0.8); X.restore();
      X.globalAlpha = alpha * fa; X.save(); X.translate(q[0], q[1] - Hh * 0.5); X.rotate(ang);
      X.globalCompositeOperation = "lighter"; const fl = Lj * rnd(0.24, 0.36); X.drawImage(IM.fiamma, -Lj / 2 - fl * 0.8, -fl * 0.3, fl, fl * 0.6); X.globalCompositeOperation = "source-over";
      X.drawImage(j.daA ? IM.jetA : IM.jetD, -Lj / 2, -Lj * 0.4, Lj, Lj * 0.8); X.restore();
      // bombe sulle linee nemiche a metà passaggio
      if (!j.bombe && Math.abs(p0[0] - j.bersaglio) < 1.2) { j.bombe = 1; for (let i = 0; i < 2; i++) impatto(m.geo(j.bersaglio + rnd(-0.8, 0.8), p0[1] + rnd(-1.5, 1.5)), now + 200 + i * 160, 0.9); }
    }
    if (A.bandiera) disegnaBandiera(X, A, m, Pf, Lc, now);
    X.restore();
  }

  const FX = {
    attivo: () => !!(fronte || P.length || fuochi.length || scossa),
    puntiConfine,
    inizio(a, d, opz) {
      const [la, difesa] = puntiConfine(a, d), navale = mari.has(a < d ? a + "|" + d : d + "|" + a);
      if (!la || !difesa) { fronte = null; armata = null; return; }
      const ld = [la[0] + deltaLon(la[0], difesa[0]), difesa[1]];
      const dist = Math.hypot(la[0] - ld[0], la[1] - ld[1]);
      fronte = { a: la, d: ld, r: Math.max(0.35, Math.min(2.2, dist * 0.35)), t0: performance.now() };
      fuochi = []; esitoT = 0; prossimoColpo = fronte.t0 + 600; fine = 0; // fine = 0: lo spegnimento dello scontro prima non vale più
      fronte.vinceA = opz && typeof opz.vinceA === "boolean" ? opz.vinceA : null;
      const own = window.GD?.game?.state?.owner || {};
      armata = reduce ? null : creaArmata(la, ld, performance.now(), fronte.vinceA, navale, own[a], own[d], a, d);
      FX.colpi = 0; FX.perdite = 0;
    },
    // una coppia di dadi persa (Andrea 06/12): salta in aria un mezzo di quel lato ("a" chi attacca, "d" chi difende),
    // colpito da un tracciante del nemico
    perdita(lato) {
      if (!armata || esitoT) return;
      const now = performance.now(), mio = lato === "a" ? armata.carri : armata.difesa, suo = lato === "a" ? armata.difesa : armata.carri;
      const vivi = mio.filter((u) => now >= u.entra && u.x != null && !u.assente && !u.morto && !u.esploso);
      if (!vivi.length) return;
      const davanti = vivi.filter((u) => u.fila === 0), u = (davanti.length ? davanti : vivi)[Math.floor(Math.random() * (davanti.length || vivi.length))];
      u.morto = now + 220;
      const tiratore = suo.find((x) => x.x != null && !x.esploso && !x.morto);
      if (tiratore) { tiratore.lampo = tiratore.rinc = now; tiratore.prossimo = now + 1200; }
      FX.perdite++;
    },
    esito(o) {
      if (!fronte) return;
      const now = performance.now();
      esitoT = now;
      // chi ha vinto lo dice "vinto" (il difensore che respinge l'attacco può prendere il territorio da cui partiva: prima
      // l'animazione lo scambiava per una vittoria di chi attaccava, Andrea 23/11)
      const vinto = typeof o.vinto === "boolean" ? o.vinto : o.taken?.length ? true : null;
      if (armata && vinto != null) {
        const A = armata, perde = vinto ? A.difesa : A.carri, vince = vinto ? A.carri : A.difesa;
        A.esitoT = now; A.vinto = vinto;
        // chi perde: metà dei mezzi rimasti brucia (uno dopo l'altro), gli altri si ritirano
        const rimasti = perde.filter((u) => !u.esploso && !u.morto).sort(() => Math.random() - 0.5);
        const bruciano = Math.max(FX.perdite ? 0 : 1, Math.ceil(rimasti.length / 2));
        rimasti.forEach((u, i) => { if (i < bruciano) u.morto = now + 250 + i * rnd(380, 620); else u.fuga = true; });
        // chi vince: un ultimo passaggio dei suoi jet sui nemici in ritirata
        A.jets.filter((j) => j.daA === vinto).forEach((j, i) => { j.t0 = now + 350 + i * 650; j.dur = 0; });
        for (const u of vince) u.prossimo = Math.min(u.prossimo, now + rnd(100, 700));
        // bandiera di chi vince dove arrivano i suoi mezzi, quando ci sono arrivati
        const G = window.GD?.game, t = o.taken?.[0], chi = (t && G?.state?.owner?.[t]) ?? (vinto ? A.oa : A.od);
        let src = null;
        try { src = chi != null && G ? G.flagSrc(chi) : null; } catch (e) { /* senza bandiera */ }
        if (src && (vinto || o.taken?.length)) A.bandiera = { src, t0: now + 1900, x: 0 };
        A.bandieraLato = vinto;
      }
      if (o.elim) {
        const c = llDi(o.taken && o.taken[0]) || fronte.d;
        impatto(c, now, 2.4); impatto(vicino(c, 0.6), now + 120, 1.6);
        if (!reduce) scossa = { t0: now, vita: 700 };
      }
      fine = now + 6800;
    },
    stop() { fine = performance.now() + 1200; },
    // attacco nucleare: lampo enorme, onda d'urto, colonna di fumo che sale e si allarga a fungo, tremolio lungo
    // missile o testata da un territorio a un altro (da null: da fuori campo); colpito false = abbattuto in volo
    lancio(da, a, tipo, colpito) {
      const la = llDi(a); if (!la) return;
      const now = performance.now(), nuke = tipo === "nucleare";
      let ld = da && llDi(da);
      if (!ld || gradi(ld, la) < 1) ld = [la[0] - rnd(18, 28), Math.max(-70, Math.min(70, la[1] + rnd(-10, 10)))]; // da lontano
      if (reduce) { if (colpito) { if (nuke) FX.nucleare(a); else impattoGrande(la, now); } return; }
      const d = gradi(ld, la), vita = Math.max(1600, Math.min(3600, 1100 + d * 45)) * (nuke ? 1.25 : 1), h = Math.max(40, Math.min(120, 20 + d * 3));
      const fine = colpito ? 1 : 0.74;
      aggiungi({ k: "razzo", tipo: nuke ? "nuke" : "bal", da: ld, a: la, gi: interp(ld, la), t0: now, vita, h, fine, idA: a });
      if (!colpito) {
        // il razzo della contraerea parte dal bersaglio e arriva all'incontro insieme al missile
        const m = interp(ld, la)(fine), hm = h * 4 * fine * (1 - fine), vi = Math.max(700, vita * 0.32);
        aggiungi({ k: "razzo", tipo: "int", da: la, a: m, gi: interp(la, m), t0: now + vita * fine - vi, vita: vi, h: hm, fine: 1 });
      }
    },
    nucleare(id, llx, aereo = false) {
      const ll = llx || llDi(id); if (!ll) return;
      const now = performance.now();
      if (aereo && !reduce) {
        aggiungi({ k: "lampo", ll, t0: now, vita: 750, s: 180 });
        aggiungi({ k: "onda", ll, t0: now + 65, vita: 2200, r: 170 });
        aggiungi({ k: "onda", ll, t0: now + 180, vita: 1700, r: 124 });
        for (let i = 0; i < 13; i++) aggiungi({ k: "polvere", ll, t0: now + 160 + i * 18,
          vita: 3900 + i * 30, ang: i / 13 * TAU });
        aggiungi({ k: "nubeNucleare", ll, t0: now + 100, vita: 8200 });
        scossa = { t0: now, vita: 900 };
        return;
      }
      aggiungi({ k: "bianco", t0: now, vita: 650 });
      aggiungi({ k: "lampo", ll, t0: now, vita: 900, s: 150 });
      for (let i = 0; i < 12; i++) aggiungi({ k: "polvere", ll, t0: now + 120, vita: rnd(2600, 3400), ang: (i / 12) * TAU + rnd(-0.2, 0.2) });
      aggiungi({ k: "onda", ll, t0: now, vita: 1600 });
      if (reduce) return;
      for (let i = 0; i < 26; i++) { const ang = rnd(0, TAU), v = rnd(60, 160); aggiungi({ k: "scintilla", ll, ox: 0, oy: 0, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 60, t0: now, vita: rnd(500, 1000) }); }
      for (let i = 0; i < 14; i++) aggiungi({ k: "fungo", ll, t0: now + i * 70, vita: rnd(4500, 6500), i });
      scossa = { t0: now, vita: 1400 };
    },
    draw(X, Pf, now, R) {
      if (!FX.attivo()) return;
      const t0 = performance.now();
      const IM = immagini();
      // scala con l'ingrandimento: piccoli da lontano, più grandi da vicino (limiti per non coprire tutto)
      const sc = Math.max(0.8, Math.min(1.5, R / 400));
      if (fronte && fine && now > fine) { fronte = null; fine = 0; }
      if (reduce) { P = []; fuochi = []; return; }
      if (fronte && !esitoT && now >= prossimoColpo && Pf(fronte.a) && Pf(fronte.d)) {
        const difesa = FX.colpi % 2 === 1;
        colpo(now, difesa);
        FX.colpi++;
        prossimoColpo = now + RITMO[Q];
      }
      if (!fronte) armata = null;
      if (armata) disegnaArmata(X, Pf, now, IM); // mezzi di misura fissa sullo schermo (Andrea 06/12)
      // fuoco residuo delle azioni con impatto
      fuochi = fuochi.filter((f) => now - f.t0 < f.vita);
      for (const f of fuochi) if (Math.random() < 0.25 * (Q + 1)) aggiungi({ k: "fiamma", ll: vicino(f.ll, 0.35), ox: 0, oy: 0, t0: now, vita: rnd(500, 900), s: rnd(10, 18) });
      // particelle
      const vivi = [], particelle = P;
      P = [];
      X.save();
      for (const p of particelle) {
        const e = (now - p.t0) / p.vita;
        if (e < 0) { vivi.push(p); continue; }
        if (p.k === "traccia") {
          if (e >= 1) { aggiungi({ k: "lampo", ll: p.a, t0: now, vita: 220, s: 7 }); if (Math.random() < 0.6) aggiungi({ k: "fumo", ll: p.a, ox: rnd(-2, 2), oy: 0, t0: now, vita: rnd(1400, 2200), s: rnd(4, 7), chiaro: true }); continue; }
          vivi.push(p);
          const qa = Pf(p.da), qb = Pf(p.a); if (!qa || !qb) continue;
          const e0 = Math.max(0, e - 0.3), x0 = qa[0] + (qb[0] - qa[0]) * e0, y0 = qa[1] + (qb[1] - qa[1]) * e0, x1 = qa[0] + (qb[0] - qa[0]) * e, y1 = qa[1] + (qb[1] - qa[1]) * e;
          X.globalCompositeOperation = "lighter"; X.globalAlpha = 0.95; X.strokeStyle = "rgb(255,214,140)"; X.lineWidth = 1.2 * sc; X.lineCap = "round";
          X.beginPath(); X.moveTo(x0, y0); X.lineTo(x1, y1); X.stroke();
          continue;
        }
        if (p.k === "razzo" && e >= p.fine) {
          if (p.tipo === "art") { impatto(p.a, now, p.dif ? 0.8 : 0.95); aggiungi({ k: "fumo", ll: p.a, ox: 0, oy: 0, t0: now + 200, vita: rnd(2400, 3200), s: rnd(6, 9), chiaro: false }); }
          else if (p.tipo === "bal" || p.tipo === "nuke") {
            if (p.fine >= 1) { if (p.tipo === "nuke") FX.nucleare(p.idA, p.a); else impattoGrande(p.a, now); }
            else impattoGrande(p.gi(p.fine), now, p.h * 4 * p.fine * (1 - p.fine)); // abbattuto in volo
          }
          continue;
        }
        if (e >= 1) continue;
        vivi.push(p);
        if (p.k === "bianco") { X.save(); X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = "source-over"; X.globalAlpha = 0.75 * (1 - e) * (1 - e); X.fillStyle = "#fff8e8"; X.fillRect(0, 0, X.canvas.width, X.canvas.height); X.restore(); continue; }
        if (p.k === "razzo") {
          // posizione in quota: arco balistico (la contraerea sale in fretta e poi rallenta)
          const C = FX.centro;
          const at = (t) => {
            const u = p.tipo === "int" ? 1 - (1 - t) * (1 - t) : t, q = Pf(p.gi(u));
            if (!q) return null;
            const quota = (p.tipo === "int" ? p.h * u : p.h * 4 * u * (1 - u)) * sc;
            if (!C) return [q[0], q[1] - quota];
            const vx = q[0] - C[0], vy = q[1] - C[1], d = Math.hypot(vx, vy) || 1;
            // lontano dal bordo il razzo sale verso chi guarda: lo spostamento sullo schermo è piccolo; vicino al bordo si vede tutto
            const k = Math.min(1, d / Math.max(1, R)), su = Math.max(0.25, k);
            return [q[0] + (vx / d) * quota * su, q[1] + (vy / d) * quota * su - quota * (1 - su) * 0.35];
          };
          const q = at(e);
          if (!q) continue;
          // scia di fumo: dietro il razzo, si allarga e svanisce con l'età (balistici: lunga e persistente)
          const N = 14, span = p.tipo === "art" ? 0.5 : 0.55;
          let prev = q;
          X.globalCompositeOperation = "source-over"; X.lineCap = "round";
          for (let i = 1; i <= N; i++) {
            const ti = e - (span * i) / N;
            if (ti < 0) break;
            const r = at(ti); if (!r) break;
            const f = i / N;
            X.globalAlpha = (1 - f) * (p.tipo === "art" ? 0.67 : 0.8);
            X.strokeStyle = p.tipo === "int" ? "rgb(225,235,245)" : "rgb(215,212,205)";
            X.lineWidth = (p.tipo === "art" ? 0.7 + f * 1.4 : 1.6 + f * 4) * sc;
            X.beginPath(); X.moveTo(prev[0], prev[1]); X.lineTo(r[0], r[1]); X.stroke();
            prev = r;
          }
          // corpo orientato come la traiettoria, fiamma dell'ugello che tremola
          const b = at(Math.max(0, e - 0.02)) || q, ang = Math.atan2(q[1] - b[1], q[0] - b[0]);
          const L = (p.tipo === "art" ? 6.5 : p.tipo === "int" ? 8 : p.tipo === "nuke" ? 18 : 15) * sc, Hh = L / 4;
          X.save(); X.translate(q[0], q[1]); X.rotate(ang);
          X.globalCompositeOperation = "lighter"; X.globalAlpha = 1;
          const fl = L * (0.55 + Math.random() * 0.35); X.drawImage(IM.fiamma, -L / 2 - fl * 0.9, -fl * 0.35, fl, fl * 0.7);
          X.globalCompositeOperation = "source-over";
          X.drawImage(IM.razzo, -L / 2, -Hh / 2, L, Hh);
          X.restore();
          continue;
        }
        const q0 = Pf(p.ll || p.da);
        if (!q0) continue;
        const q = q0 && p.alt ? [q0[0], q0[1] - p.alt * sc] : q0;
        if (p.k === "lampo") { X.globalCompositeOperation = "lighter"; X.globalAlpha = 1 - e; const s = p.s * sc * (0.6 + e); X.drawImage(IM.lampo, q[0] - s, q[1] - s, s * 2, s * 2); }
        else if (p.k === "scintilla") {
          const dt = (now - p.t0) / 1000, x = q[0] + (p.vx * dt) * sc, y = q[1] + (p.vy * dt + 120 * dt * dt) * sc;
          X.globalCompositeOperation = "lighter"; X.globalAlpha = 1 - e; X.fillStyle = "#ffd98a"; X.fillRect(x - 1, y - 1, 2.2 * sc, 2.2 * sc);
        } else if (p.k === "fumo") {
          // sale e piega col vento
          const x = q[0] + (p.ox + e * 18) * sc, y = q[1] - e * 34 * sc, s = p.s * sc * (0.6 + e * 1.4);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.3) * (e < 0.1 ? e * 10 : 1);
          X.drawImage(p.chiaro ? IM.fumoChiaro : IM.fumo, x - s, y - s, s * 2, s * 2);
        } else if (p.k === "fiamma") {
          const y = q[1] - e * 14 * sc, s = p.s * sc * (1 - e * 0.5);
          X.globalCompositeOperation = "lighter"; X.globalAlpha = (1 - e) * 0.9; X.drawImage(IM.fuoco, q[0] - s, y - s * 1.3, s * 2, s * 2.6);
        } else if (p.k === "onda") {
          X.globalCompositeOperation = "lighter"; X.globalAlpha = (1 - e) * 0.8; X.strokeStyle = "rgba(255,230,180,1)"; X.lineWidth = 3 * sc * (1 - e) + 0.5;
          const ro = (p.r || 110) * sc * (1 - (1 - e) * (1 - e));
          X.beginPath(); X.ellipse(q[0], q[1], ro, ro * 0.5, 0, 0, TAU); X.stroke();
        } else if (p.k === "polvere") {
          // anello di polvere che corre a terra intorno al fungo
          const d = 90 * sc * (1 - (1 - e) * (1 - e)), s = 16 * sc * (0.6 + e);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.2) * 0.8;
          X.drawImage(IM.fumoChiaro, q[0] + Math.cos(p.ang) * d - s, q[1] + Math.sin(p.ang) * d * 0.5 - s, s * 2, s * 2);
        } else if (p.k === "nubeNucleare") {
          const erosione = Math.min(1, (1 - e) * 3);
          const crescita = 1 - (1 - e) ** 3;
          const alto = Math.min(1, crescita * 1.65) * 125 * sc;
          const raggio = (12 + 44 * Math.min(1, crescita * 1.27)) * sc;
          X.globalCompositeOperation = "source-over";
          for (let i = 0; i < 9; i++) {
            const h = i / 8, s = (17 + 12 * (1 - h)) * sc * (0.53 + crescita);
            const x = q[0] + Math.sin(i * 2.4 + e * 2) * (4 + 8 * h) * sc + e * h * 27 * sc;
            const y = q[1] - alto * h;
            X.globalAlpha = erosione * (.72 - .24 * h);
            X.drawImage(i % 3 ? IM.nubeOmbra : IM.nubeLuce, x - s, y - s, s * 2, s * 2);
          }
          for (let i = 0; i < 15; i++) {
            const a = i * 2.39996, d = (i % 5 + 2) / 7, s = (23 + (i % 4) * 5) * sc * (.55 + crescita);
            const x = q[0] + Math.cos(a) * d * raggio + e * 26 * sc;
            const y = q[1] - alto + Math.sin(a) * d * raggio * .48 + i % 3 * sc * 4;
            X.globalAlpha = erosione * (.73 - .20 * d);
            X.drawImage(i % 3 === 0 ? IM.nubeLuce : IM.nubeOmbra, x - s, y - s, 2 * s, 2 * s);
            if (e < .46) {
              X.globalAlpha = (.46 - e) * (1 - d) * 2;
              X.drawImage(IM.fuoco, x - s, y - s * .68, 2 * s, 2 * s);
            }
          }
        } else if (p.k === "fungo") {
          // colonna che sale, poi il cappello che si allarga
          const sal = Math.min(1, e * 2.2), alto = 70 * sc * sal, cap = p.i >= 8, x = q[0] + (cap ? (p.i - 11) * 9 * sc * Math.min(1, e * 2) : 0);
          const y = q[1] - (cap ? alto : alto * (p.i / 8)), s = (cap ? 26 : 14) * sc * (0.6 + e);
          X.globalCompositeOperation = "source-over"; X.globalAlpha = Math.min(1, (1 - e) * 1.4);
          X.drawImage(e < 0.25 ? IM.fuoco : IM.fumoChiaro, x - s, y - s, s * 2, s * 2);
        }
      }
      X.restore();
      P = vivi.concat(P).slice(-MAXP[Q]);
      // tremolio dello schermo quando cade un impero
      if (scossa) {
        const e = (now - scossa.t0) / scossa.vita, tele = document.querySelectorAll("body > canvas");
        const a = (1 - e) * 7, tr = e >= 1 ? "" : `translate(${rnd(-a, a).toFixed(1)}px, ${rnd(-a, a).toFixed(1)}px)`;
        for (const c of tele) c.style.transform = tr;
        if (e >= 1) scossa = null;
      }
      // qualità automatica: tempo speso qui dentro e durata del fotogramma intero (PC senza scheda grafica: si alleggerisce)
      const dt = performance.now() - t0, giro = now - (FX._ult || now);
      FX._ult = now;
      if (dt > 6 || giro > 40) { lento++; svelto = 0; } else if (dt < 2 && giro < 22) { svelto++; lento = 0; }
      if (lento > 20 && Q > 0) { Q--; lento = 0; P = P.slice(-MAXP[Q]); }
      if (svelto > 240 && Q < 2) { Q++; svelto = 0; }
    },
    get qualita() { return Q; },
    get sprite() { return immagini(); }, // laboratorio: i modelli dei mezzi da vicino
    get armata() { return armata; }, // laboratorio: stato dei mezzi in scena
    colpi: 0, // colpi sparati nello scontro in corso (prove)
  };
  window.GD_FX = FX;
})();
