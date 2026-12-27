// 점으로 된 세계 지도(public/map-data.js)를 만듭니다. 결과 파일이 저장소에 있으므로 평소에는 실행할 필요가 없습니다.
// 다시 만들 때: npm i --no-save world-atlas@2 topojson-client@3 d3-geo@3 i18n-iso-countries@7 && node scripts/make-map.js
// 지도 원본: Natural Earth (퍼블릭 도메인), world-atlas 패키지
const fs = require('fs'), path = require('path'), from = m => require(require.resolve(m, { paths: [process.env.MAP_MODULES || path.join(__dirname, '..')] }));
(async () => {
  const load = async m => { try { return from(m); } catch (e) { if (e.code !== 'ERR_REQUIRE_ESM') throw e; return import(require.resolve(m, { paths: [process.env.MAP_MODULES || path.join(__dirname, '..')] })); } };
  const geo = await load('d3-geo'), topo = await load('topojson-client'), iso = await load('i18n-iso-countries'), world = from('world-atlas/countries-50m.json');
  const W = 104, project = geo.geoNaturalEarth1(), list = topo.feature(world, world.objects.countries).features.map(f => ({ f, code: f.properties.name === 'Kosovo' ? 'XK' : iso.numericToAlpha2(f.id) })).filter(x => x.code && x.code !== 'AQ');
  // 남극을 뺀 땅이 가로 W칸에 꽉 차게 맞춥니다. 줄마다 반 칸씩 어긋나게 놓아 벌집 모양이 됩니다.
  project.fitWidth(W - 1, { type: 'FeatureCollection', features: list.map(x => x.f) });
  const box = geo.geoPath(project).bounds({ type: 'FeatureCollection', features: list.map(x => x.f) }), H = Math.ceil((box[1][1] - box[0][1]) / 0.866) + 1;
  const bounds = list.map(x => geo.geoBounds(x.f)), cells = new Map(), at = (c, r) => [c + (r % 2) / 2 + box[0][0], r * 0.866 + box[0][1]];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const here = at(c, r), p = project.invert(here); if (!p) continue;
    const back = project(p); if (Math.hypot(back[0] - here[0], back[1] - here[1]) > 0.01) continue; // 지구 바깥의 점은 버립니다
    const i = list.findIndex((x, k) => { const [[w, s], [e, n]] = bounds[k]; return p[1] >= s && p[1] <= n && (w <= e ? p[0] >= w && p[0] <= e : p[0] >= w || p[0] <= e) && geo.geoContains(x.f, p); });
    if (i >= 0) cells.set(r * W + c, list[i].code);
  }
  // 너무 작아서 점이 없는 나라도 한 칸은 갖게 합니다. 가까운 빈칸, 없으면 점이 많은 이웃 나라의 칸을 씁니다.
  const count = () => { const n = {}; for (const c of cells.values()) n[c] = (n[c] || 0) + 1; return n; };
  for (const { f, code } of list) {
    const n = count(); if (n[code]) continue;
    const [x, y] = project(geo.geoCentroid(f)); let best = null;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const [cx, cy] = at(c, r), d = Math.hypot(cx - x, cy - y), o = cells.get(r * W + c); if (d > 3 || (o && n[o] < 4)) continue; const cost = d + (o ? 0.6 : 0); if (!best || cost < best[0]) best = [cost, r * W + c]; }
    if (best) cells.set(best[1], code);
  }
  const out = {}; [...cells].sort((a, b) => a[0] - b[0]).forEach(([i, c]) => (out[c] = out[c] || []).push(i));
  fs.writeFileSync(path.join(__dirname, '..', 'public', 'map-data.js'), '/* 점으로 된 세계 지도. scripts/make-map.js가 만든 파일입니다. 원본: Natural Earth (퍼블릭 도메인) */\nself.WORLD = ' + JSON.stringify({ w: W, h: H, c: out }).replace(/"(\w+)":/g, '$1:') + ';\n');
  console.log(W + 'x' + H, cells.size + '개 점', Object.keys(out).length + '개 나라');
})();
