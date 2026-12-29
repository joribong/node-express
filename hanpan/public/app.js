{
  const lang = /^ko/i.test(navigator.language) ? 'ko' : 'en', w = WORDS[lang], A = window.API, root = document.getElementById('app');
  document.documentElement.lang = lang;
  // 사람이 쓴 글은 언제나 글자로만 넣습니다(innerHTML 금지). html은 우리가 만든 그림에만 씁니다.
  const h = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
    e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
  };
  const t = x => (x && (x[lang] || x.any || x.en)) || '';
  const link = (path, props, ...kids) => h('a', { href: A.href(path), onclick: e => { if (e.ctrlKey || e.metaKey) return; e.preventDefault(); A.go(path); }, ...props }, ...kids);
  const btn = (text, onclick, cls, more) => h('button', { type: 'button', class: cls, onclick, ...more }, text);
  const put = (...kids) => { root.replaceChildren(...kids.flat().filter(Boolean)); };
  const toast = s => { const e = document.getElementById('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); };
  const wrong = e => { toast(w.e[e.code] || w.fail); if (!e.code) console.error(e); };
  const copy = (s, ok) => navigator.clipboard.writeText(s).then(() => toast(ok), () => toast(w.fail));
  let kind = '', token = 0, leave = () => {}, made = { idea: '', code: '', title: '', how: '', made: '' };

  const { first: FIRST, picks: PICKS, music: MUSIC, grow: GROW, solid: SOLID, story: STORY, party: PARTY, sets: SETS } = window.LISTS, LINES = window.LINES || {};
  const line = g => LINES[g.id]?.[lang === 'ko' ? 0 : 1] || t(g.how);
  // ---------- 내 딱지 ----------
  // 한 판을 끝낸 게임의 딱지를 이 브라우저에만 모읍니다. 서버로는 보내지 않습니다.
  let book = { g: {}, days: [] };
  try { const o = JSON.parse(localStorage.getItem('book')); if (o && typeof o.g === 'object' && Array.isArray(o.days)) book = o; } catch { /* 새 수첩 */ }
  const keepBook = () => { try { localStorage.setItem('book', JSON.stringify(book)); } catch { /* 저장이 막힌 브라우저 */ } };
  const today = (at = Date.now()) => { const d = new Date(at); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };
  const owned = () => Object.keys(book.g).length;
  function stamp(id, v, daily) {
    const old = book.g[id], e = old || { b: null, n: 0 }, isNew = !old, shine = daily && !e.s;
    // 오늘 처음 하는 판이면 지난번까지의 최고 기록을 따로 적어 둡니다. 그 기록을 넘으면 금딱지가 됩니다.
    if (old && today(e.t) !== today()) e.o = e.b;
    const gold = !e.c && e.o != null && v > e.o; if (gold) e.c = 1;
    e.n++; e.t = Date.now(); if (e.b === null || v > e.b) e.b = v; if (daily) e.s = 1; book.g[id] = e;
    if (book.days.at(-1) !== today()) book.days = [...book.days, today()].slice(-400);
    keepBook(); return { isNew, shine, gold };
  }
  const setNames = { music: w => w.musicT, grow: w => w.growT, story: w => w.storyT, solid: w => w.solidT, party: w => w.partyT };
  const setOf = id => Object.keys(SETS).find(k => SETS[k].includes(id)), setHas = k => SETS[k].filter(id => book.g[id]).length;
  // 지난번의 나: 오늘이 아닌 날에 남긴 기록 가운데 가장 최근 것
  const rival = games => { const [id, e] = Object.entries(book.g).filter(([id, e]) => !e.c && games.some(g => g.id === id) && (today(e.t) !== today() ? e.b > 0 : e.o > 0)).sort((a, b) => b[1].t - a[1].t)[0] || []; return id && { g: games.find(g => g.id === id), v: today(e.t) !== today() ? e.b : e.o }; };
  const recent = games => Object.entries(book.g).sort((a, b) => b[1].t - a[1].t).map(([id]) => games.find(g => g.id === id)).filter(Boolean);
  const cover = g => (g.thumb ? h('span', { class: 'art pic' }, h('img', { src: A.thumb(g.id), alt: '', loading: 'lazy', width: 400, height: 400 })) : h('span', { class: 'art', html: ddakji(g.id, t(g.title)) }));
  const maker = g => (g.kind === 'user' ? w.by(g.by || w.noName) : g.made ? w.withAi(w.made[g.made]) : w.ours);
  // ---------- 게임 고르기 (주인만) ----------
  const setPick = async (id, v) => { await A.call('POST', '/picks', { id, v }); toast(v > 0 ? w.pkFunOk : v < 0 ? w.pkDullOk : w.pkUndo); };
  async function toSort(games, not) { const seen = new Set((await A.call('GET', '/picks')).picks.map(p => p.id)), left = games.filter(g => !seen.has(g.id) && g.id !== not); if (left.length) A.go('/g/' + left[Math.floor(Math.random() * left.length)].id); else { toast(w.pkDone); A.go('/'); } }
  async function marks(games) {
    let list, use; try { ({ picks: list, usage: use = [] } = await A.call('GET', '/picks')); } catch { return null; }
    const fun = list.filter(p => p.v > 0), dull = list.filter(p => p.v < 0), seen = new Set(list.map(p => p.id)), left = games.filter(g => !seen.has(g.id)).length;
    const line = (p, label) => h('li', {}, link('/g/' + p.id, {}, t(p.title)), btn(label, async () => { try { await setPick(p.id, 0); route(); } catch (e) { wrong(e); } }, 'text'));
    return h('section', { class: 'mypick', id: 'mypick' }, h('h2', {}, w.pkT), h('p', {}, w.pkCount(fun.length, dull.length, left)), btn(w.pkGo, () => toSort(games).catch(wrong), 'btn yellow', { id: 'sort' }),
      dull.length ? h('details', {}, h('summary', {}, w.pkHidden(dull.length)), h('ul', { class: 'mine' }, dull.map(p => line(p, w.pkBack)))) : null, fun.length ? h('details', {}, h('summary', {}, w.pkFuns(fun.length)), h('ul', { class: 'mine' }, fun.map(p => line(p, w.pkCancel)))) : null,
      use.length ? h('details', {}, h('summary', {}, w.pkUse), h('ul', { class: 'mine' }, use.map(u => h('li', {}, link('/g/' + u.id, {}, t(u.title)), h('small', {}, w.pkUsed(u.started, u.finished, u.again, u.liked)))))) : null);
  }
  async function judge(id) {
    let now; try { now = (await A.call('GET', '/picks')).picks.find(p => p.id === id)?.v || 0; } catch { return null; }
    const b = [[1, w.pkFun], [-1, w.pkDull]].map(([v, s]) => btn(s, async () => { const to = now === v ? 0 : v; try { await setPick(id, to); now = to; paint(); } catch (e) { wrong(e); } }, 'v' + v));
    const paint = () => b.forEach((x, i) => x.setAttribute('aria-pressed', String(now === (i ? -1 : 1)))); paint();
    return h('div', { class: 'judge', id: 'judge' }, b, btn(w.pkNext, async () => { try { await toSort((await A.call('GET', '/home')).games, id); } catch (e) { wrong(e); } }, 'go'));
  }
  // ---------- 처음 화면 ----------
  const bestOf = g => (book.g[g.id] ? h('span', { class: 'best' }, w.num(book.g[g.id].b)) : null);
  const card = g => link('/g/' + g.id, { class: 'card' }, h('span', { class: 'lid' }, cover(g), bestOf(g)), h('b', {}, t(g.title)), h('small', {}, line(g)));
  async function home(mine) {
    const d = await A.call('GET', '/home'); if (mine !== token) return;
    const day = d.games.find(g => g.id === d.daily), fresh = d.games.filter(g => g.kind === 'user' && g.players < d.firstPlayers);
    const row = ids => ids.map(id => d.games.find(g => g.id === id)).filter(Boolean), funs = d.games.filter(g => g.fun).map(g => g.id), first = ids => [...new Set([...funs.filter(i => ids.includes(i)), ...ids])];
    // 큰 자리 두 개에 나온 게임은 바로 아래 줄에서 빼고, 추천 줄의 게임은 갈래 줄의 뒤쪽으로 보냅니다.
    const big = row(FIRST), picks = row([...new Set([...funs, ...PICKS])]).filter(g => !big.includes(g)), top = picks.slice(0, 8), later = list => [...list.filter(g => !top.includes(g) && !big.includes(g)), ...list.filter(g => top.includes(g) || big.includes(g))];
    const music = later(row(first(MUSIC))), grow = later(row(first(GROW))), solid = later(row(first(SOLID))), story = later(row(first(STORY))), party = later(row(first(PARTY))), did = recent(d.games).slice(0, 12), old = rival(d.games);
    const mark = A.pick && await marks(d.games); if (mine !== token) return;
    const any = () => { const pool = [...big, ...picks.slice(0, 40)], left = pool.filter(g => !book.g[g.id]), from = left.length ? left : pool; A.go('/g/' + from[Math.floor(Math.random() * from.length)].id); };
    const grid = h('div', { class: 'grid', id: 'all' }), chips = Object.entries(w.kinds).filter(([k]) => !k || d.games.some(g => g.kinds?.includes(k))).map(([k, v]) => btn(v, () => { kind = k; shown = 24; fill(); }, 'chip', { 'data-k': k }));
    let shown = 24, word = '';
    const find = h('input', { class: 'find', type: 'search', id: 'find', placeholder: w.find, 'aria-label': w.find, autocomplete: 'off', oninput: e => { word = e.currentTarget.value.trim().toLowerCase(); shown = 24; fill(); } });
    // 한국어와 영어 이름을 모두 뒤져서, 어느 말로 찾아도 나오게 합니다.
    const has = g => !word || [g.title, g.how].some(v => (typeof v === 'string' ? v : Object.values(v || {}).join(' ')).toLowerCase().includes(word));
    const more = btn(w.moreGames, () => { const from = shown; shown += 24; fill(); grid.children[from]?.focus({ preventScroll: true }); }, 'btn dark more', { id: 'more' });
    const fill = () => { const list = d.games.filter(g => (!kind || g.kinds?.includes(kind)) && has(g)); chips.forEach(c => c.setAttribute('aria-pressed', c.dataset.k === kind)); grid.replaceChildren(...(list.length ? list.slice(0, shown).map(card) : [h('p', { class: 'lead', id: 'none' }, w.findNone)])); more.hidden = list.length <= shown; };
    if (!chips.some(c => c.dataset.k === kind)) kind = ''; fill();
    const strip = (id, title, list) => (list.length > 3 ? [h('h2', {}, title), h('div', { class: 'row-scroll', id }, list.map(card))] : null);
    put(h('header', { class: 'top' }, link('/', { class: 'logo' }, w.name), link('/album', { class: 'purse', id: 'purse' }, h('i', { 'aria-hidden': 'true' }), w.purse(owned()))),
      h('section', { class: 'hero' }, h('div', { class: 'band', 'aria-hidden': 'true' }, h('img', { src: A.pic('band.webp'), alt: '', width: 900, height: 585 }), h('img', { src: A.pic('bee.webp'), alt: '', class: 'bee' }), h('img', { src: A.pic('bits.webp'), alt: '', class: 'bits' })),
        h('div', { class: 'say' }, h('h1', {}, w.heroT), h('p', {}, w.heroS(d.games.length))),
        h('div', { class: 'two' }, big.map(g => link('/g/' + g.id, { class: 'bigcard' }, h('span', { class: 'lid' }, cover(g), bestOf(g)), h('b', {}, t(g.title)), h('small', {}, line(g)), h('span', { class: 'go' }, book.g[g.id] ? w.again : w.go))))),
      h('section', { class: 'daily' }, old && link('/g/' + old.g.id, { class: 'dcard old', id: 'rival' }, cover(old.g), h('span', {}, h('small', {}, w.rivalT), h('b', {}, t(old.g.title)), h('small', {}, w.rivalS(w.num(old.v))))), day && link('/g/' + day.id, { class: 'dcard', id: 'daily' }, cover(day), h('span', {}, h('small', {}, w.dailyT), h('b', {}, t(day.title)), h('small', {}, book.g[day.id]?.s ? w.dailyDone : w.dailyS))), btn(w.any, any, 'btn dark', { id: 'any' })),
      h('main', {}, d.mine.length ? [h('h2', {}, w.mineT), h('ul', { class: 'mine' }, d.mine.map(g => h('li', {}, link('/g/' + g.id, {}, t(g.title)), h('span', { class: 'tag ' + g.status }, w[g.status]), h('small', {}, w.players(g.players)),
        btn(w.del, async e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = w.delSure; return; } try { await A.call('DELETE', '/game/' + g.id); route(); } catch (x) { wrong(x); } }, 'text'))))] : null,
      mark || null,
      fresh.length ? [h('h2', {}, w.freshT), h('p', { class: 'lead' }, w.freshS(d.firstPlayers)), h('div', { class: 'grid' }, fresh.map(card))] : null,
      did.length ? [h('h2', {}, w.didT), h('div', { class: 'row-scroll small', id: 'did' }, did.map(card))] : null,
      strip('picks', w.pickT, picks),
      strip('music', w.musicT, music),
      strip('party', w.partyT, party),
      strip('grow', w.growT, grow),
      strip('story', w.storyT, story),
      strip('solid', w.solidT, solid),
      h('h2', {}, w.allT), find, h('div', { class: 'chips' }, chips), grid, more,
      link('/new', { class: 'invite' }, h('b', {}, w.mk1), h('span', {}, w.mk1s))),
      h('footer', {}, link('/rules', {}, w.rules)));
  }

  // ---------- 게임 틀 ----------
  // sandbox에 allow-same-origin을 넣으면 올라온 게임이 이 사이트를 마음대로 할 수 있습니다. 절대 넣지 마세요.
  function stage(id, on) {
    const frame = h('iframe', { sandbox: 'allow-scripts allow-pointer-lock', allow: 'autoplay', title: w.name, referrerpolicy: 'no-referrer' });
    const hear = e => { if (e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return; const { hanpan: k, value: v } = e.data; if (k === 'score' && Number.isFinite(v)) on.score?.(v); else if (k === 'error') on.error?.(String(v).slice(0, 200)); else if (k === 'ready') on.ready?.();
      else if (k === 'save' && typeof v === 'string' && v.length <= 20000) { try { localStorage.setItem('save.' + id, v); } catch { /* 저장이 막힌 브라우저 */ } } else if (k === 'load') { let s = null; try { s = localStorage.getItem('save.' + id); } catch { /* 없음 */ } frame.contentWindow.postMessage({ hanpan: 'saved', value: s }, '*'); } };
    addEventListener('message', hear);
    return { frame, start: () => A.load(frame, id), stop: () => removeEventListener('message', hear) };
  }
  const sheet = (label, ...kids) => { const d = h('dialog', { 'aria-label': label, onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, h('div', {}, ...kids)); document.body.append(d); d.showModal(); return d; };
  const ranks = b => h('div', { class: 'ranks' }, h('h3', {}, b.daily ? w.boardToday : w.board), b.top.length ? h('ol', {}, b.top.map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('i', {}, i + 1), h('span', {}, r.name || (r.me ? w.me : w.guest)), h('b', {}, w.num(r.best))))) : h('p', {}, w.noBoard));

  async function play(id, mine, foe) {
    const d = await A.call('GET', '/game/' + encodeURIComponent(id)); if (mine !== token) return;
    const g = d.game, title = t(g.title); let board = d.board, timer, seen = false;
    const st = stage(id, { score: v => { clearTimeout(timer); timer = setTimeout(() => ended(v), 900); }, error: () => { if (!seen) { seen = true; toast(w.hintErr); } } });
    const under = h('div', { class: 'under', hidden: true });
    if (MUSIC.includes(id) && !play.told) { play.told = true; setTimeout(() => mine === token && toast(w.soundOn), 700); } // 소리가 중요한 게임은 처음 한 번만 알려 줍니다.
    const restart = () => { under.hidden = true; st.start(); };
    // 방금 한 것과 같은 갈래에서 아직 안 해 본 게임을 먼저 권합니다.
    const kin = [MUSIC, PARTY, STORY, GROW, SOLID].find(l => l.includes(id)) || PICKS, near = [...new Set([...(SETS[setOf(id)] || []), ...kin, ...PICKS])].filter(x => x !== id && !book.g[x]).slice(0, 12);
    const nextGame = async () => { try { A.go('/g/' + (await A.call('GET', '/next?not=' + encodeURIComponent(id) + '&from=' + near.join(','))).id); } catch (e) { wrong(e); } };
    async function ended(v) {
      const old = board.best;
      try { board = await A.call('POST', `/game/${id}/score`, { value: v }); } catch (e) { return wrong(e); }
      const got = stamp(id, v, board.daily);
      if (mine !== token) return;
      const gap = foe && +(foe.score - v).toFixed(2), who = foe && (foe.name || w.friend);
      const head = foe ? (gap < 0 ? w.won(who) : gap === 0 ? w.tie(who) : w.lost(who, w.num(gap)) + (foe.score > 0 && v > 0 ? ' ' + w.part(Math.floor(v / foe.score * 100)) : '')) : old === null || v > old ? w.newBest : w.yourBest + ' ' + w.num(board.best);
      under.className = 'under' + (foe && gap < 0 ? ' win' : ''); under.hidden = false;
      under.replaceChildren(...[got.isNew || got.shine || got.gold ? link('/album', { class: 'got' + (got.gold ? ' gold' : got.shine ? ' shine' : '') }, cover(g), h('span', {}, h('b', {}, got.gold ? w.gotGold : got.shine ? w.gotShine : w.gotNew), h('small', {}, got.isNew && setOf(id) ? (setHas(setOf(id)) === 6 ? w.setDone(setNames[setOf(id)](w)) : w.setNow(setNames[setOf(id)](w), setHas(setOf(id)))) : w.purseNow(owned())))) : null, h('div', { class: 'res' }, h('strong', {}, w.num(v)), h('p', {}, h('b', {}, head), h('span', {}, (board.daily ? w.todayRank : w.rank)(board.rank, board.total))), btn('×', () => { under.hidden = true; }, 'x', { 'aria-label': w.close })),
        h('div', { class: 'row' }, foe && gap > 0 ? btn(w.retry, restart, 'btn yellow', { id: 'retry' }) : btn(foe && gap < 0 ? w.sendBack : w.send, challenge, 'btn yellow', { id: 'send' }), btn(w.next, nextGame, 'btn dark', { id: 'next' })), h('div', { class: 'row thin' }, foe && gap > 0 ? btn(w.send, challenge, 'text') : btn(w.again, restart, 'text'), btn(g.liked ? w.liked : w.like, async e => { const b = e.currentTarget; g.liked = !g.liked; b.textContent = g.liked ? w.liked : w.like; b.setAttribute('aria-pressed', g.liked); A.call('POST', `/game/${id}/like`, { on: g.liked }).catch(wrong); }, 'text', { 'aria-pressed': String(g.liked) }), btn(board.daily ? w.boardToday : w.board, () => { sheet(w.board, ranks(board)); }, 'text'))].filter(Boolean));
    }
    function challenge() {
      const name = h('input', { id: 'name', maxlength: 12, placeholder: w.nameP, autocomplete: 'nickname', value: A.name || '' });
      const s = sheet(w.sendT, h('form', { onsubmit: async e => {
        e.preventDefault(); A.name = name.value;
        try {
          const { id: key } = await A.call('POST', `/game/${id}/duel`, { name: name.value }); s.close();
          if (A.trial) return A.go('/c/' + key);
          const url = location.origin + '/c/' + key, text = w.duelText(title, w.num(board.best));
          if (navigator.share) await navigator.share({ text, url }).catch(x => { if (x.name !== 'AbortError') return copy(text + '\n' + url, w.copied); }); else await copy(text + '\n' + url, w.copied);
        } catch (x) { wrong(x); }
      } }, h('h3', {}, w.sendT), h('p', { class: 'quote' }, w.duelText(title, w.num(board.best))), h('label', { for: 'name' }, w.nameL), name, h('button', { class: 'btn yellow' }, A.trial ? A.trial.send : w.sendGo)));
    }
    const menu = () => { const s = sheet(w.more, ranks(board), h('p', { class: 'lead' }, maker(g) + (g.kind === 'user' && w.made[g.made] ? ' · ' + w.made[g.made] : '')), g.mine || g.kind !== 'user' ? null : btn(w.report, () => { s.close(); const r = sheet(w.report, h('h3', {}, w.reportT), Object.entries(w.why).map(([k, v]) => btn(v, async () => { try { await A.call('POST', `/game/${id}/report`, { why: k }); r.close(); toast(w.thanks); } catch (e) { wrong(e); } }, 'choice'))); }, 'text red')); };
    put(h('div', { class: 'play' }, h('header', { class: 'bar' }, link('/', { class: 'icon', 'aria-label': w.back }, '←'), h('h1', {}, foe ? w.duelBar(foe.name || w.friend, w.num(foe.score)) : title), btn('⋯', menu, 'icon', { 'aria-label': w.more, id: 'more' })), st.frame, under));
    if (foe) root.firstChild.classList.add('foe');
    if (A.pick) judge(id).then(j => { if (j && mine === token) root.querySelector('.bar').after(j); });
    document.title = title + ' · ' + w.name; leave = () => { clearTimeout(timer); st.stop(); };
    A.call('POST', `/game/${id}/play`).catch(() => {}); st.start(); st.frame.focus();
  }

  // ---------- 내 딱지 수첩 ----------
  async function album(mine) {
    const d = await A.call('GET', '/home'); if (mine !== token) return;
    const has = d.games.filter(g => book.g[g.id]).sort((a, b) => book.g[b.id].t - book.g[a.id].t), left = d.games.filter(g => !book.g[g.id]), order = [...new Set([...FIRST, ...PICKS])];
    left.sort((a, b) => (order.indexOf(a.id) + 1 || 999) - (order.indexOf(b.id) + 1 || 999));
    const step = w.ranks.findLastIndex(([n]) => has.length >= n), up = w.ranks[step + 1];
    put(h('header', { class: 'top' }, link('/', { class: 'icon', 'aria-label': w.back }, '←'), h('h1', {}, w.albumT)),
      h('main', { class: 'album' }, h('section', { class: 'tally' }, h('strong', {}, String(has.length), h('i', {}, ' / ' + d.games.length)), h('div', {}, h('b', {}, w.ranks[step][1]), h('span', {}, up ? w.upTo(up[0] - has.length, up[1]) : w.topRank), h('span', {}, w.dayCount(book.days.length))), h('div', { class: 'gauge' }, h('i', { style: `width:${up ? Math.round((has.length - w.ranks[step][0]) / (up[0] - w.ranks[step][0]) * 100) : 100}%` }))),
        h('p', { class: 'lead' }, w.albumS),
        h('h2', {}, w.setT), h('div', { class: 'sets', id: 'sets' }, Object.keys(SETS).sort((a, b) => setHas(b) % 6 - setHas(a) % 6).map(k => h('section', { class: 'set' + (setHas(k) === 6 ? ' full' : '') }, h('b', {}, setNames[k](w)), h('span', {}, setHas(k) === 6 ? w.setFull : setHas(k) + ' / 6'),
          h('div', {}, SETS[k].map(id => d.games.find(g => g.id === id)).filter(Boolean).map(g => link('/g/' + g.id, { class: book.g[g.id] ? 'on' : '', title: t(g.title), 'aria-label': t(g.title) }, cover(g))))))),
        has.length ? h('h2', {}, w.hasT(has.length)) : null, has.length ? h('div', { class: 'tiles', id: 'tiles' }, has.map(g => link('/g/' + g.id, { class: 'tile' + (book.g[g.id].c ? ' gold' : book.g[g.id].s ? ' shine' : '') }, cover(g), h('b', {}, t(g.title)), h('small', {}, w.num(book.g[g.id].b))))) : null,
        h('h2', {}, w.albumLeft(left.length)), h('div', { class: 'tiles', id: 'left' }, left.slice(0, 30).map(g => link('/g/' + g.id, { class: 'tile empty' }, h('span', { class: 'blank', 'aria-hidden': 'true' }, '?'), h('b', {}, t(g.title)), h('small', {}, line(g)))))));
    document.title = w.albumT + ' · ' + w.name;
  }

  // ---------- 올리기 ----------
  function make() {
    const keep = k => ({ oninput: e => { made[k] = e.target.value; } });
    const area = (id, k, p, rows) => { const e = h('textarea', { id, rows, placeholder: p, ...keep(k), ...(k === 'code' ? { spellcheck: 'false', autocapitalize: 'off' } : { maxlength: 300 }) }); e.value = made[k]; return e; };
    const input = (id, k, max) => { const e = h('input', { id, maxlength: max, autocomplete: 'off', ...keep(k) }); e.value = made[k]; return e; };
    const code = area('code', 'code', w.codeP, 5), file = h('input', { type: 'file', accept: '.html,.htm,text/html', id: 'file', class: 'hide', onchange: async () => { const f = file.files[0]; if (!f) return; if (f.size > 2e6) return toast(w.e.big); made.code = code.value = await f.text(); } });
    const sel = h('select', { id: 'made', onchange: e => { made.made = e.target.value; } }, h('option', { value: '' }, '–'), Object.entries(w.made).map(([k, v]) => h('option', { value: k, selected: made.made === k }, v)));
    const go = h('button', { class: 'btn yellow', id: 'test' }, w.test);
    put(h('header', { class: 'top' }, link('/', { class: 'icon', 'aria-label': w.back }, '←'), h('h1', {}, w.make)),
      h('form', { class: 'make', novalidate: true, onsubmit: async e => { e.preventDefault(); go.disabled = true; try { const { id } = await A.call('POST', '/draft', made); A.go('/try/' + id); } catch (x) { wrong(x); go.disabled = false; } } },
        h('section', { class: 's1' }, h('h2', {}, w.mk1), h('p', {}, w.mk1s), h('label', { for: 'idea' }, w.idea), area('idea', 'idea', w.ideaP, 2), btn(w.copyP, () => (made.idea.trim() ? copy(w.prompt(made.idea.trim()), w.copiedP) : toast(w.noIdea)), 'btn dark', { id: 'prompt' })),
        h('section', { class: 's2' }, h('h2', {}, w.mk2), h('p', {}, w.mk2s), h('label', { for: 'code' }, w.codeL), code, file, h('label', { for: 'file', class: 'btn line' }, w.file)),
        h('section', { class: 's3' }, h('h2', {}, w.mk3), h('label', { for: 'title' }, w.titleL), input('title', 'title', 30), h('label', { for: 'how' }, w.howL), input('how', 'how', 60), h('label', { for: 'made' }, w.madeL), sel, go)));
    document.title = w.make + ' · ' + w.name;
  }
  async function tryOut(id, mine) {
    const d = await A.call('GET', '/game/' + encodeURIComponent(id)); if (mine !== token) return;
    if (d.game.status !== 'draft') return A.go('/g/' + id, true);
    const run = h('li', {}, w.load), pts = h('li', {}, w.noScore), box = h('input', { type: 'checkbox', id: 'agree' });
    const st = stage(id, { ready: () => { if (!run.dataset.bad) { run.textContent = w.okRun; run.className = 'ok'; } }, score: v => { pts.textContent = w.okScore(w.num(v)); pts.className = 'ok'; }, error: m => { run.dataset.bad = 1; run.className = 'bad'; run.replaceChildren(w.err + m + ' ', btn(w.fixCopy, () => copy(w.fixText(m), w.copiedP), 'text')); } });
    put(h('div', { class: 'play' }, h('header', { class: 'bar' }, link('/new', { class: 'icon', 'aria-label': w.edit }, '←'), h('h1', {}, w.tryT)), st.frame,
      h('div', { class: 'under check' }, h('ul', {}, run, pts), h('label', { class: 'agree', for: 'agree' }, box, h('span', {}, w.agree + ' '), link('/rules', { target: '_blank', onclick: null }, w.rules)),
        h('div', { class: 'row' }, link('/new', { class: 'btn line' }, w.edit), btn(w.publish, async () => { try { await A.call('POST', `/game/${id}/publish`, { agree: box.checked }); made = { idea: '', code: '', title: '', how: '', made: '' }; A.go('/done/' + id, true); } catch (e) { wrong(e); } }, 'btn yellow', { id: 'publish' })))));
    leave = st.stop; st.start(); document.title = w.tryT + ' · ' + w.name;
  }
  async function done(id, mine) {
    const { game: g } = await A.call('GET', '/game/' + encodeURIComponent(id)); if (mine !== token) return;
    put(h('div', { class: 'msg' }, cover(g), h('h1', {}, w.doneT), h('p', {}, w.doneS), link('/g/' + id, { class: 'btn yellow' }, w.playIt), link('/', { class: 'text' }, w.home)));
  }
  function rules() {
    const c = root.dataset.contact;
    put(h('header', { class: 'top' }, link('/', { class: 'icon', 'aria-label': w.back }, '←'), h('h1', {}, w.rules)), h('main', { class: 'rules' }, w.rulesB.map(([a, b]) => [h('h2', {}, a), h('p', {}, b)]).flat(), c && h('p', {}, w.contact + c)));
  }

  async function route() {
    const mine = ++token; leave(); leave = () => {}; document.querySelectorAll('dialog').forEach(d => d.close()); document.title = w.name;
    const [, a = '', id = ''] = A.path().split('/').map(decodeURIComponent);
    scrollTo(0, 0); put(h('p', { class: 'wait' }, w.load));
    try {
      if (a === 'g') await play(id, mine); else if (a === 'c') { const f = await A.call('GET', '/duel/' + encodeURIComponent(id)); if (mine === token) await play(f.game, mine, f); }
      else if (a === 'new') make(); else if (a === 'try') await tryOut(id, mine); else if (a === 'done') await done(id, mine); else if (a === 'rules') rules(); else if (a === 'album') await album(mine); else await home(mine);
    } catch (e) {
      if (mine !== token) return; const gone = e.code === 'gone'; if (!e.code) console.error(e);
      put(h('div', { class: 'msg' }, h('h1', {}, gone ? w.gone : w.fail), gone && h('p', {}, w.goneS), link('/', { class: 'btn yellow' }, w.home)));
    }
  }
  addEventListener('popstate', route);
  route();
}
