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
  const W = 1080, H = 1350, PAD = 56, INK = '#111314', A = '#ff5a1f', B = '#00799a', ME = '#ffd23d', LINE = '#d5dadc';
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
    const [left, right] = await Promise.all([...q.sides.map(picture), document.fonts.load(big(60), q.title + verdict + t('cardMine') + t('dare') + t('name') + 'AB?%0123456789').catch(() => {})]);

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

    box(0, 0, W, H, '#fff');
    // 질문
    const TOP = 224, FOOT = 176; box(0, 0, W, TOP, INK);
    let size = 84, lines; do { g.font = big(size); lines = wrap(q.title, W - PAD * 2); } while ((lines.length > 3 || lines.length * size > 168 || lines.some(x => g.measureText(x).width > W - PAD * 2)) && --size > 30);
    if (lines.length > 1) { const most = lines.length; for (let w = W - PAD * 2; w > 300; w -= 20) { const l = wrap(q.title, w); if (l.length > most || l.some(x => g.measureText(x).width > w)) break; lines = l; } }
    lines.forEach((l, i) => put(l, W / 2, TOP / 2 + size * 0.36 + (i - (lines.length - 1) / 2) * size * 1.2, big(size), '#fff', 'center'));

    // 그림 두 장과 점수판. 아랍어에서도 화면과 같이 A는 왼쪽입니다.
    const tall = { both: 520, all: 700, none: H - TOP - FOOT }[look.show], half = (W - 8) / 2;
    const cover = (im, x) => { const iw = im.naturalWidth || 700, ih = im.naturalHeight || 700, k = Math.max(half / iw, tall / ih), w = half / k, h = tall / k; g.drawImage(im, (iw - w) / 2, (ih - h) / 2, w, h, x, TOP, half, tall); };
    box(0, TOP, W, tall, INK); cover(left, 0); cover(right, half + 8);
    // 카드 그림만 따로 퍼지므로, 찍은 사람과 이용 조건을 사진 위에 적습니다.
    q.credits.forEach((c, i) => { const x = i * (half + 8); box(x, TOP, half, 32, '#111314b8'); put(c, x + 12, TOP + 23, plain(fit(c, half - 24, 20, plain)), '#fff', 'left', 'ltr'); });
    const pa = share(look.all.a, look.all.b), num_ = look.show === 'none' ? ['?', '?'] : [pa, 100 - pa];
    [[0, A], [1, B]].forEach(([i, c]) => {
      const s = num_[i] + '%', by = TOP + tall; g.font = big(112); const wide = g.measureText(s).width, w = wide + 132, x = i ? W - w : 0;
      box(x, by - 134, w, 134, c); put('AB'[i], x + 24, by - 28, big(54), '#fff', 'left', 'ltr'); put(s, x + w - 24, by - 28, big(112), '#fff', 'right', 'ltr');
    });
    if (q.mine === 0 || q.mine === 1) {
      const s = t('cardMine'), f = fit(s, 320, 52, big); g.font = big(f); const w = g.measureText(s).width + 56;
      g.save(); g.translate(q.mine * (half + 8) + half / 2, TOP + (q.credits.length ? 124 : 96)); g.rotate(-0.12); box(-w / 2 - 8, -52, w + 16, 104, INK); box(-w / 2 - 4, -48, w + 8, 96, ME); put(s, 0, f * 0.36, big(f), INK, 'center'); g.restore();
    }

    // 비율 막대. 몇 표인지 늘 같이 적습니다.
    const row = (label, x, y, c) => {
      if (c) box(0, y, W, 150, c);
      const votes = t('votes', { n: num(x.a + x.b) }), p = share(x.a, x.b), bar = W - PAD * 2 - 260, cut = Math.round(bar * x.a / (x.a + x.b));
      g.font = plain(34); const room = W - PAD * 2 - g.measureText(votes).width - 30;
      put(label, start, y + 54, plain(fit(label, room, 40, plain)), INK); put(votes, end, y + 54, plain(34), INK, 'end');
      put(p + '%', PAD, y + 121, plain(44), INK, 'left', 'ltr'); put(100 - p + '%', W - PAD, y + 121, plain(44), INK, 'right', 'ltr');
      const gap = x.a && x.b ? 4 : 0; box(PAD + 130, y + 80, cut, 50, A); box(PAD + 130 + cut + gap, y + 80, bar - cut - gap, 50, B);
    };
    const under = TOP + tall;
    if (look.show === 'both') {
      const y = under + (verdict ? 104 : 56); if (verdict) put(verdict, W / 2, under + 72, big(fit(verdict, W - PAD * 2, 50, big)), INK, 'center');
      row(name, look.mine, y, ME); row(t('rest'), look.rest, y + 158);
    } else if (look.show === 'all') row(t('world'), look.all, under + 48);

    // 친구에게 묻는 말과 주소. 그림만 퍼져도 찾아올 수 있게 합니다.
    box(0, H - FOOT, W, FOOT, INK); const say = t('dare'); put(say, W / 2, H - FOOT + 80, big(fit(say, W - PAD * 2, 56, big)), ME, 'center');
    const site = location.host, s = fit(t('name') + '   ' + site, W - PAD * 2, 36, plain); g.font = plain(s); const nw = g.measureText(t('name')).width, sw = g.measureText(site).width, x0 = (W - nw - sw - 28) / 2;
    if (rtl) { put(site, x0, H - 42, plain(s), '#fff', 'left', 'ltr'); put(t('name'), x0 + sw + 28, H - 42, plain(s), '#fff', 'left'); } else { put(t('name'), x0, H - 42, plain(s), '#fff', 'left'); put(site, x0 + nw + 28, H - 42, plain(s), '#fff', 'left'); }
    const blob = await new Promise((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('card'))), 'image/jpeg', 0.92));
    return { look, url: cv.toDataURL('image/jpeg', 0.92), file: new File([blob], 'world-jury.jpg', { type: 'image/jpeg' }) };
  }

  // 카드 창. 링크를 받은 친구는 먼저 투표한 뒤 결과를 보고, 카드 그림에는 결과가 보입니다.
  function open(q) {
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
