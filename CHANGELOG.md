# Changelog

## v3.1.2 (5 December 2026)
- Added `solveRectangularScattering()` in `physics.js` and updated `renderTunnelingCanvas()` in `sim2d.js` to match boundary conditions across `E < V₀`, `E ≈ V₀`, and `E > V₀` on `[-0.8, +0.8] nm`.
- Added `getSchrodingerNormSummary()` and updated `updateSchrodUI()` to report full-state normalization alongside displayed-window probability.
- Preserved numeric formatting for numbers in `downloadCSV()` while protecting untrusted text fields (`=`, `+`, `-`, `@`).
- Preserved unrounded resonance peak precision and updated `APP_VERSION` to `3.1.2`.
- Added `README.md`, `SCIENCE.md`, and `CHANGELOG.md`.

## v3.1.1
- Fixed benchmark pass count calculation after all tests, Double-Slit canvas state balance, zero-value input blur handling, and Rutherford 3D disposal.