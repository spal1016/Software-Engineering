'use strict';

// Spiellogik für Bettler (Arschloch) – ohne DOM.
// Läuft im Browser und lässt sich später unverändert in einem Node-Server für das
// LAN-Spiel verwenden: const Bettler = require('./bettler.js');
//
// Regeln in dieser Version:
// - 52 Karten, Rangfolge 2 (niedrigste) bis Ass (höchste); die Farbe spielt keine Rolle.
// - Wer einen Stich eröffnet, legt 1–4 Karten gleichen Werts.
// - Die anderen müssen dieselbe Anzahl mit höherem Wert legen oder passen.
// - Passen alle anderen hintereinander, gewinnt der letzte Leger den Stich und eröffnet neu.
// - Wer zuerst keine Karten mehr hat, wird König, wer übrig bleibt, wird Bettler.
// - Ab Runde 2 tauschen König und Bettler zwei Karten, Vize-König und Vize-Bettler eine.
const Bettler = (() => {
  const FARBEN = ['kreuz', 'pik', 'herz', 'karo'];
  const WERTE = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const SYMBOL = { kreuz: '♣', pik: '♠', herz: '♥', karo: '♦' };

  function neuesDeck() {
    const deck = [];
    for (const farbe of FARBEN) {
      WERTE.forEach((wert, rang) => deck.push({ id: wert + farbe, wert, farbe, rang }));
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
    return hand.sort((a, b) => a.rang - b.rang || FARBEN.indexOf(a.farbe) - FARBEN.indexOf(b.farbe));
  }

  function kartenName(karte) {
    return karte.wert + SYMBOL[karte.farbe];
  }

  // Titel nach Platzierung: 1. König … letzter Bettler.
  function titel(platz, anzahl) {
    if (platz === 0) return 'König';
    if (platz === anzahl - 1) return 'Bettler';
    if (anzahl >= 4 && platz === 1) return 'Vize-König';
    if (anzahl >= 4 && platz === anzahl - 2) return 'Vize-Bettler';
    return 'Bürger';
  }

  function neuesSpiel(spielerListe) {
    const state = {
      spieler: spielerListe.map((s, i) => ({ id: i, name: s.name, bot: Boolean(s.bot), hand: [] })),
      runde: 0,
      platzierung: [],     // Reihenfolge der letzten Runde (Spieler-Indizes)
      phase: 'spiel',      // 'spiel' | 'ende'
      stich: null,         // { karten, anzahl, rang, von }
      amZug: 0,
      passeInFolge: 0,
      gepasst: [],         // wer im laufenden Stich gepasst hat (nur für die Anzeige)
      fertig: [],          // Reihenfolge, in der Spieler ausgespielt haben
      tausch: [],          // Kartentausch zu Rundenbeginn (für die Anzeige)
      ereignis: null       // letztes Ereignis für Animationen und Texte
    };
    neueRunde(state);
    return state;
  }

  function neueRunde(state, zufall) {
    const n = state.spieler.length;
    const deck = mischen(neuesDeck(), zufall);
    state.spieler.forEach(s => { s.hand = []; });
    deck.forEach((karte, i) => state.spieler[i % n].hand.push(karte));
    state.spieler.forEach(s => sortieren(s.hand));

    state.runde += 1;
    state.phase = 'spiel';
    state.stich = null;
    state.passeInFolge = 0;
    state.gepasst = [];
    state.tausch = [];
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

  function tauschen(state, armIdx, reichIdx, anzahl) {
    const arm = state.spieler[armIdx];
    const reich = state.spieler[reichIdx];
    const beste = arm.hand.splice(arm.hand.length - anzahl, anzahl);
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
    if (state.amZug !== idx) return 'Du bist nicht dran.';
    if (!ids.length) return 'Wähle zuerst Karten aus.';
    const hand = state.spieler[idx].hand;
    const karten = ids.map(id => hand.find(k => k.id === id));
    if (karten.some(k => !k)) return 'Diese Karte hast du nicht.';
    if (karten.some(k => k.rang !== karten[0].rang)) return 'Nur Karten mit gleichem Wert zusammen legen.';
    const stich = state.stich;
    if (stich) {
      if (karten.length !== stich.anzahl) return 'Du musst genau ' + stich.anzahl + ' Karte(n) legen.';
      if (karten[0].rang <= stich.rang) return 'Deine Karten müssen höher sein.';
    }
    return null;
  }

  function spielen(state, idx, ids) {
    const fehler = pruefeZug(state, idx, ids);
    if (fehler) return { ok: false, fehler };

    const spieler = state.spieler[idx];
    const karten = ids.map(id => spieler.hand.find(k => k.id === id));
    spieler.hand = spieler.hand.filter(k => !ids.includes(k.id));
    state.stich = { karten, anzahl: karten.length, rang: karten[0].rang, von: idx };
    state.passeInFolge = 0;
    state.gepasst = [];
    state.ereignis = { typ: 'gelegt', von: idx, karten };

    if (!spieler.hand.length) {
      state.fertig.push(idx);
      state.ereignis.fertig = true;
    }
    if (pruefeRundenende(state)) return { ok: true };

    state.amZug = naechsterAktiver(state, idx);
    // Kann niemand mehr reagieren (alle anderen sind fertig), gehört der Stich dem Leger.
    if (state.amZug === idx) stichSchliessen(state);
    return { ok: true };
  }

  function passen(state, idx) {
    if (state.phase !== 'spiel') return { ok: false, fehler: 'Die Runde ist vorbei.' };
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
    state.ereignis = { ...state.ereignis, rundenende: true };
    return true;
  }

  // Einfache Bot-Strategie: niedrigste passende Kombination legen, Paare möglichst nicht zerreißen.
  function botZug(state, idx) {
    const hand = state.spieler[idx].hand;
    const gruppen = new Map();
    for (const k of hand) {
      if (!gruppen.has(k.rang)) gruppen.set(k.rang, []);
      gruppen.get(k.rang).push(k);
    }
    const liste = [...gruppen.values()].sort((a, b) => a[0].rang - b[0].rang);
    const stich = state.stich;

    if (!stich) {
      return { aktion: 'spielen', ids: liste[0].map(k => k.id) };
    }

    const passend = liste.filter(g => g[0].rang > stich.rang && g.length >= stich.anzahl);
    if (!passend.length) return { aktion: 'passen' };

    // Bevorzugt eine Gruppe mit genau der richtigen Größe.
    const genau = passend.find(g => g.length === stich.anzahl);
    const wahl = genau || passend[0];

    // Hohe Karten nicht verschwenden, solange noch viele Karten auf der Hand sind.
    const hoch = wahl[0].rang >= 11; // König oder Ass
    if (hoch && hand.length > 6 && stich.rang < 7 && Math.random() < 0.5) {
      return { aktion: 'passen' };
    }
    return { aktion: 'spielen', ids: wahl.slice(0, stich.anzahl).map(k => k.id) };
  }

  return {
    FARBEN, WERTE, SYMBOL,
    neuesSpiel, neueRunde, pruefeZug, spielen, passen, botZug,
    titel, kartenName, sortieren
  };
})();

if (typeof module !== 'undefined') module.exports = Bettler;
