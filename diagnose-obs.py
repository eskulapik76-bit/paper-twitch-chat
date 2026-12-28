import importlib.util
import json
from pathlib import Path
root = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('status', root / 'obs-status.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
c = module.connect()
for scene in c.get_scene_list().scenes:
    name = scene['sceneName']
    if 'Liquid' not in name:
        continue
    print('SCENE', name)
    for item in c.get_scene_item_list(name).scene_items:
        source = item['sourceName']
        print('SOURCE', source, 'enabled', item['sceneItemEnabled'])
        for f in c.get_source_filter_list(source).filters:
            if f['filterKind'] == 'liquid-chat-glass':
                print('FILTER', json.dumps(f, ensure_ascii=True))
        if item.get('inputKind') == 'browser_source':
            data = c.get_input_settings(source).input_settings
            url = data.get('url','')
            if '127.0.0.1' in url:
                print('BROWSER', json.dumps(data, ensure_ascii=True))
