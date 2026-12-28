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
  // 검색 엔진에 '내 사이트'라고 증명하는 글자. 화면에 그대로 나오는 값이라 비밀이 아닙니다.
  verify: { 'google-site-verification': env.GOOGLE_VERIFY || '', 'naver-site-verification': env.NAVER_VERIFY || '' },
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
  setsPerDay: num('SETS_PER_DAY', 5),       // 한 사람이 24시간 동안 AI 없이 직접 만들어 올리는 묶음
  setsWaiting: num('SETS_WAITING', 200),    // 운영자 확인을 기다리는 묶음이 이만큼 쌓이면 새로 받지 않음
  // AI 질문 만들기. 열쇠가 비어 있으면 기능 전체가 꺼집니다. 글이 아쉬우면 MAKER_MODEL만 바꿉니다(claude-sonnet-5-6, claude-opus-5-6).
  maker: {
    key: env.ANTHROPIC_API_KEY || '', model: env.MAKER_MODEL || 'claude-haiku-5-5',
    free: num('MAKER_FREE_PER_DAY', 5),       // 한 사람이 24시간 동안 무료로 만드는 횟수
    perNetwork: num('MAKER_PER_NETWORK', 15), // 같은 인터넷 주소에서 24시간 동안 무료로 만드는 횟수
    perSite: num('MAKER_PER_SITE', 300),      // 사이트 전체에서 24시간 동안 무료로 만드는 횟수
    budget: num('MAKER_BUDGET_USD', 10),      // 무료로 만드는 데 한 달에 쓸 수 있는 달러. 다 쓰면 다음 달까지 멈춤
    // 추가 횟수 상품. price는 센트이며 Polar에 만든 상품 가격과 같아야 합니다. 상품을 넣기 전에는 팔지 않습니다.
    pack: { makes: 30, price: 300, product: env.POLAR_PRODUCT_MORE || '' }
  },
  // 모임용 실시간 방. 무료 인원을 넘기려면 한 번 결제하는 이용권이 필요합니다. price는 센트이며 Polar에 만든 상품 가격과 같아야 합니다.
  room: {
    free: num('ROOM_FREE_PEOPLE', 10), hours: 24, questions: 10, perDay: 20, // 무료 인원, 방이 열려 있는 시간, 한 판의 질문 수, 한 사람이 하루에 여는 방
    days: 90, // 산 이용권을 쓰기 시작해야 하는 기한
    pass: { people: 100, price: 1200, product: env.POLAR_PRODUCT_ROOM || '' }
  },
  polar: {
    sandbox: env.POLAR_ENV === 'sandbox', // 시험 결제: 가짜 카드로 연습합니다. 투표자가 모자라도 주문이 열립니다.
    token: env.POLAR_TOKEN || '', webhookSecret: env.POLAR_WEBHOOK_SECRET || '',
    api: env.POLAR_API_URL || (env.POLAR_ENV === 'sandbox' ? 'https://sandbox-api.polar.sh' : 'https://api.polar.sh')
  }
};
