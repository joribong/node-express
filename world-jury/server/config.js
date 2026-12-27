// 설정은 모두 환경변수에서 읽습니다. 비밀 값은 코드에 적지 않습니다.
const crypto = require('crypto');
const env = process.env;
const production = env.NODE_ENV === 'production';

if (production) {
  const missing = ['DATABASE_URL', 'SECRET', 'ADMIN_KEY'].filter(k => !env[k]);
  if (missing.length) throw new Error('환경변수가 없습니다: ' + missing.join(', '));
  if (env.SECRET.length < 32 || env.ADMIN_KEY.length < 16) throw new Error('SECRET은 32자, ADMIN_KEY는 16자 이상이어야 합니다.');
}
const num = (k, d) => (env[k] && Number.isFinite(+env[k]) ? +env[k] : d);

module.exports = {
  production,
  port: num('PORT', 4000),
  databaseUrl: env.DATABASE_URL || '',
  siteUrl: (env.SITE_URL || env.RENDER_EXTERNAL_URL || 'http://localhost:' + num('PORT', 4000)).replace(/\/+$/, ''),
  secret: env.SECRET || crypto.randomBytes(32).toString('hex'),
  adminKey: env.ADMIN_KEY || (production ? '' : 'local-admin-key'),
  // 약관에 적힐 운영자 정보. 넣은 것만 화면에 나옵니다.
  operator: env.OPERATOR_NAME || '', contact: env.CONTACT_EMAIL || '', business: env.BUSINESS_INFO || '',
  // 호스팅 서비스의 앞단이 방문자 IP를 넣어 주는 머리글 이름(예: cf-connecting-ip). 비우면 접속한 주소를 그대로 씁니다.
  ipHeader: (env.CLIENT_IP_HEADER || '').toLowerCase(),

  votesPerTicket: 10,       // 몇 번 투표하면 질문권 한 장
  freeTarget: num('FREE_TARGET', 30),  // 무료 질문이 받는 표
  minLookMs: num('MIN_LOOK_MS', 700),  // 이보다 빨리 고르면 받지 않음
  perNetwork: num('PER_NETWORK', 5),   // 같은 인터넷 주소에서 한 질문에 세는 최대 표
  reportsToHide: 3,         // 신고가 이만큼 쌓이면 자동으로 숨김
  deliverDays: 7,           // 유료 질문을 이 안에 못 채우면 전액 환불
  reviewDays: 3,            // 결제한 사진을 운영자가 이 안에 확인하지 않으면 전액 환불
  keepDays: 90,             // 끝난 질문의 사진 보관 기간

  // 상품. price는 센트(900 = 9달러)이며 Polar에 만든 상품 가격과 같아야 합니다.
  plans: {
    quick: { votes: 50, price: 900, countries: false, product: env.POLAR_PRODUCT_QUICK || '' },
    deep: { votes: 200, price: 2900, countries: true, product: env.POLAR_PRODUCT_DEEP || '' }
  },
  polar: {
    sandbox: env.POLAR_ENV === 'sandbox', // 시험 결제: 가짜 카드로 연습합니다. 투표자가 모자라도 주문이 열립니다.
    token: env.POLAR_TOKEN || '', webhookSecret: env.POLAR_WEBHOOK_SECRET || '',
    api: env.POLAR_API_URL || (env.POLAR_ENV === 'sandbox' ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh')
  }
};
