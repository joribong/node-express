# 합격회로

전기기능사 필기를 연습하는 웹 서비스입니다. 숫자가 매번 바뀌는 계산문제와 직접 눌러 보는 시퀀스 회로 시뮬레이터가 있습니다.

## 실행

```
npm install
npm run dev     # 파일을 고치면 자동으로 다시 켜집니다. http://localhost:3000
npm test        # 정답 검산, 회로 동작, 페이지 확인
```

## 구조

| 파일 | 하는 일 |
|---|---|
| `public/js/question-bank.js` | 문제 엔진. 단원, 계산문제, 모의고사 구성이 여기 있습니다 |
| `public/js/concepts.js` | 개념문제 모음. 출제기준 번호와 근거 조항이 함께 있습니다 |
| `public/js/app.js` | 오늘의 5문제, 단원 연습, 모의고사, 오답노트 화면 |
| `public/js/sim-core.js` | 회로 계산(PLC 스캔 방식) |
| `public/js/sim.js` | 회로 그림과 조작판 |
| `routes/index.js` | 페이지 주소, sitemap, robots |
| `routes/api.js` | 기능 사용 횟수 집계 |

## 문제 추가하기

- **개념문제**: `public/js/concepts.js`의 `CONCEPTS`에 하나를 더합니다. 보기의 첫 번째가 정답이고, 화면에서는 순서가 섞입니다.
- **계산문제**: `GENERATORS`에 하나를 더하고, `test/question-bank.test.js`의 `VERIFY`에 다른 방법의 검산식을 꼭 함께 넣습니다. 검산식이 없으면 테스트가 실패합니다.
- 규정(KEC)을 묻는 문제에는 근거 조항을 적고, 넣기 전에 최신 원문을 확인합니다. `npm run rules`를 실행하면 조항 순서로 모아 보여 줍니다.
- **모의고사 구성**: `question-bank.js`의 `EXAMS`에 과목별 [계산문제 수, 개념문제 수]가 있습니다.

## 배포

Render에서는 New > Blueprint에서 이 저장소와 브랜치를 고르고, **Blueprint Path**에 `render.hapgyeok.yaml`을 적습니다. 그냥 두면 `render.yaml`(세계 배심원용)을 읽으니 꼭 바꿔 주세요. 파일이 바뀌어도 저절로 배포되지 않으며, Render 화면에서 Manual Deploy를 눌러야 올라갑니다.

다른 곳에 올릴 때는 Node 22 이상이면 됩니다.

| 환경변수 | 언제 넣나 |
|---|---|
| `NODE_ENV=production` | 항상. 오류 화면에 서버 내부 정보가 보이지 않게 합니다 |
| `SITE_URL=https://내도메인` | 도메인을 연결한 뒤. 검색엔진에 알릴 주소입니다 |
| `CONTACT_EMAIL=공개할 메일` | 메일로 문의를 받을 때. 넣으면 누구나 볼 수 있습니다. 비워 두면 오류 신고 단추만 나옵니다 |
| `ADSENSE_CLIENT=ca-pub-숫자` | 애드센스 승인을 받은 뒤. 넣기 전에는 광고 코드가 나가지 않습니다 |

## 숫자 보기

서버 로그에 `EVENT`(기능 사용, 방문)와 `REPORT`(문제 오류 신고)가 한 줄씩 남습니다. 누가 썼는지는 저장하지 않습니다. 로그는 시간이 지나면 지워지므로, 필요한 기간을 복사해 파일로 저장한 뒤 셉니다.

```
npm run events -- 로그파일.txt
```

`visit_new`는 처음 온 브라우저, `visit_return_week`는 처음 온 뒤 7일 안에 다시 온 브라우저, `visit_return_later`는 그 뒤에 다시 온 브라우저입니다. 브라우저마다 하루에 한 번만 셉니다.

`npm run build:static`은 서버 없이 열리는 체험판을 `dist/`에 만듭니다.
