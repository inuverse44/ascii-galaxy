# ascii-galaxy

[ASCII Galaxy](https://inuverse44.github.io/ascii-galaxy/) is a silent, self-gravitating ASCII stellar disk in a modeled dark matter halo. The halo's projected density can be shown as a pale blue mist. The [two-arm benchmark](https://inuverse44.github.io/ascii-galaxy/validation/replay/) is a separate replay from a seeded offline simulation.

The published app lives in [`prototypes/density-wave/`](prototypes/density-wave/). The original white-background grid remains available in the local dev app (`npm run dev`); its audio is opt-in.

- Requirements: [docs/00-requirements.md](docs/00-requirements.md)
- Overview design (The Method): [docs/01-overview.md](docs/01-overview.md)
- Detailed design: [docs/02-detailed-design.md](docs/02-detailed-design.md)

```sh
npm install
npm run dev          # open the page; add ?seed=<integer> to the URL to see the same sky again
npm test             # unit tests (published disk + workflow checks)
npm run test:e2e     # browser tests via e2e + @e2e-dev/web (needs Chromium: npx @e2e-dev/web install chromium)
npm run check:workflows   # the workflow rules (R-21)
npm run screenshot -- <dir> [--seed <n>]   # PC and phone width screenshots (needs Playwright's Chromium)
```

## License

MIT
