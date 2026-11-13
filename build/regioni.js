// Stati non riconosciuti (nr) e regioni indipendentiste (ind), ritagliati dal paese "madre".
// Per aggiungerne uno: copia una riga, cambia i campi e rilancia `node build.js`.
//   disp  = nome nel file aree contese Natural Earth (disp10.geojson, campo NAME_IT)
//   adm1  = { campo, valori } delle regioni amministrative (adm1.geojson) da unire
//   flag  = codice flag-icons (es. "gb-sct") oppure file Wikimedia ("wiki:Flag_of_X.svg"), anche più alternative
module.exports = [
  // --- Stati non riconosciuti / de facto ---
  { id: "TRN", n: "Transnistria", parent: "MDA", cat: "nr", pop: 465000, disp: "Transnistria", flag: ["wiki:Flag_of_Transnistria_(state).svg", "wiki:Flag_of_Transnistria.svg"] },
  { id: "ABK", n: "Abcasia", parent: "GEO", cat: "nr", pop: 245000, disp: "Abcasia", flag: ["wiki:Flag_of_the_Republic_of_Abkhazia.svg", "wiki:Flag_of_Abkhazia.svg"] },
  { id: "OSS", n: "Ossezia del Sud", parent: "GEO", cat: "nr", pop: 53000, disp: "Ossezia del Sud", flag: ["wiki:Flag_of_South_Ossetia.svg"] },
  { id: "ART", n: "Artsakh", parent: "AZE", cat: "nr", pop: 120000, disp: "Nagorno Karabakh", flag: ["wiki:Flag_of_Artsakh.svg", "wiki:Flag_of_Nagorno-Karabakh.svg"] },
  { id: "DNR", n: "Rep. Pop. di Doneck", parent: "UKR", cat: "nr", pop: 2300000, disp: "Repubblica Popolare di Doneck", flag: ["wiki:Flag_of_the_Donetsk_People's_Republic.svg", "wiki:Flag_of_Donetsk_People's_Republic.svg"] },
  { id: "LNR", n: "Rep. Pop. di Lugansk", parent: "UKR", cat: "nr", pop: 1500000, disp: "Repubblica Popolare di Lugansk", flag: ["wiki:Flag_of_the_Luhansk_People's_Republic.svg", "wiki:Flag_of_Luhansk_People's_Republic.svg"] },

  // --- Regioni indipendentiste ---
  { id: "SCO", n: "Scozia", parent: "GBR", cat: "ind", pop: 5450000, adm1: { campo: "geonunit", valori: ["Scotland"] }, flag: ["gb-sct"] },
  { id: "WLS", n: "Galles", parent: "GBR", cat: "ind", pop: 3130000, adm1: { campo: "geonunit", valori: ["Wales"] }, flag: ["gb-wls"] },
  { id: "CAT", n: "Catalogna", parent: "ESP", cat: "ind", pop: 7900000, adm1: { campo: "region", valori: ["Cataluña"] }, flag: ["wiki:Estelada_blava.svg", "es-ct"] },
  { id: "EUS", n: "Paesi Baschi", parent: "ESP", cat: "ind", pop: 2220000, adm1: { campo: "region", valori: ["País Vasco"] }, flag: ["es-pv"] },
  { id: "FLA", n: "Fiandre", parent: "BEL", cat: "ind", pop: 6800000, adm1: { campo: "region", valori: ["Flemish"] }, flag: ["wiki:Flag_of_Flanders.svg"] },
  { id: "COS", n: "Corsica", parent: "FRA", cat: "ind", pop: 350000, adm1: { campo: "region", valori: ["Corse"] }, flag: ["wiki:Flag_of_Corsica.svg"] },
  { id: "BRE", n: "Bretagna", parent: "FRA", cat: "ind", pop: 3400000, adm1: { campo: "region", valori: ["Bretagne"] }, flag: ["wiki:Flag_of_Brittany.svg", "wiki:Flag_of_Brittany_(Gwenn_ha_du).svg"] },
  { id: "PAD", n: "Padania", parent: "ITA", cat: "ind", pop: 27700000, adm1: { campo: "region", valori: ["Valle d'Aosta", "Piemonte", "Lombardia", "Trentino-Alto Adige", "Liguria", "Emilia-Romagna", "Veneto", "Friuli-Venezia Giulia"] }, flag: ["wiki:Flag_of_Padania.svg"] },
  { id: "SAR", n: "Sardegna", parent: "ITA", cat: "ind", pop: 1570000, adm1: { campo: "region", valori: ["Sardegna"] }, flag: ["wiki:Flag_of_Sardinia,_Italy.svg", "wiki:Flag_of_Sardinia.svg"] },
  { id: "KUR", n: "Kurdistan", parent: "IRQ", cat: "ind", pop: 6000000, adm1: { campo: "region", valori: ["Kurdistan"] }, flag: ["wiki:Flag_of_Kurdistan.svg"] },
  { id: "QUE", n: "Québec", parent: "CAN", cat: "ind", pop: 8900000, adm1: { campo: "name", valori: ["Québec"] }, flag: ["wiki:Flag_of_Quebec.svg"] },
  { id: "TIB", n: "Tibet", parent: "CHN", cat: "ind", pop: 3650000, adm1: { campo: "name", valori: ["Xizang"] }, flag: ["wiki:Flag_of_Tibet.svg"] },
  { id: "ETK", n: "Turkestan Orientale", parent: "CHN", cat: "ind", pop: 25900000, adm1: { campo: "name", valori: ["Xinjiang"] }, flag: ["wiki:Flag_of_East_Turkestan.svg", "wiki:Kokbayraq_flag.svg"] },
  { id: "BIA", n: "Biafra", parent: "NGA", cat: "ind", pop: 22000000, adm1: { campo: "name", valori: ["Abia", "Anambra", "Ebonyi", "Enugu", "Imo"] }, flag: ["wiki:Flag_of_Biafra.svg"] },
  { id: "AMB", n: "Ambazonia", parent: "CMR", cat: "ind", pop: 3500000, adm1: { campo: "name", valori: ["Nord-Ouest", "Sud-Ouest"] }, flag: ["wiki:Flag_of_Ambazonia.svg"] },
  { id: "CAB", n: "Cabinda", parent: "AGO", cat: "ind", pop: 720000, adm1: { campo: "name", valori: ["Cabinda"] }, flag: ["wiki:Flag_of_Cabinda.svg", "wiki:Flag_of_the_Republic_of_Cabinda.svg"] },
  { id: "BOU", n: "Bougainville", parent: "PNG", cat: "ind", pop: 300000, adm1: { campo: "name", valori: ["North Solomons"] }, flag: ["wiki:Flag_of_Bougainville.svg"] },
  { id: "ZAN", n: "Zanzibar", parent: "TZA", cat: "ind", pop: 1900000, adm1: { campo: "name", valori: ["Zanzibar South and Central", "Kaskazini-Unguja", "Zanzibar West", "Kusini-Pemba", "Kaskazini-Pemba"] }, flag: ["wiki:Flag_of_Zanzibar.svg"] },
  { id: "ICH", n: "Ichkeria", parent: "RUS", cat: "ind", pop: 1500000, adm1: { campo: "name", valori: ["Chechnya"] }, flag: ["wiki:Flag_of_the_Chechen_Republic_of_Ichkeria.svg", "wiki:Flag_of_Chechen_Republic_of_Ichkeria.svg"] },
  { id: "BAL", n: "Belucistan", parent: "PAK", cat: "ind", pop: 14900000, adm1: { campo: "name", valori: ["Baluchistan"] }, flag: ["wiki:Flag_of_Free_Balochistan.svg", "wiki:Flag_of_Balochistan.svg"] },
  { id: "TEX", n: "Texas", parent: "USA", cat: "ind", pop: 30000000, adm1: { campo: "name", valori: ["Texas"] }, flag: ["wiki:Flag_of_Texas.svg"] },
  { id: "CAL", n: "California", parent: "USA", cat: "ind", pop: 39000000, adm1: { campo: "name", valori: ["California"] }, flag: ["wiki:Flag_of_California.svg"] },
  { id: "HAW", n: "Hawaii", parent: "USA", cat: "ind", pop: 1440000, adm1: { campo: "name", valori: ["Hawaii"] }, flag: ["wiki:Flag_of_Hawaii.svg"] },
  { id: "ALA", n: "Alaska", parent: "USA", cat: "ind", pop: 733000, adm1: { campo: "name", valori: ["Alaska"] }, flag: ["wiki:Flag_of_Alaska.svg"] },
  { id: "WAU", n: "Australia Occidentale", parent: "AUS", cat: "ind", pop: 2800000, adm1: { campo: "name", valori: ["Western Australia"] }, flag: ["wiki:Flag_of_Western_Australia.svg"] },

  // --- Territori d'oltremare ed exclave: pezzi lontani o staccati che prima facevano parte del territorio del paese madre ---
  // (così conquistare la Guyana francese non vuol dire conquistare anche la Francia europea)
  { id: "GUF", n: "Guyana francese", parent: "FRA", cat: "dep", pop: 300000, adm1: { campo: "geonunit", valori: ["French Guiana"] }, flag: ["fr"] },
  { id: "MTQ", n: "Martinica", parent: "FRA", cat: "dep", pop: 360000, adm1: { campo: "geonunit", valori: ["Martinique"] }, flag: ["fr"] },
  { id: "GLP", n: "Guadalupa", parent: "FRA", cat: "dep", pop: 380000, adm1: { campo: "geonunit", valori: ["Guadeloupe"] }, flag: ["fr"] },
  { id: "REU", n: "Riunione", parent: "FRA", cat: "dep", pop: 870000, adm1: { campo: "geonunit", valori: ["Reunion"] }, flag: ["fr"] },
  { id: "MYT", n: "Mayotte", parent: "FRA", cat: "dep", pop: 310000, adm1: { campo: "geonunit", valori: ["Mayotte"] }, flag: ["fr"] },
  { id: "CNR", n: "Canarie", parent: "ESP", cat: "dep", pop: 2200000, adm1: { campo: "region", valori: ["Canary Is."] }, flag: ["es"] },
  { id: "CEU", n: "Ceuta e Melilla", parent: "ESP", cat: "dep", pop: 170000, adm1: { campo: "name", valori: ["Ceuta", "Melilla"] }, flag: ["es"] },
  { id: "AZR", n: "Azzorre", parent: "PRT", cat: "dep", pop: 240000, adm1: { campo: "geonunit", valori: ["Azores"] }, flag: ["pt"] },
  { id: "MDR", n: "Madeira", parent: "PRT", cat: "dep", pop: 250000, adm1: { campo: "geonunit", valori: ["Madeira"] }, flag: ["pt"] },
  { id: "BES", n: "Caraibi olandesi", parent: "NLD", cat: "dep", pop: 27000, adm1: { campo: "name", valori: ["Bonaire", "St. Eustatius", "Saba"] }, flag: ["bq", "nl"] },
  { id: "KGD", n: "Kaliningrad", parent: "RUS", cat: "dep", pop: 1000000, adm1: { campo: "name", valori: ["Kaliningrad"] }, flag: ["ru"] },
  { id: "NAX", n: "Naxçıvan", parent: "AZE", cat: "dep", pop: 460000, adm1: { campo: "region", valori: ["Naxçıvan Autonomous Republic"] }, flag: ["az"] },
  { id: "MUS", n: "Musandam", parent: "OMN", cat: "dep", pop: 50000, adm1: { campo: "name", valori: ["Musandam"] }, flag: ["om"] },
];
