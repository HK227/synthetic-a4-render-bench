# Synthetic A4 render benchmark

Measures how long Inkscape takes to render a single A4 PDF from each of three generated SVG workloads. The fixtures contain fabricated shapes and text only; no uploaded inputs, external assets, or database are used. Target workloads are approximate, not a guarantee of application performance.

- Run unit tests: `node --test bench.test.mjs`.
- Container: build with the included Dockerfile. It uses Node.js 22, Inkscape, Poppler and Noto CJK fonts. Set `BENCH_TOKEN` at runtime to a fresh, random base64url secret (at least 43 characters). Do not commit the secret.
- `GET /health` checks process availability only. Authenticated `POST /bench/light`, `/bench/medium` and `/bench/heavy` accept no request body. They return timing, size, and A4 validation, not the generated PDF. Run one request at a time.
- Measure cold starts separately from PDF generation. Keep this test service only as long as needed for the benchmark.
