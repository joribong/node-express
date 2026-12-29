"""게임 폴더(index.html, thumb.png, meta.json)를 사이트에 넣습니다.
사용법: python3 scripts/add-games.py <게임 폴더들이 든 폴더>"""
import json, pathlib, re, sys
from PIL import Image

# 게임에 적힌 표시(tags)를 처음 화면의 갈래로 바꿉니다.
KINDS = {
    'brain': {'puzzle', 'quiz', 'memory', 'logic', 'numbers', 'strategy', '3d'},
    'quick': {'action', 'reaction', 'one-tap', 'skill', 'rhythm'},
    'calm': {'calm', 'colour', 'precision', 'space'},
    'funny': {'funny', 'animals', 'food'},
    'two': {'2 players', 'co-op'},
}
root = pathlib.Path(__file__).resolve().parent.parent
book = root / 'games' / 'added.json'
games = {g['id']: g for g in json.loads(book.read_text())} if book.exists() else {}
ours = set(re.findall(r"id: '(\w+)'", (root / 'games' / 'list.js').read_text()))
for d in sorted(pathlib.Path(sys.argv[1]).iterdir()):
    if not all((d / f).is_file() for f in ('index.html', 'thumb.png', 'meta.json')):
        print('건너뜀(파일 부족):', d.name); continue
    slug, meta, code = d.name, json.loads((d / 'meta.json').read_text()), (d / 'index.html').read_text()
    if not re.fullmatch(r'[a-z0-9-]{2,30}', slug) or slug in ours:
        print('건너뜀(이름):', slug); continue
    if 'HANPAN' not in code or len(code) > 900_000:
        print('건너뜀(점수 없음 또는 너무 큼):', slug); continue
    im = Image.open(d / 'thumb.png').convert('RGB')
    s = min(im.size); l, t = (im.width - s) // 2, (im.height - s) // 2
    (root / 'public' / 'thumb').mkdir(exist_ok=True)
    im.crop((l, t, l + s, t + s)).resize((400, 400), Image.LANCZOS).save(root / 'public' / 'thumb' / f'{slug}.jpg', quality=86)
    im.crop((l, t, l + s, t + s)).resize((360, 360), Image.LANCZOS).save(root / 'public' / 'thumb' / f'{slug}.webp', quality=74, method=6)  # 카드에는 가벼운 webp, 공유 그림에는 jpg를 씁니다.
    (root / 'games' / f'{slug}.html').write_text(code)
    print('바뀜' if slug in games else '새 게임', slug, meta['title']['ko'])
    games[slug] = {'id': slug, 'title': meta['title'], 'how': meta['description'], 'thumb': True, **({'made': meta['made']} if meta.get('made') else {}),
                   'kinds': [k for k, v in KINDS.items() if v & set(meta.get('tags', []))]}
book.write_text(json.dumps(list(games.values()), ensure_ascii=False, indent=1) + '\n')

# 우리 틀로 만든 게임은 시작 화면이 모두 같은 모양입니다. 그림을 위로 올려 제목과 겹치지 않게 하고, 시작 단추를 크게 만듭니다.
LOOK = """<style id="start-look">body:has(>#ov) canvas{transition:transform .3s ease-out}body:has(>#ov:not([hidden])):not(:has(#h1:not(:empty))) canvas{transform:translateY(-13vh)}
body #ov h1{text-shadow:0 0 6px var(--kb),0 0 14px var(--kb),0 0 24px var(--kb)}
body #ov #play{min-width:min(74%,300px);min-height:58px;font-size:22px;border-radius:18px;background:#ffcb2e;color:#2a1c3a;border:3px solid #2a1c3a;box-shadow:0 5px 0 #2a1c3a}body #ov #play:active{transform:translateY(3px);box-shadow:0 2px 0 #2a1c3a}
@media(max-height:440px){body #ov{gap:7px;padding:8px 16px 12px}body #ov h1{font-size:24px;margin:0}body #ov p{font-size:14px;max-width:44em}body #ov #play{min-height:44px;font-size:18px}}
@media(max-height:330px){body #ov:has(#big) :is(.r,.md){display:none}}</style>
<script>addEventListener('load',()=>document.body.style.setProperty('--kb',getComputedStyle(document.body).backgroundColor))</script>
"""
for f in sorted((root / 'games').glob('*.html')):
    code = f.read_text()
    if '#ov{position:fixed' in code and 'id="start-look"' not in code and '</head>' in code:
        f.write_text(code.replace('</head>', LOOK + '</head>', 1))
