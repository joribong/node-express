const express = require('express');
const crypto = require('crypto');
const QR = require('qrcode');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const db = require('./db');
const S = require('./store');
const M = require('./maker');
const H = require('./hall');
const R = require('./room');
const polar = require('./polar');
const images = require('./images');
const { WORDS, pickLang, dirOf } = require('../public/hall-words');
const { QUESTIONS } = require('../public/series');
const { MAKE } = require('../public/make-words');
const { MAKE_PHOTOS } = require('../public/make-photos');
const { TRIAL } = require('../public/trial-more');
const { ROOM } = require('../public/room-words');

const PUBLIC = path.join(__dirname, '..', 'public');
const app = express();
app.disable('x-powered-by');
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  if (cfg.production) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
app.get('/healthz', (req, res) => res.send('ok'));

// ---------- 결제 알림 (서명을 확인하려면 받은 그대로의 내용이 필요해서 맨 앞에 둡니다) ----------
app.post('/webhooks/polar', express.raw({ type: () => true, limit: '1mb' }), wrap(async (req, res) => {
  const event = polar.verify(req.body, req.headers);
  if (!event) return res.sendStatus(403);
  const room = await S.paymentEvent(event); if (room) R.poke(room);
  res.sendStatus(202);
}));

// ---------- 방문자 ----------
// x-forwarded-for는 방문자가 마음대로 적어 보낼 수 있어 쓰지 않습니다. 앞단 서버가 직접 넣는 머리글만 믿습니다.
const ipOf = req => String((cfg.ipHeader && req.headers[cfg.ipHeader]) || req.socket.remoteAddress);
const cookieOf = req => { const m = /(?:^|;\s*)wj=([\w-]+)\.([\w-]+)/.exec(req.headers.cookie || ''); return m && m[2] === S.mac('c.' + m[1]) ? m[1] : null; };
const setCookie = (res, value, age) => res.append('Set-Cookie', `wj=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${cfg.production ? '; Secure' : ''}`);

