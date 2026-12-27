/* 세계 배심원 체험판 화면. 모든 기록과 사진은 이 브라우저에만 저장됩니다. */
{
  'use strict';
  const KEY = 'world-jury.v1', GOAL = 10, J = window.Jury, Q = window.QUESTIONS, W = window.WORDS;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 저장 ----------
  const guess = () => {
    const zone = { 'Asia/Seoul': 'KR', 'Asia/Tokyo': 'JP', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Jakarta': 'ID', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Africa/Lagos': 'NG', 'America/Mexico_City': 'MX', 'America/Sao_Paulo': 'BR' }[Intl.DateTimeFormat().resolvedOptions().timeZone];
    const region = (navigator.language.split('-')[1] || '').toUpperCase();
    return zone || (J.COUNTRIES.includes(region) ? region : navigator.language.startsWith('ko') ? 'KR' : 'US');
  };
  const fresh = () => ({ votes: {}, pos: 0, total: 0, tickets: 1, posts: [], draft: { a: '', b: '', cat: 'any' }, country: guess(), lang: W[navigator.language.slice(0, 2)] ? navigator.language.slice(0, 2) : 'en' });
  let S = fresh();
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  if (!W[S.lang]) S.lang = 'en';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); return true; } catch { return false; } };

  const t = (k, v = {}) => W[S.lang][k].replace(/\{(\w+)\}/g, (_, x) => v[x]);
  const land = c => { try { return new Intl.DisplayNames([S.lang], { type: 'region' }).of(c); } catch { return c; } };
  const toTicket = () => GOAL - S.total % GOAL;

  // ---------- 두 그림 ----------
  // sides: [A, B] 각각 SVG 글자열이거나 사진 주소(data:)
  function duo(sides, onPick) {
    const box = el('div', 'duo');
    box.cards = sides.map((s, i) => {
      const c = onPick ? btn('pick', undefined, () => onPick(i)) : el('div', 'pick'), art = el('span', 'art');
      if (s.startsWith('<svg')) art.innerHTML = s; else { const im = el('img'); im.src = s; im.alt = ''; art.append(im); }
      c.append(art, el('b', 'tag', 'AB'[i]), el('strong', 'pc'));
      if (onPick) c.setAttribute('aria-label', 'AB'[i]);
      box.append(c);
      return c;
    });
    box.percent = r => box.cards.forEach((c, i) => { c.querySelector('.pc').textContent = (i ? 100 - r.percentA : r.percentA) + '%'; });
    return box;
  }

  // ---------- 배심원 100명 ----------
  // A는 왼쪽부터, B는 오른쪽부터 채워져 가운데에서 만납니다.
  function jury(id, sorted) {
    const box = el('div', 'jury'), end = J.tally(id), rest = J.COUNTRIES.filter(c => c !== S.country);
    if (sorted) rest.sort((x, y) => end.by[y].a - end.by[x].a);
    const list = [S.country, ...rest].map(c => {
      const row = el('div', 'row' + (c === S.country ? ' home' : '')), dots = el('span', 'dots'), people = Array.from({ length: J.EACH }, () => el('i'));
      dots.append(...people); dots.setAttribute('aria-hidden', 'true');
      const name = el('span', 'land', land(c)), n = el('span', 'n');
      row.append(name, dots, n); box.append(row);
      return { c, people, n };
    });
    box.fill = count => {
      const r = J.tally(id, count);
      list.forEach(({ c, people, n }) => {
        const v = r.by[c];
        people.forEach((p, i) => { p.className = i < v.a ? 'a' : i >= J.EACH - v.b ? 'b' : ''; });
        n.textContent = v.a + ':' + v.b;
      });
      return r;
    };
    return box;
  }

  // ---------- 투표 ----------
  let running = 0;
  function voteView() {
    const v = $('vote'), q = Q[S.pos]; v.textContent = ''; v.className = 'view'; running++;
    if (!q) {
      const e = el('div', 'end'); e.append(el('h1', '', t('endT')), el('p', '', t('endP')));
      const r = el('div', 'btns'); r.append(btn('go', t('ask'), () => { location.hash = 'ask'; }), btn('sub', t('again'), () => { S.pos = 0; save(); voteView(); }));
      e.append(r); v.append(e); return;
    }
    v.classList.add('open');
    const d = duo([q.a, q.b], choose); v.append(el('h1', '', q.t[S.lang]), d);
    v.choose = choose;
    let picked = false;
    function choose(i) {
      if (picked) return; picked = true; v.choose = null;
      S.votes[q.id] = i; S.total++; S.pos++;
      const gain = S.total % GOAL === 0; if (gain) S.tickets++;
      save(); meter();
      v.classList.replace('open', 'shown');
      d.cards.forEach((c, k) => { c.disabled = true; if (k === i) { c.classList.add('mine'); c.append(el('em', '', t('mine'))); } });
      const people = jury(q.id, true), say = el('p', 'say'), next = btn('go', t('next'), () => { voteView(); scrollTo(0, 0); });
      say.setAttribute('role', 'status');
      const side = el('div', 'panel'); side.append(say, people);
      if (gain) side.append(el('p', 'gain', t('gain')));
      side.append(next, el('p', 'note', t('trial'))); v.append(side);
      next.focus({ preventScroll: true });
      // 표가 1초 동안 차오릅니다.
      const mine = ++running, began = performance.now();
      const finish = () => { const r = people.fill(); d.percent(r); say.textContent = t('same', { n: i ? r.b : r.a }); };
      if (calm) return finish();
      const tick = now => {
        if (mine !== running) return;
        const n = Math.floor((now - began) / 1000 * J.SIZE);
        if (n >= J.SIZE) return finish();
        d.percent(people.fill(Math.max(1, n))); requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  // ---------- 묻기 ----------
  let timer = 0;
  function askView() {
    const v = $('ask'); v.textContent = ''; clearInterval(timer);
    const form = el('div', 'form'), slots = el('div', 'slots'), warn = el('p', 'warn'); warn.setAttribute('role', 'status');
    form.append(el('h1', '', t('askT')), el('p', '', t('askP')), slots);
    ['a', 'b'].forEach((k, i) => {
      const s = el('label', 'slot ' + k), input = el('input'); input.type = 'file'; input.accept = 'image/*'; input.id = 'photo-' + k;
      const paint = () => { s.querySelectorAll('img').forEach(x => x.remove()); s.classList.toggle('has', !!S.draft[k]); if (S.draft[k]) { const im = el('img'); im.src = S.draft[k]; im.alt = ''; s.prepend(im); } say.textContent = S.draft[k] ? t('change') : t('add'); };
      const say = el('span', 'add'); s.append(el('b', 'tag', 'AB'[i]), say, input);
      input.onchange = async () => {
        const f = input.files[0]; if (!f) return; warn.textContent = '';
        try { S.draft[k] = await shrink(f); if (!save()) warn.textContent = t('big'); } catch { warn.textContent = t('bad'); }
        input.value = ''; paint(); ready();
      };
      paint(); slots.append(s);
    });
    const cats = el('fieldset'); cats.append(el('legend', '', t('about')));
    Object.entries(W[S.lang].cats).forEach(([k, name]) => {
      const l = el('label', 'chip'), r = el('input'); r.type = 'radio'; r.name = 'cat'; r.id = 'cat-' + k; r.checked = S.draft.cat === k; r.onchange = () => { S.draft.cat = k; save(); };
      l.append(r, el('span', '', name)); cats.append(l);
    });
    const go = btn('go', '', () => {
      if (!S.tickets) { location.hash = 'vote'; return; }
      const p = { id: 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), a: S.draft.a, b: S.draft.b, cat: S.draft.cat, at: Date.now() };
      S.tickets--; S.posts.unshift(p); S.draft = { a: '', b: '', cat: 'any' };
      const kept = save(); meter(); askView(); if (!kept) $('ask').querySelector('.warn').textContent = t('big');
      $('ask').querySelector('.posts').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    });
    function ready() {
      const full = S.draft.a && S.draft.b;
      go.disabled = S.tickets > 0 && !full;
      go.textContent = !S.tickets ? t('noTicket', { n: toTicket() }) : full ? t('go') : t('need');
    }
    ready(); form.append(cats, warn, go, el('p', 'note', t('keep'))); v.append(form);

    if (S.posts.length) {
      const wrap = el('div', 'posts'); wrap.append(el('h2', '', t('mineT')));
      const live = S.posts.map(p => {
        const box = el('article', 'post'), d = duo([p.a, p.b]), people = jury(p.id, false), head = el('p', 'state'), say = el('p', 'say'), kill = btn('sub small', t('del'), () => {
          if (kill.dataset.sure) { S.posts = S.posts.filter(x => x !== p); save(); askView(); } else { kill.dataset.sure = 1; kill.textContent = t('sure'); }
        });
        say.setAttribute('role', 'status');
        const side = el('div', 'panel'); side.append(head, say, people, kill); box.append(d, side); wrap.append(box);
        let last = -1;
        return () => {
          const n = J.arrivedAt(Date.now() - p.at); if (n === last) return n < J.SIZE; last = n;
          const r = people.fill(n);
          if (n) d.percent(r);
          head.textContent = W[S.lang].cats[p.cat] + ' · ' + (n < J.SIZE ? t('live', { n }) : t('done'));
          head.classList.toggle('on', n < J.SIZE);
          if (n >= J.SIZE) say.textContent = r.a === r.b ? t('tie') : t('win', { n: Math.max(r.percentA, 100 - r.percentA), x: r.a > r.b ? 'A' : 'B' });
          return n < J.SIZE;
        };
      });
      wrap.append(el('p', 'note', t('trial'))); v.append(wrap);
      const tick = () => { if (!live.map(f => f()).some(Boolean)) clearInterval(timer); };
      timer = setInterval(tick, 200); tick();
    }
  }
  // 사진을 긴 변 640px로 줄입니다. 위치 정보 같은 숨은 정보도 이때 사라집니다.
  function shrink(file) {
    return new Promise((ok, no) => {
      const u = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = () => { URL.revokeObjectURL(u); no(new Error('image')); };
      im.src = u;
    });
  }

  // ---------- 나 ----------
  function meView() {
    const v = $('me'), r = J.closeness(S.votes), need = 5 - r.count; v.textContent = '';
    const a = el('div', 'close');
    if (need > 0) {
      a.append(el('h1', '', t('meE')), el('p', '', t('few', { n: need })), btn('go', t('toVote'), () => { location.hash = 'vote'; }));
    } else {
      a.append(el('h1', '', t('meT', { c: land(r.list[0].c) })), el('p', '', t('meP', { n: r.count })));
      const bars = el('div', 'bars');
      [...r.list.map((x, i) => [land(x.c), x.percent, i ? '' : 'first']), [t('world'), r.world, 'all']].forEach(([name, p, cls]) => {
        const row = el('div', 'bar ' + cls), track = el('span', 'track'), f = el('i'); f.style.width = p + '%'; track.append(f); row.append(el('span', '', name), track, el('b', '', p + '%')); bars.append(row);
      });
      a.append(bars, el('p', 'note', t('trial')));
    }
    const s = el('div', 'set'); s.append(el('h2', '', t('set')));
    const pick = (id, label, options, value, fn) => { const l = el('label', 'field'), x = el('select'); x.id = id; options.forEach(([k, n]) => { const o = el('option', '', n); o.value = k; x.append(o); }); x.value = value; x.onchange = () => fn(x.value); l.append(el('span', '', label), x); s.append(l); };
    pick('country', t('country'), J.COUNTRIES.map(c => [c, land(c)]), S.country, c => { S.country = c; save(); meView(); });
    pick('lang', t('lang'), [['ko', '한국어'], ['en', 'English'], ['es', 'Español'], ['ja', '日本語']], S.lang, l => { S.lang = l; save(); shell(); meView(); $('lang').focus(); });
    const wipe = btn('sub small', t('wipe'), () => {
      if (!wipe.dataset.sure) { wipe.dataset.sure = 1; wipe.textContent = t('wiped'); return; }
      const { lang, country } = S; S = { ...fresh(), lang, country }; try { localStorage.removeItem(KEY); } catch {} save(); shell(); meView(); scrollTo(0, 0);
    });
    s.append(wipe); v.append(a, s);
  }

  // ---------- 틀 ----------
  function meter() {
    $('pips').innerHTML = '<i></i>'.repeat(GOAL);
    [...$('pips').children].forEach((p, i) => { p.className = i < S.total % GOAL ? 'on' : ''; });
    $('count').textContent = S.total % GOAL + '/' + GOAL; $('left').textContent = t('left', { n: toTicket() }); $('tickets').textContent = t('ticket') + ' ' + S.tickets;
  }
  function shell() {
    document.documentElement.lang = S.lang; document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t(n.dataset.t); }); meter();
  }
  const VIEWS = { vote: voteView, ask: askView, me: meView };
  function route() {
    const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'vote';
    clearInterval(timer); running++;
    document.body.dataset.view = name;
    Object.keys(VIEWS).forEach(k => { $(k).hidden = k !== name; });
    document.querySelectorAll('nav a').forEach(a => { if (a.hash === '#' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    VIEWS[name](); scrollTo(0, 0);
  }
  addEventListener('hashchange', route);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.body.dataset.view !== 'vote' || !$('vote').choose) return;
    const i = { ArrowLeft: 0, a: 0, 1: 0, ArrowRight: 1, b: 1, 2: 1 }[e.key]; if (i !== undefined) { e.preventDefault(); $('vote').choose(i); }
  });
  shell(); route();
}
