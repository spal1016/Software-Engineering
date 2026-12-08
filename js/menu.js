'use strict';

// Die Buchstaben sind kleine Pixelraster. Eine 1 entspricht einem gefüllten Pixel.
// Wir brauchen nur die Zeichen der drei Labels. Eigene Texte mit anderen Zeichen
// werden automatisch in der Monospace-Schrift des Browsers angezeigt.
const glyphs = {
  "T": "11111111 11011011 10011001 00011000 00011000 00011000 00011000 00011000 00111100",
  "S": "0111110 1100011 1100000 1110000 0111110 0000111 0000011 1100011 0111110",
  "i": "11 00 11 11 11 11 11 11 11",
  "s": "011110 110011 111000 011110 000111 110011 011110",
  "c": "011110 110011 110000 110000 110000 110011 011110",
  "h": "1100000 1100000 1100000 1111110 1100011 1100011 1100011 1100011 1100011 1100011",
  "e": "011110 110011 110011 111111 110000 110001 011110",
  "r": "110110 111011 110000 110000 110000 110000 110000",
  "ö": "010010 000000 011110 110011 110011 110011 110011 110011 011110",
  "f": "00111 01100 01100 11111 01100 01100 01100 01100 01100 01100",
  "n": "111110 110011 110011 110011 110011 110011 110011",
  "b": "110000 110000 110000 111110 110011 110011 110011 110011 110011 111110",
  "t": "01100 01100 11111 01100 01100 01100 01100 01101 00110",
  "p": "111110 110011 110011 110011 110011 110011 111110 110000 110000 110000",
  "l": "1110 0110 0110 0110 0110 0110 0110 0110 0110 0111",
  "g": "011111 110011 110011 110011 110011 110011 011111 000011 110011 011110",
  "k": "110000 110000 110000 110011 110110 111100 111100 110110 110011 110011",
  "o": "011110 110011 110011 110011 110011 110011 011110",
  "&": "0111000 1101100 1101100 0111000 0111011 1101110 1100110 1101111 0111011",
  " ": "000"
};

const menu = Array.from(document.querySelectorAll('.option'));
const sound = document.querySelector('#sound');
const full = document.querySelector('#full');
const stage = document.querySelector('.game');
let current = 0;
let soundEnabled = true;
let audio;

// Tastatursteuerung des Menüs nur, wenn das Menü sichtbar und kein Dialog offen ist.
function menuAktiv() {
  return stage.dataset.screen === 'menu' && !document.querySelector('.dialog:not([hidden])');
}

// Nutzt SVG für scharfe Konturen. Das Menü braucht deshalb keine externe Schrift.
function createSvg(tag, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  return element;
}

function makeLayer(className) {
  return createSvg('svg', {
    class: className,
    'aria-hidden': 'true',
    viewBox: '0 0 134 30',
    preserveAspectRatio: 'none',
    fill: 'currentColor'
  });
}

function makeLabel(label) {
  if ([...label].some(letter => !(letter in glyphs))) {
    const text = createSvg('text', {
      x: 67, y: 18, 'text-anchor': 'middle',
      'font-size': Math.min(10, 151 / label.length), 'font-weight': 'bold'
    });
    text.textContent = label;
    return text;
  }

  // Horizontale Pixelgruppen zusammenfassen und an der Grundlinie ausrichten.
  let x = 0;
  let path = '';
  for (const letter of label) {
    const rows = glyphs[letter].split(' ');
    const baseline = 'pg'.includes(letter) ? 13 : 10;
    rows.forEach((row, line) => {
      const y = baseline - rows.length + line;
      for (const match of row.matchAll(/1+/g)) {
        const width = match[0].length;
        path += 'M' + (x + match.index) + ' ' + y + 'h' + width + 'v1h-' + width + 'Z';
      }
    });
    x += rows[0].length + 1;
  }

  const width = x - 1;
  const scale = Math.min(0.99, 98 / width);
  const offset = (134 - width * scale) / 2;
  const top = label.includes('g') ? 9.45 : 9.65;
  return createSvg('path', {
    transform: 'translate(' + offset + ' ' + top + ') scale(' + scale + ' 1.04)',
    d: path
  });
}

