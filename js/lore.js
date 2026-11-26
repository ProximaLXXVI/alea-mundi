// Alea Mundi — lore: ideologie al potere, rivendicazioni storiche e nomi dei regimi
// Il nome di un impero dipende da chi governa: un'Italia nazionalista che riprende le terre dell'Impero Romano
// diventa "Nuovo Impero Romano"; una Russia comunista con altri popoli diventa "Unione Sovietica".
(function () {
  const IDEO = {
    lib: { n: "Liberali", s: "liberale" },
    con: { n: "Conservatori", s: "conservatore" },
    soc: { n: "Socialdemocratici", s: "socialdemocratico" },
    naz: { n: "Nazionalisti", s: "nazionalista" },
    com: { n: "Comunisti", s: "comunista" },
    isl: { n: "Islamisti", s: "islamista", a: "gli" },
    mil: { n: "Militari", s: "militare" },
    mon: { n: "Monarchici", s: "monarchico" },
    tec: { n: "Tecnocrati", s: "tecnocratico" },
    teo: { n: "Clericali", s: "clericale" },
  };
  for (const k in IDEO) IDEO[k].a = IDEO[k].a || "i";
  // forma di governo (codici di politica.js)
  const GOVN = {
    R: "Repubblica democratica", F: "Repubblica federale", M: "Monarchia costituzionale", A: "Monarchia assoluta",
    I: "Repubblica islamica", E: "Emirato islamico", C: "Partito unico comunista", D: "Regime autoritario", G: "Giunta militare",
    O: "Repubblica oligarchica", V: "Monarchia feudale", K: "Impero multinazionale", T: "Teocrazia cristiana", L: "Califfato",
    B: "Confederazione tribale", N: "Regime fascista", Y: "Direttorio rivoluzionario", P: "Protettorato", H: "Tecnocrazia",
    Z: "Governo delle IA", S: "Corporatocrazia", W: "Democrazia diretta digitale", U: "Federazione mondiale",
  };
  // posizione politica (alleanze possibili tra governi vicini)
  const POS = { com: 0, soc: 1, lib: 2, tec: 2, con: 3, mon: 3, teo: 3, naz: 4, mil: 4 };

  // paesi a maggioranza musulmana (oltre alle aree araba, maghrebina, turca e iranica)
  const MUSLIM = new Set("PAK BGD AFG IDN MYS BRN MDV SOM SOL DJI SEN GMB MLI NER BFA GIN MRT TCD SDN COM KOS ALB BIH AZE ICH ETK KUR BAL CYN".split(" "));

  // nome di base quando un paese diventa comunista (nomi realmente esistiti)
  const COMNAME = {
    DEU: "Repubblica Democratica Tedesca", RUS: "Repubblica Socialista Federativa Sovietica Russa", ITA: "Repubblica Socialista Italiana",
    VNM: "Repubblica Socialista del Vietnam", CHN: "Repubblica Popolare Cinese", PRK: "Repubblica Popolare Democratica di Corea",
    KOR: "Repubblica Popolare di Corea", POL: "Repubblica Popolare di Polonia", HUN: "Repubblica Popolare d'Ungheria",
    ROU: "Repubblica Socialista di Romania", BGR: "Repubblica Popolare di Bulgaria", CZE: "Repubblica Socialista Cecoslovacca",
    ALB: "Repubblica Popolare Socialista d'Albania", SRB: "Repubblica Socialista di Serbia", MNG: "Repubblica Popolare Mongola",
    AFG: "Repubblica Democratica dell'Afghanistan", ETH: "Repubblica Democratica Popolare d'Etiopia", YEM: "Repubblica Democratica Popolare dello Yemen",
    AGO: "Repubblica Popolare dell'Angola", MOZ: "Repubblica Popolare del Mozambico", SOM: "Repubblica Democratica Somala",
    BEN: "Repubblica Popolare del Benin", COG: "Repubblica Popolare del Congo", LAO: "Repubblica Democratica Popolare del Laos",
    KHM: "Kampuchea Democratica", CUB: "Repubblica di Cuba", UKR: "Repubblica Socialista Sovietica Ucraina",
    BLR: "Repubblica Socialista Sovietica Bielorussa", FIN: "Repubblica Democratica Finlandese", GRC: "Repubblica Popolare Ellenica",
    ESP: "Repubblica Socialista Spagnola", FRA: "Comune di Francia", USA: "Repubblica Socialista Americana",
  };

  // Rivendicazioni storiche: k = paese fondatore; m = territori storici ("*" = qualsiasi); need = quanti ne servono (fondatore escluso)
  // n = nome secondo chi governa (naz/mon/mil/con/lib/soc/com/isl; "aut" = nazionalisti, monarchici e militari; "dem" = liberali, conservatori, socialdemocratici)
  // req = territori indispensabili; f = bandiera vera (chiavi di flags.js) per le stesse ideologie; com richiede il partito unico (governo C)
  const ROMA = "ESP PRT FRA GBR BEL CHE AUT HUN SVN HRV BIH SRB MNE ALB MKD GRC BGR ROU TUR CYP SYR LBN ISR PSX JOR EGY LBY TUN DZA MAR MLT SMR MCO AND LUX ARM GEO COS SAR PAD CAT".split(" ");
  const OTTO = "GRC BGR SRB BIH ALB MKD MNE KOS ROU HUN CYP CYN SYR LBN ISR PSX JOR IRQ KWT SAU YEM EGY LBY TUN DZA GEO ARM".split(" ");
  const RUSE = "FIN EST LVA LTU POL BLR UKR MDA GEO ARM AZE KAZ UZB TKM KGZ TJK TRN ABK OSS DNR LNR ART ALA".split(" ");
  const BRIT = "CAN AUS NZL IND PAK BGD LKA MMR ZAF KEN UGA TZA NGA GHA SLE GMB ZMB ZWE MWI BWA LSO SWZ EGY SDN IRL MLT CYP JAM BHS TTO BRB GUY BLZ MYS SGP BRN HKG FJI USA SCO WLS".split(" ");
  const SPAG = "MEX GTM SLV HND NIC CRI PAN CUB DOM PRI COL VEN ECU PER BOL CHL ARG URY PRY PHL PRT NLD BEL GNQ".split(" ");
  const FRAC = "DZA TUN MAR SEN MRT MLI NER BFA CIV GIN BEN TGO TCD CAF COG GAB CMR MDG DJI COM SYR LBN VNM LAO KHM HTI".split(" ");
  const NAPO = "BEL NLD LUX ITA DEU CHE HRV SVN MCO AND ESP POL".split(" ");
  const CLAIMS = [
    { id: "roma", k: "ITA", m: ROMA, need: 4, n: { aut: "Nuovo Impero Romano", con: "Nuovo Impero Romano" }, f: { aut: "h-ITA", con: "h-ITA" } },
    { id: "urss", k: "RUS", m: "*", need: 2, n: { com: "Unione Sovietica" }, f: { com: "u-sov" } },
    { id: "zar", k: "RUS", m: RUSE, need: 3, n: { aut: "Impero Russo", con: "Impero Russo" }, f: { aut: "h-RUS", con: "h-RUS" } },
    { id: "otto", k: "TUR", m: OTTO, need: 3, n: { aut: "Nuovo Impero Ottomano", isl: "Califfato Ottomano", con: "Nuovo Impero Ottomano" }, f: { aut: "h-TUR", isl: "h-TUR", con: "h-TUR" } },
    { id: "turan", k: "TUR", m: ["AZE", "TKM", "UZB", "KAZ", "KGZ", "CYN", "ETK"], need: 2, n: { naz: "Grande Turan" } },
    { id: "napo", k: "FRA", m: NAPO, need: 3, n: { aut: "Impero Francese", con: "Impero Francese" }, f: { aut: "h-FRA", con: "h-FRA" } },
    { id: "ufr", k: "FRA", m: FRAC, need: 3, n: { dem: "Unione Francese" } },
    { id: "brit", k: "GBR", m: BRIT, need: 3, n: { aut: "Impero Britannico", con: "Impero Britannico", lib: "Commonwealth Britannico", soc: "Commonwealth Britannico" } },
    { id: "spag", k: "ESP", m: SPAG, need: 3, n: { aut: "Impero Spagnolo", con: "Impero Spagnolo", lib: "Comunità Iberoamericana", soc: "Comunità Iberoamericana" }, f: { aut: "h-ESP", con: "h-ESP" } },
    { id: "port", k: "PRT", m: ["BRA", "AGO", "MOZ", "GNB", "CPV", "STP", "TLS", "MAC"], need: 2, n: { aut: "Impero Portoghese", con: "Impero Portoghese", lib: "Comunità Lusofona", soc: "Comunità Lusofona" }, f: { aut: "h-PRT", con: "h-PRT" } },
    { id: "reich", k: "DEU", m: ["POL", "FRA", "DNK", "LUX", "LTU"], need: 2, n: { mon: "Impero Tedesco", con: "Impero Tedesco", mil: "Impero Tedesco" }, f: { mon: "h-DEU", con: "h-DEU", mil: "h-DEU" } },
    { id: "kuk", k: "AUT", m: ["HUN", "CZE", "SVK", "SVN", "HRV", "BIH", "POL", "UKR", "ROU", "SRB", "MNE"], need: 2, req: ["HUN"], n: { aut: "Impero Austro-Ungarico", con: "Impero Austro-Ungarico", lib: "Confederazione Danubiana", soc: "Confederazione Danubiana" }, f: { aut: "h-AUT", con: "h-AUT" } },
    { id: "aus", k: "AUT", m: ["CZE", "SVK", "SVN", "HRV", "BIH", "POL", "UKR", "ROU", "SRB", "MNE", "ITA"], need: 2, n: { aut: "Impero d'Austria", con: "Impero d'Austria" } },
    { id: "hun", k: "HUN", m: ["SVK", "ROU", "HRV", "SRB", "UKR", "SVN", "AUT"], need: 2, n: { naz: "Grande Ungheria", mon: "Regno d'Ungheria", mil: "Grande Ungheria" } },
    { id: "srb", k: "SRB", m: ["BIH", "MNE", "MKD", "HRV", "KOS"], need: 2, n: { naz: "Grande Serbia", mil: "Grande Serbia" } },
    { id: "alb", k: "ALB", m: ["KOS", "MKD", "MNE"], need: 1, n: { naz: "Grande Albania", mil: "Grande Albania" } },
    { id: "bgr", k: "BGR", m: ["MKD", "GRC", "SRB", "ROU", "TUR"], need: 1, n: { naz: "Grande Bulgaria", mon: "Zarato di Bulgaria" } },
    { id: "biz", k: "GRC", m: ["TUR", "CYP", "CYN", "BGR", "MKD", "ALB", "SRB", "ITA", "EGY", "SYR", "LBN"], need: 3, n: { mon: "Impero Bizantino", con: "Impero Bizantino", naz: "Impero Bizantino" }, f: { mon: "h-GRC", con: "h-GRC", naz: "h-GRC" } },
    { id: "megali", k: "GRC", m: ["CYP", "CYN", "TUR", "ALB", "MKD", "BGR"], need: 1, n: { naz: "Grande Grecia", mil: "Grande Grecia" } },
    { id: "inter", k: "POL", m: ["LTU", "BLR", "UKR", "LVA", "EST", "CZE", "SVK", "HUN", "ROU"], need: 3, n: { naz: "Intermarium", con: "Intermarium", mil: "Intermarium" } },
    { id: "svea", k: "SWE", m: ["FIN", "EST", "LVA", "NOR", "DNK", "ALA"], need: 2, n: { aut: "Impero Svedese", con: "Impero Svedese" } },
    { id: "pers", k: "IRN", m: ["AFG", "TJK", "IRQ", "AZE", "ARM", "TKM", "UZB", "BHR", "KUR", "BAL", "GEO"], need: 3, n: { aut: "Impero Persiano", con: "Impero Persiano" }, f: { aut: "h-IRN", con: "h-IRN" } },
    { id: "egsud", k: "EGY", m: ["SDN", "SDS"], need: 1, req: ["SDN"], n: { mon: "Regno d'Egitto e del Sudan", naz: "Regno d'Egitto e del Sudan", con: "Regno d'Egitto e del Sudan" }, f: { mon: "h-EGY", naz: "h-EGY", con: "h-EGY" } },
    { id: "mar", k: "MAR", m: ["SAH", "MRT", "DZA", "MLI"], need: 1, n: { naz: "Grande Marocco", mon: "Grande Marocco", con: "Grande Marocco" } },
    { id: "som", k: "SOM", m: ["DJI", "ETH", "KEN"], need: 1, n: { naz: "Grande Somalia", mil: "Grande Somalia", isl: "Grande Somalia" } },
    { id: "eth", k: "ETH", m: ["ERI", "DJI", "SOM", "SOL"], need: 1, n: { mon: "Impero d'Etiopia", con: "Impero d'Etiopia", naz: "Impero d'Etiopia" }, f: { mon: "h-ETH", con: "h-ETH", naz: "h-ETH" } },
    { id: "jpn", k: "JPN", m: ["KOR", "PRK", "TWN", "CHN", "PHL", "IDN", "MMR", "VNM", "THA", "MYS", "SGP"], need: 2, n: { aut: "Impero del Giappone", con: "Impero del Giappone" } },
    { id: "mong", k: "MNG", m: ["CHN", "RUS", "KAZ", "KGZ", "UZB", "TKM", "IRN", "AFG", "KOR", "PRK", "TIB", "ETK"], need: 2, n: { aut: "Impero Mongolo", con: "Impero Mongolo" } },
    { id: "bharat", k: "IND", m: ["PAK", "BGD", "NPL", "BTN", "LKA", "MMR", "AFG", "MDV", "TIB"], need: 2, n: { naz: "India Indivisa", con: "India Indivisa" } },
    { id: "mex", k: "MEX", m: ["GTM", "SLV", "HND", "NIC", "CRI", "TEX", "CAL"], need: 2, n: { aut: "Impero Messicano", con: "Impero Messicano" }, f: { aut: "h-MEX", con: "h-MEX" } },
    { id: "syr", k: "SYR", m: ["LBN", "JOR", "PSX", "ISR", "IRQ", "CYP"], need: 2, n: { naz: "Grande Siria", mil: "Grande Siria" } },
    { id: "indo", k: "IDN", m: ["MYS", "BRN", "SGP", "TLS", "PHL"], need: 2, n: { naz: "Grande Indonesia", mil: "Grande Indonesia" } },
    { id: "thai", k: "THA", m: ["LAO", "KHM", "MMR", "MYS"], need: 2, n: { naz: "Grande Thailandia", mon: "Regno del Siam", mil: "Grande Thailandia" } },
    { id: "nam", k: "USA", m: ["CAN", "MEX"], need: 2, n: { lib: "Unione Nordamericana", soc: "Unione Nordamericana", con: "Unione Nordamericana" } },
    { id: "qing", k: "CHN", m: ["MNG", "TWN", "TIB", "ETK", "KOR", "PRK", "VNM", "KAZ", "KGZ"], need: 3, n: { mon: "Impero Qing", naz: "Impero Qing" }, f: { mon: "h-CHN", naz: "h-CHN" } },
  ];

  window.GD_LORE = { IDEO, GOVN, POS, MUSLIM, COMNAME, CLAIMS };
})();
