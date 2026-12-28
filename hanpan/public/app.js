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

  // 처음 온 사람에게 먼저 보여 줄 게임. 직접 해 보고 고른 것이고, 인기 순위가 아닙니다.
  const PICKS = ['honeybees', 'songgarden', 'dragonranch', 'marblebox', 'bearband', 'rhythmland', 'moonmine', 'pianotiles', 'octo', 'obby3d', 'sandbox', 'groomer', 'holecity', 'fossil','dj','pottery','spelltower','boo','petleague','island','puprun','hexvillage','metro','hedgehog','catking','detective','snow','ants','cloud','claw','cart','attic', 'photo', 'park', 'bowling', 'pinball', 'fishing', 'chicken', 'croc', 'frog', 'ghosts', 'sketch', 'snatch'];
  // 입체로 움직이는 게임. 따로 한 줄로 보여 줍니다.
  const SOLID = ['obby3d', 'holecity', 'beatrider', 'kart3d', 'coaster3d', 'heli3d', 'icebump', 'sheepmow', 'mushking', 'chess3d', 'flipdisc', 'taxi3d', 'beetle', 'pigball', 'blockisle', 'skyflight', 'bunnydash', 'cheesemaze', 'bathblast', 'kitchen', 'tinystar', 'sneakcat', 'carsoccer', 'archery3d', 'forklift', 'jellytower', 'cube3d'];
  // 소리와 박자로 노는 게임, 조금씩 키워 나가는 게임. 가장 반응이 좋았던 두 종류라 앞에 둡니다.
  const MUSIC = ['songgarden', 'bearband', 'marblebox', 'rhythmland', 'beatrider', 'fruitbeat', 'rhythmtug', 'drumbuddy', 'starwalk', 'pianotiles', 'dj', 'sushi', 'catchoir', 'ricecake', 'ropejump'];
  const GROW = ['honeybees', 'dragonranch', 'planetgrow', 'aquarium', 'moonmine', 'antking', 'holecity', 'hexvillage', 'metro', 'island', 'garden', 'petleague', 'chicken', 'merchant', 'factory', 'mergeshop', 'mushking'];
  const cover = g => (g.thumb ? h('span', { class: 'art pic' }, h('img', { src: A.thumb(g.id), alt: '', loading: 'lazy', width: 400, height: 400 })) : h('span', { class: 'art', html: ddakji(g.id, t(g.title)) }));
  const maker = g => (g.kind === 'user' ? w.by(g.by || w.noName) : g.made ? w.withAi(w.made[g.made]) : w.ours);
  // ---------- 게임 고르기 (주인만) ----------
  const setPick = async (id, v) => { await A.call('POST', '/picks', { id, v }); toast(v > 0 ? w.pkFunOk : v < 0 ? w.pkDullOk : w.pkUndo); };
  async function toSort(games, not) { const seen = new Set((await A.call('GET', '/picks')).picks.map(p => p.id)), left = games.filter(g => !seen.has(g.id) && g.id !== not); if (left.length) A.go('/g/' + left[Math.floor(Math.random() * left.length)].id); else { toast(w.pkDone); A.go('/'); } }
  async function marks(games) {
    let list; try { list = (await A.call('GET', '/picks')).picks; } catch { return null; }
    const fun = list.filter(p => p.v > 0), dull = list.filter(p => p.v < 0), seen = new Set(list.map(p => p.id)), left = games.filter(g => !seen.has(g.id)).length;
    const line = (p, label) => h('li', {}, link('/g/' + p.id, {}, t(p.title)), btn(label, async () => { try { await setPick(p.id, 0); route(); } catch (e) { wrong(e); } }, 'text'));
    return h('section', { class: 'mypick', id: 'mypick' }, h('h2', {}, w.pkT), h('p', {}, w.pkCount(fun.length, dull.length, left)), btn(w.pkGo, () => toSort(games).catch(wrong), 'btn yellow', { id: 'sort' }),
      dull.length ? h('details', {}, h('summary', {}, w.pkHidden(dull.length)), h('ul', { class: 'mine' }, dull.map(p => line(p, w.pkBack)))) : null, fun.length ? h('details', {}, h('summary', {}, w.pkFuns(fun.length)), h('ul', { class: 'mine' }, fun.map(p => line(p, w.pkCancel)))) : null);
  }
  async function judge(id) {
    let now; try { now = (await A.call('GET', '/picks')).picks.find(p => p.id === id)?.v || 0; } catch { return null; }
    const b = [[1, w.pkFun], [-1, w.pkDull]].map(([v, s]) => btn(s, async () => { const to = now === v ? 0 : v; try { await setPick(id, to); now = to; paint(); } catch (e) { wrong(e); } }, 'v' + v));
    const paint = () => b.forEach((x, i) => x.setAttribute('aria-pressed', String(now === (i ? -1 : 1)))); paint();
    return h('div', { class: 'judge', id: 'judge' }, b, btn(w.pkNext, async () => { try { await toSort((await A.call('GET', '/home')).games, id); } catch (e) { wrong(e); } }, 'go'));
  }
  // ---------- 처음 화면 ----------
  const card = g => link('/g/' + g.id, { class: 'card' }, cover(g), h('b', {}, t(g.title)), h('small', {}, t(g.how)), h('small', { class: 'who' }, maker(g) + (g.players ? ' · ' + w.players(g.players) : '')));
  async function home(mine) {
    const d = await A.call('GET', '/home'); if (mine !== token) return;
    const day = d.games.find(g => g.id === d.daily), fresh = d.games.filter(g => g.kind === 'user' && g.players < d.firstPlayers);
    const row = ids => ids.map(id => d.games.find(g => g.id === id)).filter(Boolean), funs = d.games.filter(g => g.fun).map(g => g.id), first = ids => [...new Set([...funs.filter(i => ids.includes(i)), ...ids])], picks = row([...new Set([...funs, ...PICKS])]), music = row(first(MUSIC)), grow = row(first(GROW)), solid = row(first(SOLID));
    const mark = A.pick && await marks(d.games); if (mine !== token) return;
    const any = async () => { try { A.go('/g/' + (await A.call('GET', '/next?not=')).id); } catch (e) { wrong(e); } };
    const grid = h('div', { class: 'grid', id: 'all' }), chips = Object.entries(w.kinds).filter(([k]) => !k || d.games.some(g => g.kinds?.includes(k))).map(([k, v]) => btn(v, () => { kind = k; shown = 24; fill(); }, 'chip', { 'data-k': k }));
    let shown = 24, word = '';
    const find = h('input', { class: 'find', type: 'search', id: 'find', placeholder: w.find, 'aria-label': w.find, autocomplete: 'off', oninput: e => { word = e.currentTarget.value.trim().toLowerCase(); shown = 24; fill(); } });
    // 한국어와 영어 이름을 모두 뒤져서, 어느 말로 찾아도 나오게 합니다.
    const has = g => !word || [g.title, g.how].some(v => (typeof v === 'string' ? v : Object.values(v || {}).join(' ')).toLowerCase().includes(word));
    const more = btn(w.moreGames, () => { const from = shown; shown += 24; fill(); grid.children[from]?.focus({ preventScroll: true }); }, 'btn dark more', { id: 'more' });
    const fill = () => { const list = d.games.filter(g => (!kind || g.kinds?.includes(kind)) && has(g)); chips.forEach(c => c.setAttribute('aria-pressed', c.dataset.k === kind)); grid.replaceChildren(...(list.length ? list.slice(0, shown).map(card) : [h('p', { class: 'lead', id: 'none' }, w.findNone)])); more.hidden = list.length <= shown; };
    if (!chips.some(c => c.dataset.k === kind)) kind = ''; fill();
    put(h('header', { class: 'top' }, link('/', { class: 'logo' }, w.name), link('/new', { class: 'btn dark' }, w.make)),
      h('section', { class: 'today' }, day && link('/g/' + day.id, { class: 'big', tabindex: -1, 'aria-hidden': 'true' }, cover(day)),
        h('div', {}, h('p', {}, w.dailyT), h('h1', {}, t(day.title)), h('p', { class: 'sub' }, w.dailyS), h('div', { class: 'row' }, link('/g/' + day.id, { class: 'btn yellow', id: 'daily' }, w.go), btn(w.any, any, 'btn line', { id: 'any' })))),
      h('main', {}, d.mine.length ? [h('h2', {}, w.mineT), h('ul', { class: 'mine' }, d.mine.map(g => h('li', {}, link('/g/' + g.id, {}, t(g.title)), h('span', { class: 'tag ' + g.status }, w[g.status]), h('small', {}, w.players(g.players)),
        btn(w.del, async e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = w.delSure; return; } try { await A.call('DELETE', '/game/' + g.id); route(); } catch (x) { wrong(x); } }, 'text'))))] : null,
      mark || null,
      fresh.length ? [h('h2', {}, w.freshT), h('p', { class: 'lead' }, w.freshS(d.firstPlayers)), h('div', { class: 'grid' }, fresh.map(card))] : null,
      picks.length > 3 ? [h('h2', {}, w.pickT), h('div', { class: 'row-scroll', id: 'picks' }, picks.map(card))] : null,
      music.length > 3 ? [h('h2', {}, w.musicT), h('div', { class: 'row-scroll', id: 'music' }, music.map(card))] : null,
      grow.length > 3 ? [h('h2', {}, w.growT), h('div', { class: 'row-scroll', id: 'grow' }, grow.map(card))] : null,
      solid.length > 3 ? [h('h2', {}, w.solidT), h('div', { class: 'row-scroll', id: 'solid' }, solid.map(card))] : null,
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
    const restart = () => { under.hidden = true; st.start(); };
    const nextGame = async () => { try { A.go('/g/' + (await A.call('GET', '/next?not=' + encodeURIComponent(id))).id); } catch (e) { wrong(e); } };
    async function ended(v) {
      const old = board.best;
      try { board = await A.call('POST', `/game/${id}/score`, { value: v }); } catch (e) { return wrong(e); }
      if (mine !== token) return;
      const gap = foe && +(foe.score - v).toFixed(2), who = foe && (foe.name || w.friend);
      const head = foe ? (gap < 0 ? w.won(who) : gap === 0 ? w.tie(who) : w.lost(who, w.num(gap))) : old === null || v > old ? w.newBest : w.yourBest + ' ' + w.num(board.best);
      under.className = 'under' + (foe && gap < 0 ? ' win' : ''); under.hidden = false;
      under.replaceChildren(h('div', { class: 'res' }, h('strong', {}, w.num(v)), h('p', {}, h('b', {}, head), h('span', {}, (board.daily ? w.todayRank : w.rank)(board.rank, board.total))), btn('×', () => { under.hidden = true; }, 'x', { 'aria-label': w.close })),
        h('div', { class: 'row' }, btn(w.send, challenge, 'btn yellow', { id: 'send' }), btn(w.next, nextGame, 'btn dark', { id: 'next' })), h('div', { class: 'row thin' }, btn(w.again, restart, 'text'), btn(g.liked ? w.liked : w.like, async e => { const b = e.currentTarget; g.liked = !g.liked; b.textContent = g.liked ? w.liked : w.like; b.setAttribute('aria-pressed', g.liked); A.call('POST', `/game/${id}/like`, { on: g.liked }).catch(wrong); }, 'text', { 'aria-pressed': String(g.liked) }), btn(board.daily ? w.boardToday : w.board, () => { sheet(w.board, ranks(board)); }, 'text')));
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
      else if (a === 'new') make(); else if (a === 'try') await tryOut(id, mine); else if (a === 'done') await done(id, mine); else if (a === 'rules') rules(); else await home(mine);
    } catch (e) {
      if (mine !== token) return; const gone = e.code === 'gone'; if (!e.code) console.error(e);
      put(h('div', { class: 'msg' }, h('h1', {}, gone ? w.gone : w.fail), gone && h('p', {}, w.goneS), link('/', { class: 'btn yellow' }, w.home)));
    }
  }
  addEventListener('popstate', route);
  route();
}
