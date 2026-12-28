import importlib.util
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('status', ROOT / 'obs-status.py')
s = importlib.util.module_from_spec(spec)
spec.loader.exec_module(s)
c = s.connect()
name = sys.argv[1] if len(sys.argv)>1 else 'Liquid Glass Adaptive - TEST'
out = ROOT / 'runtime' / ('mask.png' if 'mask' in name.lower() else 'obs-test.png')
c.save_source_screenshot(name, 'png', str(out), 1280, 720, -1)
print(out)
