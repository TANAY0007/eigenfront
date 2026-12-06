# EIGENFRONT (v3.1.2)
**Computational Exploration of Matter and Quantum Phenomena**

EIGENFRONT is an interactive 8-chapter physics simulation and visualization web suite built with modular vanilla ES6 JavaScript (`physics.js`, `orbital.worker.js`, `sim2d.js`, `sim3d.js`, `app.js`), HTML5 High-DPI Canvas, Web Workers, and optional Three.js WebGL scenes.

## Running Locally
ES6 modules and Web Workers require serving over HTTP/HTTPS (do not open via `file://`):
- **VS Code Live Server:** Right-click `index.html` and select **Open with Live Server**.
- **Python:** Run `python -m http.server 5500` in the project folder and open `http://localhost:5500`.

## Dependencies & Offline Scope
- **Local 2D & Physics Engine:** Runs locally once served over HTTP/Live Server, with Web Worker orbital sampling and a synchronous fallback if workers are unavailable.
- **3D WebGL & Fonts:** Three.js (`0.170.0`) and Google Fonts load from external CDNs when online; 3D stages show a graceful fallback notice if Three.js or WebGL is unavailable.

## Verification & Known Limitations
- Open **✓ Benchmarks** in the top bar to run the automated physics test suite (`29/29` tests).
- Real-browser WebGL frame rates, hardware performance, and offline behavior should be verified directly in your local browser environment.
- Models are educational single-particle / ideal approximations and are not a substitute for formal scientific certification.