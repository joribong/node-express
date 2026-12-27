// 모두에게 공개한 묶음: 공개 신청, 좋아요, 인기 순위. 묶음을 만들고 푸는 규칙은 maker.js에 있습니다.
const crypto = require('crypto');
const db = require('./db');
const { fail } = require('./store');

// 최근 7일 동안 받은 좋아요가 많은 순서입니다. 같으면 전체 좋아요, 푼 사람, 최근에 공개된 순서로 봅니다.
const COUNT = `select s.*, count(a.*) filter (where a.counted)::int as plays, count(a.*) filter (where a.counted and a.liked_at is not null)::int as likes,
    count(a.*) filter (where a.counted and a.liked_at > now() - interval '7 days')::int as week from sets s left join set_answers a on a.set_id = s.id`;
const RANK = `select *, rank() over (partition by lang order by week desc, likes desc)::int as place from (${COUNT} where s.status = 'live' and s.share = 'yes' group by s.id) c`;
const ORDER = { top: 'week desc, likes desc, plays desc, shared_at desc', new: 'shared_at desc' };
const cover = s => { const q = s.body.find(x => x.a.photo !== x.b.photo) || s.body[0]; return [q.a.photo, q.b.photo].map(k => (/^own\d$/.test(k) ? `/make/own/${s.id}/${k[3]}.jpg` : `/make/p/${k}.jpg`)); };
const card = s => ({ id: s.id, title: s.title, lang: s.lang, cover: cover(s), plays: s.plays, likes: s.likes, place: s.week && s.place ? s.place : null });

async function list(p, sort, lang) {
  const by = Object.hasOwn(ORDER, sort) ? ORDER[sort] : ORDER.top;
  const rows = await db.q(`select r.*, exists (select 1 from set_answers m where m.set_id = r.id and m.person_id = $1) as done from (${RANK}) r where $2 = '' or lang = $2 order by ${by}, id limit 60`, [p.id, lang]);
  return rows.map(s => ({ ...card(s), done: s.done, own: s.owner === p.id }));
}
async function mine(p) {
  const rows = await db.q(`select c.*, r.place from (${COUNT} where s.owner = $1 group by s.id) c left join (${RANK}) r on r.id = c.id order by c.created_at desc limit 30`, [p.id]);
  return rows.map(s => ({ ...card(s), status: s.status, share: s.share, n: s.plays }));
}
// 인기 있는 것과 아직 적게 풀린 것을 반반씩 권해, 새로 올라온 묶음도 좋아요를 받을 기회를 줍니다.
async function next(p, s) {
  const by = crypto.randomInt(2) ? ORDER.top : 'plays, shared_at desc';
  const [x] = await db.q(`select * from (${RANK}) r where lang = $2 and id <> $3 and owner is distinct from $1
    and not exists (select 1 from set_answers m where m.set_id = r.id and m.person_id = $1) and not exists (select 1 from set_reports t where t.set_id = r.id and t.person_id = $1) order by ${by}, id limit 1`, [p.id, s.lang, s.id]);
  return x ? { id: x.id, title: x.title } : null;
}
const likes = async id => (await db.q('select count(*)::int as n from set_answers where set_id = $1 and counted and liked_at is not null', [id]))[0].n;
// 다 풀고 난 화면에 더하는 것
const extra = async (s, p, mine_) => ({ likes: await likes(s.id), liked: !!(mine_ && mine_.liked_at), next: s.owner === p.id ? null : await next(p, s) });

// 다섯 개를 다 고른 사람만 누를 수 있습니다. 만든 사람은 답이 저장되지 않으므로 자기 것에 누를 수 없습니다.
async function like(id, p, on) {
  const [a] = await db.q(`update set_answers a set liked_at = case when $3 then coalesce(a.liked_at, now()) end from sets s where s.id = a.set_id and s.status = 'live' and a.set_id = $1 and a.person_id = $2 returning a.set_id`, [id, p.id, on]);
  if (!a) throw fail(403, 'play');
  return { liked: on, likes: await likes(id) };
}
// 공개는 신청이고, 운영자가 확인해야 순위에 올라갑니다. 한 번 거절된 묶음은 다시 신청할 수 없습니다.
async function share(id, p, on) {
  const [s] = await db.q(`update sets set share = case when $3 then (case share when 'no' then 'ask' else share end) else (case share when 'never' then share else 'no' end) end, shared_at = case when $3 then shared_at end
    where id = $1 and owner = $2 and status in ('review', 'live') returning share`, [id, p.id, on]);
  if (!s) throw fail(404, 'gone');
  return s;
}

module.exports = { list, mine, extra, like, share };
