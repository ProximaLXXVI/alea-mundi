// Alea Mundi — governi, aree culturali e unioni storiche reali (nomi e bandiere realistici degli imperi)
// Governi: R repubblica democratica · F repubblica federale · M monarchia costituzionale · A monarchia assoluta
//          I repubblica islamica · E emirato islamico · C partito unico comunista · D regime autoritario · G giunta militare
// Nuovi (26/11/2026): O repubblica oligarchica · V monarchia feudale · K impero multinazionale · T teocrazia cristiana
//          L califfato · B confederazione tribale · N regime fascista · Y direttorio rivoluzionario · P protettorato
//          H tecnocrazia · Z governo delle IA · S corporatocrazia · W democrazia diretta digitale · U federazione mondiale
(function () {
  // Scheda di ogni governo. dem: 1 democratico, 0.5 in parte (elezioni ristrette), 0 no.
  // fam: famiglia per affinità e alleanze (dem, mon, isl, com, aut, teo, fut, tri, pro). ideo: ideologia fissata dal regime (null = la decidono le elezioni).
  // stab: correzione della stabilità di fondo. noCoup: niente colpi di stato. temp: forma transitoria (dopo un po' cambia da sola).
  const GOVS = {
    R: { n: "Repubblica democratica", dem: 1, fam: "dem", ideo: null, stab: 0 },
    F: { n: "Repubblica federale", dem: 1, fam: "dem", ideo: null, stab: 0 },
    M: { n: "Monarchia costituzionale", dem: 1, fam: "mon", ideo: null, stab: 2 },
    A: { n: "Monarchia assoluta", dem: 0, fam: "mon", ideo: "mon", stab: 0 },
    I: { n: "Repubblica islamica", dem: 0, fam: "isl", ideo: "isl", stab: 0 },
    E: { n: "Emirato islamico", dem: 0, fam: "isl", ideo: "isl", stab: 0 },
    C: { n: "Partito unico comunista", dem: 0, fam: "com", ideo: "com", stab: 0 },
    D: { n: "Regime autoritario", dem: 0, fam: "aut", ideo: null, stab: 0 },
    G: { n: "Giunta militare", dem: 0, fam: "aut", ideo: "mil", stab: -4 },
    O: { n: "Repubblica oligarchica", dem: 0.5, fam: "dem", ideo: "con", stab: 0 },
    V: { n: "Monarchia feudale", dem: 0, fam: "mon", ideo: "mon", stab: -10 },
    K: { n: "Impero multinazionale", dem: 0, fam: "mon", ideo: "mon", stab: -4 },
    T: { n: "Teocrazia cristiana", dem: 0, fam: "teo", ideo: "teo", stab: 8 },
    L: { n: "Califfato", dem: 0, fam: "isl", ideo: "isl", stab: 0 },
    B: { n: "Confederazione tribale", dem: 0, fam: "tri", ideo: null, stab: -12 },
    N: { n: "Regime fascista", dem: 0, fam: "aut", ideo: "naz", stab: 0 },
    Y: { n: "Direttorio rivoluzionario", dem: 0, fam: "aut", ideo: null, stab: -10, temp: 1 },
    P: { n: "Protettorato", dem: 0, fam: "pro", ideo: null, stab: 0 },
    H: { n: "Tecnocrazia", dem: 0.5, fam: "dem", ideo: "tec", stab: 8 },
    Z: { n: "Governo delle IA", dem: 0, fam: "fut", ideo: "tec", stab: 12, noCoup: 1 },
    S: { n: "Corporatocrazia", dem: 0, fam: "fut", ideo: "lib", stab: 0 },
    W: { n: "Democrazia diretta digitale", dem: 1, fam: "dem", ideo: null, stab: 0 },
    U: { n: "Federazione mondiale", dem: 1, fam: "dem", ideo: null, stab: 8 },
  };
  // famiglie che vanno d'accordo (oltre alla stessa famiglia)
  const FRIENDS = { dem: ["mon", "fut"], mon: ["dem", "teo"], fut: ["dem"], teo: ["mon"], aut: [], com: [], isl: [], tri: [], pro: [] };
  const govInfo = (g) => GOVS[g] || GOVS.R;
  const isDem = (g) => govInfo(g).dem >= 0.5; // per elezioni e logiche "democratiche" basta un voto ristretto
  const affine = (a, b) => { const x = govInfo(a).fam, y = govInfo(b).fam; return x === y || (FRIENDS[x] || []).includes(y); };
  const g = (s) => { const o = {}; for (const part of s.trim().split(/\s+/)) { const [k, ids] = part.split(":"); for (const id of ids.split(",")) o[id] = k; } return o; };

  const GOV = g(`
    F:USA,DEU,AUT,CHE,BRA,MEX,ARG,IND,NGA,PAK,ETH,BIH,IRQ,SOM,FSM,ARE
    M:GBR,ESP,NLD,BEL,LUX,LIE,MCO,AND,NOR,SWE,DNK,JPN,THA,KHM,CAN,AUS,NZL,JAM,BHS,BLZ,PNG,SLB,TUV,ATG,KNA,LCA,VCT,GRD,MAR,JOR,BTN,LSO,MYS,TON
    A:SAU,OMN,QAT,BHR,BRN,SWZ,KWT
    I:IRN E:AFG
    C:CHN,VNM,LAO,CUB,PRK
    D:RUS,BLR,TKM,TJK,UZB,KAZ,KGZ,AZE,TUR,EGY,ERI,DJI,NIC,VEN,SLV,TCD,CMR,GNQ,COG,UGA,RWA,BDI,ZWE,TGO,CAF,SDS,DZA,TUN,SYR,LBY,GEO,TRN,OSS,DNR,LNR,COD
    G:MMR,MLI,BFA,NER,GIN,SDN,MDG,GNB,GAB
  `);

  // aree culturali (per i nomi delle unioni e per le guerre civili)
  const CULT = g(`
    ar:SYR,LBN,JOR,IRQ,KWT,SAU,YEM,OMN,ARE,QAT,BHR,PSX,EGY,SDN
    mg:MAR,DZA,TUN,LBY,MRT,SAH
    tr:TUR,AZE,CYN,TKM,UZB,KAZ,KGZ,ETK
    ir:IRN,AFG,TJK,KUR,BAL
    ca:GEO,ARM,ABK,OSS,ART,ICH
    se:RUS,UKR,BLR,DNR,LNR,TRN
    sw:POL,CZE,SVK
    ss:SRB,HRV,BIH,SVN,MKD,MNE,BGR
    bal:EST,LVA,LTU
    nor:SWE,NOR,DNK,FIN,ISL,FRO,ALD,GRL
    ger:DEU,AUT,CHE,LIE,LUX,NLD,BEL,FLA
    lat:ITA,FRA,ESP,PRT,MCO,AND,SMR,ROU,MDA,COS,SAR,PAD,CAT,EUS,BRE,MLT
    gr:GRC,CYP alb:ALB,KOS hu:HUN isr:ISR
    ang:GBR,IRL,USA,CAN,AUS,NZL,SCO,WLS,IMN,JEY,GGY,TEX,CAL,HAW,ALA,WAU,GIB,BMU,FLK,NFK,SHN
    fr:QUE,SPM,NCL,PYF,WLF,MAF,BLM
    lah:MEX,GTM,SLV,HND,NIC,CRI,PAN,CUB,DOM,PRI,COL,VEN,ECU,PER,BOL,CHL,ARG,URY,PRY
    bra:BRA
    car:JAM,TTO,BRB,GRD,LCA,VCT,DMA,ATG,KNA,BHS,HTI,BLZ,GUY,SUR,MSR,AIA,VGB,VIR,CYM,TCA,CUW,ABW,SXM
    waf:SEN,GMB,GNB,GIN,SLE,LBR,CIV,GHA,TGO,BEN,NGA,BFA,MLI,NER,CPV,BIA
    caf:CMR,TCD,CAF,GAB,GNQ,COG,COD,STP,AGO,CAB,AMB
    eaf:KEN,UGA,TZA,RWA,BDI,SDS,ZAN
    hrn:ETH,ERI,DJI,SOM,SOL
    saf:ZAF,NAM,BWA,ZWE,ZMB,MWI,MOZ,LSO,SWZ,MDG,COM,MRI,SYC
    sa:IND,PAK,BGD,NPL,BTN,LKA,MDV,IOT
    sin:CHN,TWN,HKG,MAC,TIB mon:MNG kor:KOR,PRK jp:JPN
    sea:VNM,LAO,KHM,THA,MMR
    mal:MYS,SGP,BRN,IDN,PHL,TLS
    oce:PNG,FJI,SLB,VUT,BOU,KIR,MHL,FSM,NRU,PLW,TUV,WSM,TON,COK,NIU,ASM,GUM,MNP
  `);

  // Unioni realmente esistite (o proposte ufficialmente). m = membri; need = quanti servono (fondatore compreso);
  // founders = solo questi paesi possono crearla; req = membri indispensabili (l'unione esiste solo se ci sono tutti); flag: "u-ID" scaricata da Wikimedia, "=XXX" bandiera del paese XXX, null = resta quella del fondatore.
  const UNIONS = [
    { id: "sov", n: "Unione Sovietica", m: ["RUS", "UKR", "BLR", "KAZ", "UZB", "TKM", "KGZ", "TJK", "GEO", "ARM", "AZE", "MDA", "EST", "LVA", "LTU"], need: 4, founders: ["RUS"], gov: "C", wiki: ["Flag_of_the_Soviet_Union.svg"] },
    { id: "eur", n: "Unione Eurasiatica", m: ["RUS", "UKR", "BLR", "KAZ", "UZB", "TKM", "KGZ", "TJK", "GEO", "ARM", "AZE", "MDA", "EST", "LVA", "LTU"], need: 4, founders: ["RUS"], flag: null },
    { id: "rusbel", n: "Stato dell'Unione di Russia e Bielorussia", m: ["RUS", "BLR"], need: 2, founders: ["RUS", "BLR"], wiki: ["Flag_of_the_Union_State.svg"] },
    { id: "far", n: "Federazione delle Repubbliche Arabe", m: ["EGY", "SYR", "LBY"], need: 3, wiki: ["Flag_of_Syria_(1972–1980).svg"] },
    { id: "rau3", n: "Repubblica Araba Unita", m: ["IRQ", "SYR", "EGY"], need: 3, founders: ["IRQ"], wiki: ["Flag_of_Iraq_(1963–1991).svg"] },
    { id: "rau", n: "Repubblica Araba Unita", m: ["EGY", "SYR"], need: 2, wiki: ["Flag_of_the_United_Arab_Republic.svg"] },
    { id: "arabfed", n: "Federazione Araba", m: ["IRQ", "JOR"], need: 2, wiki: ["Flag_of_the_Arab_Federation.svg"] },
    { id: "gulf", n: "Unione del Golfo", m: ["SAU", "ARE", "QAT", "BHR", "KWT", "OMN"], need: 3, wiki: ["Flag_of_the_Cooperation_Council_for_the_Arab_States_of_the_Gulf.svg"] },
    { id: "maghreb", n: "Unione del Maghreb Arabo", m: ["MAR", "DZA", "TUN", "LBY", "MRT", "SAH"], need: 3, wiki: ["Flag_of_Arab_Maghreb_Union.svg"] },
    { id: "nilo", n: "Regno d'Egitto e del Sudan", m: ["EGY", "SDN", "SDS"], need: 2, req: ["SDN"], founders: ["EGY"], gov: "M", flag: "h-EGY" },
    { id: "nilo2", n: "Unione della Valle del Nilo", m: ["EGY", "SDN", "SDS"], need: 2, req: ["SDN"], founders: ["EGY"], flag: null },
    { id: "yugoC", founders: ["SRB", "HRV", "BIH", "SVN", "MKD", "MNE"], req: ["SRB"], n: "Repubblica Socialista Federale di Jugoslavia", m: ["SRB", "HRV", "BIH", "SVN", "MKD", "MNE", "KOS"], need: 3, gov: "C", wiki: ["Flag_of_Yugoslavia_(1946-1992).svg"] },
    { id: "yugoM", founders: ["SRB", "HRV", "BIH", "SVN", "MKD", "MNE"], req: ["SRB"], n: "Regno di Jugoslavia", m: ["SRB", "HRV", "BIH", "SVN", "MKD", "MNE", "KOS"], need: 3, gov: "M", wiki: ["Flag_of_the_Kingdom_of_Yugoslavia.svg"] },
    { id: "yugo", founders: ["SRB", "HRV", "BIH", "SVN", "MKD", "MNE"], req: ["SRB"], n: "Repubblica Federale di Jugoslavia", m: ["SRB", "HRV", "BIH", "SVN", "MKD", "MNE", "KOS"], need: 3, wiki: ["Flag_of_Serbia_and_Montenegro.svg"] },
    { id: "scg", n: "Serbia e Montenegro", m: ["SRB", "MNE"], need: 2, wiki: ["Flag_of_Serbia_and_Montenegro.svg"] },
    { id: "csk", n: "Cecoslovacchia", m: ["CZE", "SVK"], need: 2, flag: "=CZE" },
    { id: "auhu", n: "Austria-Ungheria", m: ["AUT", "HUN", "CZE", "SVK", "HRV", "SVN", "BIH"], need: 2, founders: ["AUT", "HUN"], req: ["AUT", "HUN"], flag: "h-AUT" },
    { id: "plc", n: "Confederazione Polacco-Lituana", m: ["POL", "LTU", "BLR", "UKR", "LVA"], need: 2, founders: ["POL", "LTU"], req: ["POL", "LTU"], wiki: ["Flag_of_the_Polish-Lithuanian_Commonwealth_(2-3).svg"] },
    { id: "kalmar", n: "Unione di Kalmar", m: ["DNK", "SWE", "NOR", "FIN", "ISL"], need: 3, founders: ["DNK", "SWE", "NOR"], req: ["DNK"], wiki: ["Flag_of_the_Kalmar_Union.svg"] },
    { id: "svno", n: "Regni Uniti di Svezia e Norvegia", m: ["SWE", "NOR"], need: 2, wiki: ["Swedish_civil_ensign_(1844–1905).svg"] },
    { id: "dano", n: "Danimarca-Norvegia", m: ["DNK", "NOR", "ISL", "FRO", "GRL"], need: 2, founders: ["DNK"], flag: "=DNK" },
    { id: "nl1815", n: "Regno Unito dei Paesi Bassi", m: ["NLD", "BEL", "LUX", "FLA"], need: 2, founders: ["NLD", "BEL"], req: ["NLD"], flag: "=NLD" },
    { id: "germ", n: "Confederazione Germanica", m: ["DEU", "AUT", "LIE", "LUX", "CHE"], need: 3, founders: ["DEU", "AUT"], req: ["DEU", "AUT"], flag: "=DEU" },
    { id: "iberia", n: "Unione Iberica", m: ["ESP", "PRT", "AND"], need: 2, founders: ["ESP", "PRT"], req: ["ESP", "PRT"], flag: "h-ESP" },
    { id: "ptbr", n: "Regno Unito di Portogallo, Brasile e Algarve", m: ["PRT", "BRA"], need: 2, wiki: ["Flag_of_the_United_Kingdom_of_Portugal,_Brazil,_and_the_Algarves.svg"] },
    { id: "ukgbi", n: "Regno Unito di Gran Bretagna e Irlanda", m: ["GBR", "IRL"], need: 2, founders: ["GBR"], flag: "=GBR" },
    { id: "romare", n: "Grande Romania", m: ["ROU", "MDA", "TRN"], need: 2, founders: ["ROU"], req: ["MDA"], flag: "=ROU" },
    { id: "gcol", n: "Gran Colombia", m: ["COL", "VEN", "ECU", "PAN"], need: 2, founders: ["COL", "VEN", "ECU"], req: ["COL"], wiki: ["Flag_of_Gran_Colombia.svg"] },
    { id: "cam", n: "Repubblica Federale del Centro America", m: ["GTM", "SLV", "HND", "NIC", "CRI"], need: 3, wiki: ["Flag_of_the_Federal_Republic_of_Central_America.svg"] },
    { id: "perbol", n: "Confederazione Perù-Boliviana", m: ["PER", "BOL"], need: 2, wiki: ["Flag_of_the_Peru-Bolivian_Confederation.svg"] },
    { id: "plata", n: "Province Unite del Río de la Plata", m: ["ARG", "URY", "PRY", "BOL"], need: 2, founders: ["ARG"], wiki: ["Flag_of_Argentina_(1816).svg"] },
    { id: "wif", founders: ["JAM", "TTO", "BRB"], n: "Federazione delle Indie Occidentali", m: ["JAM", "TTO", "BRB", "GRD", "LCA", "VCT", "DMA", "ATG", "KNA", "MSR", "AIA"], need: 3, wiki: ["Flag_of_the_West_Indies_Federation.svg"] },
    { id: "malifed", n: "Federazione del Mali", m: ["SEN", "MLI"], need: 2, wiki: ["Mali-Federation-Flag.png"] },
    { id: "aes", n: "Confederazione degli Stati del Sahel", m: ["MLI", "BFA", "NER"], need: 2, wiki: ["local:aes.svg"] },
    { id: "uas", n: "Unione degli Stati Africani", m: ["GHA", "GIN", "MLI"], need: 2, founders: ["GHA", "GIN"], flag: null },
    { id: "senegambia", n: "Confederazione di Senegambia", m: ["SEN", "GMB"], need: 2, flag: "=SEN" },
    { id: "eaf", n: "Federazione dell'Africa Orientale", m: ["KEN", "UGA", "TZA", "RWA", "BDI", "SDS"], need: 3, flag: null },
    { id: "ethe", n: "Federazione di Etiopia ed Eritrea", m: ["ETH", "ERI"], need: 2, flag: "=ETH" },
    { id: "somali", n: "Repubblica Somala", m: ["SOM", "SOL"], need: 2, founders: ["SOM", "SOL"], flag: "=SOM" },
    { id: "koryo", n: "Repubblica Confederale Democratica di Koryo", m: ["KOR", "PRK"], need: 2, founders: ["PRK"], wiki: ["Unification_flag_of_Korea.svg"] },
    { id: "korea", n: "Corea", m: ["KOR", "PRK"], need: 2, founders: ["KOR"], wiki: ["Unification_flag_of_Korea.svg"] },
    { id: "roc", n: "Repubblica di Cina", m: ["TWN", "CHN"], need: 2, founders: ["TWN"], flag: "=TWN" },
    { id: "indocina", n: "Federazione Indocinese", m: ["VNM", "LAO", "KHM"], need: 2, founders: ["VNM"], flag: null },
    { id: "maphilindo", n: "Maphilindo", m: ["MYS", "IDN", "PHL"], need: 3, flag: null },
    { id: "malaysia", n: "Malaysia", m: ["MYS", "SGP"], need: 2, founders: ["SGP"], flag: "=MYS" },
    { id: "pak", n: "Pakistan", m: ["PAK", "BGD"], need: 2, founders: ["PAK"], flag: "=PAK" },
    { id: "turk", n: "Unione degli Stati Turchi", m: ["TUR", "AZE", "KAZ", "UZB", "TKM", "KGZ", "CYN"], need: 3, founders: ["TUR", "AZE", "KAZ", "UZB"], wiki: ["Flag_of_the_Organization_of_Turkic_States.svg"] },
    { id: "australasia", n: "Federazione d'Australasia", m: ["AUS", "NZL", "FJI"], need: 2, founders: ["AUS", "NZL"], req: ["AUS", "NZL"], flag: null },
  ];

  // Imperi su larga scala: bandiere reali delle grandi unioni di popoli (usate solo dai governi adatti)
  const BLOCS = {
    eu: { n: "Stati Uniti d'Europa", wiki: ["Flag_of_Europe.svg"] },
    af: { n: "Stati Uniti d'Africa", wiki: ["Flag_of_the_African_Union.svg"] },
    arab: { wiki: ["Flag_of_Hejaz_(1917).svg"] },
  };

  // aree per i nomi geografici (sottoregione di Natural Earth → "del Nord Africa")
  const SUB = {
    "Northern America": "del Nord America", "Central America": "del Centro America", Caribbean: "dei Caraibi", "South America": "del Sud America",
    "Western Europe": "dell'Europa Occidentale", "Northern Europe": "del Nord Europa", "Southern Europe": "del Mediterraneo", "Eastern Europe": "dell'Europa Orientale",
    "Western Asia": "del Medio Oriente", "Central Asia": "dell'Asia Centrale", "Southern Asia": "dell'Asia Meridionale", "Eastern Asia": "dell'Asia Orientale", "South-Eastern Asia": "del Sud-Est Asiatico",
    "Northern Africa": "del Nord Africa", "Western Africa": "dell'Africa Occidentale", "Middle Africa": "dell'Africa Centrale", "Eastern Africa": "dell'Africa Orientale", "Southern Africa": "dell'Africa Australe",
    "Australia and New Zealand": "d'Australasia", Melanesia: "d'Oceania", Micronesia: "d'Oceania", Polynesia: "d'Oceania",
  };
  const CONT = { Europe: "d'Europa", Asia: "d'Asia", Africa: "d'Africa", "North America": "del Nord America", "South America": "del Sud America", Oceania: "d'Oceania" };

  // Forme costituzionali: lo stesso stato conserva il nome tra elezioni e conquiste minori.
  const TITLES = {
    M: ["Regno", "Corona", "Regno costituzionale"],
    A: ["Impero", "Corona imperiale", "Regno sovrano"],
    R: ["Repubblica", "Repubblica costituzionale", "Repubblica parlamentare"],
    F: ["Federazione", "Confederazione", "Repubblica federale", "Stati Uniti", "Comunità federale"],
    D: ["Stato", "Stato nazionale", "Stato unitario", "Direttorio"],
    G: ["Consiglio militare", "Giunta", "Direttorio militare"],
    C: ["Repubblica popolare", "Repubblica socialista", "Unione delle repubbliche socialiste", "Repubblica dei lavoratori"],
    I: ["Repubblica islamica", "Repubblica islamica federale"],
    E: ["Emirato islamico", "Emirato"],
    O: ["Serenissima Repubblica", "Repubblica patrizia", "Signoria"],
    V: ["Regno feudale", "Granducato", "Principato"],
    K: ["Impero", "Impero dei popoli", "Duplice Monarchia"],
    T: ["Stato della Chiesa", "Teocrazia", "Santa Repubblica"],
    L: ["Califfato", "Califfato islamico"],
    B: ["Confederazione tribale", "Lega dei clan", "Consiglio delle tribù"],
    N: ["Stato fascista", "Stato corporativo", "Regime nazionale"],
    Y: ["Direttorio", "Comitato di salute pubblica", "Consolato"],
    P: ["Protettorato", "Territorio sotto tutela", "Amministrazione fiduciaria"],
    H: ["Tecnocrazia", "Repubblica tecnocratica", "Consiglio degli esperti"],
    Z: ["Stato algoritmico", "Governo delle IA", "Amministrazione automatica"],
    S: ["Compagnia", "Corporazione sovrana", "Stato-azienda"],
    W: ["Democrazia digitale", "Repubblica in rete", "Assemblea digitale"],
    U: ["Federazione mondiale"],
  };
  const PACTS = {
    M: ["Regno Unito", "Unione delle Corone", "Regno federale"],
    A: ["Corona Unita", "Regno Unito", "Unione dinastica"],
    R: ["Repubblica Unita", "Unione repubblicana", "Comunità costituzionale"],
    F: ["Federazione", "Confederazione", "Stati Federati", "Unione federale", "Comunità federale"],
    D: ["Stato Unito", "Unione nazionale", "Direttorio confederato"],
    G: ["Consiglio militare congiunto", "Direttorio militare", "Amministrazione militare"],
    C: ["Unione delle repubbliche socialiste", "Federazione popolare", "Repubblica socialista federale"],
    I: ["Unione islamica", "Federazione di repubbliche islamiche", "Repubblica islamica federale"],
    E: ["Federazione di emirati", "Unione degli emirati", "Emirati Uniti"],
    O: ["Lega delle repubbliche", "Signorie Unite"],
    V: ["Regni Uniti", "Corona feudale"],
    K: ["Impero Unito", "Monarchia dei popoli"],
    T: ["Lega cristiana", "Stati della Chiesa Uniti"],
    L: ["Califfato Unito", "Califfato"],
    B: ["Confederazione delle tribù", "Lega dei clan"],
    N: ["Asse", "Patto nazionale"],
    Y: ["Direttorio Unito", "Comitato rivoluzionario congiunto"],
    P: ["Protettorati Uniti", "Amministrazione congiunta"],
    H: ["Unione tecnocratica", "Consiglio tecnico congiunto"],
    Z: ["Rete di governo", "Unione algoritmica"],
    S: ["Consorzio", "Compagnie Unite"],
    W: ["Rete democratica", "Assemblea digitale unita"],
    U: ["Federazione mondiale"],
  };
  const BREAKAWAY = {
    R: ["Repubblica libera", "Consiglio costituente", "Repubblica provvisoria", "Governo di transizione"],
    G: ["Giunta provvisoria", "Consiglio militare provvisorio", "Comando territoriale"],
    D: ["Direttorio nazionale", "Governo di salvezza nazionale", "Consiglio nazionale"],
  };
  const WORLD = {
    M: ["Corona della Terra", "Regno costituzionale della Terra"],
    A: ["Impero della Terra", "Corona imperiale dei continenti", "Impero intercontinentale"],
    R: ["Repubblica della Terra", "Repubblica mondiale", "Comunità dei continenti"],
    F: ["Federazione della Terra", "Stati Uniti della Terra", "Confederazione mondiale", "Unione federale dei continenti"],
    D: ["Direttorio mondiale", "Stato unitario della Terra"],
    G: ["Direttorio militare mondiale", "Comando unificato dei continenti"],
    C: ["Repubblica socialista mondiale", "Unione mondiale delle repubbliche popolari"],
    I: ["Unione mondiale delle repubbliche islamiche", "Repubblica islamica intercontinentale"],
    E: ["Unione degli emirati della Terra", "Emirato intercontinentale"],
    O: ["Signoria della Terra"], V: ["Regno feudale della Terra"], K: ["Impero dei popoli della Terra"], T: ["Teocrazia universale"],
    L: ["Califfato universale"], B: ["Confederazione dei popoli della Terra"], N: ["Stato universale"], Y: ["Direttorio mondiale"],
    P: ["Amministrazione mondiale"], H: ["Tecnocrazia mondiale"], Z: ["Governo planetario delle IA"], S: ["Compagnia della Terra"],
    W: ["Assemblea digitale della Terra"], U: ["Federazione mondiale"],
  };
  const AREAS = [
    { label: "del Corno d'Africa", ids: "ETH ERI DJI SOM SOL", min: 3 },
    { label: "del Maghreb", ids: "MAR DZA TUN LBY MRT SAH", min: 4 },
    { label: "del Bacino del Congo", ids: "COD COG GAB CAF GNQ CMR", min: 3 },
    { label: "del Sahel", ids: "MRT SEN MLI BFA NER TCD SDN", min: 4 },
    { label: "del Mediterraneo Occidentale", ids: "ESP FRA ITA MLT TUN DZA MAR", min: 4 },
    { label: "dell'Adriatico", ids: "ITA SVN HRV BIH MNE ALB", min: 3 },
    { label: "del Baltico", ids: "DNK SWE FIN EST LVA LTU POL DEU RUS", min: 4 },
    { label: "del Levante", ids: "SYR LBN ISR PSX JOR", min: 3 },
    { label: "della Penisola Arabica", ids: "SAU YEM OMN ARE QAT BHR KWT", min: 4 },
    { label: "del Caucaso", ids: "GEO ARM AZE", min: 2 },
    { label: "dell'Indocina", ids: "VNM LAO KHM THA MMR", min: 3 },
    { label: "dell'Arcipelago Malese", ids: "IDN MYS SGP BRN PHL TLS", min: 3 },
    { label: "delle Ande", ids: "COL ECU PER BOL CHL ARG VEN", min: 4 },
    { label: "del Río de la Plata", ids: "ARG URY PRY", min: 2 },
    { label: "dell'Atlantico Settentrionale", ids: "CAN USA ISL GBR IRL GRL PRT", min: 4 },
  ];
  function variant(choices, signature) {
    let seed = 2166136261;
    for (const c of signature) seed = Math.imul(seed ^ c.codePointAt(0), 16777619);
    return choices[(seed >>> 0) % choices.length];
  }
  function title(gov, form, place, signature) {
    const catalog = form === "world" ? WORLD : form === "pact" ? PACTS : form === "breakaway" ? BREAKAWAY : TITLES;
    const name = variant(catalog[gov] || catalog.R, signature + "|" + form + "|" + gov);
    return form === "world" ? name : name + " " + place;
  }

  // Tratti utilizzabili come ispirazione grafica, non una classificazione esaustiva dei biomi.
  const LANDSCAPES = {
    archipelago: "IDN PHL JPN MYS FJI VUT PNG TON WSM NZL KIR TUV FSM MHL PLW BHS CPV COM SYC MDV GRC SLB BHR KNA GRD",
    mountain: "BTN NPL AFG TJK KGZ ARM GEO CHE AUT AND LIE SVN ITA MNE ALB BOL PER ECU COL CHL ETH RWA BDI LSO MNG PAK",
    desert: "DZA MAR LBY EGY MRT SAH MLI NER TCD SDN NAM BWA SAU ARE OMN QAT KWT JOR ISR IRN YEM UZB TKM MNG AUS",
    rainforest: "COD COG GAB GNQ CAF CMR BRA COL ECU PER GUY SUR VEN CRI PAN BLZ MYS IDN PNG SLB BRN",
    river: "COD COG GAB SDN SDS EGY BGD IND CHN VNM KHM LAO MMR IRQ BRA PRY URY HUN SRB ROU DEU UKR",
    boreal: "NOR SWE FIN CAN RUS GRL ISL ALA EST LVA LTU",
    plains: "ARG URY UKR HUN USA KAZ MNG SEN TZA KEN ZMB BEN BFA",
  };
  const TERRAIN = {};
  for (const [kind, ids] of Object.entries(LANDSCAPES)) for (const id of ids.split(" ")) (TERRAIN[id] ||= []).push(kind);
  const LANDLOCKED = new Set("AFG AND ARM AUT AZE BDI BFA BLR BOL BTN BWA CAF CHE CZE ETH HUN KAZ KGZ LAO LIE LSO LUX MDA MLI MNG MWI NER NPL PRY RWA SDS SMR SRB SVK SWZ TCD TJK TKM UGA UZB ZMB ZWE KOS".split(" "));
  const FLAG_REGIONS = {
    "Northern America": "nordamerica", "Central America": "mesoamerica", Caribbean: "caraibi", "South America": "sudamerica",
    "Northern Europe": "europa-nord", "Western Europe": "europa-ovest", "Southern Europe": "europa-sud", "Eastern Europe": "europa-est",
    "Northern Africa": "maghreb-nilo", "Western Africa": "africa-ovest", "Middle Africa": "congo", "Eastern Africa": "africa-est", "Southern Africa": "africa-sud",
    "Western Asia": "asia-ovest", "Central Asia": "asia-centrale", "Southern Asia": "asia-sud", "Eastern Asia": "asia-est", "South-Eastern Asia": "asia-sudest",
    "Australia and New Zealand": "australasia", Melanesia: "pacifico", Polynesia: "pacifico", Micronesia: "pacifico",
  };
  function flagProfile(meta, members, territory) {
    const founder = members[0], md = meta[founder] || {}, culture = CULT[founder] || "";
    const area = culture === "nor" && founder !== "GRL" ? "nordico" :
      ["hrn", "eaf"].includes(culture) ? "africa-est" :
      ["car","mal"].includes(culture) ? (culture === "car" ? "caraibi" : "asia-sudest") :
      ["ar", "ir", "ca"].includes(culture) && md.cont === "Asia" ? "asia-ovest" :
      FLAG_REGIONS[md.sub] || "transregionale";
    const tally = {};
    const ids = territory.length ? territory : members;
    for (const id of ids) {
      const m = meta[id];
      if (!m) continue;
      // Una microdipendenza non può cambiare il paesaggio di un intero impero.
      const weight = Math.max(0.12, Math.min(1.5, Math.sqrt((m.area || 0) / 65000)));
      const parent = m.cat === "ind" ? m.parent : null;
      const traits = TERRAIN[id] || (parent && TERRAIN[parent]) || [];
      const shore = LANDLOCKED.has(id) || !(m.sea || []).length ? "inland" : "coast";
      for (const trait of [...traits, shore]) tally[trait] = (tally[trait] || 0) + weight;
    }
    const features = Object.keys(tally).filter((trait) => trait !== "inland" && trait !== "coast")
      .sort((a,b) => tally[b] - tally[a] || a.localeCompare(b));
    const primary = (features[0] && tally[features[0]] >= ((tally.inland || 0) + (tally.coast || 0)) * 0.32) ? features[0] :
      (tally.inland || 0) > (tally.coast || 0) ? "inland" : "coast";
    const shore = (tally.coast || 0) > (tally.inland || 0) ? "coast" : "inland";
    const tropical = ["caraibi","pacifico","asia-sudest"].includes(area);
    const climate = ["rainforest","desert","boreal"].find((trait) => (tally[trait] || 0) > ((tally.coast || 0) + (tally.inland || 0)) * 0.42) ||
      (tropical ? "tropical" : "temperate");
    const continent = area === "caraibi" ? "North America" : area === "africa-est" ? "Africa" : md.cont || "";
    return { area, culture, continent, terrain: primary, climate, shore };
  }

  window.GD_POLITICA = { GOV, GOVS, FRIENDS, govInfo, isDem, affine, CULT, UNIONS, BLOCS, SUB, CONT, AREAS, title, flagProfile };
})();
