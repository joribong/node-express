const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const db = require('./db');
const S = require('./store');
const { wrap: wrapGame } = require('../public/wrap');
const { WORDS } = require('../public/words');

const PUBLIC = path.join(__dirname, '..', 'public');
const app = express();
app.disable('x-powered-by');
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  if (cfg.production) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
app.get('/healthz', (req, res) => res.send('ok'));

const ipOf = req => String((cfg.ipHeader && req.headers[cfg.ipHeader]) || req.socket.remoteAddress);
const netOf = req => S.mac('ip.' + ipOf(req)); // 인터넷 주소 자체는 저장하지 않습니다.
const cookieOf = req => { const m = /(?:^|;\s*)hp=([\w-]+)\.([\w-]+)/.exec(req.headers.cookie || ''); return m && m[2] === S.mac('c.' + m[1]) ? m[1] : null; };
const known = async req => { const id = cookieOf(req); return id ? S.person(id) : undefined; };

const hits = new Map();
setInterval(() => hits.clear(), 60_000).unref();
const limit = (name, max) => (req, res, next) => { const k = name + ipOf(req), n = (hits.get(k) || 0) + 1; hits.set(k, n); next(n > max ? S.fail(429, 'busy') : undefined); };

// ---------- 게임 코드 ----------
// 낯선 사람이 쓴 코드입니다. sandbox에 allow-same-origin을 절대 넣지 마세요. 넣으면 쿠키와 사이트 전체가 열립니다.
const CDN = 'https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com';
const GAME_CSP = ["sandbox allow-scripts allow-pointer-lock", "default-src 'none'", `script-src 'unsafe-inline' 'unsafe-eval' blob: data: ${CDN}`,
  `style-src 'unsafe-inline' https://fonts.googleapis.com ${CDN}`, `font-src data: https://fonts.gstatic.com ${CDN}`, 'img-src data: blob:', 'media-src data: blob:',
  'connect-src data: blob:', 'worker-src blob:', "form-action 'none'", "base-uri 'none'", "frame-ancestors 'self'"].join('; ');
