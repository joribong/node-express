/* 오늘의 질문과 이야기 모아 보기의 문구. 한 줄은 LANG 순서로 | 를 넣어 적습니다. */
(function (root) {
  'use strict';
  var LANG = ['ko', 'en', 'es', 'ja', 'zh', 'zh-Hant', 'pt', 'fr', 'de', 'id', 'vi', 'hi', 'ar'];
  var ROWS = {
    today: '오늘의 질문|Question of the day|Pregunta del día|今日の質問|今日一题|今日一題|Pergunta do dia|Question du jour|Frage des Tages|Pertanyaan hari ini|Câu hỏi hôm nay|आज का सवाल|سؤال اليوم',
    streak: '오늘의 질문 {n}일째|Day {n} in a row|{n} días seguidos|{n}日連続|连续{n}天|連續{n}天|{n} dias seguidos|{n} jours de suite|{n} Tage in Folge|{n} hari berturut-turut|{n} ngày liên tiếp|लगातार {n} दिन|أيام متتالية: {n}',
    nextIn: '내일의 질문까지 {h}시간|Tomorrow’s question in {h} h|La pregunta de mañana, en {h} h|明日の質問まで{h}時間|距离明日一题还有{h}小时|距離明日一題還有{h}小時|A pergunta de amanhã em {h} h|La question de demain dans {h} h|Die Frage von morgen in {h} Std.|Pertanyaan besok dalam {h} jam|Câu hỏi ngày mai sau {h} giờ|कल का सवाल {h} घंटे में|سؤال الغد بعد {h} س',
    before: '어제의 질문, 그 뒤로|Yesterday’s question, since then|La pregunta de ayer, desde entonces|昨日の質問、その後|昨日一题的后续|昨日一題的後續|A pergunta de ontem, desde então|La question d’hier, depuis|Die Frage von gestern, seitdem|Pertanyaan kemarin, sejak itu|Câu hỏi hôm qua, từ đó đến nay|कल का सवाल, उसके बाद|سؤال الأمس منذ ذلك الحين',
    yours: '내가 고른 이야기|The story you chose|La historia que elegiste|あなたが選んだ物語|你选出的故事|你選出的故事|A história que você escolheu|L’histoire que vous avez choisie|Deine Geschichte|Cerita pilihanmu|Câu chuyện bạn đã chọn|आपकी चुनी कहानी|القصة التي اخترتها',
    crowd: '{n}번 중 {k}번, 세계의 더 많은 쪽을 골랐습니다|You picked the world’s favorite {k} out of {n} times|Elegiste lo más votado {k} de {n} veces|{n}回中{k}回、世界の多数派でした|{n}次中有{k}次选了世界多数的一边|{n}次中有{k}次選了世界多數的一邊|Você escolheu o mais votado {k} de {n} vezes|Vous avez suivi la majorité {k} fois sur {n}|{k} von {n} Mal wie die Mehrheit gewählt|{k} dari {n} kali kamu memilih pilihan terbanyak|{k} trong {n} lần bạn chọn giống số đông|{n} में से {k} बार आपने बहुमत वाला चुना|اخترت رأي الأغلبية {k} من {n}',
    story: '친구의 이야기는 어떨까? 보내기|Send a friend this story|Envía esta historia a un amigo|この物語を友だちに送る|把这个故事发给朋友|把這個故事傳給朋友|Enviar esta história a um amigo|Envoyer cette histoire à un ami|Diese Geschichte an Freunde senden|Kirim cerita ini ke teman|Gửi câu chuyện này cho bạn bè|यह कहानी दोस्त को भेजें|أرسل هذه القصة إلى صديق'
  };
  Object.keys(ROWS).forEach(function (k) { ROWS[k].split('|').forEach(function (s, i) { root.WORDS[LANG[i]]['day_' + k] = s; }); });
})(typeof module === 'object' && module.exports ? module.exports = require('./hall-words') : self);
