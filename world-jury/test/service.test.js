// 실제 서버를 띄우고 요청을 보내 확인합니다. Polar는 같은 형식으로 답하는 가짜 서버로 대신합니다.
// TEST_DATABASE_URL을 주면 진짜 PostgreSQL로, 없으면 PGlite로 돌립니다.
const http = require('node:http');
const crypto = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');

const SECRET = 'polar_whs_' + crypto.randomBytes(12).toString('hex');
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL || '', SECRET: 'x'.repeat(40), ADMIN_KEY: 'admin-key-for-tests', MIN_LOOK_MS: '0', CLIENT_IP_HEADER: 'x-test-ip',
  FREE_TARGET: '4', PER_NETWORK: '5', POLAR_TOKEN: 'tok', POLAR_WEBHOOK_SECRET: SECRET, POLAR_PRODUCT_QUICK: 'prod_quick', POLAR_PRODUCT_DEEP: 'prod_deep'
});
let base, server, fake, db, store, jpg = [], calls = [], refundFails = false, seq = 0;

class Person {
  constructor(country = 'KR', ip = '10.0.' + (++seq >> 8) + '.' + (seq & 255)) { Object.assign(this, { country, ip, cookie: '' }); }
  async go(path, body, method, headers = {}) {
    const res = await fetch(base + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'x-country': this.country, 'x-test-ip': this.ip, cookie: this.cookie, ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  }
  // 다른 질문을 건너뛰고 그 질문에 투표합니다. pick은 원래의 A(0) 또는 B(1)
  async voteOn(id, pick) {
    const skip = require('../public/series').QUESTIONS.map(q => q.id).filter(x => x !== id);
    for (let i = 0; i < 40; i++) {
      const { body } = await this.go('/api/next?skip=' + skip.join(','));
      if (!body.question) return null;
      if (body.question.id !== id) { skip.push(body.question.id); continue; }
      return this.go('/api/vote', { token: body.question.token, side: body.question.order.indexOf(pick) });
    }
  }
}
const admin = (path, body) => new Person().go(path, body, undefined, { 'x-admin-key': 'admin-key-for-tests' });
const event = (type, data, { id = 'evt_' + crypto.randomUUID(), at = Math.floor(Date.now() / 1000), secret = SECRET } = {}) => {
  const body = JSON.stringify({ type, timestamp: new Date().toISOString(), data });
  const sig = crypto.createHmac('sha256', secret).update(id + '.' + at + '.' + body).digest('base64');
  return fetch(base + '/webhooks/polar', { method: 'POST', headers: { 'content-type': 'application/json', 'webhook-id': id, 'webhook-timestamp': String(at), 'webhook-signature': 'v1,' + sig }, body });
};
// 주문을 받을 수 있을 만큼 '활발한 투표자'가 있는 상태를 만듭니다.
async function crowd(n, country = 'US') {
  await db.q(`insert into people (id, country, votes) select gen_random_uuid(), $2::text, 6 from generate_series(1, $1::int)`, [n, country]);
  await db.q(`insert into votes (question_id, person_id, pick, country, source, counted) select q.id, p.id, 0, p.country, 'feed', false from people p cross join (select id from questions where kind = 'seed' order by id limit 6) q where p.votes = 6 on conflict do nothing`);
}
const buy = async (who, plan = 'quick', extra = {}) => {
  const o = await who.go('/api/order', { plan, cat: 'shop', photos: jpg, ...extra }); assert.equal(o.status, 200, JSON.stringify(o.body));
  const [row] = await db.q('select * from orders where key = $1', [o.body.key]); return { ...row, url: o.body.url };
};
const paid = (o, over = {}) => ({ id: 'ord_' + o.id, status: 'paid', product_id: 'prod_' + o.plan, net_amount: o.price, total_amount: o.price + 90, refunded_amount: 0, metadata: { order: o.id }, ...over });

test.before(async () => {
  fake = http.createServer(async (req, res) => {
    let s = ''; for await (const c of req) s += c; const body = JSON.parse(s); calls.push({ path: req.url, body, auth: req.headers.authorization, version: req.headers['polar-version'] });
    const down = refundFails && req.url === '/v1/refunds/'; res.writeHead(down ? 500 : 201, { 'content-type': 'application/json' }); res.end(JSON.stringify(down ? {} : { id: 'x', url: 'https://polar.example/checkout/1' }));
  });
  await new Promise(ok => fake.listen(0, ok)); process.env.POLAR_API_URL = 'http://127.0.0.1:' + fake.address().port;
  db = require('../server/db'); store = require('../server/store');
  if (process.env.TEST_DATABASE_URL) { assert.match(process.env.TEST_DATABASE_URL, /test/); await db.q('drop schema public cascade'); await db.q('create schema public'); }
  server = await require('../server').start(0); base = 'http://127.0.0.1:' + server.address().port;
  jpg = await Promise.all(['#d33', '#33d'].map(async c => 'data:image/jpeg;base64,' + (await sharp({ create: { width: 300, height: 200, channels: 3, background: c } }).withExif({ IFD0: { Copyright: 'SECRET-PLACE' } }).jpeg().toBuffer()).toString('base64')));
});
test.after(async () => { server.closeAllConnections(); server.close(); fake.close(); await db.close(); });

test('투표: 한 사람은 질문마다 한 번, 좌우가 바뀌어도 원래의 A와 B로 집계', async () => {
  const flips = new Set();
  for (let i = 0; i < 24; i++) { const p = new Person('KR'), r = await p.voteOn('pizza', i < 18 ? 0 : 1); assert.equal(r.status, 200); assert.equal(r.body.pick, i < 18 ? 0 : 1); }
  assert.deepEqual((({ a, b, n }) => ({ a, b, n }))(await store.tally('pizza')), { a: 18, b: 6, n: 24 });
  const p = new Person('KR'); await p.go('/api/me');
  for (let i = 0; i < 30; i++) flips.add((await p.go('/api/q/logo')).body.question.order[0]);
  assert.equal(flips.size, 2);
  const q = (await p.go('/api/q/logo')).body.question, q2 = (await p.go('/api/q/logo')).body.question;
  const both = await Promise.all([q, q2].map(x => p.go('/api/vote', { token: x.token, side: 0 })));
  assert.deepEqual(both.map(x => x.status).sort(), [200, 409]);
});
test('투표: 남의 표, 고친 표, 오래된 표는 받지 않음', async () => {
  const a = new Person(), b = new Person(); await b.go('/api/me');
  const { question: q } = (await a.go('/api/next')).body;
  assert.equal((await b.go('/api/vote', { token: q.token, side: 0 })).body.error, 'token');
  assert.equal((await a.go('/api/vote', { token: q.token.replace(/^./, 'x'), side: 0 })).status, 400);
  assert.equal((await a.go('/api/vote', { token: q.token, side: 2 })).status, 400);
  assert.equal((await a.go('/api/vote', { side: 0 })).status, 400);
  assert.equal((await a.go('/api/vote', { token: q.token, side: 0 }, 'POST', { 'sec-fetch-site': 'cross-site' })).status, 403);
  a.cookie = a.cookie.slice(0, -2) + 'xx'; const before = a.cookie; await a.go('/api/me'); assert.notEqual(a.cookie, before, '서명이 틀린 쿠키는 새 사람으로 처리');
});
test('같은 인터넷 주소에서는 질문마다 5표까지만 집계', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await new Person('BR', '99.9.9.9').voteOn('sofa', 0)).status, 200);
  const r = await store.tally('sofa'); assert.equal(r.n, 5);
});
test('10번 투표하면 질문권, 사진은 승인 전에 남이 볼 수 없고 숨은 정보가 지워짐, 목표에 닿으면 끝', async () => {
  const owner = new Person('JP'); let last;
  for (let i = 0; i < 10; i++) { const { question } = (await owner.go('/api/next')).body; last = await owner.go('/api/vote', { token: question.token, side: 0 }); }
  assert.equal(last.body.gained, true); assert.equal(last.body.me.tickets, 2);
  assert.equal((await owner.go('/api/ask', { cat: 'look', photos: ['data:image/jpeg;base64,' + Buffer.from('<svg/>').toString('base64'), jpg[1]] })).body.error, 'photo');
  const ids = []; for (let i = 0; i < 2; i++) { const r = await owner.go('/api/ask', { cat: 'look', photos: jpg }); assert.equal(r.status, 200); ids.push(r.body.id); }
  assert.equal((await owner.go('/api/ask', { cat: 'look', photos: jpg })).body.error, 'ticket');
  const [id] = ids, other = new Person();
  assert.equal((await other.go(`/p/${id}/0.jpg`)).status, 404); assert.equal((await owner.go(`/p/${id}/0.jpg`)).status, 200);
  assert.equal(await other.voteOn(id, 0), null); assert.equal((await other.go('/api/q/' + id)).status, 404);
  assert.equal((await new Person().go('/api/admin/review', { id, ok: true })).status, 401);
  assert.equal((await admin('/api/admin/review', { id, ok: true })).status, 200);
  const photo = await other.go(`/p/${id}/0.jpg`); assert.equal(photo.status, 200); assert.ok(!photo.body.includes('SECRET-PLACE'));
  assert.equal(await owner.voteOn(id, 0), null, '내 질문에는 투표할 수 없음');
  for (let i = 0; i < 4; i++) assert.equal((await new Person('KR').voteOn(id, i ? 1 : 0)).status, 200);
  const mine = (await owner.go('/api/mine')).body.list.find(x => x.id === id); assert.equal(mine.status, 'done'); assert.deepEqual([mine.result.a, mine.result.b], [1, 3]);
  // 거절하면 사진이 사라짐
  await admin('/api/admin/review', { id: ids[1], ok: false }); assert.equal((await owner.go(`/p/${ids[1]}/0.jpg`)).status, 404);
});
test('신고가 3건 쌓이면 숨기고, 기본 질문은 신고로 사라지지 않음', async () => {
  const owner = new Person(), r = await owner.go('/api/ask', { cat: 'food', photos: jpg }), id = r.body.id; await admin('/api/admin/review', { id, ok: true });
  const one = new Person(); await one.go('/api/me'); await one.go('/api/report', { id }); await one.go('/api/report', { id });
  assert.equal(await one.voteOn(id, 0), null, '신고한 사람에게는 다시 보이지 않음');
  for (let i = 0; i < 2; i++) { assert.equal((await new Person().go('/p/' + id + '/0.jpg')).status, 200); await new Person().go('/api/report', { id }); }
  assert.equal((await new Person().go('/p/' + id + '/0.jpg')).status, 404);
  for (let i = 0; i < 4; i++) await new Person().go('/api/report', { id: 'paper' }); assert.equal((await new Person().go('/api/q/paper')).status, 200);
});

