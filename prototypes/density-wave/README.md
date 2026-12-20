# Self-gravitating ASCII disk

Serve the published landing locally with `npx vite prototypes/density-wave --host 127.0.0.1 --port 5175 --strictPort` and open <http://127.0.0.1:5175/>. It is silent. The older grid version remains available for local development only.

Each ASCII character is an equal-mass star particle in a two-dimensional disk (default 2,400 stars, total mass 1). Self-gravity is computed with a Plummer-softened polar Fourier mesh (`polar-mesh.js`, modes $m = 0, 2, 3, 4$, softening $0.08$, 64 radial rings; $m = 1$ is omitted to prevent artificial dipole sloshing against a fixed halo center). The rigid background combines a spherical Burkert dark matter halo (core radius $0.75$, enclosing $0.80$ disk masses within $r = 1.80$) and a compact Plummer central bulge (mass $0.50$, scale $0.16$). There is no imposed spiral potential or prescribed spiral orbit. The kick–drift–kick integrator uses a fixed $1/240$ time step at playback rate $0.85$.

The active stellar disk uses a Zang-like 4th-power inner cutout ($r_{\text{in}} = 0.46$) and smooth outer taper ($r_{\text{edge}} = 2.0$) together with a small warm central bulge star population (8% of particles). Velocities are initialized from the Jeans asymmetric-drift equilibrium with mid-disk Toomre $Q \approx 1.22$ and an inner $Q$-barrier, placing the disk in the $m = 2$ swing-amplification regime ($X_2 \approx 1.7\text{–}2.3$) so grand-design two-armed spirals emerge spontaneously from self-gravity.

**Simulation settings** changes gravity or the ASCII count (32–4,096). Changing count resets the disk without changing its total mass. Changing gravity changes accelerations without rescaling velocities; zero lets stars coast. **Show dark matter halo** changes visibility only. The mist maps the projected Burkert halo density with a display contrast curve and fade and is off by default. Click or tap outside the panel, or press Escape, to close it.

Query parameters: `n`, `gravity`, `seed`, `still`, `measure`. Reproduce the live-vs-frozen two-arm emergence measurements from the repository root:

```sh
node scripts/spiral-bench.mjs 2400 28 1,7,19
```

The earlier direct-sum hot-disk benchmark (`scripts/halo-bench.mjs`) remains available for comparison.
