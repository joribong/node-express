# 세계 배심원 (World Jury)

사진 두 장 가운데 하나를 전 세계 사람이 골라 주는 서비스입니다. 투표와 질문은 무료이고, 상품 사진이나 로고를 물어보는 사업자에게 돈을 받습니다.

| 상품 | 가격 | 내용 |
|---|---|---|
| 빠른 확인 | 9달러 | 실제 사람 50표, 비율과 고른 이유 |
| 자세한 조사 | 29달러 | 실제 사람 200표, 나라별 결과, 투표받을 나라 고르기 |
| 모임 이용권 | 12달러 | 실시간 방(`/room`) 하나에 100명까지, 24시간. 무료는 10명까지 |

모임 이용권은 사는 사람이 참가자를 데려오므로 방문자가 적어도 팔 수 있습니다. 상품 ID를 넣기 전에는 무료 방만 열리고 가격도 보이지 않습니다.

- 표는 모두 실제 방문자의 표입니다. 가짜 표를 넣는 기능은 없습니다.
- 최근 7일 동안 5번 이상 투표한 사람이 100명을 넘으면 9달러, 400명을 넘으면 29달러 상품이 저절로 열립니다. 못 지킬 약속을 팔지 않기 위해서입니다.
- 사진 확인 뒤 7일 안에 표를 못 채우거나, 사진을 거절하거나, 3일 안에 확인하지 않으면 자동으로 전액 환불합니다.

## 내 컴퓨터에서 켜기

```bash
cd world-jury
npm install
npm start        # http://localhost:4000 , 운영 화면은 /admin (열쇠: local-admin-key)
npm test
```

데이터베이스를 설치하지 않아도 됩니다. `.data` 폴더에 저장됩니다.

## 인터넷에 올리기

