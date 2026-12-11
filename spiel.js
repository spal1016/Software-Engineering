'use strict';

// Oberfläche für Dialoge und Spieltisch. Die Regeln stecken in bettler.js,
// hier wird nur angezeigt, geklickt und für die Bots gewartet.
// Für das LAN-Spiel kann später statt der lokalen Aufrufe von Bettler.spielen/passen
// eine Nachricht an den Server geschickt und der zurückgesendete Zustand gerendert werden.
window.Spiel = (() => {
  const $ = selector => document.querySelector(selector);
  const stage = $('.game');
  // Die Bots sitzen fest am Tisch (so sind sie im Hintergrundbild gezeichnet).
  const BOTS = [
    { name: 'Mia', bot: true, figur: 'fuchs' },
    { name: 'Ben', bot: true, figur: 'eule' },
    { name: 'Leo', bot: true, figur: 'waschbaer' }
  ];
  const ICH = 0;

  const els = {
    menu: $('#menu'), tisch: $('#tisch'), gear: $('#gear'),
    runde: $('#runde'), regelInfo: $('#regel-info'), pile: $('#pile'), status: $('#status'),
    hand: $('#hand'), meTag: $('#me-tag'), play: $('#play'), pass: $('#pass'), duell: $('#duell'),
    toast: $('#toast'), ranking: $('#ranking'),
    seats: [null, ...document.querySelectorAll('.seat')]
  };

  let state = null;
  let auswahl = new Set();
  let botTimer = 0;
  let wartenBis = 0;          // kleine Pausen, z. B. nach dem Kartentausch
  let letzterFokus = null;
  let neueKarten = new Set(); // beim Tausch oder Duell erhaltene Karten kurz hervorheben

  // ---------- Pixel-Symbole für die Kartenfarben ----------
  const SUIT_BITS = {
    herz: ['01110001110', '11111011111', '11111111111', '11111111111', '11111111111',
           '01111111110', '00111111100', '00011111000', '00001110000', '00000100000'],
    karo: ['000010000', '000111000', '001111100', '011111110', '111111111',
           '111111111', '011111110', '001111100', '000111000', '000010000'],
    pik: ['00000100000', '00001110000', '00011111000', '00111111100', '01111111110',
          '11111111111', '11111111111', '11111111111', '01110101110', '00000100000', '00011111000'],
    kreuz: ['00001110000', '00011111000', '00011111000', '00001110000', '01101110110',
            '11111111111', '11111111111', '01100100110', '00000100000', '00001110000', '00011111000']
  };
  // Narrenkappe für den Joker: 1 lila, 2 grün, 3 gold (Glöckchen und Band).
  const JOKER_BITS = [
    '300000030000003', '110000121000011', '111001222100111', '011112222211110',
    '011112222211110', '001112222211100', '001112222211100', '000112222211000',
    '333333333333333', '303030303030303'
  ];
  const FARB_NAME = { herz: 'Herz', karo: 'Karo', pik: 'Pik', kreuz: 'Kreuz' };
  const WERT_NAME = { J: 'Bube', Q: 'Dame', K: 'König', A: 'Ass' };

  // Namen kommen später auch von anderen Rechnern: nie ungefiltert als HTML einsetzen.
  const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  function pixelPfade(rows) {
    const schichten = {};
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/([1-9])\1*/g)) {
        schichten[m[1]] = (schichten[m[1]] || '') + `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}Z`;
      }
    });
    return schichten;
  }

  const suitSvg = {};
  for (const [farbe, rows] of Object.entries(SUIT_BITS)) {
    const d = pixelPfade(rows)[1];
    const w = rows[0].length;
    // Quadratische viewBox, damit alle Symbole gleich groß wirken.
    const s = Math.max(w, rows.length);
    suitSvg[farbe] = `<svg class="suit" viewBox="${(w - s) / 2} ${(rows.length - s) / 2} ${s} ${s}" ` +
      `shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
  }
  const jokerSvg = `<svg class="kappe" viewBox="0 0 15 10" shape-rendering="crispEdges" aria-hidden="true">` +
    Object.entries(pixelPfade(JOKER_BITS)).map(([c, d]) => `<path class="j${c}" d="${d}"/>`).join('') + '</svg>';

  function karteEl(karte, tag = 'div') {
    const el = document.createElement(tag);
    el.dataset.id = karte.id;
    if (karte.farbe === 'joker') {
      el.className = 'card joker';
      el.innerHTML = '<span class="rank">★</span>' + jokerSvg + '<span class="jk-name">JOKER</span><span class="glanz"></span>';
      el.setAttribute('aria-label', 'Joker');
      return el;
    }
    el.className = 'card ' + (karte.farbe === 'herz' || karte.farbe === 'karo' ? 'rot' : 'schwarz');
    el.innerHTML = `<span class="rank${karte.wert === '10' ? ' zehn' : ''}">${karte.wert}</span>` + suitSvg[karte.farbe];
    el.setAttribute('aria-label', FARB_NAME[karte.farbe] + ' ' + (WERT_NAME[karte.wert] ?? karte.wert));
    return el;
  }

  // ---------- Pixel-Buttons wie im Hauptmenü ----------
  document.querySelectorAll('.pix-btn').forEach(button => {
    const label = document.createElement('span');
    label.className = 'lbl';
    label.textContent = button.textContent.trim();
    const frame = makeLayer('frame face');          // aus menu.js
    frame.append(createSvg('use', { href: '#panel' }));
    button.replaceChildren(frame, label);
    button.type = 'button';
  });

  // ---------- Bildschirme und Dialoge ----------
  function zeige(screen) {
    stage.dataset.screen = screen;
    els.menu.hidden = screen !== 'menu';
    els.tisch.hidden = screen !== 'tisch';
    els.gear.hidden = screen !== 'tisch';
    document.title = screen === 'tisch' ? 'Bettler – Spieltisch' : 'Bettler – Hauptmenü';
  }

  // Der zuletzt geöffnete (oberste) Dialog.
  function dialogOffen() {
    return [...document.querySelectorAll('.dialog:not([hidden])')].pop() ?? null;
  }

  const kopfBild = figur => 'figuren/' + figur + '-kopf.webp';

  function figurVon(idx) {
    return idx === ICH ? Profil.figurId : BOTS[idx - 1]?.figur;
  }

  // Kartenskin und Avatar überall aktuell halten.
  Profil.beiAenderung(() => {
    stage.dataset.karten = Profil.kartenId;
    $('#who-me .ava').src = kopfBild(Profil.figurId);
    $('#who-me .ava').alt = Profil.figur().name;
    $('#me-tag .ava').src = kopfBild(Profil.figurId);
  });

  $('#name-create').addEventListener('input', () => {
    $('#who-me-name').textContent = $('#name-create').value.trim() || 'Du';
  });
  $('#who-me').addEventListener('click', () => window.Shop?.oeffnen('figur'));

  function oeffneDialog(id) {
    const dialog = $(id);
    if (dialog.hidden) letzterFokus = document.activeElement;
    dialog.hidden = false;
    clearTimeout(botTimer);
    const ziel = dialog.querySelector('input') || dialog.querySelector('.pix-btn.gold:not(:disabled)') || dialog.querySelector('button');
    requestAnimationFrame(() => ziel?.focus({ preventScroll: true }));
  }

  function schliesseDialog(dialog, leise = false) {
    if (!dialog || dialog.hidden) return;
    dialog.hidden = true;
    if (!leise) tone(392, 0.08);
    if (letzterFokus && document.contains(letzterFokus)) letzterFokus.focus({ preventScroll: true });
    if (stage.dataset.screen === 'tisch') planen();
  }

  document.querySelectorAll('[data-close]').forEach(button =>
    button.addEventListener('click', () => schliesseDialog(button.closest('.dialog'))));

  // Klick neben die Box schließt den Dialog (außer bei festen Dialogen wie Rundenende oder Duell).
  document.querySelectorAll('.dialog').forEach(dialog => {
    dialog.addEventListener('pointerdown', event => {
      if (event.target === dialog && !dialog.hasAttribute('data-fest')) schliesseDialog(dialog);
    });
  });

  function ladeName() {
    try { return localStorage.getItem('bettler-name') || ''; } catch { return ''; }
  }

  function speichereName(name) {
    try { localStorage.setItem('bettler-name', name); } catch { /* egal */ }
  }

  // ---------- Spielmodus (Normal / Hausregeln) ----------
  const MODUS_TEXT = {
    normal: 'Die klassischen Regeln mit Joker und Duell.',
    haus: 'Mit Twists: Vier Gleiche lösen eine Revolution aus (niedrig schlägt hoch), ' +
      'eine 8 lässt den Nächsten aussetzen, und wer denselben Wert drauflegt, überspringt den Nächsten.'
  };
  let modus = (() => {
    try { return localStorage.getItem('bettler-modus') === 'haus' ? 'haus' : 'normal'; } catch { return 'normal'; }
  })();
  const modusKnoepfe = [...document.querySelectorAll('#modus-wahl [data-modus]')];

  function zeigeModus() {
    modusKnoepfe.forEach(b => b.setAttribute('aria-checked', String(b.dataset.modus === modus)));
    $('#modus-info').textContent = MODUS_TEXT[modus];
  }

  modusKnoepfe.forEach(b => b.addEventListener('click', () => {
    modus = b.dataset.modus;
    try { localStorage.setItem('bettler-modus', modus); } catch { /* egal */ }
    tone(modus === 'haus' ? 659 : 494, 0.06);
    zeigeModus();
  }));
  zeigeModus();

  function menuepunkt(action) {
    if (action === 'create') {
      $('#name-create').value = ladeName();
      $('#who-me-name').textContent = ladeName() || 'Du';
      zeigeModus();
      oeffneDialog('#dlg-create');
    } else if (action === 'join') {
      $('#name-join').value = ladeName();
      oeffneDialog('#dlg-join');
    } else if (action === 'rules') {
      oeffneDialog('#dlg-rules');
    } else if (action === 'shop') {
      window.Shop?.oeffnen('figur');
    }
  }

  function starteAusDialog() {
    const name = $('#name-create').value.trim() || 'Du';
    speichereName(name === 'Du' ? '' : name);
    schliesseDialog($('#dlg-create'), true);
    tone(523.25, 0.1);
    setTimeout(() => tone(783.99, 0.16), 90);
    starteSpiel(name, modus);
  }

  $('#start').addEventListener('click', starteAusDialog);
  $('#name-create').addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault(); // sonst "klickt" Enter danach den fokussierten Menübutton
      starteAusDialog();
    }
  });

  $('#connect').addEventListener('click', () => {
    const host = $('#host').value.trim();
    const msg = $('#join-msg');
    msg.classList.add('warn');
    if (!/^[\w.-]+(:\d{2,5})?$/.test(host)) {
      msg.textContent = 'Bitte eine Adresse wie 192.168.0.12:3000 eingeben.';
      tone(196, 0.12);
      return;
    }
    speichereName($('#name-join').value.trim());
    msg.textContent = 'Der LAN-Server ist noch nicht eingebaut, deshalb klappt die Verbindung zu ' + host +
      ' noch nicht. Über „Tisch eröffnen“ kannst du schon gegen Bots spielen.';
    tone(262, 0.1);
  });

  // ---------- Spielablauf ----------
  function starteSpiel(name, spielModus = 'normal') {
    state = Bettler.neuesSpiel([{ name, bot: false }, ...BOTS], { modus: spielModus });
    els.tisch.dataset.modus = state.modus;
    auswahl.clear();
    neueKarten.clear();
    zeige('tisch');
    rundenStart();
  }

  function rundenStart() {
    els.pile.replaceChildren();
    els.pile.className = 'pile';
    auswahl.clear();
    neueKarten = new Set();
    let text = '';
    for (const t of state.tausch) {
      const von = esc(state.spieler[t.von].name);
      const an = esc(state.spieler[t.an].name);
      text += `<div><em>${von}</em> gibt <em>${an}</em> ${t.gegeben.map(Bettler.kartenName).join(' ')}` +
        ` und bekommt ${t.zurueck.map(Bettler.kartenName).join(' ')}</div>`;
      if (t.von === ICH) t.zurueck.forEach(k => neueKarten.add(k.id));
      if (t.an === ICH) t.gegeben.forEach(k => neueKarten.add(k.id));
    }
    const beginner = state.spieler[state.amZug];
    const modusText = state.modus === 'haus' ? ' <em>(Hausregeln)</em>' : '';
    text = `<div>Runde ${state.runde}${modusText} – ${beginner.bot ? esc(beginner.name) + ' fängt' : 'Du fängst'} an.</div>` + text;
    toast(text, state.tausch.length ? 3600 : 1800);
    wartenBis = Date.now() + (state.tausch.length ? 3200 : 1200);

    render({ austeilen: true });
    planen();
  }

  // Wartet je nach Lage auf den Bot oder auf das Rundenende.
  function planen() {
    clearTimeout(botTimer);
    if (!state || stage.dataset.screen !== 'tisch' || dialogOffen()) return;
    if (state.phase === 'ende') {
      botTimer = setTimeout(zeigeEnde, 1100);
      return;
    }
    if (state.duell) return; // wartet auf die Kartenwahl im Duell-Dialog
    const spieler = state.spieler[state.amZug];
    if (!spieler.bot) return;
    const ichFertig = !state.spieler[ICH].hand.length;
    const pause = (ichFertig ? 450 : 750) + Math.random() * (ichFertig ? 250 : 550);
    const warten = Math.max(0, wartenBis - Date.now());
    botTimer = setTimeout(botSchritt, pause + warten);
  }

  function botSchritt() {
    if (!state || state.phase !== 'spiel' || state.duell) return;
    const idx = state.amZug;
    if (!state.spieler[idx].bot) return;
    const ziel = Bettler.botDuell(state, idx);
    if (ziel !== null) {
      starteDuell(idx, ziel);
      return;
    }
    const zug = Bettler.botZug(state, idx);
    const res = zug.aktion === 'spielen' ? Bettler.spielen(state, idx, zug.ids) : Bettler.passen(state, idx);
    if (!res.ok) Bettler.passen(state, idx); // zur Sicherheit, sollte nicht vorkommen
    nachZug();
  }

  function nachZug() {
    const e = state.ereignis;
    if (e?.typ === 'gelegt' && e.joker) {
      jokerShow(e);
    } else if (e?.typ === 'gelegt') {
      tone(300 + e.karten[0].rang * 28, 0.09);
      if (e.karten.length > 1) setTimeout(() => tone(330 + e.karten[0].rang * 28, 0.09), 70);
    } else if (e?.typ === 'gepasst') {
      tone(210, 0.06);
    }
    if (e?.revolution) revolutionShow(e);
    else if (e?.ausgesetzt?.length) aussetzenShow(e);
    if (e?.fertig) setTimeout(() => { tone(659, 0.12); setTimeout(() => tone(880, 0.18), 110); }, 160);
    if (e?.stichVorbei) {
      wartenBis = Date.now() + (e.joker ? 1500 : 900);
      if (e.gewinner === ICH) Erfolge.freischalten('erster_stich');
    }
    render();
    planen();
  }

  function jokerShow(e) {
    const wer = e.von === ICH ? 'Du' : esc(state.spieler[e.von].name);
    const ueber = e.ueber ? ` über ${e.ueber.anzahl}× ${esc(Bettler.WERTE[e.ueber.rang])}` : '';
    toast(`<div class="jk-toast">🃏 JOKER! 🃏</div><div><em>${wer}</em> ${e.von === ICH ? 'gewinnst' : 'gewinnt'} den Stich${ueber}.</div>`, 1800);
    els.tisch.classList.remove('joker-blitz');
    void els.tisch.offsetWidth;
    els.tisch.classList.add('joker-blitz');
    [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.1), i * 70));
    if (e.von === ICH) {
      Erfolge.freischalten('joker');
      if (e.ueber && e.ueber.rang === 12 && e.ueber.anzahl >= 2) Erfolge.freischalten('joker_ass');
      if (e.fertig) Erfolge.freischalten('joker_ende');
    }
  }

  // ---------- Hausregeln: Revolution und Aussetzen ----------
  function revolutionShow(e) {
    const wer = e.von === ICH ? 'Du' : esc(state.spieler[e.von].name);
    const an = e.revolution === 'an';
    toast(`<div class="revo-toast">⟲ REVOLUTION! ⟲</div><div><em>${wer}</em> ${e.von === ICH ? 'drehst' : 'dreht'} die Rangfolge um: ` +
      (an ? 'Ab jetzt schlägt <em>niedrig</em> hoch!' : 'Jetzt gilt wieder die <em>normale</em> Reihenfolge.') +
      `${aussetzText(e)}</div>`, 2600);
    wartenBis = Math.max(wartenBis, Date.now() + 1400);
    els.tisch.classList.remove('revo-blitz');
    void els.tisch.offsetWidth;
    els.tisch.classList.add('revo-blitz');
    (an ? [784, 659, 523, 392, 262] : [262, 392, 523, 659, 784]).forEach((f, i) => setTimeout(() => tone(f, 0.11), i * 90));
  }

  function aussetzText(e) {
    if (!e.ausgesetzt?.length) return '';
    const namen = e.ausgesetzt.map(i => i === ICH ? 'Du' : esc(state.spieler[i].name));
    const grund = e.acht && e.gleich ? '8er und gleiche Karte' : e.acht ? '8er' : 'Gleiche Karte';
    return `<br>${grund}: <em>${namen.join('</em> und <em>')}</em> ${namen.length > 1 ? 'setzen' : 'setzt'} aus!`;
  }

  // Ein kurzer Hinweis reicht bei Bots; wer selbst aussetzen muss, bekommt einen Toast.
  function aussetzenShow(e) {
    setTimeout(() => tone(e.acht ? 349 : 415, 0.09), 90);
    if (e.ausgesetzt.includes(ICH)) {
      toast(`<div>${e.acht ? '8er' : 'Gleiche Karte'} von <em>${esc(state.spieler[e.von].name)}</em> – du setzt aus!</div>`, 1600);
    } else if (e.von === ICH) {
      toast(`<div>${aussetzText(e).replace('<br>', '')}</div>`, 1400);
    }
    wartenBis = Math.max(wartenBis, Date.now() + 500);
  }

  function ichSpiele() {
    if (!state || state.amZug !== ICH || state.phase !== 'spiel') return;
    const res = Bettler.spielen(state, ICH, [...auswahl]);
    if (!res.ok) {
      toast(res.fehler, 1800);
      tone(170, 0.12);
      return;
    }
    auswahl.clear();
    neueKarten.clear();
    nachZug();
  }

  function ichPasse() {
    if (!state || state.amZug !== ICH || state.phase !== 'spiel') return;
    const res = Bettler.passen(state, ICH);
    if (!res.ok) {
      toast(res.fehler, 1800);
      tone(170, 0.12);
      return;
    }
    auswahl.clear();
    nachZug();
  }

  // Beim Antworten auf einen Stich wählt ein Klick gleich die nötige Anzahl gleicher Karten.
  // Joker werden immer allein gewählt.
  function waehle(id, doppel = false) {
    const hand = state.spieler[ICH].hand;
    const karte = hand.find(k => k.id === id);
    if (!karte) return;
    const stich = state.stich;

    if (Bettler.istJoker(karte)) {
      auswahl = auswahl.has(id) && !doppel ? new Set() : new Set([id]);
    } else {
      const gleiche = hand.filter(k => k.rang === karte.rang);
      const bisher = [...auswahl].map(x => hand.find(k => k.id === x)).filter(Boolean);
      if (doppel || (stich && !auswahl.has(id))) {
        const anzahl = stich ? stich.anzahl : gleiche.length;
        const rest = gleiche.filter(k => k.id !== id).slice(0, Math.max(0, anzahl - 1));
        auswahl = new Set([id, ...rest.map(k => k.id)]);
      } else if (auswahl.has(id)) {
        auswahl.delete(id);
      } else if (bisher.length && bisher[0].rang !== karte.rang) {
        auswahl = new Set([id]);
      } else {
        auswahl.add(id);
      }
    }
    tone(auswahl.has(id) ? 587 : 440, 0.05);
    render();
    if (doppel) ichSpiele();
  }

  els.hand.addEventListener('click', event => {
    const card = event.target.closest('.card');
    if (card && event.detail < 2) waehle(card.dataset.id);
  });
  els.hand.addEventListener('dblclick', event => {
    const card = event.target.closest('.card');
    if (card && state.amZug === ICH) waehle(card.dataset.id, true);
  });
  els.play.addEventListener('click', ichSpiele);
  els.pass.addEventListener('click', ichPasse);

  // ---------- Duell ----------
  const duellBox = {
    titel: $('#dlg-duell-title'), inhalt: $('#duell-inhalt'), msg: $('#duell-msg'), row: $('#duell-row')
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function knopf(text, gold, onClick) {
    const b = document.createElement('button');
    b.className = 'pix-btn' + (gold ? ' gold' : '');
    b.textContent = text;
    const label = document.createElement('span');
    label.className = 'lbl';
    label.textContent = text;
    const frame = makeLayer('frame face');
    frame.append(createSvg('use', { href: '#panel' }));
    b.replaceChildren(frame, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function duellZielWahl() {
    if (!state || state.amZug !== ICH) return;
    const sperre = Bettler.duellSperre(state, ICH);
    if (sperre) {
      toast(sperre, 2200);
      tone(170, 0.12);
      return;
    }
    duellBox.titel.textContent = 'Wen forderst du heraus?';
    duellBox.msg.textContent = `Kostet ${Bettler.STICHE_PRO_DUELL} Stiche. Wer höher würfelt, sucht sich eine Karte beim anderen aus ` +
      'und gibt seine schlechteste dafür zurück. Verlierst du, bedient sich der Gegner bei dir!';
    duellBox.inhalt.className = 'duell-ziele';
    duellBox.inhalt.replaceChildren(...state.spieler.map((s, j) => {
      if (j === ICH) return null;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'duell-ziel';
      const grund = Bettler.duellSperre(state, ICH, j);
      b.disabled = Boolean(grund);
      b.title = grund || '';
      b.innerHTML = `<img class="ava" src="${kopfBild(figurVon(j))}" alt=""><b>${esc(s.name)}</b>` +
        `<small>${grund ? esc(grund) : s.hand.length + ' Karten'}</small>`;
      b.addEventListener('click', () => starteDuell(ICH, j));
      return b;
    }).filter(Boolean));
    duellBox.row.replaceChildren(knopf('Abbrechen', false, () => schliesseDialog($('#dlg-duell'))));
    oeffneDialog('#dlg-duell');
  }

  function wuerfelEl(wert) {
    const w = document.createElement('div');
    w.className = 'wuerfel';
    w.dataset.w = wert;
    w.innerHTML = '<i></i>'.repeat(9);
    return w;
  }

  async function starteDuell(von, ziel) {
    const res = Bettler.herausfordern(state, von, ziel);
    if (!res.ok) {
      toast(res.fehler, 2000);
      tone(170, 0.12);
      return;
    }
    const d = res.duell;
    const name = i => i === ICH ? 'Du' : state.spieler[i].name;
    render();

    // Bot gegen Bot: kein Dialog, nur eine kurze Meldung.
    if (von !== ICH && ziel !== ICH) {
      const wahl = Bettler.botDuellWahl(state);
      const r = Bettler.duellNehmen(state, d.gewinner, wahl);
      toast(`⚔️ <em>${esc(name(von))}</em> fordert <em>${esc(name(ziel))}</em> heraus …<br>` +
        `${d.wuerfe.map(w => w.join(':')).join(', ')} – <em>${esc(name(d.gewinner))}</em> schnappt sich ${Bettler.kartenName(r.genommen)}!`, 2600);
      [392, 523].forEach((f, i) => setTimeout(() => tone(f, 0.08), i * 90));
      wartenBis = Date.now() + 2200;
      render();
      planen();
      return;
    }

    // Mit mir: Würfel-Show im Dialog.
    duellBox.titel.textContent = 'Duell!';
    duellBox.msg.textContent = von === ICH ? '' : `${state.spieler[von].name} fordert dich heraus!`;
    duellBox.row.replaceChildren();
    const seite = i => {
      const box = document.createElement('div');
      box.className = 'duell-seite';
      box.innerHTML = `<img class="ava" src="${kopfBild(figurVon(i))}" alt=""><b>${esc(name(i))}</b>`;
      const w = wuerfelEl(1);
      box.append(w);
      return [box, w];
    };
    const [boxA, wA] = seite(von);
    const [boxB, wB] = seite(ziel);
    const vs = document.createElement('div');
    vs.className = 'duell-vs';
    vs.textContent = 'VS';
    duellBox.inhalt.className = 'duell-arena';
    duellBox.inhalt.replaceChildren(boxA, vs, boxB);
    if ($('#dlg-duell').hidden) oeffneDialog('#dlg-duell');

    for (const [a, b] of d.wuerfe) {
      wA.classList.add('rollt');
      wB.classList.add('rollt');
      for (let t = 0; t < 10; t++) {
        wA.dataset.w = 1 + Math.floor(Math.random() * 6);
        wB.dataset.w = 1 + Math.floor(Math.random() * 6);
        tone(300 + Math.random() * 200, 0.03);
        await sleep(85);
      }
      wA.classList.remove('rollt');
      wB.classList.remove('rollt');
      wA.dataset.w = a;
      wB.dataset.w = b;
      tone(a === b ? 262 : 523, 0.12);
      if (a === b) {
        duellBox.msg.textContent = `Gleichstand (${a}:${b})! Nochmal würfeln …`;
        Erfolge.freischalten('patt');
        await sleep(1100);
      }
    }

    const gewinnerBox = d.gewinner === von ? boxA : boxB;
    gewinnerBox.classList.add('sieger');
    (d.gewinner === von ? boxB : boxA).classList.add('verlierer');
    [523, 659, 784].forEach((f, i) => setTimeout(() => tone(d.gewinner === ICH ? f : f / 2, 0.12), i * 100));

    if (d.gewinner === ICH) {
      Erfolge.freischalten('duell_sieg');
      await sleep(800);
      zeigeKartenwahl(d);
    } else {
      if (d.von === ICH) Erfolge.freischalten('eigentor');
      duellBox.msg.textContent = `${name(d.gewinner)} gewinnt und sucht sich eine Karte bei dir aus …`;
      await sleep(1300);
      const r = Bettler.duellNehmen(state, d.gewinner, Bettler.botDuellWahl(state));
      neueKarten = new Set([r.zurueck.id]);
      duellBox.titel.textContent = 'Autsch!';
      duellBox.msg.textContent = `${name(d.gewinner)} nimmt dir ${Bettler.kartenName(r.genommen)} weg und gibt dir ${Bettler.kartenName(r.zurueck)}.`;
      duellBox.inhalt.className = 'duell-tausch';
      duellBox.inhalt.replaceChildren(karteEl(r.genommen), Object.assign(document.createElement('span'), { textContent: '⇄' }), karteEl(r.zurueck));
      duellBox.row.replaceChildren(knopf('Weiter', true, duellFertig));
      duellBox.row.querySelector('button').focus({ preventScroll: true });
      render();
    }
  }

  function zeigeKartenwahl(d) {
    const verl = state.spieler[d.verlierer];
    duellBox.titel.textContent = 'Gewonnen! Such dir was aus';
    duellBox.msg.textContent = `Das sind die Karten von ${verl.name}. Dafür bekommt ${verl.name} deine schlechteste Karte.`;
    duellBox.inhalt.className = 'duell-wahl';
    duellBox.inhalt.replaceChildren(...verl.hand.map(k => {
      const el = karteEl(k, 'button');
      el.type = 'button';
      el.addEventListener('click', () => {
        const r = Bettler.duellNehmen(state, ICH, k.id);
        if (!r.ok) return;
        neueKarten = new Set([r.genommen.id]);
        [659, 784, 988].forEach((f, i) => setTimeout(() => tone(f, 0.1), i * 80));
        duellFertig();
      });
      return el;
    }));
    duellBox.row.replaceChildren();
    duellBox.inhalt.querySelector('button')?.focus({ preventScroll: true });
  }

  function duellFertig() {
    wartenBis = Date.now() + 700;
    schliesseDialog($('#dlg-duell'), true);
    render();
    planen();
  }

  els.duell.addEventListener('click', duellZielWahl);

  // ---------- Darstellung ----------
  function render({ austeilen = false } = {}) {
    const ich = state.spieler[ICH];
    const e = state.ereignis || {};
    const amZug = state.phase === 'spiel' ? state.amZug : -1;
    const n = state.spieler.length;

    els.runde.textContent = 'Runde ' + state.runde;
    // Hausregeln: Schild unter der Rundenanzeige, bei Revolution deutlich hervorgehoben.
    els.regelInfo.hidden = state.modus !== 'haus';
    els.regelInfo.classList.toggle('revo', state.revolution);
    els.regelInfo.textContent = state.revolution ? '⟲ Revolution: niedrig schlägt hoch' : 'Hausregeln';
    els.tisch.classList.toggle('revolution', state.revolution);

    // Gegner
    for (let i = 1; i < n; i++) {
      const s = state.spieler[i];
      const seat = els.seats[i];
      const platz = state.fertig.indexOf(i);
      seat.classList.toggle('dran', amZug === i);
      seat.classList.toggle('fertig', platz >= 0);
      seat.querySelector('.tag').textContent = s.name + ' · ' + (platz >= 0 ? Bettler.titel(platz, n) : s.hand.length) +
        (platz < 0 && s.chips ? ' · ⚔' + s.chips : '');

      const bubble = seat.querySelector('.bubble');
      const passt = state.gepasst.includes(i) || (e.typ === 'gepasst' && e.von === i);
      const gerade = e.typ === 'gelegt' && e.von === i && e.fertig;
      const joker = e.typ === 'gelegt' && e.von === i && e.joker;
      const duell = (e.typ === 'duell' || e.typ === 'duellEnde') && e.von === i;
      const gelegt = e.typ === 'gelegt' && e.von === i;
      const revo = gelegt && e.revolution;
      const sonder = gelegt && (e.acht || e.gleich);
      const aussetzen = e.ausgesetzt?.includes(i);
      bubble.textContent = gerade ? 'Fertig!' : joker ? 'JOKER!' : revo ? 'Revolution!' : duell ? 'Duell!'
        : aussetzen ? 'Setzt aus!' : sonder ? (e.acht ? '8er!' : 'Gleich!') : passt ? 'Passe!' : '';
      bubble.classList.toggle('gold', gerade || joker || duell || revo || sonder);
      bubble.classList.toggle('aus', Boolean(aussetzen) && !gerade);
      bubble.classList.toggle('show', Boolean(bubble.textContent));
    }

    // Eigenes Namensschild
    const meinPlatz = state.fertig.indexOf(ICH);
    els.meTag.querySelector('.txt').textContent = ich.name + ' · ' + (meinPlatz >= 0 ? Bettler.titel(meinPlatz, n) : ich.hand.length + ' Karten');
    els.meTag.classList.toggle('dran', amZug === ICH);
    els.meTag.classList.toggle('fertig', meinPlatz >= 0);

    renderStapel(e);

    // Statuszeile
    let status = '';
    els.status.classList.remove('du');
    if (state.phase === 'ende') {
      status = 'Runde vorbei!';
    } else if (state.duell) {
      status = 'Duell läuft …';
    } else if (amZug === ICH) {
      status = state.stich ? 'Du bist dran' : 'Du eröffnest';
      els.status.classList.add('du');
    } else if (e.stichVorbei) {
      status = 'Stich an ' + (e.gewinner === ICH ? 'dich' : state.spieler[e.gewinner].name);
    } else if (meinPlatz >= 0) {
      status = 'Du bist ' + Bettler.titel(meinPlatz, n) + '! ' + state.spieler[amZug].name + ' überlegt …';
    } else {
      status = state.spieler[amZug].name + ' überlegt …';
    }
    els.status.textContent = status;

    renderHand(austeilen);

    const meinZug = amZug === ICH && !state.duell;
    els.play.disabled = !(meinZug && auswahl.size && !Bettler.pruefeZug(state, ICH, [...auswahl]));
    els.pass.disabled = !(meinZug && state.stich);

    // Duell-Knopf: zeigt, wie viele Duelle die Stiche gerade hergeben.
    const moeglich = Math.min(Math.floor(ich.chips / Bettler.STICHE_PRO_DUELL), Bettler.DUELLE_PRO_RUNDE - ich.duelle);
    els.duell.querySelector('.lbl').textContent = `⚔ Duell (${Math.max(0, moeglich)})`;
    els.duell.disabled = !(meinZug && Bettler.duellZiele(state, ICH).length);
    els.duell.title = `Stiche: ${ich.chips} · Duelle diese Runde: ${ich.duelle}/${Bettler.DUELLE_PRO_RUNDE} · ein Duell kostet ${Bettler.STICHE_PRO_DUELL} Stiche`;
  }

  // Richtung, aus der Karten eines Spielers kommen (für die Animation).
  const HERKUNFT = [['0', '160%'], ['-260%', '-30%'], ['0', '-140%'], ['260%', '-30%']];

  let stapelTimer = 0;
  function renderStapel(e) {
    const karten = state.stich ? state.stich.karten
      : (e.stichVorbei && e.typ === 'gelegt' ? e.karten : null);
    const schluessel = karten ? karten.map(k => k.id).join() : '';

    if (karten && els.pile.dataset.key !== schluessel) {
      clearTimeout(stapelTimer);
      const [fx, fy] = HERKUNFT[e.von ?? 0] ?? HERKUNFT[0];
      els.pile.replaceChildren(...karten.map(k => {
        const el = karteEl(k);
        el.style.setProperty('--fx', fx);
        el.style.setProperty('--fy', fy);
        return el;
      }));
      els.pile.dataset.key = schluessel;
      els.pile.className = 'pile';
      void els.pile.offsetWidth; // Animation neu starten
      els.pile.classList.add('neu');
    }

    if (e.stichVorbei && els.pile.children.length && !els.pile.classList.contains('weg')) {
      clearTimeout(stapelTimer);
      stapelTimer = setTimeout(() => {
        const [fx, fy] = HERKUNFT[e.gewinner] ?? HERKUNFT[0];
        for (const el of els.pile.children) {
          el.style.setProperty('--fx', fx);
          el.style.setProperty('--fy', fy);
        }
        els.pile.className = 'pile weg';
        stapelTimer = setTimeout(() => {
          els.pile.replaceChildren();
          els.pile.dataset.key = '';
          els.pile.className = 'pile';
        }, 500);
      }, e.joker ? 1100 : 550);
    }
  }

  function renderHand(austeilen) {
    const ich = state.spieler[ICH];
    const ids = new Set(ich.hand.map(k => k.id));
    auswahl = new Set([...auswahl].filter(id => ids.has(id)));

    const meinZug = state.phase === 'spiel' && state.amZug === ICH;
    const stich = state.stich;
    const zaehler = {};
    ich.hand.forEach(k => { zaehler[k.rang] = (zaehler[k.rang] || 0) + 1; });

    // Wo die Karten gerade liegen, damit sie gleich zur neuen Position gleiten können.
    const vorher = new Map();
    if (!austeilen) for (const el of els.hand.children) vorher.set(el.dataset.id, el.getBoundingClientRect());

    const fokusId = document.activeElement?.closest?.('#hand .card')?.dataset.id;
    els.hand.style.setProperty('--n', ich.hand.length);
    els.hand.replaceChildren(...ich.hand.map((k, i) => {
      const el = karteEl(k, 'button');
      el.type = 'button';
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', String(auswahl.has(k.id)));
      el.style.setProperty('--i', i);
      el.classList.toggle('sel', auswahl.has(k.id));
      el.classList.toggle('neu', neueKarten.has(k.id));
      const spielbar = Bettler.istJoker(k) || !stich || (Bettler.schlaegt(state, k.rang) && zaehler[k.rang] >= stich.anzahl);
      el.classList.toggle('dim', meinZug && !spielbar);
      return el;
    }));
    if (fokusId) els.hand.querySelector(`[data-id="${fokusId}"]`)?.focus({ preventScroll: true });

    handAuffaechern();
    if (vorher.size) gleiten(vorher);

    els.hand.classList.toggle('deal', austeilen);
    if (austeilen) setTimeout(() => els.hand.classList.remove('deal'), 900);
  }

  // Hochgeklickte Karten bekommen links und rechts etwas Platz: die anderen Karten rutschen
  // zur Seite, damit die Karte daneben (z. B. die zweite Fünf) nicht mehr verdeckt ist.
  // Die Hand wird dafür nicht breiter, die übrigen Karten rücken bei Bedarf enger zusammen.
  function handAuffaechern() {
    const karten = [...els.hand.children];
    const n = karten.length;
    karten.forEach(el => el.style.removeProperty('--dx'));
    const sel = karten.map(el => el.classList.contains('sel'));
    if (n < 2 || !sel.some(Boolean) || sel.every(Boolean)) return;

    const breite = els.hand.clientWidth;
    const cw = karten[0].offsetWidth;
    const x0 = karten[0].offsetLeft;
    const schritt = karten[1].offsetLeft - x0;
    // Eine Lücke vor Karte i, wenn dort eine Gruppe hochgeklickter Karten beginnt oder endet.
    const luecke = karten.map((_, i) => i > 0 && sel[i] !== sel[i - 1]);
    const anzahl = luecke.filter(Boolean).length;
    let platz = cw * 0.3;
    const minSchritt = Math.min(schritt, cw * 0.2);
    let neuSchritt = Math.min(schritt, (breite - cw - anzahl * platz) / (n - 1));
    if (neuSchritt < minSchritt) {
      neuSchritt = minSchritt;
      platz = Math.max(0, (breite - cw - (n - 1) * neuSchritt) / anzahl);
    }
    const spanneAlt = cw + (n - 1) * schritt;
    const spanneNeu = cw + (n - 1) * neuSchritt + anzahl * platz;
    const start = x0 + (spanneAlt - spanneNeu) / 2; // Mitte der Hand bleibt, wo sie ist
    let extra = 0;
    karten.forEach((el, i) => {
      if (luecke[i]) extra += platz;
      const dx = start + i * neuSchritt + extra - (x0 + i * schritt);
      el.style.setProperty('--dx', dx.toFixed(1) + 'px');
    });
  }

  // Neu gezeichnete Karten starten an ihrer alten Stelle und gleiten zur neuen.
  function gleiten(vorher) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const el of els.hand.children) {
      const alt = vorher.get(el.dataset.id);
      if (!alt) continue;
      const neu = el.getBoundingClientRect();
      const dx = alt.left - neu.left;
      const dy = alt.top - neu.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const ziel = el.style.getPropertyValue('--dx') || '0px';
      el.animate([
        { translate: `calc(${ziel} + ${dx.toFixed(1)}px) ${dy.toFixed(1)}px` },
        { translate: `${ziel} 0px` }
      ], { duration: 230, easing: 'cubic-bezier(.2, .8, .3, 1.1)' });
    }
  }

  // Die Abstände sind in Pixeln berechnet: bei geänderter Fenstergröße neu ausrichten.
  window.addEventListener('resize', () => { if (state) handAuffaechern(); });

  function zeigeEnde() {
    const n = state.spieler.length;
    els.ranking.replaceChildren(...state.fertig.map((idx, platz) => {
      const li = document.createElement('li');
      const titel = Bettler.titel(platz, n);
      li.classList.toggle('me', idx === ICH);
      li.innerHTML = `<span class="wer"><img class="ava" src="${kopfBild(figurVon(idx))}" alt="">` +
        `${platz + 1}. ${esc(state.spieler[idx].name)}</span>` +
        `<span class="badge ${titel.toLowerCase().replace('ö', 'oe')}">${titel}</span>`;
      return li;
    }));
    const meinPlatz = state.fertig.indexOf(ICH);
    // Belohnung nur einmal pro Runde, auch wenn der Dialog erneut erscheint.
    if (state.belohnt !== state.runde) {
      state.belohnt = state.runde;
      state.gewinn = Profil.belohnen(Bettler.titel(meinPlatz, n));
      if (meinPlatz === 0) Erfolge.freischalten('koenig');
      if (meinPlatz === n - 1) Erfolge.freischalten('bettler');
      if (meinPlatz === 0 && state.platzierung[n - 1] === ICH) Erfolge.freischalten('aufstieg');
      Erfolge.zaehle('runden', 10, 'stammgast');
    }
    const gewinn = state.gewinn;
    $('#reward').innerHTML = `+${gewinn} <i class="coin"></i> Coins`;
    document.querySelectorAll('.coins').forEach(c => {
      c.classList.remove('plus');
      void c.offsetWidth;
      c.classList.add('plus');
    });
    $('#dlg-ende-title').textContent = meinPlatz === 0 ? 'Du bist König!' : meinPlatz === n - 1 ? 'Du bist Bettler …' : 'Runde vorbei';
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.14), i * 110));
    oeffneDialog('#dlg-ende');
  }

  $('#next').addEventListener('click', () => {
    schliesseDialog($('#dlg-ende'), true);
    Bettler.neueRunde(state);
    rundenStart();
  });

  function zumMenue() {
    clearTimeout(botTimer);
    document.querySelectorAll('.dialog').forEach(d => { d.hidden = true; });
    state = null;
    zeige('menu');
    document.querySelector('.option.selected')?.focus({ preventScroll: true });
  }

  $('#end-menu').addEventListener('click', zumMenue);
  $('#to-menu').addEventListener('click', zumMenue);
  $('#restart').addEventListener('click', () => {
    const name = state?.spieler[ICH].name || 'Du';
    const spielModus = state?.modus || modus;
    schliesseDialog($('#dlg-pause'), true);
    starteSpiel(name, spielModus);
  });
  els.gear.addEventListener('click', () => {
    tone(440, 0.08);
    oeffneDialog('#dlg-pause');
  });

  let toastTimer = 0;
  function toast(html, ms = 2000) {
    els.toast.innerHTML = html;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
  }

  // ---------- Tastatur ----------
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const offen = dialogOffen();
    if (event.key === 'Escape') {
      if (offen && !offen.hasAttribute('data-fest')) {
        event.preventDefault();
        schliesseDialog(offen);
      } else if (!offen && stage.dataset.screen === 'tisch') {
        event.preventDefault();
        els.gear.click();
      }
      return;
    }
    if (offen || stage.dataset.screen !== 'tisch' || !state) return;
    if (event.key === ' ' && !event.target.closest('button:not(.card)')) {
      event.preventDefault();
      ichSpiele();
    } else if (event.key.toLowerCase() === 'p') {
      event.preventDefault();
      ichPasse();
    } else if (event.key.toLowerCase() === 'd') {
      event.preventDefault();
      if (!els.duell.disabled) duellZielWahl();
    }
  });

  // Space auf einer fokussierten Karte soll ausspielen und nicht die Karte "klicken".
  els.hand.addEventListener('keyup', event => {
    if (event.key === ' ') event.preventDefault();
  });

  zeige('menu');
  // state nur zum Debuggen in der Konsole (Spiel.state)
  return { menuepunkt, starteSpiel, oeffneDialog, schliesseDialog, karteEl, get state() { return state; } };
})();
