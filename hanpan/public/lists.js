// 처음 화면의 줄. 직접 해 보고 고른 것이고, 인기 순위가 아닙니다. 서버(오늘의 한 판)와 화면이 함께 씁니다.
(function (root) {
  const LISTS = {
    first: ['honeybees', 'wakemoon'],
    picks: ['honeybees', 'washday', 'forgebeats', 'wakemoon', 'toyfactory', 'beeflight', 'songtrain', 'peekaboo', 'rhythmland', 'capybara', 'beathero', 'forestmart', 'pirate3d', 'temple2', 'rocket3d', 'crossing', 'magnetking', 'yesterday', 'desertrain', 'popghost', 'ottersurf', 'songgarden', 'dragonranch', 'marblebox', 'bearband', 'fruitbeat', 'obby3d', 'moonmine', 'planetgrow', 'beatrider', 'pianotiles', 'octo', 'sandbox', 'groomer', 'holecity', 'fossil', 'dj', 'pottery', 'spelltower', 'boo', 'petleague', 'island', 'hexvillage', 'metro', 'hedgehog', 'catking', 'detective', 'snow', 'ants', 'cloud', 'claw', 'cart', 'attic', 'photo', 'park', 'bowling', 'pinball', 'fishing', 'chicken', 'croc', 'frog', 'sketch', 'snatch'],
    music: ['toyfactory', 'songtrain', 'rhythmland', 'forgebeats', 'beathero', 'songgarden', 'bearband', 'marblebox', 'beatrider', 'fruitbeat', 'rhythmtug', 'drumbuddy', 'starwalk', 'pianotiles', 'dj', 'sushi', 'catchoir', 'ricecake', 'ropejump'],
    grow: ['honeybees', 'beeflight', 'toyfactory', 'washday', 'songtrain', 'capybara', 'rocket3d', 'forestmart', 'pirate3d', 'magnetking', 'dragonranch', 'planetgrow', 'aquarium', 'moonmine', 'antking', 'holecity', 'hexvillage', 'metro', 'island', 'garden', 'petleague', 'chicken', 'merchant', 'factory', 'mergeshop', 'mushking'],
    story: ['wakemoon', 'yesterday', 'desertrain', 'crossing', 'popghost', 'ottersurf', 'octo', 'fossil', 'sandbox', 'groomer', 'boo', 'cart', 'snow', 'photo', 'attic', 'cloud', 'claw', 'park', 'bowling'],
    party: ['temple2', 'drawquiz', 'kitchen', 'croc', 'charades', 'icebump', 'carsoccer', 'tankduo', 'animalstack', 'snatch', 'rhythmtug', 'pool', 'sumo', 'flipdisc', 'chess3d', 'omok', 'snowduel', 'fingers'],
    solid: ['washday', 'peekaboo', 'obby3d', 'pirate3d', 'temple2', 'forestmart', 'holecity', 'beatrider', 'kart3d', 'coaster3d', 'heli3d', 'icebump', 'sheepmow', 'mushking', 'chess3d', 'flipdisc', 'taxi3d', 'beetle', 'pigball', 'blockisle', 'skyflight', 'bunnydash', 'cheesemaze', 'bathblast', 'kitchen', 'tinystar', 'sneakcat', 'carsoccer', 'archery3d', 'forklift', 'jellytower', 'cube3d']
  };
  // 오늘의 한 판: 고른 게임 가운데 한 판이 짧게 끝나는 것. 계속 이어서 키우는 게임은 먼저 시작한 사람이 유리해서 뺍니다.
  LISTS.daily = LISTS.picks.filter(id => !LISTS.grow.includes(id));
  if (typeof module === 'object' && module.exports) module.exports = LISTS; else root.LISTS = LISTS;
})(this);