function drawButton(button) {
  const frame = makeLayer('frame face');
  frame.append(createSvg('use', { href: '#panel' }));

  const words = makeLayer('words');
  const label = button.querySelector('.sr').textContent;
  words.append(makeLabel(label));

  // Die beiden Karos erscheinen beim aktuell ausgewählten Menüpunkt.
  const diamonds = createSvg('g', { class: 'suit' });
  const d = 'M11 10h1v2h1v1h1v1h1v2h-1v1h-1v1h-1v2h-1v-2h-1v-1H9v-1H8v-2h1v-1h1v-1h1Z';
  diamonds.append(createSvg('path', { d }));
  diamonds.append(createSvg('path', { d, transform: 'translate(134 0) scale(-1 1)' }));
  words.append(diamonds);
  button.append(frame, words);
}

// Kurze, lokal erzeugte Töne. Audio startet erst nach einer Nutzeraktion.
// spiel.js nutzt dieselbe Funktion für die Spieltöne.
function tone(frequency, duration = 0.07) {
  if (!soundEnabled || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const time = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();

    oscillator.type = 'triangle';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.exponentialRampToValueAtTime(0.09, time + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.01);
  } catch {
    // Bei gesperrtem Audio bleibt das Spiel bedienbar.
  }
}

// Am Ende der Liste geht es beim nächsten Tastendruck wieder von vorn los.
function select(index, keyboard = false) {
  const previous = current;
  current = (index + menu.length) % menu.length;
  menu.forEach((button, i) => {
    button.classList.toggle('selected', i === current);
    button.tabIndex = i === current ? 0 : -1;
  });
  if (keyboard) menu[current].focus({ preventScroll: true });
  if (previous !== current && (keyboard || audio)) {
    tone([440, 392, 349, 330][current] ?? 440);
  }
}

function activate(button, index) {
  select(index);
  button.classList.add('pushed');
  clearTimeout(button.release);
  button.release = setTimeout(() => button.classList.remove('pushed'), 140);
  tone(523.25, 0.11);
  setTimeout(() => tone(659.25, 0.14), 76);

  // Öffnet je nach Menüpunkt den passenden Dialog (siehe spiel.js).
  setTimeout(() => window.Spiel?.menuepunkt(button.dataset.action), 120);
}

menu.forEach((button, index) => {
  drawButton(button);
  button.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'touch' && menuAktiv()) select(index);
  });
  button.addEventListener('focus', () => select(index));
  button.addEventListener('click', () => activate(button, index));
});

document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  if (!menuAktiv()) return;
  const { key } = event;
  const target = {
    ArrowDown: current + 1,
    ArrowUp: current - 1,
    Home: 0,
    End: menu.length - 1
  };
  if (Object.hasOwn(target, key)) {
    event.preventDefault();
    select(target[key], true);
  } else if (key === 'Enter' && document.activeElement === document.body) {
    event.preventDefault();
    menu[current].click();
  } else if (key === 'Enter' && menu.includes(document.activeElement)
             && document.activeElement !== menu[current]) {
    event.preventDefault();
    menu[current].click();
  }
});

sound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  sound.setAttribute('aria-pressed', String(soundEnabled));
  if (soundEnabled) tone(659, 0.14);
});

full.hidden = !document.fullscreenEnabled;
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    full.hidden = true;
  }
});

document.addEventListener('fullscreenchange', () => {
  full.setAttribute('aria-pressed', String(Boolean(document.fullscreenElement)));
});

// Die Regentropfen werden nur einmal angelegt. Die Bewegung übernimmt CSS.
const rain = document.querySelector('.window');
for (let i = 0; i < 24; i++) {
  const drop = document.createElement('i');
  drop.style.left = ((i * 37) % 108 + 7) + '%';
  drop.style.animationDelay = -((i * 71) % 200) / 100 + 's';
  drop.style.animationDuration = (0.95 + (i * 13 % 15) / 16) + 's';
  rain.append(drop);
}
