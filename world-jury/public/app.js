/* 투표, 묻기, 나 화면 */
{
  'use strict';
  const { $, el, btn, t, words, api, oops, stage, split, meter, share, land, num, state, calm } = WJ;
  let me = { country: WJ.country(), votes: 0, tickets: 0, toTicket: 10 }, timer = 0, turn = 0, linked = (/^\/q\/([\w-]+)$/.exec(location.pathname) || [])[1];
  const skipped = new Set(), draft = { a: '', b: '', cat: 'any' };
  let ready = null; // 결과를 보는 동안 다음 질문을 미리 받아 둡니다.
  const load = async () => { const r = await api('/next?skip=' + [...skipped].join(',') + '&topic=' + topic()); setMe(r.me); return r.question; };
  const topic = () => { const x = WJ.get('topic'); return self.TOPICS.includes(x) ? x : ''; };
  const topics = () => { const x = WJ.select('topic', [['', t('topic') + ': ' + words().topics.all], ...self.TOPICS.map(k => [k, words().topics[k]])], topic(), k => { WJ.set('topic', k); ready = null; leave(); voteView(); }); x.setAttribute('aria-label', t('topic')); x.className = 'link'; return x; };
  const titleOf = q => (q.art ? self.QUESTIONS.find(x => x.id === q.art).t[state.lang] : words().titles[q.cat]);

  function setMe(m) {
    const x = $('tickets'), more = m.tickets > me.tickets && me.votes; me = m;
    // 동그란 테두리가 열 칸으로 나뉘어 투표할 때마다 한 칸씩 찹니다.
    x.style.setProperty('--got', m.votes % 10); x.querySelector('b').textContent = m.tickets; x.querySelector('span').textContent = t('ticket'); x.title = t('left', { n: m.toTicket });
    if (more) { x.classList.remove('pop'); void x.offsetWidth; x.classList.add('pop'); }
  }
  const failed = (v, e, again) => { const b = el('div', 'end'), r = el('div', 'btns'); r.append(btn('go', t('retry'), again)); b.append(el('h1', '', oops(e)), r); const first = v.querySelector('.first'); v.className = 'view'; if (first) { v.querySelector('.fail')?.remove(); b.classList.add('fail'); b.replaceChildren(el('p', 'warn', oops(e)), r); first.firstElementChild.after(b); } else v.replaceChildren(b); };

  // ---------- 투표 ----------
  async function voteView() {
    const v = $('vote'), my = ++turn; v.choose = null;
    if (!v.childElementCount) v.replaceChildren(el('p', 'note wait', t('loading')));
    let q;
    try {
      if (linked) { const r = await api('/q/' + linked); q = r.question; setMe(r.me); } else { q = await (ready || load()); ready = null; }
    } catch (e) { ready = null; if (my !== turn) return; if (linked && e.code === 'gone') { leave(); return voteView(); } return failed(v, e, voteView); }
    if (my !== turn) return;
    v.className = 'view';
    if (!q) {
      const e = el('div', 'end'), r = el('div', 'btns'); r.append(btn('go', t('ask'), () => { location.hash = 'ask'; }), btn('sub', t('again'), () => { skipped.clear(); voteView(); })); if (topic()) r.append(topics());
      e.append(el('h1', '', t('endT')), el('p', '', t('endP')), r); v.replaceChildren(e); return;
    }
    const story = q.art && self.seriesOf(q.art), warn = el('p', 'warn'), foot = el('div', 'foot'), tools = el('div', 'tools'), d = stage(q, { title: titleOf(q), paid: q.paid, today: q.today, onPick: q.done ? null : choose, story: story && { name: story.t[state.lang], at: story.ids.indexOf(q.art), of: story.ids.length } });
    warn.setAttribute('role', 'status'); foot.append(el('p', 'hint', t('hint')), warn, tools); d.append(foot); v.replaceChildren(d);
    if (q.done) { v.classList.add('shown'); foot.remove(); return result(q, d, q.mine, { result: q.result }); }
    v.classList.add('open'); v.choose = choose;
    tools.append(topics()); tools.append(btn('link', t('skip'), () => { skipped.add(q.id); leave(); voteView(); })); if (!q.art) tools.append(report(q));

    let busy = false;
    async function choose(i, e) {
      if (busy) return; busy = true; warn.textContent = ''; d.cards[i].classList.add('press'); WJ.burst(d.cards[i], e); if (navigator.vibrate) navigator.vibrate(12);
      try {
        const r = await api('/vote', { body: { token: q.token, side: i } });
        if (my !== turn) return;
        v.choose = null; setMe(r.me); WJ.glide(d.cards, () => { v.classList.replace('open', 'shown'); foot.remove(); result(q, d, i, r); });
      } catch (e) {
        if (my !== turn) return;
        busy = false; d.cards[i].classList.remove('press');
        if (['again', 'gone', 'old', 'token'].includes(e.code)) { leave(); return voteView(); }
        warn.textContent = oops(e);
      }
    }
  }
  const leave = () => { if (linked) { linked = ''; history.replaceState(null, '', '/#vote'); } };
  const report = q => btn('link', t('report'), async e => { e.target.disabled = true; try { await api('/report', { body: { id: q.id } }); skipped.add(q.id); e.target.textContent = t('reported'); } catch (x) { e.target.disabled = false; e.target.textContent = oops(x); } });

  // 내가 고른 사진 한 장
  function shot(x) { const q = self.QUESTIONS.find(k => k.id === x.id), a = el('span', 'shot'), src = self.artUrl(q, x.pick); if (src) { const im = el('img'); im.src = src; im.alt = ''; a.append(im); } else a.innerHTML = x.pick ? q.b : q.a; return a; }
  // 이야기 한 묶음을 마치면 내가 고른 사진을 차례로 모아 보여 줍니다. 표가 모인 질문만 세계와 비교합니다.
  function tale(list) {
    const box = el('div', 'tale'), strip = el('div', 'strip'), known = list.filter(x => x.most !== null), series = self.seriesOf(list[0].id), say = el('p', 'note'); say.setAttribute('role', 'status');
    list.forEach(x => { const a = shot(x); a.title = titleOf({ art: x.id }); strip.append(a); });
    box.append(el('h2', '', t('day_yours')), el('p', 'note', series.t[state.lang]), strip); if (known.length > 2) box.append(el('p', '', t('day_crowd', { n: known.length, k: known.filter(x => x.most).length })));
    box.append(btn('sub', t('day_story'), async () => {
      WJ.note('share'); const url = location.origin + '/q/' + series.ids[0] + '?l=' + state.lang + '&from=friend';
      if (matchMedia('(pointer: coarse)').matches && navigator.share) { try { await navigator.share({ title: series.t[state.lang], url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); say.textContent = t('copied'); } catch { prompt(t('share'), url); }
    }), say); return box;
  }

  // pos: 내가 고른 자리(0 왼쪽, 1 오른쪽). 서버의 a, b를 화면에 보이는 순서로 바꿔 그립니다.
  function result(q, d, pos, r) {
    const flip = q.order[0] === 1, at = x => (flip ? [x.b, x.a] : [x.a, x.b]), [x, y] = at(r.result), n = x + y;
    d.cards.forEach(c => { c.disabled = true; c.classList.remove('press'); }); const picked = pos === 0 || pos === 1; if (picked) d.mine(pos);
    d.score(x, y, true);
    const side = el('div', 'panel'), left = el('div', 'left'), right = el('div', 'right'), say = el('p', 'say'), next = btn('go', t('next'), () => { leave(); voteView(); scrollTo(0, 0); });
    say.setAttribute('role', 'status');
    if (r.closed) say.textContent = t('closed'); else if (pos === null || !n) say.textContent = t('votes', { n: num(n) }); else say.textContent = n === 1 ? t('first') : t('same', { n: num(n), p: share(...(pos ? [y, x] : [x, y])) });
    left.append(say, next); if (n > 1 && n < 10) left.append(el('p', 'note', t('few_', { n })));
    if (!q.paid) left.append(btn('sub send', t('card'), () => {
      const art = q.art && self.QUESTIONS.find(x => x.id === q.art);
      WJ.card.open({ title: titleOf(q), url: location.origin + '/q/' + q.id + '?l=' + state.lang + '&from=friend', mine: pos, home: me.country, sides: q.sides.map(s => (art ? self.artUrl(art, s) || WJ.card.drawing(s ? art.b : art.a) : s)),
        credits: art && self.PHOTOS[art.id] ? q.sides.map(s => { const [name, , license] = self.PHOTOS[art.id][s]; return 'Photo: ' + name + ' / ' + (license.includes('unsplash') ? 'Unsplash' : 'CC BY 2.0') + ' (cropped)'; }) : [], list: r.result.countries.map(c => { const [a, b] = at(c); return { c: c.c, a, b }; }) });
    }));
    const list = r.result.countries, home = list.find(c => c.c === me.country) || { c: me.country, a: 0, b: 0 }, rest = list.filter(c => c !== home && c.c !== me.country);
    if (list.length) {
      // 내가 고른 것이 있으면 a는 나와 같은 선택입니다.
      const by = {}; list.forEach(c => { const [a, b] = at(c); by[c.c] = pos === 1 ? { a: b, b: a } : { a, b }; });
      const geo = el('div', 'geo'); geo.append(WJ.map({ by, home: me.country, move: true, like: picked }), el('p', 'note', t(picked ? 'mapSame' : 'mapNote'))); left.append(geo);
      if (picked) { const l = el('p', 'legend'); [['mark on', 'like_'], ['mark', 'other_']].forEach(([c, k]) => { const s = el('span'); s.append(el('i', c), t(k)); l.append(s); }); right.append(l); }
      const top = rest.slice(0, 7), more = rest.slice(7).reduce((s, c) => ({ c: 'ZZ', a: s.a + c.a, b: s.b + c.b }), { c: 'ZZ', a: 0, b: 0 }), box = el('div', 'rows');
      if (more.a + more.b) top.push(more);
      [home, ...top].forEach((c, i) => { const row = el('div', 'row' + (i ? '' : ' home')); const p = share(...(pos === 1 ? at(c).reverse() : at(c))), votes = t('votes', { n: num(c.a + c.b) });
        if (picked) { const n = el('span', 'n'); n.append(el('b', '', p === null ? '' : p + '%'), el('small', '', votes)); row.style.setProperty('--i', i); row.append(el('span', 'land', land(c.c)), meter(p), n); } else row.append(el('span', 'land', land(c.c)), split(...at(c)), el('span', 'n', votes));
        box.append(row); });
      right.append(box);
    }
    if (r.gained) left.prepend(el('p', 'gain', t('gain')));
    if (!q.art && !q.done && !r.closed) {
      const f = el('div', 'why'); f.append(el('p', 'note', t('why')));
      Object.entries(words().reasons).forEach(([k, name]) => f.append(btn('tiny', name, async () => { try { await api('/reason', { body: { id: q.id, why: k } }); f.replaceChildren(el('p', 'note', t('thanks'))); } catch (e) { f.replaceChildren(el('p', 'warn', oops(e))); } })));
      left.append(f);
    }
    if (r.daily) {
      const { streak, left: h, before: y } = r.daily, box = el('div', 'daily');
      if (streak > 1) box.append(el('b', '', t('day_streak', { n: num(streak) }))); box.append(el('span', '', t('day_nextIn', { h: num(h) })));
      if (y) { const past = el('div', 'past'), words_ = el('div'); words_.append(el('small', '', t('day_before')), el('strong', '', titleOf({ art: y.id })), el('span', '', y.n > 1 ? t('same', { n: num(y.n), p: y.same }) : t('votes', { n: num(y.n) }))); past.append(shot(y), words_); box.append(past); }
      next.after(box);
    }
    if (r.story) next.after(tale(r.story));
    const tools = el('div', 'tools');
    if (!q.art) tools.append(report(q));
    if (me.make && self.MAKE[state.lang]) { const x = el('a', 'link', self.MAKE[state.lang].name); x.href = '/make'; tools.append(x); }
    // 이야기 한 묶음을 마치면 성격 재판으로 가는 길을 단추로 크게, 그 밖에는 작은 링크로 보여 줍니다.
    const story = q.art && self.seriesOf(q.art), done = story && story.ids.indexOf(q.art) === story.ids.length - 1;
    const trial = el('a', done ? 'sub trial' : 'link', t('trial')); trial.href = '/trial'; if (done) say.after(trial); else tools.append(trial);
    const by = q.art && self.PHOTOS[q.art];
    if (by) { const c = el('p', 'note'); c.dir = 'ltr'; c.append('Photos (cropped): '); by.filter((x, i) => !i || x[1] !== by[0][1]).forEach(([name, page, license], i) => { if (i) c.append(', '); [[name, page], [license.includes('unsplash') ? 'Unsplash' : 'CC BY 2.0', license]].forEach(([text, href], k) => { const l = el('a', '', text); l.href = href; l.target = '_blank'; l.rel = 'noopener'; if (k) c.append(' / '); c.append(l); }); }); left.append(c); }
    right.append(tools); side.append(left, right); $('vote').append(side); next.focus({ preventScroll: true });
    const mine = ready = load(); mine.then(n => {
      // 같은 이야기가 이어지면 단추에 다음 질문의 첫 문장을 보여 줍니다.
      if (mine === ready && n && n.art && q.art && self.seriesOf(q.art) && self.seriesOf(q.art) === self.seriesOf(n.art)) next.replaceChildren(el('small', '', t('next')), titleOf(n).split(/(?<=[.!?।。！？؟]["”」』»]?)\s*(?=\S)/)[0]);
    }).catch(() => {});
  }

  // ---------- 묻기 ----------
  function askView() {
    const v = $('ask'), form = el('div', 'form wrap'), warn = el('p', 'warn'), list = el('div', 'posts wrap'); warn.setAttribute('role', 'status');
    const ok = WJ.agree(check), go = btn('go', '', async () => {
      if (!me.tickets) { location.hash = 'vote'; return; }
      go.disabled = true; warn.textContent = '';
      try { await api('/ask', { body: { cat: draft.cat, photos: [draft.a, draft.b] } }); draft.a = draft.b = ''; setMe(await api('/me')); askView(); $('ask').querySelector('.posts').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }
      catch (e) { warn.textContent = oops(e); check(); }
    });
    function check() { const full = draft.a && draft.b; go.disabled = me.tickets > 0 && !(full && ok.ok()); go.textContent = !me.tickets ? t('noTicket', { n: me.toTicket }) : full ? t('go') : t('need'); }
    if (me.make && self.MAKE[state.lang]) { const x = el('a', 'link', self.MAKE[state.lang].enter); x.href = '/make'; form.append(x); }
    const room = el('a', 'link', self.ROOM.guest[state.lang].title); room.href = '/room'; form.append(room);
    form.append(el('p', 'lead', t('askP', { n: 30 })), WJ.chips(['cat', t('about')], Object.entries(words().cats), draft.cat, k => { draft.cat = k; }), ok, warn, go, el('p', 'note', t('keep')));
    v.replaceChildren(WJ.slots(draft, check, warn, t('askT')), form, list); check();
    const paint = async () => {
      let r; try { r = await api('/mine'); } catch { return; }
      setMe(r.me); check(); if (!r.list.length) return list.replaceChildren();
      list.replaceChildren(el('h2', '', t('mineT')), ...r.list.map(p => {
        const box = el('article', 'post'), d = stage(p), side = el('div'), n = p.result.n; d.score(p.result.a, p.result.b);
        side.append(el('p', 'state' + (p.status === 'live' ? ' on' : ''), WJ.fill(words().status[p.status], { n, t: p.target })));
        if (n) { const rows = el('div', 'rows'); p.result.countries.slice(0, 8).forEach(c => { const row = el('div', 'row'); row.append(el('span', 'land', land(c.c)), split(c.a, c.b), el('span', 'n', t('votes', { n: num(c.a + c.b) }))); rows.append(row); }); side.append(rows); }
        const kill = btn('sub small', t('del'), async () => { if (!kill.dataset.sure) { kill.dataset.sure = 1; kill.textContent = t('sure'); return; } try { await api('/mine/' + p.id, { method: 'DELETE' }); paint(); } catch (e) { kill.textContent = oops(e); } });
        side.append(kill); box.append(d, side); return box;
      }));
    };
    paint(); clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden && list.childElementCount && !list.querySelector('[data-sure]')) paint(); }, 15000);
  }

  // ---------- 나 ----------
  async function meView() {
    const v = $('me'), a = el('div', 'close'), s = el('div', 'set wrap'); v.replaceChildren(a, s);
    s.append(el('h2', '', t('set')));
    const field = (label, x) => { const l = el('label', 'field'); l.append(el('span', '', label), x); s.append(l); };
    field(t('country'), WJ.select('country', me.country === 'ZZ' ? [['ZZ', t('others')], ...WJ.lands()] : WJ.lands(), me.country, async c => { try { setMe(await api('/me', { body: { country: c } })); WJ.setCountry(c); } catch (e) { warn.textContent = oops(e); } }));
    field(t('lang'), WJ.select('lang', WJ.LANGS, state.lang, l => { WJ.setLang(l); WJ.label(); setMe(me); meView(); $('lang').focus(); }));
    const warn = el('p', 'warn'), wipe = btn('sub small', t('wipe'), async () => { if (!wipe.dataset.sure) { wipe.dataset.sure = 1; wipe.textContent = t('wiped'); return; } try { await api('/me', { method: 'DELETE' }); draft.a = draft.b = ''; ready = null; setMe(await api('/me')); meView(); scrollTo(0, 0); } catch (e) { warn.textContent = oops(e); } });
    const links = el('p', 'links'); [['/business', 'biz'], ['/terms', 'terms'], ['/privacy', 'privacy']].forEach(([h, k]) => { const x = el('a', '', t(k)); x.href = h; links.append(x); });
    const room = el('a', '', self.ROOM.guest[state.lang].title); room.href = '/room'; links.prepend(room);
    s.append(wipe, warn, links);
    try {
      const r = await api('/close');
      if (!r.list.length) { const w = el('div', 'wrap'); w.append(el('h1', 'giant', t('meE')), WJ.map({ home: me.country }), el('p', 'lead', t('meFew', { n: r.votes })), btn('go', t('toVote'), () => { location.hash = 'vote'; })); a.replaceChildren(w); return; }
      const bars = el('div', 'bars');
      [...r.list.map((x, i) => [land(x.c), x.percent, i ? '' : 'first']), [t('world'), r.world, 'all']].forEach(([name, p, cls]) => { const row = el('div', 'bar ' + cls); row.append(el('span', '', name), meter(p), el('b', '', p + '%')); bars.append(row); });
      const best = r.list[0], of = {}, w = el('div', 'wrap two'), one = el('div'); r.list.forEach(x => { of[x.c] = x.percent; });
      // 가장 통하는 나라는 진한 분홍, 비교할 수 있는 다른 나라는 흐린 점
      one.append(el('p', 'lead', t('meT')), el('h1', 'giant', land(best.c)), WJ.map({ home: me.country, move: true, paint: c => (c === best.c ? 'a' : of[c] ? 'soft' : 'line'), tip: c => (of[c] ? land(c) + '  ' + of[c] + '%' : '') }));
      const two = el('div'); two.append(bars, el('p', 'note', t('meP'))); w.append(one, two); a.replaceChildren(w);
    } catch (e) { a.replaceChildren(el('p', 'warn', oops(e))); }
  }

  // ---------- 틀 ----------
  const VIEWS = { vote: voteView, hall: WJ.hallView, ask: askView, me: meView };
  function route() {
    const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'vote'; clearInterval(timer); turn++; document.body.dataset.view = name;
    Object.keys(VIEWS).forEach(k => { $(k).hidden = k !== name; });
    document.querySelectorAll('nav a').forEach(a => { if (a.hash === '#' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    VIEWS[name](); scrollTo(0, 0);
  }
  addEventListener('hashchange', route);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.body.dataset.view !== 'vote' || !$('vote').choose) return;
    const i = { ArrowLeft: 0, a: 0, 1: 0, ArrowRight: 1, b: 1, 2: 1 }[e.key]; if (i !== undefined) { e.preventDefault(); $('vote').choose(i); }
  });
  WJ.label(); WJ.note('in');
  // 처음 온 사람의 쿠키는 이 요청에서 한 번만 만들어집니다.
  api('/me').then(m => { setMe(m); route(); }, e => failed($('vote'), e, () => location.reload()));
}
