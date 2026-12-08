'use strict';

// Spielerprofil: Coins, gekaufte Figuren und Kartenskins, aktuelle Auswahl.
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

  const KARTEN = [
    { id: 'klassik', name: 'Klassisch', preis: 0 },
    { id: 'moos', name: 'Moos', preis: 100 },
    { id: 'nacht', name: 'Mitternacht', preis: 150 },
    { id: 'kirsch', name: 'Kirschblüte', preis: 150 },
    { id: 'gold', name: 'Gold', preis: 300 }
  ];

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
      figuren: FIGUREN.filter(f => !f.preis).map(f => f.id),
      skins: KARTEN.filter(k => !k.preis).map(k => k.id)
    };
  }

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
    return art === 'figur' ? FIGUREN : KARTEN;
  }

  function besitzt(art, id) {
    return (art === 'figur' ? daten.figuren : daten.skins).includes(id);
  }

  // Gibt null bei Erfolg zurück, sonst eine Fehlermeldung.
  function kaufen(art, id) {
    const eintrag = katalog(art).find(e => e.id === id);
    if (!eintrag) return 'Unbekannter Artikel.';
    if (besitzt(art, id)) return null;
    if (daten.coins < eintrag.preis) return 'Dir fehlen noch ' + (eintrag.preis - daten.coins) + ' Coins.';
    daten.coins -= eintrag.preis;
    (art === 'figur' ? daten.figuren : daten.skins).push(id);
    waehlen(art, id);
    return null;
  }

  function waehlen(art, id) {
    if (!besitzt(art, id)) return false;
    if (art === 'figur') daten.figur = id;
    else daten.karten = id;
    speichern();
    return true;
  }

  function belohnen(titel) {
    const coins = BELOHNUNG[titel] ?? 10;
    daten.coins += coins;
    speichern();
    return coins;
  }

  function figur(id = daten.figur) {
    return FIGUREN.find(f => f.id === id) ?? FIGUREN[0];
  }

  return {
    FIGUREN, KARTEN, BELOHNUNG,
    get coins() { return daten.coins; },
    get figurId() { return daten.figur; },
    get kartenId() { return daten.karten; },
    figur, besitzt, kaufen, waehlen, belohnen,
    beiAenderung(fn) { hoerer.push(fn); fn(daten); },
    // Zum Testen in der Konsole: Profil.zuruecksetzen()
    zuruecksetzen() { daten = standard(); speichern(); }
  };
})();

if (typeof module !== 'undefined') module.exports = Profil;
