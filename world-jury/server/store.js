// 서비스의 규칙이 모두 모인 곳입니다. 화면이나 주소와는 상관없이 데이터만 다룹니다.
const crypto = require('crypto');
const db = require('./db');
const cfg = require('./config');
const polar = require('./polar');
const { verdict } = require('./stats');
const { QUESTIONS, TOPICS, SERIES, seriesOf } = require('../public/series');
const D = require('./daily');

const CATS = ['look', 'photo', 'food', 'home', 'shop', 'any'];
const REASONS = ['color', 'shape', 'clean', 'bold', 'trust'];
const fail = (status, code) => Object.assign(new Error(code), { status, code });
const rid = n => crypto.randomBytes(n).toString('base64url');

// ---------- 서명한 표 ----------
// 질문을 보여 줄 때 '누구에게, 언제, 어느 쪽 순서로' 보여 줬는지를 서명해 함께 보냅니다.
// 투표할 때 이것을 돌려받아 확인하므로, 보지도 않은 질문에 투표할 수 없습니다.
const mac = text => crypto.createHmac('sha256', cfg.secret).update(text).digest('base64url');
function seal(data) { const body = Buffer.from(JSON.stringify(data)).toString('base64url'); return body + '.' + mac('t.' + body); }
function open(token) {
  const [body, sig] = String(token || '').split('.');
  const want = Buffer.from(mac('t.' + body)), got = Buffer.from(sig || '');
  if (!body || want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  return JSON.parse(Buffer.from(body, 'base64url').toString());
}
// 같은 인터넷 주소에서 몰아주는 표를 막기 위한 표시. 하루마다 바뀌고 주소로 되돌릴 수 없습니다.
const netOf = ip => mac('n.' + new Date().toISOString().slice(0, 10) + '.' + ip).slice(0, 16);

// ---------- 사람 ----------
const COUNTRY = /^[A-Z]{2}$/;
async function person(id) { return (await db.q('select id, country, votes, tickets, last_vote from people where id = $1', [id]))[0] || null; }
// 어디에서 왔는지는 아래 이름 가운데 하나로만 적습니다. 자세한 주소나 검색어는 받지 않습니다.
const SOURCES = ['friend', 'search', 'kakao', 'instagram', 'facebook', 'threads', 'x', 'reddit', 'youtube', 'tiktok', 'hackernews', 'geeknews', 'other', 'direct'], STEPS = ['in', 'share', 'trial', 'verdict'];
const sourceOf = s => (SOURCES.includes(s) ? s : 'other');
async function newPerson(country, source) {
  const id = crypto.randomUUID();
  await db.q('insert into people (id, country, source) values ($1, $2, $3)', [id, COUNTRY.test(country) ? country : 'ZZ', sourceOf(source)]);
  return person(id);
}
async function setCountry(id, country) {
  if (!COUNTRY.test(country)) throw fail(400, 'country');
  await db.q('update people set country = $2 where id = $1', [id, country]);
}
// 내 기록 지우기: 내 질문과 사진은 삭제, 내가 던진 표는 누구 것인지 알 수 없게 됩니다.
// 결제한 질문은 환불과 보고서 확인에 필요하므로 남깁니다.
async function forget(id) {
  await db.tx(async q => {
    await q(`delete from questions where owner = $1 and kind = 'free'`, [id]);
    await q('update votes set net = null where person_id = $1', [id]);
    await q('delete from rooms where hosts[1] = $1 and not paid', [id]);
    await q('delete from people where id = $1', [id]);
  });
}
const publicMe = p => ({ country: p.country, votes: p.votes, tickets: p.tickets, toTicket: cfg.votesPerTicket - p.votes % cfg.votesPerTicket, make: !!cfg.maker.key });

// ---------- 결과 세기 ----------
async function tally(id, q = db.q) {
  const rows = await q(`select country, pick, count(*)::int as n from votes where question_id = $1 and counted group by country, pick`, [id]);
  const by = {}; let a = 0, b = 0;
  rows.forEach(r => { const c = by[r.country] || (by[r.country] = { c: r.country, a: 0, b: 0 }); if (r.pick) { c.b += r.n; b += r.n; } else { c.a += r.n; a += r.n; } });
  return { a, b, n: a + b, countries: Object.values(by).sort((x, y) => y.a + y.b - x.a - x.b || (x.c < y.c ? -1 : 1)) };
}

// ---------- 질문 보여 주기 ----------
// 새해처럼 때가 있는 기본 질문은 until 날짜가 지나면 새로 보여 주지 않습니다. 받은 표와 링크는 그대로 남습니다.
const stale = (now = Date.now()) => QUESTIONS.filter(q => q.until && now >= Date.parse(q.until)).map(q => q.id);
function show(q, p, source) {
  const flip = crypto.randomInt(2); // 왼쪽/오른쪽을 매번 섞어, 한쪽만 누르는 습관이 결과를 바꾸지 못하게 합니다.
  const sides = flip ? [1, 0] : [0, 1];
  return { id: q.id, cat: q.cat, art: q.art, paid: q.kind === 'paid', sides: q.art ? sides : sides.map(s => '/p/' + q.id + '/' + s + '.jpg'), order: sides, token: seal({ q: q.id, p: p.id, f: flip, s: source, t: Date.now() }) };
}
// 방문자가 적을 때 표가 여러 질문에 흩어지지 않도록, 누구에게나 이 질문들을 먼저 보여 줍니다.
const LEAD = ['pizza', 'paper', 'newyear', 'shoes', 'ketchup', 'cereal', 'button', 'pet', 'mint', 'shower', 'chicken', 'power', 'time', 'hotdog', 'tomato', 'lion', 'water', 'seat', 'reborn', 'dinner'];
// 묶음마다 아직 답하지 않은 첫 질문만 내보냅니다. on은 방금 답한 질문이 든 묶음에서 이어질 질문입니다.
async function inSeries(p, skip) {
  const seen = (await db.q('select question_id as id from votes where person_id = $1 order by created_at desc', [p.id])).map(v => v.id);
  const past = new Set([...seen, ...skip]), now = seen.length && seriesOf(seen[0]), first = s => s.ids.find(id => !past.has(id));
  const heads = SERIES.map(first).filter(Boolean);
  return { on: (now && first(now)) || null, heads, hide: SERIES.flatMap(s => s.ids).filter(id => !heads.includes(id)) };
}
const idsOf = topic => QUESTIONS.filter(q => q.topic === topic).map(q => q.id);
// topic을 고르면 그 주제의 기본 질문만, 고르지 않으면 사회와 정책(issue)을 뺀 모든 질문을 보여 줍니다.
async function next(p, skip = [], topic = '') {
  const only = TOPICS.includes(topic) ? idsOf(topic) : null;
  skip = [...skip, ...stale(), ...(only ? [] : idsOf('issue'))];
  const line = await inSeries(p, skip);
  // 하루의 첫 질문은 오늘의 질문입니다. 주제를 직접 고른 사람에게는 끼어들지 않습니다.
  const now = D.dayOf(), today = only ? null : D.daily(now);
  // 이야기 중간이면 그 묶음을 끝까지 이어 갑니다. 아니면 처음 세 번은 기본 질문, 그 뒤로는 유료와 무료 질문을 번갈아 먼저 보여 줍니다.
  const [q] = await db.q(`
    select q.* from questions q
    where q.status = 'live' and q.owner is distinct from $1 and (q.countries is null or $2 = any(q.countries))
      and not exists (select 1 from votes v where v.question_id = q.id and v.person_id = $1)
      and not exists (select 1 from reports r where r.question_id = q.id and r.person_id = $1) and q.id <> all($5::text[])
      and ($6::text[] is null or q.id = any($6))
    order by case when q.id = $10 then 0 when q.id = any($11::text[]) then 2 else 1 end, case when q.id = $9 then 0 else 1 end, case when $3 then (case q.kind when 'seed' then 0 else 1 end)
                  else (case q.kind when 'paid' then $4::int when 'free' then 1 else 3 end) end,
             case when q.kind = 'seed' then null else q.live_at end nulls last, array_position($8::text[], q.id) nulls last, case when q.id = any($7::text[]) then 0 else 1 end, random()
    limit 1`, [p.id, p.country, p.votes < 3, p.votes % 2 ? 0 : 2, [...skip, ...line.hide], only, LEAD, line.heads, line.on, today, D.later(now)]);
  return q ? { ...show(q, p, 'feed'), today: q.id === today } : null;
}
async function byLink(id, p) {
  // 유료 질문은 링크로 열 수 없습니다. 아는 사람끼리 결과를 바꾸는 것을 막습니다.
  const [q] = await db.q(`select * from questions where id = $1 and kind <> 'paid' and status in ('live','done')`, [id]);
  if (!q) throw fail(404, 'gone');
  const [mine] = p ? await db.q('select pick from votes where question_id = $1 and person_id = $2', [id, p.id]) : [];
  if (q.status === 'done' || mine || (p && q.owner === p.id)) {
    return { done: true, id, cat: q.cat, art: q.art, sides: q.art ? [0, 1] : [0, 1].map(s => '/p/' + id + '/' + s + '.jpg'), order: [0, 1], mine: mine ? mine.pick : null, result: await tally(id) };
  }
  return show(q, p, 'link');
}

// ---------- 오늘의 질문과 이야기 모아 보기 ----------
// 투표한 뒤에 붙이는 소식: 며칠째인지, 어제의 질문이 그 뒤로 어떻게 됐는지, 마친 이야기에서 내가 고른 것.
const ENOUGH = 10; // 표가 이보다 적으면 많은 쪽을 말하지 않습니다.
async function after(p, id) {
  const now = D.dayOf(), series = seriesOf(id), isDaily = id === D.daily(now), ends = series && series.ids[series.ids.length - 1] === id;
  if (!isDaily && !ends) return {};
  const mine = await db.q('select question_id as id, pick, created_at from votes where person_id = $1', [p.id]), pickOf = new Map(mine.map(v => [v.id, v.pick])), out = {};
  // 사이에 표를 던진 사람만 결과를 봅니다. 투표하지 않은 질문의 결과는 보내지 않습니다.
  const look = async x => { const r = await tally(x), pick = pickOf.get(x), same = pick ? r.b : r.a; return { id: x, pick, n: r.n, same: r.n ? Math.round(same / r.n * 100) : null, most: r.n < ENOUGH || r.a === r.b ? null : same * 2 > r.n }; };
  if (isDaily) {
    const y = D.daily(now - 1);
    out.daily = { streak: D.streak(new Map(mine.map(v => [v.id, D.dayOf(new Date(v.created_at).getTime())])), now), left: Math.ceil(D.left() / 3600_000), before: y && y !== id && pickOf.has(y) ? await look(y) : null };
  }
  if (ends) { const ids = series.ids.filter(x => pickOf.has(x)); if (ids.length > 2) out.story = await Promise.all(ids.map(look)); }
  return out;
}

// ---------- 투표 ----------
async function vote(p, token, position, ip) {
  const t = open(token);
  if (!t || t.p !== p.id || (position !== 0 && position !== 1)) throw fail(400, 'token');
  if (Date.now() - t.t > 3600_000) throw fail(410, 'old');
  const seen = Math.max(t.t, p.last_vote ? new Date(p.last_vote).getTime() : 0);
  if (Date.now() - seen < cfg.minLookMs) throw fail(429, 'fast');
  const pick = t.f ? 1 - position : position, net = netOf(ip);
  const done = await db.tx(async q => {
    const [x] = await q('select * from questions where id = $1 for update', [t.q]);
    if (!x || !['live', 'done'].includes(x.status)) throw fail(404, 'gone');
    if (x.owner === p.id) throw fail(403, 'own');
    // 유료 질문의 나라별 결과는 주문한 사람만 봅니다.
    const seen_ = async () => { const r = await tally(x.id, q); return x.kind === 'paid' ? { a: r.a, b: r.b, n: r.n, countries: [] } : r; };
    if (x.status === 'done') return { closed: true, id: x.id, pick, result: await seen_(), me: publicMe(p) };
    const [same] = await q('select count(*)::int as n from votes where question_id = $1 and net = $2', [x.id, net]);
    const counted = same.n < cfg.perNetwork;
    const added = await q(`insert into votes (question_id, person_id, pick, country, source, counted, net) values ($1,$2,$3,$4,$5,$6,$7) on conflict (question_id, person_id) do nothing returning pick`,
      [x.id, p.id, pick, p.country, t.s, counted, net]);
    if (!added.length) throw fail(409, 'again');
    const [me] = await q(`update people set votes = votes + 1, last_vote = now(), tickets = tickets + case when (votes + 1) % $2 = 0 then 1 else 0 end where id = $1 returning *`, [p.id, cfg.votesPerTicket]);
    if (x.target) {
      const [c] = await q(`select count(*)::int as n from votes where question_id = $1 and counted and source = 'feed'`, [x.id]);
      if (c.n >= x.target) {
        await q(`update questions set status = 'done', done_at = now() where id = $1`, [x.id]);
        await q(`update orders set status = 'delivered' where question_id = $1 and status = 'paid'`, [x.id]);
      }
    }
    return { id: x.id, pick, paid: x.kind === 'paid', result: await seen_(), me: publicMe(me), gained: me.votes % cfg.votesPerTicket === 0 };
  });
  // 표는 이미 저장됐으므로, 덧붙이는 소식을 못 만들어도 투표는 성공으로 답합니다.
  return done.closed ? done : { ...done, ...await after(p, done.id).catch(e => { console.error(e.message); return {}; }) };
}
async function reason(p, id, why) {
  if (!REASONS.includes(why)) throw fail(400, 'reason');
  await db.q(`update votes set reason = $3 where question_id = $1 and person_id = $2 and created_at > now() - interval '10 minutes'`, [id, p.id, why]);
}
async function report(p, id) {
  await db.tx(async q => {
    const [x] = await q(`select kind from questions where id = $1 and status in ('live','done') for update`, [id]);
    if (!x || x.kind === 'seed') return;
    await q('insert into reports (question_id, person_id) values ($1, $2) on conflict do nothing', [id, p.id]);
    const [c] = await q('select count(*)::int as n from reports where question_id = $1', [id]);
    if (c.n >= cfg.reportsToHide) await q(`update questions set status = 'hidden' where id = $1`, [id]);
  });
}

// ---------- 무료로 묻기 ----------
async function ask(p, cat, photos) {
  if (!CATS.includes(cat)) throw fail(400, 'cat');
  return db.tx(async q => {
    const paid = await q('update people set tickets = tickets - 1 where id = $1 and tickets > 0 returning id', [p.id]);
    if (!paid.length) throw fail(402, 'ticket');
    const id = rid(6);
    await q(`insert into questions (id, kind, owner, cat, target, status) values ($1, 'free', $2, $3, $4, 'review')`, [id, p.id, cat, cfg.freeTarget]);
    for (const s of [0, 1]) await q('insert into photos values ($1, $2, $3)', [id, s, photos[s]]);
    return { id };
  });
}
async function mine(p) {
  const list = await db.q(`select id, cat, status, target from questions where owner = $1 and kind = 'free' order by created_at desc limit 30`, [p.id]);
  return Promise.all(list.map(async x => ({ ...x, sides: [0, 1].map(s => '/p/' + x.id + '/' + s + '.jpg'), result: await tally(x.id) })));
}
async function remove(p, id) { await db.q(`delete from questions where id = $1 and owner = $2 and kind = 'free'`, [id, p.id]); }

// 나와 통하는 나라: 내가 투표한 질문에서 다른 사람들이 나와 같은 쪽을 고른 비율
async function close(p) {
  const rows = await db.q(`select o.country as c, count(*)::int as n, count(*) filter (where o.pick = m.pick)::int as same
    from votes m join votes o on o.question_id = m.question_id and o.person_id is distinct from m.person_id and o.counted
    where m.person_id = $1 group by o.country`, [p.id]);
  const n = rows.reduce((s, r) => s + r.n, 0), same = rows.reduce((s, r) => s + r.same, 0);
  return { votes: p.votes, n, world: n ? Math.round(same / n * 100) : null, list: rows.filter(r => r.n >= 10 && r.c !== 'ZZ').map(r => ({ c: r.c, n: r.n, percent: Math.round(r.same / r.n * 100) })).sort((a, b) => b.percent - a.percent || b.n - a.n).slice(0, 10) };
}

// ---------- 사진 ----------
async function photo(id, side, access) {
  const [x] = await db.q('select p.jpeg, q.status, q.owner, q.kind, o.key from photos p join questions q on q.id = p.question_id left join orders o on o.question_id = q.id where p.question_id = $1 and p.side = $2', [id, side]);
  if (!x) return null;
  const open_ = ['live', 'done'].includes(x.status);
  // 승인되기 전의 사진은 올린 사람, 주문한 사람, 운영자만 봅니다.
  if (!open_ && !access.admin && !(access.person && x.owner === access.person) && !(access.key && access.key === x.key)) return null;
  return { jpeg: Buffer.from(x.jpeg), public: open_ };
}

// ---------- 팔 수 있는지 ----------
// 최근 7일 동안 5번 이상 투표한 사람이 충분할 때만 주문을 받습니다. 못 지킬 약속을 팔지 않기 위해서입니다.
async function capacity(countries) {
  const only = countries && countries.length ? countries : null;
  const [w] = await db.q(`with a as (select person_id, count(*)::int as n from votes where created_at > now() - interval '7 days' and person_id is not null and ($1::text[] is null or country = any($1::text[])) group by person_id)
    select count(*) filter (where n >= 5)::int as people, coalesce(sum(n), 0)::int as votes from a`, [only]);
  const [o] = await db.q(`select coalesce(sum(greatest(0, q.target - (select count(*) from votes v where v.question_id = q.id and v.counted and v.source = 'feed'))), 0)::int as due from questions q where q.kind = 'paid' and q.status in ('review','live')`);
  return { people: w.people, votes: w.votes, due: o.due };
}
const fits = (plan, c) => plan.votes <= c.people * 0.5 && c.due + plan.votes <= c.votes * 0.4;
async function plans(countries) {
  const c = await capacity(), n = countries && countries.length ? await capacity(countries) : c;
  return Object.entries(cfg.plans).map(([id, p]) => ({ id, votes: p.votes, price: p.price, countries: p.countries, open: polar.ready() && !!p.product && (cfg.polar.sandbox || fits(p, p.countries ? { ...n, due: c.due } : c)) }));
}

// ---------- 주문 ----------
async function order(p, { plan: name, cat, countries }, photos) {
  const plan = Object.hasOwn(cfg.plans, name) && cfg.plans[name];
  if (!plan || !CATS.includes(cat)) throw fail(400, 'plan');
  const only = plan.countries && Array.isArray(countries) && countries.length ? [...new Set(countries)].slice(0, 20) : null;
  if (only && !only.every(c => COUNTRY.test(c))) throw fail(400, 'country');
  if (!(await plans(only)).find(x => x.id === name).open) throw fail(409, 'full');
  const qid = rid(6), o = { id: rid(12), key: rid(24), plan: name };
  await db.tx(async q => {
    await q(`insert into questions (id, kind, owner, cat, target, countries, status) values ($1, 'paid', $2, $3, $4, $5, 'unpaid')`, [qid, p.id, cat, plan.votes, only]);
    for (const s of [0, 1]) await q('insert into photos values ($1, $2, $3)', [qid, s, photos[s]]);
    await q(`insert into orders (id, key, question_id, plan, price, status) values ($1,$2,$3,$4,$5,'pending')`, [o.id, o.key, qid, name, plan.price]);
  });
  try {
    const c = await polar.checkout(o);
    if (!/^https:\/\//.test(c.url) && cfg.production) throw new Error('checkout url');
    return { url: c.url, key: o.key };
  } catch (e) {
    console.error(e.message);
    await db.tx(async q => { await q('delete from orders where id = $1', [o.id]); await q('delete from questions where id = $1', [qid]); });
    throw fail(502, 'pay');
  }
}
// AI로 만드는 추가 횟수를 샀을 때. 받을 사람이 없거나 금액이 다르면 돌려줍니다.
async function more(q, o, d) {
  const pack = cfg.maker.pack, net = Number.isInteger(d.net_amount) ? d.net_amount : o.price, wrong = d.product_id !== pack.product || net < o.price;
  const [who] = wrong ? [] : await q('update people set makes = makes + $2 where id = $1 returning id', [o.person, pack.makes]);
  await q('update orders set status = $2, polar_order = $3, net = $4, paid_at = now(), note = $5 where id = $1', [o.id, who ? 'delivered' : 'refund_due', d.id, net, wrong ? '상품이나 금액이 다름' : who ? null : '산 사람의 기록이 지워짐']);
}
// 모임용 방의 이용권을 샀을 때. 방이 없어졌거나 이미 산 방이면 돌려줍니다.
async function roomPass(q, o, d) {
  const pass = cfg.room.pass, net = Number.isInteger(d.net_amount) ? d.net_amount : o.price, wrong = d.product_id !== pass.product || net < o.price;
  const [r] = wrong ? [] : await q(`update rooms set paid = true, cap = $2, closes_at = now() + make_interval(days => $3::int) where code = $1 and not paid returning code`, [o.room, pass.people, cfg.room.days]);
  await q('update orders set status = $2, polar_order = $3, net = $4, paid_at = now(), note = $5 where id = $1', [o.id, r ? 'delivered' : 'refund_due', d.id, net, wrong ? '상품이나 금액이 다름' : r ? null : '방이 없거나 이미 이용권이 있음']);
  return o.room;
}
// Polar가 보낸 알림 처리. 같은 알림이 여러 번 와도 한 번만 처리합니다. 방의 상태가 바뀌었으면 그 방 번호를 돌려줍니다.
async function paymentEvent(e) {
  return db.tx(async q => {
    const fresh = await q('insert into webhook_events (id) values ($1) on conflict do nothing returning id', [e.id]);
    if (!fresh.length || !e.data) return;
    if (e.type === 'order.paid') {
      const [o] = await q('select * from orders where id = $1 for update', [String((e.data.metadata || {}).order || '')]);
      if (!o || o.status !== 'pending') return;
      if (o.plan === 'more') return void await more(q, o, e.data);
      if (o.plan === 'room') return roomPass(q, o, e.data);
      const [x] = await q(`update questions set status = 'review' where id = $1 and status = 'unpaid' returning id`, [o.question_id]);
      const net = Number.isInteger(e.data.net_amount) ? e.data.net_amount : o.price, wrong = e.data.product_id !== cfg.plans[o.plan].product || net < o.price;
      // 질문이 이미 지워졌거나 금액이 다르면 받지 않고 돌려줍니다.
      await q(`update orders set status = $2, polar_order = $3, net = $4, paid_at = now(), note = $5 where id = $1`,
        [o.id, x && !wrong ? 'paid' : 'refund_due', e.data.id, net, x ? (wrong ? '상품이나 금액이 다름' : null) : '질문이 없음']);
      if (x && wrong) await q(`update questions set status = 'rejected' where id = $1`, [o.question_id]);
    } else if (e.type === 'order.refunded') {
      if (Number.isInteger(e.data.net_amount) && e.data.refunded_amount < e.data.net_amount) return; // 일부 환불
      const [was] = await q('select status from orders where polar_order = $1 for update', [String(e.data.id)]);
      const [o] = await q(`update orders set status = 'refunded' where polar_order = $1 returning question_id, plan, person, room`, [String(e.data.id)]);
      if (o && o.plan === 'more' && was.status === 'delivered') await q('update people set makes = greatest(0, makes - $2) where id = $1', [o.person, cfg.maker.pack.makes]);
      if (o && o.plan === 'room') {
        if (was.status === 'delivered') await q(`update rooms set paid = false, cap = $2, closes_at = least(closes_at, now() + interval '1 day') where code = $1`, [o.room, cfg.room.free]);
        return o.room;
      }
      if (o) await q(`update questions set status = 'rejected' where id = $1 and status in ('review','live','hidden')`, [o.question_id]);
    }
  });
}
async function receipt(key) {
  const [o] = await db.q('select o.*, q.cat, q.target, q.countries, q.status as qstatus from orders o left join questions q on q.id = o.question_id where o.key = $1 and o.plan not in (\'more\', \'room\')', [String(key)]);
  if (!o) throw fail(404, 'gone');
  const out = { plan: o.plan, status: o.status, question: o.qstatus, cat: o.cat, target: o.target, countries: o.countries, deliverBy: o.deliver_by, result: null, reasons: [], verdict: null, sides: null };
  if (o.question_id && o.status !== 'pending') {
    out.result = await tally(o.question_id); out.verdict = verdict(out.result.a, out.result.b);
    out.sides = [0, 1].map(s => '/p/' + o.question_id + '/' + s + '.jpg?key=' + o.key);
    out.reasons = await db.q(`select reason, pick, count(*)::int as n from votes where question_id = $1 and counted and reason is not null group by reason, pick`, [o.question_id]);
  }
  return out;
}

// ---------- 운영 ----------
async function review(id, ok) {
  await db.tx(async q => {
    const [x] = await q(`select * from questions where id = $1 and status in ('review','hidden') for update`, [id]);
    if (!x) return;
    if (ok) {
      await q('delete from reports where question_id = $1', [id]);
      await q(`update questions set status = 'live', live_at = coalesce(live_at, now()) where id = $1`, [id]);
      await q(`update orders set deliver_by = coalesce(deliver_by, now() + make_interval(days => $2::int)) where question_id = $1`, [id, cfg.deliverDays]);
    } else {
      await q(`update questions set status = 'rejected' where id = $1`, [id]);
      await q('delete from photos where question_id = $1', [id]);
      await q(`update orders set status = 'refund_due', note = '사진이 승인되지 않음' where question_id = $1 and status in ('paid','delivered')`, [id]);
    }
  });
}
let sweeping = null; // 동시에 두 번 돌지 않게, 이미 돌고 있으면 그것이 끝나기를 기다립니다.
const sweep = () => sweeping || (sweeping = tidy().finally(() => { sweeping = null; }));
async function tidy() {
  // 기한을 넘긴 유료 질문은 전액 환불합니다. 그때까지 모인 결과는 계속 볼 수 있습니다.
  const late = await db.q(`update orders o set status = 'refund_due', note = '기한 안에 표를 채우지 못함' from questions q where q.id = o.question_id and o.status = 'paid' and o.deliver_by < now() and q.status <> 'done' returning o.question_id`);
  const slow = await db.q(`update orders o set status = 'refund_due', note = '사진을 제때 확인하지 못함' from questions q where q.id = o.question_id and o.status = 'paid' and q.status = 'review' and o.paid_at < now() - make_interval(days => $1::int) returning o.question_id`, [cfg.reviewDays]);
  // 투표를 받던 질문만 '끝'으로 바꿉니다. 확인 전이거나 신고로 숨긴 사진이 다시 공개되면 안 됩니다.
  for (const l of [...late, ...slow]) await db.q(`update questions set status = case status when 'live' then 'done' else 'rejected' end, done_at = now() where id = $1`, [l.question_id]);
  for (const o of await db.q(`select * from orders where status = 'refund_due' and refund_tries < 5 and polar_order is not null`)) {
    await db.q('update orders set refund_tries = refund_tries + 1 where id = $1', [o.id]);
    try { await polar.refund(o.polar_order, o.net, o.note || ''); await db.q(`update orders set status = 'refunded' where id = $1`, [o.id]); } catch (e) { console.error('환불 실패', o.id, e.message); }
  }
  await db.q(`delete from questions where status = 'unpaid' and created_at < now() - interval '2 days'`);
  await db.q(`delete from orders where status = 'pending' and created_at < now() - interval '30 days'`);
  await db.q(`delete from photos p using questions q where q.id = p.question_id and q.status in ('done','rejected') and coalesce(q.done_at, q.created_at) < now() - make_interval(days => $1::int)`, [cfg.keepDays]);
  await db.q(`update votes set net = null where net is not null and created_at < now() - interval '2 days'`);
  await db.q(`delete from webhook_events where at < now() - interval '30 days'`);
}
// ---------- 성격 재판 ----------
// 유형과 나라별 인원만 셉니다. 누가 어떤 유형인지, 무엇을 골랐는지는 남기지 않습니다.
const TRIAL_TYPES = Object.keys(require('../public/trial-words').TRIAL.TYPES);
let trialNets = new Map(), trialDay = '';
async function countTrial(type, country, ip) {
  if (!TRIAL_TYPES.includes(type)) throw fail(400, 'type');
  // 같은 인터넷 주소에서 하루에 몇 번까지만 셉니다. 이 표시는 서버 메모리에만 있고 하루가 지나면 버립니다.
  const day = new Date().toISOString().slice(0, 10), net = netOf(ip); if (day !== trialDay) { trialDay = day; trialNets = new Map(); }
  const n = (trialNets.get(net) || 0) + 1; if (n > cfg.perNetwork) return; trialNets.set(net, n);
  await db.q('insert into trials (type, country, n) values ($1, $2, 1) on conflict (type, country) do update set n = trials.n + 1', [type, COUNTRY.test(country) ? country : 'ZZ']);
}
async function trials(country) {
  const rows = await db.q('select type, sum(n)::int as n, coalesce(sum(n) filter (where country = $1), 0)::int as home from trials group by type', [COUNTRY.test(country) ? country : '']);
  const of = k => Object.fromEntries(TRIAL_TYPES.map(x => [x, (rows.find(r => r.type === x) || { [k]: 0 })[k]]));
  return { world: of('n'), home: of('home') };
}

// ---------- 방문 세기 ----------
// 날짜, 한 일, 온 곳마다 숫자 하나만 늘립니다. 누구인지는 받지도 적지도 않습니다.
async function countVisit(step, source) {
  if (!STEPS.includes(step)) throw fail(400, 'step');
  await db.q(`insert into visits (day, step, source, n) values ((now() at time zone 'UTC')::date, $1, $2, 1) on conflict (day, step, source) do update set n = visits.n + 1`, [step, sourceOf(source)]);
}
// 최근 30일: 온 곳마다 몇 번 들어와서 몇 명이 투표하고, 다섯 번 넘게 하고, 다른 날 또 했는지
async function funnel() {
  const seen = await db.q(`select source, step, sum(n)::int as n from visits where day > (now() at time zone 'UTC')::date - 30 group by source, step`);
  const people = await db.q(`select source, count(*)::int as one, count(*) filter (where votes >= 5)::int as five,
      count(*) filter (where (select count(distinct (v.created_at at time zone 'UTC')::date) from votes v where v.person_id = p.id) > 1)::int as again
    from people p where votes > 0 and source is not null and created_at > now() - interval '30 days' group by source`);
  const steps = Object.fromEntries(STEPS.map(k => [k, seen.filter(r => r.step === k).reduce((s, r) => s + r.n, 0)]));
  const sources = SOURCES.map(k => { const p = people.find(r => r.source === k) || {}, i = seen.find(r => r.source === k && r.step === 'in'); return { source: k, in: i ? i.n : 0, one: p.one || 0, five: p.five || 0, again: p.again || 0 }; });
  const countries = await db.q(`select country, count(*)::int as n from people where votes > 0 and created_at > now() - interval '30 days' group by country order by n desc, country limit 10`);
  return { steps, sources: sources.filter(s => s.in || s.one).sort((a, b) => b.in - a.in || b.one - a.one), countries };
}

async function dashboard() {
  const [n] = await db.q(`select
    (select count(*)::int from votes where created_at > now() - interval '1 day') as votes_day, (select count(*)::int from votes where created_at > now() - interval '7 days') as votes_week,
    (select count(*)::int from votes where source = 'link' and created_at > now() - interval '7 days') as links_week,
    (select count(*)::int from people where created_at > now() - interval '7 days' and votes > 0) as people_week,
    (select coalesce(sum(net),0)::int from orders where status in ('paid','delivered') and paid_at > now() - interval '30 days') as money,
    (select count(*)::int from orders where status in ('paid','delivered') and paid_at > now() - interval '30 days') as orders`);
  // 처음 온 사람이 다음 날 다시 투표했는지. 이 서비스가 살아남을지 보여 주는 가장 중요한 숫자입니다.
  const [r] = await db.q(`with d as (select id, (created_at at time zone 'UTC')::date as day from people where votes > 0 and created_at > now() - interval '30 days')
    select count(*)::int as n, count(*) filter (where exists (select 1 from votes v where v.person_id = d.id and (v.created_at at time zone 'UTC')::date = d.day + 1))::int as back from d where day < (now() at time zone 'UTC')::date - 1`);
  const queue = await db.q(`select q.id, q.kind, q.cat, q.status, q.created_at, (select count(*)::int from reports r where r.question_id = q.id) as reports from questions q where q.status in ('review','hidden') order by (q.kind = 'paid') desc, q.created_at limit 50`);
  const orders = await db.q(`select o.plan, o.room, o.status, o.net, o.price, o.paid_at, o.deliver_by, o.note, o.refund_tries, o.key, q.target, (select count(*)::int from votes v where v.question_id = q.id and v.counted and v.source = 'feed') as got from orders o left join questions q on q.id = o.question_id where o.status <> 'pending' order by o.paid_at desc limit 30`);
  return { ...n, cohort: r.n, back: r.back, capacity: await capacity(), funnel: await funnel(), queue, orders_: orders };
}

module.exports = { rid, netOf, stale, CATS, REASONS, fail, mac, person, newPerson, setCountry, forget, publicMe, next, byLink, vote, reason, report, ask, mine, remove, close, photo, capacity, plans, order, paymentEvent, receipt, review, sweep, dashboard, countTrial, trials, countVisit, tally };
