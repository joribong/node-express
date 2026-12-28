// 모임용 실시간 방: 진행자가 방을 열면 사람들이 휴대폰으로 들어와 같은 사진을 보고 동시에 고릅니다.
// 방의 상태는 모두 데이터베이스에 있고, 이 파일은 바뀔 때마다 연결된 화면에 새 상태를 보냅니다. 서버가 다시 켜져도 하던 방이 이어집니다.
const crypto = require('crypto');
const db = require('./db');
const cfg = require('./config');
const polar = require('./polar');
const S = require('./store');
const { QUESTIONS, SERIES, TOPICS } = require('../public/series');
const { fail } = S, set = cfg.room;

// 헷갈리는 글자(0과 O, 1과 I와 L)를 뺀 여섯 글자. 약 9억 가지라 찍어서 맞히기 어렵습니다.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODE = /^[A-HJKMNP-Z2-9]{6}$/;
const newCode = () => Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('');
const mix = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const nameOf = s => { const x = typeof s === 'string' ? s.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim() : ''; if (!x || [...x].length > 20) throw fail(400, 'name'); return x; };
const isHost = (room, p) => room.hosts.includes(p.id);

// ---------- 질문 고르기 ----------
// deck: 'mix' 또는 주제, 이야기 묶음(s.번호), 내가 만든 묶음(m.번호). 내가 만든 묶음은 이미 확인을 거쳐 열린 것만 씁니다.
async function deckOf(deck, p) {
  const [kind, id] = String(deck).split(/\.(.*)/s);
  if (kind === 's') { const s = SERIES.find(x => x.id === id); if (s) return s.ids.map(art => ({ art })); }
  if (kind === 'm') {
    const [s] = await db.q(`select id, title, body from sets where id = $1 and owner = $2 and status = 'live'`, [id, p.id]);
    const src = k => (/^own\d$/.test(k) ? `/make/own/${s.id}/${k[3]}.jpg` : `/make/p/${k}.jpg`);
    if (s) return s.body.map(q => ({ text: q.text, labels: [q.a.label, q.b.label], sides: [src(q.a.photo), src(q.b.photo)], same: q.a.photo === q.b.photo }));
  }
  if (deck === 'mix' || TOPICS.includes(deck)) {
    const old = S.stale(), story = new Set(SERIES.flatMap(s => s.ids)); // 이야기의 한 토막만 따로 나오면 뜻이 통하지 않을 수 있어 뺍니다.
    const all = QUESTIONS.filter(q => !old.includes(q.id) && (deck === 'mix' ? q.topic !== 'issue' : q.topic === deck)), one = all.filter(q => !story.has(q.id));
    return mix(one.length >= 5 ? one : all).slice(0, set.questions).map(q => ({ art: q.id }));
  }
  throw fail(400, 'deck');
}

