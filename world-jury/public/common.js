/* 모든 화면이 같이 쓰는 도구: 언어, 나라, 서버 요청, 사진 줄이기, 막대 */
const WJ = (() => {
  'use strict';
  const W = self.WORDS;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem('wj.' + k)) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem('wj.' + k, JSON.stringify(v)); } catch {} };

  const ask = new URLSearchParams(location.search).get('l');
  const state = { calm: matchMedia('(prefers-reduced-motion: reduce)').matches, lang: self.pickLang([get('lang'), ask, ...navigator.languages]) };
  const mark = () => { document.documentElement.lang = state.lang; document.documentElement.dir = self.dirOf(state.lang); }; mark();
  const words = () => W[state.lang];
  const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const t = (k, v) => fill(k.startsWith('hall.') ? words().hall[k.slice(5)] : words()[k] ?? W.en[k], v);
  // 화면의 %와 점수가 모두 0-9 숫자라서, 아랍어의 숫자와 날짜도 같은 숫자로 맞춥니다.
  const local = () => state.lang + '-u-nu-latn';
  const num = n => n.toLocaleString(local());
  const day = d => new Date(d).toLocaleDateString(local(), { year: 'numeric', month: 'long', day: 'numeric' });
  const money = cents => new Intl.NumberFormat(local(), { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 0 }).format(cents / 100);

  // ---------- 나라 ----------
  const COUNTRIES = 'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW'.split(' ');
  // 기기의 시간대로 나라를 짐작합니다. 위치 권한은 쓰지 않고, 설정에서 바꿀 수 있습니다.
  const guess = () => {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const hit = COUNTRIES.find(c => { const l = new Intl.Locale('und-' + c); return (l.getTimeZones ? l.getTimeZones() : l.timeZones || []).includes(zone); });
      if (hit) return hit;
    } catch {}
    const region = (navigator.language.split('-')[1] || '').toUpperCase();
    return COUNTRIES.includes(region) ? region : 'ZZ';
  };
  let known; const country = () => known || (known = get('country') || guess());
  const land = c => { if (c === 'ZZ') return t('others'); try { return new Intl.DisplayNames([state.lang], { type: 'region' }).of(c); } catch { return c; } };
  const lands = () => COUNTRIES.map(c => [c, land(c)]).sort((a, b) => a[1].localeCompare(b[1], state.lang));

  // ---------- 온 곳 ----------
  // 어디에서 왔는지 큰 갈래 하나로만 줄여 이 탭에서만 기억합니다. 주소에 ?from=reddit 처럼 적으면 그 이름을 씁니다.
  const HOSTS = [['search', /(^|\.)(google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|daum)\.|(^|\.)search\.naver\./], ['kakao', /kakao/], ['instagram', /instagram\./], ['facebook', /facebook\.|(^|\.)fb\./], ['threads', /threads\./], ['x', /(^|\.)(x|twitter)\.com$|^t\.co$/], ['reddit', /reddit\./], ['youtube', /youtube\.|youtu\.be/], ['tiktok', /tiktok\./], ['hackernews', /news\.ycombinator\./], ['geeknews', /hada\.io/]];
  const tab = (k, v) => { try { if (v === undefined) return sessionStorage.getItem('wj.' + k); sessionStorage.setItem('wj.' + k, v); } catch {} return null; };
  const from = (() => {
    const here = new URL(location.href), said = here.searchParams.get('from'); let host = ''; try { host = new URL(document.referrer).host; } catch {}
    // 이 주소를 다시 복사해 보내도 온 곳이 섞이지 않게 표시를 지웁니다.
    if (said) { here.searchParams.delete('from'); history.replaceState(history.state, '', here); }
    const old = tab('from'), hit = said || old || (!host || host === location.host ? 'direct' : (HOSTS.find(([, r]) => r.test(host)) || ['other'])[0]);
    if (hit !== old) tab('from', hit); return encodeURIComponent(hit).slice(0, 20);
  })();
  // 한 탭에서 한 일마다 한 번만 셉니다. 못 세어도 화면은 그대로입니다.
  const noted = new Set();
  const note = step => { if (noted.has(step) || tab('did.' + step)) return; noted.add(step); tab('did.' + step, 1); api('/visit', { body: { step } }).catch(() => {}); };

  // ---------- 서버 ----------
  async function api(path, { method, body, headers } = {}) {
    let res;
    try {
      res = await fetch('/api' + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'X-Country': country(), 'X-From': from, ...(body && { 'Content-Type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    } catch { throw Object.assign(new Error('net'), { code: 'net' }); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(j.error), { code: j.error || 'server' });
    return j;
  }
  const oops = e => { if (!e.code) console.error(e); return words().errors[e.code] || words().errors.server; };

  // 올리기 전에 사진을 줄입니다. 위치 정보 같은 숨은 정보도 이때 사라집니다.
  function shrink(file) {
    return new Promise((ok, no) => {
      const u = URL.createObjectURL(file), im = new Image(), bad = () => { URL.revokeObjectURL(u); no(Object.assign(new Error('photo'), { code: 'photo' })); };
      im.onload = () => {
        if (im.naturalWidth < 100 || im.naturalHeight < 100) return bad();
        const k = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(100, Math.round(im.naturalWidth * k)); c.height = Math.max(100, Math.round(im.naturalHeight * k));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.85));
      };
      im.onerror = bad; im.src = u;
    });
  }

  // ---------- 사진 카드 두 장 ----------
  // 크게 나눈 두 편 대신, 내가 고른 카드에는 채운 하트(mine), 다른 카드에는 빈 하트(other)를 붙입니다.
  // 내 선택이 없는 화면(내 질문, 보고서)에서는 카드 아래 색 표시가 막대의 색과 짝이 됩니다. letters: 글에서 A와 B로 부르는 보고서에만 씁니다.
  const HEART = 'M12 21C5 15.5 2 12 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 4-3 7.5-10 13z';
  const heart = cls => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', cls); p.setAttribute('d', HEART); s.append(p); return s; };
  // 누른 자리에서 하트가 날아오릅니다.
  function burst(card, e) {
    if (state.calm) return;
    const r = card.getBoundingClientRect(), tap = e && e.detail, x = tap ? e.clientX : r.left + r.width / 2, y = tap ? e.clientY : r.top + r.height / 2;
    for (let i = 0; i < 9; i++) { const h = heart('fly'), a = -Math.PI * (0.1 + i / 10); h.style.cssText = `left:${x - 13}px;top:${y - 13}px;--x:${Math.cos(a) * (70 + i % 3 * 26)}px;--y:${Math.sin(a) * (80 + i % 4 * 24)}px;--r:${(i - 4) * 9}deg`; h.onanimationend = () => h.remove(); document.body.append(h); }
  }
  // 화면 배치가 바뀔 때 카드가 있던 자리에서 새 자리로 미끄러집니다.
  function glide(cards, change) {
    const was = cards.map(c => c.getBoundingClientRect()); change(); if (state.calm) return;
    cards.forEach((c, i) => { const r = c.getBoundingClientRect(), o = was[i]; if (!r.width || !o.width) return; c.animate([{ transform: `translate(${o.left + o.width / 2 - r.left - r.width / 2}px, ${o.top + o.height / 2 - r.top - r.height / 2}px) scale(${o.width / r.width})` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2, 1.1, .4, 1)' }); });
  }
  function stage(q, { title, paid, onPick, story, letters, today } = {}) {
    const art = q.art && self.QUESTIONS.find(x => x.id === q.art), box = el('div', 'stage' + (title ? '' : ' flat')), pair = el('div', 'pair');
    box.cards = q.sides.map((s, i) => {
      const c = onPick ? btn('pick ' + 'ab'[i], undefined, e => onPick(i, e)) : el('div', 'pick ' + 'ab'[i]), a = el('span', 'art'), cap = el('span', 'cap'), pc = el('b', 'pc');
      const src = art ? self.artUrl(art, s) : s;
      if (!src) a.innerHTML = s ? art.b : art.a; else { const im = el('img'); im.src = src; im.alt = ''; im.draggable = false; a.append(im); }
      if (onPick) a.append(heart('cue'));
      cap.append(el('i', 'mark'), ...(letters ? [el('b', 'letter', 'AB'[i])] : []), pc); c.append(a, cap); if (onPick) c.setAttribute('aria-label', t(i ? 'right_' : 'left_'));
      return c;
    });
    if (title) {
      const band = el('div', 'band'), h = el('h1', title.length > 48 ? 'long' : '', title);
      if (story) { const p = el('p', 'story'), steps = el('span', 'steps'); steps.setAttribute('role', 'img'); steps.setAttribute('aria-label', story.at + 1 + ' / ' + story.of); for (let i = 0; i < story.of; i++) steps.append(el('i', i < story.at ? 'did' : i === story.at ? 'now' : '')); p.append(el('span', '', story.name), steps); band.append(p); }
      if (today) band.append(el('p', 'story', t('day_today'))); band.append(h); if (paid) band.append(el('span', 'paid', t('paid'))); box.append(band);
    }
    pair.append(...box.cards); box.append(pair);
    box.score = (x, y, move) => {
      const p = share(x, y); if (p === null) return;
      const show = v => box.cards.forEach((c, i) => { c.querySelector('.pc').textContent = (i ? 100 - v : v) + '%'; });
      box.classList.add('scored');
      if (!move || state.calm) return show(p);
      const began = performance.now(), run = now => { const k = Math.min(1, Math.max(0, now - began) / 800); show(Math.round(50 + (p - 50) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(run); }; run(began);
    };
    box.mine = i => { box.classList.add('chosen'); box.cards.forEach((c, k) => { c.classList.add(k === i ? 'mine' : 'other'); c.append(el('small', 'who', t(k === i ? 'mine' : 'other_'))); }); };
    return box;
  }
  const share = (x, y) => (x + y ? Math.round(x / (x + y) * 100) : null);
  // 하트 열 개 가운데 p%만큼 채웁니다.
  const meter = p => { const m = el('span', 'meter'), i = el('i'); i.style.width = (p || 0) + '%'; m.append(i); return m; };
  // 내 선택이 없을 때 쓰는 두 색 막대. 왼쪽 사진, 오른쪽 사진 순서입니다.
  function split(x, y) {
    const s = el('span', 'split'), p = share(x, y); s.title = x + ' : ' + y;
    if (p === null) return s;
    [['a', x], ['b', y]].forEach(([c, n]) => { if (n) { const i = el('i', c); i.style.flexGrow = n; s.append(i); } });
    return s;
  }
  // 사진 두 장 고르기. 투표 화면과 같은 무대에 올립니다. draft = {a, b}
  // 눌러서 고르기, 끌어다 놓기, 붙여넣기가 모두 put 하나로 모입니다.
  let board; // 지금 화면에 있는 사진 칸. 끌어다 놓기와 붙여넣기는 화면 전체에서 받습니다.
  function slots(draft, changed, warn, title) {
    const box = el('div', 'stage slots' + (title ? '' : ' flat')), pair = el('div', 'pair'), cells = {}, turn = { a: 0, b: 0 }, busy = { a: false, b: false };
    let last = 'a';
    // 안내 글은 사진 칸 아래에 있어, 화면 밖이면 보이게 내립니다.
    const sorry = () => { warn.textContent = t('bad'); warn.scrollIntoView({ block: 'nearest' }); };
    const put = async (k, file) => {
      const my = ++turn[k]; last = k; busy[k] = true; warn.textContent = '';
      let url; try { url = await shrink(file); } catch {}
      if (my !== turn[k]) return; // 그사이 같은 칸에 다른 사진을 넣었습니다.
      busy[k] = false; if (url) draft[k] = url; else sorry();
      cells[k].paint(); changed();
    };
    ['a', 'b'].forEach((k, i) => {
      const s = el('label', 'pick slot ' + k), input = el('input'), say = el('span', 'add'); input.type = 'file'; input.accept = 'image/*'; input.id = 'photo-' + k;
      const paint = () => {
        s.querySelectorAll('img').forEach(x => x.remove()); s.classList.toggle('has', !!draft[k]);
        if (draft[k]) { const im = el('img'); im.src = draft[k]; im.alt = ''; im.draggable = false; s.prepend(im); }
        say.textContent = draft[k] ? t('change') : t('add');
        if (!draft[k]) say.append(el('small', 'how', t('drop', { k: /Mac/.test(navigator.platform) ? '⌘V' : 'Ctrl+V' })));
      };
      const plus = heart('put'), cross = document.createElementNS('http://www.w3.org/2000/svg', 'path'); cross.setAttribute('d', 'M12 8v7M8.5 11.5h7'); plus.append(cross); input.setAttribute('aria-label', t(i ? 'right_' : 'left_') + ', ' + t('add')); s.append(plus, say, input); cells[k] = { s, paint };
      input.onchange = () => { const f = input.files[0]; if (f) put(k, f); input.value = ''; };
      paint(); pair.append(s);
    });
    if (title) { const band = el('div', 'band'); band.append(el('h1', '', title)); box.append(band); } box.append(pair);
    const other = k => (k === 'a' ? 'b' : 'a'), free = k => !draft[k] && !busy[k];
    board = {
      on: () => box.isConnected && box.getClientRects().length > 0,
      at: node => ['a', 'b'].find(k => cells[k].s.contains(node)),
      mark: k => ['a', 'b'].forEach(x => cells[x].s.classList.toggle('drop', x === k)),
      // 놓은 칸이 있으면 그 칸, 없으면 빈칸부터 채웁니다. 둘 다 찼으면 가리키고 있는 칸이나 마지막에 넣은 칸을 바꿉니다.
      spot: k => k || ['a', 'b'].find(free) || ['a', 'b'].find(x => cells[x].s.matches(':hover, :focus-within')) || last,
      take(files, k) {
        const pics = files.filter(f => f.type.startsWith('image/')).slice(0, 2);
        if (!pics.length) return sorry();
        const to = pics.length > 1 ? k || 'a' : board.spot(k);
        pics.forEach((f, i) => put(i ? other(to) : to, f));
      }
    };
    return box;
  }
  // 칸 밖에 놓아도 브라우저가 사진 파일을 열어 버리지 않게 화면 전체에서 막습니다.
  const carries = e => board && board.on() && [...e.dataTransfer.types].some(x => x === 'Files' || x === 'text/uri-list');
  addEventListener('dragover', e => { if (!carries(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; board.mark(board.spot(board.at(e.target))); });
  addEventListener('dragleave', e => { if (board && !e.relatedTarget) board.mark(); });
  addEventListener('drop', e => { if (!carries(e)) return; e.preventDefault(); board.mark(); board.take([...e.dataTransfer.files], board.at(e.target)); });
  addEventListener('paste', e => {
    const files = e.clipboardData ? [...e.clipboardData.files] : [];
    if (!files.length || !board || !board.on()) return;
    e.preventDefault(); board.take(files);
  });
  function chips(name, options, value, fn) {
    const f = el('fieldset'); f.append(el('legend', '', name[1]));
    options.forEach(([k, text]) => { const l = el('label', 'chip'), r = el('input'); r.type = 'radio'; r.name = name[0]; r.id = name[0] + '-' + k; r.checked = k === value; r.onchange = () => fn(k); l.append(r, el('span', '', text)); f.append(l); });
    return f;
  }
  function agree(changed) { const l = el('label', 'agree'), c = el('input'); c.type = 'checkbox'; c.id = 'agree'; c.onchange = changed; l.append(c, el('span', '', t('agree'))); l.ok = () => c.checked; return l; }
  function select(id, options, value, fn) { const x = el('select'); x.id = id; options.forEach(([k, n]) => { const o = el('option', '', n); o.value = k; x.append(o); }); x.value = value; x.onchange = () => fn(x.value); return x; }
  const setLang = l => { state.lang = l; set('lang', l); mark(); };
  const label = () => document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t(n.dataset.t); });

  return { $, el, btn, get, set, state, words, t, fill, num, day, money, country, setCountry: c => { known = c; set('country', c); }, land, lands, api, note, oops, shrink, stage, heart, burst, glide, share, split, meter, slots, chips, agree, select, LANGS: self.LANGS, setLang, label, calm: state.calm };
})();
