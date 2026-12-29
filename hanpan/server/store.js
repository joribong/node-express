const LISTS = require('../public/lists');
const crypto = require('crypto');
const cfg = require('./config');
const { q } = require('./db');
const { clean, looksLikeGame } = require('../public/wrap');

const fail = (status, code) => Object.assign(new Error(code), { status, code });
const mac = s => crypto.createHmac('sha256', cfg.secret).update(s).digest('base64url').slice(0, 32);
const newId = () => crypto.randomBytes(8).toString('base64url').replace(/[-_]/g, 'x');
const text = (v, max) => String(v ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const today = () => new Date().toISOString().slice(0, 10); // 전 세계가 같은 하루를 쓰도록 UTC 기준
const MADE = ['claude', 'chatgpt', 'gemini', 'other', 'hand'];
const WHY = ['copy', 'adult', 'hate', 'scam', 'broken', 'other'];

const person = async id => (await q('select id, name from people where id = $1', [id]))[0];
const newPerson = async () => (await q('insert into people (id) values ($1) returning id, name', [crypto.randomUUID()]))[0];
const nameOf = p => p.name || '';

const CARD = `g.id, g.kind, g.thumb, g.kinds, g.title, g.how, g.made_with as made, g.status, g.created_at as at, coalesce(p.name, '') as by,
  (select count(*)::int from plays x where x.game = g.id) as players, (select count(*)::int from plays x where x.game = g.id and x.liked) as likes`;

// 주인이 '별로예요'로 고른 게임은 지우지 않고 목록, 오늘의 한 판, 다음 게임에서만 뺍니다. 링크로는 그대로 열립니다.
const SHOWN = `g.status = 'live' and not exists (select 1 from picks k where k.game = g.id and k.v = -1)`;
// 고르는 사람이 볼 숫자: 시작한 사람, 한 판을 끝낸 사람, 여러 번 한 사람. 누가 했는지는 담지 않습니다.
const usage = () => q(`select g.id, g.title, count(*)::int as started, count(*) filter (where exists (select 1 from scores s where s.game = p.game and s.person = p.person))::int as finished, count(*) filter (where p.n > 1)::int as again, count(*) filter (where p.liked)::int as liked
  from plays p join games g on g.id = p.game where g.status = 'live' group by g.id, g.title order by started desc, finished desc limit 30`);
const picks = () => q('select k.game as id, k.v, g.title from picks k join games g on g.id = k.game order by k.at desc');
async function setPick(id, v) {
  if (![1, -1, 0].includes(v)) throw fail(400, 'pick');
  if (!(await q('select 1 from games where id = $1', [String(id)])).length) throw fail(404, 'gone');
  if (v) await q('insert into picks (game, v) values ($1, $2) on conflict (game) do update set v = excluded.v, at = now()', [String(id), v]);
  else await q('delete from picks where game = $1', [String(id)]);
}

async function dailyId() {
  const day = today();
  const [now] = await q(`select d.game from daily d join games g on g.id = d.game and ${SHOWN} where d.day = $1`, [day]);
  if (now) return now.game;
  // 어제와 겹치지 않게, 날짜로 섞은 순서에서 하나를 고릅니다.
  await q(`insert into daily (day, game) select $1::date, g.id from games g where ${SHOWN}
    order by (g.id = any($3)) desc, (g.id in (select game from daily where day >= $1::date - 21 and day < $1::date)), md5(g.id || $2) limit 1 on conflict (day) do update set game = excluded.game`, [day, day, LISTS.daily]);
  return (await q('select game from daily where day = $1', [day]))[0].game;
}

async function home(me) {
  const daily = await dailyId();
  const games = await q(`select ${CARD}, exists (select 1 from picks k where k.game = g.id and k.v = 1) as fun from games g left join people p on p.id = g.owner where ${SHOWN} order by fun desc, (select count(*) from plays x where x.game = g.id and x.liked) * 5 + (select count(*) from plays x where x.game = g.id) desc, g.created_at desc limit 500`);
  const mine = await q(`select ${CARD} from games g left join people p on p.id = g.owner where g.owner = $1 and g.status <> 'draft' order by g.created_at desc limit 50`, [me.id]);
  return { daily, games, mine, name: nameOf(me), firstPlayers: cfg.firstPlayers };
}

// 숨긴 게임은 아무도 못 열고, 시험 중인 게임은 만든 사람만 엽니다.
async function open(id, me) {
  const [g] = await q('select id, owner, status, checked from games where id = $1', [String(id)]);
  if (!g || g.status === 'hidden' || (g.status === 'draft' && g.owner !== me?.id)) throw fail(404, 'gone');
  return g;
}
const code = async (id, me) => { await open(id, me); return (await q('select code from games where id = $1', [String(id)]))[0].code; };

async function board(id, me) {
  const daily = (await dailyId()) === id;
  const src = daily ? 'select person, best, at from scores where game = $1 and day = $2::date' : 'select distinct on (person) person, best, at from scores where game = $1 and $2::text is not null order by person, best desc, at';
  const arg = [id, today()];
  const top = await q(`select s.best, coalesce(p.name, '') as name, s.person = $3 as me from (${src}) s join people p on p.id = s.person order by s.best desc, s.at limit 10`, [...arg, me.id]);
  const [mine] = await q(`select best from (${src}) s where person = $3`, [...arg, me.id]);
  const [n] = await q(`select count(*)::int as total, count(*) filter (where best > $3)::int as above from (${src}) s`, [...arg, mine ? mine.best : 0]);
  return { daily, top, best: mine ? mine.best : null, total: n.total, rank: mine ? n.above + 1 : null };
}

async function game(id, me) {
  await open(id, me);
  const [g] = await q(`select ${CARD}, g.owner = $2 as mine, coalesce((select liked from plays x where x.game = g.id and x.person = $2), false) as liked from games g left join people p on p.id = g.owner where g.id = $1`, [id, me.id]);
  return { game: g, board: await board(id, me) };
}

async function play(id, me) {
  if ((await open(id, me)).status === 'draft') return;
  await q('insert into plays (game, person) values ($1, $2) on conflict (game, person) do update set n = plays.n + 1, started_at = now()', [id, me.id]);
}

// 점수는 방문자의 브라우저가 보내므로 마음먹으면 꾸며 낼 수 있습니다. 상금이나 보상을 걸면 안 됩니다.
async function score(id, me, value) {
  await open(id, me);
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e12) throw fail(400, 'score');
  // 시작 알림이 통신 문제로 빠졌어도 끝낸 판의 점수는 버리지 않습니다.
  await q('insert into plays (game, person) values ($1, $2) on conflict do nothing', [id, me.id]);
  await q(`insert into scores (game, person, day, best) values ($1, $2, $3, $4) on conflict (game, person, day)
    do update set best = excluded.best, at = now() where excluded.best > scores.best`, [id, me.id, today(), value]);
  return board(id, me);
}