// ---------- 방 ----------
async function find(code) {
  const c = String(code).toUpperCase(), [r] = CODE.test(c) ? await db.q('select *, closes_at < now() as closed from rooms where code = $1', [c]) : [];
  if (!r) throw fail(404, 'gone');
  return r;
}
async function hosted(code, p) { const r = await find(code); if (!isHost(r, p)) throw fail(403, 'host'); if (r.closed) throw fail(410, 'closed'); return r; }
async function create(p, deck) {
  const body = await deckOf(deck, p);
  return db.tx(async q => {
    await q('select 1 from people where id = $1 for update', [p.id]);
    const [n] = await q(`select count(*)::int as n from rooms where hosts[1] = $1 and created_at > now() - interval '24 hours'`, [p.id]);
    if (n.n >= set.perDay) throw fail(429, 'day');
    for (let i = 0; i < 5; i++) {
      const [r] = await q(`insert into rooms (code, key, hosts, body, cap, closes_at) values ($1, $2, array[$3::uuid], $4, $5, now() + make_interval(hours => $6::int)) on conflict do nothing returning code`, [newCode(), S.rid(18), p.id, JSON.stringify(body), set.free, set.hours]);
      if (r) return r;
    }
    throw fail(503, 'server');
  });
}
// 새 질문으로 한 판 더. 들어와 있는 사람은 그대로입니다.
async function deal(code, p, deck) {
  const r = await hosted(code, p), body = await deckOf(deck, p);
  await db.tx(async q => { await q(`update rooms set body = $2, phase = 'lobby', at = 0, game = game + 1 where code = $1`, [r.code, JSON.stringify(body)]); await q('delete from room_picks where room = $1', [r.code]); });
  poke(r.code);
}
// 진행 열쇠가 든 주소를 열면 다른 기기에서도 진행할 수 있습니다.
async function takeKey(code, p, key) {
  const r = await find(code), a = Buffer.from(r.key), b = Buffer.from(String(key || ''));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw fail(403, 'host');
  if (!isHost(r, p)) await db.q('update rooms set hosts = array_append(hosts, $2::uuid) where code = $1 and cardinality(hosts) < 10', [r.code, p.id]);
}
async function join(code, p, name) {
  const r = await find(code); if (r.closed) throw fail(410, 'closed'); name = nameOf(name);
  const full = await db.tx(async q => {
    const [now] = await q('select cap from rooms where code = $1 for update', [r.code]), [was] = await q('select gone from room_people where room = $1 and person = $2', [r.code, p.id]);
    if (was && was.gone) throw fail(403, 'removed');
    if (was) { await q('update room_people set name = $3 where room = $1 and person = $2', [r.code, p.id, name]); return false; }
    const [n] = await q('select count(*) filter (where not gone)::int as n, coalesce(max(no), 0)::int as last from room_people where room = $1', [r.code]);
    if (n.n >= now.cap) { await q('update rooms set missed = missed + 1 where code = $1', [r.code]); return true; }
    await q('insert into room_people (room, no, person, name) values ($1, $2, $3, $4)', [r.code, n.last + 1, p.id, name]);
    return false;
  });
  poke(r.code); if (full) throw fail(409, 'full');
}
async function pick(code, p, { game, at, side }) {
  if (side !== 0 && side !== 1) throw fail(400, 'pick');
  const r = await find(code); if (r.closed) throw fail(410, 'closed');
  const done = await db.tx(async q => {
    // 결과가 열리는 순간에 들어온 답이 뒤늦게 섞이지 않게 방을 잠그고 확인합니다.
    const [now] = await q('select phase, at, game from rooms where code = $1 for share', [r.code]);
    if (now.phase !== 'ask' || now.at !== at || now.game !== game) return false;
    const [me] = await q('select no from room_people where room = $1 and person = $2 and not gone', [r.code, p.id]); if (!me) throw fail(403, 'join');
    await q('insert into room_picks (room, no, at, side) values ($1, $2, $3, $4) on conflict (room, no, at) do update set side = excluded.side', [r.code, me.no, at, side]);
    return true;
  });
  if (!done) throw fail(409, 'late');
  poke(r.code);
}
async function kick(code, p, no) {
  const r = await hosted(code, p);
  await db.q('update room_people set gone = true where room = $1 and no = $2', [r.code, Number(no) || 0]); await db.q('delete from room_picks where room = $1 and no = $2', [r.code, Number(no) || 0]);
  poke(r.code);
}
// 다음 단계로: 대기 > 고르기 > 결과 > 다음 질문 ... > 마무리. 화면이 보고 있던 단계를 같이 받아, 두 번 눌러도 한 단계만 갑니다.
async function go(code, p, from) {
  const r = await hosted(code, p); if (r.phase !== from.phase || r.at !== from.at || r.game !== from.game || r.phase === 'end') return;
  const last = r.at + 1 >= r.body.length, [phase, at] = r.phase === 'lobby' ? ['ask', 0] : r.phase === 'ask' ? ['show', r.at] : last ? ['end', r.at] : ['ask', r.at + 1];
  const moved = await db.q('update rooms set phase = $5, at = $6 where code = $1 and phase = $2 and at = $3 and game = $4 returning code', [r.code, r.phase, r.at, r.game, phase, at]);
  // 산 이용권의 시간은 무료 인원을 넘겨 처음 쓸 때부터 셉니다. 그 전의 연습은 시간을 쓰지 않습니다.
  if (moved.length && phase === 'ask' && r.paid && !r.started_at) await db.q(`update rooms set started_at = now(), closes_at = now() + make_interval(hours => $2::int) where code = $1 and started_at is null and (select count(*) from room_people where room = $1 and not gone) > $3`, [r.code, set.hours, set.free]);
  poke(r.code);
}