test('투표자가 모자라면 팔지 않음', async () => {
  const p = new Person(); let r = await p.go('/api/plans'); assert.equal(r.status, 200); assert.deepEqual(r.body.plans.map(x => x.open), [false, false]);
  assert.equal((await p.go('/api/order', { plan: 'quick', cat: 'shop', photos: jpg })).body.error, 'full');
  await crowd(120); r = await p.go('/api/plans'); assert.deepEqual(r.body.plans.map(x => x.open), [true, false]);
  await crowd(400); r = await p.go('/api/plans'); assert.deepEqual(r.body.plans.map(x => x.open), [true, true]);
  assert.equal((await p.go('/api/plans?countries=KR')).body.plans[1].open, false, '그 나라 투표자가 모자라면 닫힘');
  const c = require('../server/config').polar; c.sandbox = true; assert.equal((await p.go('/api/plans?countries=KR')).body.plans[1].open, true, '시험 결제에서는 연습할 수 있게 열림'); c.sandbox = false;
  assert.equal((await p.go('/api/order', { plan: 'constructor', cat: 'shop', photos: jpg })).status, 400);
});
test('주문: 결제 전에는 공개되지 않고, 서명이 맞는 알림만 받으며, 다 채우면 보고서 완성', async () => {
  const buyer = new Person(), o = await buy(buyer), call = calls.at(-1);
  assert.equal(o.url, 'https://polar.example/checkout/1'); assert.equal(call.path, '/v1/checkouts/'); assert.deepEqual(call.body.products, ['prod_quick']); assert.equal(call.body.metadata.order, o.id); assert.ok(call.body.success_url.endsWith('/r/' + o.key)); assert.equal(call.auth, 'Bearer tok'); assert.equal(call.version, '2026-10');
  const state = async () => (await buyer.go('/api/r/' + o.key)).body;
  await admin('/api/admin/review', { id: o.question_id, ok: true }); assert.equal((await state()).question, 'unpaid', '결제하지 않은 질문은 승인할 수 없음');
  assert.equal((await event('order.paid', paid(o), { secret: 'wrong' })).status, 403);
  assert.equal((await event('order.paid', paid(o), { at: Math.floor(Date.now() / 1000) - 900 })).status, 403);
  assert.equal((await state()).status, 'pending');
  const id = 'evt_same'; for (let i = 0; i < 3; i++) assert.equal((await event('order.paid', paid(o), { id })).status, 202);
  assert.equal((await state()).status, 'paid'); assert.equal((await state()).question, 'review');
  assert.equal((await new Person().go(`/p/${o.question_id}/0.jpg`)).status, 404); assert.equal((await new Person().go(`/p/${o.question_id}/0.jpg?key=${o.key}`)).status, 200);
  await admin('/api/admin/review', { id: o.question_id, ok: true }); assert.ok(new Date((await state()).deliverBy) - Date.now() > 6.9 * 864e5);
  assert.equal((await new Person().go('/api/q/' + o.question_id)).status, 404, '유료 질문은 링크로 투표할 수 없음');
  for (let i = 0; i < 50; i++) {
    const p = new Person(i % 2 ? 'KR' : 'US'), r = await p.voteOn(o.question_id, i < 10 ? 0 : 1); assert.equal(r.status, 200); assert.deepEqual(r.body.result.countries, [], '투표자에게 나라별 결과를 숨김');
    if (i % 5 === 0) await p.go('/api/reason', { id: o.question_id, why: 'bold' });
  }
  const d = await state(); assert.equal(d.status, 'delivered'); assert.deepEqual([d.result.a, d.result.b], [10, 40]); assert.equal(d.verdict.sure, true); assert.equal(d.result.countries.length, 2); assert.equal(d.reasons.reduce((s, x) => s + x.n, 0), 10);
  assert.equal(await new Person().voteOn(o.question_id, 0), null, '다 채운 질문은 더 나오지 않음');
  const before = calls.length; await store.sweep(); assert.equal(calls.length, before, '완료한 주문은 환불하지 않음');
});
test('환불: 기한을 넘기거나 거절되면 전액 한 번만', async () => {
  const start = calls.length, late = await buy(new Person()); await event('order.paid', paid(late)); await admin('/api/admin/review', { id: late.question_id, ok: true });
  await new Person('KR').voteOn(late.question_id, 1); await db.q(`update orders set deliver_by = now() - interval '1 minute' where id = $1`, [late.id]);
  refundFails = true; await store.sweep(); assert.equal((await new Person().go('/api/r/' + late.key)).body.status, 'refund_due'); refundFails = false;
  await store.sweep(); await store.sweep();
  const r = calls.slice(start).filter(c => c.path === '/v1/refunds/'); assert.equal(r.length, 2, '실패 한 번, 성공 한 번'); assert.deepEqual([r[1].body.order_id, r[1].body.amount, r[1].body.reason], ['ord_' + late.id, 900, 'service_disruption']);
  const d = (await new Person().go('/api/r/' + late.key)).body; assert.equal(d.status, 'refunded'); assert.equal(d.result.n, 1, '모인 결과는 남음');
  const no = await buy(new Person()); await event('order.paid', paid(no)); await admin('/api/admin/review', { id: no.question_id, ok: false }); await store.sweep();
  assert.equal(calls.at(-1).body.order_id, 'ord_' + no.id); assert.equal((await new Person().go('/api/r/' + no.key)).body.status, 'refunded');
  // 운영자가 사진 확인을 잊은 경우, 신고로 숨긴 채 기한이 지난 경우: 돈은 돌려주고 사진은 공개하지 않음
  const slow = await buy(new Person()); await event('order.paid', paid(slow)); await db.q(`update orders set paid_at = now() - interval '4 days' where id = $1`, [slow.id]);
  const hid = await buy(new Person()); await event('order.paid', paid(hid)); await admin('/api/admin/review', { id: hid.question_id, ok: true });
  for (let i = 0; i < 3; i++) await new Person().go('/api/report', { id: hid.question_id }); await db.q(`update orders set deliver_by = now() - interval '1 minute' where id = $1`, [hid.id]); await store.sweep();
  for (const o of [slow, hid]) { assert.equal((await new Person().go('/api/r/' + o.key)).body.status, 'refunded'); assert.equal((await new Person().go('/p/' + o.question_id + '/0.jpg')).status, 404); }
  // 금액이나 상품이 다르면 투표를 시작하지 않고 돌려줌
  const odd = await buy(new Person()); await event('order.paid', paid(odd, { net_amount: 100 })); await store.sweep(); assert.equal(calls.at(-1).body.amount, 100); assert.equal((await new Person().go('/api/r/' + odd.key)).body.question, 'rejected');
  // Polar 화면에서 직접 환불한 경우
  const hand = await buy(new Person()); await event('order.paid', paid(hand)); await admin('/api/admin/review', { id: hand.question_id, ok: true }); await event('order.refunded', paid(hand, { status: 'refunded', refunded_amount: 900 }));
  assert.equal(await new Person().voteOn(hand.question_id, 0), null);
});
test('결제 서버가 죽으면 주문이 남지 않고, 나라를 고른 주문은 그 나라 사람에게만', async () => {
  const [{ n }] = await db.q('select count(*)::int as n from orders'), url = require('../server/config').polar; const keep = url.api; url.api = 'http://127.0.0.1:1';
  assert.equal((await new Person().go('/api/order', { plan: 'quick', cat: 'shop', photos: jpg })).body.error, 'pay'); url.api = keep; assert.equal((await db.q('select count(*)::int as n from orders'))[0].n, n);
  const o = await buy(new Person(), 'deep', { countries: ['US'] }); await event('order.paid', paid(o)); await admin('/api/admin/review', { id: o.question_id, ok: true });
  assert.equal(await new Person('KR').voteOn(o.question_id, 0), null); assert.equal((await new Person('US').voteOn(o.question_id, 0)).status, 200);
});
test('내 기록 지우기: 사진과 질문은 삭제, 표는 익명으로 남음', async () => {
  const p = new Person('DE'); await p.voteOn('egg', 1); const { id } = (await p.go('/api/ask', { cat: 'any', photos: jpg })).body, before = await store.tally('egg');
  await p.go('/api/me', undefined, 'DELETE'); assert.equal((await db.q('select 1 from questions where id = $1', [id])).length, 0); assert.deepEqual(await store.tally('egg'), before);
  await store.sweep(); assert.equal((await admin('/api/admin')).status, 200);
});
test('나와 통하는 나라: 10표 이상 비교한 나라만', async () => {
  const p = new Person('FR'); await p.voteOn('pizza', 0); const r = (await p.go('/api/close')).body;
  assert.equal(r.list[0].c, 'KR'); assert.equal(r.list[0].percent, 75);
});
test('우연인지 판단하는 계산', () => {
  const { verdict } = require('../server/stats'), near = (x, y) => assert.ok(Math.abs(x - y) < 0.001, x + ' ' + y);
  const v = verdict(71, 129); near(v.low, 0.2920); near(v.high, 0.4233); assert.equal(v.sure, true);
  assert.equal(verdict(27, 23).sure, false); assert.ok(verdict(27, 23).more > 500); assert.equal(verdict(25, 25).more, null); assert.equal(verdict(0, 0).sure, false);
});
test('모든 언어의 문구가 빠짐없이 같음', () => {
  const { WORDS, LANGS } = require('../public/daily-words'), { QUESTIONS } = require('../public/series'), flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, p + k + '.') : [p + k + ':' + (v.match(/\{\w+\}/g) || []).sort()]));
  for (const l in WORDS) assert.deepEqual(flat(WORDS[l]), flat(WORDS.ko), l);
  assert.deepEqual(LANGS.map(x => x[0]).sort(), Object.keys(WORDS).sort());
  for (const q of QUESTIONS) assert.deepEqual(Object.keys(q.t).sort(), Object.keys(WORDS).sort(), q.id);
});
test('화면 파일 주소에 버전이 붙어 새로 배포하면 옛 파일을 쓰지 않음', async () => {
  for (const path of ['/', '/business', '/terms', '/privacy', '/admin', '/r/x']) {
    const r = await new Person().go(path), html = r.body.toString(), own = [...html.matchAll(/(?:src|href)="(\/[\w-]+\.(?:js|css)[^"]*)"/g)].map(m => m[1]);
    assert.ok(own.length, path); assert.match(r.headers.get('content-type'), /text\/html/); own.forEach(u => assert.match(u, /\?v=[0-9a-f]{10}$/));
    assert.equal((await new Person().go(own[0])).status, 200);
  }
});
test('브라우저 언어에 맞는 화면: 중국어 간체와 번체, 아랍어 방향, 모르는 언어는 영어', async () => {
  const open = async (accept, path = '/') => (await new Person().go(path, undefined, undefined, { 'accept-language': accept })).body.toString().slice(0, 900);
  assert.match(await open('zh-TW,zh;q=0.9'), /lang="zh-Hant" dir="ltr"/); assert.match(await open('zh-CN'), /lang="zh" dir="ltr"/); assert.match(await open('zh-Hans-HK'), /lang="zh" /);
  assert.match(await open('ar-EG'), /lang="ar" dir="rtl"/); assert.match(await open('pt-BR'), /Júri Mundial/); assert.match(await open('sw, fr;q=0.8'), /lang="fr"/);
  assert.match(await open('fil-PH'), /lang="en"/); assert.match(await open('ko', '/q/pizza?l=de'), /Ananas auf der Pizza/); assert.match(await open('ko', '/?l=constructor'), /lang="ko"/);
});