async function like(id, me, on) {
  await open(id, me);
  await q('update plays set liked = $3 where game = $1 and person = $2', [id, me.id, on === true]);
}
async function rename(me, name) { await q('update people set name = $2 where id = $1', [me.id, text(name, 12)]); }

// 아직 100명이 안 해 본 새 게임을 먼저 내보내, 처음 올린 사람도 반드시 손님을 만나게 합니다.
async function next(me, not, from) {
  const near = String(from || '').split(',').slice(0, 20);
  const [g] = await q(`select g.id from games g left join plays mine on mine.game = g.id and mine.person = $1
    where ${SHOWN} and g.id <> $2 order by (mine.person is null) desc,
    (g.kind = 'user' and g.owner is distinct from $1 and (select count(*) from plays x where x.game = g.id) < $3) desc, (g.id = any($4)) desc, random() limit 1`, [me.id, String(not || ''), cfg.firstPlayers, near]);
  if (!g) throw fail(404, 'gone');
  return { id: g.id };
}

async function duel(id, me, name) {
  const g = await open(id, me);
  if (g.status === 'draft') throw fail(400, 'draft');
  const { best } = await board(id, me);
  if (best === null) throw fail(400, 'score');
  if (text(name, 12)) { me.name = text(name, 12); await rename(me, me.name); }
  const key = newId();
  await q('insert into duels (id, game, person, name, score) values ($1,$2,$3,$4,$5)', [key, id, me.id, nameOf(me), best]);
  return { id: key };
}
async function readDuel(id) {
  const [d] = await q(`select d.game, d.name, d.score, g.title, g.thumb from duels d join games g on g.id = d.game where d.id = $1 and g.status in ('live','waiting')`, [String(id)]);
  if (!d) throw fail(404, 'gone');
  return d;
}

