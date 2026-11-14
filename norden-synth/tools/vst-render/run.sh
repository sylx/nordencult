#!/usr/bin/env bash
# WSL から Windows 側の Python (pedalboard) で pick.py / render.py を動かす。
#   tools/vst-render/run.sh setup                     Windows 側に venv を作って pedalboard を入れる
#   tools/vst-render/run.sh pick <楽器 id> [...]       音色を選ぶ (pick.py の引数をそのまま渡す)
#   tools/vst-render/run.sh render <song-id> [...]    export/<song-id>.json を鳴らして export/<song-id>.wav にする
# venv の場所は NORDEN_VST_VENV (Windows のパス) で変えられる。既定は %LOCALAPPDATA%\norden-vst\venv。
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)

# cmd.exe は UNC のカレントディレクトリを受け付けないので、Windows 側のドライブに移ってから呼ぶ
cd /mnt/c
venv=${NORDEN_VST_VENV:-$(cmd.exe /c 'echo %LOCALAPPDATA%' 2>/dev/null | tr -d '\r')\\norden-vst\\venv}
python=$(wslpath -u "$venv")/Scripts/python.exe

# 日本語の出力を端末の文字コードによらず UTF-8 で出す (WSLENV で Windows 側のプロセスに渡す)
export PYTHONUTF8=1
export WSLENV=${WSLENV:+$WSLENV:}PYTHONUTF8

command=${1:-}
shift || true
case "$command" in
  setup)
    /mnt/c/Windows/py.exe -3 -m venv "$venv"
    "$python" -m pip install --quiet pedalboard
    "$python" -c 'import pedalboard; print("pedalboard", pedalboard.__version__)'
    ;;
  pick)
    args=()
    while (($#)); do
      # --song のパスは Windows から見えるパスに直す
      if [[ $1 == --song ]]; then
        args+=(--song "$(wslpath -w "$(cd "$root" && realpath "$2")")")
        shift 2
      else
        args+=("$1")
        shift
      fi
    done
    "$python" "$(wslpath -w "$here/pick.py")" "${args[@]}"
    ;;
  render)
    song=${1:?song-id を指定してください}
    shift
    "$python" "$(wslpath -w "$here/render.py")" "$(wslpath -w "$root/export/$song.json")" "$@"
    ;;
  *)
    sed -n '2,6p' "$0" | sed 's/^# \?//'
    exit 1
    ;;
esac