test('때가 지난 기본 질문은 더 나오지 않고, 기본 질문은 모두 데이터베이스에 들어감', async () => {
  const { QUESTIONS } = require('../public/series'), dated = QUESTIONS.filter(q => q.until);
  assert.equal(new Set(QUESTIONS.map(q => q.id)).size, QUESTIONS.length, '번호가 겹치지 않음');
  assert.equal((await db.q(`select 1 from questions where kind = 'seed'`)).length, QUESTIONS.length);
  assert.ok(dated.length); assert.deepEqual(store.stale(0), []);
  for (const q of dated) { assert.ok(!store.stale(Date.parse(q.until) - 1).includes(q.id)); assert.ok(store.stale(Date.parse(q.until)).includes(q.id)); }
  const next = Date.now; Date.now = () => Date.parse('2030-01-01');
  try { const p = await db.q('insert into people (id, country) values (gen_random_uuid(), $1) returning *', ['KR']), seen = []; for (;;) { const q = await store.next(p[0], seen); if (!q) break; seen.push(q.id); } assert.ok(!seen.some(id => dated.find(q => q.id === id))); assert.ok(seen.includes('pizza')); } finally { Date.now = next; }
});

test('결과 카드: 표가 적으면 숫자나 나라 비교를 보여 주지 않음', () => {
  const { compare } = require('../public/card'), kr = { c: 'KR', a: 8, b: 2 }, us = { c: 'US', a: 3, b: 7 };
  assert.equal(compare([], 'KR').show, 'none'); assert.equal(compare([{ c: 'KR', a: 5, b: 4 }], 'KR').show, 'none');
  assert.equal(compare([kr], 'KR').show, 'all'); assert.equal(compare([kr, { c: 'US', a: 9, b: 0 }], 'KR').show, 'all'); assert.equal(compare([kr, us], 'JP').show, 'all');
  assert.equal(compare([{ ...kr, c: 'ZZ' }, us], 'ZZ').show, 'all', '나라를 모르면 비교하지 않음');
  const both = compare([kr, us], 'KR'); assert.equal(both.show, 'both'); assert.equal(both.same, false); assert.deepEqual([both.mine, both.rest], [{ a: 8, b: 2 }, { a: 3, b: 7 }], '우리나라 표는 다른 나라에 섞이지 않음');
  assert.equal(compare([kr, { ...us, a: 7, b: 3 }], 'KR').same, true); assert.equal(compare([kr, { c: 'US', a: 48, b: 52 }], 'KR').same, null, '48 대 52'); assert.equal(compare([kr, { ...us, a: 5, b: 5 }], 'KR').same, null, '팽팽하면 어느 쪽이라고 말하지 않음');
});

