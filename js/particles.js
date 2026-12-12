// =========================================================
// Lightweight DOM Particle Bursts (Hearts, Water, Confetti)
// =========================================================

function getLayer() {
  return document.getElementById('particle-layer');
}

export function emitHearts(x, y, count = 6) {
  const layer = getLayer();
  if (!layer) return;
  const cx = typeof x === 'number' ? x : window.innerWidth / 2;
  const cy = typeof y === 'number' ? y : 240;
  const icons = ['💗', '💖', '💕', '✨'];

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('span');
    el.className = 'particle-heart';
    el.textContent = icons[i % icons.length];
    el.style.left = `${cx + (Math.random() - 0.5) * 44}px`;
    el.style.top = `${cy + (Math.random() - 0.5) * 26}px`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 70}px`);
    el.style.setProperty('--rot', `${(Math.random() - 0.5) * 34}deg`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
}

export function emitWaterSplash(x, y, count = 10) {
  const layer = getLayer();
  if (!layer) return;
  const cx = typeof x === 'number' ? x : window.innerWidth / 2;
  const cy = typeof y === 'number' ? y : 280;
  const icons = ['💧', '💦', '🫧', '✨'];

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('span');
    el.className = 'particle-drop';
    el.textContent = icons[i % icons.length];
    el.style.left = `${cx}px`;
    el.style.top = `${cy}px`;
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const dist = 36 + Math.random() * 54;
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * dist - 22}px`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 920);
  }
}

export function emitConfetti(count = 26) {
  const layer = getLayer();
  if (!layer) return;
  const colors = ['#FF5CA1', '#26D7E8', '#FFD24C', '#9E6BFF', '#28C98D', '#FF9BC8'];
  const w = window.innerWidth || 390;

  for (let i = 0; i < count; i += 1) {
    const el = document.createElement('span');
    el.className = 'particle-confetti';
    el.style.backgroundColor = colors[i % colors.length];
    el.style.left = `${Math.random() * w}px`;
    el.style.top = `${-12 + Math.random() * 40}px`;
    el.style.setProperty('--dx', `${(Math.random() - 0.5) * 140}px`);
    el.style.setProperty('--dy', `${280 + Math.random() * 260}px`);
    el.style.setProperty('--rot', `${300 + Math.random() * 540}deg`);
    el.style.setProperty('--dur', `${1.0 + Math.random() * 0.7}s`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }
}
