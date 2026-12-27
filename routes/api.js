var express = require('express');
var router = express.Router();

// 어떤 기능이 얼마나 쓰이는지만 셉니다. 누가 했는지는 받지도 남기지도 않습니다.
// 서버 로그에 한 줄씩 남으므로 호스팅 서비스의 로그 화면에서 EVENT로 검색하면 됩니다.
var EVENTS = new Set(['daily_start', 'daily_done', 'practice', 'exam_start', 'exam_done', 'sim_play', 'share',
  'price_free', 'price_4900', 'price_9900', 'price_19900']);

router.post('/event', express.json({ limit: '1kb' }), function (req, res) {
  var name = req.body && req.body.name;
  if (!EVENTS.has(name)) return res.status(400).json({ error: 'unknown event' });
  console.log('EVENT ' + JSON.stringify({ name: name, at: new Date().toISOString() }));
  res.status(204).end();
});

module.exports = router;
