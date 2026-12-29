// 설정은 모두 환경변수에서 읽습니다. 비밀 값은 코드에 적지 않습니다.
const crypto = require('crypto');
const env = process.env, production = env.NODE_ENV === 'production';
if (production) {
  const missing = ['DATABASE_URL', 'SECRET', 'ADMIN_KEY'].filter(k => !env[k]);
  if (missing.length) throw new Error('환경변수가 없습니다: ' + missing.join(', '));
  if (env.SECRET.length < 32 || env.ADMIN_KEY.length < 16) throw new Error('SECRET은 32자, ADMIN_KEY는 16자 이상이어야 합니다.');
}
const port = +env.PORT || 4100;
module.exports = {
  production, port,
  databaseUrl: env.DATABASE_URL || '',
  siteUrl: (env.SITE_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:' + port).replace(/\/+$/, ''),
  secret: env.SECRET || crypto.randomBytes(32).toString('hex'),
  adminKey: env.ADMIN_KEY || (production ? '' : 'local-admin-key'),
  pickHash: env.PICK_HASH || 'e0d0900bd4e910550b725690374fa16c35a67997e3ff0cda499928f565eae2bc', // 게임을 고르는 주인의 열쇠를 되돌릴 수 없게 바꾼 값. 열쇠 자체는 저장소에 없습니다.
  contact: env.CONTACT_EMAIL || '',
  ipHeader: (env.CLIENT_IP_HEADER || '').toLowerCase(), // 앞단 서버가 방문자 IP를 넣어 주는 머리글(예: cf-connecting-ip)
  maxCode: 500_000,     // 게임 한 개의 최대 글자 수
  gamesPerDay: 10,      // 한 사람이 24시간 동안 올리는 게임
  gamesPerNet: 30,      // 같은 인터넷 주소에서 24시간 동안 올리는 게임
  reportsToHide: 3,     // 서로 다른 인터넷 주소에서 신고가 이만큼 쌓이면 자동으로 숨김
  firstPlayers: 100     // 새 게임이 '다음 게임'에 먼저 나오도록 보장하는 사람 수
};