test('공유 링크: 친구는 투표하기 전에는 결과를 받지 않고, 투표하면 링크로 온 표로 셈', async () => {
  const friend = new Person('JP'), before = (await friend.go('/api/q/toast')).body.question;
  assert.ok(before.token); assert.ok(!before.result && !before.done);
  const old = (await admin('/api/admin')).body.links_week, r = await friend.go('/api/vote', { token: before.token, side: 0 });
  assert.equal(r.status, 200); assert.ok(r.body.result.n > 0); assert.equal((await admin('/api/admin')).body.links_week, old + 1);
});

test('성격 재판: 모든 답에 유형과 증거가 나오고, 언어마다 글이 빠짐없으며, 사진이 모두 있음', async () => {
  const { TRIAL: T } = require('../public/trial-more'), { WORDS } = require('../public/words'), seen = new Set(), n = T.SCENES.length;
  for (let v = 0; v < 2 ** n; v++) {
    const a = T.SCENES.map((_, i) => v >> i & 1), k = T.typeOf(a), used = T.proof(a); seen.add(k);
    assert.ok(T.TYPES[k], k); assert.equal(used.length, 3); assert.deepEqual(T.unpack('#v=' + T.pack(a)), a);
  }
  assert.deepEqual([...seen].sort(), Object.keys(T.TYPES).sort());
  // 기준마다 정확히 세 장면이 표를 냅니다.
  for (const x of T.AXES) assert.equal(T.SCENES.filter(([a, b]) => (a[0].includes(x[0]) && b[0].includes(x[1])) || (a[0].includes(x[1]) && b[0].includes(x[0]))).length, 3, x);
  for (const bad of ['', '#v=', '#v=0101', '#v=010102', '#vote']) assert.equal(T.unpack(bad), null);
  const shape = x => (Array.isArray(x) ? x.map(shape) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, shape(x[k])])) : (assert.ok(typeof x === 'string' && x), 1));
  assert.deepEqual(Object.keys(T.WORDS).sort(), Object.keys(WORDS).sort());
  for (const l of Object.keys(T.WORDS)) { assert.equal(WORDS[l].trial, T.WORDS[l].name, l); assert.deepEqual(shape(T.WORDS[l]), shape(T.WORDS.ko), l); }
  const p = new Person(), photos = [...T.SCENES.flat().map(x => x[1]), ...Object.values(T.TYPES)];
  assert.deepEqual([...new Set(photos)].sort(), Object.keys(T.PHOTOS).sort());
  for (const f of [...photos, 'og']) { const r = await p.go(`/trial/${f}.jpg`); assert.equal(r.status, 200, f); assert.match(r.headers.get('content-type'), /jpeg/); }
  const ko = await p.go('/trial?l=ko'), other = await p.go('/trial?l=xx');
  assert.equal(ko.status, 200); assert.match(String(ko.body), /<html lang="ko"[\s\S]*내 성격 재판/); assert.match(String(other.body), /<html lang="en"/);
});

