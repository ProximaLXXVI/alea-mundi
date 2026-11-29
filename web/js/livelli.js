// Alea Mundi — esperienza e livelli dei profili (Andrea 25/11). Stesso file per server (API, stanze del Risiko) e sito.
// L'esperienza (XP) non si spende e non si compra: si guadagna giocando ed è separata da monete e influenza.
// Ogni livello sblocca carte del Risiko (Singleplayer e Multiplayer) o vantaggi estetici.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AM_LIVELLI = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // XP per azione (chiave → punti); tetto giornaliero contro chi gioca a ripetizione solo per salire
  const XP = {
    giorno: 20, // ritorno giornaliero
    puntata: 5, puntataVinta: 15, // Live: puntata fatta / vinta
    sostegno: 5, sostegnoVinto: 15, // Live: sostegno fatto / dal lato vincitore
    pronostico: 30, pronosticoCresciuto: 10, // pronostico giusto / impero scelto cresciuto
    turno: 3, partita: 20, vittoria: 60, vittoriaMulti: 100, // Risiko
  };
  const TETTO_GIORNO = 400;

  // XP totali indicizzati per livello. Da 2 a 10 restano le soglie dei profili esistenti.
  const SOGLIE = [0, 50, 100, 250, 500, 900, 1500, 2300, 3300, 4600, 6200, 8000, 10000];

  // cosa sblocca ogni livello: carte del Risiko, bandiera preimpostata in più, cornice in classifica
  const SBLOCCHI = {
    0: { carte: ["rinforzi", "paracadutisti", "sabotaggio", "tregua", "blocco", "raid", "milizia", "ponte"] },
    1: { carte: ["kamikaze", "mine"] },
    2: { carte: ["scudo", "ospedale"] },
    3: { carte: ["tiratore", "riservisti"] },
    4: { carte: ["blitz", "contraerea"] },
    5: { carte: ["gas", "economia"] },
    6: { carte: ["artiglieria", "incursori"] },
    7: { carte: ["diserzione", "spia"], bandiera: 5 },
    8: { carte: ["bombardiere", "centrale"] },
    9: { carte: ["lanciarazzi", "ordinefalso"], cornice: true },
    10: { carte: ["condottiero", "diga"] },
    11: { carte: ["predicatore", "tempesta"] },
    12: { carte: ["testata", "reduci"] },
  };
  const MAX = SOGLIE.length - 1;
  const POSTI_MAZZO = 8;
  // nomi per il profilo (le carte hanno anche il testo completo in web/js/potenza-motore.js)
  const NOMI = {
    rinforzi: ["Rinforzi", "Reinforcements"], scudo: ["Fortino", "Bunker"], tregua: ["Tregua lampo", "Flash truce"],
    sabotaggio: ["Sabotaggio", "Sabotage"], kamikaze: ["Kamikaze", "Kamikaze"], paracadutisti: ["Paracadutisti", "Paratroopers"],
    ponte: ["Ponte aereo", "Airlift"], blocco: ["Sbarramento", "Barricade"],
    bombardiere: ["Bombardiere strategico", "Strategic bomber"],
    raid: ["Raid aereo", "Air raid"], milizia: ["Milizia popolare", "Local militia"], mine: ["Mine nascoste", "Hidden mines"],
    ospedale: ["Ospedale da campo", "Field hospital"], tiratore: ["Tiratore scelto", "Sharpshooter"], riservisti: ["Riservisti", "Army reserve"],
    blitz: ["Guerra lampo", "Lightning offensive"], contraerea: ["Contraerea", "Anti-air tower"], gas: ["Gas tossico", "Toxic cloud"],
    economia: ["Economia di guerra", "War economy"], artiglieria: ["Batteria d’artiglieria", "Artillery battery"], incursori: ["Incursori", "Raiders"],
    diserzione: ["Diserzione", "Defection"], spia: ["Spia", "Spy"], centrale: ["Centrale elettrica", "Powerplant"],
    lanciarazzi: ["Lanciarazzi", "Rocket battery"], ordinefalso: ["Ordine falso", "False orders"], condottiero: ["Condottiero", "Commander"],
    diga: ["Diga", "Dam"], predicatore: ["Predicatore", "Preacher"], tempesta: ["Tempesta elettrica", "Electric storm"],
    testata: ["Testata nucleare", "Nuclear strike"], reduci: ["Reduci", "Veterans"],
  };
  // testo di cosa sblocca un livello (en = true per l'inglese)
  function testo(l, en) {
    const S = SBLOCCHI[l] || {}, i = en ? 1 : 0;
    const premi = [];
    if (S.carte) premi.push(S.carte.map((c) => NOMI[c][i]).join(", "));
    if (S.bandiera != null) premi.push(en ? "Extra preset flag" : "Bandiera preimpostata in più");
    if (S.cornice) premi.push(en ? "Leaderboard frame" : "Cornice in classifica");
    return premi.join(" · ");
  }

  function livello(xp) {
    const x = Math.max(0, Math.floor(Number(xp) || 0));
    let l = 0;
    while (l < MAX && x >= SOGLIE[l + 1]) l++;
    return l;
  }
  // carte disponibili a un livello
  function carte(l) {
    const out = [];
    for (let k = 0; k <= Math.min(MAX, l); k++) out.push(...SBLOCCHI[k].carte);
    return out;
  }
  const livelloCarta = (c) => { for (let k = 0; k <= MAX; k++) if (SBLOCCHI[k].carte.includes(c)) return k; return null; };
  const carteMazzo = (l, tutte = false) => carte(tutte ? MAX : l);
  function mazzoPredefinito(disponibili, preferite = []) {
    const consentite = preferite.filter((c) => disponibili.includes(c));
    return [...new Set([...consentite, ...disponibili])].slice(0, POSTI_MAZZO);
  }
  const mazzoValido = (mazzo, disponibili) => Array.isArray(mazzo) && mazzo.length === POSTI_MAZZO
    && new Set(mazzo).size === mazzo.length && mazzo.every((c) => disponibili.includes(c));
  // riepilogo per il profilo: livello, XP nel livello, quanto manca al successivo
  function stato(xp) {
    const x = Math.max(0, Math.floor(Number(xp) || 0)), l = livello(x);
    const da = SOGLIE[l], a = SOGLIE[l + 1] ?? null;
    return { xp: x, livello: l, max: MAX, da, a, manca: a == null ? 0 : a - x, carte: carte(l),
      bandiere: l >= 7 ? [SBLOCCHI[7].bandiera] : [], cornice: l >= 9 };
  }

  return { XP, TETTO_GIORNO, SOGLIE, SBLOCCHI, MAX, NOMI, POSTI_MAZZO, livello, carte, livelloCarta, carteMazzo, mazzoPredefinito, mazzoValido, stato, testo };
});
