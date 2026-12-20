#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT HUP INT TERM
"${CXX:-c++}" -std=c++17 -O3 scripts/arm-replay/export.cpp -o "$work/mestel"
"$work/mestel" 65536 .08 145 241 1 active groove >"$work/active"
"$work/mestel" 65536 .08 145 241 1 frozen groove >"$work/frozen"
python3 - "$work" <<'PY'
import json
import pathlib
import sys

work = pathlib.Path(sys.argv[1])
target = pathlib.Path("prototypes/density-wave/validation/replay/frames.json")
series = {name: [json.loads(line) for line in (work / name).read_text().splitlines()]
          for name in ("active", "frozen")}
assert all(len(frame) == 65 for frames in series.values() for frame in frames)
assert [f[0] for f in series["active"]] == [f[0] for f in series["frozen"]]
target.write_text(json.dumps(series, separators=(",", ":")) + "\n")
PY
