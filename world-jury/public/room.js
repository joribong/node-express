/* 모임용 실시간 방. 서버가 새 상태(S)를 보낼 때마다 화면을 다시 맞춥니다. 누르는 일은 모두 서버에 부탁하고, 화면은 서버가 보낸 상태만 그립니다. */
{
  'use strict';
  const { $, el, btn, api, state, num, words } = WJ, main = $('main');
  const HL = self.ROOM.host[state.lang] ? state.lang : 'en', G = self.ROOM.guest[state.lang], H = self.ROOM.host[HL];
  const g = (k, v) => WJ.fill(G[k], v), h = (k, v) => WJ.fill(H[k], v);
  // 이름은 어느 언어로든 적을 수 있어, 아랍어 이름이 앞뒤 글의 순서를 흩뜨리지 않게 감쌉니다.
  const who = x => '\u2068' + x + '\u2069';
  const oops = e => G[e.code] || H.errors[e.code] || WJ.oops(e);
  const code = (/^\/room\/(\w+)$/.exec(location.pathname) || ['', ''])[1].toUpperCase();
  // 영어로 대신 보여 주는 진행자 글은 글의 언어와 방향을 따로 알려 줍니다.
  const eng = n => { if (HL !== state.lang) { n.lang = 'en'; n.dir = 'ltr'; } return n; };
  const say = (tag, cls, k, v) => eng(el(tag, cls, h(k, v))), hbtn = (cls, k, fn, v) => eng(btn(cls, h(k, v), fn));
  const status = () => { const p = el('p', 'warn'); p.setAttribute('role', 'status'); return p; };
  const wrap = (cls, ...n) => { const w = el('div', 'box ' + cls); w.append(...n); return w; };
  WJ.label();

  // ---------- 질문 고르기 ----------
  function decks(sets) {
    const box = el('div', 'decks'), pick = (list, first) => { const f = el('fieldset'); list.forEach(([k, name], i) => { const l = el('label', 'chip'), r = el('input'); r.type = 'radio'; r.name = 'deck'; r.value = k; r.checked = first && !i; l.append(r, el('span', '', name)); f.append(l); }); return f; };
    const topics = words().topics, group = (k, f) => { const d = el('details'), s = say('summary', '', k); d.append(s, f); return d; };
    box.append(pick([['mix', topics.all], ...self.TOPICS.map(k => [k, topics[k]])], true), group('stories', pick(self.SERIES.map(s => ['s.' + s.id, s.t[state.lang]]))));
    const own = group('own', sets.length ? pick(sets.map(s => ['m.' + s.id, s.title])) : say('p', 'note', 'ownNote')), a = say('a', 'link', 'make'); a.href = '/make'; own.append(a); box.append(own);
    box.value = () => box.querySelector('input:checked').value; return box;
  }

  // ---------- 첫 화면 ----------
  async function home() {
    let info; try { info = await api('/room'); } catch (e) { return main.replaceChildren(wrap('', el('h1', '', oops(e)))); }
    const warn = status(), d = decks(info.sets), open = hbtn('go', 'open', async () => { open.disabled = true; try { location.href = '/room/' + (await api('/room', { body: { deck: d.value() } })).code; } catch (e) { warn.textContent = oops(e); open.disabled = false; } });
    const f = el('form', 'enter'), i = el('input', 'text'), b = el('button', 'sub', g('join')); i.id = 'number'; i.maxLength = 6; i.autocomplete = 'off'; i.autocapitalize = 'characters'; i.placeholder = g('code'); i.setAttribute('aria-label', g('code'));
    f.onsubmit = e => { e.preventDefault(); const x = i.value.trim().toUpperCase(); if (/^\w{6}$/.test(x)) location.href = '/room/' + x; else i.focus(); }; f.append(i, b);
    const plan = (name, price, text) => { const p = el('div', 'plan'); p.append(say('b', '', name)); if (price) p.append(el('strong', '', price)); p.append(text); return p; };
    const plans = el('div', 'plans_'); plans.append(plan('freeT', WJ.money(0), say('span', '', 'freeP', { n: info.free, h: info.hours })));
    if (info.pass) { const p = plan('passT', WJ.money(info.pass.price), say('span', '', 'passP', { n: info.pass.people, n0: info.free, h: info.pass.hours })); p.append(say('small', '', 'passBuy')); plans.append(p); }
    const w = wrap('home', say('h1', '', 'head'), say('p', 'lead', 'lead'), say('h2', '', 'deck'), d, open, warn);
    if (info.rooms.length) { const l = el('p', 'links'); info.rooms.forEach(r => { const a = el('a', '', r.code); a.href = '/room/' + r.code; l.append(a); }); w.append(say('h2', '', 'mine'), l); }
    w.append(say('h2', '', 'enter'), f, plans); main.replaceChildren(w);
  }

  // ---------- 방 ----------
  let S = null, drawn = '', stage = null, live = {}, note = null, paying = new URLSearchParams(location.search).get('paid') === '1', joining = false;
  const post = async (what, body) => { try { apply(await api('/room/' + code + '/' + what, { body: body || {} })); return true; } catch (e) { if (note) note.textContent = oops(e); return false; } };
  const from = () => ({ phase: S.phase, at: S.at, game: S.game });
  const titleOf = q => (q.art ? self.QUESTIONS.find(x => x.id === q.art).t[state.lang] : q.text);
  const faces = q => (q.art ? { art: q.art, sides: [0, 1] } : { sides: q.sides });
  function board(q, onPick) {
    const s = WJ.stage(faces(q), { title: titleOf(q), onPick });
    if (q.labels) s.cards.forEach((c, i) => { if (q.same) c.querySelector('.art').append(mark(i)); const l = el('span', 'label', q.labels[i]); l.dir = 'auto'; c.append(l); if (onPick) c.setAttribute('aria-label', q.labels[i]); });
    return s;
  }
  const mark = i => { const s = el('i', 'yn'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i ? 'M5 5l14 14M19 5L5 19' : 'M4 13l6 6L20 6'}"/></svg>`; return s; };

  // 같은 단계 안에서 사람 수만 바뀌면 숫자만 고칩니다. 화면을 통째로 다시 그리면 누르려던 단추가 사라지기 때문입니다.
  function apply(next) {
    if (S && (next.game < S.game || (next.game === S.game && ORDER(next) < ORDER(S)))) return; // 늦게 도착한 옛 상태
    S = next; const now = [S.game, S.phase, S.at, !!S.me, S.host, S.paid].join();
    $('code').hidden = false; $('code').textContent = code; $('code').title = g('code');
    if (paying && S.paid) { paying = false; history.replaceState(null, '', '/room/' + code); }
    if (now !== drawn) { drawn = now; joining = false; draw(); }
    update();
  }
  const ORDER = s => (s.phase === 'closed' ? 1e9 : s.phase === 'end' ? 1e8 : s.phase === 'lobby' ? -1 : s.at * 2 + (s.phase === 'show' ? 1 : 0));

  function draw() {
    live = {}; note = status(); stage = null; document.body.dataset.phase = S.phase;
    if (S.phase === 'closed') return main.replaceChildren(wrap('', el('h1', '', g('closed')), ...homeLink()));
    if (S.phase === 'lobby') return lobby();
    if (!S.me && !S.host) return main.replaceChildren(joinBox());
    if (S.phase === 'end') return ending();
    question();
  }
  const homeLink = () => { const a = el('a', 'link', WJ.t('vote')); a.href = '/'; return [a]; };
  function joinBox(small) {
    const f = el('form', 'join'), i = el('input', 'text'), b = el('button', small ? 'sub' : 'go', g('join')); i.id = 'nick'; i.maxLength = 20; i.placeholder = g('name'); i.setAttribute('aria-label', g('name')); i.autocomplete = 'nickname'; i.value = WJ.get('nick', '');
    f.onsubmit = async e => { e.preventDefault(); const name = i.value.trim(); if (!name) return i.focus(); b.disabled = true; WJ.set('nick', name); if (!await post('join', { name })) b.disabled = false; };
    if (small) { f.append(i, b); return f; }
    f.append(el('h1', '', g('title')), el('p', 'lead', g('about')), i, b, note); return wrap('', f);
  }
  const shareUrl = location.origin + '/room/' + code;
  const copy = (k, url) => { const b = hbtn('link', k, async () => { try { await navigator.clipboard.writeText(url()); b.textContent = h('copied'); setTimeout(() => { b.textContent = h(k); }, 1500); } catch { prompt(h(k), url()); } }); return b; };

  function lobby() {
    if (!S.host) {
      if (!S.me) return main.replaceChildren(joinBox());
      live.count = el('p', 'note'); return main.replaceChildren(wrap('center', el('h1', '', S.me.name), el('p', 'lead', g('wait')), live.count));
    }
    const qr = el('img', 'qr'), left = el('div', 'invite'), right = el('div', 'who_'); qr.src = '/room/' + code + '/qr.svg'; qr.alt = shareUrl; qr.width = qr.height = 320;
    left.append(say('h1', '', 'scan'), qr, el('p', 'big', code), say('p', 'note', 'or', { u: location.host + '/room' }), copy('link', () => shareUrl));
    live.count = eng(el('h2')); live.names = el('div', 'names'); live.full = el('div', 'grow');
    live.start = hbtn('go', 'start', () => post('go', from())); right.append(live.count, live.names, live.full);
    if (!S.me) { const m = el('div', 'metoo'); m.append(say('p', 'note', 'meToo'), joinBox(true)); right.append(m); }
    right.append(live.start, note, manage()); main.replaceChildren(wrap('lobby', left, right));
  }
  function manage() {
    const d = el('details'); d.append(say('summary', '', 'settings')); live.until = eng(el('p', 'note')); d.append(live.until, copy('keyLink', () => shareUrl + '#' + S.key), say('p', 'note', 'keyNote')); return d;
  }
  function grow() {
    const box = live.full; if (!box) return; const rows = [];
    if (S.paid) rows.push(say('p', 'note', 'paid', { n: S.cap }));
    else if (paying) rows.push(say('p', 'gain', 'paying'));
    else {
      if (S.people >= S.cap && S.missed) rows.push(say('p', 'warn', 'full'));
      if (S.pass) rows.push(hbtn('sub', 'buy', async e => { e.target.disabled = true; try { location.href = (await api('/room/' + code + '/buy', { method: 'POST' })).url; } catch (x) { note.textContent = oops(x); e.target.disabled = false; } }, { n: S.pass.people, p: WJ.money(S.pass.price) }), say('p', 'note', 'buyNote', { d: S.pass.days, n0: S.free }));
    }
    const sign = [S.paid, paying, S.people >= S.cap && S.missed, !!S.pass].join(); if (box.dataset.sign !== sign) { box.dataset.sign = sign; box.replaceChildren(...rows); }
  }

  function question() {
    const open = S.phase === 'ask', q = S.q, w = el('div', 'play'), foot = el('div', 'under'), at = S.at, game = S.game;
    stage = board(q, S.me && open ? async (i, e) => {
      if (S.me.pick === i || S.phase !== 'ask') return; const was = S.me.pick; S.me.pick = i; WJ.burst(stage.cards[i], e); if (navigator.vibrate) navigator.vibrate(12); note.textContent = ''; update();
      try { await api('/room/' + code + '/pick', { body: { game, at, side: i } }); } catch (x) { if (S.at === at && S.phase === 'ask') { S.me.pick = was; update(); } note.textContent = oops(x); }
    } : null);
    live.count = el('p', 'note'); live.say = el('p', 'say'); live.say.setAttribute('role', 'status');
    foot.append(live.say, live.count);
    if (S.phase === 'show') {
      const [a, b] = S.result, n = a + b; if (S.me && S.me.pick !== null) stage.mine(S.me.pick); stage.score(a, b, true);
      stage.cards.forEach((c, i) => c.append(el('span', 'ppl', WJ.t('votes', { n: num(S.result[i]) }))));
      live.say.textContent = !S.me ? '' : S.me.pick === null ? g('missed') : g('with', { p: Math.round(S.result[S.me.pick] / n * 100) });
      if (S.world !== undefined && S.world !== null) foot.append(el('p', 'world', g('world', { a: S.world, b: 100 - S.world })));
    }
    if (S.host) { live.go = hbtn('go', open ? 'show' : S.at + 1 < S.of ? 'next' : 'finish', () => post('go', from())); foot.append(live.go); }
    foot.append(note); w.append(el('p', 'step', g('q', { n: S.at + 1, m: S.of })), stage, foot); main.replaceChildren(w); scrollTo(0, 0);
  }

  function ending() {
    const w = wrap('ending', el('h1', '', g('end'))), n = x => x.result[0] + x.result[1], gap = x => Math.abs(x.result[0] - x.result[1]) / n(x), list = S.list.filter(n);
    if (S.me && S.me.near) { w.append(el('p', 'say', g('near', { name: who(S.me.near.name), n: S.me.near.same, m: S.me.near.of }))); if (S.me.far) w.append(el('p', 'lead', g('far', { name: who(S.me.far.name), n: S.me.far.same, m: S.me.far.of }))); }
    if (S.host && S.best) { const b = el('div', 'best'); b.append(say('h2', '', 'best'), eng(el('p', 'say', h('bestP', { a: who(S.best.names[0]), b: who(S.best.names[1]), n: S.best.same, m: S.best.of })))); w.append(b); }
    const show = (k, x) => { const s = el('section', 'one_'); if (k) s.append(say('h2', '', k)); const b = board(x.q); b.classList.add('flat'); b.score(...x.result); const p = S.me && S.me.picks[S.list.indexOf(x)]; if (p === 0 || p === 1) b.mine(p); s.append(b); return s; };
    if (S.host && list.length > 1) { const s = [...list].sort((a, b) => gap(a) - gap(b)), two = el('div', 'two_'); if (n(list[0]) > 1) two.append(show('split', s[0])); if (gap(s.at(-1)) === 1 && n(s.at(-1)) > 1) two.append(show('one', s.at(-1))); w.append(two); }
    if (S.host) { live.full = el('div', 'grow'); const again = el('div', 'again'), slot = el('div'); again.append(say('h2', '', 'more'), slot); api('/room').then(i => { const d = decks(i.sets); slot.append(d, hbtn('go', 'start', () => post('deck', { deck: d.value() }))); }, e => { note.textContent = oops(e); }); w.append(again, live.full, note, manage()); }
    else w.append(el('p', 'note', g('again')));
    const all = el('div', 'all'); S.list.forEach(x => all.append(show('', x))); w.append(all, credits(), ...(S.host ? [] : homeLink())); main.replaceChildren(w); scrollTo(0, 0);
  }
  function credits() {
    const d = el('details'), p = el('p', 'note'), seen = new Set(); p.dir = 'ltr'; d.append(eng(el('summary', '', h('credit'))), p);
    const add = (name, page, lic) => { if (seen.has(page)) return; if (seen.size) p.append(', '); seen.add(page); const a = (x, u) => { const l = el('a', '', x); l.href = u; l.target = '_blank'; l.rel = 'noopener'; return l; }; p.append(a(name, page), ' / ', /unsplash/.test(lic) ? 'Unsplash' : a('CC BY 2.0', lic)); };
    S.list.forEach(({ q }) => { if (q.art) (self.PHOTOS[q.art] || []).forEach(x => add(...x)); else q.sides.forEach(s => { const m = self.MAKE_PHOTOS[(/\/make\/p\/(\w+)\.jpg$/.exec(s) || [])[1]]; if (m) add(m[2], m[3], m[4] || 'unsplash'); }); });
    p.append(' (cropped)'); return seen.size ? d : '';
  }

  function update() {
    if (S.phase === 'lobby') {
      if (live.count) live.count.textContent = S.host ? (S.people ? h('joined', { n: num(S.people) }) : h('none')) + ' / ' + h('people', { n: num(S.cap) }) : num(S.people) + ' / ' + num(S.cap);
      if (live.start) live.start.disabled = !S.people;
      if (live.names) live.names.replaceChildren(...S.names.map(x => { const b = btn('nick', undefined, () => { if (b.dataset.sure) return post('kick', { no: x.no }); b.dataset.sure = 1; b.firstChild.textContent = h('kick', { name: who(x.name) }); }), s = el('bdi', '', x.name); b.append(s); b.setAttribute('aria-label', h('kick', { name: who(x.name) })); return b; }));
    }
    if (S.phase === 'ask' && stage) {
      live.count.textContent = g('count', { n: num(S.answered), m: num(S.people) });
      if (S.me) { stage.classList.toggle('picked_', S.me.pick !== null); stage.cards.forEach((c, i) => { c.classList.toggle('on_', S.me.pick === i); c.setAttribute('aria-pressed', String(S.me.pick === i)); }); live.say.textContent = g(S.me.pick === null ? 'pick' : 'sent'); }
      if (live.go) live.go.classList.toggle('ready', S.people > 0 && S.answered >= S.people);
    }
    if (live.until) live.until.textContent = h('until', { t: new Date(S.closesAt).toLocaleString(HL, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) });
    if (S.host) grow();
  }

  // ---------- 시작 ----------
  async function begin() {
    const key = location.hash.slice(1);
    try {
      if (key) { history.replaceState(null, '', location.pathname + location.search); apply(await api('/room/' + code + '/host', { body: { key } })); } else apply(await api('/room/' + code));
    } catch (e) { return main.replaceChildren(wrap('', el('h1', '', oops(e)), (() => { const a = el('a', 'go', g('title')); a.href = '/room'; return a; })())); }
    listen();
  }
  // 브라우저가 끊긴 연결을 스스로 다시 잇습니다. 이어지지 않는 동안에는 3초마다 직접 물어봅니다.
  function listen() {
    const s = new EventSource('/api/room/' + code + '/live'); let poll = 0;
    const ask = async () => { try { apply(await api('/room/' + code)); } catch (e) { if (e.code === 'gone') { clearInterval(poll); s.close(); main.replaceChildren(wrap('', el('h1', '', oops(e)))); } } };
    s.onopen = () => { clearInterval(poll); poll = 0; };
    s.onmessage = e => apply(JSON.parse(e.data));
    s.onerror = () => { if (!poll) poll = setInterval(ask, 3000); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
  }
  code ? begin() : home();
}