// ---------- 화면에 보낼 상태 ----------
const share = (a, b) => (a + b ? Math.round(a / (a + b) * 100) : null);
// 둘 다 답한 질문이 세 개 이상일 때만 서로 견줍니다.
function alike(x, y) { let n = 0, same = 0; for (const [at, side] of x) if (y.has(at)) { n++; if (y.get(at) === side) same++; } return n >= 3 ? { same, of: n } : null; }
async function load(code) {
  const r = await find(code), people = await db.q('select no, person, name from room_people where room = $1 and not gone order by no', [r.code]);
  const picks = r.phase === 'lobby' ? [] : await db.q('select no, at, side from room_picks where room = $1' + (r.phase === 'end' ? '' : ' and at = ' + Number(r.at)), [r.code]);
  const count = at => { const c = [0, 0]; picks.forEach(x => { if (x.at === at) c[x.side]++; }); return c; }, by = new Map(people.map(x => [x.no, new Map()])); picks.forEach(x => by.get(x.no) && by.get(x.no).set(x.at, x.side));
  const all = { code: r.code, game: r.game, phase: r.closed ? 'closed' : r.phase, at: r.at, of: r.body.length, people: people.length, cap: r.cap };
  if (r.closed) return { r, people, by, all };
  if (r.phase === 'ask' || r.phase === 'show') { all.q = r.body[r.at]; all.answered = picks.length; }
  if (r.phase === 'show') {
    all.result = count(r.at);
    // 표가 적을 때의 비율은 세계의 의견이라고 하기 어려워 30표부터 보여 줍니다.
    if (all.q.art) { const w = await S.tally(all.q.art); if (w.n >= 30) all.world = share(w.a, w.b); }
  }
  if (r.phase === 'end') {
    all.list = r.body.map((q, at) => ({ q, result: count(at) }));
    let best = null; people.forEach((x, i) => people.slice(i + 1).forEach(y => { const m = alike(by.get(x.no), by.get(y.no)); if (m && (!best || m.same / m.of > best.same / best.of || (m.same / m.of === best.same / best.of && m.of > best.of))) best = { names: [x.name, y.name], ...m }; }));
    all.best = best;
  }
  return { r, people, by, all };
}
// 받는 사람에 따라 다른 부분: 내가 고른 것, 나와 닮은 사람, 진행자에게만 보이는 것. 결과가 열리기 전에는 진행자에게도 누가 무엇을 골랐는지 보내지 않습니다.
function view({ r, people, by, all }, p) {
  const me = people.find(x => x.person === p.id), out = { ...all, me: me ? { name: me.name, pick: null } : null, host: isHost(r, p) };
  if (me && ['ask', 'show'].includes(all.phase)) out.me.pick = by.get(me.no).get(r.at) ?? null;
  if (me && all.phase === 'end') {
    out.me.picks = r.body.map((_, i) => by.get(me.no).get(i) ?? null);
    const near = people.filter(x => x !== me).map(x => ({ name: x.name, ...alike(by.get(me.no), by.get(x.no)) })).filter(x => x.of).sort((x, y) => y.same / y.of - x.same / x.of);
    out.me.near = near[0] || null; out.me.far = near.length > 1 ? near.at(-1) : null;
  }
  if (out.host) Object.assign(out, { key: r.key, paid: r.paid, missed: r.missed, closesAt: r.closes_at, started: !!r.started_at, names: people.map(x => ({ no: x.no, name: x.name })), pass: pass(), free: set.free });
  return out;
}
const state = async (code, p) => view(await load(code), p);

