"""VST3 音源でのレンダリングに共通する処理。Windows 側の Python (pedalboard) で動かす。

楽器 id (public/instruments の id) ごとに、使うプラグインと音色を patches.json と patches/ で決める:
  patches.json                  楽器 id → プラグイン名・音量の補正 (gain)・キーの読み替え (keymap)
  patches/<楽器 id>.vststate    pick.py で選んだ音色 (プラグインの状態をそのまま保存したもの)
状態のファイルがない楽器は、プラグインを読み込んだ直後の音色で鳴らす。
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from pedalboard import load_plugin

HERE = Path(__file__).resolve().parent
PATCH_DIR = HERE / "patches"
SAMPLE_RATE = 44100
BUFFER_SIZE = 512
# リセット後に空回しする秒数
WARMUP = 3.0


def load_config() -> dict:
    return json.loads((HERE / "patches.json").read_text(encoding="utf-8"))


def save_config(config: dict) -> None:
    (HERE / "patches.json").write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def entry_of(config: dict, instrument: str) -> dict:
    try:
        return config["instruments"][instrument]
    except KeyError:
        raise SystemExit(f"patches.json に楽器 {instrument} がありません") from None


def state_path(instrument: str) -> Path:
    return PATCH_DIR / f"{instrument}.vststate"


def load_instrument(config: dict, instrument: str):
    """楽器 id のプラグインを読み込み、選んである音色があれば適用する。(plugin, 音色を選んであるか) を返す"""
    entry = entry_of(config, instrument)
    plugin = load_plugin(str(Path(config["pluginDir"]) / f"{entry['plugin']}.vst3"))
    path = state_path(instrument)
    if path.exists():
        plugin.raw_state = path.read_bytes()
    return plugin, path.exists()


def settle(plugin) -> None:
    """パラメータや音色の変更は、一度処理を回すまで状態 (raw_state) に反映されない"""
    plugin([], duration=0.2, sample_rate=SAMPLE_RATE, num_channels=2, buffer_size=BUFFER_SIZE, reset=False)


def render_notes(plugin, notes: list[dict], duration: float, keymap: dict | None = None) -> np.ndarray:
    """notes ({time, end, key, velocity}、秒) を鳴らした (2, サンプル数) の音声を返す"""
    keymap = keymap or {}
    events = []
    for n in notes:
        key = int(keymap.get(str(n["key"]), n["key"]))
        if not 0 <= key <= 127:
            continue
        velocity = max(1, min(127, round(n["velocity"])))
        # 同じ時刻ではノートオフを先に送る (同じ音の連打で、次の音を消さないため)
        events.append((n["time"], 1, bytes([0x90, key, velocity])))
        events.append((max(n["end"], n["time"] + 0.005), 0, bytes([0x80, key, 0])))
    events.sort(key=lambda e: (e[0], e[1]))
    # Roland の音源はリセットの直後に 1〜2 秒ほど雑音を出す。先にリセットして空回しし、本番はリセットせずに鳴らす
    plugin([], duration=WARMUP, sample_rate=SAMPLE_RATE, num_channels=2, buffer_size=BUFFER_SIZE, reset=True)
    return plugin(
        [(data, time) for time, _, data in events],
        duration=duration,
        sample_rate=SAMPLE_RATE,
        num_channels=2,
        buffer_size=BUFFER_SIZE,
        reset=False,
    )


def pan_stereo(audio: np.ndarray, pan: float) -> np.ndarray:
    """ステレオの音声を左右に寄せる。Web Audio の StereoPannerNode と同じ計算"""
    left, right = audio
    pan = max(-1.0, min(1.0, pan))
    x = (pan + 1 if pan <= 0 else pan) * np.pi / 2
    gl, gr = np.cos(x), np.sin(x)
    if pan <= 0:
        return np.stack([left + right * gl, right * gr])
    return np.stack([left * gl, right + left * gr])


def write_wav(path: Path, audio: np.ndarray) -> None:
    from pedalboard.io import AudioFile

    path.parent.mkdir(parents=True, exist_ok=True)
    with AudioFile(str(path), "w", SAMPLE_RATE, audio.shape[0], bit_depth=16) as f:
        f.write(audio.astype(np.float32))
