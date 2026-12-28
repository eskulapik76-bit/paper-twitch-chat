import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('obs_status', ROOT / 'obs-status.py')
status = importlib.util.module_from_spec(spec)
spec.loader.exec_module(status)

client = status.connect()
if client.get_stream_status().output_active or client.get_record_status().output_active:
    raise SystemExit('Refusing scene changes while streaming or recording.')
if 'liquid-chat-glass' not in client.get_source_filter_kind_list().source_filter_kinds:
    raise SystemExit('Plugin is not loaded. Restart OBS normally, then retry.')

scene = 'Liquid Glass Adaptive - TEST'
mask_scene = 'Liquid Glass Adaptive - MASK'
background = 'Liquid Glass Adaptive - test background'
browser = 'Liquid Glass Adaptive - chat'
mask_name = 'Liquid Glass - text mask'
if any(s['sceneName'] == scene for s in client.get_scene_list().scenes):
    raise SystemExit('Test scene already exists; refusing to overwrite it.')

video = client.get_video_settings()
width, height = video.base_width, video.base_height
client.create_scene(scene)
client.create_scene(mask_scene)
client.create_input(mask_scene, mask_name, 'browser_source', {
    'url':'http://127.0.0.1:8765/overlay.html?theme=glass&mask=1',
    'width':500, 'height':700, 'shutdown':False,
}, True)
mask_item = client.send('CreateSceneItem', {'sceneName':scene, 'sourceName':mask_name, 'sceneItemEnabled':True})
client.set_scene_item_transform(scene, mask_item.scene_item_id, {'positionX':-2000.0, 'positionY':0.0})
client.create_input(scene, background, 'browser_source', {
    'url':'http://127.0.0.1:8765/glass-test-background.html',
    'width':width, 'height':height, 'shutdown':False,
}, True)
x, y = max(0, width - 520), max(0, height - 700)
client.create_source_filter(background, 'Liquid Glass refraction', 'liquid-chat-glass', {
    'layout_path':str(ROOT / 'runtime' / 'layout.txt'),
    'overlay_x':float(x), 'overlay_y':float(y),
    'overlay_width':500.0, 'overlay_height':700.0,
    'radius':26.0,'refraction':12.0,'blur':5.0,'tint':0.16,'highlight':0.28,
    'text_source':mask_name,
})
client.create_input(scene, browser, 'browser_source', {
    'url':'http://127.0.0.1:8765/overlay.html?channel=strypoff13&theme=glass&native=1&demo=1',
    'width':500, 'height':700, 'shutdown':False,
}, True)
item = client.get_scene_item_id(scene, browser).scene_item_id
client.set_scene_item_transform(scene, item, {'positionX':float(x), 'positionY':float(y)})
print(json.dumps({'created':scene,'activeSceneUnchanged':True,'chatPosition':[x,y]}))
