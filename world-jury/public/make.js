/* AI 질문 만들기: 주제 적기, 고치기, 내 답 고르기, 보내기. 친구는 /m/번호 로 들어와 고르고 비교합니다. */
{
  'use strict';
  const { $, el, btn, api, state } = WJ, main = $('main'), L = self.MAKE[state.lang] ? state.lang : 'en';
  const id = (/^\/m\/([\w-]+)$/.exec(location.pathname) || [])[1], PH = self.MAKE_PHOTOS;
  const t = (k, v) => WJ.fill(self.MAKE[L][k], v), oops = e => self.MAKE[L].errors[e.code] || WJ.oops(e);
  if (L !== state.lang) { document.documentElement.lang = L; document.documentElement.dir = 'ltr'; }
  WJ.label();
  const show = (...n) => { main.replaceChildren(...n); scrollTo(0, 0); };
  const status = (cls, text) => { const p = el('p', cls, text || ''); p.setAttribute('role', 'status'); return p; };

  // S = {make, topic, title, q, own: [내 사진], set: 받은 묶음의 번호}. 새로고침해도 만들던 것이 남게 저장합니다.
  let S = null, typed = '', info = null;
  const save = () => WJ.set('make', S);
  const src = k => (/^own\d$/.test(k) ? (S.own ? S.own[+k[3]] : '/make/own/' + S.id + '/' + k[3] + '.jpg') : '/make/p/' + k + '.jpg');
  const pic = k => { const i = el('img'); i.src = src(k); i.alt = PH[k] ? PH[k][L === 'ko' ? 0 : 1] : ''; return i; };
  const side = i => { const x = self.WORDS[L][i ? 'right_' : 'left_']; return L === 'en' ? x.toLowerCase() : x; };
  const isYes = q => q.a.photo === q.b.photo, sideOf = (q, i) => (i ? q.b : q.a);
  const yes = i => { const s = el('span', 'yes'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i ? 'M5 5l14 14M19 5L5 19' : 'M4 13l6 6L20 6'}"/></svg>`; return s; };
  function half(q, i, fn) { const h = fn ? btn('half ' + 'ab'[i], undefined, fn) : el('div', 'half ' + 'ab'[i]); h.append(pic(sideOf(q, i).photo)); if (isYes(q)) h.append(yes(i)); return h; }
  const credits = keys => {
    const d = el('details'), p = el('p', 'note'); d.append(el('summary', '', t('credit')), p); p.dir = 'ltr';
    [...new Set(keys)].filter(k => PH[k]).forEach((k, i) => { const [, , name, page, lic] = PH[k], a = (x, h) => { const l = el('a', '', x); l.href = h; l.target = '_blank'; l.rel = 'noopener'; return l; }; if (i) p.append(', '); p.append(a(name, page), ' / ', lic ? a('CC BY 2.0', lic) : 'Unsplash'); });
    return d;
  };
  const used = () => S.q.flatMap(q => [q.a.photo, q.b.photo]);

  // ---------- 주제 적기 ----------
  async function home(msg) {
    try { info = await api('/make'); } catch (e) { return show(wrap(el('h1', '', oops(e)), btn('go', WJ.t('retry'), () => home()))); }
    const st = el('section', 'duel first'), a = el('div', 'half a'), b = el('div', 'half b'), band = el('div', 'talk'), f = el('form'), line = el('div', 'line'), inp = el('input'), go = el('button', 'go', t('make')), warn = status('warn', msg), can = info.left + info.makes > 0;
    const im = k => { const i = el('img'); i.src = '/make/p/' + k + '.jpg'; i.alt = ''; return i; };
    a.append(im('lion')); b.append(im('panda')); if (info.on) { a.append(el('span', 'tag', t('tagA'))); b.append(el('span', 'tag', t('tagB'))); }
    inp.id = 'topic'; inp.maxLength = 40; inp.placeholder = t('hint'); inp.value = typed; inp.autocomplete = 'off'; inp.setAttribute('aria-label', t('topic')); inp.oninput = () => { typed = inp.value; }; go.disabled = !can;
    const count = status('', !info.left && !info.makes ? t('none') : [info.left ? t('left', { n: info.left }) : '', info.makes ? t('extra', { n: info.makes }) : ''].filter(Boolean).join(' '));
    line.append(inp, go); if (info.on) f.append(el('h1', '', t('head')), line, warn, count); else { warn.textContent = msg || ''; f.append(el('h1', '', t('handT')), el('p', '', t('handP')), btn('go', t('handStart'), hand), warn); }
    f.onsubmit = e => { e.preventDefault(); const x = inp.value.trim(); if (x.length < 2) { warn.textContent = t('short'); inp.focus(); return; } make(x); };
    band.append(f); st.append(a, band, b);
    const w = wrap(), ideas = el('div', 'ideas');
    if (info.pack) { const no = status('warn'); w.append(btn(can ? 'sub' : 'go', t('buy', { n: info.pack.makes, p: WJ.money(info.pack.price) }), async e => { e.target.disabled = true; try { location.href = (await api('/make/buy', { body: {} })).url; } catch (x) { no.textContent = oops(x); e.target.disabled = false; } }), no, el('p', 'note', t('buyNote'))); }
    const old = S || WJ.get('make'); if (info.on) w.append(btn('sub', t('handGo'), hand)); w.append(el('p', 'note', t('handNote')));
    if (old && old.q) w.append(btn('link', t('resume') + (old.title ? ': ' + old.title : ''), () => { S = old; edit(); }));
    if (info.on) self.MAKE[L].ideas.forEach(x => ideas.append(btn('tiny', x, () => { typed = inp.value = x; inp.focus(); scrollTo({ top: 0, behavior: state.calm ? 'auto' : 'smooth' }); })));
    if (info.on) w.append(el('h2', '', t('ideasT')), ideas);
    if (info.sets.length) w.append(el('h2', '', t('mineT')), list(info.sets));
    if (info.on) w.append(el('p', 'note', t('send_'))); w.append(hallLink(), credits(Object.keys(PH))); show(st, w);
  }
  const hallLink = () => { const a = el('a', 'link', t('hall')); a.href = '/#hall'; return a; };
  // 직접 만들기: 사진을 아무거나 채워 두어, 사진을 보고 이야기를 떠올릴 수 있게 합니다.
  const mix = () => { const k = Object.keys(PH); for (let i = k.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [k[i], k[j]] = [k[j], k[i]]; } return k; };
  function hand() { const k = mix(); S = { hand: true, topic: '', title: '', own: [], q: [0, 1, 2, 3, 4].map(i => ({ text: '', a: { photo: k[i * 2], label: '' }, b: { photo: k[i * 2 + 1], label: '' } })) }; edit(); }
  // 모두에게 공개: 신청하면 운영자가 확인한 뒤 인기 순위에 올라갑니다.
  function opener(s) {
    const box = el('section', 'open_'), warn = status('warn'), act = on => async e => { e.target.disabled = true; try { s.share = (await api('/set/' + s.id + '/share', { body: { on } })).share; draw(); } catch (x) { warn.textContent = oops(x); e.target.disabled = false; } };
    const draw = () => { box.replaceChildren(el('h2', '', s.share === 'no' ? t('shareT') : self.MAKE[L].shares[s.share])); if (s.share === 'no') box.append(el('p', '', t('shareP')), btn('go', t('shareGo'), act(true))); else if (s.share !== 'never') box.append(el('p', 'note', t(s.share === 'yes' ? 'openP' : 'shareP')), btn('link', t('unshare'), act(false))); box.append(warn); };
    draw(); return box;
  }
  const wrap = (...n) => { const w = el('div', 'wrap'); w.append(...n); return w; };
  function list(sets) {
    const box = el('div', 'had');
    sets.forEach(s => {
      const row = el('article'), x = el('div'), a = el('a', '', t('openIt')), kill = btn('link', t('del'), async () => { if (!kill.dataset.sure) { kill.dataset.sure = 1; kill.textContent = t('sure'); return; } try { await api('/set/' + s.id, { method: 'DELETE' }); row.remove(); } catch (e) { kill.textContent = oops(e); } });
      a.href = '/m/' + s.id; const said = [WJ.fill(self.MAKE[L].status[s.status], { n: s.n })]; if (s.status === 'live') said.push(WJ.fill(WJ.words().hall.likes, { n: s.likes }), self.MAKE[L].shares[s.share]); if (s.place) said.push(t('place', { n: s.place }));
      x.append(el('b', '', s.title), el('span', 'note', said.join(' · '))); row.append(x, a, kill); box.append(row);
    });
    return box;
  }

  // ---------- 만들기 ----------
  async function make(topic) {
    const st = el('section', 'duel'), keys = Object.keys(PH), a = el('div', 'half a'), b = el('div', 'half b'), band = el('h1', 'talk', t('writing', { t: topic })); band.setAttribute('role', 'status');
    const spin = () => [a, b].forEach(x => { const i = el('img', 'spin'); i.src = '/make/p/' + keys[Math.random() * keys.length | 0] + '.jpg'; i.alt = ''; x.replaceChildren(i); }); spin();
    a.append(el('span', 'tag', t('wait'))); st.append(a, band, b); show(st);
    const timer = state.calm ? 0 : setInterval(spin, 1800);
    try { const r = await api('/make', { body: { topic, lang: L } }); S = { make: r.id, topic, title: r.title, q: r.q, own: [] }; info = { ...info, ...r }; edit(); }
    catch (e) { home(oops(e)); } finally { clearInterval(timer); }
  }

  // ---------- 고치기 ----------
  const LIMIT = L === 'ko' ? { title: 40, text: 90, label: 24 } : { title: 60, text: 140, label: 32 };
  const area = (cls, v, label, max, fn, hint) => { const x = el('textarea', 'edit_ ' + cls); x.placeholder = hint; x.rows = 1; x.maxLength = max; x.value = v; x.setAttribute('aria-label', label); const fit = () => { x.style.height = 'auto'; x.style.height = x.scrollHeight + 'px'; }; x.oninput = () => { x.value = x.value.replace(/\n/g, ' '); fn(x.value); fit(); save(); }; requestAnimationFrame(fit); document.fonts.ready.then(fit); return x; };
  function edit(msg) {
    save();
    const w = wrap(), foot = el('div', 'foot'), warn = status('warn', msg), tools = el('div', 'btns');
    w.append(el('p', 'note', t('fix')), warn, area('top_', S.title, t('title'), LIMIT.title, v => { S.title = v; }, t('titleHint')));
    S.q.forEach((q, n) => {
      const box = el('section', 'ques'), pair = el('div', 'pair');
      [0, 1].forEach(i => { const h = half(q, i, () => choose(q, i)); h.setAttribute('aria-label', t('q', { n: n + 1 }) + ' ' + side(i) + ' ' + t('change')); h.append(el('span', 'swap', t('change'))); pair.append(h); });
      [0, 1].forEach(i => { const o = sideOf(q, i), x = el('input', 'ab'[i]); x.value = o.label; x.placeholder = t('sideHint', { s: side(i) }); x.maxLength = LIMIT.label; x.setAttribute('aria-label', t('side', { n: n + 1, s: side(i) })); x.oninput = () => { o.label = x.value; save(); }; pair.append(x); });
      box.append(area('', q.text, t('q', { n: n + 1 }), LIMIT.text, v => { q.text = v; }, t('textHint')), pair, btn('link', t(isYes(q) ? 'toTwo' : 'toYes'), () => { const y = scrollY; q.b.photo = isYes(q) ? mix().find(k => !used().includes(k)) : q.a.photo; edit(); scrollTo(0, y); })); w.append(box);
    });
    if (S.make) tools.append(btn('link', t('other'), () => { typed = ''; home(); }), btn('link', t('again'), () => make(S.topic)));
    else tools.append(btn('link', t('shuffle'), () => { const k = mix(), y = scrollY; S.q.forEach((q, i) => { const yes_ = isYes(q); q.a.photo = k[i * 2]; q.b.photo = k[i * 2 + (yes_ ? 0 : 1)]; }); edit(); scrollTo(0, y); }), btn('link', t('home'), () => { typed = ''; home(); }));
    foot.append(btn('go', t('toPlay'), () => { if (!S.title.trim() || S.q.some(q => !q.text.trim() || !q.a.label.trim() || !q.b.label.trim())) { warn.textContent = self.MAKE[L].errors.empty; warn.scrollIntoView({ block: 'center' }); return; } play(0, [], send); }));
    w.append(tools, foot); show(w);
  }
  function choose(q, i) {
    const d = $('pick'), top = el('div', 'dtop'), find = el('input'), up = el('label', 'up', t('own')), file = el('input'), grid = el('div', 'grid_'), warn = status('warn');
    find.type = 'search'; find.id = 'find'; find.placeholder = t('find'); find.setAttribute('aria-label', t('find')); file.type = 'file'; file.accept = 'image/*'; file.id = 'own'; up.append(file); top.append(find, up, btn('link', t('close'), () => d.close()), warn, el('p', 'note', t('ownNote')));
    const put = k => { const y = scrollY; if (isYes(q)) q.a.photo = q.b.photo = k; else sideOf(q, i).photo = k; d.close(); edit(); scrollTo(0, y); };
    const draw = () => { const x = find.value.trim().toLowerCase(), hit = Object.keys(PH).filter(k => PH[k][0].includes(x) || PH[k][1].toLowerCase().includes(x)); grid.replaceChildren(...(hit.length ? hit.map(k => { const b = btn('', undefined, () => put(k)), m = pic(k); m.loading = 'lazy'; b.append(m); return b; }) : [el('p', 'note', t('noPhoto'))])); };
    find.oninput = draw; draw(); d.setAttribute('aria-label', t('change'));
    file.onchange = async () => {
      if (!file.files[0]) return; let url; try { url = await WJ.shrink(file.files[0]); } catch { warn.textContent = t('badPhoto'); return; }
      // 더 쓰지 않는 자리부터 다시 씁니다. 사진 자리가 열 개라서 자리는 모자라지 않습니다.
      const now = isYes(q) ? [] : [sideOf(q, 1 - i).photo], busy = new Set([...S.q.filter(x => x !== q).flatMap(x => [x.a.photo, x.b.photo]), ...now]), n = [...Array(10).keys()].find(k => !busy.has('own' + k));
      S.own[n] = url; for (let k = 0; k < n; k++) S.own[k] = S.own[k] || ''; put('own' + n);
    };
    d.replaceChildren(top, grid); d.onclick = e => { if (e.target === d) d.close(); }; d.showModal();
  }

  // ---------- 고르기 ----------
  // 친구의 답은 다섯 개를 다 고른 뒤에 서버가 알려 줍니다.
  function play(n, got, finish) {
    const q = S.q[n], st = el('section', 'duel play'), bar = el('div', 'bar_'), dots = el('div', 'dots'), hint = el('p', 'tip_', t(id ? (S.share === 'yes' ? 'makerFirst' : 'friendFirst') : 'mineFirst'));
    S.q.forEach((_, i) => dots.append(el('i', i <= n ? 'on' : ''))); dots.setAttribute('role', 'img'); dots.setAttribute('aria-label', t('step', { n: n + 1 })); bar.append(el('b', '', S.title), dots);
    if (id) { const r = btn('link', t('report'), async () => { r.disabled = true; try { await api('/set/' + id + '/report', { body: {} }); r.textContent = t('reported'); } catch (e) { r.disabled = false; r.textContent = oops(e); } }); r.style.color = 'inherit'; bar.append(r); }
    const h = [0, 1].map(i => { const x = half(q, i, () => pick(i)); x.append(el('span', 'tag', sideOf(q, i).label)); return x; });
    function pick(i) {
      if (st.classList.contains('done_')) return; st.classList.add('done_'); h[i].classList.add('my'); WJ.burst(h[i]); h[i].append(WJ.heart('cue'), el('em', 'stamp', t('my'))); const all = [...got, i];
      const go = btn('go', n < 4 ? undefined : t(id ? 'toEnd' : 'toSend'), () => (n < 4 ? play(n + 1, all, finish) : finish(all, go)));
      if (n < 4) go.append(el('small', '', t('next')), S.q[n + 1].text.split(/(?<=[.!?”]) /)[0]);
      hint.replaceWith(go); go.focus({ preventScroll: true });
    }
    st.append(bar, h[0], el('h1', 'talk', q.text), h[1], hint); show(st);
  }

  // ---------- 보내기 ----------
  async function send(picks, go) {
    go.disabled = true; go.textContent = t('checking');
    try {
      // 쓰지 않는 사진 자리는 빼고 번호를 다시 매깁니다.
      const keep = [...new Set(used().filter(k => /^own/.test(k)))], name = k => (keep.includes(k) ? 'own' + keep.indexOf(k) : k), q = S.q.map(x => ({ text: x.text, a: { photo: name(x.a.photo), label: x.a.label }, b: { photo: name(x.b.photo), label: x.b.label } }));
      const r = await api('/make/send', { body: { make: S.make, lang: S.make ? L : state.lang, title: S.title, q, picks, photos: keep.map(k => S.own[+k[3]]) } });
      sent(r);
    } catch (e) { edit(oops(e)); }
  }
  const linkOf = x => location.origin + '/m/' + x + '?from=friend';
  function sharer(x) {
    const b = btn('go', t('share'), async () => { WJ.note('share'); const url = linkOf(x); try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: S.title, text: t('dare'), url }); else { await navigator.clipboard.writeText(url); b.textContent = t('copied'); } } catch (e) { if (e.name !== 'AbortError') prompt(t('share'), url); } });
    return b;
  }
  function card() { const c = el('div', 'sent'), p = el('div', 'pair'), q = S.q.find(x => !isYes(x)) || S.q[0]; p.append(half(q, 0), half(q, 1)); c.append(p, el('b', '', S.title), el('span', '', t('dare'))); return c; }
  function sent(r) {
    const w = wrap(), live = r.status === 'live', back = () => { S = null; WJ.set('make', null); typed = ''; home(); };
    w.append(el('h1', '', t(live ? 'readyT' : S.make ? 'reviewT' : 'reviewHand')), card(), el('p', 'note', t(live ? 'readyP' : S.make ? 'reviewP' : 'reviewHandP'))); if (live) w.append(sharer(r.id)); w.append(opener({ id: r.id, share: 'no' }));
    const tools = el('div', 'btns'); tools.append(btn('link', t('edit'), () => edit()), btn('link', t('home'), back)); w.append(tools); if (!S.make) WJ.set('make', null); show(w);
  }

  // ---------- 비교 ----------
  function end(r) {
    const w = wrap(), five = el('div', 'five'), same = r.picks.filter((x, i) => x === r.theirs[i]).length;
    if (!r.owner) w.append(el('p', 'huge', same + ' / 5'), el('h1', '', self.MAKE[L].say[same])); else w.append(el('h1', '', S.title), el('p', '', WJ.fill(self.MAKE[L].status[r.status], { n: r.n })));
    r.picks.forEach((x, i) => { const ok = x === r.theirs[i], d = el('div', ok ? 'same' : ''); d.append(pic(sideOf(S.q[i], x).photo), el('i', '', r.owner ? sideOf(S.q[i], x).label : t(ok ? 'same' : 'diff'))); five.append(d); }); w.append(five);
    if (r.n) { const ul = el('ul'); r.each.forEach(([a, b], i) => ul.append(el('li', '', t('per', { n: i + 1, a, b, x: S.q[i].a.label, y: S.q[i].b.label })))); if (!r.owner) w.append(el('p', '', t('picked', { n: r.n }))); w.append(ul); }
    if (r.owner) { if (r.status === 'live' || r.status === 'review') w.append(el('p', '', WJ.fill(WJ.words().hall.likes, { n: r.likes })), opener(r)); } else if (r.status === 'live') w.append(liker(r));
    if (r.next) { const n = el('a', 'go make_', t('nextSet', { t: r.next.title })); n.href = '/m/' + r.next.id; w.append(n); }
    if (r.owner && r.status === 'live') w.append(sharer(r.id));
    if (info) w.append(btn(r.owner || r.next ? 'sub' : 'go', t('mineToo'), () => { location.href = '/make'; }));
    const v = el('a', 'link', t('vote')); v.href = '/'; w.append(hallLink(), v, credits(used())); show(w);
  }
  function liker(r) {
    const box = el('div', 'likebox'), b = btn('like', undefined, async () => { b.disabled = true; try { Object.assign(r, await api('/set/' + id + '/like', { body: { on: !r.liked } })); warn.textContent = ''; draw(); if (r.liked && navigator.vibrate) navigator.vibrate(12); } catch (e) { warn.textContent = oops(e); } b.disabled = false; }), warn = status('warn');
    const draw = () => { b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v9H3.5v-9zM7 11l4-8a2.5 2.5 0 0 1 2.8 2.6L13.3 9H19a2 2 0 0 1 2 2.3l-1.2 7a2 2 0 0 1-2 1.7H7"/></svg>'; b.append(el('span', '', t(r.liked ? 'liked' : 'like')), el('span', '', WJ.num(r.likes))); b.setAttribute('aria-pressed', String(r.liked)); };
    draw(); box.append(b, warn); return box;
  }

  // ---------- 시작 ----------
  async function friend() {
    try {
      const r = await api('/set/' + id); info = await api('/make'); S = r;
      r.picks ? end(r) : play(0, [], async (picks, go) => { go.disabled = true; try { end(await api('/set/' + id, { body: { picks } })); } catch (e) { go.disabled = false; go.textContent = oops(e); } });
    } catch (e) { const a = el('a', 'link', t('vote')); a.href = '/'; show(wrap(el('h1', '', oops(e)), a)); }
  }
  // 결제하고 돌아오면, 결제 회사의 알림이 도착해 횟수가 늘 때까지 잠시 기다립니다.
  async function bought() {
    history.replaceState(null, '', '/make'); await home(t('bought')); const had = info ? info.makes : 0;
    for (let i = 0; i < 10; i++) { await new Promise(ok => setTimeout(ok, 3000)); if (!main.querySelector('.first')) return; const r = await api('/make').catch(() => null); if (r && r.makes > had) return home(t('got')); }
  }
  if (id) friend(); else if (new URLSearchParams(location.search).get('bought')) bought(); else home();
}
