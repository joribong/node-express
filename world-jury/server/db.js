// 데이터베이스 연결. DATABASE_URL이 있으면 PostgreSQL(Neon 등)을 쓰고,
// 없으면 설치가 필요 없는 PGlite로 .data 폴더에 저장합니다(개발용).
const path = require('path');
const { databaseUrl } = require('./config');

const SCHEMA = `
create table if not exists people (
  id uuid primary key, country text not null, votes int not null default 0, tickets int not null default 1,
  last_vote timestamptz, created_at timestamptz not null default now());
create table if not exists questions (
  id text primary key, kind text not null check (kind in ('seed','free','paid')), owner uuid references people(id) on delete set null,
  cat text not null, art text, target int, countries text[],
  status text not null check (status in ('unpaid','review','live','done','hidden','rejected')),
  created_at timestamptz not null default now(), live_at timestamptz, done_at timestamptz);
create index if not exists questions_live on questions (status, kind, live_at);
create table if not exists photos (
  question_id text not null references questions(id) on delete cascade, side int not null check (side in (0,1)), jpeg bytea not null,
  primary key (question_id, side));
create table if not exists votes (
  question_id text not null references questions(id) on delete cascade, person_id uuid references people(id) on delete set null,
  pick int not null check (pick in (0,1)), country text not null, source text not null, counted boolean not null, reason text, net text,
  created_at timestamptz not null default now(), unique (question_id, person_id));
create index if not exists votes_time on votes (created_at);
create index if not exists votes_person on votes (person_id);
create table if not exists reports (
  question_id text not null references questions(id) on delete cascade, person_id uuid not null references people(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (question_id, person_id));
create table if not exists orders (
  id text primary key, key text unique not null, question_id text references questions(id) on delete set null, plan text not null, price int not null,
  status text not null check (status in ('pending','paid','delivered','refund_due','refunded')),
  polar_order text unique, net int, refund_tries int not null default 0, note text,
  created_at timestamptz not null default now(), paid_at timestamptz, deliver_by timestamptz);
create table if not exists trials (type text not null, country text not null, n int not null default 0, primary key (type, country));
create table if not exists webhook_events (id text primary key, at timestamptz not null default now());
alter table people add column if not exists source text;
create table if not exists visits (day date not null, step text not null, source text not null, n int not null default 0, primary key (day, step, source));
alter table people add column if not exists makes int not null default 0;
alter table orders add column if not exists person uuid references people(id) on delete set null;
create table if not exists ai_calls (
  id text primary key, person uuid references people(id) on delete set null, net text, kind text not null check (kind in ('make','check')),
  paid boolean not null, state text not null check (state in ('wait','ok','no')), cost bigint not null, parent text, at timestamptz not null default now());
create index if not exists ai_calls_at on ai_calls (at);
create table if not exists sets (
  id text primary key, owner uuid references people(id) on delete cascade, lang text not null, title text not null, body jsonb not null, picks int[] not null,
  status text not null check (status in ('review','live','hidden','rejected')), created_at timestamptz not null default now());
create index if not exists sets_owner on sets (owner);
create table if not exists set_photos (set_id text not null references sets(id) on delete cascade, n int not null, jpeg bytea not null, primary key (set_id, n));
create table if not exists set_answers (
  set_id text not null references sets(id) on delete cascade, person_id uuid references people(id) on delete set null, picks int[] not null,
  created_at timestamptz not null default now(), unique (set_id, person_id));
create table if not exists set_reports (set_id text not null references sets(id) on delete cascade, person_id uuid not null references people(id) on delete cascade, primary key (set_id, person_id));
alter table sets add column if not exists share text not null default 'no' check (share in ('no','ask','yes','never'));
alter table sets add column if not exists shared_at timestamptz;
alter table sets add column if not exists hand boolean not null default false;
create index if not exists sets_share on sets (share, status);
alter table set_answers add column if not exists liked_at timestamptz;
alter table set_answers add column if not exists counted boolean not null default true;
alter table set_answers add column if not exists net text;
alter table set_reports add column if not exists net text;
alter table set_reports add column if not exists created_at timestamptz not null default now();
create table if not exists rooms (
  code text primary key, key text not null, hosts uuid[] not null, body jsonb not null, game int not null default 1,
  phase text not null default 'lobby' check (phase in ('lobby','ask','show','end')), at int not null default 0,
  cap int not null, paid boolean not null default false, missed int not null default 0,
  created_at timestamptz not null default now(), started_at timestamptz, closes_at timestamptz not null);
create table if not exists room_people (
  room text not null references rooms(code) on delete cascade, no int not null, person uuid not null references people(id) on delete cascade, name text not null,
  gone boolean not null default false, primary key (room, no), unique (room, person));
create table if not exists room_picks (
  room text not null, no int not null, at int not null, side int not null check (side in (0,1)), primary key (room, no, at),
  foreign key (room, no) references room_people(room, no) on delete cascade);
alter table orders add column if not exists room text;
`;

let q, tx, close, exec;
if (databaseUrl) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: databaseUrl, max: 5 });
  pool.on('error', e => console.error('DB', e.message));
  q = async (sql, params) => (await pool.query(sql, params)).rows;
  exec = sql => pool.query(sql);
  tx = async fn => {
    const c = await pool.connect();
    try {
      await c.query('begin');
      const out = await fn(async (sql, params) => (await c.query(sql, params)).rows);
      await c.query('commit');
      return out;
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  };
  close = () => pool.end();
} else {
  if (process.env.NODE_ENV === 'production') throw new Error('DATABASE_URL이 필요합니다.');
  const { PGlite } = require('@electric-sql/pglite');
  const lite = new PGlite(process.env.NODE_ENV === 'test' ? undefined : path.join(__dirname, '..', '.data'));
  q = async (sql, params) => (await lite.query(sql, params)).rows;
  exec = sql => lite.exec(sql);
  tx = fn => lite.transaction(t => fn(async (sql, params) => (await t.query(sql, params)).rows));
  close = () => lite.close();
}

async function setup() {
  await exec(SCHEMA);
  for (const s of require('../public/series').QUESTIONS) {
    await q(`insert into questions (id, kind, cat, art, status, live_at) values ($1, 'seed', 'any', $1, 'live', now()) on conflict (id) do nothing`, [s.id]);
  }
}

module.exports = { q: (...a) => q(...a), tx: f => tx(f), close: () => close(), setup };
