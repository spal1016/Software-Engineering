'use strict';

// "Skins & Shop": Figuren, Kartendesigns und Avatar-Rahmen auswählen oder mit Coins kaufen.
// Daten und Kauflogik stecken in profil.js, hier ist nur die Oberfläche.
window.Shop = (() => {
  const $ = selector => document.querySelector(selector);
  const grid = $('#shop-grid');
  const msg = $('#shop-msg');
  const tabs = [...document.querySelectorAll('#dlg-shop .tab')];
  const stage = $('.game');
  const HINWEIS = msg.textContent;
  let tab = 'figur';

  // Coin-Anzeigen (Menü-Ecke und Shop) und den gewählten Rahmen aktuell halten.
  Profil.beiAenderung(() => {
    document.querySelectorAll('.coin-zahl').forEach(el => { el.textContent = Profil.coins; });
    stage.dataset.rahmen = Profil.rahmenId;
  });

  function musterKarten(skin) {
    const box = document.createElement('div');
    box.className = 'muster';
    box.dataset.karten = skin;
    box.innerHTML =
      '<div class="card rot"><span class="rank">A</span>' + suit('herz') + '</div>' +
      '<div class="card schwarz"><span class="rank">K</span>' + suit('pik') + '</div>';
    return box;
  }

  // Der eigene Figurenkopf im jeweiligen Rahmen.
  function rahmenVorschau(rahmen) {
    const box = document.createElement('div');
    box.className = 'rahmen-vorschau';
    box.dataset.rahmen = rahmen;
    const img = document.createElement('img');
    img.className = 'ava';
    img.src = 'figuren/' + Profil.figurId + '-kopf.webp';
    img.alt = '';
    box.append(img);
    return box;
  }

  // Dieselben Pixel-Symbole wie am Tisch (kleine Kopie, damit der Shop eigenständig bleibt).
  function suit(farbe) {
    const bits = {
      herz: ['01110001110', '11111011111', '11111111111', '11111111111', '11111111111',
             '01111111110', '00111111100', '00011111000', '00001110000', '00000100000'],
      pik: ['00000100000', '00001110000', '00011111000', '00111111100', '01111111110',
            '11111111111', '11111111111', '11111111111', '01110101110', '00000100000', '00011111000']
    }[farbe];
    let d = '';
    bits.forEach((row, y) => {
      for (const m of row.matchAll(/1+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}Z`;
    });
    return `<svg class="suit" viewBox="0 ${(bits.length - 11) / 2} 11 11" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  function render() {
    const art = tab;
    const gewaehlt = Profil.gewaehlt(art);
    grid.classList.toggle('karten', art === 'karten');
    grid.classList.toggle('rahmen', art === 'rahmen');
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === art)));

    grid.replaceChildren(...Profil.katalog(art).map(eintrag => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'item';
      item.dataset.id = eintrag.id;
      const besitz = Profil.besitzt(art, eintrag.id);
      const istGewaehlt = eintrag.id === gewaehlt;
      item.classList.toggle('gewaehlt', istGewaehlt);
      item.classList.toggle('gesperrt', !besitz);
      item.classList.toggle('teuer', !besitz && Profil.coins < eintrag.preis);

      if (art === 'figur') {
        const img = document.createElement('img');
        img.className = 'bild';
        img.src = 'figuren/' + eintrag.id + '.webp';
        img.alt = '';
        img.loading = 'lazy';
        item.append(img);
      } else if (art === 'karten') {
        item.append(musterKarten(eintrag.id));
      } else {
        item.append(rahmenVorschau(eintrag.id));
      }

      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = eintrag.name;
      const preis = document.createElement('span');
      preis.className = 'preis';
      if (istGewaehlt) preis.textContent = '✓ Ausgewählt';
      else if (besitz) preis.textContent = 'Auswählen';
      else preis.innerHTML = `<i class="coin"></i>${eintrag.preis}`;
      item.append(name, preis);

      if (!besitz) {
        const schloss = document.createElement('span');
        schloss.className = 'schloss';
        schloss.textContent = '🔒';
        schloss.setAttribute('aria-hidden', 'true');
        item.append(schloss);
      }
      item.setAttribute('aria-label', eintrag.name + (istGewaehlt ? ', ausgewählt' : besitz ? '' : ', kostet ' + eintrag.preis + ' Coins'));
      return item;
    }));
  }

  function klick(id) {
    const art = tab;
    const eintrag = Profil.katalog(art).find(e => e.id === id);
    msg.classList.remove('warn');

    if (Profil.besitzt(art, id)) {
      Profil.waehlen(art, id);
      msg.textContent = eintrag.name + ' ist jetzt ausgewählt.';
      tone(587, 0.07);
    } else {
      const fehler = Profil.kaufen(art, id);
      if (fehler) {
        msg.textContent = fehler + ' Spiel ein paar Runden, um Coins zu verdienen.';
        msg.classList.add('warn');
        tone(170, 0.12);
      } else {
        msg.textContent = 'Gekauft: ' + eintrag.name + '! Viel Spaß damit.';
        [659, 784, 988].forEach((f, i) => setTimeout(() => tone(f, 0.1), i * 80));
      }
    }
    render();
    grid.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
  }

  grid.addEventListener('click', event => {
    const item = event.target.closest('.item');
    if (item) klick(item.dataset.id);
  });

  tabs.forEach(t => t.addEventListener('click', () => {
    tab = t.dataset.tab;
    msg.textContent = HINWEIS;
    msg.classList.remove('warn');
    tone(494, 0.05);
    render();
  }));

  function oeffnen(start = 'figur') {
    tab = start;
    msg.textContent = HINWEIS;
    msg.classList.remove('warn');
    render();
    Spiel.oeffneDialog('#dlg-shop');
  }

  return { oeffnen };
})();
