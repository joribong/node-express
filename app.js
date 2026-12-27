var createError = require('http-errors');
var express = require('express');
var path = require('path');
var logger = require('morgan');

var indexRouter = require('./routes/index');
var apiRouter = require('./routes/api');

var app = express();
var production = app.get('env') === 'production';

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'pug');

app.disable('x-powered-by');
app.set('trust proxy', 1); // 호스팅 서비스의 프록시 뒤에서 https 주소를 올바르게 알기 위해

app.use(logger('dev', { skip: function (req) { return req.path === '/healthz'; } }));
app.use(function (req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.set('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use(express.static(path.join(__dirname, 'public'), { maxAge: production ? '1h' : 0 }));

app.use('/', indexRouter);
app.use('/api', apiRouter);

// catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  var status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status);
  if (req.path.indexOf('/api/') === 0) return res.json({ error: status });
  res.render('error', {
    title: status === 404 ? '페이지를 찾을 수 없습니다' : '문제가 생겼습니다',
    status: status,
    // 자세한 오류 내용은 개발 중에만 보여 줍니다.
    detail: production ? '' : err.stack
  });
});

module.exports = app;
