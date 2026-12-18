(() => {
// DOM rendering for Tide & Ember: card faces, life bars, lanterns, the tide
// gauge, floating damage numbers and the spark particle layer.
const { ELEMENTS } = window.TECards;

const $ = (sel) => document.querySelector(sel);

function cardElement(card, opts = {}) {
  const el = document.createElement('div');
  el.className = `card ${card.element}${card.special ? ' special' : ''}`;
  el.dataset.cardId = card.id;
  const def = ELEMENTS[card.element];
  const pips = '🏮'.repeat(card.cost);
  el.innerHTML = `
    <div class="card-top"><span class="card-power">${card.power}</span>
      <span class="card-cost">${pips ? `<span class="cost-pip">${pips}</span>` : ''}</span></div>
    <div class="card-sigil">${def.sigil}</div>
    <div class="card-name">${card.name}</div>
    <div class="card-element">${def.label}${card.special ? ' ✦ GOLD' : ''}</div>
    <div class="card-text">${card.text}</div>`;
  if (opts.tag) {
    const tag = document.createElement('span');
    tag.className = `pick-tag${opts.tagKind === 'chain' ? ' chain' : ''}`;
    tag.textContent = opts.tag;
    el.appendChild(tag);
  }
  if (opts.forecast) {
    const strip = document.createElement('span');
    strip.className = 'forecast-strip';
    strip.textContent = opts.forecast;
    el.appendChild(strip);
  }
  if (opts.keyHint) {
    const hint = document.createElement('span');
    hint.className = 'key-hint';
    hint.textContent = opts.keyHint;
    el.appendChild(hint);
  }
  el.title = `${card.name} — ${def.label} ${card.power}, cost ${card.cost}. ${card.text}`;
  return el;
}

function cardBack(tilt, lift) {
  const el = document.createElement('div');
  el.className = 'card-back';
  el.style.setProperty('--tilt', `${tilt}deg`);
  el.style.setProperty('--lift', `${lift}px`);
  return el;
}

function renderFighter(prefix, fighter) {
  const pct = Math.max(0, Math.min(100, (fighter.life / 30) * 100));
  $(`#${prefix}-life-fill`).style.width = `${pct}%`;
  $(`#${prefix}-life-text`).textContent = `${Math.max(0, fighter.life)} / 30`;
  const shield = $(`#${prefix}-shield`);
  shield.classList.toggle('hidden', fighter.shield <= 0);
  shield.textContent = `⬢ shield ${fighter.shield}`;
  const lanterns = $(`#${prefix}-lanterns`);
  lanterns.innerHTML = Array.from({ length: 7 }, (_, i) =>
    `<span class="${i < fighter.lanterns ? '' : 'spent'}">🏮</span>`).join('');
  lanterns.title = `${fighter.lanterns} lanterns to spend`;
}

// momentum: -10 (table fully burning, Vex surging) .. +10 (flooded, you surge)
function renderGauge(momentum) {
  const clamped = Math.max(-10, Math.min(10, momentum));
  $('#gauge-marker').style.left = `${50 + clamped * 4.6}%`;
  const label = $('#tide-label');
  if (clamped >= 8) label.textContent = '🌊 FLOOD SURGE — YOUR NEXT WIN +3';
  else if (clamped <= -8) label.textContent = '🔥 BURN SURGE — VEX’S NEXT WIN +3';
  else if (clamped >= 3) label.textContent = 'THE TABLE TILTS TO YOU';
  else if (clamped <= -3) label.textContent = 'THE TABLE TILTS TO VEX';
  else label.textContent = 'THE TABLE IS LEVEL';
}

function showBanner(text, ms = 1400) {
  const banner = $('#banner');
  banner.textContent = text;
  banner.classList.remove('hidden', 'pop');
  void banner.offsetWidth; // restart the pop animation
  banner.classList.add('pop');
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => banner.classList.add('hidden'), ms);
}

function floater(text, x, y, kind = 'hurt') {
  const el = document.createElement('div');
  el.className = `floater ${kind}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  $('#floaters').appendChild(el);
  setTimeout(() => el.remove(), 1550);
}

function showSpeech(text, ms = 3400) {
  const speech = $('#speech');
  speech.textContent = `“${text}”`;
  speech.classList.remove('hidden');
  clearTimeout(showSpeech.timer);
  showSpeech.timer = setTimeout(() => speech.classList.add('hidden'), ms);
}

// --- spark particles on the overlay canvas ---
const sparks = [];
function burst(x, y, color, count = 42, speed = 5.2) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    sparks.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 1.6,
      life: 1, decay: 0.012 + Math.random() * 0.02,
      size: 2 + Math.random() * 4.5, color,
    });
  }
}

function startSparkLoop() {
  const canvas = $('#sparks');
  const ctx = canvas.getContext('2d');
  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.life -= p.decay;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const ELEMENT_COLORS = { ember: '#ff8a3d', tide: '#57c8ff', bloom: '#7ee787', stone: '#c9a7ff' };

window.TERender = { $, burst, cardBack, cardElement, floater, renderFighter, renderGauge, showBanner, showSpeech, startSparkLoop, ELEMENT_COLORS };

})();
