var express = require('express');
var router = express.Router();
var bank = require('../public/js/question-bank');

var SUBJECTS = Object.keys(bank.SUBJECTS).map(function (id) {
  return { id: id, name: bank.SUBJECTS[id], topics: bank.TOPICS.filter(function (t) { return t.subject === id; }) };
});
var PAGES = ['/', '/today', '/practice', '/simulator', '/exam', '/contact', '/privacy'];

// 배포 후 SITE_URL=https://내도메인 을 넣으면 검색엔진에 그 주소로 알립니다.
function siteUrl(req) {
  return (process.env.SITE_URL || req.protocol + '://' + req.get('host')).replace(/\/+$/, '');
}
// 애드센스 승인을 받으면 ADSENSE_CLIENT=ca-pub-숫자 를 넣습니다. 없으면 광고 코드가 나가지 않습니다.
function adsense() {
  var id = process.env.ADSENSE_CLIENT || '';
  return /^ca-pub-\d+$/.test(id) ? id : '';
}

// 공개할 연락 메일. CONTACT_EMAIL이 없거나 메일 모양이 아니면 화면에 나오지 않습니다.
function contact() {
  var mail = (process.env.CONTACT_EMAIL || '').trim();
  return /^[^\s@<>?&"']+@[^\s@<>?&"']+\.[^\s@<>?&"']+$/.test(mail) ? mail : '';
}

router.use(function (req, res, next) {
  res.locals.path = req.path;
  res.locals.canonical = siteUrl(req) + (req.path === '/' ? '/' : req.path.replace(/\/+$/, ''));
  res.locals.adsense = adsense();
  res.locals.contact = contact();
  next();
});

function page(url, view, data) {
  router.get(url, function (req, res) { res.render(view, data); });
}

page('/', 'index', {
  title: '전기기능사 필기 연습',
  description: '숫자가 매번 바뀌는 전기기능사 계산문제와 직접 눌러 보는 시퀀스 회로 시뮬레이터. 가입 없이 무료로 하루 5문제씩 풀어 보세요.',
  subjects: SUBJECTS
});
page('/today', 'today', { title: '오늘의 5문제', description: '매일 새로 나오는 전기기능사 필기 5문제. 풀이까지 바로 확인하세요.' });
page('/practice', 'practice', { title: '단원별 연습', description: '옴의 법칙부터 시퀀스 제어까지, 전기기능사 필기를 단원별로 끝없이 연습하세요.', subjects: SUBJECTS });
page('/simulator', 'simulator', { title: '시퀀스 회로 시뮬레이터', description: '자기유지, 인터록, Y-Δ 기동 회로를 웹에서 직접 눌러 보며 이해하세요. 설치가 필요 없습니다.' });
page('/exam', 'exam', { title: '60문항 모의고사', description: '실제 전기기능사 필기처럼 60문항을 60분 동안 풀고 과목별 점수를 바로 확인하세요.' });
page('/wrong', 'wrong', { title: '오답노트', description: '틀린 문제가 저절로 모이고, 숫자를 바꿔 다시 나옵니다.', noindex: true });
page('/pass', 'pass', { title: '합격패스 준비 중', description: '합격패스에 들어갈 기능과 가격에 대한 의견을 받습니다.', noindex: true });
page('/privacy', 'privacy', { title: '개인정보 안내', description: '합격회로가 저장하는 정보와 저장하지 않는 정보.' });

page('/contact', 'contact', { title: '오류 신고와 문의', description: '틀린 문제나 고장 난 화면을 알려 주는 방법입니다.' });

router.get('/practice/:topic', function (req, res, next) {
  var topic = bank.topic(req.params.topic);
  if (!topic) return next();
  var i = bank.TOPICS.indexOf(topic);
  res.render('topic', {
    title: topic.name + ' 문제',
    description: '전기기능사 ' + topic.name + ': ' + topic.formula + '. ' + topic.intro,
    topic: topic,
    subjectName: bank.SUBJECTS[topic.subject],
    example: bank.build(bank.idsOf({ topic: topic.id })[0], 5),
    nextTopic: bank.TOPICS[i + 1]
  });
});

router.get('/robots.txt', function (req, res) {
  res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ' + siteUrl(req) + '/sitemap.xml\n');
});
router.get('/sitemap.xml', function (req, res) {
  var base = siteUrl(req).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  var urls = PAGES.concat(bank.TOPICS.map(function (t) { return '/practice/' + t.id; }));
  res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(function (u) { return '  <url><loc>' + base + u + '</loc></url>'; }).join('\n') + '\n</urlset>\n');
});
router.get('/ads.txt', function (req, res, next) {
  var id = adsense();
  if (!id) return next();
  res.type('text/plain').send('google.com, ' + id.replace('ca-', '') + ', DIRECT, f08c47fec0942fa0\n');
});
router.get('/healthz', function (req, res) { res.type('text/plain').send('ok'); });

module.exports = router;