test('주제: 고른 주제만 나오고, 사회와 정책은 직접 고를 때만 나오며, 그림이 모두 있음', async () => {
  const { QUESTIONS, TOPICS } = require('../public/series'), { PHOTOS } = require('../public/photos'), topicOf = id => QUESTIONS.find(q => q.id === id).topic;
  for (const q of QUESTIONS) { assert.ok(TOPICS.includes(q.topic), q.id); assert.ok(PHOTOS[q.id] || (q.a && q.b), q.id); }
  const p = new Person('KR'), all = async topic => { const seen = []; for (;;) { const { question: q } = (await p.go('/api/next?topic=' + topic + '&skip=' + seen.join(','))).body; if (!q) return seen; seen.push(q.id); } };
  const issue = await all('issue'); assert.deepEqual(issue.map(topicOf).filter(x => x !== 'issue'), []); assert.equal(issue.length, QUESTIONS.filter(q => q.topic === 'issue').length);
  const mix = await all(''); assert.equal(mix.length, QUESTIONS.length - issue.length); assert.ok(!mix.some(id => (QUESTIONS.find(q => q.id === id) || {}).topic === 'issue'));
  const r = await p.go('/art/robot/0.jpg'), ok = await p.go('/art/ruler-1/0.jpg'), og = await p.go('/og/ruler-1.jpg');
  assert.equal(r.status, 404); assert.equal(ok.status, 200); assert.match(ok.headers.get('content-type'), /jpeg/); assert.equal(og.status, 200);
});

test('진짜 사진: 찍은 사람과 이용 조건이 모두 적혀 있고 파일이 있음', async () => {
  const { PHOTOS, artUrl } = require('../public/photos'), { QUESTIONS } = require('../public/series');
  for (const [id, pair] of Object.entries(PHOTOS)) {
    const q = QUESTIONS.find(x => x.id === id); assert.ok(q, id); assert.equal(pair.length, 2);
    pair.forEach(([by, page, license]) => { assert.ok(by, id); assert.match(page, /^https:/); assert.match(license, /^https:\/\/(creativecommons\.org\/licenses\/by\/2\.0\/|unsplash\.com\/license)$/); });
    for (const s of [0, 1]) { const m = await sharp(require('../server/images').photo(id, s)).metadata(); assert.deepEqual([m.format, m.width, m.height], ['jpeg', 900, 900]); assert.equal(artUrl(q, s), `/art/${id}/${s}.jpg`); }
  }
  const [id] = Object.keys(PHOTOS), r = await new Person().go(`/art/${id}/0.jpg`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /jpeg/);
  assert.equal((await new Person().go('/art/pizza/0.jpg')).status, 404); assert.equal((await new Person().go(`/og/${id}.jpg`)).status, 200);
});