### 1. 데이터베이스 (Neon)
[neon.com](https://neon.com)에서 프로젝트를 만들고(지역은 싱가포르) **Connection string**을 복사합니다. 이것이 `DATABASE_URL`입니다.

### 2. 서버 (Render)
[render.com](https://render.com)에서 **New > Blueprint**를 누르고 이 저장소와 브랜치를 고릅니다. `render.yaml`을 읽어 설정하고, 필요한 값을 화면에서 물어봅니다. Polar 값은 비워 두어도 되며, 그동안은 결제만 꺼져 있습니다.

켜진 뒤 `주소/admin`을 엽니다. 열쇠는 Render의 Environment에 있는 `ADMIN_KEY`입니다. **서버가 본 내 접속 주소**가 내 실제 IP와 같은지 꼭 확인하세요. 다르면 중복 표를 제대로 막지 못합니다.

무료 서버는 15분 동안 방문이 없으면 잠들고, 다음 방문자는 켜질 때까지 기다려야 합니다. 광고를 시작하기 전에 유료 서버로 바꾸세요. 아무도 쓰지 않을 때는 정리 작업을 한 시간에 한 번만 해서, 서버를 늘 켜 두어도 무료 Neon의 사용 시간을 아낍니다.

### 방문자가 어디에서 오는지 보기
글을 올릴 때 주소 끝에 온 곳을 적습니다. 예: `주소/trial?l=en&from=reddit`. 쓸 수 있는 이름은 `server/store.js`의 `SOURCES`에 있습니다. `/admin`의 **어디에서 왔나** 표에 들어온 횟수, 투표한 사람, 5표 이상, 다른 날 또 투표한 사람이 나뉘어 나옵니다. 방문 수는 날짜별 숫자만 남기고 쿠키를 쓰지 않습니다.

### 오늘의 질문
`server/daily.js`의 `LIST` 순서대로 날마다 하나씩, 전 세계에 같은 질문이 먼저 나옵니다. 날짜는 UTC라 한국에서는 아침 9시에 바뀝니다. 목록은 30개라서 30일이 지나면 처음부터 다시 돕니다. 매일 온 사람은 이미 답한 질문이므로, 그 전에 새 질문을 넣어야 합니다. 특별한 날은 `SPECIAL`에 적습니다.

### 검색에 등록하기
`주소/sitemap.xml`에 모든 언어의 주소가 있습니다. [Google Search Console](https://search.google.com/search-console)과 네이버 서치어드바이저가 주는 확인용 글자(content 값)를 Render의 `GOOGLE_VERIFY`, `NAVER_VERIFY`에 넣으면 내 사이트로 확인되고, 그다음 사이트맵 주소를 등록합니다.

### 3. 결제 (Polar)
먼저 연습용([sandbox.polar.sh](https://sandbox.polar.sh))에서 해 보고, 잘되면 실제 [polar.sh](https://polar.sh)에서 똑같이 합니다.

1. 한 번 결제하는 상품을 9달러와 29달러로 하나씩 만들고, 상품 ID를 `POLAR_PRODUCT_QUICK`과 `POLAR_PRODUCT_DEEP`에 넣습니다. 가격을 바꾸려면 `server/config.js`의 `plans`도 같이 바꿔야 합니다.
2. `checkouts:write`, `refunds:write` 권한으로 토큰을 만들어 `POLAR_TOKEN`에 넣습니다.
3. 웹훅 주소를 `주소/webhooks/polar`로 등록하고 `order.paid`, `order.refunded`를 고릅니다. 비밀 값은 `POLAR_WEBHOOK_SECRET`에 넣습니다.
4. 모임 이용권을 팔려면 12달러짜리 상품을 만들고 상품 ID를 `POLAR_PRODUCT_ROOM`에 넣습니다. 가격과 인원은 `server/config.js`의 `room`에 있습니다.
5. 실제로 받을 때 `POLAR_ENV`를 `production`으로 바꿉니다.

### 4. AI 질문 만들기 (Anthropic)
열쇠를 넣기 전에는 꺼져 있고 화면에도 나오지 않습니다.

1. [platform.claude.com](https://platform.claude.com)에 가입하고 Billing에서 5달러를 충전합니다. 자동 충전(auto-reload)은 끕니다. 그러면 넣어 둔 돈보다 많이 나갈 수 없습니다.
2. API key를 만들어 Render의 Environment에 `ANTHROPIC_API_KEY`로 넣습니다. 저장하면 서버가 다시 켜지면서 기능이 켜집니다. 값을 지우면 꺼집니다.
3. 추가 횟수를 팔려면 Polar에 3달러짜리 상품을 만들고 상품 ID를 `POLAR_PRODUCT_MORE`에 넣습니다. 가격과 횟수는 `server/config.js`의 `maker.pack`에 있습니다.

| 설정 | 기본값 | 뜻 |
|---|---|---|
| `MAKER_MODEL` | `claude-haiku-5-5` | 글을 쓰는 AI. 아쉬우면 `claude-sonnet-5-6`, `claude-opus-5-6` |
| `MAKER_FREE_PER_DAY` | 5 | 한 사람이 24시간 동안 무료로 만드는 횟수 |
| `MAKER_PER_NETWORK` | 15 | 같은 인터넷 주소에서 24시간 동안 무료로 만드는 횟수 |
| `MAKER_PER_SITE` | 300 | 사이트 전체에서 24시간 동안 무료로 만드는 횟수 |
| `MAKER_BUDGET_USD` | 10 | 무료로 만드는 데 한 달에 쓸 수 있는 달러. 다 쓰면 다음 달까지 멈춤 |

이번 달에 쓴 비용은 `/admin`에서 봅니다. 산 횟수로 만든 비용은 한도에 넣지 않습니다.

토큰과 비밀 값은 Render의 Environment에만 넣고, 코드나 채팅에 적지 마세요.

## 날마다 할 일
`/admin`에서 올라온 사진을 승인하거나 거절합니다. 유료 질문이 맨 위에 나옵니다. 방문자가 직접 쓴 질문 묶음과 공개 신청도 여기서 확인합니다. 승인하기 전에는 다른 사람에게 보이지 않습니다.

가장 먼저 볼 숫자는 **다음 날 다시 투표한 사람**입니다. 이 숫자가 낮으면 광고를 해도 사람이 남지 않으므로, 광고보다 질문을 더 재미있게 만드는 것이 먼저입니다.

## 공개하기 전에 직접 확인할 것
- `public/terms.html`과 `public/privacy.html`은 초안입니다. 전문가의 검토를 받지 않았습니다.
- 한국에서 돈을 받고 팔려면 사업자등록과 통신판매업 신고가 필요할 수 있습니다.
- 이용자가 올린 사진을 걸러야 하는 의무가 이 서비스에도 해당하는지 확인해야 합니다.
- Polar에 이 상품(투표 보고서)을 팔아도 되는지, 한국 계좌로 받을 수 있는지 가입할 때 확인하세요.
- 한국어를 뺀 언어의 문구는 AI가 번역했고 원어민이 확인하지 않았습니다. 약관과 개인정보 처리방침은 한국어와 영어로만 있습니다.
- '세계 배심원', 'World Jury'라는 이름의 상표를 확인하지 않았습니다.

## 파일
- `server/store.js` 투표, 질문, 주문, 환불 규칙
- `server/index.js` 주소와 보안 설정, `server/polar.js` 결제, `server/stats.js` 우연인지 판단
- `server/db.js` 데이터베이스, `server/images.js` 사진 검사와 공유용 그림, `server/config.js` 설정
- `public/app.js` 투표 화면, `public/business.js` 주문, `public/report-view.js` 보고서, `public/admin.js` 운영
- `server/maker.js` AI 질문 만들기의 규칙, 한도, 안전 검사. 화면은 `public/make.*`, 사진은 `server/maker/`와 `public/make-photos.js`
- `server/hall.js` 방문자가 공개한 묶음의 좋아요와 인기 순위(최근 7일 좋아요 순서). 화면은 `public/hall.*`, 문구는 `public/hall-words.js`(13개 언어)
- `server/room.js` 모임용 실시간 방의 규칙. 서버가 화면으로 계속 소식을 보내는 연결(Server-Sent Events)을 씁니다. 연결은 서버 한 대의 메모리에 있으므로 서버를 두 대 이상으로 늘리면 고쳐야 합니다. 화면은 `public/room.*`, 문구는 `public/room-words.js`(참가자 13개 언어, 진행자는 한국어와 영어)
- `public/card.js` 투표 뒤 공유하는 결과 카드 그림. 전체 10표부터 비율을, 우리나라와 다른 나라가 각각 10표부터 나라 비교를 보여 줍니다. 공유 링크로 온 투표 수는 `/admin`에서 봅니다.
- `public/theme.css` 색, 글꼴, 하트 모양. 모든 화면이 이 값만 씁니다. 디자인을 바꿀 때 여기부터 봅니다.
- `public/style.css` 화면 모양(마음 카드). 사진은 둥근 흰 테두리 카드이고 A, B라고 부르지 않습니다. 채운 하트는 나와 같은 마음, 빈 하트는 다른 마음이고, 묶음의 좋아요는 엄지로 나타냅니다. 노랑은 질문권과 내 자리에만 씁니다. 두 쪽을 글로 부르는 사업자 보고서에만 작은 A, B가 남아 있습니다.
- `public/map.js` 점으로 된 세계 지도. 지도 모양(`map-data.js`)은 `scripts/make-map.js`로 만들었고, 원본은 퍼블릭 도메인인 Natural Earth입니다.
- `public/trial.js`, `trial.css`, `trial-words.js` 성격 재판(`/trial`). 장면과 유형, 한국어와 영어 글은 `trial-words.js`에, 나머지 언어는 `trial-more.js`에 있고 사진은 `server/trial`에 있습니다. 새 언어를 더할 때는 `trial-more.js`와 `words.js`의 `trial`(테스트 이름)에도 넣습니다. 고른 답은 서버로 보내지 않고 유형과 나라별 인원만 `trials` 표에 셉니다. 30명부터 비율을 보여 줍니다.
- `public/words.js` 13개 언어 문구와 언어 목록, `public/art.js` 처음 만든 기본 질문 32개의 그림과 언어별 제목, `public/series.js` 이야기로 이어지는 질문 묶음과 주제. `until` 날짜가 있는 질문은 그날부터 새로 나오지 않습니다. 언어를 더할 때는 이 세 파일에 추가합니다.
- `server/photos/` 질문에 쓰는 진짜 사진, `public/photos.js` 찍은 사람과 이용 조건. `scripts/add-photos.js`로 넣습니다.
