(() => {
// Card definitions for Tide & Ember: four elements, one beats-cycle, gold specials.
// Ember burns Bloom, Bloom drinks Tide, Tide douses Ember; Stone only shields.

const ELEMENTS = {
  ember: { label: 'EMBER', sigil: '▲', beats: 'bloom', verb: 'burns' },
  tide: { label: 'TIDE', sigil: '◆', beats: 'ember', verb: 'douses' },
  bloom: { label: 'BLOOM', sigil: '❧', beats: 'tide', verb: 'drinks' },
  stone: { label: 'STONE', sigil: '⬢', beats: null, verb: 'walls off' },
};

const NAMES = {
  ember: ['Cinder Imp', 'Coal Sprite', 'Spark Hound', 'Ember Witch', 'Ash Phoenix', 'Magma Golem', 'Solar Wyrm', 'Heart of the Kiln'],
  tide: ['Puddle Sprite', 'Reef Singer', 'Wave Rider', 'Storm Eel', 'Moon Jelly', 'Tidal Leviathan', 'Abyssal Kraken', 'Heart of the Deep'],
  bloom: ['Seedling', 'Thorn Sprite', 'Moss Bear', 'Petal Dancer', 'Vine Hydra', 'Elder Treant', 'Worldroot Titan', 'Heart of the Grove'],
  stone: ['Pebble Guard', 'Granite Ram', 'Bastion Turtle', 'Obsidian Knight', 'Mountain Sentinel', 'Crystal Colossus', 'Heart of the Peak'],
};

// Gold specials: rare, named, and printed with their rule on the card face.
const SPECIALS = [
  { name: 'Mirror Lantern', element: 'stone', power: 1, cost: 2, special: 'mirror', text: 'Copies her power, then +2.' },
  { name: 'Tempest', element: 'tide', power: 5, cost: 3, special: 'steal', text: 'Steal 3 life when played.' },
  { name: 'Second Dawn', element: 'bloom', power: 4, cost: 2, special: 'heal', text: 'Heal 5 when played.' },
  { name: 'Shatterpoint', element: 'ember', power: 6, cost: 3, special: 'shatter', text: 'Ignores shield. +3 damage.' },
];

let nextId = 1;

function makeCard(element, power, name, extra = {}) {
  return {
    id: nextId++,
    element,
    power,
    name,
    cost: extra.cost ?? Math.max(0, Math.round((power - 2) / 2)),
    special: extra.special ?? null,
    text: extra.text ?? defaultText(element),
  };
}

function defaultText(element) {
  if (element === 'stone') return 'Gain shield equal to power.';
  const beats = ELEMENTS[element].beats;
  return `+4 power vs ${ELEMENTS[beats].label}. Chain for ×2, ×3.`;
}

// A 39-card deck: every element at several strengths, plus the four gold specials.
function buildDeck(rng) {
  const deck = [];
  for (const element of Object.keys(NAMES)) {
    NAMES[element].forEach((name, i) => {
      const power = 2 + i; // 2..9 (stone tops out at 8)
      deck.push(makeCard(element, power, name));
      if (power >= 4 && power <= 6) deck.push(makeCard(element, power, name)); // mid cards twice
    });
  }
  for (const s of SPECIALS) deck.push(makeCard(s.element, s.power, s.name, s));
  return shuffle(deck, rng);
}

function shuffle(cards, rng) {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Deterministic RNG so screenshot states and tests can pin a shuffle.
function seededRng(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Effective power of `card` against `foeCard`, before chain and surge bonuses.
function effectivePower(card, foeCard) {
  let power = card.power;
  if (card.special === 'mirror') power = foeCard.power + 2;
  if (ELEMENTS[card.element].beats === foeCard.element) power += 4;
  return power;
}

function counters(element) {
  // Which element beats the given one (null for stone).
  for (const [key, def] of Object.entries(ELEMENTS)) if (def.beats === element) return key;
  return null;
}

window.TECards = { ELEMENTS, makeCard, buildDeck, shuffle, seededRng, effectivePower, counters };

})();