test('이야기 묶음: 순서대로 이어지고, 중간 질문이 먼저 나오지 않고, 건너뛰어도 다음으로 감', async () => {
  const { SERIES, QUESTIONS } = require('../public/series'), { LANGS } = require('../public/words'), topicOf = id => QUESTIONS.find(q => q.id === id).topic;
  for (const s of SERIES) { assert.equal(s.ids.length, 5, s.id); assert.deepEqual(Object.keys(s.t).sort(), LANGS.map(x => x[0]).sort(), s.id); }
  const [one, two] = SERIES, p = new Person('KR'), today = require('../server/daily').daily(require('../server/daily').dayOf()), ask = async (skip = '') => (await p.go('/api/next?skip=' + today + ',' + skip)).body.question.id;
  assert.equal(await ask(), one.ids[0]); assert.equal(await ask(one.ids[0]), one.ids[1]);
  await p.voteOn(one.ids[0], 0); assert.equal(await ask(), one.ids[1]); assert.equal(await ask(one.ids[1]), one.ids[2]);
  for (const id of one.ids.slice(1)) await p.voteOn(id, 1);
  assert.equal(await ask(), two.ids[0]);
  // 뒤 묶음을 중간까지 한 사람은 앞 묶음보다 하던 이야기를 먼저 이어 갑니다.
  const last = SERIES.filter(s => topicOf(s.ids[0]) !== 'issue').pop(), q = new Person('US'); await q.voteOn(last.ids[0], 0); assert.equal((await q.go('/api/next?skip=' + today)).body.question.id, last.ids[1]);
});