const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
const limit = (name, max) => (req, res, next) => {
  const k = name + ipOf(req), n = (hits.get(k) || 0) + 1; hits.set(k, n);
  n > max ? next(S.fail(429, 'busy')) : next();
};
// 다른 사이트에서 몰래 보내는 요청은 받지 않습니다.
const sameSite = (req, res, next) => (req.method === 'GET' || !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin' ? next() : next(S.fail(403, 'origin')));
const who = wrap(async (req, res, next) => {
  const id = cookieOf(req);
  req.person = id && await S.person(id);
  if (!req.person) {
    req.person = await S.newPerson(String(req.headers['x-country'] || ''));
    setCookie(res, req.person.id + '.' + S.mac('c.' + req.person.id), 31536000);
  }
  next();
});

// ---------- 모임용 실시간 방 ----------
// 한 회사나 교실의 사람들은 인터넷 주소가 모두 같아서, 여기서는 주소마다 막는 횟수를 넉넉하게 둡니다. 대신 없는 방 번호를 자꾸 넣어 보는 것은 따로 막습니다.
const room = express.Router(), tiny = express.json({ limit: '2kb' });
const guess = (req, res, next) => { const k = 'guess' + ipOf(req); if ((hits.get(k) || 0) >= 40) return next(S.fail(429, 'busy')); req.missed = () => hits.set(k, (hits.get(k) || 0) + 1); next(); };
const inRoom = fn => wrap(async (req, res) => { try { await fn(req, res); } catch (e) { if (e.code === 'gone') req.missed(); throw e; } });
room.use(limit('room', 6000), sameSite, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, who);
room.get('/', wrap(async (req, res) => res.json(await R.home(req.person))));
room.post('/', limit('newroom', 30), tiny, wrap(async (req, res) => res.json(await R.create(req.person, req.body.deck))));
room.use('/:code', guess);
room.get('/:code', inRoom(async (req, res) => res.json(await R.state(req.params.code, req.person))));
room.get('/:code/live', inRoom((req, res) => R.live(req.params.code, req.person, res)));
const act = fn => [tiny, inRoom(async (req, res) => { await fn(req.params.code, req.person, req.body); res.json(await R.state(req.params.code, req.person)); })];
room.post('/:code/join', act((c, p, b) => R.join(c, p, b.name)));
room.post('/:code/host', act((c, p, b) => R.takeKey(c, p, b.key)));
room.post('/:code/go', act((c, p, b) => R.go(c, p, b)));
room.post('/:code/deck', act((c, p, b) => R.deal(c, p, b.deck)));
room.post('/:code/kick', act((c, p, b) => R.kick(c, p, b.no)));
room.post('/:code/pick', tiny, inRoom(async (req, res) => { await R.pick(req.params.code, req.person, req.body); res.json({}); }));
room.post('/:code/buy', limit('order', 6), inRoom(async (req, res) => res.json(await R.buy(req.params.code, req.person))));
app.use('/api/room', room);

const api = express.Router();
api.use(limit('api', 240), sameSite, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// ---------- 운영자 ----------
const admin = (req) => {
  const given = crypto.createHash('sha256').update(String(req.headers['x-admin-key'] || '')).digest(), want = crypto.createHash('sha256').update(cfg.adminKey).digest();
  return !!cfg.adminKey && crypto.timingSafeEqual(given, want);
};
const adminOnly = (req, res, next) => (admin(req) ? next() : next(S.fail(401, 'admin')));
api.get('/admin', limit('admin', 30), adminOnly, wrap(async (req, res) => res.json({ ...await S.dashboard(), maker: await M.dashboard(), room: await R.dashboard(), payments: polar.ready(), sandbox: cfg.polar.sandbox, yourIp: ipOf(req), ipOk: !cfg.production || !!(cfg.ipHeader && req.headers[cfg.ipHeader]) })));
api.post('/admin/review', adminOnly, express.json(), wrap(async (req, res) => { await S.review(String(req.body.id), req.body.ok === true); S.sweep().catch(e => console.error(e.message)); res.json({}); }));

api.post('/admin/set', adminOnly, express.json(), wrap(async (req, res) => { await M.review(String(req.body.id), req.body.ok === true, req.body.linkOnly === true); res.json({}); }));

// ---------- 보고서와 가격 (쿠키 없이도 열립니다) ----------
api.get('/r/:key', wrap(async (req, res) => res.json(await S.receipt(req.params.key))));
api.get('/plans', wrap(async (req, res) => {
  const only = String(req.query.countries || '').split(',').filter(c => /^[A-Z]{2}$/.test(c)).slice(0, 20);
  const c = await S.capacity();
  res.json({ plans: await S.plans(only), people: c.people, votes: c.votes, deliverDays: cfg.deliverDays, operator: cfg.operator, contact: cfg.contact, business: cfg.business });
}));

// ---------- 성격 재판의 유형별 인원 (쿠키를 만들지도 읽지도 않습니다) ----------
const homeOf = req => String(req.headers['x-country'] || '');
api.get('/trial', wrap(async (req, res) => res.json(await S.trials(homeOf(req)))));
api.post('/trial', limit('trial', 20), express.json({ limit: '1kb' }), wrap(async (req, res) => { await S.countTrial(req.body.type, homeOf(req), ipOf(req)); res.json(await S.trials(homeOf(req))); }));

// ---------- 투표하는 사람 ----------
api.use(who);
const small = express.json({ limit: '10kb' }), big = express.json({ limit: '5mb' });
const photosOf = async req => { const p = Array.isArray(req.body.photos) ? req.body.photos : []; if (p.length !== 2) throw S.fail(400, 'photo'); return Promise.all(p.map(images.clean)); };
api.get('/me', (req, res) => res.json(S.publicMe(req.person)));
api.post('/me', small, wrap(async (req, res) => { await S.setCountry(req.person.id, String(req.body.country)); res.json(S.publicMe(await S.person(req.person.id))); }));
api.delete('/me', wrap(async (req, res) => { await S.forget(req.person.id); setCookie(res, '', 0); res.json({}); }));
api.get('/next', wrap(async (req, res) => res.json({ question: await S.next(req.person, String(req.query.skip || '').split(',').slice(0, 300), String(req.query.topic || '')), me: S.publicMe(req.person) })));
api.get('/q/:id', wrap(async (req, res) => res.json({ question: await S.byLink(req.params.id, req.person), me: S.publicMe(req.person) })));
api.post('/vote', small, wrap(async (req, res) => res.json(await S.vote(req.person, req.body.token, req.body.side, ipOf(req)))));
api.post('/reason', small, wrap(async (req, res) => { await S.reason(req.person, String(req.body.id), req.body.why); res.json({}); }));
api.post('/report', small, wrap(async (req, res) => { await S.report(req.person, String(req.body.id)); res.json({}); }));
api.get('/mine', wrap(async (req, res) => res.json({ list: await S.mine(req.person), me: S.publicMe(req.person) })));
api.delete('/mine/:id', wrap(async (req, res) => { await S.remove(req.person, req.params.id); res.json({}); }));
api.get('/close', wrap(async (req, res) => res.json(await S.close(req.person))));
api.post('/ask', limit('ask', 6), big, wrap(async (req, res) => { if (!req.person.tickets) throw S.fail(402, 'ticket'); res.json(await S.ask(req.person, req.body.cat, await photosOf(req))); }));
api.post('/order', limit('order', 6), big, wrap(async (req, res) => res.json(await S.order(req.person, req.body, await photosOf(req)))));
// AI 질문 만들기
api.get('/make', wrap(async (req, res) => res.json(await M.home(req.person))));
api.post('/make', limit('make', 6), small, wrap(async (req, res) => res.json(await M.make(req.person, ipOf(req), req.body))));
api.post('/make/send', limit('send', 6), big, wrap(async (req, res) => { const own = Array.isArray(req.body.photos) ? req.body.photos.slice(0, 10) : []; res.json(await M.send(req.person, ipOf(req), req.body, await Promise.all(own.map(images.clean)))); }));
api.post('/make/buy', limit('order', 6), small, wrap(async (req, res) => res.json(await M.buy(req.person))));
api.get('/set/:id', wrap(async (req, res) => res.json(await M.open(req.params.id, req.person))));
api.post('/set/:id', small, wrap(async (req, res) => res.json(await M.answer(req.params.id, req.person, req.body.picks, ipOf(req)))));
api.post('/set/:id/report', small, wrap(async (req, res) => { await M.report(req.params.id, req.person, ipOf(req)); res.json({}); }));
api.post('/set/:id/like', small, wrap(async (req, res) => res.json(await H.like(req.params.id, req.person, req.body.on === true))));
api.post('/set/:id/share', small, wrap(async (req, res) => res.json(await H.share(req.params.id, req.person, req.body.on === true))));
api.get('/hall', wrap(async (req, res) => res.json({ list: await H.list(req.person, String(req.query.sort || ''), String(req.query.lang || '')) })));
api.delete('/set/:id', wrap(async (req, res) => { await M.remove(req.params.id, req.person); res.json({}); }));
app.use('/api', api);

// ---------- 그림 ----------
app.get('/p/:id/:side(0|1).jpg', wrap(async (req, res) => {
  const p = await S.photo(req.params.id, +req.params.side, { person: cookieOf(req), key: String(req.query.key || ''), admin: admin(req) });
  if (!p) return res.sendStatus(404);
  res.set('Cache-Control', p.public ? 'public, max-age=3600' : 'private, no-store').type('jpeg').send(p.jpeg);
}));
app.use('/art', (req, res, next) => { const m = /^\/([\w-]+)\/([01])\.jpg$/.exec(req.path), file = m && images.photo(m[1], m[2]); if (!file) return res.sendStatus(404); res.sendFile(file, { maxAge: '1d' }); });
const cards = new Map(); // 공유용 그림은 만드는 데 시간이 걸려 최근 100개를 기억합니다.
app.get('/og/:id.jpg', limit('og', 60), wrap(async (req, res) => {
  const id = req.params.id; let pair = images.art(id);
  if (!pair) {
    const got = await Promise.all([0, 1].map(s => S.photo(id, s, {})));
    if (!got[0] || !got[1]) return res.sendStatus(404);
    pair = got.map(x => x.jpeg);
  }
  if (!cards.has(id)) { if (cards.size >= 100) cards.delete(cards.keys().next().value); cards.set(id, await images.pair(...pair)); }
  res.set('Cache-Control', 'public, max-age=3600').type('jpeg').send(cards.get(id));
}));

// ---------- 화면 ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// 새로 배포하면 화면 파일의 주소(?v=...)가 바뀝니다. 브라우저가 저장해 둔 옛 파일을 쓰거나 새 파일과 섞어 쓰지 않습니다.
const version = crypto.createHash('sha256').update(fs.readdirSync(PUBLIC).sort().map(f => f + '\0' + fs.readFileSync(path.join(PUBLIC, f), 'utf8')).join('\0')).digest('hex').slice(0, 10);
const page = name => fs.readFileSync(path.join(PUBLIC, name), 'utf8').replace(/((?:src|href)="\/[\w-]+\.(?:js|css))"/g, `$1?v=${version}"`);
const langOf = req => pickLang([req.query.l, ...req.acceptsLanguages()]);
const home = wrap(async (req, res) => {
  const l = langOf(req), w = WORDS[l], id = req.params.id;
  let title = w.name, desc = w.about_, image = '/og/paper.jpg', url = '/';
  if (id) {
    const [q] = await db.q(`select id, cat, art from questions where id = $1 and kind <> 'paid' and status in ('live','done')`, [id]);
    if (q) { title = q.art ? QUESTIONS.find(x => x.id === q.art).t[l] : w.titles[q.cat]; desc = w.shared; image = '/og/' + q.id + '.jpg'; url = '/q/' + q.id; }
  }
  const head = `<title>${esc(id ? title + ' | ' + w.name : title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(cfg.siteUrl + image)}"><meta property="og:url" content="${esc(cfg.siteUrl + url)}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">`;
  res.set('Cache-Control', 'no-cache').type('html').send(page('index.html').replace('<!--head-->', () => head).replace('lang="en"', `lang="${l}" dir="${dirOf(l)}"`));
});
// 질문 만들기(/make)와 받은 링크(/m/번호). AI가 꺼져 있어도 직접 쓰는 만들기는 됩니다.
const stock = k => path.join(__dirname, 'maker', k + '.jpg');
app.use('/make/p', express.static(path.join(__dirname, 'maker'), { index: false, redirect: false, maxAge: '7d' }));
app.get('/make/own/:id/:n(\\d).jpg', wrap(async (req, res) => {
  const p = await M.photo(req.params.id, +req.params.n, { person: cookieOf(req), admin: admin(req) }); if (!p) return res.sendStatus(404);
  res.set('Cache-Control', p.public ? 'public, max-age=3600' : 'private, no-store').type('jpeg').send(p.jpeg);
}));
app.get('/make/og/:id.jpg', limit('og', 60), wrap(async (req, res) => {
  const s = await M.get(req.params.id); if (!s || s.status !== 'live') return res.sendStatus(404);
  const k = 'm.' + s.id, first = s.body.find(q => q.a.photo !== q.b.photo) || s.body[0];
  if (!cards.has(k)) {
    const pair = await Promise.all([first.a, first.b].map(async x => (Object.hasOwn(MAKE_PHOTOS, x.photo) ? stock(x.photo) : (await M.photo(s.id, +x.photo[3], {})).jpeg)));
    if (cards.size >= 100) cards.delete(cards.keys().next().value); cards.set(k, await images.pair(...pair));
  }
  res.set('Cache-Control', 'public, max-age=3600').type('jpeg').send(cards.get(k));
}));
const maker = wrap(async (req, res) => {
  const id = req.params.id;
  const s = id && await M.get(id), live = s && s.status === 'live', l = live ? s.lang : MAKE[langOf(req)] ? langOf(req) : 'en', w = MAKE[l] || MAKE.en, open = live && s.share === 'yes';
  const title = live ? s.title : M.on() ? w.name : w.handT, desc = live ? (open ? w.dareAll : w.dare) : M.on() ? w.about : w.handP, image = live ? '/make/og/' + s.id + '.jpg' : '/og/paper.jpg';
  const head = `<title>${esc(title + ' | ' + WORDS[l].name)}</title><meta name="description" content="${esc(desc)}">${id && !open ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(cfg.siteUrl + image)}"><meta property="og:url" content="${esc(cfg.siteUrl + (live ? '/m/' + s.id : '/make'))}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">`;
  res.status(id && !s ? 404 : 200).set('Cache-Control', 'no-cache').type('html').send(page('make.html').replace('<!--head-->', () => head).replace('lang="en"', `lang="${l}" dir="${dirOf(l)}"`));
});
app.get('/make', maker); app.get('/m/:id', maker);
// 모임용 실시간 방. 방 번호가 든 주소는 검색에 나오지 않습니다.
app.get('/room/:code/qr.svg', limit('qr', 120), wrap(async (req, res) => {
  if (!R.CODE.test(req.params.code)) return res.sendStatus(404);
  res.set('Cache-Control', 'public, max-age=86400').type('svg').send(await QR.toString(cfg.siteUrl + '/room/' + req.params.code, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }));
}));
app.get(['/room', '/room/:code'], (req, res) => {
  const l = langOf(req), w = ROOM.guest[l], code = req.params.code;
  const head = `<title>${esc(w.title + ' | ' + WORDS[l].name)}</title><meta name="description" content="${esc(w.about)}">${code ? '<meta name="robots" content="noindex">' : ''}
<meta property="og:title" content="${esc(w.title)}"><meta property="og:description" content="${esc(w.about)}"><meta property="og:image" content="${esc(cfg.siteUrl + '/og/pizza.jpg')}"><meta property="og:url" content="${esc(cfg.siteUrl + '/room')}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">`;
  res.set('Cache-Control', 'no-cache').type('html').send(page('room.html').replace('<!--head-->', () => head).replace('lang="en"', `lang="${l}" dir="${dirOf(l)}"`));
});
// 성격 재판. 친구가 고른 답은 주소의 # 뒤에 있어 서버는 받지 않습니다.
app.get('/trial', (req, res) => {
  const l = langOf(req), t = TRIAL.WORDS[l] ? l : 'en', w = TRIAL.WORDS[t], title = w.invite;
  const head = `<title>${esc(w.name + ' | ' + WORDS[t].name)}</title><meta name="description" content="${esc(w.about)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(w.about)}"><meta property="og:image" content="${esc(cfg.siteUrl + '/trial/og.jpg')}"><meta property="og:url" content="${esc(cfg.siteUrl + '/trial')}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">`;
  res.set('Cache-Control', 'no-cache').type('html').send(page('trial.html').replace('<!--head-->', () => head).replace('lang="en"', `lang="${t}" dir="${dirOf(t)}"`));
});
app.use('/trial', express.static(path.join(__dirname, 'trial'), { index: false, redirect: false, maxAge: '1d' }));
app.get('/', home); app.get('/q/:id', home);
['business', 'terms', 'privacy'].forEach(n => app.get('/' + n, (req, res) => res.set('Cache-Control', 'no-cache').type('html').send(page(n + '.html'))));
// 보고서와 운영 화면은 검색에 나오지 않고, 다른 사이트로 주소가 넘어가지 않게 합니다.
const secret = name => (req, res) => res.set({ 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }).type('html').send(page(name + '.html'));
app.get('/r/:key', secret('report')); app.get('/admin', secret('admin'));
app.get('/robots.txt', (req, res) => res.type('text').send('User-agent: *\nDisallow: /r/\nDisallow: /admin\nDisallow: /api/\n'));
['jua', 'baloo-2', 'm-plus-rounded-1c', 'baloo-bhaijaan-2'].forEach(f => app.use('/font/' + f, express.static(path.join(__dirname, '..', 'node_modules', '@fontsource', f), { maxAge: '30d', immutable: true })));
app.use(express.static(PUBLIC, { index: false, maxAge: cfg.production ? '10m' : 0 }));

app.use((req, res) => res.status(404).type('text').send('404'));
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  if (res.headersSent) return next(err);
  res.status(status).json({ error: err.code && status < 503 && typeof err.code === 'string' && err.status ? err.code : 'server' });
});

async function start(port = cfg.port) {
  await db.setup();
  const server = app.listen(port);
  await new Promise((ok, no) => server.once('listening', ok).once('error', no));
  const clean = () => { S.sweep().catch(e => console.error(e.message)); M.tidy().catch(e => console.error(e.message)); R.tidy().catch(e => console.error(e.message)); }, timer = setInterval(clean, 10 * 60_000);
  clean();
  server.on('close', () => clearInterval(timer));
  return server;
}
module.exports = { app, start };
if (require.main === module) {
  start().then(s => {
    console.log('세계 배심원 ' + cfg.siteUrl + (cfg.production ? '' : '   운영 화면 /admin 열쇠: ' + cfg.adminKey) + (polar.ready() ? '' : '   (결제 꺼짐)'));
    const stop = () => { R.hangUp(); s.close(() => db.close().finally(() => process.exit(0))); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  }, e => { console.error(e); process.exit(1); });
}
