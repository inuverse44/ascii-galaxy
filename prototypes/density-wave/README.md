# Self-gravitating ASCII disk

Serve the published landing locally with `npx vite prototypes/density-wave --host 127.0.0.1 --port 5175 --strictPort` and open <http://127.0.0.1:5175/>. It is silent. The older grid version remains available for local development only.

Each ASCII character represents one equal-mass particle in a plane. Every pair contributes a Newtonian inverse-square force regularized with Plummer softening of 0.045 in dimensionless disk units. There is no fixed halo, prescribed spiral pattern, or forced stellar orbit. The softened particles model a stellar disk approximately; there is no gas dynamics or star formation, and a persistent density wave is not guaranteed.

The seeded initial positions sample a disk. Initial tangential speeds use the inward radial component of the sampled disk's own softened force at unit gravity, scaled by 0.93, not a spherical enclosed-mass law. This is deliberately not an equilibrium distribution. The fixed-step kick–drift–kick integrator uses a step of 1/240. Rendering measures current local density; it does not reposition particles.

Open **Simulation settings** to change gravity live or reset with a different ASCII count (32–768). The disk always has total mass 1. Changing gravity changes the Hamiltonian, so energy conservation checks apply to runs with fixed gravity, not while adjusting the slider. **Reset disk** starts over with the same seed and controls. **Pause** stops integration; reduced-motion mode shows a static disk.

Query parameters: `n` (count), `gravity`, `seed`, `still`, `measure` (bounded frame timings). With the local server running, `node prototypes/density-wave/proto-measure.mjs` measures the visual entry point.

In the default seed-1 run (480 particles) the mid-disk develops a strong
two-fold asymmetry by model time 4, while the same particles with gravity
set to zero disperse. For illustration, in the annulus 0.4–0.75 the
two-fold Fourier amplitude rises from 0.069 initially to 0.566 with gravity
on (114 particles still in the annulus), versus 0.102 with gravity off
(46 particles). This seeded transient is evidence that the interaction
changes the distribution, not that the feature is a stable spiral
density wave; a bar, clumping, shot noise, or shear can also contribute.
