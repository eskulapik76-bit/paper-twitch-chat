import importlib.util
from pathlib import Path
root = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('status', root / 'obs-status.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c = s.connect()
for name in ['Liquid Glass Adaptive - test background', 'Liquid Glass Adaptive - chat', 'Liquid Glass - text mask']:
    result = c.send('GetSourceActive', {'sourceName':name})
    print(name, {key:getattr(result,key) for key in ['video_active','video_showing']})
print('Studio mode:', c.get_studio_mode_enabled().studio_mode_enabled)
