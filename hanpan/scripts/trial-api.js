// 체험판용 가짜 서버. 모든 것이 이 브라우저 안에만 저장됩니다.
{
  const GAMES = JSON.parse(document.getElementById('games').textContent), KEY = 'hanpan-trial-1', lang = /^ko/i.test(navigator.language) ? 'ko' : 'en';
  let d = { mine: [], plays: {}, best: {}, duels: {}, name: '' };
  try { d = { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 저장이 막힌 브라우저 */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 이번에만 기억합니다 */ } };
  const bad = code => { throw Object.assign(new Error(code), { code }); };
  const list = () => [...d.mine, ...GAMES], find = id => list().find(g => g.id === id) || bad('gone');
  const face = g => ({ ...g, code: undefined, players: d.plays[g.id] ? 1 : 0, liked: !!d.plays[g.id]?.liked, mine: g.kind === 'user', by: g.kind === 'user' ? d.name : '' });
  const day = LISTS.daily[Math.floor(Date.now() / 864e5) % LISTS.daily.length];
  const board = id => { const b = d.best[id] ?? null; return { daily: id === day, best: b, rank: b === null ? null : 1, total: b === null ? 0 : 1, top: b === null ? [] : [{ best: b, name: d.name, me: true }] }; };
  const newId = () => Math.random().toString(36).slice(2, 10);
  const A = window.API = {
    get name() { return d.name; }, set name(v) { d.name = String(v).trim().slice(0, 12); save(); },
    trial: { send: lang === 'ko' ? '친구가 받을 화면 보기' : 'See what your friend gets' },
    async call(method, path, b = {}) {
      const [, a, id, act] = path.split('?')[0].split('/');
      if (a === 'home') return { daily: day, games: list().filter(g => g.status === 'live').map(face), mine: d.mine.filter(g => g.status !== 'draft').map(face), firstPlayers: 100 };
      if (a === 'next') { const u = new URLSearchParams(path.split('?')[1]), not = u.get('not'), near = (u.get('from') || '').split(','), c = list().filter(g => g.status === 'live' && g.id !== not), n = c.filter(g => !d.plays[g.id]), m = n.filter(g => near.includes(g.id)), p = m.length ? m : n.length ? n : c; return { id: p[Math.floor(Math.random() * p.length)].id }; }
      if (a === 'duel') return d.duels[id] || bad('gone');
      if (a === 'draft') {
        const code = WRAP.clean(b.code), title = b.title.trim(); if (!title) bad('title'); if (code.length > 5e5) bad('big'); if (!WRAP.looksLikeGame(code)) bad('code'); if (list().some(g => g.status !== 'draft' && g.code === code)) bad('same');
        const g = { id: newId(), kind: 'user', title: { any: title }, how: { any: b.how.trim() }, made: b.made, status: 'draft', code }; d.mine = [g, ...d.mine.filter(x => x.status !== 'draft')]; save(); return { id: g.id };
      }
      const g = find(id);
      if (method === 'DELETE') { d.mine = d.mine.filter(x => x.id !== id); save(); return {}; }
      if (!act) return { game: face(g), board: board(id) };
      if (act === 'play') d.plays[id] ??= {}; else if (act === 'like') (d.plays[id] ??= {}).liked = b.on;
      else if (act === 'score') { d.best[id] = Math.max(b.value, d.best[id] ?? -Infinity); save(); return board(id); }
      else if (act === 'duel') { const key = newId(); d.duels = { [key]: { game: id, name: d.name, score: d.best[id] } }; save(); return { id: key }; }
      else if (act === 'publish') { if (!b.agree) bad('agree'); g.status = 'live'; }
      save(); return {};
    },
    load: (frame, id) => { frame.srcdoc = WRAP.wrap(find(id).code); },
    thumb: id => find(id).pic,
    pic: name => PICS[name],
    path: () => '/' + location.hash.slice(1).replace('-', '/'),
    href: path => '#' + path.slice(1).replace('/', '-'),
    go(path) { const to = A.href(path); if (location.hash === to || (to === '#' && !location.hash)) dispatchEvent(new Event('popstate')); else if (to === '#') location.hash = 'home'; else location.hash = to; }
  };
}
