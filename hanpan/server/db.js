// DATABASE_URL이 있으면 PostgreSQL을, 없으면 설치가 필요 없는 PGlite를 씁니다(개발용).
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { databaseUrl } = require('./config');

const SCHEMA = `
create table if not exists people (id uuid primary key, name text not null default '', created_at timestamptz not null default now());
create table if not exists games (
  id text primary key, kind text not null check (kind in ('ours','user')), owner uuid references people(id) on delete set null, net text,
  title jsonb not null, how jsonb not null, made_with text not null default '', code text not null, hash text not null,
  status text not null check (status in ('draft','waiting','live','hidden')), checked boolean not null default false,
  created_at timestamptz not null default now());
create index if not exists games_status on games (status);
create table if not exists plays (
  game text not null references games(id) on delete cascade, person uuid not null references people(id) on delete cascade,
  n int not null default 1, liked boolean not null default false, started_at timestamptz not null default now(), primary key (game, person));
create table if not exists scores (
  game text not null references games(id) on delete cascade, person uuid not null references people(id) on delete cascade,
  day date not null, best double precision not null, at timestamptz not null default now(), primary key (game, person, day));
create index if not exists scores_day on scores (game, day, best desc);
create table if not exists duels (
  id text primary key, game text not null references games(id) on delete cascade, person uuid references people(id) on delete set null,
  name text not null, score double precision not null, created_at timestamptz not null default now());
create table if not exists reports (
  game text not null references games(id) on delete cascade, person uuid not null references people(id) on delete cascade,
  net text not null, why text not null, created_at timestamptz not null default now(), primary key (game, person));
alter table games add column if not exists thumb boolean not null default false;
alter table games add column if not exists kinds jsonb not null default '[]';
create table if not exists picks (game text primary key references games(id) on delete cascade, v smallint not null check (v in (1, -1)), at timestamptz not null default now());
create table if not exists daily (day date primary key, game text not null references games(id) on delete cascade);
`;

let q, close, exec, prepare = async () => {};
if (databaseUrl) {
  const { Pool, Client } = require('pg');
  const url = new URL(databaseUrl), name = 'hanpan';
  // 받은 주소가 다른 서비스의 것이어도 그 데이터는 건드리지 않습니다. 같은 서버 안에 'hanpan' 데이터베이스를 따로 만들어 거기만 씁니다.
  prepare = async () => {
    if (url.pathname === '/' + name) return;
    const c = new Client({ connectionString: databaseUrl });
    await c.connect();
    try { if (!(await c.query('select 1 from pg_database where datname = $1', [name])).rowCount) await c.query(`create database ${name}`); }
    catch (e) { if (e.code !== '42P04') throw e; } finally { await c.end(); } // 42P04: 그 사이에 이미 만들어짐
  };
  const own = new URL(url); own.pathname = '/' + name;
  const pool = new Pool({ connectionString: own.href, max: 5 });
  pool.on('error', e => console.error('DB', e.message));
  q = async (sql, params) => (await pool.query(sql, params)).rows;
  exec = sql => pool.query(sql);
  close = () => pool.end();
} else {
  const { PGlite } = require('@electric-sql/pglite');
  const lite = new PGlite(process.env.NODE_ENV === 'test' ? undefined : path.join(__dirname, '..', '.data'));
  q = async (sql, params) => (await lite.query(sql, params)).rows;
  exec = sql => lite.exec(sql);
  close = () => lite.close();
}

async function setup() {
  await prepare();
  await exec(SCHEMA);
  const ours = require('../games/list');
  // 무료 서버는 잠들었다 깰 때마다 여기를 지나갑니다. 바뀐 게임만 다시 써서 빨리 열리고 데이터베이스 사용량도 아낍니다.
  const had = new Map((await q(`select id, hash from games where kind = 'ours' and not (checked and status <> 'live')`)).map(g => [g.id, g.hash]));
  for (const g of ours) {
    const code = fs.readFileSync(path.join(__dirname, '..', 'games', g.id + '.html'), 'utf8');
    const hash = crypto.createHash('sha256').update(JSON.stringify(g) + code).digest('hex');
    if (had.get(g.id) === hash) continue;
    await q(`insert into games (id, kind, title, how, code, hash, status, checked, thumb, kinds, made_with) values ($1,'ours',$2,$3,$4,$8,'live',true,$5,$6,$7)
      on conflict (id) do update set title = excluded.title, how = excluded.how, code = excluded.code, hash = excluded.hash, thumb = excluded.thumb, kinds = excluded.kinds, made_with = excluded.made_with, status = case when games.checked then 'live' else games.status end`, [g.id, JSON.stringify(g.title), JSON.stringify(g.how), code, !!g.thumb, JSON.stringify(g.kinds), g.made || '', hash]);
  }
  // 목록에서 뺀 우리 게임은 내립니다. 기록은 남겨 두어서, 다시 넣으면 그대로 살아납니다.
  await q(`update games set status = 'hidden' where kind = 'ours' and status = 'live' and not (id = any($1))`, [ours.map(g => g.id)]);
}
module.exports = { q, close, setup };
