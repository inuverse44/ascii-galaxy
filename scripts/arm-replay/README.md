# Offline two-arm replay

Regenerate the committed snapshot asset with `sh scripts/arm-replay/generate.sh`.
Serve the checkout from its root with `python3 -m http.server 8091` and open
`http://localhost:8091/prototypes/density-wave/validation/replay/`. This
draft is intentionally not included in the Pages staging script.

The source is the benchmark's quiet-start 2D solver with its CSV reporter
replaced by a snapshot reporter. Both runs use 65,536 particles, seed 1,
a fixed step of 0.08 and a radial mesh of 241 nodes. Each frame stores
the elapsed time, then the real and imaginary parts of the normalized
azimuthal Fourier coefficient for m=2, in 32 half-open annuli of width 0.25
covering 2 ≤ R < 10. Coefficients are rounded to a precision of 10⁻⁵.
The renderer reconstructs only this measured component:
`2 Re(C₂ exp(-2 i φ))`. It does not interpolate in time or fit a parametric
spiral. Display colors saturate at ±0.16 fractional contrast in both runs.

A deliberately altered angular momentum distribution and a tiny azimuthal
seed initialize both runs. The halo is an effective part of the fixed
combined axisymmetric field, not a separate live halo population.
The pilot is validated for linear growth, not late nonlinear evolution.
`std::uniform_real_distribution` may cause small toolchain differences.
