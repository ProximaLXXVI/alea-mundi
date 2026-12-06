// Musica di sottofondo (Andrea 06/12): il brano scelto da Andrea (un'ora circa), diviso in due parti da 32 minuti per
// stare sotto il limite di 25 MB a file del sito. Le parti suonano una dopo l'altra, poi si riparte: un'ora senza ripetizioni.
// Parte al primo tocco (i browser non suonano prima), si spegne col pulsante Musica (scelta salvata nel browser) e si
// abbassa da sola mentre va il TG, che ha la sua musica, o quando la pagina non è in vista.
// Volume regolabile dal pulsante Musica (Andrea 06/12): da 0 (spenta) a 100, salvato nel browser.
// API: GD_MUSICA.accesa · GD_MUSICA.accendi(true|false) · GD_MUSICA.volume (0-100, si può anche impostare)
(function () {
  "use strict";
  const CHIAVE = "alea.musica", CHIAVE_VOL = "alea.musica.volume", PARTI = ["audio/sottofondo-1.mp3", "audio/sottofondo-2.mp3"], MAX = 0.7;
  let accesa = true, livello = 50;
  try {
    accesa = localStorage.getItem(CHIAVE) !== "no";
    const l = parseInt(localStorage.getItem(CHIAVE_VOL), 10);
    if (l >= 0 && l <= 100) livello = l;
  } catch (e) { /* niente */ }
  if (!livello) accesa = false;
  let el = null, parte = 0, vol = 0, timer = 0, partita = false;

  function carica(i) {
    parte = i % PARTI.length;
    if (!el) {
      el = new Audio();
      el.preload = "auto";
      el.addEventListener("ended", () => { carica(parte + 1); el.play().catch(() => {}); });
    }
    el.src = PARTI[parte];
    el.volume = vol;
  }
  // il volume sale e scende piano verso quello voluto
  function obiettivo() {
    const tg = document.getElementById("tg"), inTg = !!tg && !tg.classList.contains("hidden");
    return accesa && !inTg && !document.hidden ? MAX * Math.pow(livello / 100, 2) : 0; // a orecchio: la curva al quadrato è più regolare
  }
  function regola() {
    if (!el) return;
    const v = obiettivo();
    vol += Math.max(-0.02, Math.min(0.02, v - vol));
    if (Math.abs(v - vol) < 0.005) vol = v;
    el.volume = vol;
    if (vol === 0 && v === 0 && !el.paused) el.pause();
    else if (v > 0 && el.paused) el.play().catch(() => {});
  }
  function avvia() {
    if (!accesa) return;
    if (!el) carica(Math.floor(Math.random() * PARTI.length));
    if (el.paused) el.play().catch(() => {});
    if (!timer) timer = setInterval(regola, 100);
  }
  const primo = () => { if (!partita && accesa) { partita = true; avvia(); } };
  for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, primo, { capture: true });
  window.GD_MUSICA = {
    get accesa() { return accesa; },
    accendi(v) {
      accesa = !!v;
      try { localStorage.setItem(CHIAVE, accesa ? "si" : "no"); } catch (e) { /* niente */ }
      if (accesa) { partita = true; avvia(); }
    },
    get volume() { return accesa ? livello : 0; },
    set volume(v) {
      livello = Math.max(0, Math.min(100, Math.round(+v || 0)));
      try { localStorage.setItem(CHIAVE_VOL, String(livello)); } catch (e) { /* niente */ }
      this.accendi(livello > 0);
    },
  };
})();
