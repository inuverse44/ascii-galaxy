#!/bin/sh
set -eu

source_dir=prototypes/density-wave
destination=${1:-pages}
mkdir -p "$destination/validation/replay"
cp "$source_dir/index.html" "$source_dir/proto.js" "$source_dir/model.js" "$source_dir/field-grid.js" "$source_dir/equilibrium.js" "$source_dir/halo.js" "$source_dir/polar-mesh.js" "$destination/"
cp "$source_dir/validation/index.html" "$source_dir/validation/linear-mode.png" "$destination/validation/"
cp "$source_dir/validation/replay/index.html" "$source_dir/validation/replay/replay.js" "$source_dir/validation/replay/frames.json" "$destination/validation/replay/"