const sendGame = (res, code) => res.set({ 'Content-Security-Policy': GAME_CSP, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), clipboard-read=()' }).type('html').send(wrapGame(code));
app.get('/raw/:id', limit('raw', 240), wrap(async (req, res) => {
  // 게임 주소만 따로 퍼뜨려 가짜 페이지처럼 쓰지 못하게, 사이트의 틀 안에서만 열립니다.
  const dest = req.headers['sec-fetch-dest'];
  if (dest && dest !== 'iframe') return res.redirect('/g/' + encodeURIComponent(req.params.id));
  sendGame(res, await S.code(req.params.id, await known(req)));
}));

// ---------- API ----------
const api = express.Router();
const sameSite = (req, res, next) => next(req.method === 'GET' || !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin' ? undefined : S.fail(403, 'origin'));
const who = wrap(async (req, res, next) => {
  req.me = await known(req);
  if (!req.me) {
    req.me = await S.newPerson();
    res.append('Set-Cookie', `hp=${req.me.id}.${S.mac('c.' + req.me.id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${cfg.production ? '; Secure' : ''}`);
  }
  next();
});
const admin = (req, res, next) => {
  const h = s => crypto.createHash('sha256').update(String(s || '')).digest();
  next(cfg.adminKey && crypto.timingSafeEqual(h(req.headers['x-admin-key']), h(cfg.adminKey)) ? undefined : S.fail(401, 'admin'));
};
const picker = (req, res, next) => next(crypto.timingSafeEqual(crypto.createHash('sha256').update(String(req.headers['x-pick-key'] || '')).digest(), Buffer.from(cfg.pickHash, 'hex')) ? undefined : S.fail(401, 'admin'));
const small = express.json({ limit: '2kb' }), J = fn => wrap(async (req, res) => res.json((await fn(req)) || {}));
api.use(limit('api', 300), sameSite, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
api.get('/admin', limit('admin', 30), admin, J(async () => ({ games: await S.queue() })));
api.get('/admin/code/:id', admin, J(async req => ({ code: await S.anyCode(req.params.id) })));
api.post('/admin/review', admin, small, J(req => S.review(req.body.id, req.body.ok === true)));
api.get('/picks', limit('picks', 60), picker, J(async () => ({ picks: await S.picks(), usage: await S.usage() })));
api.post('/picks', limit('picks', 60), picker, small, J(req => S.setPick(req.body.id, req.body.v)));
api.get('/duel/:id', J(req => S.readDuel(req.params.id)));
api.use(who);
api.get('/home', J(req => S.home(req.me)));
api.get('/next', J(req => S.next(req.me, req.query.not, req.query.from)));
api.post('/name', small, J(req => S.rename(req.me, req.body.name)));
api.post('/draft', limit('draft', 12), express.json({ limit: '2mb' }), J(req => S.draft(req.me, netOf(req), req.body)));
api.get('/game/:id', J(req => S.game(req.params.id, req.me)));
api.post('/game/:id/play', J(req => S.play(req.params.id, req.me)));
api.post('/game/:id/score', limit('score', 60), small, J(req => S.score(req.params.id, req.me, req.body.value)));
api.post('/game/:id/like', small, J(req => S.like(req.params.id, req.me, req.body.on)));
api.post('/game/:id/report', limit('report', 10), small, J(req => S.report(req.params.id, req.me, netOf(req), req.body.why)));
api.post('/game/:id/duel', limit('duel', 20), small, J(req => S.duel(req.params.id, req.me, req.body.name)));
api.post('/game/:id/publish', small, J(req => S.publish(req.params.id, req.me, req.body.agree)));
api.delete('/game/:id', J(req => S.remove(req.params.id, req.me)));
app.use('/api', api);

// ---------- 화면 ----------
app.use('/font', express.static(path.dirname(require.resolve('@fontsource/black-han-sans/package.json')), { maxAge: '30d' }));
const page = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// 검색으로 온 로봇은 말을 알려 주지 않으므로, 주소 끝의 ?l=ko 또는 ?l=en으로 나눕니다.
const langOf = req => (['ko', 'en'].includes(req.query.l) ? req.query.l : /^\s*ko/i.test(req.headers['accept-language'] || '') ? 'ko' : 'en');
const pick = (t, l) => t[l] || t.any || t.en;
const nobody = { id: '00000000-0000-0000-0000-000000000000' };
let shelf = { at: 0, list: [] }; // 검색 로봇에게 보여 줄 게임 목록. 5분 동안 다시 묻지 않습니다.
const games = async () => { if (Date.now() - shelf.at > 300_000) shelf = { at: Date.now(), list: (await S.home(nobody)).games }; return shelf.list; };
// 화면을 그리는 코드가 돌기 전에, 그리고 검색 로봇에게 보이는 글입니다.
const links = (list, l) => `<ul>${list.map(g => `<li><a href="/g/${esc(g.id)}">${esc(pick(g.title, l))}</a></li>`).join('')}</ul>`;
const show = (req, res, title, about, status = 200, thumb = null, body = '', find = true) => {
  const l = langOf(req), url = cfg.siteUrl + req.path;
  const more = status === 200 && find ? `<link rel="canonical" href="${esc(url)}?l=${l}">` + ['ko', 'en'].map(x => `<link rel="alternate" hreflang="${x}" href="${esc(url)}?l=${x}">`).join('') : '<meta name="robots" content="noindex">', soon = req.path === '/' ? '<link rel="preload" as="fetch" href="/api/home" crossorigin><link rel="preload" as="image" href="/img/band.webp">' : '';
  res.status(status).set({ 'Cache-Control': 'no-cache', Vary: 'Accept-Language' }).type('html').send(page.replace(/\{\{(\w+)\}\}/g, (_, k) => (k === 'body' ? body : k === 'more' ? soon + more : esc({ lang: l, title, about, url, image: cfg.siteUrl + (thumb ? `/thumb/${thumb}.jpg` : '/card.jpg'), contact: cfg.contact }[k] ?? ''))));
};
const plain = wrap(async (req, res) => {
  const l = langOf(req), w = WORDS[l];
  show(req, res, w.name + ' · ' + w.slogan, w.about, 200, null, req.path === '/' ? `<div class="pre"><h1>${esc(w.name)}</h1><p>${esc(w.about)}</p>${links(await games(), l)}</div>` : '');
});
app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /raw/\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`));
app.get('/sitemap.xml', limit('map', 20), wrap(async (req, res) => {
  const at = ['/', ...(await games()).map(g => '/g/' + g.id)].map(p => cfg.siteUrl + p);
  res.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${at.flatMap(u => ['ko', 'en'].map(l => `<url><loc>${esc(u)}?l=${l}</loc></url>`)).join('')}</urlset>`);
}));
app.get(['/', '/new', '/rules', '/album'], plain);
app.get('/g/:id', wrap(async (req, res) => {
  const l = langOf(req), w = WORDS[l];
  try { const { game: g } = await S.game(req.params.id, await known(req) || nobody), all = await games(), i = Math.max(0, all.findIndex(x => x.id === g.id));
    show(req, res, pick(g.title, l) + ' · ' + w.name, pick(g.how, l) || w.about, 200, g.thumb && g.id, `<div class="pre"><h1>${esc(pick(g.title, l))}</h1><p>${esc(pick(g.how, l) || '')}</p><p><a href="/">${esc(w.name)}</a></p>${links([...all, ...all].slice(i + 1, i + 13), l)}</div>`, all.some(x => x.id === g.id)); } // 확인 전인 게임은 검색에 나오지 않게 합니다.
  catch (e) { if (e.status !== 404) throw e; show(req, res, w.gone, w.about, 404); }
}));
app.get('/c/:id', wrap(async (req, res) => {
  const l = langOf(req), w = WORDS[l];
  try { const d = await S.readDuel(req.params.id); show(req, res, w.duelTitle(d.name || w.friend, w.num(d.score)), pick(d.title, l) + ' · ' + w.name, 200, d.thumb && d.game); }
  catch (e) { if (e.status !== 404) throw e; show(req, res, w.gone, w.about, 404); }
}));
// 그림은 하루 동안 다시 묻지 않습니다. 코드는 올릴 때마다 바로 바뀌어야 하므로 매번 확인합니다.
app.use(express.static(PUBLIC, { index: false, setHeaders: (res, f) => { if (/\.(jpg|webp|png|svg)$/.test(f)) res.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800'); } }));
app.use((req, res, next) => next(S.fail(404, 'gone')));
app.use((err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error(err);
  if (res.headersSent) return next(err);
  const status = err.type === 'entity.too.large' ? 413 : err.status || 500;
  res.status(status).json({ error: status === 413 ? 'big' : err.code && err.status ? err.code : 'server' });
});

async function start(port = cfg.port) {
  // 데이터베이스도 잠들어 있다 깨는 중일 수 있어, 한 번 실패했다고 바로 꺼지지 않고 1분쯤 더 기다립니다.
  for (let n = 1; ; n++) {
    try { await db.setup(); break; }
    catch (e) { console.error('DB 준비 실패', n, e.code || '', e.message); if (n >= 6) throw e; await new Promise(r => setTimeout(r, n * 3000)); }
  }
  return new Promise(r => { const s = app.listen(port, () => r(s)); });
}
if (require.main === module) start().then(() => console.log('딱지파크: ' + cfg.siteUrl), () => process.exit(1));
module.exports = { start };
