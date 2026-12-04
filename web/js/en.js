// Alea Mundi — traduttore inglese dei testi del motore (che li genera in italiano).
// Gira solo nel sito, al momento di mostrarli: motore, episodi e app sul PC restano in italiano.
// nome(it) traduce un nome di stato (territori dai dati della mappa, titoli parola per parola con gli aggettivi
// riordinati all'inglese); frase(it) riconosce il modello della notizia, del casus belli o della cronaca e traduce i
// nomi che contiene. Se un testo non è riconosciuto resta in italiano (build/test-en.js misura la copertura).
(function () {
  "use strict";
  const META = (window.GEO_DATA && window.GEO_DATA.meta) || {};

  // ---------- nomi ----------
  const PLACE = {}; // nome italiano del territorio → inglese
  for (const id in META) if (META[id].n && META[id].en) PLACE[META[id].n] = META[id].en;
  // territori che nei dati hanno il nome inglese uguale a quello italiano, o troppo lungo per un titolo
  Object.assign(PLACE, {
    Abcasia: "Abkhazia", "Ossezia del Sud": "South Ossetia", "Rep. Pop. di Doneck": "Donetsk PR", "Rep. Pop. di Lugansk": "Luhansk PR", Doneck: "Donetsk", Lugansk: "Luhansk",
    Scozia: "Scotland", Galles: "Wales", Catalogna: "Catalonia", "Paesi Baschi": "Basque Country", Fiandre: "Flanders", Bretagna: "Brittany", Sardegna: "Sardinia",
    "Turkestan Orientale": "East Turkestan", Belucistan: "Balochistan", "Australia Occidentale": "Western Australia", "Guyana francese": "French Guiana",
    Martinica: "Martinique", Guadalupa: "Guadeloupe", Riunione: "Réunion", Canarie: "Canary Islands", "Ceuta e Melilla": "Ceuta and Melilla", Azzorre: "Azores",
    "Caraibi olandesi": "Caribbean Netherlands", Cina: "China", "Stati Uniti": "United States", "RD del Congo": "DR Congo", Congo: "Congo",
    Micronesia: "Micronesia", Terra: "the Earth", Mondo: "the World", Monaco: "Monaco", "Cipro del Nord": "Northern Cyprus",
    "Isole Vergini americane": "US Virgin Islands", "Terr. britannico Oceano Indiano": "British Indian Ocean Territory",
  });
  Object.assign(PLACE, {
    Americhe: "the Americas", Europa: "Europe", Asia: "Asia", Africa: "Africa", Oceania: "Oceania", Caraibi: "the Caribbean",
    "Nord America": "North America", Nordamerica: "North America", "Centro America": "Central America", "America Centrale": "Central America",
    "Sud America": "South America", Sudamerica: "South America", "Europa Occidentale": "Western Europe", "Nord Europa": "Northern Europe",
    Mediterraneo: "the Mediterranean", "Europa Orientale": "Eastern Europe", "Europa Meridionale": "Southern Europe", "Medio Oriente": "the Middle East",
    "Vicino Oriente": "the Near East", "Asia Centrale": "Central Asia", "Asia Meridionale": "South Asia", "Asia Orientale": "East Asia",
    "Sud-Est Asiatico": "Southeast Asia", "Sud-est Asiatico": "Southeast Asia", "Nord Africa": "North Africa", Nordafrica: "North Africa",
    "Africa Occidentale": "West Africa", "Africa Centrale": "Central Africa", "Africa Orientale": "East Africa", "Africa Australe": "Southern Africa",
    Australasia: "Australasia", Melanesia: "Melanesia", Micronesia: "Micronesia", Polinesia: "Polynesia", "Popoli Liberi": "the Free Peoples",
    Golfo: "the Gulf", "Maghreb Arabo": "the Arab Maghreb", "Valle del Nilo": "the Nile Valley", Siam: "Siam", Turan: "Turan", Koryo: "Koryo",
    Jugoslavia: "Yugoslavia", Algarve: "the Algarves", "Río de la Plata": "the Río de la Plata", "Indie Occidentali": "the West Indies",
    Sahel: "Sahel", Kalmar: "Kalmar", Senegambia: "Senegambia", Cecoslovacchia: "Czechoslovakia", "Gran Bretagna": "Great Britain",
  });
  Object.assign(PLACE, {
    "Corno d'Africa": "the Horn of Africa", Maghreb: "the Maghreb", "Bacino del Congo": "the Congo Basin",
    "Mediterraneo Occidentale": "the Western Mediterranean", Adriatico: "the Adriatic", Baltico: "the Baltic",
    Levante: "the Levant", "Penisola Arabica": "the Arabian Peninsula", Caucaso: "the Caucasus", Indocina: "Indochina",
    "Arcipelago Malese": "the Malay Archipelago", Ande: "the Andes", "Atlantico Settentrionale": "the North Atlantic",
    continenti: "the Continents", Corone: "the Crowns", lavoratori: "the Workers", emirati: "the Emirates",
    Atlantico: "the Atlantic", Pacifico: "the Pacific", "Oceano Indiano": "the Indian Ocean", "Due Continenti": "the Two Continents",
  });
  // nomi fissi che le regole renderebbero male
  const FIXED = {
    "Regno d'Arabia": "Kingdom of Arabia", Intermarium: "Intermarium",
    "Repubblica Popolare Cinese": "People's Republic of China", "Repubblica Socialista del Vietnam": "Socialist Republic of Vietnam",
    "Gran Colombia": "Gran Colombia", "India Indivisa": "Undivided India", "Impero Qing": "Qing Empire", "Impero Maurya": "Maurya Empire",
    "Impero Inca": "Inca Empire", "Impero Khmer": "Khmer Empire", "Regno Unito": "United Kingdom", "Stati Uniti": "United States",
    "Serbia e Montenegro": "Serbia and Montenegro", "Danimarca-Norvegia": "Denmark-Norway", "Austria-Ungheria": "Austria-Hungary",
    Cecoslovacchia: "Czechoslovakia", Maphilindo: "Maphilindo", Malaysia: "Malaysia", Corea: "Korea", Pakistan: "Pakistan",
    "Partito unico comunista": "Communist one-party state",
  };
  const NOUN = {
    Repubblica: "Republic", Repubbliche: "Republics", Impero: "Empire", Regno: "Kingdom", Regni: "Kingdoms", Unione: "Union", Federazione: "Federation",
    Confederazione: "Confederation", Stato: "State", Stati: "States", Califfato: "Caliphate", Emirato: "Emirate", Sultanato: "Sultanate", Zarato: "Tsardom",
    Commonwealth: "Commonwealth", Comunità: "Community", Lega: "League", Direttorio: "Directorate", Consiglio: "Council", Governo: "Government",
    Giunta: "Junta", Comune: "Commune", Province: "Provinces", Granducato: "Grand Duchy", Principato: "Principality", Fronte: "Front",
    Monarchia: "Monarchy", Kampuchea: "Kampuchea", Khanato: "Khanate", Ducato: "Duchy", Protettorato: "Protectorate", Dominio: "Dominion", Alleanza: "Alliance",
  };
  const PRE = { Nuovo: "New", Nuova: "New", Sacro: "Holy", Sacra: "Holy", Gran: "Grand" };
  const ADJ = {
    Federale: "Federal", Federativa: "Federative", Popolare: "People's", Nazionalsocialista: "National Socialist", Socialista: "Socialist", Socialiste: "Socialist", Islamica: "Islamic", Islamico: "Islamic",
    Unito: "United", Unita: "United", Uniti: "United", Unite: "United", Universale: "Universal", Mondiale: "World", Democratica: "Democratic", Democratico: "Democratic",
    Sovietica: "Soviet", Sovietiche: "Soviet", Araba: "Arab", Arabe: "Arab", Arabo: "Arab", Libera: "Free", Libero: "Free", Indipendente: "Independent",
    Rivoluzionaria: "Revolutionary", Provvisorio: "Provisional", Militare: "Military", Confederale: "Confederal", Orientale: "Eastern", Occidentale: "Western",
    Settentrionale: "Northern", Meridionale: "Southern", Nuovo: "New", Imperiale: "Imperial", Reale: "Royal", Costituzionale: "Constitutional", Assoluta: "Absolute",
    Europea: "European", Africana: "African", Asiatica: "Asian", Americana: "American", Eurasiatica: "Eurasian", Nordamericana: "North American", Iberica: "Iberian",
    Iberoamericana: "Ibero-American", Lusofona: "Lusophone", Danubiana: "Danubian", Germanica: "Germanic", Britannico: "British", Francese: "French",
    Tedesco: "German", Tedesca: "German", Russo: "Russian", Russa: "Russian", Ottomano: "Ottoman", "Austro-Ungarico": "Austro-Hungarian", Persiano: "Persian",
    Spagnolo: "Spanish", Spagnola: "Spanish", Portoghese: "Portuguese", Messicano: "Mexican", Bizantino: "Byzantine", Romano: "Roman", Coreano: "Korean",
    Americano: "American", Svedese: "Swedish", Olandese: "Dutch", Mongolo: "Mongol", Mongola: "Mongolian", Serbo: "Serbian", Sceriffiano: "Sharifian",
    Somala: "Somali", Turchi: "Turkic", Indocinese: "Indochinese", Cinese: "Chinese", Ellenica: "Hellenic", Italiana: "Italian", Cecoslovacca: "Czechoslovak",
    Ucraina: "Ukrainian", Bielorussa: "Byelorussian", Finlandese: "Finnish", "Polacco-Lituana": "Polish-Lithuanian", "Perù-Boliviana": "Peru-Bolivian",
    Indivisa: "Undivided", Arabi: "Arab", Africani: "African", Liberazione: "Liberation", Unico: "One-Party", Comunista: "Communist", Nazionale: "National",
    Autonoma: "Autonomous", Autonomo: "Autonomous", Centrale: "Central", Atlantica: "Atlantic", Pacifica: "Pacific", Baltica: "Baltic", Balcanica: "Balkan",
    Caucasica: "Caucasian", Scandinava: "Scandinavian", Slava: "Slavic", Latina: "Latin", Andina: "Andean", Sahariana: "Saharan", Equatoriale: "Equatorial",
  };
  Object.assign(NOUN, {
    Corona: "Crown", Comando: "Command", Amministrazione: "Administration", Emirati: "Emirates",
    Signoria: "Signoria", Signorie: "Signorias", Teocrazia: "Theocracy", Consolato: "Consulate",
    Patto: "Pact", Asse: "Axis", Comitato: "Committee", Protettorati: "Protectorates", Tecnocrazia: "Technocracy",
    Vicereame: "Viceroyalty", Territori: "Territories", Direttorato: "Directorate",
    Compagnia: "Company", Compagnie: "Companies", Corporazione: "Corporation", "Stato-azienda": "Corporate State",
    Democrazia: "Democracy", Assemblea: "Assembly", Rete: "Network", Consorzio: "Consortium", Regime: "Regime",
  });
  Object.assign(ADJ, {
    Parlamentare: "Parliamentary", Istituzionale: "Institutional", Unitario: "Unitary", Sovrano: "Sovereign",
    Congiunto: "Joint", Confederato: "Confederate", Dinastica: "Dynastic", Repubblicana: "Republican",
    Federati: "Federated", Islamiche: "Islamic", Islamici: "Islamic", Mondiali: "World", Nazionali: "National",
    Unificato: "Unified", Intercontinentale: "Intercontinental", Territoriale: "Territorial", Costituente: "Constituent",
    Provvisoria: "Provisional", Liberi: "Free",
    Patrizia: "Patrician", Feudale: "Feudal", Cristiana: "Christian", Tribale: "Tribal", Fascista: "Fascist",
    Corporativo: "Corporatist", Fiduciaria: "Trust", Tecnocratica: "Technocratic", Tecnico: "Technical",
    Algoritmico: "Algorithmic", Algoritmica: "Algorithmic", Automatica: "Automated", Sovrana: "Sovereign",
    Digitale: "Digital", Rivoluzionario: "Revolutionary", Congiunta: "Joint",
    Atlantico: "Atlantic", Pacifico: "Pacific", Indiano: "Indian Ocean", Indiana: "Indian Ocean", Britannica: "British",
    Eurasiatico: "Eurasian", "Euro-Americano": "Euro-American", "Euro-Americana": "Euro-American",
    "Euro-Africano": "Euro-African", "Euro-Africana": "Euro-African", "Afro-Asiatico": "Afro-Asian", "Afro-Asiatica": "Afro-Asian",
    Panamericano: "Pan-American", Panamericana: "Pan-American",
    "Afro-Oceaniano": "Afro-Oceanian", "Afro-Oceaniana": "Afro-Oceanian", "Asiatico-Americano": "Asian-American", "Asiatico-Americana": "Asian-American",
    "Asiatico-Oceaniano": "Asian-Oceanian", "Asiatico-Oceaniana": "Asian-Oceanian", "Euro-Oceaniano": "Euro-Oceanian", "Euro-Oceaniana": "Euro-Oceanian",
    "Americano-Oceaniano": "American-Oceanian", "Americano-Oceaniana": "American-Oceanian",
  });
  const OFFICE = [
    ["Unione mondiale delle repubbliche islamiche", "World Union of Islamic Republics"],
    ["Unione mondiale delle repubbliche popolari", "World Union of People's Republics"],
    ["Unione delle repubbliche socialiste", "Union of Socialist Republics"],
    ["Federazione di repubbliche islamiche", "Federation of Islamic Republics"],
    ["Unione degli emirati", "Union of Emirates"], ["Federazione di emirati", "Federation of Emirates"],
    ["Unione delle Corone", "Union of Crowns"], ["Repubblica dei lavoratori", "Workers' Republic"],
    ["Governo di salvezza nazionale", "National Salvation Government"], ["Governo di transizione", "Transitional Government"],
    ["Serenissima Repubblica", "Most Serene Republic"], ["Duplice Monarchia", "Dual Monarchy"],
    ["Impero dei popoli della Terra", "Empire of the Peoples of Earth"], ["Impero dei popoli", "Empire of the Peoples"],
    ["Monarchia dei popoli", "Monarchy of the Peoples"], ["Stati della Chiesa Uniti", "United Papal States"],
    ["Stato della Chiesa", "Papal State"], ["Santa Repubblica", "Holy Republic"],
    ["Lega dei clan", "League of Clans"], ["Consiglio delle tribù", "Council of Tribes"],
    ["Confederazione delle tribù", "Confederation of Tribes"], ["Confederazione dei popoli della Terra", "Confederation of the Peoples of Earth"],
    ["Comitato di salute pubblica", "Committee of Public Safety"], ["Territorio sotto tutela", "Trust Territory"],
    ["Consiglio degli esperti", "Council of Experts"], ["Governo delle IA", "AI Government"],
    ["Governo planetario delle IA", "Planetary AI Government"], ["Rete di governo", "Governing Network"],
    ["Repubblica in rete", "Networked Republic"], ["Assemblea digitale unita", "United Digital Assembly"],
    ["Lega delle repubbliche", "League of Republics"],
  ];
  const DIR = { Orientale: "Eastern", Occidentale: "Western", Settentrionale: "Northern", Meridionale: "Southern" };
  const CONN = /^(di|del|dello|della|dei|degli|delle|dell'|d')$/;
  const THE_PLACE = /^(United |Philippines|Netherlands|Bahamas|Maldives|Comoros|Seychelles|Solomon|Marshall|Central African|Dominican|Czech|Cayman|Falkland|Faroe|Cook|British |U\.S\.|Turks|Gambia|Northern Mariana|Democratic Republic|Republic of)/;

  const cache = new Map();
  // restituisce { en, the } oppure null se il nome non è riconosciuto
  function parse(s) {
    if (cache.has(s)) return cache.get(s);
    const r = parse0(s);
    cache.set(s, r);
    return r;
  }
  function stripConn(s) { return s.replace(/^(di |del |dello |della |dei |degli |delle |dell'|d')/, ""); }
  function places(s) {
    s = stripConn(s.trim());
    const one = parse(s);
    if (one) return one;
    // elenco "A, B e C" / "A e B" / "A ed B": ogni parte dev'essere riconosciuta
    const parts = splitList(s);
    if (parts) return { en: joinEn(parts.map((p) => (p.the ? "the " : "") + p.en)), the: false, list: true };
    return null;
  }
  function splitList(s) {
    const tries = [];
    for (const sep of [" e ", " ed ", ", "]) { let i = s.indexOf(sep); while (i > 0) { tries.push([i, sep.length]); i = s.indexOf(sep, i + 1); } }
    tries.sort((a, b) => a[0] - b[0]);
    for (const [i, l] of tries) {
      const a = parse(stripConn(s.slice(0, i))), rest = s.slice(i + l);
      if (!a) continue;
      const b = parse(stripConn(rest));
      if (b) return [a, b];
      const more = splitList(rest);
      if (more) return [a, ...more];
    }
    return null;
  }
  const joinEn = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l[0]);
  function parse0(s) {
    if (!s) return null;
    s = s.replace(/’/g, "'");
    const qualifier = /^(.*) \(([^)]+)\)( \d+)?$/.exec(s);
    if (qualifier) {
      const base = parse(qualifier[1]), place = parse(qualifier[2]);
      if (base && place) return { en: base.en + " (" + place.en + ")" + (qualifier[3] || ""), the: base.the };
    }
    for (const [it, en] of OFFICE) {
      if (s === it) return { en, the: true };
      if (!s.startsWith(it + " ")) continue;
      const place = places(s.slice(it.length + 1));
      if (place) return { en: en + " of " + (place.the ? "the " : "") + place.en, the: true };
    }
    if (FIXED[s]) return { en: FIXED[s], the: /^(United|Undivided)/.test(FIXED[s]) && !/^Undivided/.test(FIXED[s]) };
    if (PLACE[s]) return { en: PLACE[s], the: THE_PLACE.test(PLACE[s]) };
    const w = s.split(" ");
    // "Grande Marocco" → Greater Morocco
    if (w[0] === "Grande" && w.length > 1) { const p = parse(w.slice(1).join(" ")); return p ? { en: "Greater " + p.en.replace(/^the /, ""), the: false } : null; }
    // "Brasile Orientale" → Eastern Brazil
    if (w.length > 1 && DIR[w[w.length - 1]] && PLACE[w.slice(0, -1).join(" ")]) { const p = parse(w.slice(0, -1).join(" ")); if (p) return { en: DIR[w[w.length - 1]] + " " + p.en.replace(/^the /, ""), the: false }; }
    // titolo: [prefissi] sostantivo [aggettivi] [connettore luogo]
    let i = 0;
    const pre = [];
    while (i < w.length && PRE[w[i]] && NOUN[w[i + 1]]) pre.push(PRE[w[i++]]);
    if (NOUN[w[i]] || (w[i] === "Fronte" && w[i + 1] === "di" && w[i + 2] === "Liberazione")) {
      let noun = NOUN[w[i]];
      i++;
      if (noun === "Front" && w[i] === "di" && w[i + 1] === "Liberazione") { noun = "Liberation Front"; i += 2; }
      const adj = [];
      for (; i < w.length; i++) {
        const adjective = ADJ[w[i][0]?.toUpperCase() + w[i].slice(1)];
        if (!adjective) break;
        adj.push(adjective);
      }
      // "Partito unico comunista" e simili in minuscolo: non sono nomi di stato
      let place = null;
      if (i < w.length) {
        const rest = w.slice(i).join(" ");
        if (CONN.test(w[i]) || /^(dell'|d')/.test(w[i])) place = places(rest);
        else return null;
        if (!place) return null;
      }
      const title = [...pre, ...adj.reverse(), noun].join(" ");
      return { en: place ? `${title} of ${place.the ? "the " : ""}${place.en}` : title, the: true };
    }
    // "Italia-Francia" (unioni con il trattino)
    if (s.includes("-")) {
      const p = s.split("-");
      if (p.length === 2) { const a = parse(p[0]), b = parse(p[1]); if (a && b) return { en: a.en.replace(/^the /, "") + "-" + b.en.replace(/^the /, ""), the: false }; }
    }
    return null;
  }
  // nome nudo (pannelli, schede, mappa) e nome dentro una frase (con "the" quando serve)
  const nome = (s) => { const p = parse(s); return p ? p.en : s; };
  const P = (s) => { s = s.trim(); const p = parse(s); return p ? (p.the ? "the " : "") + p.en : s; };

  // ---------- vocabolario delle frasi ----------
  const IDEO = { Liberali: "Liberals", Conservatori: "Conservatives", Socialdemocratici: "Social Democrats", Nazionalisti: "Nationalists", Comunisti: "Communists", Islamisti: "Islamists", Militari: "Military", Monarchici: "Monarchists", Tecnocrati: "Technocrats", Clericali: "Clericalists" };
  const IDEO1 = { liberale: "liberal", conservatore: "conservative", socialdemocratico: "social democratic", nazionalista: "nationalist", comunista: "communist", islamista: "Islamist", militare: "military", monarchico: "monarchist", tecnocratico: "technocratic", clericale: "clerical" };
  const GOV = {
    "Repubblica democratica": "Democratic republic", "Repubblica federale": "Federal republic", "Monarchia costituzionale": "Constitutional monarchy", "Monarchia assoluta": "Absolute monarchy",
    "Repubblica islamica": "Islamic republic", "Emirato islamico": "Islamic emirate", "Partito unico comunista": "Communist one-party state", "Regime autoritario": "Authoritarian regime", "Giunta militare": "Military junta",
    "Repubblica oligarchica": "Oligarchic republic", "Monarchia feudale": "Feudal monarchy", "Impero multinazionale": "Multinational empire", "Teocrazia cristiana": "Christian theocracy", Califfato: "Caliphate",
    "Confederazione tribale": "Tribal confederation", "Regime fascista": "Fascist regime", "Direttorio rivoluzionario": "Revolutionary directorate", Protettorato: "Protectorate", Tecnocrazia: "Technocracy",
    "Governo delle IA": "AI government", Corporatocrazia: "Corporatocracy", "Democrazia diretta digitale": "Digital direct democracy", "Federazione mondiale": "World federation",
  };
  const FORT = {
    "Età dell'oro": "Golden age", "Sostegno degli spettatori": "Viewers' support", "Fiducia degli scommettitori": "Bettors' confidence", "Rifornimenti lontani": "Distant supply lines", "Ciclone": "Cyclone", "Tsunami": "Tsunami", "Alluvione": "Flood", "Nuovo materiale": "New material", "Epidemia": "Epidemic", "Disordini fomentati": "Stirred unrest", "Boom economico": "Economic boom", "Riforma militare": "Military reform", "Scoperta del petrolio": "Oil discovered",
    "Mobilitazione generale": "General mobilisation", "Svolta tecnologica": "Technological breakthrough", "Aiuti internazionali": "International aid",
    Epidemia: "Epidemic", Carestia: "Famine", "Crisi economica": "Economic crisis", Terremoto: "Earthquake", "Scandalo di Stato": "State scandal",
    "Ammutinamento nell'esercito": "Army mutiny", "Crollo della valuta": "Currency collapse", "Siccità": "Drought", "Nuova dinastia": "New dynasty", "Scandalo a corte": "Court scandal",
  };
  const REG = {
    "Colpo di stato militare": "Military coup", "Golpe militare": "Military coup", "Pronunciamento militare": "Military pronunciamiento",
    "Svolta autoritaria": "Authoritarian turn", "Pieni poteri al capo del governo": "Full powers to the head of government", "Sospesa la costituzione": "Constitution suspended",
    "Rivoluzione comunista": "Communist revolution", "Presa del potere comunista": "Communist seizure of power", "Cade la monarchia": "Fall of the monarchy",
    "Abdicazione del sovrano": "The monarch abdicates", "Rivoluzione democratica": "Democratic revolution", "Transizione democratica": "Democratic transition",
    "Rivoluzione islamica": "Islamic revolution", "Presa del potere islamista": "Islamist seizure of power", "Sovraestensione e golpe militare": "Overextension and military coup",
    "Sovraestensione e pieni poteri al governo": "Overextension and full powers to the government", "Il Partito Comunista prende tutto il potere": "The Communist Party seizes total power",
    "Il generale si proclama presidente": "The general proclaims himself president", "La giunta cede il potere, elezioni libere": "The junta hands over power: free elections",
    "Conquista troppo grande: i militari prendono il potere": "Overreach: the military seizes power", "Conquista troppo grande: il capo di governo si fa dittatore": "Overreach: the head of government becomes a dictator",
    "Le grandi famiglie prendono il potere": "The leading families seize power", "Il voto ristretto ai notabili": "Voting restricted to the elite",
    "Il regno si spezza tra i grandi feudatari": "The kingdom fragments among feudal lords", "I baroni impongono i loro poteri al sovrano": "The barons curb the sovereign's power",
    "Il sovrano proclama l'impero dei popoli": "The sovereign proclaims an empire of the peoples", "Nasce un impero multinazionale": "A multinational empire is founded",
    "Il clero prende il potere": "The clergy seizes power", "Proclamata la teocrazia": "Theocracy proclaimed",
    "Proclamato il califfato": "Caliphate proclaimed", "Restaurato il califfato": "Caliphate restored",
    "Lo stato crolla, governano i clan": "The state collapses and clans take power", "Il potere passa ai consigli tribali": "Tribal councils assume power",
    "Marcia sulla capitale: i fascisti al potere": "March on the capital: fascists seize power", "Instaurato il regime fascista": "Fascist regime established",
    "La rivoluzione affida il potere a un direttorio": "The revolution hands power to a directorate", "Insediato il comitato rivoluzionario": "Revolutionary committee installed",
    "Il paese si arrende e accetta la tutela straniera": "The country surrenders and accepts foreign oversight", "Instaurato il protettorato": "Protectorate established",
    "Il governo passa agli esperti": "Experts take charge of government", "Nasce la tecnocrazia": "A technocracy is founded",
    "Il governo affida il potere alle IA": "The government cedes power to AI", "Le decisioni passano agli algoritmi": "Algorithms take over decision-making",
    "Le grandi compagnie comprano lo Stato": "Major corporations buy out the state", "Il consiglio d'amministrazione prende il potere": "The board of directors seizes power",
    "Referendum digitale: decide il popolo in rete": "Digital referendum: citizens decide online", "Nasce la democrazia diretta digitale": "Digital direct democracy is founded",
    "Nasce la Federazione mondiale": "The World Federation is founded", "Il mondo si unisce in una federazione": "The world unites in a federation",
    "Il protettore è caduto: il paese torna libero": "The protector falls and the country regains its independence",
    "Il direttorio lascia il potere": "The directorate relinquishes power",
  };
  const WHY = {
    "Ostilità in corso": "Ongoing hostilities", "Riapertura del fronte": "Front reopened", "Nuova offensiva": "New offensive", "Recupero dei territori perduti": "Recovery of lost territories",
    Revanscismo: "Revanchism", "Rivendicazione storica": "Historical claim", "Pretese territoriali": "Territorial claims", Irredentismo: "Irredentism",
    "Missione per la democrazia": "Mission for democracy", "Bersaglio vulnerabile": "Vulnerable target", "Opportunità strategica": "Strategic opportunity",
    "Difese al collasso": "Collapsing defences", "Politica espansionistica": "Expansionist policy", "Contenzioso di frontiera": "Border dispute",
    "Incidente di confine": "Border incident", "Mire espansionistiche": "Expansionist designs", "Ambizioni egemoniche": "Hegemonic ambitions",
    "Ambasciatore assassinato": "Ambassador assassinated", "Rete di spionaggio smascherata": "Spy ring exposed", "Gasdotto sabotato": "Pipeline sabotaged",
    "Mercantile affondato": "Merchant ship sunk", "Giacimento conteso al confine": "Disputed border oilfield", "Incidente diplomatico": "Diplomatic incident",
    "Ultimatum respinto": "Ultimatum rejected", "Rapimento di un erede al trono": "Heir to the throne kidnapped", "Disordini dopo una finale di calcio": "Riots after a football final",
    "Profanazione di un santuario nazionale": "National shrine desecrated", "Diga contesa": "Disputed dam", "Rappresaglia per il dirottamento": "Retaliation for the hijacking",
    "Ritorsione per il cargo sequestrato": "Retaliation for the seized cargo", "Rottura del blocco navale": "Breaking the naval blockade",
    "Rappresaglia per il blocco navale": "Retaliation for the naval blockade", "Ritorsione contro l'embargo": "Retaliation against the embargo",
    "Guerra commerciale degenerata": "Trade war escalates", "Rivalità storica": "Historic rivalry", "Nemico giurato": "Sworn enemy", "Resa dei conti": "Day of reckoning", "Scontro ideologico": "Ideological clash", "Regime in crisi": "Regime in crisis", "Crisi interna": "Domestic crisis",
  };
  const WHYFIX = {
    "Paese indisponibile": "Country unavailable",
    "Guerra con il proponente": "At war with the proposer",
    "Governi incompatibili": "Incompatible governments",
    "In guerra con gli altri invitati": "At war with the other invitees",
    "Nemici in comune": "Common enemies",
    "Interessi compatibili": "Compatible interests",
    "Tensioni con gli invitati": "Tensions with the invitees",
    "Il governo preferisce restare fuori": "The government prefers to stay out",
    "non esiste più": "No longer exists",
    "in guerra con chi invita": "At war with the proposer",
    "in guerra con un altro invitato": "At war with another invitee",
    "nemico comune": "Common enemy",
    "governi affini": "Like-minded governments",
    "interesse del momento": "Current interests",
    "preferisce restare fuori": "Prefers to stay out",
    "governo incompatibile": "Incompatible government",
    "proposta non valida": "Invalid proposal",
    "Servono almeno tre paesi attivi": "At least three active countries are required",
    "I governi non sono compatibili": "The governments are incompatible",
    "Serve un’alleanza consolidata tra tutti i membri": "All members need an established alliance",
    "Il blocco supera le dimensioni di una federazione": "The bloc is too large to form a federation",
    "Almeno un governo ha rifiutato la fusione": "At least one government declined the merger",
    "Sfondamento al fronte": "Breakthrough at the front",
    "richiesta non valida": "Invalid request",
    "lo scontro è già partito": "The battle has already started",
    "fronte non tra quelli proposti": "This front is no longer on the ballot",
    "fronte non attivo": "This front is no longer active",
    "profilo sconosciuto": "Profile not found",
    "punti insufficienti": "Not enough points",
    "hai già 2 sostegni in attesa: aspetta lo scontro": "Wait for the battle. You already have two pending support actions",
    "hai già 2 proposte in attesa di risposta": "You already have two proposals awaiting a response",
    "turno non disponibile": "The world update is unavailable",
    "turno live non disponibile": "The live world is unavailable",
    "lanciatore o bersaglio non valido": "Invalid launch country or target",
    "limite di lanci o punti insufficienti": "Launch limit reached or not enough points",
    "un nucleare al giorno: riprova domani": "One nuclear strike per day: try again tomorrow",
    "hai già lanciato 7 nucleari in questa stagione": "You have already launched 7 nuclear strikes this season",
    "scudo già attivo o punti insufficienti": "Shield already active or not enough points",
    "volo scaduto, rinforzo presente o punti insufficienti": "The flight has ended, support was already sent, or you need more points",
    "Regime in crisi: guerra per il consenso": "Regime in crisis: war to rally support", "Crisi interna: si cerca un nemico esterno": "Domestic crisis: seeking a foreign enemy",
    "Dottrina dello spazio vitale": "Doctrine of living space",
  };
  // leader, coalizioni e finali (js/potenze.js)
  Object.assign(WHY, {
    "Rappresaglia contro il contrabbando": "Retaliation against smuggling", "Porto franco nel mirino": "Free port in the crosshairs",
    "Attacco alla capitale": "Strike on the capital", "Attacco mirato della coalizione": "Targeted coalition strike", "Fronte della coalizione": "Coalition front",
    "Piano di conquista dell'Europa": "Plan to conquer Europe", "Piano di conquista dell'Asia": "Plan to conquer Asia", "Piano di conquista dell'Africa": "Plan to conquer Africa",
    "Piano di conquista delle Americhe": "Plan to conquer the Americas", "Piano di conquista dell'Oceania": "Plan to conquer Oceania", "Piano di conquista del mondo": "Plan to conquer the world",
    "Guerra preventiva": "Preventive war", "Minaccia crescente": "Growing threat", "Fermare l'ascesa": "Halting the rise", "Guerra diversiva": "Diversionary war",
  });
  const REGEN = { "l'Europa": "Europe", "l'Asia": "Asia", "l'Africa": "Africa", "le Americhe": "the Americas", "l'Oceania": "Oceania", "il mondo": "the world", "dell'Europa": "Europe", "dell'Asia": "Asia", "dell'Africa": "Africa", "delle Americhe": "the Americas", "dell'Oceania": "Oceania", "del mondo": "the world" };
  const CAREN = { conquistatore: "conqueror", conquistatrice: "conqueror", paranoico: "paranoid", paranoica: "paranoid", opportunista: "opportunist", prudente: "cautious", pacifista: "pacifist" };
  const KIND = { "rotta navale": "sea route", "rotta": "route", corridoio: "corridor", "ponte aereo": "air bridge", "linea aerea": "air link", "tratta aerea": "air route", tratta: "route" };

  // ---------- modelli ----------
  const ART = "(?:il |lo |la |l'|i |gli |le )?";
  const IN = "(?:in |nel |nello |nella |nell'|nei |negli |nelle )";
  const DA = "(?:da |dal |dallo |dalla |dall'|dai |dagli |dalle )";
  const A = "(?:a |al |allo |alla |all'|ai |agli |alle )";
  const DI = "(?:di |del |dello |della |dell'|dei |degli |delle |d')";
  const pair = (s) => { const l = splitList(s.trim()); return l && l.length === 2 ? l.map((x) => (x.the ? "the " : "") + x.en) : null; };
  const list = (s) => { const l = splitList(s.trim()); return l ? joinEn(l.map((x) => (x.the ? "the " : "") + x.en)) : P(s); };
  const route = (s) => s.split("–").map((x) => nome(x.trim())).join("–");
  const ideo = (s) => IDEO[s] || s;
  const born = (s) => (s ? `: ${P(s)} is proclaimed` : "");
  const R = [];
  const rule = (re, fn) => R.push([new RegExp("^" + re + "$"), fn]);
  rule(`Riapre la rotta navale (.+?): finiti gli scontri tra (.+)`, (m) => `Sea route ${route(m[1])} reopens as fighting between ${list(m[2])} ends`);
  rule(`Il fronte si spegne: torna a passare la rotta (.+)`, (m) => `Fighting subsides: route ${route(m[1])} reopens`);
  rule(`Rotta (.+?) deviata al largo della guerra tra (.+)`, (m) => `Route ${route(m[1])} is rerouted offshore to avoid fighting between ${list(m[2])}`);
  rule(`Le navi della rotta (.+?) cambiano strada: si combatte tra (.+)`, (m) => `Ships on route ${route(m[1])} divert as fighting breaks out between ${list(m[2])}`);
  rule(`Rotta (.+?) chiusa: passa in mezzo alla guerra tra (.+)`, (m) => `Route ${route(m[1])} closes because it crosses the war zone between ${list(m[2])}`);
  rule(`Niente navi sulla rotta (.+?) finché combattono (.+)`, (m) => `Ships stay off route ${route(m[1])} while ${list(m[2])} are fighting`);
  rule(`(.+?) dichiara guerra a(?: |l |llo |lla |ll'|i |gli |lle )${ART}(.+?): la rotta (.+?) deve riaprire`, (m) => `${P(m[1])} declares war on ${P(m[2])} to reopen route ${route(m[3])}`);
  rule(`Per riaprire la rotta (.+?), (.+?) attacca ${ART}(.+)`, (m) => `To reopen route ${route(m[1])}, ${P(m[2])} attacks ${P(m[3])}`);
  rule(`(.+?) si schiera con ${ART}(.+?) contro ${ART}(.+?): vuole riaprire la rotta (.+)`, (m) => `${P(m[1])} sides with ${P(m[2])} against ${P(m[3])} to reopen route ${route(m[4])}`);
  rule(`Rotta (.+?) chiusa: (.+?) sostiene ${ART}(.+?) nella guerra contro ${ART}(.+)`, (m) => `Route ${route(m[1])} is closed: ${P(m[2])} backs ${P(m[3])} in the war against ${P(m[4])}`);
  rule(`Mediazione ${DI}(.+?): armistizio tra (.+?) per riaprire la rotta (.+)`, (m) => `Mediation by ${P(m[1])}: an armistice between ${list(m[2])} to reopen route ${route(m[3])}`);
  rule(`(.+?) impone il cessate il fuoco a (.+?): la rotta (.+?) riparte`, (m) => `${P(m[1])} imposes a ceasefire on ${list(m[2])}, reopening route ${route(m[3])}`);
  // eventi del mondo (js/eventi.js)
  rule(`Terremoto devastante di magnitudo ([0-9.]+) (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): città distrutte, tratte ferme`, (m) => `Devastating magnitude ${m[1]} earthquake in ${P(m[2])}: cities destroyed, routes halted`);
  rule(`Terremoto di magnitudo ([0-9.]+) (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): crolli e vittime`, (m) => `Magnitude ${m[1]} earthquake in ${P(m[2])}: collapses and casualties`);
  rule(`(Tsunami dopo il terremoto|Tsunami): onde sulle coste di (.+?)(?: e altri ([0-9]+) territori)?, porti chiusi`, (m) => `${m[1] === "Tsunami" ? "Tsunami" : "Tsunami after the earthquake"}: waves hit the coasts of ${m[2].split(", ").map((x) => P(x)).join(", ")}${m[3] ? ` and ${m[3]} more territories` : ""}, ports closed`);
  rule(`Alluvione (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): fiumi esondati, raccolti perduti`, (m) => `Flood in ${P(m[1])}: rivers overflow, harvests lost`);
  {
    const MAT = { "un superconduttore a temperatura ambiente": "a room-temperature superconductor", "il grafene strutturale": "structural graphene", "l'idrogeno metallico stabile": "stable metallic hydrogen", "un metamateriale che piega la luce": "a light-bending metamaterial", "una lega autoriparante": "a self-healing alloy", "l'elio-3 dalle miniere lunari": "helium-3 from lunar mines" };
    rule(`Nuovo materiale (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): i laboratori scoprono (.+)`, (m) => `New material in ${P(m[1])}: labs discover ${MAT[m[2]] || m[2]}`);
    const FUT = { "Scudo orbitale": ["Orbital shield", "a shield against missiles goes into orbit"], "Desalinizzazione a fusione": ["Fusion desalination", "seawater becomes fresh water thanks to fusion"], "Agricoltura verticale": ["Vertical farming", "cities feed themselves with skyscraper farms"], "Medicina rigenerativa": ["Regenerative medicine", "organs and tissues regrown in labs, epidemics are less feared"], "Ascensore spaziale": ["Space elevator", "the first space elevator opens"], "IA di governo": ["Governing AI", "administration handed to an artificial intelligence"] };
    rule(`(Scudo orbitale|Desalinizzazione a fusione|Agricoltura verticale|Medicina rigenerativa|Ascensore spaziale|IA di governo) (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): .+`, (m) => `${FUT[m[1]][0]} in ${P(m[2])}: ${FUT[m[1]][1]}`);
  }
  rule(`(.+): il governo ${DI}(.+?) contesta il nuovo titolo`, (m) => { const f = frase(m[1]); return f ? `${f}: the government of ${P(m[2])} disputes the new title` : null; });
  // traduzione delle notizie generate prima del trasferimento di sede
  rule(`(.+): il governo ${DI}(.+?) in esilio non la riconosce`, (m) => { const f = frase(m[1]); return f ? `${f}: the government of ${P(m[2])} in exile does not recognise it` : null; });

  // fortuna e sventura
  rule(`(${Object.keys(FORT).map(esc).join("|")}) ${IN}(.+): forza ([+−-]\\d+%) per (\\d+) round`, (m) => `${FORT[m[1]]} in ${P(m[2])}: strength ${m[3]} for ${m[4]} rounds`);
  rule(`(${Object.keys(FORT).map(esc).join("|")}) ${IN}(.+): forza ×([\\d.]+) per (\\d+) round`, (m) => `${FORT[m[1]]} in ${P(m[2])}: strength ×${m[3]} for ${m[4]} rounds`);
  // cambi di regime
  rule(`Svolta autoritaria: (?:i |gli )(\\w+) sospendono le elezioni ${IN}(.+?)(?:: nasce (.+))?`, (m) => `Authoritarian turn: the ${ideo(m[1])} suspend elections in ${P(m[2])}${born(m[3])}`);
  rule(`(${Object.keys(REG).map(esc).join("|")}) ${IN}(.+?)(?:: nasce (.+))?`, (m) => `${REG[m[1]]} in ${P(m[2])}${born(m[3])}`);
  // elezioni
  rule(`(Elezioni anticipate|Elezioni) ${IN}(.+?): (vincono|confermati) (?:i |gli )(\\w+)(?:, che proclamano (.+))?`, (m) => `${m[1] === "Elezioni" ? "Elections" : "Snap elections"} in ${P(m[2])}: ${m[3] === "vincono" ? "victory for" : "confirmed:"} the ${ideo(m[4])}${m[5] ? `, who proclaim ${P(m[5])}` : ""}`);
  rule(`Crisi di governo · (.+)`, (m) => `Government crisis · ${frase(m[1])}`);
  rule(`Crisi di governo ${IN}(.+?): elezioni anticipate, confermati (?:i |gli )(\\w+)`, (m) => `Government crisis in ${P(m[1])}: snap elections, the ${ideo(m[2])} confirmed`);
  // guerre civili, insurrezioni, indipendenze
  rule(`Guerra civile ${IN}(.+?): (?:i |gli )(\\w+) proclamano (.+)`, (m) => `Civil war in ${P(m[1])}: the ${ideo(m[2])} proclaim ${P(m[3])}`);
  rule(`Guerra civile ${IN}(.+?): (?:i |gli )(\\w+) prendono (\\d+) territori e proclamano (.+)`, (m) => `Civil war in ${P(m[1])}: the ${ideo(m[2])} seize ${m[3]} territories and proclaim ${P(m[4])}`);
  rule(`Guerra civile ${IN}(.+?): nasce (.+?)(?: \\((\\d+) territori\\))?`, (m) => `Civil war in ${P(m[1])}: ${P(m[2])} is proclaimed`);
  rule(`Paese spaccato ${IN}(.+?): nasce (.+)`, (m) => `Nation split in ${P(m[1])}: ${P(m[2])} is proclaimed`);
  rule(`(?:Insurrezione|Rivolta) (?:dei|degli) (\\w+) ${IN}(.+?)(?: contro (.+?))?: nasce (.+)`, (m) => `Uprising of the ${ideo(m[1])} in ${P(m[2])}: ${P(m[4])} is proclaimed`);
  rule(`(?:Insurrezione|Rivolta): (.+?) si libera ${DA}(.+)`, (m) => `Uprising: ${P(m[1])} breaks free from ${P(m[2])}`);
  rule(`(.+?) insorge e si libera ${DA}(.+)`, (m) => `${P(m[1])} rises up and breaks free from ${P(m[2])}`);
  rule(`(.+?) (?:dichiara|proclama) l'indipendenza ${DA}(.+)`, (m) => `${P(m[1])} declares independence from ${P(m[2])}`);
  rule(`(.+?) si separa ${DA}(.+)`, (m) => `${P(m[1])} secedes from ${P(m[2])}`);
  rule(`(.+?) esce ${DA}(.+)`, (m) => `${P(m[1])} leaves ${P(m[2])}`);
  rule(`(.+?) si ritira ${DA}(.+)`, (m) => `${P(m[1])} withdraws from ${P(m[2])}`);
  // unioni e titoli
  rule(`(.+) si uniscono: nasce (.+)`, (m) => `${list(m[1])} unite: ${P(m[2])} is proclaimed`);
  rule(`Unione tra (.+): nasce (.+)`, (m) => `Union of ${list(m[1])}: ${P(m[2])} is proclaimed`);
  rule(`(.+) (?:proclamano l'unione|si fondono in un unico stato): nasce (.+?)(?: \\((\\d+) territori\\))?`, (m) => `${list(m[1])} proclaim union: ${P(m[2])} is born`);
  rule(`Unificazione: (.+) formano (.+)`, (m) => `Unification: ${list(m[1])} form ${P(m[2])}`);
  rule(`Dissolta l'unione (.+): torna (.+)`, (m) => `Union dissolved: ${P(m[1])} becomes ${P(m[2])} again`);
  rule(`(.+) si scioglie: torna (.+)`, (m) => `${P(m[1])} dissolves: ${P(m[2])} returns`);
  rule(`(.+) (?:si sfalda|si disgrega): (?:torna|resta) (.+)`, (m) => `${P(m[1])} crumbles: ${P(m[2])} remains`);
  rule(`(.+) si proclama (.+)`, (m) => `${P(m[1])} proclaims itself ${P(m[2])}`);
  rule(`(.+) diventa (.+)`, (m) => `${P(m[1])} becomes ${P(m[2])}`);
  rule(`(?:Restaurazione: rinasce|Rinasce) (.+)`, (m) => `Restoration: ${P(m[1])} is reborn`);
  rule(`(.+) riconquista (.+) e ne restaura lo Stato`, (m) => `${P(m[1])} reconquers ${P(m[2])} and restores its statehood`);
  rule(`(.+) riconquista (.+) e la fa rinascere`, (m) => `${P(m[1])} reconquers ${P(m[2])} and restores it`);
  rule(`(.+) riconquista (.+) (?:sotto il proprio regime|e la riunifica sotto il suo regime)`, (m) => `${P(m[1])} reconquers ${P(m[2])} under its own regime`);
  // guerra e diplomazia
  rule(`(.+?) (?:dichiara|muove) guerra ${A}(.+)`, (m) => `${P(m[1])} declares war on ${P(m[2])}`);
  rule(`Stato di guerra tra (.+)`, (m) => { const p = pair(m[1]); return p ? `State of war between ${p[0]} and ${p[1]}` : null; });
  rule(`(.+?) (tradisce l'alleanza|rinnega l'alleanza|viola il trattato di pace|viola l'armistizio|rompe l'armistizio|rompe il patto) e attacc(?:a |al |allo |alla |all'|ai |agli |alle )${ART}(.+)`, (m) => `${P(m[1])} ${{ "tradisce l'alleanza": "betrays the alliance", "rinnega l'alleanza": "renounces the alliance", "viola il trattato di pace": "breaks the peace treaty", "viola l'armistizio": "breaks the armistice", "rompe l'armistizio": "breaks the armistice", "rompe il patto": "breaks the pact" }[m[2]]} and attacks ${P(m[3])}`);
  rule(`(.+): intervento militare a difesa ${DI}(.+)`, (m) => `${list(m[1])}: military intervention in defence of ${P(m[2])}`);
  rule(`(.+) (?:entra|entrano) in guerra contro (.+?) al fianco di (.+)`, (m) => `${list(m[1])} join the war against ${P(m[2])} on the side of ${P(m[3])}`);
  rule(`(.+) (?:si alleano|firmano un'alleanza) contro ${ART}(.+)`, (m) => `${list(m[1])} ally against ${P(m[2])}`);
  rule(`Patto di difesa tra (.+) contro ${ART}(.+)`, (m) => `Defence pact between ${list(m[1])} against ${P(m[2])}`);
  rule(`(?:Scade l'alleanza|Alleanza non rinnovata) tra (.+)`, (m) => `Alliance between ${list(m[1])} expires`);
  rule(`(.+) rompono l'alleanza: (?:regimi incompatibili|i governi sono troppo lontani)`, (m) => `${list(m[1])} break their alliance: incompatible regimes`);
  rule(`Alleanza sciolta tra (.+): divergenze ideologiche`, (m) => `Alliance between ${list(m[1])} dissolved: ideological rift`);
  rule(`(.+?) capitola: pace con (.+) dopo (\\d+) battaglie`, (m) => `${P(m[1])} capitulates: peace with ${P(m[2])} after ${m[3]} battles`);
  rule(`Resa incondizionata: (.+?) firma la pace con (.+)`, (m) => `Unconditional surrender: ${P(m[1])} signs peace with ${P(m[2])}`);
  rule(`Trattato di pace: (.+?) si arrende ${A}(.+) dopo (\\d+) battaglie`, (m) => `Peace treaty: ${P(m[1])} surrenders to ${P(m[2])} after ${m[3]} battles`);
  rule(`Trattato di pace tra (.+?): (.+) rinuncia alla guerra dopo (\\d+) battaglie`, (m) => `Peace treaty between ${list(m[1])} after ${m[3]} battles`);
  rule(`Trattato di pace tra (.+) dopo (\\d+) battaglie`, (m) => `Peace treaty between ${list(m[1])} after ${m[2]} battles`);
  rule(`Pace tra (.+): cessano le ostilità`, (m) => `Peace between ${list(m[1])}: hostilities cease`);
  rule(`Armistizio tra (.+) dopo (\\d+) battaglie`, (m) => `Armistice between ${list(m[1])} after ${m[2]} battles`);
  // capitale perduta e ripresa (capitalFall)
  // elenco dei paesi liberati: "l'Armenia e la Bulgaria" → senza articoli italiani prima di tradurre
  const noArt = (s) => s.replace(/(^|, | e )(?:il |lo |la |l'|i |gli |le )/g, "$1");
  const cadeCoda = (m, i) => `${m[i + 1] ? `: ${list(noArt(m[i + 1]))} ${m[i] === "torna indipendente" ? "regains" : "regain"} independence` : ""}${m[i + 2] ? `${m[i + 1] ? ";" : ":"} the government flees to ${P(m[i + 2])}` : ""}`;
  rule(`(.+?) trasferisce la sede del governo ${IN}(.+)`, (m) => `${cap(P(m[1]))} relocates the seat of government to ${P(m[2])}`);
  rule(`Cade la capitale ${DI}(.+?)(?:: (torna indipendente|tornano indipendenti) (.+?))?(?:[;:] il governo si rifugia ${IN}(.+))?`, (m) => `The capital of ${P(m[1])} falls${cadeCoda(m, 2)}`);
  rule(`Cade ${ART}(.+?), capitale ${DI}(.+?)(?:: (torna indipendente|tornano indipendenti) (.+?))?(?:[;:] il governo si rifugia ${IN}(.+))?`, (m) => `${cap(P(m[1]))}, capital of ${P(m[2])}, falls${cadeCoda(m, 3)}`);
  rule(`Il Partito Nazionalsocialista prende il potere ${IN}?(.+?): nasce (.+)`, (m) => `The National Socialist Party seizes power in ${P(m[1])}: ${P(m[2])} is proclaimed`);
  // leader e piani di conquista (js/potenze.js)
  const REGX = "(l'Europa|l'Asia|l'Africa|le Americhe|l'Oceania|il mondo)", REGDX = "(dell'Europa|dell'Asia|dell'Africa|delle Americhe|dell'Oceania|del mondo)";
  const svanisce = (x) => (x ? `: the plan to dominate ${REGEN[x]} dies with them` : "");
  rule(`(.+?): muore (.+), al potere dal round (\\d+)(?:: svanisce il piano di dominare ${REGX})?`, (m) => `${cap(P(m[1]))}: ${m[2]} dies, in power since round ${m[3]}${svanisce(m[4])}`);
  rule(`(.+?): (.+) lascia il potere dopo (\\d+) round(?:: svanisce il piano di dominare ${REGX})?`, (m) => `${cap(P(m[1]))}: ${m[2]} steps down after ${m[3]} rounds${svanisce(m[4])}`);
  rule(`(.+?): cade (.+?): svanisce il piano di dominare ${REGX}`, (m) => `${cap(P(m[1]))}: ${m[2]} falls${svanisce(m[3])}`);
  rule(`Nuovo leader ${IN}(.+?): (.+) \\((conquistatore|conquistatrice|paranoico|paranoica|opportunista|prudente|pacifista)\\)`, (m) => `New leader in ${P(m[1])}: ${m[2]} (${CAREN[m[3]]})`);
  rule(`(.+?) domina ${REGX}: (.+) ora punta al mondo intero`, (m) => `${cap(P(m[1]))} dominates ${REGEN[m[2]]}: ${m[3]} now aims for the whole world`);
  rule(`(.+), alla guida ${DI}(.+?), annuncia il suo piano: dominare ${REGX}`, (m) => `${m[1]}, leader of ${P(m[2])}, announces a plan: to dominate ${REGEN[m[3]]}`);
  rule(`(.+?): (.+) proclama la conquista ${REGDX}`, (m) => `${cap(P(m[1]))}: ${m[2]} proclaims the conquest of ${REGEN[m[3]]}`);
  // coalizioni, guerra totale, pace ed equilibrio
  rule(`(?:Grande coalizione|Nasce la coalizione) contro ${ART}(.+?): (.+)`, (m) => `Grand coalition against ${P(m[1])}: ${list(m[2])}`);
  rule(`(.+) si schiera(no)? con ${ART}(.+)`, (m) => `${list(m[1])} ${m[2] ? "side" : "sides"} with ${P(m[3])}`);
  rule(`La coalizione contro ${ART}(.+?) si sfalda: troppi passano dalla sua parte`, (m) => `The coalition against ${P(m[1])} crumbles: too many switch sides`);
  rule(`Si scioglie la coalizione contro ${ART}(.+)`, (m) => `The coalition against ${P(m[1])} disbands`);
  rule(`Vittoria della coalizione: cade ${ART}(.+)`, (m) => `Victory for the coalition: ${P(m[1])} falls`);
  rule(`Guerra totale: (.+) punta al mondo, decaduti tutti i trattati`, (m) => `Total war: ${P(m[1])} aims for the world, all treaties void`);
  rule(`Fine della guerra totale: (.+) rinuncia al dominio del mondo`, (m) => `End of the total war: ${P(m[1])} gives up on world domination`);
  rule(`Congresso di pace: (\\d+) potenze firmano la pace generale`, (m) => `Peace congress: ${m[1]} powers sign a general peace`);
  rule(`Il mondo in pace: (\\d+) round senza battaglie`, (m) => `The world at peace: ${m[1]} rounds without battles`);
  rule(`Pace universale: dopo (\\d+) round senza battaglie le potenze depongono le armi`, (m) => `Universal peace: after ${m[1]} rounds without battles the powers lay down their arms`);
  rule(`(.+) domina il mondo con (\\d+) territori su (\\d+): la stagione è finita`, (m) => `${cap(P(m[1]))} dominates the world with ${m[2]} of ${m[3]} territories: the season is over`);
  rule(`azione disponibile tra (\\d+) round`, (m) => `Action available in ${m[1]} rounds`);
  rule(`Fine della stagione: vince (.+?) con (\\d+) territori, davanti a (.+)`, (m) => `End of season: ${P(m[1])} wins with ${m[2]} territories, ahead of ${m[3].split(" e ").map((x) => x.replace(/^(.+) \((\d+)\)$/, (_, n, c) => `${P(n)} (${c})`)).join(" and ")}`);
  rule(`(.+) domina il mondo: le ultime terre libere si sottomettono`, (m) => `${cap(P(m[1]))} rules the world: the last free lands submit`);
  rule(`Equilibrio delle potenze: (.+) si spartiscono il mondo`, (m) => `Balance of power: ${list(m[1])} divide the world`);
  rule(`Guerra fredda: (.+) si spartiscono le sfere d'influenza`, (m) => `Cold war: ${list(m[1])} divide the spheres of influence`);
  // mercato nero (js/economia.js)
  rule(`Mercato nero: (.+) e (.+?) commerciano di nascosto via (.+)`, (m) => `Black market: ${P(m[1])} and ${P(m[2])} trade in secret via ${P(m[3])}`);
  rule(`Contrabbando via (.+?): riprendono di nascosto i traffici tra (.+) e (.+)`, (m) => `Smuggling via ${P(m[1])}: ${P(m[2])} and ${P(m[3])} resume trading in secret`);
  rule(`Scoperta la rete di contrabbando tra (.+) e (.+?) via (.+?): sequestri e arresti`, (m) => `Smuggling ring between ${P(m[1])} and ${P(m[2])} via ${P(m[3])} uncovered: seizures and arrests`);
  rule(`Contrabbando smascherato: (.+?) accusa ${ART}(.+) di fare da porto franco`, (m) => `Smuggling exposed: ${P(m[1])} accuses ${P(m[2])} of acting as a free port`);
  // interventi degli spettatori (14/11)
  // 18/11: chi lancia scelto dallo spettatore, negoziati, incidente di confine, alleanza
  const TRATTO = { "il conquistatore": "the conqueror", "il paranoico": "the paranoid", "l'opportunista": "the opportunist", "il prudente": "the cautious", "il pacifista": "the pacifist", "il leader": "the leader" };
  const capoEN = (c) => { let m = new RegExp(`^(.+?), (il conquistatore|il paranoico|l'opportunista|il prudente|il pacifista|il leader) ${DI}(.+)$`).exec(c); if (m) return `${m[1]}, ${TRATTO[m[2]]} of ${P(m[3])}`; m = new RegExp(`^il governo ${DI}(.+)$`).exec(c); return m ? `the government of ${P(m[1])}` : c; };
  const dovEN = (d) => { const m = /^(.+) \((.+)\)$/.exec(d); return m ? `${P(m[1])} (${P(m[2])})` : P(d); };
  rule(`Impatto: (.+) lancia un missile su (.+), finanziato da (.+?): forza −20% per ([0-9]+) round\. È guerra`, (m) => `Impact: ${capoEN(m[1])} fires a missile at ${dovEN(m[2])}, funded by ${m[3]}: strength −20% for ${m[4]} rounds. It's war`);
  rule(`Intercettato: (.+) lancia un missile su (.+), ma la contraerea lo abbatte\. È guerra`, (m) => `Intercepted: ${capoEN(m[1])} fires a missile at ${dovEN(m[2])}, but air defence shoots it down. It's war`);
  rule(`Missile rimasto a terra: (.+) si rifiuta di colpire (.+)`, (m) => `Missile stays grounded: ${capoEN(m[1])} refuses to strike ${dovEN(m[2])}`);
  rule(`Lancio annullato: chi doveva lanciare su (.+) non può più farlo`, (m) => `Launch cancelled: whoever was to fire at ${P(m[1])} no longer can`);
  rule(`Programma nucleare fermo: gli ispettori internazionali bloccano ${ART}(.+)`, (m) => `Nuclear programme halted: international inspectors block ${P(m[1])}`);
  rule(`Intervento degli spettatori: negoziati riusciti, pace tra (.+) e (.+)`, (m) => `Viewers' intervention: talks succeed, peace between ${P(m[1])} and ${P(m[2])}`);
  rule(`Intervento degli spettatori: negoziati riusciti, alleanza tra (.+) e (.+)`, (m) => `Viewers' intervention: talks succeed, alliance between ${P(m[1])} and ${P(m[2])}`);
  rule(`Intervento degli spettatori: negoziati falliti, (.+?) rifiuta la pace con (.+)`, (m) => `Viewers' intervention: talks fail, ${P(m[1])} rejects peace with ${P(m[2])}`);
  rule(`Intervento degli spettatori: negoziati falliti, (.+?) non vuole allearsi con (.+)`, (m) => `Viewers' intervention: talks fail, ${P(m[1])} refuses an alliance with ${P(m[2])}`);
  rule(`Intervento degli spettatori: guerra forzata tra (.+) e (.+)`, (m) => `Viewers' intervention: forced war between ${P(m[1])} and ${P(m[2])}`);
  rule(`Intervento degli spettatori: alleanza imposta tra (.+) e (.+)`, (m) => `Viewers' intervention: alliance imposed between ${P(m[1])} and ${P(m[2])}`);
  rule(`Intervento degli spettatori: (.+) e (.+) rinnovano la loro alleanza`, (m) => `Viewers' intervention: ${P(m[1])} and ${P(m[2])} renew their alliance`);
  rule(`Intervento degli spettatori: incidente di confine tra (.+) e (.+?): la guerra si inasprisce`, (m) => `Viewers' intervention: border incident between ${P(m[1])} and ${P(m[2])}: the war escalates`);
  rule(`Intervento degli spettatori: incidente di confine tra (.+) e (.+?): (.+) dichiara guerra`, (m) => `Viewers' intervention: border incident between ${P(m[1])} and ${P(m[2])}: ${capoEN(m[3])} declares war`);
  rule(`Intervento degli spettatori: incidente di confine tra (.+) e (.+?): (.+) sceglie di non rispondere`, (m) => `Viewers' intervention: border incident between ${P(m[1])} and ${P(m[2])}: ${capoEN(m[3])} chooses not to respond`);
  rule(`Intervento degli spettatori: contrabbando tra (.+) e (.+?) via (.+)`, (m) => `Viewers' intervention: smuggling between ${P(m[1])} and ${P(m[2])} via ${P(m[3])}`);
  rule(`Intervento degli spettatori: denunciata la rete di contrabbando tra (.+) e (.+?) via (.+)`, (m) => `Viewers' intervention: smuggling ring between ${P(m[1])} and ${P(m[2])} via ${P(m[3])} exposed`);
  rule(`Intervento degli spettatori: fuga di notizie: svelati i piani di guerra di (.+) \\((.+)\\)`, (m) => `Viewers' intervention: leak: the war plans of ${m[1]} (${P(m[2])}) exposed`);
  rule(`Intervento degli spettatori: finanziata l'opposizione ${IN}(.+): governo più debole`, (m) => `Viewers' intervention: opposition funded in ${P(m[1])}: weaker government`);
  rule(`Intervento degli spettatori: aiuti umanitari ${A}(.+): superata la crisi`, (m) => `Viewers' intervention: humanitarian aid to ${P(m[1])}: crisis overcome`);
  rule(`Intervento degli spettatori: mercenari al soldo ${DI}(.+): forza \\+25% nel prossimo scontro`, (m) => `Viewers' intervention: mercenaries hired by ${P(m[1])}: strength +25% in the next battle`);
  rule(`Intervento degli spettatori: mediazione riuscita, pace tra (.+)`, (m) => `Viewers' intervention: mediation succeeds, peace between ${list(m[1])}`);
  rule(`Intervento degli spettatori: mediazione fallita, (.+?) rifiuta la pace con (.+)`, (m) => `Viewers' intervention: mediation fails, ${P(m[1])} rejects peace with ${P(m[2])}`);
  // Andrea 23/11: traduci la reazione senza tradurre il nome scelto dallo spettatore.
  rule(`Reazione all'azione di (.+?): (.+)`, (m) => {
    const esito = frase(m[2]);
    return esito ? `Reaction to ${m[1] === "uno spettatore" ? "a viewer" : m[1]}'s action: ${esito}` : null;
  });
  rule(`(.+?) accusa ${ART}(.+?) e dichiara guerra`, (m) => `${capoEN(m[1])} accuses ${P(m[2])} and declares war`);
  rule(`(.+?) accusa ${ART}(.+?): alta tensione al confine`, (m) => `${capoEN(m[1])} accuses ${P(m[2])}: tensions run high at the border`);
  rule(`(.+?) cerca protezione: alleanza con ${ART}(.+)`, (m) => `${capoEN(m[1])} seeks protection: an alliance with ${P(m[2])}`);
  rule(`(.+?) lancia un appello al mondo: arrivano aiuti, forza \\+10% per 3 round`, (m) => `${capoEN(m[1])} appeals to the world: aid arrives, strength +10% for 3 rounds`);
  rule(`(.+?) proclama lo stato d'emergenza: stabilità \\+10, forza −5% per 2 round`, (m) => `${capoEN(m[1])} declares a state of emergency: stability +10, strength −5% for 2 rounds`);
  rule(`forte del sostegno, (.+?) attacca ${ART}(.+)`, (m) => `Bolstered by the support, ${capoEN(m[1])} attacks ${P(m[2])}`);
  rule(`forte del sostegno, (.+?) minaccia ${ART}(.+)`, (m) => `Bolstered by the support, ${capoEN(m[1])} threatens ${P(m[2])}`);
  rule(`${ART}(.+?) si (riarma|riarmano) in risposta al rafforzamento ${DI}(.+)`, (m) => `${P(m[1])} ${m[2] === "riarmano" ? "rearm" : "rearms"} in response to ${P(m[3])}'s growing strength`);
  rule(`(.+?) ringrazia: stabilità \\+5`, (m) => `${capoEN(m[1])} expresses thanks: stability +5`);
  rule(`La tensione tra (.+?) e (.+) degenera: è guerra`, (m) => `Tensions between ${P(m[1])} and ${P(m[2])} escalate into war`);
  rule(`Si sgonfia la crisi tra (.+?) e (.+)`, (m) => `The crisis between ${P(m[1])} and ${P(m[2])} subsides`);
  rule(`Intervento degli spettatori: la crisi tra (.+?) e (.+) rientra: firmano un patto di non aggressione`, (m) => `Viewers' intervention: the crisis between ${P(m[1])} and ${P(m[2])} eases as they sign a non-aggression pact`);
  rule(`Spedizione degli spettatori\\. (.+)`, (m) => { const scoperta = frase(m[1]); return scoperta ? `Viewers' expedition. ${scoperta}` : null; });
  rule(`Spedizione degli spettatori ${IN}(.+?): niente di utile, si torna a mani vuote`, (m) => `Viewers' expedition in ${P(m[1])}: nothing useful found, the explorers return empty-handed`);
  rule(`Intervento degli spettatori: arriva il vaccino ${IN}(.+?): epidemia finita`, (m) => `Viewers' intervention: the vaccine arrives in ${P(m[1])}, ending the epidemic`);
  rule(`Intervento degli spettatori: piano di ricostruzione per ${ART}(.+?): forza \\+30% per (\\d+) round`, (m) => `Viewers' intervention: reconstruction plan for ${P(m[1])}: strength +30% for ${m[2]} rounds`);
  rule(`Intervento degli spettatori: blocco totale ${DI}(.+?): chiuse (\\d+) tratte per (\\d+) round`, (m) => `Viewers' intervention: total blockade of ${P(m[1])}: ${m[2]} routes closed for ${m[3]} rounds`);
  rule(`Intervento degli spettatori: scudo antimissile a protezione ${DI}(.+?) per (\\d+) round`, (m) => `Viewers' intervention: a missile shield protects ${P(m[1])} for ${m[2]} rounds`);
  rule(`Intervento degli spettatori: ispettori internazionali ${IN}(.+?): niente testate nucleari per (\\d+) round`, (m) => `Viewers' intervention: international inspectors in ${P(m[1])}: no nuclear warheads for ${m[2]} rounds`);
  rule(`(.+?): adottata una nuova bandiera`, (m) => P(m[1]) + ": a new flag is adopted");
  rule(`(.+?): ripristinata la bandiera precedente`, (m) => P(m[1]) + ": the previous flag is restored");
  rule(`Il movimento radicale prende il potere ${IN}(.+?): nasce (.+)`, (m) => "The radical movement takes power in " + P(m[1]) + ": " + P(m[2]) + " is founded");
  rule(`Cambio di regime ${IN}(.+?): nasce (.+)`, (m) => `Regime change in ${P(m[1])}: ${P(m[2])} is founded`);
  rule(`Intervento degli spettatori: (colpo di stato .+|guerra civile .+)`, (m) => { const esito = frase(cap(m[1])); return esito ? `Viewers' intervention: ${esito}` : null; });
  // Andrea 23/11: esiti delle tre mosse sul volo.
  rule(`Volo presidenziale verso (.+?): scorta rinforzata \\((\\d+) ai dadi\\)`, (m) => `Presidential flight to ${P(m[1])}: escort reinforced (${m[2]} from the dice)`);
  rule(`Volo presidenziale deviato da (.+?) verso (.+?) \\((\\d+) ai dadi\\)`, (m) => `Presidential flight diverted from ${P(m[1])} to ${P(m[2])} (${m[3]} from the dice)`);
  rule(`Deviazione fallita: il volo presidenziale resta diretto a (.+?) \\((\\d+) ai dadi\\)`, (m) => `Diversion failed: the presidential flight remains bound for ${P(m[1])} (${m[2]} from the dice)`);
  // Andrea 23/11: la guerra nasce tra due schieramenti.
  rule(`Intervento degli spettatori: (.+?) e (.+?) dichiarano guerra ${A}(.+)`, (m) => `Viewers' intervention: ${P(m[1])} and ${P(m[2])} declare war on ${P(m[3])}`);
  // rivalità storiche
  rule(`Nasce una rivalità storica: (.+) contro (.+)`, (m) => `A historic rivalry is born: ${P(m[1])} vs ${P(m[2])}`);
  rule(`Nemici giurati: (.+) contro (.+) \\((\\d+) scontri dal round (\\d+)\\)`, (m) => `Sworn enemies: ${P(m[1])} vs ${P(m[2])} (${m[3]} clashes since round ${m[4]})`);
  rule(`Fine di una rivalità storica: ${ART}(.+?) (cade|cadono) per mano ${DI}(.+)`, (m) => `End of a historic rivalry: ${P(m[1])} ${m[2] === "cadono" ? "fall" : "falls"} at the hands of ${P(m[3])}`);
  rule(`Liberazione ${DI}(.+?): il governo ${DI}(.+) torna a casa`, (m) => `${cap(P(m[1]))} liberated: the government of ${P(m[2])} returns home`);
  // interventi degli spettatori (server/interventi.js)
  rule(`Intervento degli spettatori: sostegno (?:a |al |allo |alla |all'|ai |agli |alle )(.+): forza \\+([0-9]+)% per ([0-9]+) round`, (m) => `Viewers' intervention: support for ${P(m[1])}: strength +${m[2]}% for ${m[3]} rounds`);
  rule(`Il mondo reagisce: ondata di solidarietà per (?:il |lo |la |l'|i |gli |le )?(.+): forza \\+20% per ([0-9]+) round`, (m) => `The world reacts: wave of solidarity for ${P(m[1])}: strength +20% for ${m[2]} rounds`);
  rule(`Impatto: il missile di (.+?) colpisce (.+) \\((.+)\\): forza −20% per ([0-9]+) round`, (m) => `Impact: ${m[1]}'s missile hits ${P(m[2])} (${P(m[3])}): strength −20% for ${m[4]} rounds`);
  rule(`Intercettato: la contraerea ${DI}(.+) abbatte il missile di (.+?) su (.+)`, (m) => `Intercepted: the air defence of ${P(m[1])} shoots down ${m[2]}'s missile on ${P(m[3])}`);
  rule(`Il mondo reagisce: troppo potere ${A}(.+), i vicini si coalizzano`, (m) => `The world reacts: too much power for ${P(m[1])}, the neighbours band together`);
  rule(`Il mondo reagisce: diffidenza internazionale verso (?:il |lo |la |l'|i |gli |le )?(.+): forza −15% per ([0-9]+) round`, (m) => `The world reacts: international distrust of ${P(m[1])}: strength −15% for ${m[2]} rounds`);
  rule(`Intervento degli spettatori: disordini ${IN}(.+): forza −15% per 5 round`, (m) => `Viewers' intervention: unrest in ${P(m[1])}: strength −15% for 5 rounds`);
  rule(`Intervento degli spettatori: sabotata la tratta (.+)`, (m) => `Viewers' intervention: route ${route(m[1])} sabotaged`);
  rule(`Intervento degli spettatori: tregua imposta tra (.+)`, (m) => `Viewers' intervention: truce imposed between ${list(m[1])}`);
  rule(`Cessate il fuoco tra (.+)`, (m) => `Ceasefire between ${list(m[1])}`);
  rule(`Cessano le ostilità tra (.+)`, (m) => `Hostilities cease between ${list(m[1])}`);
  rule(`Fronte silenzioso: tregua di fatto tra (.+)`, (m) => `Quiet front: de facto truce between ${list(m[1])}`);
  rule(`(?:Guerra finale|Inizia la guerra finale): restano (\\d+) imperi, .+`, (m) => `Final war: ${m[1]} empires remain, all treaties void`);
  // disordini dopo le conquiste
  rule(`Territori occupati in rivolta contro ${ART}(.+)`, (m) => `Occupied territories revolt against ${P(m[1])}`);
  rule(`Occupazione insostenibile: insurrezioni contro ${ART}(.+)`, (m) => `Untenable occupation: uprisings against ${P(m[1])}`);
  rule(`Disordini nei territori annessi ${DA}(.+)`, (m) => `Unrest in the lands annexed by ${P(m[1])}`);
  rule(`(.+) non riesce a governare le terre conquistate: disordini e rivolte`, (m) => `${P(m[1])} cannot govern its conquests: unrest and revolts`);
  // cronaca
  rule(`Cade ${ART}(.+) \\(fino a (\\d+) territori\\), eliminato ${DA}(.+)`, (m) => `Fall of ${P(m[1])} (peak of ${m[2]} territories), eliminated by ${P(m[3])}`);
  // epidemie (js/economia.js)
  const MAL = { "la febbre grigia": "grey fever", "la tosse nera": "black cough", "l'influenza rossa": "red flu", "il morbo del sonno": "sleeping sickness", "la febbre delle paludi": "marsh fever", "la peste bianca": "white plague", "il virus Kappa": "the Kappa virus", "la febbre emorragica": "haemorrhagic fever", "il morbo azzurro": "blue sickness", "l'influenza del Nord": "northern flu" };
  const MK = "(" + Object.keys(MAL).map((k) => esc(k)).join("|") + ")", mk = (x) => MAL[x.charAt(0).toLowerCase() + x.slice(1)] || x;
  const MKC = "(" + Object.keys(MAL).map((k) => esc(k.charAt(0).toUpperCase() + k.slice(1))).join("|") + ")"; // a inizio frase
  const EK = { "la rotta navale": "the sea route", "il corridoio": "the corridor", "la tratta aerea": "the air route", "la rotta del contrabbando": "the smuggling route", "la tratta": "the route" };
  rule(`Nuova epidemia ${IN}(.+?): ${MK}`, (m) => `New epidemic in ${P(m[1])}: ${mk(m[2])}`);
  rule(`Intervento degli spettatori: ${MK} esplode ${IN}(.+)`, (m) => `Viewers' intervention: ${mk(m[1])} breaks out in ${P(m[2])}`);
  rule(`${MKC} arriva ${IN}(.+?) lungo (la rotta navale|il corridoio|la tratta aerea|la rotta del contrabbando|la tratta) (.+)`, (m) => `${mk(m[1])} reaches ${P(m[2])} along ${EK[m[3]]} ${route(m[4])}`);
  rule(`${MKC} si allarga ${IN}(.+)`, (m) => `${mk(m[1])} spreads to ${P(m[2])}`);
  rule(`Fine dell'epidemia: ${MK} ha colpito (\\d+) paesi`, (m) => `The epidemic is over: ${mk(m[1])} struck ${m[2]} countries`);
  // commercio
  const RK = "(rotta navale|corridoio|tratta aerea)", rk = (x) => ({ "rotta navale": "sea route", corridoio: "corridor", "tratta aerea": "air route" }[x]);
  rule(`Accordo commerciale tra alleati: ${RK} (.+)`, (m) => `Trade agreement between allies: ${rk(m[1])} ${route(m[2])}`);
  const nomeBlocco = (n) => n.split(" · ").map(P).join(" · ");
  rule(`(.+?) e (.+?) firmano un patto di difesa`, (m) => `${P(m[1])} and ${P(m[2])} sign a defence pact`);
  rule(`(.+?) (chiede|chiedono) l'autonomia a (.+)`, (m) => `${P(m[1])} ${m[2] === "chiede" ? "requests" : "request"} autonomy from ${P(m[3])}`);
  rule(`Nasce (.+?): (.+?) (diventa|diventano) stato associato di (.+)`, (m) => `${P(m[1])} is founded: ${P(m[2])} ${m[3] === "diventa" ? "becomes" : "become"} an associated state of ${P(m[4])}`);
  rule(`Nasce (.+?): (.+?) (si stacca|si staccano) da (.+)\\. Guerra d'indipendenza`, (m) => `${P(m[1])} is founded: ${P(m[2])} ${m[3] === "si stacca" ? "breaks" : "break"} away from ${P(m[4])}. War of independence`);
  rule(`Nasce (.+?): (.+?) (si stacca|si staccano) al crollo di (.+)`, (m) => `${P(m[1])} is founded: ${P(m[2])} ${m[3] === "si stacca" ? "breaks" : "break"} away as ${P(m[4])} collapses`);
  rule(`Nasce (.+?): (.+?) guida il patto di difesa`, (m) => `${nomeBlocco(m[1])} is founded: ${P(m[2])} leads the defence pact`);
  rule(`Si scioglie (.+)`, (m) => `${nomeBlocco(m[1])} dissolves`);
  rule(`L'alleanza si estende ai commerci: ${RK} (.+)`, (m) => `The alliance extends to trade: ${rk(m[1])} ${route(m[2])}`);
  rule(`Riapertura dei commerci dopo la pace: ${RK} (.+)`, (m) => `Trade resumes after the peace: ${rk(m[1])} ${route(m[2])}`);
  rule(`Normalizzazione dei rapporti: ${RK} (.+)`, (m) => `Relations normalised: ${rk(m[1])} ${route(m[2])}`);
  rule(`Guerra prolungata: chiusa la tratta (.+)`, (m) => `Prolonged war: route ${route(m[1])} closed`);
  rule(`Commerci interrotti dalla guerra: ${RK} (.+)`, (m) => `Trade halted by the war: ${rk(m[1])} ${route(m[2])}`);
  rule(`Rottura diplomatica: (.+) chiudono la tratta (.+)`, (m) => `Diplomatic rupture: ${list(m[1])} close route ${route(m[2])}`);
  rule(`Regimi ostili: soppressa la tratta (.+)`, (m) => `Hostile regimes: route ${route(m[1])} suspended`);
  rule(`Accordo commerciale: nuova rotta navale (.+)`, (m) => `Trade agreement: new sea route ${route(m[1])}`);
  rule(`Aperta la rotta navale (.+)`, (m) => `Sea route ${route(m[1])} opened`);
  rule(`Aperto il corridoio commerciale (.+)`, (m) => `Trade corridor ${route(m[1])} opened`);
  rule(`Accordo doganale: corridoio (.+)`, (m) => `Customs agreement: corridor ${route(m[1])}`);
  rule(`Inaugurato il ponte aereo (.+)`, (m) => `Air bridge ${route(m[1])} inaugurated`);
  rule(`Inaugurata la linea aerea (.+)`, (m) => `New air link ${route(m[1])}`);
  rule(`Conquista ${DI}(.+): chiusa la tratta (.+)`, (m) => `Conquest of ${nome(m[1])}: route ${route(m[2])} closed`);
  rule(`Occupazione ${DI}(.+): sospesa la tratta (.+)`, (m) => `Occupation of ${nome(m[1])}: route ${route(m[2])} suspended`);
  rule(`Accordo aereo: nuova tratta (.+)`, (m) => `Air agreement: new route ${route(m[1])}`);
  rule(`Blocco navale ${DI}(.+?): chiusa la rotta (.+)`, (m) => `Naval blockade by ${P(m[1])}: route ${route(m[2])} closed`);
  rule(`La flotta ${DI}(.+?) blocca la rotta (.+)`, (m) => `The fleet of ${P(m[1])} blockades route ${route(m[2])}`);
  rule(`Porti assediati: (.+?) chiude la rotta (.+)`, (m) => `Ports besieged: ${P(m[1])} closes route ${route(m[2])}`);
  rule(`(?:Mercantile dirottato|Cargo sequestrato) sulla rotta (.+?): accuse a (.+)`, (m) => `Freighter seized on route ${route(m[1])}: ${P(m[2])} blamed`);
  rule(`Volo cargo dirottato sulla tratta (.+?): accuse a (.+)`, (m) => `Cargo flight hijacked on route ${route(m[1])}: ${P(m[2])} blamed`);
  rule(`Pirati sequestrano un cargo sulla rotta (.+)`, (m) => `Pirates seize a freighter on route ${route(m[1])}`);
  rule(`Attacco pirata sulla rotta (.+)`, (m) => `Pirate attack on route ${route(m[1])}`);
  rule(`Petroliera dirottata sulla rotta (.+)`, (m) => `Tanker hijacked on route ${route(m[1])}`);
  rule(`(?:Dirottamento aereo|Volo cargo dirottato) sulla tratta (.+)`, (m) => `Cargo flight hijacked on route ${route(m[1])}`);
  rule(`Sabotaggio della ferrovia (.+)`, (m) => `Railway ${route(m[1])} sabotaged`);
  rule(`Attentato al valico di frontiera (.+)`, (m) => `Bombing at the ${route(m[1])} border crossing`);
  rule(`Oleodotto (.+) sabotato`, (m) => `Pipeline ${route(m[1])} sabotaged`);
  rule(`Ponte di confine distrutto: corridoio (.+) chiuso`, (m) => `Border bridge destroyed: corridor ${route(m[1])} closed`);
  rule(`Embargo: (.+?) sospende i commerci con ${ART}(.+)`, (m) => `Embargo: ${P(m[1])} suspends trade with ${P(m[2])}`);
  rule(`Sanzioni ${DI}(.+?) contro ${ART}(.+): tratte chiuse`, (m) => `Sanctions by ${P(m[1])} against ${P(m[2])}: routes closed`);
  rule(`Uragano sulla rotta (.+): traffico sospeso`, (m) => `Hurricane on route ${route(m[1])}: traffic suspended`);
  rule(`(Uragano|Tifone|Ciclone) ([^ ]+) tocca terra: danni e allagamenti a (.+?)(?: e altri ([0-9]+) territori)?`, (m) => `${{ Uragano: "Hurricane", Tifone: "Typhoon", Ciclone: "Cyclone" }[m[1]]} ${m[2]} makes landfall: damage and flooding in ${m[3].split(", ").map((x) => P(x)).join(", ")}${m[4] ? ` and ${m[4]} more territories` : ""}`);
  // risorse (js/risorse.js)
  rule(`Scoperta (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): un'enorme falda di acqua dolce`, (m) => `Discovery in ${P(m[1])}: a huge freshwater aquifer`);
  rule(`Scoperta (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): un giacimento di terre rare e litio`, (m) => `Discovery in ${P(m[1])}: a deposit of rare earths and lithium`);
  rule(`Scoperta (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): una miniera di uranio`, (m) => `Discovery in ${P(m[1])}: a uranium mine`);
  rule(`Scoperta (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): un nuovo giacimento di (petrolio|gas)`, (m) => `Discovery in ${P(m[1])}: a new ${m[2] === "gas" ? "gas" : "oil"} field`);
  rule(`(.+): una nuova rete di irrigazione trasforma le campagne, raccolti record di grano`, (m) => `${P(m[1])}: a new irrigation network transforms the countryside, record wheat harvests`);
  rule(`(Corsa al petrolio|Guerra per il petrolio|Mire sui pozzi di petrolio|Corsa al gas|Guerra per il gas|Mire sui gasdotti|Corsa al grano|Guerra per i granai|Fame di terre fertili|Corsa all'uranio|Guerra per le miniere di uranio|Corsa alle terre rare|Guerra per il litio|Mire sulle miniere di cobalto|Guerra per l'acqua|Corsa alle sorgenti|Mire sui fiumi): (.+)`, (m) => `${{ "Corsa al petrolio": "Oil rush", "Guerra per il petrolio": "War for oil", "Mire sui pozzi di petrolio": "Eyes on the oil wells", "Corsa al gas": "Gas rush", "Guerra per il gas": "War for gas", "Mire sui gasdotti": "Eyes on the pipelines", "Corsa al grano": "Grain rush", "Guerra per i granai": "War for the breadbaskets", "Fame di terre fertili": "Hunger for fertile land", "Corsa all'uranio": "Uranium rush", "Guerra per le miniere di uranio": "War for the uranium mines", "Corsa alle terre rare": "Rare-earth rush", "Guerra per il litio": "War for lithium", "Mire sulle miniere di cobalto": "Eyes on the cobalt mines", "Guerra per l'acqua": "War for water", "Corsa alle sorgenti": "Race for the springs", "Mire sui fiumi": "Eyes on the rivers" }[m[1]]}: ${P(m[2])}`);
  rule(`Programma nucleare fermo: (.+) non ha uranio, né alleati che glielo diano`, (m) => `Nuclear programme halted: ${P(m[1])} has no uranium, nor allies to supply it`);
  // merci, stretti e prezzi (js/economia.js, 23/11)
  const STR = { "lo stretto di Hormuz": "the Strait of Hormuz", "il canale di Suez": "the Suez Canal", "lo stretto di Bab el-Mandeb": "the Bab-el-Mandeb Strait", "lo stretto di Malacca": "the Strait of Malacca", "il canale di Panama": "the Panama Canal", "il Bosforo": "the Bosphorus", "lo stretto di Gibilterra": "the Strait of Gibraltar" };
  const STRE = `(${Object.keys(STR).join("|")})`;
  const MER = { petrolio: "oil", gas: "gas", cereali: "grain", "minerali critici": "critical minerals", uranio: "uranium", "acqua dolce": "fresh water" };
  const ferme = (x) => (!x ? "" : x.replace(/^ ?Ferma una rotta/, " One route halted").replace(/^ ?Ferme (\d+) rotte/, " $1 routes halted").replace(/: (.+)$/, (_, l) => ": " + l.split(", ").map((y) => MER[y] || y).join(", ")));
  rule(`(.+?) chiude ${STRE}: niente navi per la guerra\.(.*)`, (m) => `${P(m[1])} closes ${STR[m[2]]}: no ships because of the war.${ferme(m[3])}`);
  rule(`Guerra sul mare: (.+?) blocca ${STRE}\.(.*)`, (m) => `War at sea: ${P(m[1])} blocks ${STR[m[2]]}.${ferme(m[3])}`);
  rule(`Nave incagliata: bloccato ${STRE}\.(.*)`, (m) => `Ship aground: ${STR[m[1]]} blocked.${ferme(m[2])}`);
  rule(`Traffico fermo per un incidente: bloccato ${STRE}\.(.*)`, (m) => `Traffic halted by an accident: ${STR[m[1]]} blocked.${ferme(m[2])}`);
  rule(`Riapre ${STRE}: le navi tornano a passare`, (m) => `${STR[m[1]].replace(/^the/, "The")} reopens: ships are moving again`);
  rule(`Il prezzo (?:del |dei |dell')(petrolio|gas|cereali|minerali critici|uranio) vola: \\+(\\d+)%(?: \\(${STRE} chiuso\\))?`, (m) => `${MER[m[1]].charAt(0).toUpperCase() + MER[m[1]].slice(1)} prices soar: +${m[2]}%${m[3] ? ` (${STR[m[3]]} closed)` : ""}`);
  rule(`(Petrolio|Gas|Cereali|Minerali critici|Uranio): il prezzo torna normale`, (m) => `${MER[m[1].toLowerCase()].charAt(0).toUpperCase() + MER[m[1].toLowerCase()].slice(1)}: prices back to normal`);
  // tecnologie (js/tecnica.js, 23/11)
  const TEC = { "inaugura l'aviazione civile": "opens civil aviation", "sviluppa i missili balistici": "develops ballistic missiles", "lancia il primo satellite per le comunicazioni": "launches its first communications satellite",
    "accende la prima centrale nucleare": "switches on its first nuclear power plant", "accende la rete globale": "switches on the global network", "completa la sua costellazione di navigazione": "completes its navigation constellation",
    "porta in orbita una stazione spaziale": "puts a space station into orbit", "costruisce una base sulla Luna": "builds a base on the Moon", "accende il primo reattore a fusione": "switches on the first fusion reactor" };
  const TECP = { "inaugurano l'aviazione civile": "inaugura l'aviazione civile", "sviluppano i missili balistici": "sviluppa i missili balistici", "lanciano il primo satellite per le comunicazioni": "lancia il primo satellite per le comunicazioni",
    "accendono la prima centrale nucleare": "accende la prima centrale nucleare", "accendono la rete globale": "accende la rete globale", "completano la loro costellazione di navigazione": "completa la sua costellazione di navigazione",
    "portano in orbita una stazione spaziale": "porta in orbita una stazione spaziale", "costruiscono una base sulla Luna": "costruisce una base sulla Luna", "accendono il primo reattore a fusione": "accende il primo reattore a fusione" };
  const TECRE = [...Object.keys(TEC), ...Object.keys(TECP)].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  rule(`(Primo al mondo: )?(?:il |lo |la |l'|i |gli |le |Il |Lo |La |L'|I |Gli |Le )?(.+?) (${TECRE})`, (m) => { m = [m[0], m[2], m[3], m[1]]; const p = P(m[1]); const v = TEC[m[2]] || TEC[TECP[m[2]]]; return `${m[3] ? "First in the world: " : ""}${m[3] ? p : p.charAt(0).toUpperCase() + p.slice(1)} ${TECP[m[2]] ? v.replace(/^(\w+)s\b/, "$1").replace(/\bits\b/, "their") : v}`; });
  // attentati all'aereo presidenziale (server/interventi.js; Andrea 23/11: "il TG un po' in inglese e un po' in italiano")
  rule("Alleanza interrotta tra (.+?) e (.+)", (m) => `Alliance ended between ${P(m[1])} and ${P(m[2])}`);
  rule("Alleanza tra (.+?) e (.+)", (m) => `Alliance between ${P(m[1])} and ${P(m[2])}`);
  rule("Impatto nucleare: (.+?) conquista (.+)", (m) => `Nuclear impact: ${P(m[1])} takes ${P(m[2])}`);
  rule("Contraerea nucleare: aereo abbattuto su (.+)", (m) => `Nuclear air defence: aircraft shot down over ${P(m[1])}`);
  const presEN = (x) => (/, presidente /.test(x) ? x.replace(/, presidente (?:di |del |della |dello |dei |degli |delle |dell')(.+)$/, (_, n) => `, president of ${P(n)}`) : capoEN(x));
  rule(`Attentato: l'aereo di (.+?) è stato abbattuto in volo \\((?:destinazione )?(.+?)\\)\\. Il paese è nel caos: forza −25% per 5 round(?:\\. (.+))?`, (m) => `Assassination: the plane of ${presEN(m[1])} was shot down in flight (bound for ${P(m[2])}). The country is in chaos: strength −25% for 5 rounds${m[3] ? ". " + (frase(m[3]) || m[3]) : ""}`);
  rule(`Attentato sventato: la scorta (?:di |del |della |dello |dei |degli |delle |dell')(.+?) abbatte gli aggressori e (.+?) arriva illeso a destinazione \\((.+?)\\)\\. L'operazione era finanziata da (.+)`, (m) => `Assassination foiled: the escort of ${P(m[1])} shoots down the attackers and ${presEN(m[2])} lands safely (${P(m[3])}). The operation was funded by ${m[4]}`);
  rule(`Attentato annullato: il volo presidenziale verso (.+) non c'era più`, (m) => `Assassination called off: the presidential flight to ${P(m[1])} no longer existed`);
  rule(`Attentato (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+)`, (m) => `Assassination in ${P(m[1])}`);
  // spedizioni degli spettatori (23/11)
  rule(`Spedizione degli spettatori\\. (.+)`, (m) => `Viewers' expedition. ${frase(m[1]) || m[1]}`);
  rule(`Spedizione degli spettatori (?:in |nel |nella |nello |nei |negli |nelle |nell')(.+?): niente di utile, si torna a mani vuote`, (m) => `Viewers' expedition to ${P(m[1])}: nothing useful, back empty-handed`);
  // piani coordinati degli spettatori (server/interventi.js)
  rule(`Piano coordinato degli spettatori a favore (?:di |del |della |dello |dei |degli |delle |dell')(.+?) \((.+)\): stabilità \+(\d+)`, (m) => `Viewers' coordinated plan for ${P(m[1])} (${m[2].split(", ").map((x) => ({ sostegno: "support", ricostruzione: "reconstruction", "scudo antimissile": "missile shield", ispettori: "inspectors" }[x] || x)).join(", ")}): stability +${m[3]}`);
  rule(`Piano coordinato degli spettatori contro (.+?) \((.+)\): il governo vacilla, stabilità −(\d+)`, (m) => `Viewers' coordinated plan against ${P(m[1])} (${m[2].split(", ").map((x) => ({ disordini: "unrest", epidemia: "epidemic", "colpo di stato": "coup", "guerra civile": "civil war", "blocco totale": "total blockade" }[x] || x)).join(", ")}): the government wobbles, stability −${m[3]}`);
  rule(`Mare in burrasca sulla rotta (.+): traffico sospeso`, (m) => `Rough seas on route ${route(m[1])}: traffic suspended`);
  rule(`Sciopero dei portuali: rotta (.+) ferma`, (m) => `Dockworkers' strike: route ${route(m[1])} halted`);
  rule(`Attacco informatico ai porti: rotta (.+) ferma`, (m) => `Cyberattack on the ports: route ${route(m[1])} halted`);
  rule(`Portacontainer incagliata: rotta (.+) bloccata`, (m) => `Container ship aground: route ${route(m[1])} blocked`);
  rule("su questo lato del fronte ci sono già (\\d+) sostegni in attesa", (m) => "This side already has " + m[1] + " pending support actions");
  rule("da (\\d+) a (\\d+) paesi invitati, diversi da chi propone", (m) => "Invite " + m[1] + " to " + m[2] + " countries other than the proposer");
  rule("Sfondamento: (.+) prende (.+)", (m) => P(m[1]) + " takes " + P(m[2]));
  rule("(.+) si arrende a (.+)", (m) => P(m[1]) + " surrenders to " + P(m[2]));
  // casus belli "Motivo: valore"
  rule(`Scontro ideologico: (\\w+) contro (\\w+)`, (m) => `Ideological clash: ${ideo(m[1])} versus ${ideo(m[2])}`);
  rule(`Intervento contro il regime (\\w+): (.+)`, (m) => `Intervention against the ${IDEO1[m[1]] || m[1]} regime: ${list(m[2])}`);
  rule(`Politica espansionistica: governo (\\w+)`, (m) => `Expansionist policy: ${IDEO1[m[1]] || m[1]} government`);
  rule(`(${Object.keys(WHY).map(esc).join("|")}): accuse a (.+)`, (m) => `${WHY[m[1]]}: ${P(m[2])} blamed`);
  rule(`(${Object.keys(WHY).map(esc).join("|")}): (.+)`, (m) => `${WHY[m[1]]}: ${list(m[2])}`);
  rule(`(${Object.keys(WHY).map(esc).join("|")})`, (m) => WHY[m[1]]);
  rule(`(.+) torna (.+)`, (m) => `${P(m[1])} becomes ${P(m[2])} again`); // cambio di nome all'indietro (in fondo: è generica)

  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fcache = new Map();
  // traduce una frase; se non la riconosce restituisce null (frase) o il testo originale (t)
  function frase(s) {
    if (s == null) return s;
    if (fcache.has(s)) return fcache.get(s);
    let out = WHYFIX[s] || null;
    if (!out) for (const [re, fn] of R) { const m = s.match(re); if (m) { out = fn(m); if (out) break; } }
    if (out) out = cap(out);
    fcache.set(s, out);
    return out;
  }
  window.GD_EN = {
    nome, P, frase,
    t: (s) => frase(s) || nome(s),
    gov: (s) => GOV[s] || s,
    ideo, known: (s) => !!parse(s),
    // etichette dei fattori di forza (fortuna, sventura, eventi sulle tratte)
    label: (s) => FORT[s] || { "Aiuti internazionali": "International aid", "Stato d'emergenza": "State of emergency", Riarmo: "Rearmament", "Blocco navale": "Naval blockade", Dirottamento: "Hijacking", Sabotaggio: "Sabotage", Embargo: "Embargo" }[s] || s,
  };
})();
