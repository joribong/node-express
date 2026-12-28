// 화면에 나오는 모든 글. 언어를 늘리려면 여기에 묶음 하나만 더하면 됩니다. '딱지파크'는 임시 이름입니다.
(function (root) {
  const num = l => v => Number(v).toLocaleString(l, { maximumFractionDigits: 2 });
  const WORDS = {
    ko: {
      num: num('ko'), name: '딱지파크', slogan: '누구나 올리고 바로 한 판', about: 'AI로 만든 작은 게임을 올리고, 설치 없이 바로 하고, 친구에게 점수로 도전하세요.',
      make: '게임 올리기', any: '아무거나 한 판', back: '뒤로', home: '처음으로', rules: '이용 규칙', load: '여는 중…', close: '닫기', cancel: '취소',
      dailyT: '오늘의 한 판', dailyS: '전 세계가 오늘 하루 같은 게임으로 겨뤄요', go: '지금 하기',
      freshT: '첫 손님을 기다려요', freshS: n => `새 게임은 ${n}명이 해 볼 때까지 '다음 게임'에 먼저 나와요`, moreGames: '게임 더 보기', find: '게임 찾기', findNone: '그런 게임은 아직 없어요. 다른 말로 찾아보세요.', pickT: '이것부터 해 보세요', solidT: '입체로 움직이는 3D 게임', allT: '모든 게임', kinds: { '': '전체', brain: '머리 쓰기', quick: '순발력', calm: '느긋하게', funny: '웃긴 것', two: '둘이서' }, mineT: '내가 올린 게임', ours: '딱지파크 제작', withAi: n => n + '로 만든 게임', by: n => n + ' 만듦', noName: '이름 없는 제작자',
      players: n => (n ? n + '명이 했어요' : '첫 손님이 되어 보세요'), likes: n => '좋아요 ' + n,
      waiting: '확인 중', live: '공개됨', hidden: '내려감', del: '지우기', delSure: '정말 지울까요?',
      yourBest: '내 최고', rank: (r, t) => `${t}명 중 ${r}등`, todayRank: (r, t) => `오늘 ${t}명 중 ${r}등`, newBest: '내 최고 기록!', again: '한 판 더', next: '다음 게임', like: '좋아요', liked: '좋아했어요',
      send: '친구에게 도전장', sendT: '도전장 보내기', nameL: '내 이름', nameP: '친구가 알아볼 이름', sendGo: '링크 보내기', copied: '링크를 복사했어요', duelText: (t, s) => `${t} ${s}점. 넘을 수 있어?`,
      board: '순위', boardToday: '오늘의 순위', noBoard: '아직 기록이 없어요. 첫 1등이 되어 보세요.', guest: '손님', me: '나',
      duelTitle: (n, s) => `${n}의 도전: ${s}점을 넘어 봐`, duelBar: (n, s) => `${n}의 ${s}점 넘기`, friend: '친구', won: n => `${n}을 이겼어요!`, lost: (n, d) => `${n}까지 ${d}점 모자라요`, tie: n => `${n}과 비겼어요`,
      more: '더 보기', report: '신고하기', reportT: '무엇이 문제인가요?', why: { copy: '남의 게임을 베꼈어요', adult: '선정적이거나 잔인해요', hate: '혐오나 괴롭힘이 있어요', scam: '속이거나 정보를 빼내려 해요', broken: '게임이 안 돼요', other: '다른 문제예요' }, thanks: '신고를 받았어요',
      gone: '없는 게임이에요', goneS: '지워졌거나 주소가 틀렸어요.', fail: '지금은 연결이 안 돼요. 잠시 뒤 다시 해 주세요.', hintErr: '게임이 멈췄나요? 오른쪽 위에서 신고할 수 있어요.',
      mk1: 'AI에게 맡기기', mk1s: '떠오르는 게임을 적으면 AI에게 줄 주문서를 만들어 드려요.', idea: '어떤 게임인가요?', ideaP: '예: 떨어지는 붕어빵을 접시로 받는 게임', copyP: '주문서 복사', copiedP: '복사했어요. AI 채팅에 붙여 넣으세요.', noIdea: '먼저 어떤 게임인지 적어 주세요',
      mk2: '받은 코드 붙여 넣기', mk2s: 'AI가 준 글을 통째로 붙여도 코드만 골라내요. HTML 파일도 돼요.', codeL: '게임 코드', codeP: '여기에 붙여 넣기', file: '파일 고르기',
      mk3: '이름 붙이기', titleL: '게임 이름', howL: '어떻게 하나요? (한 줄)', madeL: '무엇으로 만들었나요?', made: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', other: '다른 AI', hand: '직접 만듦' }, test: '시험해 보기',
      tryT: '시험 중', okRun: '게임이 열렸어요', okScore: v => `점수 연결됨 (${v}점)`, noScore: '끝까지 해 보면 점수가 연결됐는지 알 수 있어요', err: '오류가 났어요: ', fixCopy: '고칠 말 복사', fixText: e => `방금 만든 게임에서 이런 오류가 났어. 고쳐서 전체 코드를 다시 줘: ${e}`, edit: '고치기',
      agree: '내가 만들었거나 올릴 권리가 있는 게임이고, 이용 규칙을 지켰어요', publish: '올리기', doneT: '올렸어요', doneS: '링크로는 지금 바로 할 수 있어요. 확인이 끝나면 모두에게 보여요.', playIt: '게임 열기',
      e: { title: '게임 이름을 적어 주세요', code: '게임 코드가 아닌 것 같아요. <script>가 든 HTML을 통째로 붙여 넣어 주세요.', big: '코드가 너무 커요. 50만 글자까지 올릴 수 있어요.', same: '똑같은 게임이 이미 올라와 있어요', many: '오늘 올릴 수 있는 만큼 다 올렸어요. 내일 다시 와 주세요.', busy: '조금 천천히 해 주세요', agree: '확인란에 체크해 주세요', gone: '없는 게임이에요' },
      prompt: i => `휴대폰 브라우저에서 바로 되는 작은 게임을 만들어 줘.\n\n게임: ${i}\n\n꼭 지킬 것\n- HTML 파일 하나에 CSS와 자바스크립트를 모두 넣기\n- 세로 화면에 맞추고, 손가락으로 조작하기 (컴퓨터에서는 마우스와 키보드도)\n- 그림은 코드로 그리기. 외부 이미지나 서버 연결은 쓰지 않기\n- 한 판은 1분 안팎. 처음 보는 사람도 바로 알게 하기\n- 한 판이 끝날 때마다 딱 한 번 window.HANPAN?.score(점수) 를 부르기. 점수는 숫자이고 높을수록 좋은 것으로\n- 게임 안에 다시 하기 버튼 넣기\n- 다른 게임의 이름, 캐릭터, 음악을 쓰지 않기\n\n완성된 전체 코드만 줘.`,
      rulesB: [['올릴 수 있는 게임', '직접 만들었거나 AI로 만든 게임, 또는 올릴 권리가 있는 게임이면 됩니다.'], ['올릴 수 없는 게임', '남의 게임이나 캐릭터를 베낀 것, 선정적이거나 지나치게 잔인한 것, 혐오나 괴롭힘, 도박, 비밀번호나 돈을 요구하는 것은 내립니다.'], ['확인과 신고', '새 게임은 운영자가 확인한 뒤 목록에 나옵니다. 신고가 쌓이면 확인할 때까지 자동으로 숨깁니다.'], ['격리', '올라온 게임은 갇힌 상자 안에서 돌아갑니다. 다른 서버로 정보를 보내거나 사이트의 기록을 읽을 수 없습니다. 그래도 게임 안에 개인정보를 적지 마세요.'], ['기록', '가입이 없습니다. 이 브라우저를 알아보는 쿠키 하나로 점수와 올린 게임을 기억합니다. 쿠키를 지우면 내 게임을 고칠 수 없습니다.'], ['점수', '점수는 재미를 위한 것입니다. 상금이나 보상은 없습니다.']], contact: '문의와 저작권 신고: '
    },
    en: {
      num: num('en'), name: 'Ddakji Park', slogan: 'Post a game, play a round', about: 'Post small games made with AI, play them instantly, and challenge friends to beat your score.',
      make: 'Post a game', any: 'Surprise me', back: 'Back', home: 'Home', rules: 'Rules', load: 'Loading…', close: 'Close', cancel: 'Cancel',
      dailyT: 'Today’s round', dailyS: 'The whole world plays the same game today', go: 'Play now',
      freshT: 'Waiting for first players', freshS: n => `New games come up first in “Next game” until ${n} people have played`, moreGames: 'Show more games', find: 'Find a game', findNone: 'No game like that yet. Try another word.', pickT: 'Start with these', solidT: '3D games', allT: 'All games', kinds: { '': 'All', brain: 'Brainy', quick: 'Quick', calm: 'Easygoing', funny: 'Funny', two: 'For two' }, mineT: 'My games', ours: 'made by Ddakji Park', withAi: n => 'made with ' + n, by: n => 'by ' + n, noName: 'unnamed maker',
      players: n => (n ? n + (n === 1 ? ' player' : ' players') : 'Be the first to play'), likes: n => n + (n === 1 ? ' like' : ' likes'),
      waiting: 'In review', live: 'Public', hidden: 'Taken down', del: 'Delete', delSure: 'Really delete?',
      yourBest: 'My best', rank: (r, t) => `#${r} of ${t}`, todayRank: (r, t) => `#${r} of ${t} today`, newBest: 'New personal best!', again: 'Play again', next: 'Next game', like: 'Like', liked: 'Liked',
      send: 'Challenge a friend', sendT: 'Send a challenge', nameL: 'My name', nameP: 'A name your friend knows', sendGo: 'Send link', copied: 'Link copied', duelText: (t, s) => `${s} on ${t}. Can you beat it?`,
      board: 'Ranking', boardToday: 'Today’s ranking', noBoard: 'No scores yet. Be the first.', guest: 'Guest', me: 'Me',
      duelTitle: (n, s) => `${n} scored ${s}. Beat it`, duelBar: (n, s) => `Beat ${n}’s ${s}`, friend: 'A friend', won: n => `You beat ${n}!`, lost: (n, d) => `${d} short of ${n}`, tie: n => `Tied with ${n}`,
      more: 'More', report: 'Report', reportT: 'What is wrong?', why: { copy: 'It copies someone’s game', adult: 'Sexual or very violent', hate: 'Hate or harassment', scam: 'Deceptive or after personal data', broken: 'It does not work', other: 'Something else' }, thanks: 'Report received',
      gone: 'Game not found', goneS: 'It was deleted, or the address is wrong.', fail: 'Can’t connect right now. Please try again shortly.', hintErr: 'Is the game stuck? You can report it at the top right.',
      mk1: 'Ask an AI', mk1s: 'Describe a game and we write the request to give your AI.', idea: 'What is the game?', ideaP: 'E.g. catch falling pancakes on a plate', copyP: 'Copy request', copiedP: 'Copied. Paste it into your AI chat.', noIdea: 'Describe the game first',
      mk2: 'Paste the code', mk2s: 'Paste the whole reply and we pick out the code. HTML files work too.', codeL: 'Game code', codeP: 'Paste here', file: 'Choose file',
      mk3: 'Name it', titleL: 'Game name', howL: 'How do you play? (one line)', madeL: 'What did you make it with?', made: { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', other: 'Another AI', hand: 'By hand' }, test: 'Test it',
      tryT: 'Testing', okRun: 'The game opened', okScore: v => `Score connected (${v})`, noScore: 'Finish a round to check that scores are connected', err: 'Error: ', fixCopy: 'Copy fix request', fixText: e => `The game you just made has this error. Fix it and give me the full code again: ${e}`, edit: 'Edit',
      agree: 'I made this game or have the right to post it, and it follows the rules', publish: 'Post it', doneT: 'Posted', doneS: 'Anyone with the link can play now. It appears to everyone after review.', playIt: 'Open game',
      e: { title: 'Give the game a name', code: 'That doesn’t look like a game. Paste the whole HTML, including its <script>.', big: 'The code is too large. The limit is 500,000 characters.', same: 'This exact game is already here', many: 'You have reached today’s limit. Come back tomorrow.', busy: 'Slow down a little', agree: 'Please tick the box', gone: 'Game not found' },
      prompt: i => `Make a small game that runs in a phone browser.\n\nGame: ${i}\n\nRequirements\n- One HTML file with all CSS and JavaScript inside\n- Portrait layout, touch controls (mouse and keyboard on a computer)\n- Draw all graphics in code. No external images and no server calls\n- A round lasts about a minute and is obvious to a first-time player\n- At the end of each round call window.HANPAN?.score(points) exactly once. Points is a number, higher is better\n- Include a play again button inside the game\n- Do not use names, characters or music from other games\n\nReply with the complete code only.`,
      rulesB: [['What you can post', 'Games you made yourself or with AI, or have the right to post.'], ['What we take down', 'Copies of other people’s games or characters, sexual or extremely violent content, hate or harassment, gambling, and anything asking for passwords or money.'], ['Review and reports', 'New games are listed after the operator checks them. Games with several reports are hidden until checked.'], ['Isolation', 'Posted games run in a closed box. They cannot send data to other servers or read this site’s records. Still, never type personal details into a game.'], ['Records', 'There is no sign-up. One cookie recognises this browser to remember your scores and games. If you clear it, you can no longer manage your games.'], ['Scores', 'Scores are for fun. There are no prizes or rewards.']], contact: 'Contact and copyright: '
    }
  };
  if (typeof module !== 'undefined') module.exports = { WORDS }; else root.WORDS = WORDS;
})(typeof window !== 'undefined' ? window : globalThis);
