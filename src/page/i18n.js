// Two languages. English words in the code are the keys; "Lamp: Pink" is looked up in two parts.
// A body brings its own name (names in its index.js).
import { BODIES } from '../parts/bodies/index.js';

const PL = {
  ...Object.fromEntries(Object.values(BODIES).map((b) => [b.name, b.names.pl])),
  Shape: 'Kształt',
  Material: 'Materiał',
  Colour: 'Kolor',
  Eyes: 'Oczy',
  Critters: 'Stworki',
  Animals: 'Zwierzaki',
  Things: 'Rzeczy',
  Resting: 'Odpoczywa',
  Listening: 'Słucha',
  Thinking: 'Myśli',
  Laughing: 'Śmieje się',
  'Short fur': 'Krótkie futro',
  'Long fur': 'Długie futro',
  'Shaggy fur': 'Kudłate futro',
  Curls: 'Baranek',
  Knit: 'Dzianina',
  Corduroy: 'Sztruks',
  Balloon: 'Balon',
  Clay: 'Plastelina',
  Glass: 'Szkło',
  'Clear glass': 'Przezroczyste szkło',
  'Creature colour': 'Kolor stworka',
  Tomato: 'Pomidor',
  Apricot: 'Morela',
  Sun: 'Słońce',
  Grass: 'Trawa',
  Sea: 'Morze',
  Cobalt: 'Kobalt',
  Violet: 'Fiolet',
  Raspberry: 'Malina',
  Cream: 'Śmietana',
  Graphite: 'Grafit',
  Sky: 'Niebo',
  Cocoa: 'Kakao',
  Oval: 'Owalne',
  Beads: 'Koraliki',
  Buttons: 'Guziki',
  Sleepy: 'Senne',
  Wide: 'Zdziwione',
  'One eye': 'Jedno oko',
  'Eye colour': 'Kolor oczu',
  'matches the creature': 'dobrany do stworka',
  Onyx: 'Onyks',
  Amber: 'Bursztyn',
  Ruby: 'Rubin',
  Petrol: 'Morski',
  Emerald: 'Szmaragd',
  Pearl: 'Perła',
  Lamp: 'Lampka',
  'Lamp colour': 'Kolor lampki',
  'Warm white': 'Ciepła biel',
  Sunset: 'Zachód słońca',
  Pink: 'Róż',
  Blue: 'Błękit',
  Mint: 'Mięta',
  'Creature maker': 'Kreator stworka',
  'What to change': 'Co zmieniasz',
  'What it is doing': 'Co robi',
  'Roll a creature': 'Losuj stworka',
  Undo: 'Cofnij',
  'Close the drawer': 'Zwiń szufladę',
  'Download PNG': 'Pobierz PNG',
  'PNG saved': 'Zapisano PNG',
  'Kind of picture': 'Rodzaj obrazka',
  'With background': 'Z tłem',
  Transparent: 'Bez tła',
  'Load again': 'Wczytaj jeszcze raz',
  Privacy: 'Prywatność',
  'A plush creature. Drag a finger over it to stroke it.':
    'Pluszowy stworek. Przeciągnij po nim palcem, żeby go pogłaskać.',
  'This device took 3D graphics away from the page, so you see a picture instead of the live creature.':
    'Urządzenie odebrało tej stronie grafikę 3D, więc widzisz zdjęcie zamiast żywego stworka.',
  'This creature did not load. Check your connection and try again.':
    'Nie udało się wczytać tego stworka. Sprawdź internet i spróbuj jeszcze raz.',
  'This browser cannot draw the live creature, so you see a picture of it.':
    'Ta przeglądarka nie potrafi narysować żywego stworka, więc widzisz jego zdjęcie.',
  'Making the creature': 'Tworzę stworka',
  'The picture did not save. Try once more.': 'Nie udało się zapisać obrazka. Spróbuj jeszcze raz.',
  'Floofsy: make a plush creature': 'Floofsy: zrób pluszowego stworka',
  'Make a plush creature that moves. Pick a shape, a material, a colour and eyes, stroke it, and save a picture.':
    'Zrób pluszowego stworka, który się rusza. Wybierz kształt, materiał, kolor i oczy, pogłaszcz go i zapisz obrazek.',
};
const KEEP = 'floofsy-lang',
  kept = () => {
    try {
      return localStorage.getItem(KEEP);
    } catch {
      return null;
    }
  };
const first = () => {
  for (const l of [kept(), ...(navigator.languages || [navigator.language])]) {
    const k = (l || '').slice(0, 2).toLowerCase();
    if (k === 'pl' || k === 'en') return k;
  }
  return 'en';
};
let now = first();
const one = (s) => (now === 'pl' ? (PL[s] ?? s) : s);
export const tr = (s) => (s.includes(': ') && !PL[s] ? s.split(': ').map(one).join(': ') : one(s));
// what an element says: as its text, or as its spoken name and tooltip. It remembers the key, so a
// change of language can ask again
export function label(el, s, spoken) {
  if (spoken) {
    el.dataset.name = s;
    el.setAttribute('aria-label', tr(s));
    if (el.localName === 'button') el.title = tr(s);
  } else {
    el.dataset.say = s;
    el.textContent = tr(s);
  }
}
export function translate(root = document) {
  root.querySelectorAll('[data-say]').forEach((e) => label(e, e.dataset.say));
  root.querySelectorAll('[data-name]').forEach((e) => label(e, e.dataset.name, true));
}
function page() {
  document.documentElement.lang = now;
  document.title = tr('Floofsy: make a plush creature');
  document.querySelector('meta[name=description]').content = tr(
    'Make a plush creature that moves. Pick a shape, a material, a colour and eyes, stroke it, and save a picture.',
  );
  const b = document.querySelector('#lang'),
    p = document.querySelector('#priv');
  b.textContent = now === 'pl' ? 'English' : 'Polski';
  b.lang = now === 'pl' ? 'en' : 'pl';
  p.href = now === 'pl' ? '/prywatnosc.html' : '/privacy.html';
  translate();
}
export function languages(changed) {
  page();
  document.querySelector('#lang').onclick = () => {
    now = now === 'pl' ? 'en' : 'pl';
    try {
      localStorage.setItem(KEEP, now);
    } catch {}
    page();
    changed();
  };
}
