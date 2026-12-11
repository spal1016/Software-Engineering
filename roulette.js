'use strict';

// Roulette (europäisch, eine Null) als vierter Reiter im Casino.
// Chips auf das Tableau legen, drehen, die Kugel entscheidet.
// Kleiner Bonus „La Partage“: Fällt die Null, gibt es auf Rot/Schwarz, Gerade/Ungerade
// und 1–18/19–36 die Hälfte des Einsatzes zurück.
window.Roulette = (() => {
  const $ = selector => document.querySelector(selector);
  const dialog = $('#dlg-casino');

  // Reihenfolge der Zahlen auf dem echten europäischen Kessel
  const KESSEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
    5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const ROT = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  const SEG = 360 / KESSEL.length;
  const MAX_SUMME = 500;
  const farbeVon = z => z === 0 ? 'gruen' : ROT.has(z) ? 'rot' : 'schwarz';

  // Außenwetten: trifft(z) und Auszahlung (Vielfaches inkl. Einsatz)
  const AUSSEN = {
    tief: { name: '1–18', trifft: z => z >= 1 && z <= 18, mal: 2, partage: true },
    hoch: { name: '19–36', trifft: z => z >= 19, mal: 2, partage: true },
    gerade: { name: 'Gerade', trifft: z => z > 0 && z % 2 === 0, mal: 2, partage: true },
    ungerade: { name: 'Ungerade', trifft: z => z % 2 === 1, mal: 2, partage: true },
    rot: { name: 'Rot', trifft: z => ROT.has(z), mal: 2, partage: true },
    schwarz: { name: 'Schwarz', trifft: z => z > 0 && !ROT.has(z), mal: 2, partage: true },
    d1: { name: '1. Dutzend', trifft: z => z >= 1 && z <= 12, mal: 3 },
    d2: { name: '2. Dutzend', trifft: z => z >= 13 && z <= 24, mal: 3 },
    d3: { name: '3. Dutzend', trifft: z => z >= 25, mal: 3 },
    k1: { name: 'Kolonne 1', trifft: z => z > 0 && z % 3 === 1, mal: 3 },
    k2: { name: 'Kolonne 2', trifft: z => z > 0 && z % 3 === 2, mal: 3 },
    k3: { name: 'Kolonne 3', trifft: z => z > 0 && z % 3 === 0, mal: 3 }
  };

  // Rückgabe einer Wette bei Zahl z (0 = verloren)
  function auszahlung(key, betrag, z) {
    if (key.startsWith('n')) return Number(key.slice(1)) === z ? betrag * 36 : 0;
    const w = AUSSEN[key];
    if (w.trifft(z)) return betrag * w.mal;
    if (z === 0 && w.partage) return Math.floor(betrag / 2);
    return 0;
  }

  function wettName(key) {
    return key.startsWith('n') ? 'Zahl ' + key.slice(1) : AUSSEN[key].name;
  }

  // ---------- Kessel aufbauen ----------
  const kessel = $('#rl-kessel');
  const kugelBahn = $('#rl-bahn');
  const FARBWERT = { gruen: 'var(--rl-gruen)', rot: 'var(--rl-rot)', schwarz: 'var(--rl-schwarz)' };
  kessel.style.background = 'conic-gradient(' +
    KESSEL.map((z, i) => `${FARBWERT[farbeVon(z)]} ${i * SEG}deg ${(i + 1) * SEG}deg`).join(', ') + ')';
  kessel.insertAdjacentHTML('beforeend', KESSEL.map((z, i) =>
    `<span class="rl-zahl" style="--w:${i * SEG + SEG / 2}deg">${z}</span>`).join(''));

  // ---------- Tableau aufbauen ----------
  // 3 Reihen × 12 Spalten, oben 3-6-9…, unten 1-4-7…, links die Null, rechts die Kolonnen.
  const tableau = $('#rl-tableau');
  const felder = ['<button type="button" class="rl-feld gruen null" data-w="n0">0</button>'];
  for (let reihe = 0; reihe < 3; reihe++) {
    for (let spalte = 0; spalte < 12; spalte++) {
      const z = spalte * 3 + (3 - reihe);
      felder.push(`<button type="button" class="rl-feld ${farbeVon(z)}" data-w="n${z}" style="grid-row:${reihe + 1};grid-column:${spalte + 2}">${z}</button>`);
    }
    felder.push(`<button type="button" class="rl-feld aussen" data-w="k${3 - reihe}" style="grid-row:${reihe + 1};grid-column:14">2:1</button>`);
  }
  ['d1', 'd2', 'd3'].forEach((k, i) =>
    felder.push(`<button type="button" class="rl-feld aussen" data-w="${k}" style="grid-row:4;grid-column:${2 + i * 4} / span 4">${AUSSEN[k].name}</button>`));
  [['tief', '1–18'], ['gerade', 'Gerade'], ['rot', 'Rot'], ['schwarz', 'Schwarz'], ['ungerade', 'Ungerade'], ['hoch', '19–36']].forEach(([k, txt], i) =>
    felder.push(`<button type="button" class="rl-feld aussen ${k === 'rot' || k === 'schwarz' ? 'farbe-' + k : ''}" data-w="${k}" aria-label="${AUSSEN[k].name}" style="grid-row:5;grid-column:${2 + i * 2} / span 2">${txt}</button>`));
  tableau.innerHTML = felder.join('');

  // ---------- Zustand ----------
  const info = $('#rl-info');
  const drehBtn = $('#rl-dreh');
  const nochmalBtn = $('#rl-nochmal');
  const leerenBtn = $('#rl-leeren');
  const verlauf = $('#rl-verlauf');
  let wetten = {};          // key → Coins (schon vom Konto abgezogen)
  let letzte = {};          // Wetten der letzten Drehung, für „Nochmal“
  let dreht = false;
  let kesselWinkel = 0;
  let kugelWinkel = 0;
  const chip = Casino.einsatzLeiste('#casino-roulette', 10, () => dreht);

  const summe = obj => Object.values(obj).reduce((s, v) => s + v, 0);

  function zeigeWetten() {
    tableau.querySelectorAll('.rl-feld').forEach(f => {
      const b = wetten[f.dataset.w];
      f.querySelector('.rl-chip')?.remove();
      if (b) f.insertAdjacentHTML('beforeend', `<i class="rl-chip">${b}</i>`);
    });
    const s = summe(wetten);
    $('#rl-summe').textContent = s;
    drehBtn.disabled = dreht || !s;
    leerenBtn.disabled = dreht || !s;
    nochmalBtn.disabled = dreht || s > 0 || !summe(letzte);
  }

  function setzen(key, betrag = chip()) {
    if (dreht) return false;
    if (summe(wetten) + betrag > MAX_SUMME) {
      meldung(`Mehr als ${MAX_SUMME} Coins pro Drehung gehen nicht.`, 'warn');
      tone(170, 0.12);
      return false;
    }
    if (!Profil.coinsAendern(-betrag)) {
      meldung('Zu wenig Coins für diesen Chip.', 'warn');
      tone(170, 0.12);
      return false;
    }
    wetten[key] = (wetten[key] || 0) + betrag;
    tone(700 + Math.random() * 120, 0.03);
    return true;
  }

  function meldung(text, art = '') {
    info.className = 'slot-info' + (art ? ' ' + art : '');
    info.textContent = text;
  }

  // Alle gesetzten Chips zurück aufs Konto
  function leeren() {
    if (dreht) return;
    const s = summe(wetten);
    if (s) Profil.coinsAendern(s);
    wetten = {};
    zeigeWetten();
  }

  tableau.addEventListener('click', e => {
    const f = e.target.closest('.rl-feld');
    if (!f || dreht) return;
    tableau.querySelectorAll('.rl-feld.treffer').forEach(x => x.classList.remove('treffer'));
    if (setzen(f.dataset.w)) {
      meldung(`${wettName(f.dataset.w)}: ${wetten[f.dataset.w]} Coins gesetzt.`);
      zeigeWetten();
    }
  });

  // Rechtsklick nimmt den Stapel von einem Feld wieder runter.
  tableau.addEventListener('contextmenu', e => {
    const f = e.target.closest('.rl-feld');
    if (!f || dreht) return;
    e.preventDefault();
    const b = wetten[f.dataset.w];
    if (!b) return;
    Profil.coinsAendern(b);
    delete wetten[f.dataset.w];
    tone(500, 0.04);
    zeigeWetten();
  });

  leerenBtn.addEventListener('click', () => { tone(494, 0.05); leeren(); meldung('Chips zurückgenommen.'); });

  nochmalBtn.addEventListener('click', () => {
    if (dreht || summe(wetten)) return;
    for (const [key, betrag] of Object.entries(letzte)) {
      if (!setzen(key, betrag)) break;
    }
    zeigeWetten();
    if (summe(wetten)) meldung(`Gleiche Chips wie eben: ${summe(wetten)} Coins.`);
  });

  // ---------- Drehen ----------
  function drehen() {
    const einsatz = summe(wetten);
    if (dreht || !einsatz) return;
    dreht = true;
    letzte = { ...wetten };
    zeigeWetten();
    tableau.querySelectorAll('.rl-feld.treffer').forEach(x => x.classList.remove('treffer'));
    Erfolge.freischalten('roulette');
    meldung('Rien ne va plus …');

    const zahl = Math.floor(Math.random() * 37);
    const idx = KESSEL.indexOf(zahl);
    const mitte = idx * SEG + SEG / 2;
    // Kessel dreht rechtsherum, die Kugel linksherum und landet oben (bei 0°).
    const rest = ((-mitte - kesselWinkel) % 360 + 360) % 360;
    kesselWinkel += 360 * 3 + rest;
    kugelWinkel = Math.floor((kugelWinkel - 360 * 5) / 360) * 360;
    const DAUER = 5200;
    kessel.style.transition = `transform ${DAUER}ms cubic-bezier(.15,.55,.2,1)`;
    kessel.style.transform = `rotate(${kesselWinkel}deg)`;
    kugelBahn.style.transition = `transform ${DAUER - 300}ms cubic-bezier(.2,.6,.25,1)`;
    kugelBahn.style.transform = `rotate(${kugelWinkel}deg)`;
    kugelBahn.classList.add('rollt');

    // Klackern der Kugel, wird langsamer
    let t = 0;
    for (let k = 0; k < 40; k++) {
      t += 35 + k * k * 0.22;
      if (t > DAUER - 200) break;
      setTimeout(() => tone(1400 - k * 15, 0.015), t);
    }

    setTimeout(() => auswerten(zahl), DAUER + 80);
  }

  function auswerten(zahl) {
    dreht = false;
    kugelBahn.classList.remove('rollt');
    const einsatz = summe(wetten);
    let zurueck = 0;
    const treffer = [];
    for (const [key, betrag] of Object.entries(wetten)) {
      const a = auszahlung(key, betrag, zahl);
      if (a) {
        zurueck += a;
        treffer.push(`${wettName(key)} +${a}`);
      }
      if (a && key.startsWith('n')) Erfolge.freischalten('roulette_zahl');
    }
    if (zurueck) Profil.coinsAendern(zurueck);
    if (zahl === 0) Erfolge.freischalten('roulette_null');
    if (zurueck - einsatz >= 500) Erfolge.freischalten('roulette_bank');
    wetten = {};

    tableau.querySelector(`[data-w="n${zahl}"]`)?.classList.add('treffer');
    verlauf.insertAdjacentHTML('afterbegin', `<i class="${farbeVon(zahl)}">${zahl}</i>`);
    while (verlauf.children.length > 10) verlauf.lastElementChild.remove();

    const kopf = document.createElement('b');
    const farbe = { gruen: 'Grün', rot: 'Rot', schwarz: 'Schwarz' }[farbeVon(zahl)];
    if (zurueck > einsatz) {
      info.className = 'slot-info gewinn';
      kopf.textContent = `${zahl} ${farbe}! +${zurueck} Coins`;
      [659, 784, 988, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 100));
    } else if (zurueck) {
      info.className = 'slot-info';
      kopf.textContent = `${zahl} ${farbe} – ${zurueck} von ${einsatz} Coins zurück.`;
      [523, 587].forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 100));
    } else {
      info.className = 'slot-info';
      kopf.textContent = `${zahl} ${farbe}. ` + ['Die Bank gewinnt.', 'Knapp vorbei!', 'Die Kugel mag dich nicht.'][Math.floor(Math.random() * 3)];
      [330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.14), i * 130));
    }
    info.replaceChildren(kopf);
    if (treffer.length) {
      const det = document.createElement('small');
      det.textContent = treffer.join(' · ');
      info.append(det);
    }
    zeigeWetten();
  }

  drehBtn.addEventListener('click', drehen);

  // Casino geschlossen, bevor gedreht wurde: Chips kommen zurück.
  new MutationObserver(() => { if (dialog.hidden) leeren(); })
    .observe(dialog, { attributes: true, attributeFilter: ['hidden'] });

  zeigeWetten();
  return { auszahlung, KESSEL };
})();
