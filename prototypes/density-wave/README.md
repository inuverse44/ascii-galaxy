# Density-wave prototype (#21)

Star particles on kinematic density-wave orbits, drawn as characters every frame on a white canvas with no grid. Serve this directory over HTTP from the repository root with `npx vite prototypes/density-wave --host 127.0.0.1 --port 5175 --strictPort`, then open `http://127.0.0.1:5175/`. Query parameters: `speed` (time multiplier), `t` (start time in s), `still` (draw one frame), `n` (star count), `seed`, `twist`, `axis`.

- Each star moves on an ellipse (minor/major 0.7) whose orientation is 1.1 × ln(a / 0.05) plus the pattern angle, so the crowding of orbits draws two logarithmic-spiral arms. The pattern turns once in 8 minutes; each star runs round its ellipse at Ω(r) − Ωp, with Ω from a tangential-speed curve that rises in the core and approaches a flat outer speed (3 minutes at normalized radius 1). In the default visible disc stars are faster than the pattern and pass through arms; the assumed curve would reach corotation beyond the rendered disc. These are imposed kinematic orbits, not a self-gravitating simulation. The landing is silent; the older grid version still has optional audio in local development.
- A star's character, size, and ink come from its cell's count on a polar grid (24 rings × 48 sectors) compared with its ring's mean (shrunk toward the mean by 1.5 stars), plus e^(−r/0.15) for the centre.

With the server running, `node prototypes/density-wave/proto-measure.mjs` measures it with Playwright and writes stills to `shots/` (not committed). On 2026-10-29, on a loaded machine: 1440 × 900, 5,489 stars, draw median 5.9 ms (p95 9.6); 390 × 844, 2,500 stars, 2.5 ms (6.2); the same with the CPU 4× slower, 16.6 ms (20.9).

Known issues: the centre fills in black; outer-arm characters vary a lot in size.
