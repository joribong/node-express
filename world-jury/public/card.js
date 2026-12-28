/* 결과 카드: 투표한 뒤 친구에게 보내거나 SNS에 올리는 그림. 이 기기에서 바로 그리고, 서버로 보내지 않습니다. */
(function (root) {
  'use strict';
  // 표가 적으면 비율이 크게 흔들립니다. 전체 10표부터 비율을, 우리나라와 다른 나라가 각각 10표부터 비교를 보여 줍니다.
  const ENOUGH = 10;
  // list: [{c, a, b}]. 우리나라 표가 양쪽에 겹쳐 들어가지 않게, 우리나라를 뺀 나머지와 비교합니다.
  function compare(list, home) {
    const sum = xs => xs.reduce((s, x) => ({ a: s.a + x.a, b: s.b + x.b }), { a: 0, b: 0 }), n = x => x.a + x.b;
    const all = sum(list), mine = sum(list.filter(x => x.c === home)), rest = sum(list.filter(x => x.c !== home));
    if (n(all) < ENOUGH) return { show: 'none', all };
    if (home === 'ZZ' || n(mine) < ENOUGH || n(rest) < ENOUGH) return { show: 'all', all };
    // 55 대 45보다 팽팽하면 어느 쪽을 골랐다고 말하지 않습니다.
    const lead = x => (Math.abs(x.a - x.b) * 10 < n(x) ? 0 : Math.sign(x.a - x.b)), l = lead(mine), r = lead(rest);
    return { show: 'both', all, mine, rest, same: l && r ? l === r : null };
  }
  if (typeof module === 'object' && module.exports) { module.exports = { compare, ENOUGH }; return; }

  const { el, btn, t, land, num, share, state } = WJ;
  const W = 1080, H = 1350, PAD = 56, BG = '#ffe1d9', INK = '#3a1220', SOFT = '#7a4350', A = '#c81e55', B = '#eba834', OTHER = '#8b5a66', ME = '#ffc94d', HEART = new Path2D('M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z');
  const picture = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(Object.assign(new Error('net'), { code: 'net' })); im.src = src; });
  const drawing = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" '));

  // q: {title, sides: [왼쪽, 오른쪽] 그림, credits: 사진마다 찍은 사람, mine: 내가 고른 자리나 null, list: 화면 순서로 맞춘 나라별 표, home}
  async function draw(q) {
    const cv = el('canvas'), g = cv.getContext('2d'), look = compare(q.list, q.home); cv.width = W; cv.height = H;
    const probe = el('h1'); probe.hidden = true; document.body.append(probe); const { fontFamily, fontWeight } = getComputedStyle(probe); probe.remove();
    const big = s => fontWeight + ' ' + s + 'px ' + fontFamily, plain = s => '700 ' + s + 'px system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
    const rtl = document.documentElement.dir === 'rtl', name = look.show === 'both' && land(q.home);
    const verdict = look.show === 'both' && look.same !== null ? t(look.same ? 'alike' : 'differ', { c: name }) : '';
    // 글꼴은 쓰는 글자만 나눠 내려받으므로, 그리기 전에 이 카드의 글자를 모두 준비시킵니다.
    const [left, right] = await Promise.all([...q.sides.map(picture), document.fonts.load(big(60), q.title + verdict + t('cardMine') + t('dare') + t('name') + '?%0123456789').catch(() => {})]);

    const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const start = rtl ? W - PAD : PAD, end = rtl ? PAD : W - PAD;
    const put = (s, x, y, font, c, align = 'start', dir = rtl ? 'rtl' : 'ltr') => { g.font = font; g.fillStyle = c; g.direction = dir; g.textAlign = align; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); };
    const fit = (s, max, size, font) => { do { g.font = font(size); } while (g.measureText(s).width > max && --size > 14); return size; };
    // 줄바꿈: 띄어쓰기가 없는 중국어와 일본어는 낱말 단위로 나눕니다.
    const parts = s => {
      if (!/^(zh|ja)/.test(state.lang) || !Intl.Segmenter) return s.split(/(?<= )/);
      return [...new Intl.Segmenter(state.lang, { granularity: 'word' }).segment(s)].reduce((o, x) => { if (x.isWordLike || !o.length) o.push(x.segment); else o[o.length - 1] += x.segment; return o; }, []);
    };
    const wrap = (s, max) => parts(s).reduce((o, p) => { const last = o[o.length - 1]; if (o.length && g.measureText((last + p).trim()).width <= max) o[o.length - 1] += p; else o.push(p); return o; }, []).map(x => x.trim());

    const pill = (x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); };
    const heart = (x, y, size, c, full) => { g.save(); g.translate(x, y); g.scale(size / 24, size / 24); if (full) { g.fillStyle = c; g.fill(HEART); } else { g.strokeStyle = c; g.lineWidth = 2.2; g.translate(1.2, 1.2); g.scale(0.9, 0.9); g.stroke(HEART); } g.restore(); };
    const picked = q.mine === 0 || q.mine === 1, votes = x => t('votes', { n: num(x.a + x.b) });

    // 질문
    box(0, 0, W, H, BG);
    let size = 78, lines; do { g.font = big(size); lines = wrap(q.title, W - PAD * 2); } while ((lines.length > 3 || lines.length * size > 160 || lines.some(x => g.measureText(x).width > W - PAD * 2)) && --size > 30);
    if (lines.length > 1) { const most = lines.length; for (let w = W - PAD * 2; w > 300; w -= 20) { const l = wrap(q.title, w); if (l.length > most || l.some(x => g.measureText(x).width > w)) break; lines = l; } }
    lines.forEach((l, i) => put(l, W / 2, 122 + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.2, big(size), INK, 'center'));

    // 사진 카드 두 장. 내가 고른 카드에 채운 하트가 붙고, 크기는 이긴 쪽이 아니라 내 쪽이 조금 큽니다.
    const TOP = 236, room = { both: 440, all: 520, none: 560 }[look.show], pa = share(look.all.a, look.all.b), per = look.show === 'none' ? ['?', '?'] : [pa, 100 - pa];
    [left, right].forEach((im, i) => {
      const me = q.mine === i, s = Math.min(460, room) * (picked && !me ? 0.86 : 1), cx = W / 2 + (i ? 1 : -1) * 250, cy = TOP + room / 2, iw = im.naturalWidth || 700, ih = im.naturalHeight || 700, side = Math.min(iw, ih);
      g.save(); g.translate(cx, cy); g.rotate(i ? 0.05 : -0.05); g.shadowColor = '#3a122030'; g.shadowOffsetY = 12; pill(-s / 2 - 12, -s / 2 - 12, s + 24, s + 24, 58, '#fff'); g.shadowColor = 'transparent';
      g.save(); g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, 48); g.clip(); g.drawImage(im, (iw - side) / 2, (ih - side) / 2, side, side, -s / 2, -s / 2, s, s);
      // 카드 그림만 따로 퍼지므로, 찍은 사람과 이용 조건을 사진 위에 적습니다.
      if (q.credits[i]) { box(-s / 2, s / 2 - 36, s, 36, '#3a1220c0'); put(q.credits[i], 0, s / 2 - 11, plain(fit(q.credits[i], s - 90, 19, plain)), '#fff', 'center', 'ltr'); }
      g.restore();
      if (me) { const c = i ? s / 2 - 8 : 8 - s / 2; g.beginPath(); g.arc(c, 8 - s / 2, 54, 0, 7); g.fillStyle = '#fff'; g.fill(); heart(c - 33, 8 - s / 2 - 31, 66, A, true); }
      g.restore();
      const y = TOP + room + 108, text = per[i] + '%', f = me || !picked ? 100 : 78; g.font = big(f); const w = g.measureText(text).width, mark = f * 0.62, x = cx - (w + mark + 14) / 2, c = picked ? (me ? A : OTHER) : INK;
      if (picked) heart(x, y - f * 0.62, mark, c, me); else pill(x, y - f * 0.56, mark * 0.7, mark * 0.7, 10, i ? B : A);
      put(text, x + mark + 14, y, big(f), c, 'left', 'ltr'); if (me) { const s = t('cardMine'); put(s, cx, y + 44, plain(fit(s, 400, 32, plain)), SOFT, 'center'); }
    });

    // 나라별 줄. 고른 것이 있으면 나와 같은 선택을 하트로, 없으면 두 색 막대로 보입니다. 몇 표인지 늘 같이 적습니다.
    const row = (label, x, y) => {
      const p = picked ? share(...(q.mine ? [x.b, x.a] : [x.a, x.b])) : share(x.a, x.b), n = votes(x), at = (v, w) => (rtl ? W - v - w : v);
      pill(PAD - 16, y, W - PAD * 2 + 32, 108, 34, '#fff');
      put(p + '%', rtl ? PAD + 12 : W - PAD - 12, y + 70, big(48), picked ? A : INK, rtl ? 'left' : 'right', 'ltr');
      put(label, rtl ? W - PAD - 12 : PAD + 12, y + 50, plain(fit(label, 330, 36, plain)), INK); put(n, rtl ? W - PAD - 12 : PAD + 12, y + 88, plain(26), SOFT);
      if (picked) { const s = 44, x0 = at(PAD + 360, 440), cut = 440 * p / 100; for (let i = 0; i < 10; i++) heart(x0 + i * s, y + 34, 40, OTHER, false); g.save(); g.beginPath(); g.rect(rtl ? x0 + 440 - cut : x0, y, cut, 108); g.clip(); for (let i = 0; i < 10; i++) { box(x0 + i * s - 2, y + 30, s, 50, '#fff'); heart(x0 + i * s, y + 34, 40, A, true); } g.restore(); }
      else { const x0 = at(PAD + 360, 440), cut = 440 * p / 100; pill(x0, y + 36, 440, 38, 12, B); if (cut) pill(x0, y + 36, cut, 38, 12, A); }
    };
    const under = TOP + room + 184;
    if (look.show === 'both') { if (verdict) put(verdict, W / 2, under + 32, big(fit(verdict, W - PAD * 2, 46, big)), INK, 'center'); const y = under + (verdict ? 62 : 24); row(name, look.mine, y); row(t('rest'), look.rest, y + 122); }
    else if (look.show === 'all') row(t('world'), look.all, under + 50);

    // 친구에게 묻는 말과 주소. 그림만 퍼져도 찾아올 수 있게 합니다.
    const say = t('dare'); put(say, W / 2, H - 82, big(fit(say, W - PAD * 2, 52, big)), A, 'center');
    const site = location.host, s = fit(t('name') + '   ' + site, W - PAD * 2, 32, plain); g.font = plain(s); const nw = g.measureText(t('name')).width, sw = g.measureText(site).width, x0 = (W - nw - sw - 28) / 2;
    if (rtl) { put(site, x0, H - 32, plain(s), INK, 'left', 'ltr'); put(t('name'), x0 + sw + 28, H - 32, plain(s), INK, 'left'); } else { put(t('name'), x0, H - 32, plain(s), INK, 'left'); put(site, x0 + nw + 28, H - 32, plain(s), INK, 'left'); }
    const blob = await new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('card'))), 'image/jpeg', 0.92));
    return { look, url: cv.toDataURL('image/jpeg', 0.92), file: new File([blob], 'world-jury.jpg', { type: 'image/jpeg' }) };
  }

  // 카드 창. 링크를 받은 친구는 먼저 투표한 뒤 결과를 보고, 카드 그림에는 결과가 보입니다.
  function open(q) {
    WJ.note('share');
    const d = el('dialog', 'sheet_'), frame = el('div', 'frame'), say = el('p', 'note'), warn = el('p', 'warn'), pics = el('div', 'pics'), touch = matchMedia('(pointer: coarse)').matches;
    say.setAttribute('role', 'status'); warn.setAttribute('role', 'status'); d.setAttribute('aria-label', t('card')); frame.append(el('p', 'note', t('loading')));
    const copy = async () => { try { await navigator.clipboard.writeText(q.url); say.textContent = t('copied'); return true; } catch { return false; } };
    const link = btn('go', t('share'), async () => {
      if (touch && navigator.share) { try { await navigator.share({ title: q.title, url: q.url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      if (!await copy()) prompt(t('share'), q.url);
    });
    const shut = btn('link', t('shutCard'), () => d.close());
    d.append(frame, link, pics, say, warn, el('p', 'note', t('cardTip')), shut);
    d.onclick = e => { if (e.target === d) d.close(); };
    const away = () => d.close(); addEventListener('hashchange', away); d.onclose = () => { removeEventListener('hashchange', away); d.remove(); };
    document.body.append(d); d.showModal();
    draw(q).then(({ look, url, file }) => {
      const im = el('img'); im.src = url; im.alt = q.title; im.width = W; im.height = H; frame.replaceChildren(im);
      if (look.show !== 'both') frame.after(el('p', 'note', t('cardWait', { n: ENOUGH })));
      const save = () => { copy(); const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); };
      // 인스타그램은 웹에서 바로 올리는 길이 없어, 휴대폰의 공유 창에 그림을 넘깁니다.
      if (touch && navigator.canShare && navigator.canShare({ files: [file] })) pics.append(btn('sub', t('cardPic'), () => { copy(); navigator.share({ files: [file] }).catch(e => { if (e.name !== 'AbortError') save(); }); }));
      pics.append(btn('sub', t('cardSave'), save));
    }).catch(e => { frame.remove(); warn.textContent = WJ.oops(e); });
  }
  WJ.card = { open, drawing };
})(typeof self === 'object' ? self : globalThis);