// ---------- 실시간 연결 (Server-Sent Events: 서버가 화면으로 계속 보내는 한 방향 연결) ----------
const lines = new Map(); // 방 번호 > 연결된 화면들
const send = (res, data) => res.write('data: ' + JSON.stringify(data) + '\n\n');
async function live(code, p, res) {
  const first = await state(code, p), c = first.code, set_ = lines.get(c) || new Set(), line = { p, res };
  if (set_.size >= set.pass.people + 50) throw fail(503, 'busy');
  if (res.closed) return; // 상태를 읽는 사이에 화면을 닫았습니다.
  lines.set(c, set_.add(line));
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' }).flushHeaders(); res.write('retry: 2000\n\n'); send(res, first);
  const beat = setInterval(() => res.write(': \n\n'), 25_000);
  res.on('close', () => { clearInterval(beat); set_.delete(line); if (!set_.size && lines.get(c) === set_) lines.delete(c); });
  poke(c); // 처음 상태를 읽은 뒤 연결되기까지 바뀐 것이 있을 수 있습니다.
}
// 여러 사람이 한꺼번에 골라도 0.2초에 한 번만 다시 읽어 모두에게 보냅니다.
const waiting = new Map();
function poke(code) {
  if (waiting.has(code) || !lines.has(code)) return;
  waiting.set(code, setTimeout(async () => {
    waiting.delete(code);
    try { const now = await load(code); for (const l of lines.get(code) || []) send(l.res, view(now, l.p)); } catch (e) { if (e.code !== 'gone') console.error(e.message); }
  }, 200));
}
const hangUp = () => { for (const s of lines.values()) for (const l of s) l.res.end(); };

// ---------- 이용권 ----------
const pass = () => (polar.live() && set.pass.product ? { price: set.pass.price, people: set.pass.people, hours: set.hours, days: set.days } : null);
async function home(p) {
  const sets = await db.q(`select id, title from sets where owner = $1 and status = 'live' order by created_at desc limit 20`, [p.id]);
  const rooms = await db.q(`select code, paid, cap from rooms where $1::uuid = any(hosts) and closes_at > now() order by created_at desc limit 5`, [p.id]);
  return { sets, rooms, free: set.free, hours: set.hours, pass: pass() };
}
async function buy(code, p) {
  const r = await hosted(code, p); if (!pass()) throw fail(409, 'shut'); if (r.paid) throw fail(409, 'have');
  const o = { id: S.rid(12), key: S.rid(24) };
  await db.q(`insert into orders (id, key, plan, price, status, person, room) values ($1, $2, 'room', $3, 'pending', $4, $5)`, [o.id, o.key, set.pass.price, p.id, r.code]);
  try {
    const c = await polar.checkout(o, { product: set.pass.product, success: '/room/' + r.code + '?paid=1', back: '/room/' + r.code });
    if (!/^https:\/\//.test(c.url)) throw new Error('checkout url');
    return { url: c.url };
  } catch (e) { console.error(e.message); await db.q('delete from orders where id = $1', [o.id]); throw fail(502, 'pay'); }
}

// ---------- 운영 ----------
async function dashboard() {
  const [d] = await db.q(`select count(*)::int as rooms, count(*) filter (where (select count(*) from room_people p where p.room = r.code) >= 3)::int as used, count(*) filter (where missed > 0)::int as full_, count(*) filter (where paid)::int as paid from rooms r where created_at > now() - interval '7 days'`);
  return { ...d, open: !!pass() };
}
// 닫힌 방은 이름과 고른 답까지 일주일 뒤에 모두 지웁니다.
const tidy = () => db.q(`delete from rooms where closes_at < now() - interval '7 days'`);

module.exports = { create, deal, takeKey, join, pick, kick, go, state, live, poke, hangUp, home, buy, dashboard, tidy, CODE };
