import json
import sys
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
TYPES = {'broadcaster', 'moderator', 'admin', 'staff', 'vip', 'subscriber', 'founder'}

def main():
    if len(sys.argv) > 1:
        sets = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
    else:
        with urlopen('https://api.ivr.fi/v2/twitch/badges/global', timeout=20) as response:
            sets = json.load(response)
    folder = ROOT / 'assets' / 'badges'
    folder.mkdir(parents=True, exist_ok=True)
    result = {}
    for badge in sets:
        if badge['set_id'] not in TYPES:
            continue
        versions = {}
        for version in badge['versions']:
            filename = f"{badge['set_id']}-{version['id']}.png"
            with urlopen(version['image_url_2x'], timeout=20) as response:
                (folder / filename).write_bytes(response.read())
            versions[version['id']] = {'url': f'assets/badges/{filename}', 'title': version['title']}
        result[badge['set_id']] = versions
    (ROOT / 'badges.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Downloaded original Twitch CDN badges:', ', '.join(result))

if __name__ == '__main__':
    main()
