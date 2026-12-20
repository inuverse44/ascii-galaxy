# Self-gravitating ASCII disk

Serve the published landing locally with `npx vite prototypes/density-wave --host 127.0.0.1 --port 5175 --strictPort` and open <http://127.0.0.1:5175/>. It is silent. The older grid version remains available for local development only.

Each ASCII character represents one equal-mass particle in a plane. Pair interactions use Plummer softening of 0.045 in dimensionless disk units. A fixed axisymmetric contribution helps maintain the equilibrium disk; there is no imposed spiral or gas dynamics. The fixed-step kick–drift–kick integrator uses a step of 1/240. Rendering reads the particle positions without moving them.

Open **Simulation settings** to change gravity live or reset with a different ASCII count (32–768). The disk always has total mass 1. Changing gravity changes the Hamiltonian, so energy conservation checks apply to runs with fixed gravity, not while adjusting the slider. **Reset disk** starts over with the same seed and controls. **Pause** stops integration; reduced-motion mode shows a static disk. **Show fixed gravity field** draws contours of the fixed background potential without changing the dynamics. This overlay is off by default and is not a map of dark matter particles.

Query parameters: `n` (count), `gravity`, `seed`, `still`, `measure` (bounded frame timings). With the local server running, `node prototypes/density-wave/proto-measure.mjs` measures the visual entry point.

## Equilibrium disk check

The landing page evolves a finite sample from a prograde, energy-truncated distribution stationary in a smooth target potential. The solver retains real softened pair interactions at 25% of the original weight and uses an axisymmetric fixed residual for the remaining target force. The Gravity control acts on both terms. Changing it during a run changes acceleration without rescaling existing velocities. Starting at zero gravity preserves the ballistic mode.

At G=1 with 480 stars, the three tested seeds stayed within 15% of the initial 90%-mass radius through time 21. The acceptance check also limits growth of the 95%-mass radius to 25% and the fraction beyond 1.5 times the initial 90%-mass radius to 5%. The 128-star case did not pass; the check is not a claim about every slider setting or spiral-arm formation.

Run these commands from the repository root:

```sh
node scripts/equilibrium-bench.mjs 0.25
node scripts/equilibrium-bench.mjs 0.25 fine
node scripts/equilibrium-bench.mjs published
sh scripts/stage-pages.sh
mkdir -p /tmp/ascii-galaxy-results
BENCH_DIR=/tmp/ascii-galaxy-results node scripts/equilibrium-browser-check.mjs
```

The browser check uses Playwright Chromium, samples both desktop and phone widths, and requires at least 60 seconds and 5,040 actual integration steps per viewport.
