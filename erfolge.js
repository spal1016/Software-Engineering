'use strict';

// Erfolge im Steam-Stil: Popup unten rechts und eine Übersicht hinter dem Pokal-Button.
// Freigeschaltet wird von überall mit Erfolge.freischalten('id').
window.Erfolge = (() => {
  const $ = selector => document.querySelector(selector);

  // geheim: wird bis zur Freischaltung als „???“ angezeigt.
  const LISTE = [
    // Kartenspiel
    { id: 'erster_stich', icon: '🃏', name: 'Stichhaltig', text: 'Gewinne deinen ersten Stich.' },
    { id: 'koenig', icon: '👑', name: 'Es lebe der König', text: 'Werde zum ersten Mal König.' },
    { id: 'dynastie', icon: '🏰', name: 'Dynastie', text: 'Werde insgesamt 10-mal König.' },
    { id: 'bettler', icon: '🥫', name: 'Ganz unten', text: 'Werde Bettler. Passiert den Besten.' },
    { id: 'dauerbettler', icon: '🧦', name: 'Stammplatz im Keller', text: 'Werde insgesamt 5-mal Bettler.', geheim: true },
    { id: 'aufstieg', icon: '📈', name: 'Vom Tellerwäscher …', text: 'Werde König direkt nach einer Runde als Bettler.' },
    { id: 'stammgast', icon: '🪑', name: 'Stammgast', text: 'Spiele 10 Runden.' },
    { id: 'urgestein', icon: '🌳', name: 'Urgestein', text: 'Spiele 50 Runden.' },
    { id: 'joker', icon: '🤡', name: 'Clownfrühstück', text: 'Lege deinen ersten Joker.' },
    { id: 'jokerfan', icon: '🎪', name: 'Zirkusdirektor', text: 'Lege insgesamt 10 Joker.' },
    { id: 'joker_ass', icon: '💥', name: 'Ass? Lass mal.', text: 'Stich zwei oder mehr Asse mit einem Joker.' },
    { id: 'joker_ende', icon: '🎺', name: 'Mit Pauken und Tröten', text: 'Beende deine Runde mit einem Joker als letzter Karte.', geheim: true },
    { id: 'duell_sieg', icon: '⚔️', name: 'Wer hoch würfelt …', text: 'Gewinne ein Duell.' },
    { id: 'revolverheld', icon: '🤠', name: 'Revolverheld', text: 'Gewinne insgesamt 5 Duelle.' },
    { id: 'eigentor', icon: '🤦', name: 'Eigentor', text: 'Verliere ein Duell, das du selbst angezettelt hast.' },
    { id: 'patt', icon: '🎲', name: 'Nochmal!', text: 'Erlebe ein Duell mit Gleichstand.' },
    // Automat
    { id: 'slot_gewinn', icon: '🎰', name: 'Einarmiger Bandit', text: 'Gewinne zum ersten Mal am Automaten.' },
    { id: 'linien3', icon: '🎯', name: 'Dreifachtreffer', text: 'Gewinne mit einer Drehung auf drei Linien gleichzeitig.' },
    { id: 'high_roller', icon: '💎', name: 'High Roller', text: 'Dreh mit dem höchsten Einsatz.' },
    { id: 'dauerdreher', icon: '🌀', name: 'Dauerdreher', text: 'Dreh den Automaten 100-mal.' },
    { id: 'buecher', icon: '📚', name: 'Leseratte', text: 'Drei Bücher auf einer Linie.' },
    { id: 'jackpot', icon: '📖', name: 'BUCH DES WALDES', text: 'Fünf Bücher auf einer Linie – Jackpot!', geheim: true },
    { id: 'gier', icon: '🤑', name: 'Gierschlund', text: 'Verdopple dreimal hintereinander.' },
    { id: 'alles_oder_nichts', icon: '🧨', name: 'Alles oder nichts', text: 'Verdopple fünfmal hintereinander.', geheim: true },
    { id: 'verzockt', icon: '🔥', name: 'Haus und Hof verspielt', text: 'Verliere beim Verdoppeln einen Gewinn von 100 Coins oder mehr.' },
    { id: 'sucht', icon: '🚨', name: 'Nur noch einmal', text: 'Ignoriere den Suchtberater.', geheim: true },
    // Rubbellos
    { id: 'rubbel', icon: '🪙', name: 'Rubbeldiekatz', text: 'Rubbel dein erstes Los frei.' },
    { id: 'rubbelprofi', icon: '💅', name: 'Abgerubbelt', text: 'Rubbel insgesamt 25 Lose frei.' },
    { id: 'los_haupt', icon: '🏆', name: 'Hauptgewinn', text: 'Gewinne 100 Coins mit einem Rubbellos.' },
    { id: 'rubbel_los', icon: '🎟️', name: 'Gewonnen: ein Rubbellos', text: 'Gewinne beim Rubbellos … ein Rubbellos.', geheim: true },
    // Glücksrad
    { id: 'rad', icon: '🎡', name: 'Dreh am Rad', text: 'Dreh zum ersten Mal am Glücksrad.' },
    { id: 'rad_top', icon: '⭐', name: 'Volltreffer', text: 'Triff beim Glücksrad das 5×-Feld.' },
    { id: 'pechstraehne', icon: '🐈‍⬛', name: 'Pechsträhne', text: 'Dreimal hintereinander eine Niete am Glücksrad.', geheim: true },
    // Roulette
    { id: 'roulette', icon: '🎱', name: 'Faites vos jeux', text: 'Dreh zum ersten Mal am Roulette.' },
    { id: 'roulette_zahl', icon: '🔮', name: 'Hellseher', text: 'Triff beim Roulette eine einzelne Zahl.' },
    { id: 'roulette_bank', icon: '🏦', name: 'Bank gesprengt', text: 'Gewinne mit einer Roulette-Drehung 500 Coins oder mehr.' },
    { id: 'roulette_null', icon: '🟢', name: 'Zero', text: 'Erlebe, wie die Kugel auf der 0 landet.', geheim: true },
    // Coins und Shop
    { id: 'pleite', icon: '🕳️', name: 'Pleite', text: 'Hab genau 0 Coins.' },
    { id: 'reich', icon: '🦆', name: 'Dagobert', text: 'Besitze 1000 Coins auf einmal.' },
    { id: 'goldgrube', icon: '⛏️', name: 'Goldgrube', text: 'Besitze 5000 Coins auf einmal.' },
    { id: 'shopping', icon: '🛍️', name: 'Modebewusst', text: 'Kauf etwas im Shop.' },
    { id: 'kartensammler', icon: '🗂️', name: 'Kartensammler', text: 'Besitze alle Kartendesigns.' },
    { id: 'zoodirektor', icon: '🦔', name: 'Zoodirektor', text: 'Besitze alle Figuren.' },
    { id: 'rahmensammler', icon: '🖼️', name: 'Galerist', text: 'Besitze alle Rahmen.' }
  ];

  // Manche Erfolge werden mehrfach „freigeschaltet“ (z. B. jedes Mal König).
  // Das wird mitgezählt und schaltet ab einer Schwelle den Folge-Erfolg frei.
  const STUFEN = {
    koenig: [10, 'dynastie'],
    bettler: [5, 'dauerbettler'],
    joker: [10, 'jokerfan'],
    duell_sieg: [5, 'revolverheld']
  };

  const pop = document.createElement('div');
  pop.className = 'erfolg-pop';
  pop.setAttribute('role', 'status');
  pop.setAttribute('aria-live', 'polite');
  $('.game').append(pop);

  const warteschlange = [];
  let zeigt = false;

  function freischalten(id) {
    const stufe = STUFEN[id];
    if (stufe && Profil.zaehle('x_' + id) >= stufe[0]) freischalten(stufe[1]);
    const erfolg = LISTE.find(e => e.id === id);
    if (!erfolg || Profil.hatErfolg(id)) return false;
    Profil.erfolgSetzen(id);
    warteschlange.push(erfolg);
    naechster();
    return true;
  }

  function naechster() {
    if (zeigt || !warteschlange.length) return;
    zeigt = true;
    const e = warteschlange.shift();
    pop.innerHTML = `<span class="ic">${e.icon}</span><span class="txt"><small>Erfolg freigeschaltet</small>` +
      `<b></b><span class="beschr"></span></span>`;
    pop.querySelector('b').textContent = e.name;
    pop.querySelector('.beschr').textContent = e.text;
    pop.classList.remove('show');
    void pop.offsetWidth;
    pop.classList.add('show');
    [784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.12), 120 + i * 90));
    setTimeout(() => {
      pop.classList.remove('show');
      setTimeout(() => { zeigt = false; naechster(); }, 450);
    }, 3800);
  }

  // Zähler hochzählen und ab einer Schwelle den Erfolg geben.
  function zaehle(key, schwelle, id) {
    if (Profil.zaehle(key) >= schwelle) freischalten(id);
  }

  // Coins-, Runden- und Shop-Erfolge prüfen sich selbst bei jeder Profiländerung.
  Profil.beiAenderung(d => {
    if (d.coins >= 1000) freischalten('reich');
    if (d.coins >= 5000) freischalten('goldgrube');
    if (d.coins === 0) freischalten('pleite');
    if ((d.stats.runden || 0) >= 50) freischalten('urgestein');
    // Mehr als die Gratis-Sachen im Besitz = etwas im Shop gekauft.
    const gratis = ['figur', 'karten', 'rahmen'].reduce((n, art) => n + Profil.katalog(art).filter(e => !e.preis).length, 0);
    if (d.figuren.length + d.skins.length + d.rahmenBesitz.length > gratis) freischalten('shopping');
    if (d.skins.length >= Profil.KARTEN.length) freischalten('kartensammler');
    if (d.figuren.length >= Profil.FIGUREN.length) freischalten('zoodirektor');
    if (d.rahmenBesitz.length >= Profil.RAHMEN.length) freischalten('rahmensammler');
  });

  function render() {
    const liste = $('#erfolge-liste');
    const frei = LISTE.filter(e => Profil.hatErfolg(e.id)).length;
    $('#erfolge-zahl').textContent = frei + ' / ' + LISTE.length;
    $('#erfolge-balken').style.setProperty('--p', (frei / LISTE.length * 100) + '%');
    liste.replaceChildren(...LISTE.map(e => {
      const hat = Profil.hatErfolg(e.id);
      const li = document.createElement('li');
      li.className = hat ? 'frei' : 'zu';
      const verdeckt = !hat && e.geheim;
      li.innerHTML = `<span class="ic">${verdeckt ? '❔' : e.icon}</span><span class="txt"><b></b><span></span></span>`;
      li.querySelector('b').textContent = verdeckt ? 'Geheimer Erfolg' : e.name;
      li.querySelector('.txt span').textContent = verdeckt ? 'Spiel weiter, um ihn zu entdecken.' : e.text;
      if (hat) {
        const datum = document.createElement('small');
        datum.textContent = new Date(Profil.erfolge[e.id]).toLocaleDateString('de-DE');
        li.append(datum);
      }
      return li;
    }));
  }

  function oeffnen() {
    render();
    Spiel.oeffneDialog('#dlg-erfolge');
  }

  $('#trophy').addEventListener('click', () => {
    tone(523, 0.08);
    oeffnen();
  });

  return { LISTE, freischalten, zaehle, oeffnen };
})();
