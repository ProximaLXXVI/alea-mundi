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
    tasto("Prossimo sorteggio", () => manda("sorteggio"), "Salta all'inizio del prossimo turno di 3 minuti"),
    // Andrea 06/12: "fammi vedere subito una battaglia": il tempo salta a un attimo prima della prossima sfida e riparte
    // Andrea 06/12: "Fase dopo" = sostegni → puntate → battaglia, con i tempi veri del Live (3 minuti: 90 s + 90 s)
    tasto("Fase dopo", async () => {
      const d = await fetch("/api/diretta").then((r) => r.json()).catch(() => null), p = d?.prossimo;
      if (!p?.at) return manda("sorteggio");
      const meta = p.sostegniAperti && d.ora < p.apre ? p.apre + 300 : p.at - 1500;
      await manda("avanti", Math.max(0, meta - window.LAB_ORA()));
      if (window.LAB_STATO().pausa) await manda("riprendi");
      for (const t of [300, 1700, 2600]) setTimeout(() => window.ZERO_RILEGGI?.(), t); // la battaglia parte 1,5 s dopo il salto
    }, "Sostegni → puntate → battaglia"),
    tasto("Battaglia ora", async () => { const at = (await fetch("/api/diretta").then((r) => r.json()).catch(() => null))?.prossimo?.at; if (!at) return manda("sorteggio"); await manda("avanti", Math.max(0, at - window.LAB_ORA() - 1500)); if (window.LAB_STATO().pausa) manda("riprendi"); }, "Salta alla prossima battaglia e falla vedere"), bFeste);
  function aggiorna() {
    const s = window.LAB_STATO();
    pp.textContent = s.pausa ? "▶ Avvia" : "⏸ Pausa";
    ora.textContent = "LAB · " + (s.pausa ? "tempo fermo" : "tempo in corso") + " · " + new Date(window.LAB_ORA()).toLocaleTimeString("it-IT");
  }
  // la nuova interfaccia (zero.css) nasconde tutto ciò che non conosce: il pannello deve restare visibile
  box.style.setProperty("display", "flex", "important");
  document.body.append(box);
  // Andrea 06/12: il tempo scorre da solo come online; Pausa resta per fermarlo
  if (window.LAB_STATO().pausa) manda("riprendi");
  setInterval(aggiorna, 500); aggiorna();
  // feste spente di partenza (Andrea 04/12: via capodanno e altri eventi)
  const spegni = setInterval(() => { if (window.GD_SIMBOLI) { window.GD_SIMBOLI.set(false); clearInterval(spegni); } }, 300);
})();
