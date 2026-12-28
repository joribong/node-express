/* 내 성격 재판 화면. 고른 답은 이 화면 안에만 있습니다. 서버에는 유형 이름만 보내 인원을 세고, 기기에는 '이미 셌음' 표시만 남깁니다. */
{
  'use strict';
  const { el: tag, state, fill } = WJ, T = self.TRIAL, lang = T.WORDS[state.lang] ? state.lang : 'en', w = T.WORDS[lang], ALL = T.SCENES.length;
  document.documentElement.lang = lang; document.documentElement.dir = self.dirOf(lang);
  const main = WJ.$('trial'), touch = matchMedia('(pointer: coarse)').matches;
  const el = (t, c, ...kids) => { const n = tag(t, c); n.append(...kids); return n; };
  const btn = (c, text, fn) => WJ.btn(c, text, fn);
  const img = (k, alt = '') => { const i = tag('img'); i.src = '/trial/' + k + '.jpg'; i.alt = alt; return i; };
  const show = n => { main.replaceChildren(n); scrollTo(0, 0); const h = n.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
  let mine = [], pal = T.unpack(location.hash);
  addEventListener('hashchange', () => { pal = T.unpack(location.hash); mine = []; home(); });

  function home() {
    const wall = el('div', 'wall'); ['many2', 'plane2', 'nm1', 'bed1'].forEach(k => wall.append(el('div', '', img(k))));
    show(el('div', 'home', wall, el('div', 'lead', el('h1', '', w.name), el('p', '', pal ? w.called : w.lead), btn('go', w.start, () => { mine = []; play(); }), btn('link', w.all, types), el('small', '', w.fun))));
  }

  function play() {
    const i = mine.length, scene = T.SCENES[i], [ask, ...says] = w.scenes[i], p = el('div', 'play'), dots = el('div', 'dots'), foot = el('div', 'foot', el('p', 'hint', w.hint));
    T.SCENES.forEach((_, j) => dots.append(tag('i', j <= i ? 'on' : ''))); dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', (i + 1) + ' / ' + ALL); foot.setAttribute('aria-live', 'polite');
    const picks = [0, 1].map(k => {
      const b = btn('pick' + (k ? ' b' : ''), undefined, () => {
        if (p.classList.contains('picked')) return;
        p.classList.add('picked'); b.classList.add('my'); WJ.burst(b); if (navigator.vibrate) navigator.vibrate(12);
        const last = i === ALL - 1, go = btn('next', undefined, () => { mine = [...mine, k]; last ? verdict() : play(); });
        go.append(el('span', '', says[k][1]), el('span', 'big', last ? w.hear : w.next)); foot.replaceChildren(go); go.focus({ preventScroll: true });
      });
      b.append(img(scene[k][1]), el('span', 'n', says[k][0])); return b;
    });
    const back = btn('', w.prev, () => { if (!i) return home(); mine = mine.slice(0, -1); play(); });
    p.append(el('div', 'top', back, el('b', '', w.name), dots), picks[0], el('h1', 'ask', ask), picks[1], foot); show(p);
    if (i < ALL - 1) T.SCENES[i + 1].forEach(x => { new Image().src = '/trial/' + x[1] + '.jpg'; });
  }

  const face = k => { const [name, crime] = w.types_[k]; return [el('div', 'face', img(T.TYPES[k]), el('span', 'stamp', w.guilty)), el('div', 'name', el('p', '', w.you), el('h1', '', name), el('p', 'c', fill(w.crime, { x: crime })))]; };
  const pen = k => el('div', 'pen', el('h2', '', w.pen), el('p', '', w.types_[k][3]));
  function bars(a) {
    const box = el('div', 'bars');
    T.votes(a).forEach((n, i) => { const v = el('div', 'v'); [0, 1, 2].forEach(j => v.append(tag('i', j < n ? '' : 'r'))); box.append(el('div', 'bar', el('span', n > 1 ? '' : 'lose', w.axes[i][0] + ' ' + n), v, el('span', n > 1 ? 'lose' : '', w.axes[i][1] + ' ' + (3 - n)))); });
    return box;
  }
  const url = () => location.origin + '/trial?l=' + lang + '&from=friend#v=' + T.pack(mine);
  async function send(say) {
    WJ.note('share');
    if (touch && navigator.share) { try { await navigator.share({ text: w.invite, url: url() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url()); say.textContent = w.copied; } catch { prompt(w.send, url()); }
  }
  const sender = cls => { const say = el('p', 'say'); say.setAttribute('role', 'status'); return [btn(cls, w.send, () => send(say)), say]; };
  const link = (cls, text, href) => { const a = el('a', cls, text); a.href = href; return a; };

  // 한 기기에서 첫 판결만 셉니다. 항소하거나 다시 봐도 인원이 늘지 않습니다.
  let counts = null, sent = false;
  async function count(k) {
    if (sent || WJ.get('tried')) return WJ.api('/trial');
    sent = true;
    try { const r = await WJ.api('/trial', { body: { type: k } }); WJ.set('tried', 1); return r; } catch (e) { sent = false; throw e; }
  }
  function world(k, box) {
    count(k).then(r => {
      counts = r; const all = T.share(r.world, k), home = T.share(r.home, k), here = WJ.country();
      box.append(el('h2', '', w.world)); if (all.p === null) return box.append(el('p', '', fill(w.wait, { n: WJ.num(all.n), m: T.ENOUGH })));
      const list = el('div', 'shares'), top = Math.max(...Object.values(r.world));
      Object.entries(r.world).sort((a, b) => b[1] - a[1]).forEach(([x, n]) => { const bar = tag('i'); bar.style.width = n / top * 100 + '%'; list.append(el('div', x === k ? 'mine' : '', el('span', '', w.types_[x][0]), el('b', '', T.share(r.world, x).p + '%'), el('span', 'track', bar))); });
      box.append(el('p', 'big giant', fill(w.worldP, { p: all.p })), list, el('p', 'fine', fill(w.worldN, { n: WJ.num(all.n) }) + (home.p !== null && here !== 'ZZ' ? ' ' + fill(w.homeP, { c: WJ.land(here), p: home.p }) : '')));
    }).catch(() => box.remove()); // 비율을 못 받아도 판결은 그대로 봅니다.
  }

  function verdict() {
    WJ.note('verdict');
    const k = T.typeOf(mine), ev = el('div', 'ev');
    T.proof(mine).forEach(i => ev.append(el('div', '', img(T.SCENES[i][mine[i]][1]), el('p', '', w.scenes[i][mine[i] + 1][2]))));
    const act = el('section', 'act'); if (pal) act.append(btn('go', w.versus, duo));
    act.append(...sender(pal ? 'sub' : 'go'), btn('sub', w.card, () => card(k)), btn('sub', w.again, () => { mine = []; play(); }), btn('link', w.all, types), link('link', w.vote, '/'));
    const share = el('section', ''); share.setAttribute('aria-live', 'polite'); world(k, share);
    show(el('div', '', ...face(k), el('div', 'body', el('p', '', w.types_[k][2]), share, el('section', '', el('h2', '', w.proof), ev), el('section', '', el('h2', '', w.count), bars(mine)), pen(k), act, el('p', 'fine', w.fun))));
  }

  function duo() {
    const a = T.typeOf(mine), b = T.typeOf(pal), same = [...a].filter((x, i) => x === b[i]).length, hit = mine.filter((x, i) => x === pal[i]).length, why = el('section', ''), parted = el('section', '', el('h2', '', w.split));
    w.pairs.forEach((p, i) => { const first = a[i] === T.AXES[i][0]; why.append(el('p', '', p[a[i] === b[i] ? (first ? 0 : 1) : first ? 2 : 3])); });
    mine.forEach((x, i) => { if (x !== pal[i]) parted.append(el('div', 'split', ...[img(T.SCENES[i][x][1], w.scenes[i][x + 1][0]), el('span', '', w.scenes[i][0]), img(T.SCENES[i][pal[i]][1], w.scenes[i][pal[i] + 1][0])])); });
    const body = el('div', 'body', why); if (hit < ALL) body.append(parted);
    body.append(el('section', 'act', ...sender('go'), btn('sub', w.back, verdict), link('link', w.vote, '/')), el('p', 'fine', w.fun));
    show(el('div', '', el('div', 'duo', ...[[w.me, a], [w.pal, b]].map(([who, k]) => el('div', '', img(T.TYPES[k]), el('p', '', who, el('span', 'big', w.types_[k][0]))))), el('div', 'name', el('h1', '', w.bond[same]), el('p', 'c', fill(w.hit, { n: hit }))), body));
  }

  function types() {
    const done = mine.length === ALL, list = el('div', 'types'), by = el('p', 'fine', w.photos), seen = new Set();
    Object.entries(T.TYPES).forEach(([k, photo]) => { const b = btn('', undefined, () => peek(k)); b.append(img(photo), el('h3', '', w.types_[k][0]), el('p', '', w.types_[k][1])); list.append(b); });
    Object.values(T.PHOTOS).forEach(([name, page]) => { if (seen.has(name)) return; if (seen.size) by.append(', '); seen.add(name); const a = link('', name, page); a.target = '_blank'; a.rel = 'noopener'; by.append(a); }); by.append(' / Unsplash');
    show(el('div', 'body', el('section', '', el('h1', '', w.types), el('p', '', w.how)), list, el('section', 'act', btn('go', done ? w.back : w.home, done ? verdict : home)), by));
  }
  const peek = k => show(el('div', '', ...face(k), el('div', 'body', el('p', '', w.types_[k][2]), pen(k), el('section', 'act', btn('go', w.types, types)))));

  // 공유 카드. 투표 결과 카드와 같은 크기와 색이고, 어두운 화면에서도 밝은 색으로 이 기기에서 그립니다.
  async function draw(k) {
    const [name, crime] = w.types_[k], W = 1080, H = 1350, cv = tag('canvas'), g = cv.getContext('2d'), font = getComputedStyle(document.documentElement).getPropertyValue('--display'), weight = getComputedStyle(document.documentElement).getPropertyValue('--heavy').trim();
    const C = { bg: '#ffe1d9', ink: '#3a1220', soft: '#7a4350', a: '#c81e55', b: '#eba834', me: '#ffc94d', on: '#3a1220' }, round = (x, y, bw, h, r) => { g.beginPath(); g.roundRect(x, y, bw, h, r); }, pill = (x, y, bw, h, r, c) => { round(x, y, bw, h, r); g.fillStyle = c; g.fill(); };
    const big = s => `${weight} ${s}px ${font}`, plain = s => `700 ${s}px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    const box = (x, y, bw, h, c) => { g.fillStyle = c; g.fillRect(x, y, bw, h); }, put = (s, x, y, f, c, al = 'center') => { g.font = f; g.fillStyle = c; g.textAlign = al; g.fillText(s, x, y); };
    const fit = (s, max, n, f) => { do g.font = f(n); while (g.measureText(s).width > max && --n > 20); return f(n); };
    cv.width = W; cv.height = H; g.direction = document.documentElement.dir; const im = img(T.TYPES[k]), line = fill(w.crime, { x: crime }), site = `${self.WORDS[lang].name}   ${location.host}   ${w.short}`;
    await Promise.all([im.decode(), document.fonts.load(big(60), name + w.name + w.guilty + w.dare).catch(() => {})]);
    box(0, 0, W, H, C.bg); put(w.name, W / 2, 84, fit(w.name, W - 100, 54, big), C.ink);
    const wide = 900, tall = 540, cut = im.naturalHeight * Math.min(1, (im.naturalWidth * tall / wide) / im.naturalHeight), cw = cut * wide / tall;
    g.save(); g.translate(W / 2, 394); g.rotate(-0.025); pill(-wide / 2 - 14, -tall / 2 - 14, wide + 28, tall + 28, 58, '#fff'); round(-wide / 2, -tall / 2, wide, tall, 46); g.clip(); g.drawImage(im, (im.naturalWidth - cw) / 2, (im.naturalHeight - cut) / 2, cw, cut, -wide / 2, -tall / 2, wide, tall); g.restore();
    const st = fit(w.guilty, 260, 64, big), sw = g.measureText(w.guilty).width + 70; g.save(); g.translate(W - sw / 2 - 70, 180); g.rotate(0.1); pill(-sw / 2, -52, sw, 104, 52, C.me); put(w.guilty, 0, 22, st, C.on); g.restore();
    const all = counts && T.share(counts.world, k); if (all && all.p !== null) { const s = fill(w.worldP, { p: all.p }), f = fit(s, 640, 64, big), sw = g.measureText(s).width + 72; pill(60, 590, sw, 104, 52, C.me); put(s, 60 + sw / 2, 664, f, C.on); }
    put(name, W / 2, 812, fit(name, W - 100, 92, big), C.a); put(line, W / 2, 884, fit(line, W - 100, 42, plain), C.ink);
    pill(40, 920, W - 80, 246, 44, '#fff');
    T.votes(mine).forEach((n, i) => { const y = 944 + i * 70, [l, r] = w.axes[i]; put(l + ' ' + n, 72, y + 40, fit(l + ' ' + n, 210, 36, plain), n > 1 ? C.ink : C.soft, 'left'); put(r + ' ' + (3 - n), W - 72, y + 40, fit(r + ' ' + (3 - n), 210, 36, plain), n > 1 ? C.soft : C.ink, 'right'); for (let j = 0; j < 3; j++) pill(300 + j * 163, y, 154, 50, 16, j < n ? C.a : C.b); });
    put(w.dare, W / 2, 1254, fit(w.dare, W - 100, 54, big), C.a); put(site, W / 2, 1312, fit(site, W - 80, 32, plain), C.ink);
    const blob = await new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('card'))), 'image/jpeg', 0.92));
    return { url: cv.toDataURL('image/jpeg', 0.92), file: new File([blob], 'my-trial.jpg', { type: 'image/jpeg' }) };
  }
  async function card(k) {
    WJ.note('share');
    const d = el('dialog', ''), pics = el('div', 'pics'), box = el('div', ''), say = el('p', 'say'); say.setAttribute('role', 'status'); d.setAttribute('aria-label', w.card);
    d.append(box, pics, say, btn('link', w.shut, () => d.close())); d.onclick = e => { if (e.target === d) d.close(); }; d.onclose = () => d.remove(); document.body.append(d); d.showModal();
    try {
      const { url: src, file } = await draw(k), im = tag('img'); im.src = src; im.alt = w.types_[k][0]; box.append(im);
      const save = () => { const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); };
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) pics.append(btn('sub', w.give, () => navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') save(); })));
      pics.append(btn('sub', w.save, save));
    } catch (e) { say.textContent = WJ.oops(e); }
  }
  WJ.note('in'); WJ.note('trial'); home();
}
