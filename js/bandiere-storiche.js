// Identità reali: paese della capitale, governo e territorio controllato.
(function (root) {
  "use strict";
  const alias = { PSX: "PSE", SDS: "SSD", MRI: "MUS" };
  const organizzazioni = {
    commonwealth: /\bcommonwealth\b/i,
    ue: /\bunione europea\b|\beuropean union\b/i,
    "lega-araba": /\blega araba\b|\barab league\b/i,
    ua: /\bunione africana\b|\bafrican union\b/i,
    asean: /\basean\b|\bnazioni del sud.est asiatico\b/i,
    csi: /\bcsi\b|\bcis\b|\bstati indipendenti\b|\bindependent states\b/i,
    mercosur: /\bmercosur\b|\bsouthern common market\b/i,
    gcc: /\bgcc\b|\bcooperazione del golfo\b|\bgulf cooperation\b/i,
    cplp: /\bcplp\b|\bcommonwealth atlantico\b|\bpaesi di lingua portoghese\b/i,
    "comunita-andina": /\bcomunità andina\b|\bandean community\b|\bcomunità incas\b/i,
    unasur: /\bunasur\b|\bunione delle nazioni sudamericane\b|\bconfederazione delle ande\b/i,
  };
  const iso = (id) => alias[id] || id;

  function corrispondenza(nome, info) {
    if (!info?.capitale || !info.territori?.length) return null;
    const meta = root.GD?.META || {};
    const aree = new Set(info.territori);
    const territoriale = (id) => {
      const parent = meta[id]?.parent;
      return parent && aree.has(parent) ? parent : id;
    };
    const attuali = new Set([...aree].map((id) => iso(territoriale(id))));
    const capitale = iso(territoriale(info.capitale));
    const candidati = [];
    for (const voce of root.GD_BANDIERE_STORICHE || []) {
      if (!voce.minimo || !voce.sedi.includes(capitale) || !voce.regimi.includes(info.gov)) continue;
      const organizzazione = organizzazioni[voce.id];
      if (organizzazione && (!organizzazione.test(nome) ||
        (!info.union && !(voce.id === "unasur" && info.gov === "F")))) continue;
      if (voce.richiede?.some((id) => !attuali.has(id))) continue;
      const comuni = voce.membri.filter((id) => attuali.has(id)).length;
      const precisione = comuni / attuali.size;
      const copertura = comuni / voce.membri.length;
      const soglia = voce.precisioneMinima ?? (voce.membri.length === 2 ? 1 : 0.8);
      if (comuni < voce.minimo || precisione < soglia) continue;
      if (!organizzazione && !voce.continuita && copertura < 0.55) continue;
      candidati.push({ voce, comuni, precisione, copertura, voto: precisione + copertura - Number(!!voce.continuita) });
    }
    candidati.sort((a, b) => b.voto - a.voto || b.comuni - a.comuni);
    if (!candidati.length || candidati[0].voto === candidati[1]?.voto) return null;
    return candidati[0];
  }

  root.GD_BANDIERE_MATCH = { corrispondenza };
})(typeof window === "undefined" ? globalThis : window);
