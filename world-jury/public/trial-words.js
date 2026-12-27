/* 내 성격 재판: 장면, 유형, 채점, 언어별 글. 답은 방문자의 브라우저에서만 셉니다. */
(function (root) {
  'use strict';
  const AXES = ['GP', 'TS', 'HR'];
  // 장면마다 [A, B] = [기준, 사진]. 네 장면은 두 기준에 함께 세어, 기준마다 표가 셋씩 모입니다. 셋이라 비기는 일이 없습니다.
  const SCENES = [[['GH', 'plane2'], ['PR', 'bed1']], [['SP', 'two1'], ['TG', 'many2']], [['H', 'tent2'], ['R', 'hotel1']], [['PT', 'map1'], ['GS', 'street1']], [['TR', 'nm1'], ['SH', 'solo1']]];
  const TYPES = { GTH: 'jj5', GTR: 'piz2', GSH: 'pine3', GSR: 'esp2', PTH: 'cdl1', PTR: 'gim3', PSH: 'tea1', PSR: 'dum2' };
  const PHOTOS = {
    jj5: ['Bundo Kim', 'https://unsplash.com/photos/C45husBkfIc'],
    piz2: ['Fernando Andrade', 'https://unsplash.com/photos/_P76trHTWDE'],
    esp2: ['Matt Hoffman', 'https://unsplash.com/photos/IE-gdqEg45M'],
    dum2: ['Huyen Bui', 'https://unsplash.com/photos/vM9R9uu_BKY'],
    tea1: ['Aniketh Kanukurthi', 'https://unsplash.com/photos/Qaor6nxikUM'],
    bed1: ['Ben Wicks', 'https://unsplash.com/photos/nvD3ZOCNuyg'],
    cdl1: ['Aneta Pawlik', 'https://unsplash.com/photos/d8s13D29QiE'],
    gim3: ['Devi Puspita Amartha Yahya', 'https://unsplash.com/photos/okKlea3lXcg'],
    nm1: ['Ho Yuen LO', 'https://unsplash.com/photos/zu_-vaLNzCI'],
    street1: ['Ahmet Yüksek', 'https://unsplash.com/photos/409KH8nYPmA'],
    plane2: ['Johny Goerend', 'https://unsplash.com/photos/KB9r_hTzyeQ'],
    hotel1: ['Vojtech Bruzek', 'https://unsplash.com/photos/Yrxr3bsPdS0'],
    tent2: ['Dave Hoefler', 'https://unsplash.com/photos/a3e7yEtQxJs'],
    two1: ['Pranav Gavali', 'https://unsplash.com/photos/7kQeMUHj2Nw'],
    many2: ['Jametlene Reskp', 'https://unsplash.com/photos/fliwkBbS7oM'],
    solo1: ['Joel & Jasmin Førestbird', 'https://unsplash.com/photos/znoL1m6MD_k'],
    map1: ['Andrew Stutesman', 'https://unsplash.com/photos/l68Z6eF2peA'],
    pine3: ['Parker Hilton', 'https://unsplash.com/photos/sb-liaMN3BQ']
  };
  const votes = a => AXES.map(x => a.reduce((n, k, i) => n + SCENES[i][k][0].includes(x[0]), 0));
  const typeOf = a => votes(a).map((n, i) => AXES[i][n > 1 ? 0 : 1]).join('');
  // 유형의 글자마다 그쪽을 고른 장면을 하나씩, 겹치지 않게 고릅니다.
  const proof = a => { const used = []; for (const x of typeOf(a)) { const i = a.findIndex((k, i) => !used.includes(i) && SCENES[i][k][0].includes(x)); if (i >= 0) used.push(i); } return used; };
  // 친구 링크: 주소의 # 뒤에 고른 답 다섯 개만 0과 1로 적습니다. # 뒤는 서버로 보내지지 않습니다.
  // 30명이 모이기 전에는 한두 명에 비율이 크게 흔들려 보여 주지 않습니다. 비율은 언제나 실제로 판결받은 사람 수입니다.
  const ENOUGH = 30;
  const share = (by, k) => { const n = Object.values(by).reduce((s, x) => s + x, 0); return { n, p: n < ENOUGH ? null : Math.round(by[k] / n * 100) }; };
  const pack = a => a.join(''), unpack = s => (new RegExp('^#v=[01]{' + SCENES.length + '}$').test(s) ? [...s.slice(3)].map(Number) : null);

  // scenes: [질문, [고르는 말, 고른 뒤 한마디, 증거로 읽을 말], [같은 것]]
  // types: [이름, 죄목, 설명, 벌]
  // pairs: [둘 다 앞쪽, 둘 다 뒤쪽, 내가 앞쪽이고 친구가 뒤쪽, 그 반대]
  const WORDS = {
    ko: {
      name: '내 성격 재판', lead: '친구와 여행을 갔다. 그리고 내 성격을 다섯 번 들켰다.', called: '친구가 먼저 판결을 받았다. 너도 고르면 둘을 비교해 준다.', about: '사진 다섯 번 고르면 판결이 나옵니다. 가입은 없습니다.',
      start: '재판 시작', all: '나올 수 있는 여덟 유형 보기', fun: '재미로 보는 테스트이며 심리 검사가 아닙니다. 고른 답은 저장하지 않고, 유형별 인원만 셉니다.', hint: '마음 가는 쪽 사진을 누르세요.', prev: '이전', next: '다음 장면', hear: '판결 듣기',
      guilty: '유죄', you: '판결. 당신은', crime: '죄목: {x}', proof: '제출된 증거', count: '표결 결과', world: '세계에서 내 유형은', worldP: '세계 {p}%', worldN: '지금까지 판결받은 {n}명 기준입니다.', homeP: '{c}에서는 {p}%입니다.', wait: '지금까지 {n}명이 판결을 받았습니다. {m}명이 되면 세계 비율이 열립니다.', pen: '벌', versus: '친구와 비교하기', send: '친구도 재판에 세우기', copied: '주소를 복사했습니다', card: '공유 카드 보기', save: '카드 저장', give: '카드 보내기', shut: '닫기', again: '항소하기 (다시 하기)',
      invite: '나는 판결 나왔다. 너는 무슨 죄야?', dare: '너는 무슨 죄야?', short: '재미로 보는 테스트', back: '내 판결 보기', home: '처음으로', types: '여덟 유형', how: '선택 다섯 개를 세 기준으로 셉니다. 기준마다 표가 셋씩 모여 언제나 한쪽으로 정해집니다.', photos: '사진(잘라 씀): ', vote: '세계 배심원에서 투표하기',
      me: '나', pal: '친구', hit: '다섯 장면 중 {n}번 같은 쪽을 골랐습니다.', split: '둘이 갈린 장면', bond: ['두 사람은 서로의 변호사', '두 사람은 환상의 콤비', '두 사람은 단짝', '두 사람은 공범'],
      axes: [['지르기', '살피기'], ['함께', '혼자'], ['낭만', '실속']],
      scenes: [
        ['새벽 2시, 싼 비행기표가 떴다.', ['지금 산다', '친구에게는 산 다음에 말했다.', '새벽 2시에 비행기표를 샀다'], ['일단 잔다', '아침에도 있었다. 푹 자고 샀다.', '비행기표를 두고 푹 잤다']],
        ['공항에서 친구가 묻는다. “내 친구들도 와도 돼?”', ['둘이 가자', '택시 뒷자리가 아주 넓었다.', '둘만의 여행을 지켰다'], ['다 데려와', '단체 사진에 모르는 얼굴이 셋 있다.', '모르는 사람까지 다 데려갔다']],
        ['숙소가 딱 두 곳 남았다.', ['노을 보이는 텐트', '노을은 최고였다. 모기도 최고로 많았다.', '모기를 감수하고 노을을 골랐다'], ['조식 주는 호텔', '조식을 두 접시 먹었다. 본전이다.', '풍경 대신 조식을 골랐다']],
        ['골목에서 길을 잃었다.', ['지도 들고 물어본다', '세 명에게 물었다. 셋 다 방향이 달랐다.', '길을 잃자 사람들에게 물었다'], ['말없이 그냥 걷는다', '또 잃었다. 대신 빵집을 찾았다.', '길을 잃고도 그냥 걸었다']],
        ['마지막 저녁, 친구가 먼저 잠들었다. 나는?', ['북적이는 야시장', '과일 가게 사장님과 친구가 됐다.', '혼자 나가 사람 많은 야시장에 갔다'], ['아무도 없는 산길', '한마디도 안 했다. 완벽했다.', '아무도 없는 산길을 걸었다']]
      ],
      types_: {
        GTH: ['모험형 짬뽕파', '조용할 뻔한 저녁을 축제로 만든 죄', '뭐가 들어올지 아무도 모르는데 끓이면 맛있습니다. 계획은 없어도 사람은 있고, 사람이 있으면 어떻게든 됩니다. 당신과 다녀온 여행은 다들 10년 뒤에도 이야기합니다.', '이번 주말, 약속을 하나도 안 잡고 버티기'],
        GTR: ['돌격형 피자파', '다들 고민할 때 이미 주문한 죄', '“뭐 먹지?”가 나오는 순간 결정은 끝나 있습니다. 시키는 것도 빠르고 똑같이 나누는 것도 빠릅니다. 말만 하던 모임이 진짜 열리는 건 대체로 당신 덕분입니다.', '다음 메뉴는 남이 고를 때까지 기다리기'],
        GSH: ['마이웨이형 파인애플파', '취향을 지키고도 미안해하지 않은 죄', '남들이 “그건 좀…” 할 때 이미 한 입 먹었습니다. 설득할 생각은 없습니다. 좋으니까 좋은 겁니다. 그런데 얼마 뒤에 보면 옆 사람도 먹고 있습니다.', '좋아하는 것 하나를 친구에게 끝까지 설명하기'],
        GSR: ['직진형 에스프레소파', '할 일만 딱 하고 조용히 집에 간 죄', '짧고 진합니다. 결정은 한 번, 말은 한 줄, 퇴장은 소리 없이. 무심해 보여도 급한 일이 생기면 다들 당신 번호부터 찾습니다.', '답장에 ‘ㅇㅇ’ 대신 세 글자 넘게 쓰기'],
        PTH: ['감동형 케이크파', '생일인 사람보다 먼저 울컥한 죄', '지나가며 한 말을 기억해 뒀다가 딱 그날 꺼냅니다. 촛불 개수도 틀리지 않습니다. 당신이 옆에 있으면 평범한 화요일도 기념일이 됩니다.', '하루 동안 챙기지 말고 챙김만 받기'],
        PTR: ['준비형 김밥파', '친구 여권까지 대신 챙긴 죄', '겉은 단정한데 속에는 없는 게 없습니다. 휴지, 충전기, 비 올 때 갈 곳까지. 당신과 다니면 아무도 굶지 않고 아무도 젖지 않습니다.', '하루만 아무 계획 없이 나가 보기'],
        PSH: ['여운형 홍차파', '창밖을 보다가 답장을 잊은 죄', '천천히 우러납니다. 처음엔 조용한데 갈수록 향이 진해집니다. 말수는 적어도 그날 하늘이 무슨 색이었는지는 당신만 기억합니다.', '머릿속 감상 하나를 소리 내어 말하기'],
        PSR: ['내공형 만두파', '다 알면서 끝까지 모르는 척한 죄', '겉만 봐서는 모릅니다. 속이 꽉 찼습니다. 떠벌리지 않을 뿐, 나중에 보면 당신 말이 맞았습니다. 진짜 맛집은 간판이 작은 법입니다.', '이번 주에 딱 한 번 대놓고 자랑하기']
      },
      pairs: [
        ['둘 다 지릅니다. 말려 줄 사람을 한 명 구하세요.', '둘 다 살핍니다. 짐은 완벽한데 출발이 늦습니다.', '내가 표를 사고, 친구가 여권을 챙깁니다.', '친구가 표를 사고, 내가 여권을 챙깁니다.'],
        ['둘 다 사람을 부릅니다. 방이 모자랍니다.', '둘 다 혼자가 편합니다. 같이 있어도 각자 쉽니다.', '내가 사람을 모으고, 친구가 조용한 자리를 찾아 둡니다.', '친구가 사람을 모으고, 내가 조용한 자리를 찾아 둡니다.'],
        ['둘 다 낭만을 고릅니다. 지갑은 누가 보나요?', '둘 다 실속을 고릅니다. 어디 가도 남는 장사입니다.', '내가 사진을 남기고, 친구가 영수증을 남깁니다.', '친구가 사진을 남기고, 내가 영수증을 남깁니다.']
      ]
    },
    en: {
      name: 'Personality on Trial', lead: 'You took a trip with a friend. It gave you away five times.', called: 'Your friend already has a verdict. Pick yours and see the two of you side by side.', about: 'Pick five photos, get your verdict. No sign-up.',
      start: 'Start the trial', all: 'See all eight types', fun: 'Just for fun, not a psychological test. Your picks are not stored, only how many people got each type.', hint: 'Tap the photo you lean toward.', prev: 'Back', next: 'Next scene', hear: 'Hear the verdict',
      guilty: 'Guilty', you: 'The verdict: you are', crime: 'Guilty of {x}', proof: 'The evidence', count: 'How the votes fell', world: 'Your type around the world', worldP: '{p}% worldwide', worldN: 'Out of {n} people tried so far.', homeP: 'In {c}: {p}%.', wait: '{n} tried so far. World shares open at {m}.', pen: 'Your sentence', versus: 'Compare with your friend', send: 'Put a friend on trial', copied: 'Link copied', card: 'See your card', save: 'Save card', give: 'Send card', shut: 'Close', again: 'Appeal (try again)',
      invite: 'My verdict is in. What are you guilty of?', dare: 'What are you guilty of?', short: 'Just for fun', back: 'See my verdict', home: 'Start over', types: 'All eight types', how: 'Your five picks count toward three questions about you. Each gets three votes, so there is never a tie.', photos: 'Photos (cropped): ', vote: 'Vote on World Jury',
      me: 'You', pal: 'Your friend', hit: 'You made the same pick in {n} of 5 scenes.', split: 'Where you parted ways', bond: ['You are each other’s lawyer', 'You are an odd but perfect pair', 'You are best friends', 'You are partners in crime'],
      axes: [['Leap', 'Look'], ['Together', 'Solo'], ['Dreamy', 'Handy']],
      scenes: [
        ['2 a.m. A cheap flight pops up.', ['Buy it now', 'You told your friend after paying.', 'Bought a flight at 2 a.m.'], ['Sleep on it', 'Still there in the morning. You bought it well rested.', 'Slept soundly on a flight deal']],
        ['At the airport, your friend asks: “Can my friends come too?”', ['Just us two', 'So much room in the back of the taxi.', 'Kept it a trip for two'], ['Bring them all', 'There are three strangers in the group photo.', 'Brought total strangers along']],
        ['Only two places left to stay.', ['Tent with a sunset', 'Best sunset ever. Most mosquitoes ever.', 'Took the mosquitoes for the sunset'], ['Hotel with breakfast', 'Two plates of breakfast. Money well spent.', 'Chose breakfast over the view']],
        ['You are lost in the back streets.', ['Hold up a map and ask', 'You asked three people. They pointed three ways.', 'Got lost and asked everyone'], ['Just keep walking', 'Lost again. But you found a bakery.', 'Got lost and kept walking']],
        ['Last evening. Your friend is already asleep. You?', ['The packed night market', 'You and the fruit seller are friends now.', 'Went out alone to find a crowd'], ['The empty mountain trail', 'Not one word spoken. Perfect.', 'Walked a trail with nobody on it']]
      ],
      types_: {
        GTH: ['Wild-Card Noodle Soup', 'turning a quiet night into a festival', 'Nobody knows what is going in the pot, yet it always tastes good. You have no plan, but you have people, and people make it work. Friends still tell stories about trips with you ten years later.', 'Get through one weekend with no plans at all'],
        GTR: ['Charge-Ahead Pizza', 'ordering while everyone was still deciding', 'By the time someone says “So, what do we eat?”, you have settled it. Quick to order, quick to share it out evenly. When a “we should meet up” actually happens, it is usually because of you.', 'Let someone else pick the next meal, and wait'],
        GSH: ['My-Way Pineapple', 'having a taste and not being sorry', 'While others said “Hmm, not sure about that”, you were already on your second bite. You are not out to convince anyone. You like what you like. A little later, the person next to you is eating it too.', 'Explain one thing you love to a friend, all the way through'],
        GSR: ['Straight-Shot Espresso', 'doing the job and quietly going home', 'Short and strong. One decision, one sentence, one silent exit. You may seem cool, but in an emergency yours is the first number people look for.', 'Answer one text with more than “ok”'],
        PTH: ['Soft-Hearted Birthday Cake', 'tearing up before the birthday person did', 'You remember what people say in passing and bring it out on exactly the right day. You never get the number of candles wrong. Next to you, a plain Tuesday feels like an occasion.', 'Spend one day being looked after, not looking after'],
        PTR: ['All-Packed Rice Roll', 'carrying a friend’s passport as well as your own', 'Neat on the outside, and everything you could need on the inside: tissues, a charger, somewhere to go if it rains. Nobody goes hungry or gets wet around you.', 'Go out for one day without any plan'],
        PSH: ['Slow-Brew Black Tea', 'gazing out of the window and forgetting to reply', 'You take your time. Quiet at first, then richer the longer people know you. You do not say much, but you are the only one who remembers what colour the sky was that day.', 'Say one of the thoughts in your head out loud'],
        PSR: ['Quiet-Master Dumpling', 'knowing all along and saying nothing', 'Nobody can tell from the outside, but you are full of good things. You do not make a show of it. Later it turns out you were right. The best places have the smallest signs.', 'Brag openly, exactly once this week']
      },
      pairs: [
        ['You both leap. Find someone to hold you back.', 'You both look first. Perfect packing, late departure.', 'You buy the tickets, your friend brings the passports.', 'Your friend buys the tickets, you bring the passports.'],
        ['You both invite everyone. You will need more rooms.', 'You both like being alone. Even together, you rest apart.', 'You gather the crowd, your friend finds the quiet corner.', 'Your friend gathers the crowd, you find the quiet corner.'],
        ['You both go for the dream. Who is watching the wallet?', 'You both go for good value. You always come out ahead.', 'You keep the photos, your friend keeps the receipts.', 'Your friend keeps the photos, you keep the receipts.']
      ]
    }
  };
  root.TRIAL = { AXES, SCENES, TYPES, PHOTOS, WORDS, votes, typeOf, proof, share, ENOUGH, pack, unpack };
})(typeof module === 'object' && module.exports ? module.exports : self);
