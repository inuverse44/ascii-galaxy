# Sampling orbital phases
This is an exploratory numerical test, not the default web model. The initial local Gaussian velocity distribution matches approximate Jeans moments rather than an exact steady distribution function. Following the motivation in [Sellwood (2024)](https://arxiv.org/abs/2402.15435), we assign a random radial phase to each bound orbit in the smooth axisymmetric field while preserving its specific energy and angular momentum. The radial coordinate is distributed with weight proportional to $dr/|v_R|$, where $v_R^2=2(E-\Phi(R))-L_z^2/R^2$. The fixed azimuths and finite particle sample introduce sampling noise. The potential is reconstructed by integrating the interpolated smooth disk acceleration on its radial grid and adding the analytic halo and bulge potential. At the outer grid edge the construction matches the point-mass approximation; the last radial cell is approximate because the final acceleration node uses the exterior field. It is not a self-consistent distribution function in a live potential.

## Phase sampling in the current disk
All runs used 2,400 particles, gravity 1, step 1/240, and model time 51, with a 128-node mesh of radius 7.257142857142857 to retain nearly the original radial grid spacing across a larger domain. Seeds 7 and 19 had no initially unbound stars or sampled mesh exits. The 90% mass radius changes below are maximum absolute fractional excursions relative to each run's own initial radius.

| Force | Seed | Original | Phase mixed | Original / phase mixed coherent windows |
| --- | ---: | ---: | ---: | ---: |
| frozen smooth field | 7 | 7.9% | 1.9% | 0 / 0 |
| frozen smooth field | 19 | 8.4% | 1.6% | 0 / 0 |
| m=0 | 7 | 12.9% | 3.6% | 0 / 0 |
| m=0 | 19 | 12.9% | 3.9% | 0 / 0 |
| m=0,2 | 7 | 41.4% | 41.1% | 15 / 7 |
| m=0,2 | 19 | 46.8% | 28.4% | 7 / 11 |
| m=0,2,3,4 | 7 | 47.5% | 40.8% | 12 / 6 |
| m=0,2,3,4 | 19 | 46.8% | 37.2% | 0 / 3 |

After phase sampling, both initial 90% radii grew from approximately 1.37 to 1.44; the smaller subsequent excursions do not imply the original density profile was preserved. The approximate steady sampling suppresses early axisymmetric readjustment, but neither full live run meets the 15% retention limit.

```sh
node scripts/spiral-bench.mjs 2400 51 7,19 --steps-per-unit=240 --modes=0,2,3,4 --mesh-nr=128 --mesh-radius=7.257142857142857
node scripts/spiral-bench.mjs 2400 51 7,19 --steps-per-unit=240 --modes=0,2,3,4 --mesh-nr=128 --mesh-radius=7.257142857142857 --phase-mix
```

Repeat with `--modes=0` and `--modes=0,2`. The frozen case uses the same particles as its paired live case.

## An axisymmetric angular momentum deficit

A separate pilot uses a stronger rigid halo (enclosed mass 1.5 within radius 1.8), only harmonics 0 and 2, and a 65% peak rejection probability in a Gaussian deficit centered at specific angular momentum 1 with standard deviation 0.1. Four times the required stars are sampled from the original model, then the deficit is applied to the disk population before equal-mass subsampling and phase mixing. The fixed halo responds neither to the deficit nor to the stars; the target smooth disk field is not recomputed. This is an exploratory action/energy-space selection, not a self-consistent groove-mode benchmark or evidence that the deficit alone causes the observed pattern.

| Seed | Max R90 change | Max R95 growth | Outer fraction | Coherent windows | Max outside mesh |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 14.1% | 15.3% | 1.7% | 5 | 0 |
| 7 | 13.8% | 15.9% | 2.0% | 2 | 0 |
| 19 | 10.9% | 11.6% | 1.25% | 2 | 1 |
| 23 | 12.5% | 13.9% | 1.4% | 0 | 0 |

A zero-depth control with the same heavier halo and oversampling scheme yields 6.0% R90 excursion and 0 passing windows for seed 7, and 9.0% and 1 window for seed 19 (which also starts with a mesh exit). The comparison does not isolate a universal groove-driven mode. Seed 19 already has a particle outside the mesh at t=0 (its estimated apocenter is 21.8); it does not satisfy a clean numerical domain test. Rejecting initial orbits with energy above the effective potential at r=6.9 removes that problem, but seed 19 then has 0 passing windows at 10.9% R90 excursion. Adding m=3,4 to that same capped sample also gives 0 windows and 19.1% excursion. Seed 23 is a held-out failure of the coherence criterion despite passing disk retention. Even the passing windows last four model-time units; persistent arms for the entire minute are not established.

```sh
node scripts/spiral-bench.mjs 2400 51 1,7,19,23 --steps-per-unit=240 --modes=0,2 --halo-mass=1.5 --mesh-nr=128 --mesh-radius=7.257142857142857 --phase-mix --groove-depth=0.65 --groove-center=1.0
node scripts/spiral-bench.mjs 2400 51 19 --steps-per-unit=240 --modes=0,2 --halo-mass=1.5 --mesh-nr=128 --mesh-radius=7.257142857142857 --phase-mix --groove-depth=0.65 --groove-center=1.0 --orbit-cap=6.9
```

The zero-depth control uses the same first command with seeds `7,19` and `--groove-depth=0`.

The next step is a distribution function in orbital integrals or actions iterated against its own smooth density and potential, rather than selecting parameters to fit an individual seed. Compare the full set of harmonics to an axisymmetric control and retain the existing retention and coherence criteria.
