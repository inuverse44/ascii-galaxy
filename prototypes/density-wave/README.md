# Self-gravitating ASCII disk

Serve the published landing locally with `npx vite prototypes/density-wave --host 127.0.0.1 --port 5175 --strictPort` and open <http://127.0.0.1:5175/>. It is silent. The older grid version remains available for local development only.

Each ASCII character is an equal-mass star particle in a two-dimensional disk. The live disk has unit mass and uses full Plummer-softened pairwise forces, with softening 0.045. The spherical rigid Burkert halo has core radius 0.90 and encloses 2.5 disk masses inside the disk edge at radius 1.80. There is no gas, responsive halo, fitted galaxy, or imposed spiral. The kick–drift–kick integrator uses a fixed 1/240 time step.

The initial surface density is proportional to \((1-(R/1.80)^2)^4\) inside the disk edge. The initial prograde distribution is a function of energy within the prograde half-plane. Integrating that distribution over the half velocity plane recovers the prescribed surface density in the combined smooth disk and halo potential. Only the live particles and the halo contribute to the evolving force.

**Simulation settings** changes gravity or the ASCII count. Changing count resets the disk without changing its total mass. Changing gravity changes accelerations without rescaling velocities; zero lets stars coast. **Show dark matter halo** changes visibility only. The mist maps the projected halo density with a display contrast curve and fade and is off by default. Click or tap outside the panel, or press Escape, to close it.

Query parameters: `n`, `gravity`, `seed`, `still`, `measure`. Reproduce the disk retention and live/frozen angular measurements from the repository root:

```sh
node scripts/halo-bench.mjs 1 480 21
node scripts/halo-bench.mjs 7 480 21
node scripts/halo-bench.mjs 19 480 21
```

The default 480-star runs met the one-minute radial-distribution gates. These gates do not test spiral structure. The offline two-arm experiment on the English validation page used a different disk and a deliberately seeded instability.
