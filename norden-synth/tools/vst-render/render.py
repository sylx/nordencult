"""書き出した曲 (npm run export の JSON) を VST3 音源で鳴らして wav にする。

  render.py <song.json> [--out FILE.wav] [--stems] [--only part,part] [--tail 秒]

パートごとにプラグインを 1 つずつ鳴らし、パートの volume・pan と patches.json の gain を掛けて足し合わせる。
足した結果は、最大の振幅が -1 dBFS になるように全体の音量をそろえる (パート同士の比は変えない)。
--stems を付けるとパートごとの wav も出す (こちらは音量をそろえる前)。
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np

from common import SAMPLE_RATE, entry_of, load_config, load_instrument, pan_stereo, render_notes, write_wav

CEILING = 0.89  # -1 dBFS


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("song", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--stems", action="store_true")
    parser.add_argument("--only", default="")
    parser.add_argument("--tail", type=float, default=4.0)
    args = parser.parse_args()

    song = json.loads(args.song.read_text(encoding="utf-8"))
    out = args.out or args.song.with_suffix(".wav")
    only = {p for p in args.only.split(",") if p}
    config = load_config()
    duration = song["duration"] + args.tail
    mix = np.zeros((2, int(round(duration * SAMPLE_RATE))), dtype=np.float64)

    plugins: dict[str, tuple] = {}
    unpicked: set[str] = set()
    skipped: list[str] = []
    started = time.time()
    for part in song["parts"]:
        if only and part["id"] not in only:
            continue
        instrument = part["instrument"]
        entry = entry_of(config, instrument)
        if instrument not in plugins:
            plugins[instrument] = load_instrument(config, instrument)
        plugin, picked = plugins[instrument]
        if not picked:
            unpicked.add(instrument)
            if entry.get("requiresPatch"):
                skipped.append(part["id"])
                print(f"  {part['id']:8s} {instrument:20s} 音色が未選択のため鳴らしません")
                continue
        t = time.time()
        audio = render_notes(plugin, part["notes"], duration, entry.get("keymap"))
        audio = pan_stereo(audio * (part["volume"] * entry.get("gain", 1)), part["pan"])
        n = min(audio.shape[1], mix.shape[1])
        mix[:, :n] += audio[:, :n]
        peak = float(np.abs(audio).max())
        print(
            f"  {part['id']:8s} {instrument:20s} {entry['plugin']:14s} {'選択済み' if picked else '既定の音色'}"
            f"  {len(part['notes']):5d} 音  peak {peak:.3f}  {time.time() - t:.1f}s"
        )
        if args.stems:
            write_wav(out.with_name(f"{out.stem}.{part['id']}.wav"), np.clip(audio, -1, 1))

    peak = float(np.abs(mix).max())
    if peak > 0:
        mix *= CEILING / peak
        print(f"合計の peak {peak:.3f} → 全体を {CEILING / peak:.2f} 倍にして -1 dBFS にそろえました")
    write_wav(out, mix)
    print(f"{song['title']} ({song['id']}): {duration:.1f} 秒を {time.time() - started:.1f} 秒でレンダリング → {out}")
    if unpicked:
        print(f"音色が未選択の楽器: {', '.join(sorted(unpicked))} (pick で選ぶ)")
    if skipped:
        print(f"鳴らしていないパート: {', '.join(skipped)}")


if __name__ == "__main__":
    main()
