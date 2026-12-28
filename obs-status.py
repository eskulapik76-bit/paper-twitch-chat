import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / '.build-tools'))
import obsws_python as obs


def connect():
    path = Path(os.environ['APPDATA']) / 'obs-studio' / 'plugin_config' / 'obs-websocket' / 'config.json'
    config = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    return obs.ReqClient(host='127.0.0.1', port=config.get('server_port', 4455), password=config.get('server_password', ''), timeout=8)


if __name__ == '__main__':
    client = connect()
    print(json.dumps({
        'version': client.get_version().obs_version,
        'streaming': client.get_stream_status().output_active,
        'recording': client.get_record_status().output_active,
        'scene': client.get_current_program_scene().scene_name,
        'video': {k:getattr(client.get_video_settings(), k) for k in ['base_width','base_height','output_width','output_height']}, 
        'pluginAvailable': 'liquid-chat-glass' in client.get_source_filter_kind_list().source_filter_kinds,
    }, ensure_ascii=True))
