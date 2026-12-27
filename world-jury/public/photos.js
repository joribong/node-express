/* 진짜 사진을 쓰는 질문과 찍은 사람: 번호: [[이름, 원본 주소, 이용 조건], [ ... ]]. scripts/add-photos.js가 만듭니다. */
(function (root) {
  'use strict';
  root.PHOTOS = {
    "burger": [["fugzu","https://www.flickr.com/photos/70253321@N00/2573199147","https://creativecommons.org/licenses/by/2.0/"],["Christian Schnettelker","https://www.flickr.com/photos/manoftaste-de/9147352158","https://creativecommons.org/licenses/by/2.0/"]],
    "cute": [["2 TOP","https://www.flickr.com/photos/2top/9573967059","https://creativecommons.org/licenses/by/2.0/"],["Geoffrey Chandler","https://www.flickr.com/photos/hotrodhomepage/30461382","https://creativecommons.org/licenses/by/2.0/"]],
    "energy": [["Cummings Properties","https://www.flickr.com/photos/cummingsproperties/7538703720","https://creativecommons.org/licenses/by/2.0/"],["Rodrigo Gómez Sanz","https://www.flickr.com/photos/rodrigomezs/10562142755","https://creativecommons.org/licenses/by/2.0/"]],
    "iced": [["Cafe Reno","https://www.flickr.com/photos/cafe-reno/7994954708","https://creativecommons.org/licenses/by/2.0/"],["Abdullah Muashi","https://www.flickr.com/photos/abdullah_muashi/14650555669","https://creativecommons.org/licenses/by/2.0/"]],
    "lion": [["Andy Hay","https://www.flickr.com/photos/andyhay/10692057945","https://creativecommons.org/licenses/by/2.0/"],["Brian Mckay","https://www.flickr.com/photos/tiger_feet/3235685295","https://creativecommons.org/licenses/by/2.0/"]],
    "melon": [["Forest Starr and Kim Starr","https://www.flickr.com/photos/forest-and-kim/9631021641","https://creativecommons.org/licenses/by/2.0/"],["Alexandra Zakharova","https://www.flickr.com/photos/zalexandra_phonepics/13847274683","https://creativecommons.org/licenses/by/2.0/"]],
    "noodles": [["Alper Çuğun","https://www.flickr.com/photos/alper/14273381794","https://creativecommons.org/licenses/by/2.0/"],["-JvL-","https://www.flickr.com/photos/-jvl-/13589451004","https://creativecommons.org/licenses/by/2.0/"]],
    "spring": [["Sandra Lee Schubert","https://www.flickr.com/photos/sandraleeschubert/3999877922","https://creativecommons.org/licenses/by/2.0/"],["Janice Marie Foote","https://www.flickr.com/photos/jmf1007/10177041505","https://creativecommons.org/licenses/by/2.0/"]],
    "train": [["Joi Ito","https://www.flickr.com/photos/joi/2583740708","https://creativecommons.org/licenses/by/2.0/"],["davidgsteadman","https://www.flickr.com/photos/davidgsteadman/4272974096","https://creativecommons.org/licenses/by/2.0/"]],
    "transit": [["outreachr.com","https://www.flickr.com/photos/109249103@N05/14639142326","https://creativecommons.org/licenses/by/2.0/"],["David Stanley","https://www.flickr.com/photos/davidstanleytravel/11670320324","https://creativecommons.org/licenses/by/2.0/"]],
    "zoo": [["rbbaird","https://www.flickr.com/photos/rbbaird/5415718963","https://creativecommons.org/licenses/by/2.0/"],["rbbaird","https://www.flickr.com/photos/rbbaird/5415718963","https://creativecommons.org/licenses/by/2.0/"]]
  };
  // 질문 그림의 주소. 코드 안에 그림이 들어 있는 질문(art.js)은 빈 값입니다.
  root.artUrl = function (q, side) { return root.PHOTOS[q.id] ? '/art/' + q.id + '/' + side + '.jpg' : q.pics ? '/art/' + q.id + '/' + side + '.svg' : ''; };
})(typeof module === 'object' && module.exports ? module.exports : self);
