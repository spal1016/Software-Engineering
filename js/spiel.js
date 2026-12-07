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
    runde: $('#runde'), pile: $('#pile'), status: $('#status'),
    hand: $('#hand'), meTag: $('#me-tag'), play: $('#play'), pass: $('#pass'),
    toast: $('#toast'), ranking: $('#ranking'),
    seats: [null, ...document.querySelectorAll('.seat')]
  };

  let state = null;
  let auswahl = new Set();
  let botTimer = 0;
  let wartenBis = 0;          // kleine Pausen, z. B. nach dem Kartentausch
  let letzterFokus = null;
  let neueKarten = new Set(); // beim Tausch erhaltene Karten kurz hervorheben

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
  const FARB_NAME = { herz: 'Herz', karo: 'Karo', pik: 'Pik', kreuz: 'Kreuz' };
  const WERT_NAME = { J: 'Bube', Q: 'Dame', K: 'König', A: 'Ass' };

  // Namen kommen später auch von anderen Rechnern: nie ungefiltert als HTML einsetzen.
  const esc = text => String(text).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

  const suitSvg = {};
  for (const [farbe, rows] of Object.entries(SUIT_BITS)) {
    let d = '';
    rows.forEach((row, y) => {
      for (const m of row.matchAll(/1+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}Z`;
    });
    const w = rows[0].length;
    // Quadratische viewBox, damit alle Symbole gleich groß wirken.
    const s = Math.max(w, rows.length);
    suitSvg[farbe] = `<svg class="suit" viewBox="${(w - s) / 2} ${(rows.length - s) / 2} ${s} ${s}" ` +
      `shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  function karteEl(karte, tag = 'div') {
    const el = document.createElement(tag);
    el.className = 'card ' + (karte.farbe === 'herz' || karte.farbe === 'karo' ? 'rot' : 'schwarz');
    el.dataset.id = karte.id;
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

  const kopfBild = figur => 'assets/figuren/' + figur + '-kopf.webp';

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
    letzterFokus = document.activeElement;
    dialog.hidden = false;
    clearTimeout(botTimer);
    const ziel = dialog.querySelector('input') || dialog.querySelector('.pix-btn.gold') || dialog.querySelector('button');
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

  // Klick neben die Box schließt den Dialog (außer am Rundenende).
  document.querySelectorAll('.dialog').forEach(dialog => {
    dialog.addEventListener('pointerdown', event => {
      if (event.target === dialog && dialog.id !== 'dlg-ende') schliesseDialog(dialog);
    });
  });

  function ladeName() {
    try { return localStorage.getItem('bettler-name') || ''; } catch { return ''; }
  }

  function speichereName(name) {
    try { localStorage.setItem('bettler-name', name); } catch { /* egal */ }
  }

  function menuepunkt(action) {
    if (action === 'create') {
      $('#name-create').value = ladeName();
      $('#who-me-name').textContent = ladeName() || 'Du';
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
    starteSpiel(name);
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
  function starteSpiel(name) {
    state = Bettler.neuesSpiel([{ name, bot: false }, ...BOTS]);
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
    text = `<div>Runde ${state.runde} – ${beginner.bot ? esc(beginner.name) + ' fängt' : 'Du fängst'} an.</div>` + text;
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
    const spieler = state.spieler[state.amZug];
    if (!spieler.bot) return;
    const ichFertig = !state.spieler[ICH].hand.length;
    const pause = (ichFertig ? 450 : 750) + Math.random() * (ichFertig ? 250 : 550);
    const warten = Math.max(0, wartenBis - Date.now());
    botTimer = setTimeout(botSchritt, pause + warten);
  }

  function botSchritt() {
    if (!state || state.phase !== 'spiel') return;
    const idx = state.amZug;
    if (!state.spieler[idx].bot) return;
    const zug = Bettler.botZug(state, idx);
    const res = zug.aktion === 'spielen' ? Bettler.spielen(state, idx, zug.ids) : Bettler.passen(state, idx);
    if (!res.ok) Bettler.passen(state, idx); // zur Sicherheit, sollte nicht vorkommen
    nachZug();
  }

  function nachZug() {
    const e = state.ereignis;
    if (e?.typ === 'gelegt') {
      tone(300 + e.karten[0].rang * 28, 0.09);
      if (e.karten.length > 1) setTimeout(() => tone(330 + e.karten[0].rang * 28, 0.09), 70);
      if (e.fertig) setTimeout(() => { tone(659, 0.12); setTimeout(() => tone(880, 0.18), 110); }, 160);
    } else if (e?.typ === 'gepasst') {
      tone(210, 0.06);
    }
    if (e?.stichVorbei) wartenBis = Date.now() + 900;
    render();
    planen();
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
  function waehle(id, doppel = false) {
    const hand = state.spieler[ICH].hand;
    const karte = hand.find(k => k.id === id);
    if (!karte) return;
    const gleiche = hand.filter(k => k.rang === karte.rang);
    const bisher = [...auswahl].map(x => hand.find(k => k.id === x)).filter(Boolean);
    const stich = state.stich;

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

  // ---------- Darstellung ----------
  function render({ austeilen = false } = {}) {
    const ich = state.spieler[ICH];
    const e = state.ereignis || {};
    const amZug = state.phase === 'spiel' ? state.amZug : -1;
    const n = state.spieler.length;

    els.runde.textContent = 'Runde ' + state.runde;

    // Gegner
    for (let i = 1; i < n; i++) {
      const s = state.spieler[i];
      const seat = els.seats[i];
      const platz = state.fertig.indexOf(i);
      seat.classList.toggle('dran', amZug === i);
      seat.classList.toggle('fertig', platz >= 0);
      seat.querySelector('.tag').textContent = s.name + ' · ' + (platz >= 0 ? Bettler.titel(platz, n) : s.hand.length);

      const bubble = seat.querySelector('.bubble');
      const passt = state.gepasst.includes(i) || (e.typ === 'gepasst' && e.von === i);
      const gerade = e.typ === 'gelegt' && e.von === i && e.fertig;
      bubble.textContent = gerade ? 'Fertig!' : passt ? 'Passe!' : '';
      bubble.classList.toggle('gold', gerade);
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

    const meinZug = amZug === ICH;
    els.play.disabled = !(meinZug && auswahl.size && !Bettler.pruefeZug(state, ICH, [...auswahl]));
    els.pass.disabled = !(meinZug && state.stich);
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
      }, 550);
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
      const spielbar = !stich || (k.rang > stich.rang && zaehler[k.rang] >= stich.anzahl);
      el.classList.toggle('dim', meinZug && !spielbar);
      return el;
    }));
    if (fokusId) els.hand.querySelector(`[data-id="${fokusId}"]`)?.focus({ preventScroll: true });

    els.hand.classList.toggle('deal', austeilen);
    if (austeilen) setTimeout(() => els.hand.classList.remove('deal'), 900);
  }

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
    schliesseDialog($('#dlg-pause'), true);
    starteSpiel(name);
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
      if (offen && offen.id !== 'dlg-ende') {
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
    }
  });

  // Space auf einer fokussierten Karte soll ausspielen und nicht die Karte "klicken".
  els.hand.addEventListener('keyup', event => {
    if (event.key === ' ') event.preventDefault();
  });

  zeige('menu');
  // state nur zum Debuggen in der Konsole (Spiel.state)
  return { menuepunkt, starteSpiel, oeffneDialog, schliesseDialog, get state() { return state; } };
})();
