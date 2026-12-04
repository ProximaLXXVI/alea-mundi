// Laboratorio (Andrea 04/12): pannello del tempo sopra il sito vero. Solo locale, mai pubblicato.
(function () {
  "use strict";
  const box = document.createElement("div");
  box.id = "labTempo";
  box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:99999;display:flex;flex-wrap:wrap;gap:6px;align-items:center;max-width:330px;" +
    "padding:8px 10px;border-radius:12px;background:rgba(40,8,8,.92);border:1px solid #ff6b5b;font:600 12px/1.2 system-ui,sans-serif;color:#fff;box-shadow:0 6px 20px rgba(0,0,0,.5)";
  const ora = document.createElement("b"); ora.style.cssText = "flex:1 1 100%;font-size:12px;color:#ffb4a8";
  const tasto = (t, fn, titolo) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = t; if (titolo) b.title = titolo;
    b.style.cssText = "font:700 12px system-ui,sans-serif;color:#fff;background:#5a1a14;border:1px solid #ff6b5b;border-radius:8px;padding:6px 8px;cursor:pointer";
    b.onclick = fn; return b;
  };
  async function manda(azione, ms) {
    const r = await fetch("/__lab/tempo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ azione, ms }) });
    window.LAB_SYNC(await r.json()); aggiorna();
  }
  const pp = tasto("▶ Avvia", () => manda(window.LAB_STATO().pausa ? "riprendi" : "pausa"));
  let feste = false;
  const bFeste = tasto("Feste: no", () => { feste = !feste; window.GD_SIMBOLI?.set(feste); bFeste.textContent = "Feste: " + (feste ? "sì" : "no"); }, "Capodanno, olimpiadi e simboli sul globo");
  box.append(ora, pp, tasto("+30 s", () => manda("avanti", 30000)), tasto("+3 min", () => manda("avanti", 180000)),
    tasto("Prossimo sorteggio", () => manda("sorteggio"), "Salta all'inizio del prossimo turno di 3 minuti"), bFeste);
  function aggiorna() {
    const s = window.LAB_STATO();
    pp.textContent = s.pausa ? "▶ Avvia" : "⏸ Pausa";
    ora.textContent = "LAB · " + (s.pausa ? "tempo fermo" : "tempo in corso") + " · " + new Date(window.LAB_ORA()).toLocaleTimeString("it-IT");
  }
  document.body.append(box);
  setInterval(aggiorna, 500); aggiorna();
  // feste spente di partenza (Andrea 04/12: via capodanno e altri eventi)
  const spegni = setInterval(() => { if (window.GD_SIMBOLI) { window.GD_SIMBOLI.set(false); clearInterval(spegni); } }, 300);
})();
