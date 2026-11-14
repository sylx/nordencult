"""楽器 id に使う VST3 音源の音色を、プラグインの画面で選んで保存する。

  pick.py <楽器 id> [--plugin "SRX STRINGS"] [--song export/<song>.json [--part <パート id>]] [--seconds 秒]

プラグインの画面が開くので音色を選んで閉じると、試聴用のフレーズを鳴らす。
気に入るまで開き直せる。保存すると patches/<楽器 id>.vststate に書く。
--song を付けると、その曲でこの楽器を使っているパート (--part で指定、なければ最初のもの) の頭を試聴に使う。
--plugin を付けると、patches.json のプラグイン名を書き換える (選んであった音色は使えなくなるので捨てる)。
"""
from __future__ import annotations

import argparse
import json
import tempfile
import winsound
from pathlib import Path

import numpy as np

from common import PATCH_DIR, entry_of, load_config, load_instrument, render_notes, save_config, settle, state_path, write_wav


def audition_notes(args) -> tuple[list[dict], float]:
    if args.song:
        song = json.loads(args.song.read_text(encoding="utf-8"))
        parts = [p for p in song["parts"] if p["instrument"] == args.instrument and (not args.part or p["id"] == args.part)]
        if not parts:
            raise SystemExit(f"{args.song.name} に楽器 {args.instrument} のパートがありません")
        notes = parts[0]["notes"]
        if notes:
            # 最初の音から seconds 秒ぶん
            start = notes[0]["time"]
            cut = [dict(n, time=n["time"] - start, end=n["end"] - start) for n in notes if n["time"] - start < args.seconds]
            return cut, args.seconds + 2
    # 曲がなければ、3 オクターブの分散和音と和音
    notes = []
    t = 0.0
    for key in [48, 52, 55, 60, 64, 67, 72, 76, 79, 84]:
        notes.append({"time": t, "end": t + 0.45, "key": key, "velocity": 90})
        t += 0.5
    for key in [48, 60, 64, 67]:
        notes.append({"time": t, "end": t + 2.5, "key": key, "velocity": 80})
    return notes, t + 4.5


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("instrument")
    parser.add_argument("--plugin")
    parser.add_argument("--song", type=Path)
    parser.add_argument("--part")
    parser.add_argument("--seconds", type=float, default=12.0)
    args = parser.parse_args()

    config = load_config()
    entry = entry_of(config, args.instrument)
    path = state_path(args.instrument)
    if args.plugin and args.plugin != entry["plugin"]:
        entry["plugin"] = args.plugin
        save_config(config)
        if path.exists():
            path.unlink()
        print(f"{args.instrument} のプラグインを {args.plugin} に変えました")

    plugin, picked = load_instrument(config, args.instrument)
    notes, duration = audition_notes(args)
    keymap = entry.get("keymap")
    wav = Path(tempfile.gettempdir()) / f"norden-vst-audition-{args.instrument}.wav"
    print(f"{args.instrument}: {entry['plugin']} ({'選んである音色から' if picked else '既定の音色から'})")

    while True:
        print("プラグインの画面で音色を選び、ウィンドウを閉じてください…")
        plugin.show_editor()
        settle(plugin)
        audio = render_notes(plugin, notes, duration, keymap)
        peak = float(np.abs(audio).max())
        write_wav(wav, np.clip(audio, -1, 1))
        print(f"試聴 (peak {peak:.3f}) を再生します: {wav}")
        winsound.PlaySound(str(wav), winsound.SND_FILENAME | winsound.SND_ASYNC)
        answer = input("[Enter] 画面を開き直す / [r] もう一度聴く / [s] 保存して終わる / [q] 保存せずに終わる > ").strip().lower()
        while answer == "r":
            winsound.PlaySound(str(wav), winsound.SND_FILENAME | winsound.SND_ASYNC)
            answer = input("[Enter] 画面を開き直す / [r] もう一度聴く / [s] 保存して終わる / [q] 保存せずに終わる > ").strip().lower()
        winsound.PlaySound(None, 0)
        if answer == "s":
            # 試聴で鳴らした後の状態ではなく、音色を選んだ直後と同じ内容になるよう、もう一度落ち着かせてから保存する
            settle(plugin)
            PATCH_DIR.mkdir(exist_ok=True)
            path.write_bytes(plugin.raw_state)
            print(f"保存しました: {path}")
            return
        if answer == "q":
            print("保存しませんでした")
            return


if __name__ == "__main__":
    main()
