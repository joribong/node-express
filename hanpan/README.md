# 한판 (AI 게임 플랫폼, 임시 이름)

누구나 AI로 만든 작은 웹 게임을 올리고, 설치 없이 하고, 점수로 친구에게 도전하는 사이트입니다.

    npm install
    npm run dev      # http://localhost:4100 , 데이터베이스 설치 없이 .data 폴더에 저장
    npm test
    npm run trial    # 서버 없이 한 파일로 도는 체험판 dist/trial.html

운영자 화면은 `/admin.html` 입니다(개발용 열쇠: `local-admin-key`, 배포 후에는 `ADMIN_KEY` 값).

## 올라온 게임을 가두는 방법

- iframe `sandbox`에 `allow-same-origin`이 없습니다. 게임은 이 사이트의 쿠키, 화면, 저장소에 닿지 못합니다.
- `/raw/:id` 응답의 CSP가 바깥 서버로 나가는 연결을 막습니다. 코드 도서관(cdnjs, jsdelivr, unpkg)과 구글 글꼴만 불러올 수 있습니다.
- 게임 주소만 따로 열면 사이트의 게임 화면으로 돌려보냅니다.
- 새 게임은 링크로는 바로 되고, 목록에는 운영자가 확인한 뒤 나옵니다. 서로 다른 네트워크에서 신고 3건이면 자동으로 숨깁니다.

## 게임이 점수를 알리는 방법

한 판이 끝날 때 `window.HANPAN?.score(숫자)`를 한 번 부릅니다. 높을수록 좋은 점수입니다.
점수는 브라우저가 보내므로 꾸며 낼 수 있습니다. 상금이나 보상을 걸면 안 됩니다.

## 배포

저장소 맨 위의 `render.yaml`을 씁니다. `DATABASE_URL`은 다른 서비스의 Neon 주소를 넣어도 됩니다. 같은 서버 안에 `hanpan` 데이터베이스를 따로 만들어 그 안만 씁니다.
