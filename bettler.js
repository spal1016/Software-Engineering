'use strict';

// Spiellogik für Bettler (Arschloch) – ohne DOM.
// Läuft im Browser und lässt sich später unverändert in einem Node-Server für das
// LAN-Spiel verwenden: const Bettler = require('./bettler.js');
//
// Regeln in dieser Version:
// - 52 Karten + 4 Joker, Rangfolge 2 (niedrigste) bis Ass, darüber der Joker; die Farbe spielt keine Rolle.
// - Wer einen Stich eröffnet, legt 1–4 Karten gleichen Werts.
// - Die anderen müssen dieselbe Anzahl mit höherem Wert legen oder passen.
// - Ein Joker wird immer allein gelegt, schlägt alles (auch mehrere Asse) und
//   beendet den Stich sofort: Niemand muss mehr passen, der Leger eröffnet neu.
// - Passen alle anderen hintereinander, gewinnt der letzte Leger den Stich und eröffnet neu.
// - Wer zuerst keine Karten mehr hat, wird König, wer übrig bleibt, wird Bettler.
// - Ab Runde 2 tauschen König und Bettler zwei Karten, Vize-König und Vize-Bettler eine.
//   Joker muss dabei niemand abgeben: gegeben werden die höchsten normalen Karten.
//
// Duell (Herausforderung):
// - Jeder gewonnene Stich bringt einen Stich-Chip. Ein Duell kostet STICHE_PRO_DUELL Chips.
// - Nur wer am Zug ist, darf herausfordern; höchstens DUELLE_PRO_RUNDE Duelle pro Spieler und Runde
//   und nie zweimal hintereinander gegen denselben Spieler.
// - Beide würfeln, bei Gleichstand wird neu gewürfelt.
// - Der Gewinner sucht sich beim Verlierer eine Karte aus (auch einen Joker) und gibt ihm dafür
//   seine schlechteste. Verliert der Herausforderer, darf sich also der Herausgeforderte bedienen.
//
// Modus „Hausregeln“ (zusätzlich zu allem oben):
// - Revolution: Wer vier Gleiche legt, dreht die Rangfolge um – ab sofort schlägt niedrig hoch
//   (die 2 ist dann die stärkste Karte, das Ass die schwächste). Vier Gleiche drehen sie wieder zurück.
//   Der Joker bleibt immer die stärkste Karte. Mit der neuen Runde gilt wieder die normale Reihenfolge.
// - 8er setzt aus: Wer eine oder mehrere 8en legt, lässt den nächsten Spieler aussetzen.
// - Gleiche Karte: Man darf auch denselben Wert legen wie im Stich (statt nur höher);
//   dann setzt der nächste Spieler aus.
// - Aussetzen zählt wie Passen. Kommen 8er und gleiche Karte zusammen, setzen zwei Spieler aus.
const Bettler = (() => {
  const FARBEN = ['kreuz', 'pik', 'herz', 'karo'];
  const WERTE = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const SYMBOL = { kreuz: '♣', pik: '♠', herz: '♥', karo: '♦', joker: '★' };
  const JOKER_RANG = WERTE.length; // 13, eins über dem Ass
  const JOKER_ANZAHL = 4;
  const STICHE_PRO_DUELL = 2;
  const DUELLE_PRO_RUNDE = 2;

  // Welche Sonderregeln in welchem Modus gelten.
  const MODI = {
    normal: { name: 'Normal', revolution: false, achtAussetzen: false, gleicheKarte: false },
    haus: { name: 'Hausregeln', revolution: true, achtAussetzen: true, gleicheKarte: true }
  };

  const istJoker = karte => karte.farbe === 'joker';

  function neuesDeck() {
    const deck = [];
    for (const farbe of FARBEN) {
      WERTE.forEach((wert, rang) => deck.push({ id: wert + farbe, wert, farbe, rang }));
    }
    for (let i = 1; i <= JOKER_ANZAHL; i++) {
      deck.push({ id: 'joker' + i, wert: 'Joker', farbe: 'joker', rang: JOKER_RANG });
    }
    return deck;
  }

  function mischen(karten, zufall = Math.random) {
    const a = karten.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(zufall() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sortieren(hand) {
    return hand.sort((a, b) => a.rang - b.rang || FARBEN.indexOf(a.farbe) - FARBEN.indexOf(b.farbe) || a.id.localeCompare(b.id));
  }

  function kartenName(karte) {
    return istJoker(karte) ? 'Joker' : karte.wert + SYMBOL[karte.farbe];
  }

  // Titel nach Platzierung: 1. König … letzter Bettler.
  function titel(platz, anzahl) {
    if (platz === 0) return 'König';
    if (platz === anzahl - 1) return 'Bettler';
    if (anzahl >= 4 && platz === 1) return 'Vize-König';
    if (anzahl >= 4 && platz === anzahl - 2) return 'Vize-Bettler';
    return 'Bürger';
  }

  // Wie stark ein Wert gerade ist. Bei einer Revolution dreht sich die Reihenfolge um,
  // der Joker bleibt immer oben.
  function staerke(state, rang) {
    if (rang === JOKER_RANG) return 99;
    return state.revolution ? WERTE.length - 1 - rang : rang;
  }

  // Darf eine Gruppe mit diesem Wert auf den aktuellen Stich? (Anzahl wird extra geprüft.)
  function schlaegt(state, rang) {
    const stich = state.stich;
    if (!stich || rang === JOKER_RANG) return true;
    const a = staerke(state, rang);
    const b = staerke(state, stich.rang);
    return a > b || (a === b && state.regeln.gleicheKarte);
  }

  function neuesSpiel(spielerListe, optionen = {}) {
    const modus = MODI[optionen.modus] ? optionen.modus : 'normal';
    const state = {
      modus,
      regeln: { ...MODI[modus] },
      revolution: false,   // Rangfolge umgedreht (nur Hausregeln)
      spieler: spielerListe.map((s, i) => ({
        id: i, name: s.name, bot: Boolean(s.bot), hand: [],
        chips: 0,            // Stich-Chips für Duelle (pro Runde)
        duelle: 0,           // diese Runde schon angezettelte Duelle
        letztesZiel: null    // wen er zuletzt herausgefordert hat
      })),
      runde: 0,
      platzierung: [],     // Reihenfolge der letzten Runde (Spieler-Indizes)
      phase: 'spiel',      // 'spiel' | 'ende'
      stich: null,         // { karten, anzahl, rang, von }
      amZug: 0,
      passeInFolge: 0,
      gepasst: [],         // wer im laufenden Stich gepasst hat (nur für die Anzeige)
      fertig: [],          // Reihenfolge, in der Spieler ausgespielt haben
      tausch: [],          // Kartentausch zu Rundenbeginn (für die Anzeige)
      duell: null,         // laufendes Duell, wartet auf die Kartenwahl des Gewinners
      ereignis: null       // letztes Ereignis für Animationen und Texte
    };
    neueRunde(state);
    return state;
  }

  function neueRunde(state, zufall) {
    const n = state.spieler.length;
    const deck = mischen(neuesDeck(), zufall);
    state.spieler.forEach(s => {
      s.hand = [];
      s.chips = 0;
      s.duelle = 0;
      s.letztesZiel = null;
    });
    deck.forEach((karte, i) => state.spieler[i % n].hand.push(karte));
    state.spieler.forEach(s => sortieren(s.hand));

    state.runde += 1;
    state.phase = 'spiel';
    state.revolution = false;
    state.stich = null;
    state.passeInFolge = 0;
    state.gepasst = [];
    state.tausch = [];
    state.duell = null;
    state.ereignis = { typ: 'runde' };

    const alt = state.fertig.length === n ? state.fertig.slice() : [];
    state.platzierung = alt;
    state.fertig = [];

    if (alt.length) {
      // Kartentausch: der Schwächere gibt seine besten, der Stärkere seine schlechtesten Karten.
      tauschen(state, alt[n - 1], alt[0], 2);
      if (n >= 4) tauschen(state, alt[n - 2], alt[1], 1);
      // Der Bettler der letzten Runde fängt an.
      state.amZug = alt[n - 1];
    } else {
      // Erste Runde: wer die Kreuz 2 hat, fängt an.
      state.amZug = state.spieler.findIndex(s => s.hand.some(k => k.id === '2kreuz'));
    }
  }

  // Joker bleiben beim Tausch auf der Hand: abgegeben werden die höchsten normalen Karten
  // (meist Asse). Nur wer fast nur noch Joker hat, muss notfalls doch einen hergeben.
  function tauschen(state, armIdx, reichIdx, anzahl) {
    const arm = state.spieler[armIdx];
    const reich = state.spieler[reichIdx];
    let beste = arm.hand.filter(k => !istJoker(k)).slice(-anzahl);
    if (beste.length < anzahl) beste = beste.concat(arm.hand.filter(istJoker).slice(0, anzahl - beste.length));
    arm.hand = arm.hand.filter(k => !beste.includes(k));
    const schlechteste = reich.hand.splice(0, anzahl);
    reich.hand.push(...beste);
    arm.hand.push(...schlechteste);
    sortieren(arm.hand);
    sortieren(reich.hand);
    state.tausch.push({ von: armIdx, an: reichIdx, gegeben: beste, zurueck: schlechteste });
  }

  function aktiv(state, idx) {
    return state.spieler[idx].hand.length > 0;
  }

  function aktiveAnzahl(state) {
    return state.spieler.filter(s => s.hand.length > 0).length;
  }

  function naechsterAktiver(state, idx) {
    const n = state.spieler.length;
    for (let s = 1; s <= n; s++) {
      const j = (idx + s) % n;
      if (aktiv(state, j)) return j;
    }
    return idx;
  }

  // Prüft einen Zug. Gibt null zurück, wenn er gültig ist, sonst eine Fehlermeldung.
  function pruefeZug(state, idx, ids) {
    if (state.phase !== 'spiel') return 'Die Runde ist vorbei.';
    if (state.duell) return 'Erst muss das Duell entschieden werden.';
    if (state.amZug !== idx) return 'Du bist nicht dran.';
    if (!ids.length) return 'Wähle zuerst Karten aus.';
    const hand = state.spieler[idx].hand;
    const karten = ids.map(id => hand.find(k => k.id === id));
    if (karten.some(k => !k)) return 'Diese Karte hast du nicht.';
    if (karten.some(istJoker)) {
      // Der Joker geht immer – aber nur allein.
      return karten.length === 1 ? null : 'Ein Joker wird immer allein gelegt.';
    }
    if (karten.some(k => k.rang !== karten[0].rang)) return 'Nur Karten mit gleichem Wert zusammen legen.';
    const stich = state.stich;
    if (stich) {
      if (karten.length !== stich.anzahl) return 'Du musst genau ' + stich.anzahl + ' Karte(n) legen.';
      if (!schlaegt(state, karten[0].rang)) {
        const richtung = state.revolution ? 'niedriger' : 'höher';
        return state.regeln.gleicheKarte
          ? `Deine Karten müssen ${richtung} oder gleich sein.`
          : state.revolution ? 'Revolution! Deine Karten müssen niedriger sein.' : 'Deine Karten müssen höher sein.';
      }
    }
    return null;
  }

  function spielen(state, idx, ids) {
    const fehler = pruefeZug(state, idx, ids);
    if (fehler) return { ok: false, fehler };

    const spieler = state.spieler[idx];
    const karten = ids.map(id => spieler.hand.find(k => k.id === id));
    const joker = istJoker(karten[0]);
    const vorher = state.stich;
    const regeln = state.regeln;
    const gleich = Boolean(!joker && vorher && regeln.gleicheKarte && karten[0].rang === vorher.rang);
    const acht = !joker && regeln.achtAussetzen && karten[0].wert === '8';
    const revolution = !joker && regeln.revolution && karten.length === 4;

    spieler.hand = spieler.hand.filter(k => !ids.includes(k.id));
    state.stich = { karten, anzahl: karten.length, rang: karten[0].rang, von: idx };
    state.passeInFolge = 0;
    state.gepasst = [];
    state.ereignis = {
      typ: 'gelegt', von: idx, karten, joker,
      ueber: vorher ? { rang: vorher.rang, anzahl: vorher.anzahl, von: vorher.von } : null
    };
    if (gleich) state.ereignis.gleich = true;
    if (acht) state.ereignis.acht = true;
    if (revolution) {
      state.revolution = !state.revolution;
      state.ereignis.revolution = state.revolution ? 'an' : 'aus';
    }

    if (!spieler.hand.length) {
      state.fertig.push(idx);
      state.ereignis.fertig = true;
    }
    if (pruefeRundenende(state)) return { ok: true };

    // Joker: Stich ist sofort entschieden, keiner muss mehr passen.
    if (joker) {
      stichSchliessen(state);
      return { ok: true };
    }

    state.amZug = naechsterAktiver(state, idx);
    // Kann niemand mehr reagieren (alle anderen sind fertig), gehört der Stich dem Leger.
    if (state.amZug === idx) {
      stichSchliessen(state);
      return { ok: true };
    }

    // Aussetzen (8er und/oder gleiche Karte): zählt für den Betroffenen wie Passen.
    let aussetzen = (acht ? 1 : 0) + (gleich ? 1 : 0);
    if (aussetzen) {
      const ausgesetzt = [];
      const gegner = aktiveAnzahl(state) - (aktiv(state, idx) ? 1 : 0);
      while (aussetzen-- > 0 && state.amZug !== idx) {
        ausgesetzt.push(state.amZug);
        state.gepasst.push(state.amZug);
        state.passeInFolge += 1;
        state.amZug = naechsterAktiver(state, state.amZug);
      }
      state.ereignis.ausgesetzt = ausgesetzt;
      if (state.passeInFolge >= gegner || state.amZug === idx) stichSchliessen(state);
    }
    return { ok: true };
  }

  function passen(state, idx) {
    if (state.phase !== 'spiel') return { ok: false, fehler: 'Die Runde ist vorbei.' };
    if (state.duell) return { ok: false, fehler: 'Erst muss das Duell entschieden werden.' };
    if (state.amZug !== idx) return { ok: false, fehler: 'Du bist nicht dran.' };
    if (!state.stich) return { ok: false, fehler: 'Du eröffnest den Stich und darfst nicht passen.' };

    state.passeInFolge += 1;
    state.gepasst.push(idx);
    state.ereignis = { typ: 'gepasst', von: idx };

    // Alle noch aktiven Spieler außer dem letzten Leger haben gepasst?
    const leger = state.stich.von;
    const gegner = aktiveAnzahl(state) - (aktiv(state, leger) ? 1 : 0);
    if (state.passeInFolge >= gegner) {
      stichSchliessen(state);
    } else {
      state.amZug = naechsterAktiver(state, idx);
    }
    return { ok: true };
  }

  function stichSchliessen(state) {
    const leger = state.stich.von;
    state.spieler[leger].chips += 1;
    state.ereignis = { ...state.ereignis, stichVorbei: true, gewinner: leger };
    state.stich = null;
    state.passeInFolge = 0;
    state.gepasst = [];
    // Ist der Gewinner schon fertig, eröffnet der Nächste.
    state.amZug = aktiv(state, leger) ? leger : naechsterAktiver(state, leger);
  }

  function pruefeRundenende(state) {
    if (aktiveAnzahl(state) > 1) return false;
    const letzter = state.spieler.findIndex(s => s.hand.length > 0);
    if (letzter >= 0) {
      state.fertig.push(letzter);
      state.spieler[letzter].hand = [];
    }
    state.phase = 'ende';
    state.stich = null;
    state.duell = null;
    state.ereignis = { ...state.ereignis, rundenende: true };
    return true;
  }

  // ---------- Duell ----------

  // Grund, warum idx gerade niemanden (oder nicht ziel) herausfordern darf – oder null.
  function duellSperre(state, idx, ziel = null) {
    const s = state.spieler[idx];
    if (state.phase !== 'spiel') return 'Die Runde ist vorbei.';
    if (state.duell) return 'Es läuft schon ein Duell.';
    if (state.amZug !== idx) return 'Herausfordern geht nur, wenn du dran bist.';
    if (!aktiv(state, idx)) return 'Du hast keine Karten mehr.';
    if (s.duelle >= DUELLE_PRO_RUNDE) return 'Mehr als ' + DUELLE_PRO_RUNDE + ' Duelle pro Runde gehen nicht.';
    if (s.chips < STICHE_PRO_DUELL) return 'Du brauchst ' + STICHE_PRO_DUELL + ' Stiche für ein Duell (hast ' + s.chips + ').';
    if (ziel === null) return null;
    if (ziel === idx || !state.spieler[ziel]) return 'Ungültiger Gegner.';
    if (!aktiv(state, ziel)) return state.spieler[ziel].name + ' hat keine Karten mehr.';
    if (s.letztesZiel === ziel) return 'Nicht zweimal hintereinander gegen ' + state.spieler[ziel].name + '.';
    return null;
  }

  function duellZiele(state, idx) {
    if (duellSperre(state, idx)) return [];
    return state.spieler.map((_, j) => j).filter(j => !duellSperre(state, idx, j));
  }

  function herausfordern(state, idx, ziel, zufall = Math.random) {
    const fehler = duellSperre(state, idx, ziel);
    if (fehler) return { ok: false, fehler };
    const s = state.spieler[idx];
    s.chips -= STICHE_PRO_DUELL;
    s.duelle += 1;
    s.letztesZiel = ziel;

    const wuerfel = () => 1 + Math.floor(zufall() * 6);
    const wuerfe = [];
    let a, b;
    do {
      a = wuerfel();
      b = wuerfel();
      wuerfe.push([a, b]);
    } while (a === b);

    const gewinner = a > b ? idx : ziel;
    const verlierer = gewinner === idx ? ziel : idx;
    state.duell = { von: idx, ziel, wuerfe, gewinner, verlierer };
    state.ereignis = { typ: 'duell', ...state.duell };
    return { ok: true, duell: state.duell };
  }

  // Der Gewinner nimmt sich eine Karte des Verlierers und gibt seine schlechteste zurück.
  function duellNehmen(state, wer, kartenId) {
    const d = state.duell;
    if (!d) return { ok: false, fehler: 'Es läuft kein Duell.' };
    if (wer !== d.gewinner) return { ok: false, fehler: 'Nur der Gewinner darf aussuchen.' };
    const verl = state.spieler[d.verlierer];
    const gew = state.spieler[d.gewinner];
    const karte = verl.hand.find(k => k.id === kartenId);
    if (!karte) return { ok: false, fehler: 'Diese Karte hat der Verlierer nicht.' };

    verl.hand = verl.hand.filter(k => k.id !== kartenId);
    const zurueck = gew.hand.shift(); // Hand ist sortiert, vorne liegt die schlechteste
    gew.hand.push(karte);
    verl.hand.push(zurueck);
    sortieren(gew.hand);
    sortieren(verl.hand);

    state.duell = null;
    state.ereignis = { typ: 'duellEnde', ...d, genommen: karte, zurueck };
    return { ok: true, genommen: karte, zurueck };
  }

  // Bots nehmen einfach die stärkste Karte.
  function botDuellWahl(state) {
    const hand = state.spieler[state.duell.verlierer].hand;
    return hand[hand.length - 1].id;
  }

  // Fordert der Bot jemanden heraus? Gibt den Gegner zurück oder null.
  function botDuell(state, idx, zufall = Math.random) {
    const ziele = duellZiele(state, idx);
    if (!ziele.length || zufall() > 0.4) return null;
    // Am liebsten den, der kurz vor dem Ziel ist.
    ziele.sort((a, b) => state.spieler[a].hand.length - state.spieler[b].hand.length);
    return ziele[0];
  }

  // Lohnt sich für den Bot eine Revolution? Ja, wenn seine übrigen Karten danach stärker wären.
  function revolutionLohnt(state, hand, gruppe) {
    const rest = hand.filter(k => !istJoker(k) && !gruppe.includes(k));
    const jetzt = rest.reduce((s, k) => s + staerke(state, k.rang), 0);
    const danach = rest.reduce((s, k) => s + (WERTE.length - 1 - staerke(state, k.rang)), 0);
    return danach >= jetzt;
  }

  // Einfache Bot-Strategie: schwächste passende Kombination legen, Paare möglichst nicht zerreißen.
  function botZug(state, idx) {
    const hand = state.spieler[idx].hand;
    const st = rang => staerke(state, rang);
    const gruppen = new Map();
    for (const k of hand) {
      if (!gruppen.has(k.rang)) gruppen.set(k.rang, []);
      gruppen.get(k.rang).push(k);
    }
    const joker = gruppen.get(JOKER_RANG);
    const liste = [...gruppen.values()].filter(g => !istJoker(g[0])).sort((a, b) => st(a[0].rang) - st(b[0].rang));
    const stich = state.stich;
    const revoMoeglich = g => state.regeln.revolution && g.length === 4;

    if (!stich) {
      if (liste.length) {
        let g = liste[0];
        // Vier Gleiche nur legen, wenn die Revolution dem Bot hilft – sonst nur drei davon.
        if (revoMoeglich(g) && !revolutionLohnt(state, hand, g)) g = g.slice(0, 3);
        return { aktion: 'spielen', ids: g.map(k => k.id) };
      }
      return { aktion: 'spielen', ids: [joker[0].id] };
    }

    const passend = liste.filter(g => schlaegt(state, g[0].rang) && g.length >= stich.anzahl &&
      !(stich.anzahl === 4 && revoMoeglich(g) && !revolutionLohnt(state, hand, g)));
    if (!passend.length) {
      // Joker lohnt sich gegen starke Karten, Mehrlinge oder kurz vor Schluss.
      if (joker && (st(stich.rang) >= 9 || stich.anzahl >= 2 || hand.length <= 3) && Math.random() < 0.7) {
        return { aktion: 'spielen', ids: [joker[0].id] };
      }
      return { aktion: 'passen' };
    }

    // Bevorzugt eine Gruppe mit genau der richtigen Größe.
    const genau = passend.find(g => g.length === stich.anzahl);
    const wahl = genau || passend[0];

    // Starke Karten nicht verschwenden, solange noch viele Karten auf der Hand sind.
    const hoch = st(wahl[0].rang) >= 11; // die zwei stärksten Werte
    if (hoch && hand.length > 6 && st(stich.rang) < 7 && Math.random() < 0.5) {
      return { aktion: 'passen' };
    }
    return { aktion: 'spielen', ids: wahl.slice(0, stich.anzahl).map(k => k.id) };
  }

  return {
    FARBEN, WERTE, SYMBOL, JOKER_RANG, STICHE_PRO_DUELL, DUELLE_PRO_RUNDE, MODI,
    neuesSpiel, neueRunde, pruefeZug, spielen, passen, botZug, schlaegt, staerke,
    duellSperre, duellZiele, herausfordern, duellNehmen, botDuell, botDuellWahl,
    titel, kartenName, sortieren, istJoker
  };
})();

if (typeof module !== 'undefined') module.exports = Bettler;
