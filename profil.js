'use strict';

// Spielerprofil: Coins, gekaufte Figuren, Kartenskins und Rahmen, aktuelle Auswahl, Erfolge.
// Wird im Browser (localStorage) gespeichert. Für das LAN-Spiel bleibt das Profil
// auf dem eigenen Rechner; an den Server muss nur die gewählte Figur geschickt werden.
const Profil = (() => {
  const FIGUREN = [
    { id: 'fuchs', name: 'Fuchs', preis: 0 },
    { id: 'eule', name: 'Eule', preis: 0 },
    { id: 'waschbaer', name: 'Waschbär', preis: 0 },
    { id: 'reh', name: 'Reh', preis: 150 },
    { id: 'igel', name: 'Igel', preis: 150 },
    { id: 'eichhoernchen', name: 'Eichhörnchen', preis: 200 },
    { id: 'hase', name: 'Hase', preis: 200 },
    { id: 'dachs', name: 'Dachs', preis: 300 }
  ];

  // Das Aussehen der Skins steht in tisch.css (die ersten fünf) und extras.css (die neuen).
  const KARTEN = [
    { id: 'klassik', name: 'Klassisch', preis: 0 },
    { id: 'moos', name: 'Moos', preis: 100 },
    { id: 'nacht', name: 'Mitternacht', preis: 150 },
    { id: 'kirsch', name: 'Kirschblüte', preis: 150 },
    { id: 'ozean', name: 'Ozean', preis: 150 },
    { id: 'retro', name: 'Retro', preis: 200 },
    { id: 'lava', name: 'Lava', preis: 250 },
    { id: 'gold', name: 'Gold', preis: 300 },
    { id: 'holo', name: 'Holo', preis: 500 }
  ];

  // Rahmen um den eigenen Avatar (am Tisch, in der Rangliste und im Lobby-Dialog).
  const RAHMEN = [
    { id: 'standard', name: 'Holz', preis: 0 },
    { id: 'silber', name: 'Silber', preis: 100 },
    { id: 'eis', name: 'Eis', preis: 200 },
    { id: 'gold', name: 'Gold', preis: 250 },
    { id: 'feuer', name: 'Feuer', preis: 350 },
    { id: 'regenbogen', name: 'Regenbogen', preis: 500 }
  ];

  // Je Art: Katalog, Liste der gekauften Ids und Feld mit der aktuellen Auswahl.
  const ARTEN = {
    figur: { liste: FIGUREN, besitz: 'figuren', wahl: 'figur' },
    karten: { liste: KARTEN, besitz: 'skins', wahl: 'karten' },
    rahmen: { liste: RAHMEN, besitz: 'rahmenBesitz', wahl: 'rahmen' }
  };

  // Coins pro Runde je nach Platzierung.
  const BELOHNUNG = { 'König': 40, 'Vize-König': 25, 'Bürger': 15, 'Vize-Bettler': 15, 'Bettler': 10 };
  const START_COINS = 50;
  const KEY = 'bettler-profil';

  let daten = laden();
  const hoerer = [];

  function standard() {
    return {
      coins: START_COINS,
      figur: 'fuchs',
      karten: 'klassik',
      rahmen: 'standard',
      figuren: FIGUREN.filter(f => !f.preis).map(f => f.id),
      skins: KARTEN.filter(k => !k.preis).map(k => k.id),
      rahmenBesitz: RAHMEN.filter(r => !r.preis).map(r => r.id),
      erfolge: {},   // id -> Zeitpunkt der Freischaltung
      stats: {}      // Zähler für Erfolge, z. B. gespielte Runden
    };
  }

  // Ältere Profile haben noch keine Rahmen: fehlende Felder kommen aus standard().
  function laden() {
    try {
      const gespeichert = JSON.parse(localStorage.getItem(KEY));
      if (gespeichert && typeof gespeichert.coins === 'number') return { ...standard(), ...gespeichert };
    } catch { /* kein oder kaputtes Profil */ }
    return standard();
  }

  function speichern() {
    try { localStorage.setItem(KEY, JSON.stringify(daten)); } catch { /* privater Modus o. Ä. */ }
    hoerer.forEach(fn => fn(daten));
  }

  function katalog(art) {
    return ARTEN[art].liste;
  }

  function besitzt(art, id) {
    return daten[ARTEN[art].besitz].includes(id);
  }

  function gewaehlt(art) {
    return daten[ARTEN[art].wahl];
  }

  // Gibt null bei Erfolg zurück, sonst eine Fehlermeldung.
  function kaufen(art, id) {
    const eintrag = katalog(art).find(e => e.id === id);
    if (!eintrag) return 'Unbekannter Artikel.';
    if (besitzt(art, id)) return null;
    if (daten.coins < eintrag.preis) return 'Dir fehlen noch ' + (eintrag.preis - daten.coins) + ' Coins.';
    daten.coins -= eintrag.preis;
    daten[ARTEN[art].besitz] = [...daten[ARTEN[art].besitz], id];
    waehlen(art, id);
    return null;
  }

  function waehlen(art, id) {
    if (!besitzt(art, id)) return false;
    daten[ARTEN[art].wahl] = id;
    speichern();
    return true;
  }

  function belohnen(titel) {
    const coins = BELOHNUNG[titel] ?? 10;
    daten.coins += coins;
    speichern();
    return coins;
  }

  // Für Casino & Co.: zieht ab oder schreibt gut. false, wenn das Geld nicht reicht.
  function coinsAendern(delta) {
    if (daten.coins + delta < 0) return false;
    daten.coins += delta;
    speichern();
    return true;
  }

  function figur(id = daten.figur) {
    return FIGUREN.find(f => f.id === id) ?? FIGUREN[0];
  }

  function hatErfolg(id) {
    return Boolean(daten.erfolge[id]);
  }

  function erfolgSetzen(id) {
    if (hatErfolg(id)) return false;
    daten.erfolge = { ...daten.erfolge, [id]: Date.now() };
    speichern();
    return true;
  }

  function zaehle(key, n = 1) {
    daten.stats = { ...daten.stats, [key]: (daten.stats[key] || 0) + n };
    speichern();
    return daten.stats[key];
  }

  return {
    FIGUREN, KARTEN, RAHMEN, BELOHNUNG,
    get coins() { return daten.coins; },
    get figurId() { return daten.figur; },
    get kartenId() { return daten.karten; },
    get rahmenId() { return daten.rahmen; },
    get erfolge() { return daten.erfolge; },
    get stats() { return daten.stats; },
    katalog, gewaehlt, figur, besitzt, kaufen, waehlen, belohnen, coinsAendern,
    hatErfolg, erfolgSetzen, zaehle,
    beiAenderung(fn) { hoerer.push(fn); fn(daten); },
    // Zum Testen in der Konsole: Profil.zuruecksetzen()
    zuruecksetzen() { daten = standard(); speichern(); }
  };
})();

if (typeof module !== 'undefined') module.exports = Profil;