async function report(id, me, net, why) {
  const g = await open(id, me);
  if (!WHY.includes(why)) throw fail(400, 'why');
  await q('insert into reports (game, person, net, why) values ($1,$2,$3,$4) on conflict do nothing', [id, me.id, net, why]);
  // 운영자가 이미 확인한 게임은 신고만으로 내려가지 않습니다. 몰려와서 남의 게임을 내리는 장난을 막습니다.
  if (!g.checked) await q(`update games set status = 'hidden' where id = $1 and (select count(distinct net) from reports where game = $1) >= $2`, [id, cfg.reportsToHide]);
}

async function draft(me, net, b) {
  const body = clean(b.code || ''), title = text(b.title, 30), how = text(b.how, 60);
  if (!title) throw fail(400, 'title');
  if (body.length > cfg.maxCode) throw fail(400, 'big');
  if (!looksLikeGame(body)) throw fail(400, 'code');
  const hash = crypto.createHash('sha256').update(body.replace(/\s+/g, '')).digest('hex');
  const [same] = await q(`select 1 from games where hash = $1 and status <> 'draft'`, [hash]);
  if (same) throw fail(409, 'same');
  await q(`delete from games where status = 'draft' and (owner = $1 or created_at < now() - interval '1 day')`, [me.id]);
  const [n] = await q(`select count(*) filter (where owner = $1)::int as mine, count(*)::int as net from games where (owner = $1 or net = $2) and created_at > now() - interval '1 day'`, [me.id, net]);
  if (n.mine >= cfg.gamesPerDay || n.net >= cfg.gamesPerNet) throw fail(429, 'many');
  const id = newId();
  await q(`insert into games (id, kind, owner, net, title, how, made_with, code, hash, status) values ($1,'user',$2,$3,$4,$5,$6,$7,$8,'draft')`,
    [id, me.id, net, JSON.stringify({ any: title }), JSON.stringify({ any: how }), MADE.includes(b.made) ? b.made : '', body, hash]);
  return { id };
}
async function publish(id, me, agree) {
  if (agree !== true) throw fail(400, 'agree');
  const [g] = await q(`update games set status = 'waiting', created_at = now() where id = $1 and owner = $2 and status = 'draft' returning id`, [id, me.id]);
  if (!g) throw fail(404, 'gone');
}
async function remove(id, me) {
  const [g] = await q('delete from games where id = $1 and owner = $2 returning id', [id, me.id]);
  if (!g) throw fail(404, 'gone');
}

const queue = () => q(`select ${CARD}, length(g.code) as size, g.checked,
  (select coalesce(json_agg(json_build_object('why', r.why, 'n', r.n)), '[]') from (select why, count(*)::int as n from reports where game = g.id group by why) r) as reports
  from games g left join people p on p.id = g.owner where g.kind = 'user' and g.status <> 'draft'
  order by (g.status = 'waiting') desc, (select count(*) from reports r where r.game = g.id) desc, g.created_at desc limit 200`);
async function review(id, ok) {
  await q(`update games set status = $2, checked = $3 where id = $1 and status <> 'draft'`, [String(id), ok ? 'live' : 'hidden', ok]);
  if (ok) await q('delete from reports where game = $1', [String(id)]);
}
const anyCode = async id => (await q('select code from games where id = $1', [String(id)]))[0]?.code;

module.exports = { fail, mac, person, newPerson, home, game, code, play, score, like, rename, next, duel, readDuel, report, draft, publish, remove, queue, review, anyCode, picks, usage, setPick };
