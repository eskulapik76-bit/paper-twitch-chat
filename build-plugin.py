import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / '.build-tools'))
import pefile

zig = ROOT / '.build-tools' / 'ziglang' / 'zig.exe'
obs = Path(os.environ.get('OBS_ROOT', r'C:\Program Files\obs-studio'))
build = ROOT / 'obs-plugin' / 'build'
build.mkdir(parents=True, exist_ok=True)
pe = pefile.PE(str(obs / 'bin' / '64bit' / 'obs.dll'))
exports = [s.name.decode('ascii') for s in pe.DIRECTORY_ENTRY_EXPORT.symbols if s.name]
definition = build / 'obs.def'
definition.write_text('LIBRARY obs.dll\nEXPORTS\n' + '\n'.join(exports) + '\n', encoding='ascii')
library = build / 'obs.lib'
subprocess.run([str(zig), 'dlltool', '-m', 'i386:x86-64', '-d', str(definition), '-l', str(library)], check=True)
subprocess.run([
    str(zig), 'cc', '-target', 'x86_64-windows-gnu', '-shared', '-O2', '-std=c11',
    '-I' + str(ROOT / '.build-sdk' / 'libobs'),
    str(ROOT / 'obs-plugin' / 'src' / 'plugin.c'), str(library),
    '-o', str(build / 'liquid-chat-glass.dll'),
], check=True)
print('Built:', build / 'liquid-chat-glass.dll')