test('검색과 미리보기: 언어마다 주소가 따로 있고, 공유한 언어가 유지되며, 사이트맵에 모든 기본 질문이 있음', async () => {
  const { WORDS } = require('../public/hall-words'), { QUESTIONS } = require('../public/series'), open = async path => String((await new Person().go(path)).body), n = Object.keys(WORDS).length;
  for (const path of ['/', '/q/pizza', '/trial']) {
    const h = await open(path + '?l=de'); assert.equal((h.match(/rel="alternate"/g) || []).length, n + 1, path);
    assert.match(h, new RegExp('rel="canonical" href="[^"]*' + path + '\\?l=de"')); assert.match(h, new RegExp('og:url" content="[^"]*' + path + '\\?l=de"'));
    assert.match(await open(path + '?l=xx'), new RegExp('rel="canonical" href="[^"]*' + path + '"'));
  }
  const q = await open('/q/pizza?l=de'); assert.match(q, /<h1>Ananas auf der Pizza/); assert.ok(q.includes('href="/q/ruler-1?l=de"')); assert.ok(!/\d+%/.test(q.slice(q.indexOf('<main'), q.indexOf('</main'))), '투표 전에 결과를 알려 주지 않음');
  assert.match(await open('/robots.txt'), /Sitemap: http.*\/sitemap\.xml/);
  const map = await open('/sitemap.xml'), live = QUESTIONS.filter(x => !store.stale().includes(x.id)); assert.equal((map.match(/\/q\//g) || []).length, live.length * n);
  for (const x of live) assert.ok(map.includes('/q/' + x.id + '?l=ar<'), x.id);
  assert.equal((await new Person().go('/q/nothing')).status, 404);
  const { verify } = require('../server/config'), k = 'google-site-verification'; assert.ok(!q.includes(k)); verify[k] = 'a"b'; assert.ok((await open('/')).includes(`<meta name="${k}" content="a&quot;b">`)); verify[k] = '';
  const owner = new Person(), { id } = (await owner.go('/api/ask', { cat: 'food', photos: jpg })).body; await admin('/api/admin/review', { id, ok: true });
  const free = await open('/q/' + id); assert.match(free, /noindex/); assert.ok(!/canonical|alternate/.test(free)); assert.ok(!map.includes(id)); await admin('/api/admin/review', { id, ok: false });
});

test('방문 세기: 온 곳은 정해 둔 이름으로만, 쿠키 없이 숫자만 늘리고, 투표와 재방문은 온 곳별로 나눔', async () => {
  const get = async (k = 'reddit') => (await admin('/api/admin')).body.funnel.sources.find(s => s.source === k) || { in: 0, one: 0, five: 0, again: 0 };
  const visit = (p, step, from) => p.go('/api/visit', { step }, 'POST', { 'x-from': from }), a = new Person('BR'), other = await get('other');
  const r = await visit(a, 'in', 'reddit'); assert.equal(r.status, 200); assert.equal(a.cookie, ''); assert.equal(r.headers.get('set-cookie'), null);
  assert.equal((await visit(a, 'constructor', 'reddit')).status, 400); await visit(a, 'in', '<script>'); assert.equal((await get('other')).in, other.in + 1);
  await a.go('/api/me', undefined, 'GET', { 'x-from': 'reddit' }); assert.deepEqual(await get(), { source: 'reddit', in: 1, one: 0, five: 0, again: 0 }, '투표하지 않은 사람은 투표자로 세지 않음');
  for (let i = 0; i < 5; i++) { const { question } = (await a.go('/api/next')).body; await a.go('/api/vote', { token: question.token, side: 0 }); }
  assert.deepEqual(await get(), { source: 'reddit', in: 1, one: 1, five: 1, again: 0 });
  await db.q(`update votes set created_at = created_at - interval '1 day' where question_id = (select v.question_id from votes v join people p on p.id = v.person_id where p.source = 'reddit' limit 1) and person_id = (select id from people where source = 'reddit')`);
  assert.equal((await get()).again, 1); assert.equal((await new Person().go('/api/admin')).status, 401);
});

test('오늘의 질문: 모두에게 같은 질문이 먼저, 앞으로 나올 것은 뒤로, 날마다 이어지면 날수가 늘고, 투표한 어제 질문만 결과를 줌', async () => {
  const D = require('../server/daily'), { QUESTIONS, SERIES } = require('../public/series'), now = D.dayOf(), today = D.daily(now);
  for (const id of [...D.LIST, ...Object.values(D.SPECIAL)]) { const q = QUESTIONS.find(x => x.id === id); assert.ok(q && q.topic !== 'issue', id); } assert.equal(new Set(D.LIST).size, D.LIST.length);
  const at = s => D.dayOf(Date.parse(s)); assert.equal(D.daily(at('2026-12-31T23:59:59Z')), 'newyear'); assert.equal(D.daily(at('2027-01-01T00:00:00Z')), 'goal'); assert.equal(D.daily(-1), null);
  assert.equal(D.streak(new Map([[D.daily(5), 5], [D.daily(6), 6]]), 7), 2, '오늘 아직 안 했어도 어제까지는 이어짐'); assert.equal(D.streak(new Map([[D.daily(5), 5], [D.daily(7), 7]]), 7), 1); assert.equal(D.streak(new Map([[D.daily(6), 7]]), 7), 0, '지난 질문에 나중에 답한 것은 세지 않음');
  const a = new Person('KR'), b = new Person('US'), qa = (await a.go('/api/next')).body.question; assert.equal(qa.id, today); assert.equal(qa.today, true); assert.equal((await b.go('/api/next')).body.question.id, today);
  assert.notEqual((await b.go('/api/next?topic=place')).body.question.today, true);
  let r = await a.go('/api/vote', { token: qa.token, side: 0 }); assert.equal(r.status, 200); assert.equal(r.body.daily.streak, 1); assert.equal(r.body.daily.before, null); assert.ok(r.body.daily.left >= 1 && r.body.daily.left <= 24);
  const second = (await a.go('/api/next')).body.question; assert.equal(second.today, false); assert.ok(!D.later(now).includes(second.id));
  // 이틀째: 시계를 하루 뒤로
  const real = Date.now; Date.now = () => real() + 864e5;
  try {
    const q = (await a.go('/api/next')).body.question; assert.equal(q.id, D.daily(now + 1)); r = await a.go('/api/vote', { token: q.token, side: 0 });
    assert.equal(r.body.daily.before.id, today); assert.equal(r.body.daily.before.pick, qa.order[0]);
  } finally { Date.now = real; }
  // 이야기를 마치면 내가 고른 것이 순서대로
  const c = new Person('FR'), s = SERIES[1]; let x; for (const [i, id] of s.ids.entries()) { x = await c.voteOn(id, i % 2); if (i < 4) assert.equal(x.body.story, undefined); }
  assert.deepEqual(x.body.story.map(k => [k.id, k.pick]), s.ids.map((id, i) => [id, i % 2])); assert.ok(x.body.story.every(k => k.n >= 10 || k.most === null));
});

// ---------- 방문자가 만든 묶음과 인기 순위 ----------
const five = (over = {}) => ({ lang: 'ko', title: '비 오는 날의 다섯 고민', picks: [0, 1, 0, 1, 0], photos: [], q: ['뛸까, 기다릴까?', '라면, 피자?', '잘까, 볼까?', '전화할까, 말까?', '집, 바다?'].map(text => ({ text, a: { photo: 'umb1', label: '이쪽' }, b: { photo: 'ramen', label: '저쪽' } })), ...over });
// 만들고, 공개를 신청하고, 운영자가 승인한 묶음
async function opened(owner, over) {
  const r = await owner.go('/api/make/send', five(over)); assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await owner.go(`/api/set/${r.body.id}/share`, { on: true })).body.share, 'ask'); await admin('/api/admin/set', { id: r.body.id, ok: true }); return r.body.id;
}
const play = (p, id, picks = [0, 0, 0, 0, 0]) => p.go('/api/set/' + id, { picks });
const hall = async (sort = 'top', lang = 'ko', p = new Person()) => (await p.go(`/api/hall?sort=${sort}&lang=${lang}`)).body.list;

test('직접 만든 묶음: AI 없이도 만들고, 운영자가 확인하기 전에는 아무도 못 보고, 공개를 신청해야 순위에 나옴', async () => {
  const owner = new Person('KR'), r = await owner.go('/api/make/send', five()), id = r.body.id; assert.equal(r.body.status, 'review');
  assert.equal((await new Person().go('/api/set/' + id)).body.error, 'review'); assert.equal((await play(new Person(), id)).status, 404);
  assert.equal((await new Person().go(`/api/set/${id}/share`, { on: true })).status, 404, '남의 묶음은 공개할 수 없음');
  await admin('/api/admin/set', { id, ok: true }); assert.equal((await new Person().go('/api/set/' + id)).status, 200); assert.ok(!(await hall()).some(s => s.id === id));
  await owner.go(`/api/set/${id}/share`, { on: true }); assert.ok(!(await hall()).some(s => s.id === id), '승인 전에는 순위에 없음');
  assert.ok((await admin('/api/admin')).body.maker.queue.some(s => s.id === id && s.share === 'ask')); await admin('/api/admin/set', { id, ok: true });
  assert.ok((await hall()).some(s => s.id === id)); assert.ok(!(await hall('top', 'en')).some(s => s.id === id), '다른 언어 목록에는 없음'); assert.ok((await hall('new', '')).some(s => s.id === id));
  assert.match((await new Person().go('/m/' + id)).body.toString(), /비 오는 날의 다섯 고민/);
  await owner.go(`/api/set/${id}/share`, { on: false }); assert.ok(!(await hall()).some(s => s.id === id)); assert.equal((await new Person().go('/api/set/' + id)).status, 200, '링크는 그대로 열림');
  // 공개만 거절하면 링크는 열려 있고 다시 신청할 수 없음
  await owner.go(`/api/set/${id}/share`, { on: true }); await admin('/api/admin/set', { id, linkOnly: true });
  assert.equal((await new Person().go('/api/set/' + id)).status, 200); assert.equal((await owner.go(`/api/set/${id}/share`, { on: true })).body.share, 'never'); assert.ok(!(await hall()).some(s => s.id === id));
});
test('직접 만든 묶음: 연락처, 빈칸, 모르는 사진, 하루 한도', async () => {
  const p = new Person(), send = async over => { p.ip = new Person().ip; return (await p.go('/api/make/send', five(over))).body.error; };
  for (const title of ['www.shop.com 오세요', '문의 010-1234-5678', 'me@site.kr로 연락']) assert.equal(await send({ title }), 'unsafe', title);
  assert.equal(await send({ title: ' ' }), 'empty'); assert.equal(await send({ q: five().q.slice(1) }), 'empty'); assert.equal(await send({ picks: [0, 1] }), 'empty'); assert.equal(await send({ lang: 'constructor' }), 'empty');
  assert.equal(await send({ q: five().q.map(q => ({ ...q, a: { photo: '../x', label: '가' } })) }), 'empty'); assert.equal(await send({ make: 'x' }), 'off', 'AI가 꺼져 있으면 AI로 만든 것은 받지 않음');
  assert.equal(await send({ lang: 'ja', title: '雨の日の5つの悩み' }), undefined, '사이트의 다른 언어로도 쓸 수 있음');
  for (let i = 0; i < 4; i++) { assert.equal(await send(), undefined); } assert.equal(await send(), 'day');
});
test('좋아요: 다 푼 사람만, 한 사람에 하나, 같은 주소는 다섯까지만 세고, 많이 받을수록 순위가 오름', async () => {
  const owner = new Person('KR'), one = await opened(owner, { title: '먼저 만든 묶음' }), two = await opened(new Person('KR'), { title: '나중에 만든 묶음' });
  const like = (p, id, on = true) => p.go(`/api/set/${id}/like`, { on }), at = async (id, sort) => (await hall(sort)).findIndex(s => s.id === id);
  assert.ok(await at(two, 'new') < await at(one, 'new'));
  const fan = new Person(); assert.equal((await like(fan, one)).status, 403, '풀기 전에는 누를 수 없음'); assert.equal((await like(owner, one)).status, 403, '내 것에는 누를 수 없음');
  const end = (await play(fan, one, [0, 1, 0, 0, 0])).body; assert.deepEqual([end.n, end.likes, end.liked], [1, 0, false]); assert.deepEqual(end.theirs, [0, 1, 0, 1, 0]); assert.deepEqual(end.each[1], [0, 1]);
  assert.equal((await like(fan, one)).body.likes, 1); assert.equal((await like(fan, one)).body.likes, 1); let top = await hall(); assert.equal(top[0].id, one); assert.equal(top[0].place, 1); assert.equal(top.find(s => s.id === two).place, null);
  for (let i = 0; i < 2; i++) { const p = new Person(); await play(p, two); await like(p, two); } top = await hall(); assert.deepEqual(top.slice(0, 2).map(s => [s.id, s.place, s.likes]), [[two, 1, 2], [one, 2, 1]]);
  for (let i = 0; i < 8; i++) { const p = new Person('KR', '88.8.8.8'); await play(p, one); await like(p, one); } assert.equal((await hall())[0].likes, 6, '같은 주소의 좋아요는 다섯 개까지만');
  // 일주일이 지난 좋아요는 순위에 넣지 않습니다.
  await db.q(`update set_answers set liked_at = now() - interval '8 days' where set_id = $1`, [one]); top = await hall(); assert.equal(top[0].id, two); assert.equal(top.find(s => s.id === one).place, null); assert.equal(top.find(s => s.id === one).likes, 6);
  assert.equal((await like(fan, one, false)).body.likes, 5); const mine = (await owner.go('/api/make')).body.sets; assert.deepEqual([mine[0].likes, mine[0].share], [5, 'yes']);
  assert.ok((await hall('top', 'ko', fan)).find(s => s.id === one).done); assert.ok((await fan.go('/api/set/' + one)).body.next, '아직 풀지 않은 묶음을 권함');
});
test('공개한 묶음: 신고는 서로 다른 주소만 세고, 숨기면 순위에서 빠지고, 90일 뒤에도 남음', async () => {
  const id = await opened(new Person()), shown = async () => (await hall('new')).some(s => s.id === id);
  for (let i = 0; i < 5; i++) await new Person('KR', '77.7.7.7').go(`/api/set/${id}/report`, {}); assert.ok(await shown(), '한 주소에서 여러 번 신고해도 내려가지 않음');
  for (let i = 0; i < 2; i++) await new Person().go(`/api/set/${id}/report`, {}); assert.ok(!(await shown())); await admin('/api/admin/set', { id, ok: true }); assert.ok(await shown());
  const link = (await new Person().go('/api/make/send', five())).body.id; await db.q(`update sets set created_at = now() - interval '91 days' where id = any($1::text[])`, [[id, link]]); await require('../server/maker').tidy();
  assert.ok(await shown()); assert.equal((await db.q('select 1 from sets where id = $1', [link])).length, 0);
});
test('성격 재판 비율: 유형과 나라별 인원만 세고, 쿠키를 만들지 않고, 30명 전에는 비율이 없음', async () => {
  const { TRIAL: T } = require('../public/trial-more'), kr = new Person('KR'), before = (await kr.go('/api/trial')).body.world, sum = x => Object.values(x).reduce((s, n) => s + n, 0);
  assert.equal(sum(before), 0); assert.equal(kr.cookie, '');
  for (let i = 0; i < 7; i++) await kr.go('/api/trial', { type: 'GTH' }); // 같은 주소에서는 다섯 번까지만
  assert.equal(kr.cookie, ''); assert.equal((await new Person().go('/api/trial', { type: 'XXX' })).status, 400); assert.equal((await new Person().go('/api/trial', {})).status, 400);
  const r = (await new Person('US').go('/api/trial', { type: 'PSR' })).body; assert.equal(r.world.GTH, 5); assert.equal(r.world.PSR, 1); assert.equal(r.home.GTH, 0); assert.equal(r.home.PSR, 1); assert.equal(sum(r.world), 6);
  assert.deepEqual(Object.keys((await db.q('select * from trials limit 1'))[0]).sort(), ['country', 'n', 'type']);
  assert.deepEqual(T.share(r.world, 'GTH'), { n: 6, p: null }); assert.deepEqual(T.share({ GTH: 10, PSR: 20 }, 'GTH'), { n: 30, p: 33 });
});
