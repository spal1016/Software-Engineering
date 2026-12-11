'use strict';

// Casino: Spielautomat „Buch des Waldes“ (mit Rot/Schwarz-Verdoppeln), Rubbellose und Glücksrad.
// Das Roulette steckt in roulette.js. Gespielt wird mit den Coins aus dem Profil. Nur Spaß, kein echtes Geld.
window.Casino = (() => {
  const $ = selector => document.querySelector(selector);
  const dialog = $('#dlg-casino');

  // ---------- Pixel-Symbole ----------
  // Ziffern im Raster sind Farbschichten (.c1, .c2, .c3 im CSS).
  const BITS = {
    diamant: ['00111111100', '01122122110', '11111111111', '01111111110',
              '00111111100', '00011111000', '00001110000', '00000100000'],
    sieben: ['111111111', '111111111', '000000111', '000001110', '000011100', '000111000',
             '000111000', '001110000', '001110000', '001110000', '001110000'],
    // Aufgeschlagenes Buch: links eine Tanne, rechts Textzeilen, unten Ledereinband mit Goldschnitt.
    buch: ['0001111100000011111000', '0113333311001133333110', '1333333333113333333331',
           '1333373333113555555331', '1333777333113333333331', '1337777733113555553331',
           '1377777773113333333331', '1333383333113555555331', '1333383333113333333331',
           '1333333333113555533331', '1333333334114333333331', '1444444444114444444441',
           '2666666666116666666662', '2922222222882222222292', '0288888888888888888820']
  };

  // Eigene Farben pro Schicht (als Inline-Stil, gilt vor den .c1–.c3-Regeln im CSS).
  const FARBEN = {
    buch: { 1: '#3a1a0a', 2: '#9c3b1b', 3: '#fff4d6', 4: '#e6cf9f', 5: '#a8845a',
            6: '#ffcd49', 7: '#3fae5a', 8: '#6b2a10', 9: '#d9a31c' }
  };

  function pixelSvg(rows, farben = {}) {
    const schichten = {};
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/([1-9])\1*/g)) {
        const c = m[1];
        schichten[c] = (schichten[c] || '') + `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}Z`;
      }
    });
    const w = rows[0].length;
    const s = Math.max(w, rows.length);
    return `<svg viewBox="${(w - s) / 2} ${(rows.length - s) / 2} ${s} ${s}" shape-rendering="crispEdges" aria-hidden="true">` +
      Object.entries(schichten).map(([c, d]) =>
        `<path class="c${c}"${farben[c] ? ` style="fill:${farben[c]}"` : ''} d="${d}"/>`).join('') + '</svg>';
  }

  // gewicht: wie oft das Symbol auf den Walzen erscheint.
  // zahl: Gewinn pro Linie bei 3/4/5 Treffern, als Vielfaches des Linieneinsatzes.
  // Abgestimmt per Simulation (3 Mio. Drehungen): ca. 36 % Treffer, jeder Treffer bringt
  // mindestens das 1,2-Fache des Einsatzes, auf lange Sicht 111 % Auszahlung
  // (vorher 107 %: Ass, Diamant, Sieben, Dame und König zahlen jetzt etwas mehr).
  // (Spielerfreundlich gewollt: Es ist ein Spaß-Casino, die Coins sollen eher wachsen.)
  const SYMBOLE = {
    zehn: { name: '10', gewicht: 7, zahl: [6, 12, 40], txt: '10' },
    bube: { name: 'Bube', gewicht: 7, zahl: [6, 12, 40], txt: 'J' },
    dame: { name: 'Dame', gewicht: 4, zahl: [6, 18, 70], txt: 'Q' },
    koenig: { name: 'König', gewicht: 4, zahl: [6, 18, 70], txt: 'K' },
    ass: { name: 'Ass', gewicht: 2.5, zahl: [10, 30, 100], txt: 'A' },
    diamant: { name: 'Diamant', gewicht: 1.5, zahl: [15, 70, 300], bits: 'diamant' },
    sieben: { name: 'Sieben', gewicht: 1.5, zahl: [18, 80, 400], bits: 'sieben' },
    buch: { name: 'Buch', gewicht: 2.6, zahl: [20, 100, 1000], bits: 'buch' }
  };
  const IDS = Object.keys(SYMBOLE);
  const SUMME = IDS.reduce((s, id) => s + SYMBOLE[id].gewicht, 0);
  const LINIEN = [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2]];
  const MAX_VERDOPPELN = 5;

  function symbolHtml(id) {
    const s = SYMBOLE[id];
    return `<div class="sym s-${id}" data-sym="${id}">${s.bits ? pixelSvg(BITS[s.bits], FARBEN[s.bits]) : `<b>${s.txt}</b>`}</div>`;
  }

  function ziehe() {
    let r = Math.random() * SUMME;
    for (const id of IDS) {
      r -= SYMBOLE[id].gewicht;
      if (r < 0) return id;
    }
    return IDS[0];
  }

  // Das Buch ist Joker (Wild): es ersetzt jedes Symbol, zählt aber auch selbst.
  function linienWert(reihe) {
    let best = null;
    let buecher = 0;
    while (buecher < 5 && reihe[buecher] === 'buch') buecher++;
    if (buecher >= 3) best = { sym: 'buch', n: buecher, mult: SYMBOLE.buch.zahl[buecher - 3] };
    const ziel = reihe.find(s => s !== 'buch');
    if (ziel) {
      let n = 0;
      while (n < 5 && (reihe[n] === ziel || reihe[n] === 'buch')) n++;
      if (n >= 3) {
        const mult = SYMBOLE[ziel].zahl[n - 3];
        if (!best || mult > best.mult) best = { sym: ziel, n, mult };
      }
    }
    return best;
  }

  // Einsatz-Knöpfe: jedes Spiel hat seine eigene Leiste.
  function einsatzLeiste(panel, start, gesperrt, beiWahl) {
    const knoepfe = [...document.querySelectorAll(panel + ' .einsatz button')];
    let wert = start;
    knoepfe.forEach(b => {
      b.addEventListener('click', () => {
        if (gesperrt()) return;
        wert = Number(b.dataset.e);
        knoepfe.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        tone(494, 0.05);
        beiWahl?.(wert);
      });
    });
    return () => wert;
  }

  // ---------- Automat ----------
  const walzen = [...document.querySelectorAll('.walze')];
  const info = $('#slot-info');
  const spinBtn = $('#spin');
  const gamble = $('#gamble');
  let dreht = false;
  let offen = 0;          // Gewinn, der noch eingesammelt oder verdoppelt werden kann
  let verdoppelt = 0;
  let spins = 0;
  let raster = [0, 1, 2, 3, 4].map(() => [ziehe(), ziehe(), ziehe()]);
  const einsatz = einsatzLeiste('#casino-slot', 10, () => dreht || offen);

  function zeigeRaster() {
    walzen.forEach((walze, c) => {
      walze.querySelector('.streifen').innerHTML = raster[c].map(symbolHtml).join('');
    });
  }

  function zuWenig(el, text) {
    el.textContent = text;
    el.className = el.className.split(' ')[0] + ' warn';
    tone(170, 0.15);
  }

  function drehen() {
    if (dreht || offen) return;
    if (!Profil.coinsAendern(-einsatz())) {
      zuWenig(info, 'Zu wenig Coins! Spiel ein paar Runden Bettler.');
      return;
    }
    spins++;
    Erfolge.zaehle('spins', 100, 'dauerdreher');
    if (einsatz() >= 50) Erfolge.freischalten('high_roller');
    dreht = true;
    spinBtn.disabled = true;
    info.className = 'slot-info';
    info.textContent = 'Viel Glück …';
    document.querySelectorAll('.sym.win').forEach(s => s.classList.remove('win'));

    raster = [0, 1, 2, 3, 4].map(() => [ziehe(), ziehe(), ziehe()]);
    const LAUF = 18;
    walzen.forEach((walze, c) => {
      const streifen = walze.querySelector('.streifen');
      const alt = [...streifen.children].map(el => el.dataset.sym);
      const mitte = Array.from({ length: LAUF }, ziehe);
      // Oben die neuen Symbole, unten die alten: der Streifen läuft von unten nach oben durch.
      streifen.innerHTML = [...raster[c], ...mitte, ...alt].map(symbolHtml).join('');
      const gesamt = 3 + LAUF + alt.length;
      streifen.style.transition = 'none';
      streifen.style.transform = `translateY(${-(gesamt - 3) / gesamt * 100}%)`;
      void streifen.offsetWidth;
      const dauer = 0.9 + c * 0.28;
      streifen.style.transition = `transform ${dauer}s cubic-bezier(.25,.1,.25,1.08)`;
      streifen.style.transform = 'translateY(0)';
      setTimeout(() => {
        tone(220 + c * 40, 0.06);
        streifen.innerHTML = raster[c].map(symbolHtml).join('');
        streifen.style.transition = 'none';
        streifen.style.transform = '';
      }, dauer * 1000);
    });
    // Rattern während der Drehung
    for (let t = 0; t < 14; t++) setTimeout(() => tone(330 + (t % 3) * 30, 0.025), t * 90);
    setTimeout(auswerten, (0.9 + 4 * 0.28) * 1000 + 80);
  }

  function auswerten() {
    dreht = false;
    const linienEinsatz = einsatz() / LINIEN.length;
    let gewinn = 0;
    const texte = [];
    let jackpot = false;
    LINIEN.forEach((linie, i) => {
      const reihe = linie.map((zeile, c) => raster[c][zeile]);
      const w = linienWert(reihe);
      if (!w) return;
      const coins = Math.round(w.mult * linienEinsatz);
      gewinn += coins;
      texte.push(`Linie ${i + 1}: ${w.n}× ${SYMBOLE[w.sym].name} +${coins}`);
      for (let c = 0; c < w.n; c++) {
        walzen[c].querySelectorAll('.sym')[linie[c]]?.classList.add('win');
      }
      if (w.sym === 'buch' && reihe.slice(0, 3).every(s => s === 'buch')) Erfolge.freischalten('buecher');
      if (w.sym === 'buch' && w.n === 5 && reihe.every(s => s === 'buch')) jackpot = true;
    });
    if (texte.length >= 3) Erfolge.freischalten('linien3');

    if (gewinn) {
      Erfolge.freischalten('slot_gewinn');
      offen = gewinn;
      verdoppelt = 0;
      info.className = 'slot-info gewinn';
      info.innerHTML = '';
      const kopf = document.createElement('b');
      kopf.textContent = jackpot ? '📖 JACKPOT! 📖 ' + gewinn + ' Coins' : 'Gewinn: ' + gewinn + ' Coins';
      const det = document.createElement('small');
      det.textContent = texte.join(' · ');
      info.append(kopf, det);
      const toene = jackpot ? [523, 659, 784, 1047, 784, 1047, 1319, 1568] : [659, 784, 988];
      toene.forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 100));
      if (jackpot) {
        Erfolge.freischalten('jackpot');
        dialog.querySelector('.slot').classList.add('jackpot');
        setTimeout(() => dialog.querySelector('.slot').classList.remove('jackpot'), 4000);
      }
      zeigeGamble();
    } else {
      info.className = 'slot-info';
      info.textContent = ['Leider nichts.', 'Knapp daneben!', 'Nächstes Mal bestimmt.', 'Der Automat lacht dich aus.'][Math.floor(Math.random() * 4)];
      spinBtn.disabled = false;
    }
    if (spins % 12 === 0) suchtberater();
    if (dialog.hidden) einsammeln();
  }

  // ---------- Rot oder Schwarz ----------
  const gKarte = $('#gamble-karte');

  function zeigeGamble() {
    // Wurde in der Zwischenzeit schon eingesammelt, bleibt das Feld zu. Vorher erschien hier
    // „0 Coins“ und keiner der Knöpfe tat noch etwas: der Automat hing fest.
    if (!offen) {
      gamble.hidden = true;
      spinBtn.disabled = dreht;
      return;
    }
    gamble.hidden = false;
    spinBtn.disabled = true;
    $('#gamble-wert').textContent = offen;
    $('#gamble-doppel').textContent = offen * 2;
    gKarte.className = 'gamble-karte zu';
    gKarte.replaceChildren();
    const rest = MAX_VERDOPPELN - verdoppelt;
    $('#g-rot').disabled = $('#g-schwarz').disabled = rest <= 0;
    $('#g-nehmen').disabled = false;
    $('#gamble-hinweis').textContent = rest > 0 ? `Noch ${rest}× verdoppeln möglich` : 'Maximum erreicht – sammel ein!';
  }

  function raten(farbeRot) {
    if (!offen || gKarte.classList.contains('dreht')) return;
    const farbe = ['herz', 'karo', 'pik', 'kreuz'][Math.floor(Math.random() * 4)];
    const wert = Bettler.WERTE[Math.floor(Math.random() * 13)];
    const istRot = farbe === 'herz' || farbe === 'karo';
    const richtig = istRot === farbeRot;
    const einsatzVorher = offen;
    // Das Ergebnis steht sofort fest, die Karte wird nur noch aufgedeckt. So kann ein
    // Schließen des Casinos mitten in der Animation nichts mehr durcheinanderbringen.
    if (richtig) {
      offen *= 2;
      verdoppelt++;
    } else {
      offen = 0;
    }
    gKarte.classList.add('dreht');
    $('#g-rot').disabled = $('#g-schwarz').disabled = $('#g-nehmen').disabled = true;
    tone(440, 0.05);
    setTimeout(() => {
      gKarte.className = 'gamble-karte';
      gKarte.replaceChildren(Spiel.karteEl({ id: 'g', wert, farbe, rang: 0 }));
      if (richtig) {
        if (verdoppelt === 3) Erfolge.freischalten('gier');
        if (verdoppelt === MAX_VERDOPPELN) Erfolge.freischalten('alles_oder_nichts');
        [659, 880].forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 100));
        setTimeout(zeigeGamble, 900);
      } else {
        if (einsatzVorher >= 100) Erfolge.freischalten('verzockt');
        info.className = 'slot-info warn';
        info.textContent = `Weg sind die ${einsatzVorher} Coins. Autsch.`;
        [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.16), i * 140));
        setTimeout(() => {
          gamble.hidden = true;
          spinBtn.disabled = dreht;
        }, 1100);
      }
    }, 450);
  }

  function einsammeln() {
    if (!offen) {
      // Nichts mehr offen: trotzdem aufräumen, damit der Automat nie hängen bleibt.
      if (!gKarte.classList.contains('dreht')) {
        gamble.hidden = true;
        spinBtn.disabled = dreht;
      }
      return;
    }
    Profil.coinsAendern(offen);
    info.className = 'slot-info gewinn';
    info.textContent = `+${offen} Coins eingesammelt!`;
    offen = 0;
    gamble.hidden = true;
    spinBtn.disabled = dreht;
    tone(988, 0.1);
  }

  $('#g-rot').addEventListener('click', () => raten(true));
  $('#g-schwarz').addEventListener('click', () => raten(false));
  $('#g-nehmen').addEventListener('click', einsammeln);
  spinBtn.addEventListener('click', drehen);

  // ---------- Suchtberater ----------
  const berater = $('#berater');
  function suchtberater() {
    $('#berater-text').textContent = `Du hast jetzt ${spins}-mal gedreht. Wäre jetzt nicht ein guter Moment aufzuhören?`;
    berater.hidden = false;
    tone(196, 0.3);
    $('#berater-ok').focus({ preventScroll: true });
  }
  $('#berater-ok').addEventListener('click', () => {
    berater.hidden = true;
    Erfolge.freischalten('sucht');
    tone(523, 0.08);
  });

  // ---------- Gewinntabelle ----------
  $('#paytable').innerHTML = IDS.slice().reverse().map(id =>
    `<div class="pt-zeile">${symbolHtml(id)}<span>${SYMBOLE[id].zahl.map((z, i) => `${i + 3}× <b>${z}</b>`).join(' · ')}</span></div>`
  ).join('') + '<p class="hint">Werte × Linieneinsatz (Einsatz ÷ 5). 5 Linien. Das Buch ersetzt jedes Symbol.</p>';

  // ---------- Rubbellos ----------
  const LOS_PREIS = 10;
  // Wahrscheinlichkeit pro Ausgang. 56 % der Lose gewinnen etwas,
  // auf lange Sicht kommen ca. 103,5 von 100 Coins zurück (vorher 98,5).
  const LOS_PREISE = [
    { wert: 0, p: 0.44 }, { wert: 5, p: 0.13 }, { wert: 10, p: 0.15 }, { wert: 20, p: 0.12 },
    { wert: 50, p: 0.06 }, { wert: 100, p: 0.02 }, { wert: 'los', p: 0.08 }
  ];
  const LOS_SYMBOLE = [5, 10, 20, 50, 100, 'los'];
  const losGrid = $('#los-grid');
  const canvas = $('#los-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const losMsg = $('#los-msg');
  let los = null;          // { felder, gewinn, fertig }
  let gratis = false;

  function losFeld(v) {
    return v === 'los' ? '🎟️' : `${v}<i class="coin"></i>`;
  }

  function neuesLos() {
    let r = Math.random();
    let gewinn = 0;
    for (const p of LOS_PREISE) {
      r -= p.p;
      if (r < 0) { gewinn = p.wert; break; }
    }
    // Felder füllen: der Gewinn genau dreimal, alle anderen höchstens zweimal.
    const felder = gewinn ? [gewinn, gewinn, gewinn] : [];
    const zaehler = {};
    const andere = LOS_SYMBOLE.filter(s => s !== gewinn);
    while (felder.length < 9) {
      const s = andere[Math.floor(Math.random() * andere.length)];
      if ((zaehler[s] || 0) >= 2) continue;
      zaehler[s] = (zaehler[s] || 0) + 1;
      felder.push(s);
    }
    for (let i = felder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [felder[i], felder[j]] = [felder[j], felder[i]];
    }
    return { felder, gewinn, fertig: false };
  }

  function losKaufen() {
    if (los && !los.fertig) return;
    if (!gratis && !Profil.coinsAendern(-LOS_PREIS)) {
      losMsg.textContent = 'Zu wenig Coins für ein Los.';
      losMsg.className = 'hint warn';
      tone(170, 0.12);
      return;
    }
    gratis = false;
    los = neuesLos();
    losGrid.innerHTML = los.felder.map(v => `<div class="los-zelle">${losFeld(v)}</div>`).join('');
    losMsg.className = 'hint';
    losMsg.textContent = 'Rubbel mit der Maus (oder dem Finger) über das Feld!';
    $('#los-kaufen').disabled = true;
    $('#los-auf').disabled = false;
    abdecken();
    tone(587, 0.07);
  }

  // Die Rubbelschicht muss sichtbar sein, bevor sie vermessen wird. Vorher war sie noch
  // versteckt, war dadurch nur 1×1 Pixel groß und galt beim ersten Klick schon als frei.
  function abdecken() {
    canvas.hidden = false;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) {
      // Reiter gerade nicht sichtbar: beim nächsten Öffnen nachholen.
      canvas.width = canvas.height = 1;
      return;
    }
    canvas.width = Math.round(rect.width);
    canvas.height = Math.round(rect.height);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, '#c9c9d4');
    g.addColorStop(0.5, '#f2f2f8');
    g.addColorStop(1, '#a8a8b8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#8a8a9c';
    ctx.font = `bold ${Math.round(canvas.height / 9)}px monospace`;
    ctx.textAlign = 'center';
    for (let y = 1; y <= 4; y++) {
      ctx.fillText('★ RUBBELN ★ RUBBELN ★', canvas.width / 2 + (y % 2) * 20, canvas.height * y / 4.6);
    }
  }

  let rubbelt = false;
  let zuege = 0;
  let letzterPunkt = null;

  function rubbel(event) {
    if (!rubbelt || !los || los.fertig || canvas.width < 10) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * canvas.width / rect.width;
    const y = (event.clientY - rect.top) * canvas.height / rect.height;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = canvas.width * 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(...(letzterPunkt ?? [x, y]));
    ctx.lineTo(x, y);
    ctx.stroke();
    letzterPunkt = [x, y];
    if (++zuege % 12 === 0) {
      tone(1200 + Math.random() * 400, 0.02);
      if (freigerubbelt() > 0.6) aufdecken();
    }
  }

  function freigerubbelt() {
    const daten = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let frei = 0, alle = 0;
    for (let i = 3; i < daten.length; i += 4 * 37) {
      alle++;
      if (daten[i] === 0) frei++;
    }
    return frei / alle;
  }

  canvas.addEventListener('pointerdown', e => {
    rubbelt = true;
    letzterPunkt = null;
    canvas.setPointerCapture(e.pointerId);
    rubbel(e);
  });
  canvas.addEventListener('pointermove', rubbel);
  ['pointerup', 'pointercancel'].forEach(t => canvas.addEventListener(t, () => { rubbelt = false; letzterPunkt = null; }));

  function aufdecken() {
    if (!los || los.fertig) return;
    los.fertig = true;
    canvas.hidden = true;
    $('#los-kaufen').disabled = false;
    $('#los-auf').disabled = true;
    Erfolge.freischalten('rubbel');
    Erfolge.zaehle('lose', 25, 'rubbelprofi');
    const g = los.gewinn;
    losGrid.querySelectorAll('.los-zelle').forEach((z, i) => z.classList.toggle('treffer', g !== 0 && los.felder[i] === g));
    if (g === 'los') {
      gratis = true;
      losMsg.className = 'hint gewinn';
      losMsg.textContent = 'Glückwunsch! Du hast gewonnen: … ein Rubbellos. Das nächste ist gratis.';
      Erfolge.freischalten('rubbel_los');
      $('#los-kaufen').querySelector('.lbl').textContent = 'Gratis-Los rubbeln';
      [523, 494, 466].forEach((f, i) => setTimeout(() => tone(f, 0.14), i * 140));
    } else if (g) {
      Profil.coinsAendern(g);
      losMsg.className = 'hint gewinn';
      losMsg.textContent = g >= 100 ? `HAUPTGEWINN! Du gewinnst ${g} Coins!` : `Drei Gleiche! Du gewinnst ${g} Coins.`;
      if (g >= 100) Erfolge.freischalten('los_haupt');
      [659, 784, 988].forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 90));
    } else {
      losMsg.className = 'hint';
      losMsg.textContent = 'Leider kein Gewinn. Das Los wandert in den Müll.';
      tone(220, 0.15);
    }
    if (g !== 'los') $('#los-kaufen').querySelector('.lbl').textContent = `Los kaufen (${LOS_PREIS})`;
  }

  $('#los-kaufen').addEventListener('click', losKaufen);
  $('#los-auf').addEventListener('click', aufdecken);

  // ---------- Glücksrad ----------
  // 16 gleich große Felder, Wert = Vielfaches des Einsatzes.
  // 4 Nieten. Auf lange Sicht 109 % Auszahlung (vorher 106 %, ein ½× ist jetzt ein 1×),
  // in 9 von 16 Fällen gibt es mindestens den Einsatz zurück.
  const RAD = [5, 0, 1.5, 0.5, 1, 2, 0.5, 0, 1.5, 1, 1, 2, 0, 1, 0.5, 0];
  const RAD_FARBE = { 0: 'null', 0.5: 'halb', 1: 'eins', 1.5: 'mehr', 2: 'doppel', 5: 'top' };
  const SEG = 360 / RAD.length;
  const rad = $('#rad');
  const radInfo = $('#rad-info');
  const radBtn = $('#rad-dreh');
  let radDreht = false;
  let radWinkel = 0;
  let nullenFolge = 0;
  const radEinsatz = einsatzLeiste('#casino-rad', 10, () => radDreht);

  const radText = m => m === 0 ? '✗' : m === 0.5 ? '½×' : String(m).replace('.', ',') + '×';
  rad.innerHTML = RAD.map((m, i) =>
    `<span class="rad-feld f-${RAD_FARBE[m]}" style="--w:${i * SEG + SEG / 2}deg">${radText(m)}</span>`).join('');
  rad.style.background = 'conic-gradient(' +
    RAD.map((m, i) => `var(--rf-${RAD_FARBE[m]}) ${i * SEG}deg ${(i + 1) * SEG}deg`).join(', ') + ')';

  function radDrehen() {
    if (radDreht) return;
    const e = radEinsatz();
    if (!Profil.coinsAendern(-e)) {
      zuWenig(radInfo, 'Zu wenig Coins fürs Glücksrad.');
      return;
    }
    radDreht = true;
    radBtn.disabled = true;
    radInfo.className = 'slot-info';
    radInfo.textContent = 'Das Rad dreht sich …';
    Erfolge.freischalten('rad');

    const ziel = Math.floor(Math.random() * RAD.length);
    // Feldmitte nach oben unter den Zeiger, mit etwas Zufall innerhalb des Feldes.
    const mitte = ziel * SEG + SEG / 2 + (Math.random() - 0.5) * SEG * 0.7;
    const rest = ((-mitte - radWinkel) % 360 + 360) % 360;
    radWinkel += 360 * 5 + rest;
    const DAUER = 4200;
    rad.style.transition = `transform ${DAUER}ms cubic-bezier(.12,.6,.18,1)`;
    rad.style.transform = `rotate(${radWinkel}deg)`;

    // Klackern, das langsamer wird
    let t = 0;
    for (let k = 0; k < 32; k++) {
      t += 40 + k * k * 0.32;
      if (t > DAUER - 150) break;
      setTimeout(() => tone(900 - k * 12, 0.02), t);
    }

    setTimeout(() => {
      radDreht = false;
      radBtn.disabled = false;
      const mult = RAD[ziel];
      const gewinn = Math.round(mult * e);
      if (gewinn) Profil.coinsAendern(gewinn);
      nullenFolge = mult === 0 ? nullenFolge + 1 : 0;
      if (nullenFolge >= 3) Erfolge.freischalten('pechstraehne');
      if (mult === 5) Erfolge.freischalten('rad_top');
      if (mult === 0) {
        radInfo.className = 'slot-info';
        radInfo.textContent = ['Niete!', 'Das Rad mag dich heute nicht.', 'Leider nichts.'][Math.floor(Math.random() * 3)];
        [330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.14), i * 130));
      } else {
        radInfo.className = 'slot-info' + (mult > 1 ? ' gewinn' : '');
        radInfo.innerHTML = '';
        const b = document.createElement('b');
        b.textContent = mult >= 5 ? `🎡 VOLLTREFFER! +${gewinn} Coins` : `${radText(mult)} → +${gewinn} Coins`;
        radInfo.append(b);
        const toene = mult >= 5 ? [523, 659, 784, 1047, 1319] : mult > 1 ? [659, 784, 988] : [523, 587];
        toene.forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 100));
      }
    }, DAUER + 60);
  }

  radBtn.addEventListener('click', radDrehen);

  // ---------- Tabs und Dialog ----------
  const tabs = [...dialog.querySelectorAll('.tab')];
  function zeigeTab(name) {
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    tabs.forEach(t => {
      const panel = $('#casino-' + t.dataset.tab);
      if (panel) panel.hidden = t.dataset.tab !== name;
    });
    // Die Rubbelschicht bleibt beim Reiterwechsel erhalten; nur wenn sie noch nie richtig
    // gezeichnet werden konnte, wird sie jetzt nachgeholt.
    if (name === 'los' && los && !los.fertig && canvas.width < 10) requestAnimationFrame(abdecken);
  }
  tabs.forEach(t => t.addEventListener('click', () => { tone(494, 0.05); zeigeTab(t.dataset.tab); }));

  // Wird das Casino geschlossen, landet ein offener Gewinn automatisch auf dem Konto.
  new MutationObserver(() => { if (dialog.hidden) einsammeln(); })
    .observe(dialog, { attributes: true, attributeFilter: ['hidden'] });

  function oeffnen(tab = 'slot') {
    Spiel.oeffneDialog('#dlg-casino');
    zeigeTab(tab);
  }

  $('#casino-btn').addEventListener('click', () => {
    tone(659, 0.08);
    oeffnen();
  });

  zeigeRaster();
  $('#los-auf').disabled = true;
  return { oeffnen, linienWert, einsatzLeiste };
})();
