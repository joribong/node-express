/* 점으로 된 세계 지도. 투표 결과를 내 나라에서 시작해 세계로 퍼지며 칠합니다. */
WJ.map = ({ by, home, paint, move, tip, like }) => {
  // by: {KR: {a, b}}  각 나라의 표.  paint: 나라마다 색을 직접 정할 때 (code) => 색 이름.  like: a가 나와 같은 선택일 때. 그 비율만큼 나라를 또렷하게 칠합니다.
  const { w, h, c: LAND } = self.WORLD, box = WJ.el('div', 'map'), cv = WJ.el('canvas'), label = WJ.el('span', 'tip'); cv.setAttribute('aria-hidden', 'true'); label.hidden = true; box.append(cv, label);
  const at = i => { const r = Math.floor(i / w); return [i % w + (r % 2) / 2, r * 0.866]; };
  const noise = i => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
  const hub = LAND[home] ? at(LAND[home][Math.floor(LAND[home].length / 2)]) : [w * 0.5, h * 0.35], dots = [];
  for (const code in LAND) {
    const cells = LAND[code], v = by && by[code], n = v ? v.a + v.b : 0;
    // 나라 안의 점을 표 비율만큼 나눠 칠합니다. 점이 한두 개뿐인 나라는 더 많은 쪽 색이 됩니다.
    const reds = n ? Math.round(cells.length * v.a / n) : 0, order = [...cells].sort((x, y) => noise(x) - noise(y));
    order.forEach((i, k) => { const [x, y] = at(i); dots.push({ x, y, code, color: paint ? paint(code) : n ? (like || k < reds ? 'a' : 'b') : 'line', deep: like && n ? 0.22 + 0.78 * v.a / n : 1, wait: Math.hypot(x - hub[0], y - hub[1]) }); });
  }
  const far = Math.max(...dots.map(d => d.wait)), START = 250, SPREAD = 1100, POP = 320;
  let size = 0, began = 0, frame = 0, colors = {};
  const read = () => { ['line', 'a', 'b', 'ink', 'me', 'soft'].forEach(k => { cv.style.color = 'var(--' + k + ')'; colors[k] = getComputedStyle(cv).color; }); };
  function draw(now) {
    const g = cv.getContext('2d'), s = size / (w + 0.5), time = began ? now - began : Infinity; g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); g.clearRect(0, 0, size, size);
    const dot = (d, r, color) => { g.fillStyle = color; g.beginPath(); g.arc((d.x + 0.5) * s, (d.y + 0.5) * s, r * s, 0, 7); g.fill(); };
    let busy = false;
    dots.forEach(d => {
      if (d.code === home) return;
      const t = (time - START - d.wait / far * SPREAD) / POP; if (t < 1) busy = true;
      if (t <= 0 || d.color === 'line') return dot(d, 0.36, colors.line);
      g.globalAlpha = d.deep; dot(d, 0.42 * (t >= 1 ? 1 : 1 + 0.7 * Math.sin(t * Math.PI)), colors[d.color]); g.globalAlpha = 1;
    });
    // 내 나라는 진한 테두리로 눈에 띄게
    const mine = dots.filter(d => d.code === home); mine.forEach(d => dot(d, mine.length > 12 ? 0.62 : 1.45, colors.ink)); mine.forEach(d => dot(d, mine.length > 12 ? 0.4 : 0.95, colors[d.color === 'line' ? 'me' : d.color]));
    frame = busy ? requestAnimationFrame(draw) : 0;
  }
  const again = () => { if (!size) return; read(); cancelAnimationFrame(frame); draw(performance.now()); };
  const watch = new ResizeObserver(() => {
    const now = Math.floor(box.clientWidth); if (!now || now === size) return; size = now; const tall = Math.ceil(size / (w + 0.5) * ((h - 1) * 0.866 + 1));
    cv.width = size * devicePixelRatio; cv.height = tall * devicePixelRatio; cv.style.width = size + 'px'; cv.style.height = tall + 'px';
    if (move && !began && !WJ.calm) began = performance.now(); again();
  });
  watch.observe(box); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', again); addEventListener('beforeprint', again);
  // 손가락이나 마우스를 올리면 그 나라의 표를 보여 줍니다.
  const say = tip || (code => (by && by[code] ? WJ.land(code) + '  ' + (like ? WJ.share(by[code].a, by[code].b) + '%' : by[code].a + ' : ' + by[code].b) : ''));
  const point = e => {
    const r = cv.getBoundingClientRect(), s = size / (w + 0.5), x = (e.clientX - r.left) / s - 0.5, y = (e.clientY - r.top) / s - 0.5; let best = null, d0 = 2.2;
    dots.forEach(d => { const q = Math.hypot(d.x - x, d.y - y); if (q < d0) { d0 = q; best = d; } });
    const text = best ? say(best.code) : ''; label.hidden = !text; if (!text) return;
    label.textContent = text; label.style.left = Math.min(Math.max(0, (best.x + 0.5) * s - label.offsetWidth / 2), size - label.offsetWidth) + 'px'; label.style.top = Math.max(0, (best.y + 0.5) * s - label.offsetHeight - 10) + 'px';
  };
  cv.onpointermove = cv.onpointerdown = point; cv.onpointerleave = () => { label.hidden = true; };
  return box;
};
