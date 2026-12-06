// ============================================================================
// EIGENFRONT v3.1.1 — APPLICATION CONTROLLER, LAZY 3D LOADER, WORKER & UI SYNC
// ============================================================================

import {
  CODATA,
  U_TO_MEV,
  CHAMBER_GEOM,
  BEAM_SPECIES,
  clamp,
  computeMillikanModel,
  evaluateDeflectionTrajectory,
  computeRutherford,
  computeNuclearScale,
  computePhotoelectric,
  planckSpectralRadiance,
  rayleighJeansRadiance,
  computeBlackbodySummary,
  computePlanckQuanta,
  computeClassicalLarmorLifetime,
  evaluateLarmorDecayAtTime,
  computeRelativisticPhoton,
  computeBohrTransition,
  computeDeBroglieWavelength,
  computeHeisenberg,
  gaussianPDF,
  ORBITAL_SPECS,
  sampleOrbitalUnbiased,
  ELEMENTS_118,
  computeElectronicConfig,
  computeRectangularTunneling,
  computeDoubleBarrierTransmission,
  findNearestResonanceEnergy,
  evalSchrodingerState,
  computeDoubleSlitIntensity,
  runPhysicsBenchmarks,
  getSchrodingerNormSummary
} from './physics.js';

import {
  MillikanSim2D,
  DeflectionSim2D,
  PhotoelectricSim2D,
  renderPhotoelectricIVGraph,
  renderBlackbodyGraph,
  renderMaxwellDecayGraph,
  renderBohrEnergyDiagram,
  renderHeisenbergDualGraphs,
  renderOrbital2DDiagnostic,
  renderTunnelingCanvas,
  renderResonantCanvas,
  renderSchrodingerCanvas,
  DoubleSlitSim2D
} from './sim2d.js';

import {
  Dalton3D,
  Thomson3D,
  Rutherford3D,
  Maxwell3D,
  Bohr3D,
  DeBroglie3D,
  Orbital3D,
  init3DStage
} from './sim3d.js';

// Global runtime guards
window.addEventListener('error', (ev) => {
  console.error('EIGENFRONT Runtime Error:', ev.message || ev.error);
});
window.addEventListener('unhandledrejection', (ev) => {
  console.error('EIGENFRONT Async Error:', ev.reason);
});

const APP_VERSION = '3.1.2';

const $ = (id) => document.getElementById(id);
const setText = (id, text) => { const el = $(id); if (el) el.textContent = text; };
const setHTML = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
const on = (id, evt, fn) => { const el = $(id); if (el) el.addEventListener(evt, fn); return el; };

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function sanitizeTextField(val) {
  const str = String(val ?? '');
  return /^[=+\-@]/.test(str) ? `'${str}` : str;
}

function formatCsvCell(val, isUntrustedText = false) {
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return `"${String(val)}"`;
    return String(val);
  }
  const str = String(val ?? '');
  const cleaned = isUntrustedText ? sanitizeTextField(str) : str;
  return `"${cleaned.replace(/"/g, '""')}"`;
}

function downloadCSV(filename, rows, untrustedCols = new Set()) {
  const csv = rows
    .map((r) => r.map((v, idx) => formatCsvCell(v, untrustedCols.has(idx))).join(','))
    .join('\n');
  downloadFile(filename, csv, 'text/csv;charset=utf-8;');
}

function bindSyncedPair(sliderEl, numEl, min, max, onChange) {
  if (!sliderEl || !numEl) return;
  sliderEl.addEventListener('input', () => {
    const val = clamp(parseFloat(sliderEl.value), min, max);
    sliderEl.value = String(val);
    numEl.value = String(val);
    onChange(val);
  });
  numEl.addEventListener('input', () => {
    const raw = parseFloat(numEl.value);
    if (!Number.isFinite(raw)) return;
    const val = clamp(raw, min, max);
    sliderEl.value = String(val);
    onChange(val);
  });
  numEl.addEventListener('blur', () => {
    const raw = parseFloat(numEl.value);
    const val = clamp(Number.isFinite(raw) ? raw : min, min, max);
    numEl.value = String(val);
    sliderEl.value = String(val);
    onChange(val);
  });
}

// ============================================================================
// 1. CENTER-SCREEN STARTUP INTRO ANIMATION & LEARNING MODES
// ============================================================================
const introSplash = $('introSplash');
function dismissIntro() {
  if (!introSplash || introSplash.classList.contains('dismissed')) return;
  introSplash.classList.add('dismissed');
  setTimeout(() => { introSplash.style.display = 'none'; }, 700);
}
on('skipIntroBtn', 'click', dismissIntro);
setTimeout(dismissIntro, 2400);

// Learning Mode Toggle (Explore / Advanced)
const modeBtns = document.querySelectorAll('.mode-btn');
modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    modeBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.body.dataset.learningMode = btn.dataset.mode || 'advanced';
  });
});

// Collapsible Control Panels
document.querySelectorAll('.btn-collapse').forEach((btn) => {
  btn.addEventListener('click', () => {
    const box = btn.closest('.panel-box');
    if (!box) return;
    const collapsed = box.classList.toggle('collapsed');
    btn.textContent = collapsed ? '+' : '−';
  });
});

// ============================================================================
// 2. INSTANTIATE 2D ENGINES & LAZY 3D REGISTRY (NO 7 WEBGL CONTEXTS AT BOOT)
// ============================================================================
const millikanSim = $('millikanCanvas') ? new MillikanSim2D($('millikanCanvas')) : null;
const deflectionSim = $('deflectionCanvas') ? new DeflectionSim2D($('deflectionCanvas')) : null;
const photoSim = $('photoCanvas') ? new PhotoelectricSim2D($('photoCanvas')) : null;
const doubleSlitSim = $('doubleSlitCanvas') ? new DoubleSlitSim2D($('doubleSlitCanvas')) : null;

const photoIVCanvas = $('photoIVCanvas');
const bbCanvas = $('blackbodyCanvas');
const maxwellGraphCanvas = $('maxwellGraphCanvas');
const bohrEnergyCanvas = $('bohrEnergyCanvas');
const heisXCanvas = $('heisenbergXCanvas');
const heisPCanvas = $('heisenbergPCanvas');
const orbital2DCanvas = $('orbital2DCanvas');
const tunnelCanvas = $('tunnelCanvas');
const resonantCanvas = $('resonantCanvas');
const schrodCanvas = $('schrodCanvas');

const all2DCanvases = [
  millikanSim?.canvas,
  deflectionSim?.canvas,
  photoSim?.canvas,
  photoIVCanvas,
  bbCanvas,
  maxwellGraphCanvas,
  bohrEnergyCanvas,
  heisXCanvas,
  heisPCanvas,
  orbital2DCanvas,
  tunnelCanvas,
  resonantCanvas,
  schrodCanvas,
  doubleSlitSim?.canvas
].filter(Boolean);

// Lazy 3D instances created on demand when user visits that tab
const stages3D = {
  dalton3d: null,
  thomson3d: null,
  rutherford3d: null,
  maxwell3d: null,
  bohr3d: null,
  debroglie3d: null,
  orbital3d: null
};
const pending3D = {};

const factoryMap3D = {
  dalton3d: [Dalton3D, 'dalton3dContainer'],
  thomson3d: [Thomson3D, 'thomson3dContainer'],
  rutherford3d: [Rutherford3D, 'rutherford3dContainer'],
  maxwell3d: [Maxwell3D, 'maxwell3dContainer'],
  bohr3d: [Bohr3D, 'bohr3dContainer'],
  debroglie3d: [DeBroglie3D, 'debroglie3dContainer'],
  orbital3d: [Orbital3D, 'orbital3dContainer']
};

let lastOrbitalResult = null;

async function ensure3DStage(key) {
  if (stages3D[key]) return stages3D[key];
  if (pending3D[key]) return pending3D[key];
  const spec = factoryMap3D[key];
  if (!spec) return null;

  pending3D[key] = init3DStage(spec[0], spec[1]).then((inst) => {
    stages3D[key] = inst;
    delete pending3D[key];
    if (inst) {
      if (key === 'rutherford3d') {
        const p = getRutherfordParams();
        inst.launchParticle(p.Z, p.K_MeV, p.b_fm, 0x38bdf8);
      } else if (key === 'bohr3d') {
        const p = getBohrParams();
        inst.rebuildShells(p.mode, p.scaleMode, p.Z, p.ni, p.nf);
        inst.setInitialState(p.ni);
      } else if (key === 'orbital3d') {
        if (lastOrbitalResult) {
          inst.applyCloudBuffers(lastOrbitalResult.positions, lastOrbitalResult.colors, lastOrbitalResult.placed);
        } else {
          requestOrbitalCloud();
        }
      }
      inst.resize?.();
    }
    return inst;
  });
  return pending3D[key];
}

// ============================================================================
// 3. ACTIVE TAB STATE, BREADCRUMB & RESIZE HANDLER
// ============================================================================
let activeChapter = '1';
const activeSubtabs = {
  '1': 'millikan',
  '2': 'rutherford',
  '3': 'photoelectric',
  '4': 'main',
  '5': 'debroglie',
  '6': 'orbitals',
  '7': 'tunneling',
  '8': 'main'
};

const BREADCRUMB_MAP = {
  '1:millikan': 'CH 01 • SUBATOMIC DISCOVERY • MILLIKAN OIL DROP',
  '1:deflection': 'CH 01 • SUBATOMIC DISCOVERY • PARTICLE & RAY DEFLECTION',
  '1:dalton': 'CH 01 • SUBATOMIC DISCOVERY • DALTON 3D & SUBATOMIC REFERENCE',
  '2:rutherford': 'CH 02 • CLASSICAL & SCATTERING • RUTHERFORD 3D SCATTERING',
  '2:thomson': 'CH 02 • CLASSICAL & SCATTERING • THOMSON 3D MODEL',
  '2:scale': 'CH 02 • CLASSICAL & SCATTERING • ATOMIC & NUCLEAR SCALE',
  '3:photoelectric': 'CH 03 • QUANTUM REVOLUTION • PHOTOELECTRIC EFFECT & I-V',
  '3:blackbody': 'CH 03 • QUANTUM REVOLUTION • BLACKBODY RADIATION',
  '3:maxwell': 'CH 03 • QUANTUM REVOLUTION • MAXWELL 3D & LARMOR DECAY',
  '4:main': 'CH 04 • BOHR & SPECTRA • BOHR/SOMMERFELD 3D + SPECTROMETER',
  '5:debroglie': 'CH 05 • WAVES & UNCERTAINTY • DE BROGLIE 3D MATTER WAVES',
  '5:heisenberg': 'CH 05 • WAVES & UNCERTAINTY • HEISENBERG DUAL-AXIS GAUSSIANS',
  '6:orbitals': 'CH 06 • QUANTUM MODEL • 3D HYDROGENIC ORBITAL WORKBENCH',
  '6:aufbau': 'CH 06 • QUANTUM MODEL • 118-ELEMENT PERIODIC TABLE & EXCHANGE',
  '7:tunneling': 'CH 07 • QUANTUM DYNAMICS • 1D RECTANGULAR BARRIER TUNNELING',
  '7:resonant': 'CH 07 • QUANTUM DYNAMICS • RESONANT DOUBLE-BARRIER TUNNELING',
  '7:schrodinger': 'CH 07 • QUANTUM DYNAMICS • 1D SCHRÖDINGER EIGENSTATES',
  '8:main': 'CH 08 • QUANTUM INTERFERENCE • DOUBLE-SLIT EXPERIMENT'
};

function updateBreadcrumb() {
  const key = `${activeChapter}:${activeSubtabs[activeChapter] || 'main'}`;
  setText('activeBreadcrumb', BREADCRUMB_MAP[key] || `CHAPTER 0${activeChapter}`);
}

function resize2DCanvas(canvas) {
  if (!canvas || !canvas.parentElement) return;
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (rect.width > 0 && rect.height > 0) {
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

let bbHoverNormX = null;

function renderStaticForActiveTab() {
  const sub = activeSubtabs[activeChapter];
  if (activeChapter === '3' && sub === 'photoelectric') {
    if (photoIVCanvas) renderPhotoelectricIVGraph(photoIVCanvas, getPhotoParams());
  } else if (activeChapter === '3' && sub === 'blackbody') {
    if (bbCanvas) renderBlackbodyGraph(bbCanvas, getBlackbodyOpts());
  } else if (activeChapter === '3' && sub === 'maxwell') {
    if (maxwellGraphCanvas) renderMaxwellDecayGraph(maxwellGraphCanvas, maxwellPhysTime);
  } else if (activeChapter === '4') {
    const p = getBohrParams();
    if (bohrEnergyCanvas) renderBohrEnergyDiagram(bohrEnergyCanvas, p.Z, p.ni, p.nf, p.useReduced);
  } else if (activeChapter === '5' && sub === 'heisenberg') {
    renderHeisenbergDualGraphs(heisXCanvas, heisPCanvas, clamp(parseFloat($('sliderHeisDx')?.value ?? 0.8), 0.15, 3.0));
  } else if (activeChapter === '6' && sub === 'orbitals') {
    if (orbital2DCanvas) {
      renderOrbital2DDiagnostic(
        orbital2DCanvas,
        $('selectOrbital')?.value || '2s',
        $('selectOrb2DMode')?.value || 'radial',
        parseInt($('numOrbZ')?.value || '1', 10)
      );
    }
  } else if (activeChapter === '7' && sub === 'tunneling') {
    const p = getTunnelParams();
    if (tunnelCanvas) renderTunnelingCanvas(tunnelCanvas, p.E, p.V0, p.L, p.mass);
  } else if (activeChapter === '7' && sub === 'resonant') {
    const p = getResonantParams();
    if (resonantCanvas) renderResonantCanvas(resonantCanvas, p.E, p.V, p.b, p.w);
  } else if (activeChapter === '7' && sub === 'schrodinger') {
    const p = getSchrodParams();
    if (schrodCanvas) renderSchrodingerCanvas(schrodCanvas, p.model, p.n, p.L);
  }
}

function initActive3DIfNeeded() {
  const sub = activeSubtabs[activeChapter];
  if (activeChapter === '1' && sub === 'dalton') ensure3DStage('dalton3d');
  else if (activeChapter === '2' && sub === 'rutherford') ensure3DStage('rutherford3d');
  else if (activeChapter === '2' && sub === 'thomson') ensure3DStage('thomson3d');
  else if (activeChapter === '3' && sub === 'maxwell') ensure3DStage('maxwell3d');
  else if (activeChapter === '4') ensure3DStage('bohr3d');
  else if (activeChapter === '5' && sub === 'debroglie') ensure3DStage('debroglie3d');
  else if (activeChapter === '6' && sub === 'orbitals') ensure3DStage('orbital3d');
}

function handleResize() {
  all2DCanvases.forEach(resize2DCanvas);
  Object.values(stages3D).forEach((inst) => inst?.resize?.());
  renderStaticForActiveTab();
}

function switchToView(chapterId, subtabId = null) {
  const chBtn = document.querySelector(`.chapter-btn[data-chapter="${chapterId}"]`);
  if (!chBtn) return;
  document.querySelectorAll('.chapter-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.chapter-section').forEach((s) => s.classList.remove('active'));
  chBtn.classList.add('active');
  activeChapter = String(chapterId);
  const sec = $(`chapter-${activeChapter}`);
  if (sec) sec.classList.add('active');

  if (subtabId && sec) {
    const sBtn = sec.querySelector(`.subtab-btn[data-subtab="${subtabId}"]`);
    if (sBtn) {
      sec.querySelectorAll('.subtab-btn').forEach((b) => b.classList.remove('active'));
      sec.querySelectorAll('.subtab-content').forEach((c) => c.classList.remove('active'));
      sBtn.classList.add('active');
      activeSubtabs[activeChapter] = subtabId;
      const subEl = sec.querySelector(`#subtab-${subtabId}`);
      if (subEl) subEl.classList.add('active');
    }
  }
  updateBreadcrumb();
  initActive3DIfNeeded();
  requestAnimationFrame(() => handleResize());
}

document.querySelectorAll('.chapter-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchToView(btn.dataset.chapter));
});

document.querySelectorAll('.chapter-section').forEach((section) => {
  const chId = section.id.replace('chapter-', '');
  section.querySelectorAll('.subtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchToView(chId, btn.dataset.subtab));
  });
});

// ============================================================================
// 4. DRAWERS & MODALS (FOCUS-SAFE ACCESSIBILITY)
// ============================================================================
function wireOverlay(openId, closeId, overlayId, onOpen = null) {
  const overlay = $(overlayId);
  const openBtn = $(openId);
  const closeBtn = $(closeId);
  if (!overlay) return { close: () => {} };

  const open = () => {
    if (onOpen) onOpen();
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
  };
  const close = () => {
    if (overlay.contains(document.activeElement)) openBtn?.focus();
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  };

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  if (overlay.classList.contains('modal-backdrop')) {
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  }
  return { open, close };
}

const constOverlay = wireOverlay('openConstantsBtn', 'closeConstantsBtn', 'constantsDrawer');
const nbOverlay = wireOverlay('openNotebookBtn', 'closeNotebookBtn', 'notebookDrawer', renderNotebookUI);
const benchOverlay = wireOverlay('openBenchmarksBtn', 'closeBenchmarksBtn', 'benchmarkModal', renderBenchmarksModal);
const timelineOverlay = wireOverlay('openTimelineBtn', 'closeTimelineBtn', 'timelineModal', renderTimelineModal);
const challengeOverlay = wireOverlay('openChallengeBtn', 'closeChallengeBtn', 'challengeModal', renderChallengesModal);
const aboutOverlay = wireOverlay('openAboutBtn', 'closeAboutBtn', 'aboutModal');

// Unit Converters
function updateUnitConverters() {
  const ev = parseFloat($('convEv')?.value) || 0;
  if ($('convJ')) $('convJ').value = `${(ev * CODATA.e).toExponential(5)} J`;
  const ang = parseFloat($('convAng')?.value) || 0;
  if ($('convNm')) $('convNm').value = `${(ang * 0.1).toFixed(3)} nm`;
  const uVal = parseFloat($('convU')?.value) || 0;
  if ($('convMeV')) $('convMeV').value = `${(uVal * U_TO_MEV).toFixed(4)} MeV/c²`;
}
['convEv', 'convAng', 'convU'].forEach((id) => on(id, 'input', updateUnitConverters));
updateUnitConverters();

// Computational Benchmark Results Modal
function renderBenchmarksModal() {
  const container = $('benchmarkResults');
  if (!container) return;
  const report = runPhysicsBenchmarks();
  const allPass = report.passed === report.total;
  let html = `<div class="bench-summary ${allPass ? '' : 'has-fail'}">`;
  html += `COMPUTATIONAL BENCHMARK SUITE: ${report.passed} / ${report.total} TESTS PASSED`;
  html += `</div>`;

  report.results.forEach((r) => {
    const expStr = typeof r.expected === 'number' ? r.expected.toPrecision(5) : r.expected;
    const actStr = typeof r.actual === 'number' ? r.actual.toPrecision(5) : r.actual;
    const errStr = typeof r.expected === 'number' ? ` | Rel Err: ${(r.errRel * 100).toExponential(2)}% (Tol ≤ ${(r.tolRel * 100).toExponential(1)}%)` : '';
    html += `<div class="bench-row">`;
    html += `<div><strong>${r.name}</strong> <span class="muted">(${r.model})</span>`;
    html += `<span class="bench-detail">Expected: ${expStr} ${r.unit} | Computed: ${actStr} ${r.unit}${errStr}</span>`;
    html += `<span class="bench-detail">Source: ${r.source}</span></div>`;
    html += `<span class="bench-tag ${r.pass ? 'bench-pass' : 'bench-fail'}">${r.pass ? 'PASS' : 'FAIL'}</span>`;
    html += `</div>`;
  });
  container.innerHTML = html;
}

// Atomic Evolution Timeline Modal
const TIMELINE_DATA = [
  { year: '1808', title: 'John Dalton — Solid Sphere Atomic Theory', desc: 'Explained laws of definite and multiple proportions with indivisible elemental atoms.', ch: '1', sub: 'dalton' },
  { year: '1897–1904', title: 'J.J. Thomson — Electron Discovery & Plum Pudding', desc: 'Measured universal e/m of cathode rays, proving atoms contain lighter negative subparticles.', ch: '2', sub: 'thomson' },
  { year: '1900–1905', title: 'Planck & Einstein — Energy Quanta & Photons', desc: 'Resolved the blackbody UV catastrophe and explained the photoelectric threshold frequency.', ch: '3', sub: 'photoelectric' },
  { year: '1909–1913', title: 'Millikan & Fletcher — Charge Quantization', desc: 'Balanced oil droplets in an electric field, fixing e = 1.602 × 10⁻¹⁹ C.', ch: '1', sub: 'millikan' },
  { year: '1911', title: 'Ernest Rutherford — Nuclear Atom', desc: 'Large-angle α-scattering revealed a tiny dense nucleus surrounded by mostly empty space.', ch: '2', sub: 'rutherford' },
  { year: '1913–1916', title: 'Bohr & Sommerfeld — Quantized Orbits & Spectra', desc: 'Derived discrete hydrogenic emission/absorption lines and elliptical relativistic shells.', ch: '4', sub: null },
  { year: '1924–1927', title: 'de Broglie & Heisenberg — Matter Waves & Uncertainty', desc: 'Linked momentum to wavelength (λ = h/p) and established the Fourier limit σ_x·σ_p ≥ ħ/2.', ch: '5', sub: 'debroglie' },
  { year: '1926+', title: 'Erwin Schrödinger — Wave Mechanics & 3D Orbitals', desc: 'Replaced classical orbits with probability densities |ψ|², tunneling, and quantum interference.', ch: '6', sub: 'orbitals' }
];

function renderTimelineModal() {
  const list = $('timelineList');
  if (!list || list.childElementCount > 0) return;
  TIMELINE_DATA.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'timeline-item';
    card.innerHTML = `
      <div>
        <div class="mono accent" style="font-size:0.78rem;font-weight:700;">${item.year}</div>
        <strong style="font-size:0.94rem;">${item.title}</strong>
        <p class="muted" style="font-size:0.82rem;margin-top:3px;">${item.desc}</p>
      </div>
      <button class="btn-small" type="button">Open Lab →</button>
    `;
    card.querySelector('button').addEventListener('click', () => {
      timelineOverlay.close();
      switchToView(item.ch, item.sub);
    });
    list.appendChild(card);
  });
}

// Experimental Challenge Mode (Synthetic Unknowns)
const CHALLENGES = [
  {
    id: 'ch_millikan',
    title: 'Challenge 1: Unknown Oil Droplet Charge Count (n)',
    prompt: 'A mineral-oil droplet of mass m = 6.53 × 10⁻¹⁵ kg is suspended motionless in a downward field E = 10.00 × 10⁴ V/m (basic Stokes model, g = 9.80665 m/s²). How many excess electrons (integer n) are on the droplet?',
    hint: 'Use n = mg / (eE).',
    answer: 4,
    tol: 0.05,
    unit: 'electrons',
    explain: 'mg / (eE) = (6.53e-15 × 9.80665) / (1.60218e-19 × 1e5) ≈ 4.00 electrons.'
  },
  {
    id: 'ch_photo',
    title: 'Challenge 2: Identify Metal Work Function (φ)',
    prompt: 'Illuminating a clean metal cathode with λ = 300 nm UV light requires a stopping potential V₀ = 1.85 V to halt photocurrent. Find the metal work function φ in eV.',
    hint: 'Compute photon energy E = 1239.84 / 300 eV, then subtract eV₀.',
    answer: 2.28,
    tol: 0.06,
    unit: 'eV',
    explain: 'hν ≈ 4.133 eV; φ = hν − K_max = 4.133 − 1.85 ≈ 2.28 eV (Sodium).'
  },
  {
    id: 'ch_ruth',
    title: 'Challenge 3: Deduce Target Nuclear Charge (Z)',
    prompt: 'A 5.50 MeV α-particle fired head-on (b = 0) toward an unknown foil nucleus stops at a closest approach r₀ = 24.61 fm. Determine the atomic number Z.',
    hint: 'Use Z = (K · r₀) / (2 · k_e · e²) with k_e·e² ≈ 1.440 MeV·fm.',
    answer: 47,
    tol: 0.5,
    unit: 'protons (Ag)',
    explain: 'Z = (5.50 × 24.61) / (2 × 1.440) ≈ 47 (Silver, Ag).'
  },
  {
    id: 'ch_bohr',
    title: 'Challenge 4: Hydrogen Balmer Transition Upper Shell (n_i)',
    prompt: 'A hydrogen atom (Z = 1) emits a visible photon of wavelength λ ≈ 486.0 nm ending in the n_f = 2 shell. What was the initial shell n_i?',
    hint: 'Use 1/λ = R_∞ (1/4 − 1/n_i²) or test Balmer transitions in Chapter 4.',
    answer: 4,
    tol: 0.05,
    unit: 'shell',
    explain: '4 → 2 (Balmer-β) emits 486.01 nm in the ideal infinite-mass Rydberg model.'
  }
];

function renderChallengesModal() {
  const body = $('challengeBody');
  if (!body || body.childElementCount > 0) return;
  CHALLENGES.forEach((ch) => {
    const card = document.createElement('div');
    card.className = 'challenge-card';
    card.innerHTML = `
      <div>
        <strong style="color:#ffffff;">${ch.title}</strong>
        <p style="font-size:0.84rem;color:#cbd5e1;margin-top:4px;">${ch.prompt}</p>
      </div>
      <div class="challenge-input-row">
        <input type="number" step="any" class="sync-num" style="width:120px;text-align:left;" placeholder="Value" aria-label="${ch.title}" />
        <span class="mono muted" style="font-size:0.78rem;">${ch.unit}</span>
        <button class="btn-primary" type="button">Check</button>
        <button class="btn-small" type="button">Hint</button>
      </div>
      <div class="challenge-feedback"></div>
    `;
    const input = card.querySelector('input');
    const [checkBtn, hintBtn] = card.querySelectorAll('button');
    const fb = card.querySelector('.challenge-feedback');

    checkBtn.addEventListener('click', () => {
      const val = parseFloat(input.value);
      if (!Number.isFinite(val)) {
        fb.style.color = '#fbbf24';
        fb.textContent = 'Enter a numerical answer first.';
        return;
      }
      if (Math.abs(val - ch.answer) <= ch.tol) {
        fb.style.color = '#34d399';
        fb.textContent = `✓ Correct! ${ch.explain}`;
      } else {
        fb.style.color = '#f87171';
        fb.textContent = `✕ Not quite (${val}). Try again or click Hint.`;
      }
    });
    hintBtn.addEventListener('click', () => {
      fb.style.color = '#7dd3fc';
      fb.textContent = `Hint: ${ch.hint}`;
    });
    body.appendChild(card);
  });
}

// Scientific Research Notebook (LocalStorage + JSON/CSV Export)
const NB_KEY = 'eigenfront_notebook_v3';
function loadNotebook() {
  try { return JSON.parse(localStorage.getItem(NB_KEY) || '[]'); }
  catch { return []; }
}
function saveNotebook(entries) {
  try { localStorage.setItem(NB_KEY, JSON.stringify(entries)); } catch {}
}

function logExperimentToNotebook(simKey) {
  const entries = loadNotebook();
  const note = ($('notebookNoteInput')?.value || '').trim();
  const timestamp = new Date().toISOString();
  let summary = '';

  if (simKey === 'millikan') {
    const p = getMillikanParams();
    const m = computeMillikanModel(p.E_1e4, p.m_1e15, p.n, p.advanced);
    summary = `E=${p.E_1e4}e4 V/m, m=${p.m_1e15}e-15 kg, n=${p.n} → v_∞=${m.vTerminal_mms.toFixed(4)} mm/s (${m.status})`;
  } else if (simKey === 'deflection') {
    const p = getDeflectionParams();
    summary = `Beam=${p.beam}, E=${p.E_kVm} kV/m, v=${p.v_1e7}e7 m/s`;
  } else if (simKey === 'rutherford3d') {
    const p = getRutherfordParams();
    const r = computeRutherford(p.Z, p.K_MeV, p.b_fm);
    summary = `Z=${p.Z}, K=${p.K_MeV} MeV, b=${p.b_fm} fm → θ=${r.thetaDeg.toFixed(1)}°, r_min=${r.rMin.toFixed(2)} fm`;
  } else if (simKey === 'photoelectric') {
    const p = getPhotoParams();
    const pe = computePhotoelectric(p.phi_eV, p.lambda_nm, p.V_collector, p.flux);
    summary = `φ=${p.phi_eV} eV, λ=${p.lambda_nm} nm, Flux=${p.flux}%, V_c=${p.V_collector} V → I=${pe.current_uA.toFixed(2)} μA`;
  } else if (simKey === 'blackbody') {
    const o = getBlackbodyOpts();
    const s = computeBlackbodySummary(o.T_K);
    summary = `T=${o.T_K} K → λ_max=${s.peakLam_nm.toFixed(1)} nm, M=${(s.exitance_W_m2 / 1e6).toFixed(2)} MW/m²`;
  } else if (simKey === 'bohr3d') {
    const p = getBohrParams();
    const tr = computeBohrTransition(p.Z, p.ni, p.nf, p.useReduced);
    summary = `Z=${p.Z}, ${p.ni}→${p.nf} (${tr.process}) → λ=${tr.lambda_nm.toFixed(2)} nm, |ΔE|=${tr.deltaE_eV.toFixed(3)} eV`;
  } else if (simKey === 'heisenberg') {
    const sx = clamp(parseFloat($('sliderHeisDx')?.value ?? 0.8), 0.15, 3.0);
    const h = computeHeisenberg(sx);
    summary = `σ_x=${sx.toFixed(2)} Å → σ_p=${h.sigmaP_SI.toExponential(2)} N·s`;
  } else if (simKey === 'tunneling') {
    const p = getTunnelParams();
    const t = computeRectangularTunneling(p.E, p.V0, p.L, p.mass);
    summary = `E=${p.E} eV, V₀=${p.V0} eV, L=${p.L} nm → T=${(t.T * 100).toFixed(2)}%`;
  } else if (simKey === 'resonant') {
    const p = getResonantParams();
    const r = computeDoubleBarrierTransmission(p.E, p.V, p.b, p.w);
    summary = `E=${p.E} eV, V=${p.V} eV, b=${p.b} nm, w=${p.w} nm → T=${(r.T * 100).toFixed(2)}%`;
  }

  entries.unshift({ simKey, timestamp, summary, note, version: APP_VERSION });
  saveNotebook(entries.slice(0, 60));
  if ($('notebookNoteInput')) $('notebookNoteInput').value = '';
  nbOverlay.open();
}

function renderNotebookUI() {
  const box = $('notebookEntries');
  if (!box) return;
  box.innerHTML = '';
  const entries = loadNotebook();
  if (entries.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.style.fontSize = '0.82rem';
    empty.textContent = 'No logged experiments yet. Click Log inside any lab toolbar to record a snapshot.';
    box.appendChild(empty);
    return;
  }
  entries.forEach((e) => {
    const card = document.createElement('div');
    card.className = 'nb-entry';

    const head = document.createElement('div');
    head.className = 'nb-entry-head';
    const left = document.createElement('span');
    left.textContent = `${String(e.simKey).toUpperCase()} (v${e.version || '3.1'})`;
    const right = document.createElement('span');
    right.textContent = `${String(e.timestamp).slice(11, 19)} UTC`;
    head.append(left, right);

    const sumEl = document.createElement('div');
    sumEl.className = 'mono';
    sumEl.style.fontSize = '0.75rem';
    sumEl.style.color = '#e2e8f0';
    sumEl.textContent = e.summary || '';

    card.append(head, sumEl);
    if (e.note) {
      const noteEl = document.createElement('div');
      noteEl.style.marginTop = '4px';
      noteEl.style.color = '#fcd34d';
      noteEl.style.fontSize = '0.78rem';
      noteEl.textContent = `Note: ${e.note}`;
      card.appendChild(noteEl);
    }
    box.appendChild(card);
  });
}

on('nbExportJsonBtn', 'click', () => {
  downloadFile('eigenfront-notebook.json', JSON.stringify(loadNotebook(), null, 2), 'application/json');
});
on('nbExportCsvBtn', 'click', () => {
  const rows = [['timestamp', 'experiment', 'summary', 'note']];
  loadNotebook().forEach((e) => rows.push([e.timestamp, e.simKey, e.summary, e.note || '']));
  downloadCSV('eigenfront-notebook.csv', rows,new Set([3]));
});
on('nbClearBtn', 'click', () => { saveNotebook([]); renderNotebookUI(); });

// ============================================================================
// 5. CHAPTER 1: MILLIKAN & DEFLECTION
// ============================================================================
function getMillikanParams() {
  return {
    E_1e4: clamp(parseFloat($('sliderE')?.value ?? 0), 0, 65),
    m_1e15: clamp(parseFloat($('sliderM')?.value ?? 4.9), 0.5, 10.0),
    n: Math.round(clamp(parseFloat($('sliderN')?.value ?? 3), 1, 15)),
    speedMult: clamp(parseFloat($('sliderMillikanSpeed')?.value ?? 6), 1, 20),
    advanced: Boolean($('checkMillikanAdv')?.checked)
  };
}

function updateMillikanUI(contactState = null) {
  const p = getMillikanParams();
  const d = computeMillikanModel(p.E_1e4, p.m_1e15, p.n, p.advanced);

  setText('readoutMg', `${(d.mgEff * 1e14).toFixed(2)} × 10⁻¹⁴ N`);
  setText('readoutQe', `${(d.Fe * 1e14).toFixed(2)} × 10⁻¹⁴ N`);
  const vy_mms = (millikanSim?.vy_ms ?? d.vTerminal) * 1e3;
  setText('readoutVel', `${vy_mms >= 0 ? '+' : ''}${vy_mms.toFixed(4)} mm/s`);

  const stEl = $('readoutStatus');
  if (stEl) {
    stEl.textContent = contactState || d.status;
    stEl.className = `metric-value ${d.relDiff < 0.005 && !contactState ? 'status-ok' : 'status-warn'}`;
  }

  setText('calcQ', `−${(d.n * CODATA.e * 1e19).toFixed(3)} × 10⁻¹⁹ C`);
  setText('calcEbal', `${d.E_bal_1e4.toFixed(3)} × 10⁴ V/m`);
  setText('calcVterm', `${d.vTerminal_mms >= 0 ? '+' : ''}${d.vTerminal_mms.toFixed(4)} mm/s`);
  setText('calcRadius', `${d.radius_um.toFixed(3)} μm`);
  setText('calcMillikanTime', `${(millikanSim?.elapsedPhys_s ?? 0).toFixed(2)} s`);

  const warn = $('millikanLimitWarn');
  if (warn) {
    if (d.E_bal_1e4 > 65) {
      warn.style.display = 'block';
      warn.textContent = `⚠ Balance field (${d.E_bal_1e4.toFixed(2)} × 10⁴ V/m) exceeds maximum instrument setting (65 × 10⁴ V/m). Increase excess electrons n or decrease mass m.`;
    } else {
      warn.style.display = 'none';
    }
  }
}

bindSyncedPair($('sliderE'), $('numE'), 0, 65, () => updateMillikanUI());
bindSyncedPair($('sliderM'), $('numM'), 0.5, 10.0, () => updateMillikanUI());
bindSyncedPair($('sliderN'), $('numN'), 1, 15, () => updateMillikanUI());
bindSyncedPair($('sliderMillikanSpeed'), $('numMillikanSpeed'), 1, 20, () => updateMillikanUI());
on('checkMillikanAdv', 'change', () => updateMillikanUI());

on('autoBalanceBtn', 'click', () => {
  const p = getMillikanParams();
  const d = computeMillikanModel(p.E_1e4, p.m_1e15, p.n, p.advanced);
  const clampedE = clamp(d.E_bal_1e4, 0, 65);
  if ($('sliderE') && $('numE')) {
    $('sliderE').value = clampedE.toFixed(2);
    $('numE').value = clampedE.toFixed(2);
  }
  if (millikanSim && d.E_bal_1e4 <= 65) millikanSim.vy_ms = 0;
  updateMillikanUI();
});

on('presetMillikan1', 'click', () => {
  if ($('sliderN') && $('numN')) { $('sliderN').value = '1'; $('numN').value = '1'; }
  if ($('sliderM') && $('numM')) { $('sliderM').value = '1.6'; $('numM').value = '1.6'; }
  if ($('sliderE') && $('numE')) { $('sliderE').value = '0'; $('numE').value = '0'; }
  millikanSim?.reset();
  updateMillikanUI();
});
on('presetMillikan5', 'click', () => {
  if ($('sliderN') && $('numN')) { $('sliderN').value = '5'; $('numN').value = '5'; }
  if ($('sliderM') && $('numM')) { $('sliderM').value = '4.9'; $('numM').value = '4.9'; }
  if ($('sliderE') && $('numE')) { $('sliderE').value = '0'; $('numE').value = '0'; }
  millikanSim?.reset();
  updateMillikanUI();
});
updateMillikanUI();

// 1B Deflection
function getDeflectionParams() {
  return {
    beam: $('beamSelect')?.value || 'all',
    scaleMode: $('deflectionScaleMode')?.value || 'true',
    E_kVm: clamp(parseFloat($('sliderField')?.value ?? 5.0), -25, 25),
    v_1e7: clamp(parseFloat($('sliderBeamV')?.value ?? 2.5), 0.5, 6.0)
  };
}

function updateDeflectionUI() {
  const p = getDeflectionParams();
  const v = p.v_1e7 * 1e7;
  const keE_keV = (0.5 * CODATA.me * v * v) / (CODATA.e * 1e3);
  const keP_MeV = (0.5 * CODATA.mp * v * v) / (CODATA.e * 1e6);
  const sampleSpecies = p.beam === 'all' ? 'cathode' : p.beam;
  const endPt = evaluateDeflectionTrajectory(sampleSpecies, p.E_kVm, p.v_1e7, CHAMBER_GEOM.xExit_m);

  setText('beamKeE', `${keE_keV.toFixed(2)} keV`);
  setText('beamKeP', `${keP_MeV.toFixed(2)} MeV`);
  setText('beamGamma', endPt.gammaRel.toFixed(4));

  const warn = $('deflectionRelWarn');
  if (warn) {
    if (v / CODATA.c > 0.1) {
      warn.style.display = 'block';
      warn.textContent = `⚠ Nonrelativistic Note: v/c = ${(v / CODATA.c).toFixed(2)} (γ = ${endPt.gammaRel.toFixed(3)}). Relativistic mass increase slightly reduces actual curvature.`;
    } else {
      warn.style.display = 'none';
    }
  }

  if (p.beam === 'all') {
    setText('beamName', 'All 4 Species');
    setText('beamQm', 'e⁻ > ¹H⁺ > α | γ=0/0');
    setText('beamExitY', `e⁻: ${(endPt.exitY_m * 1e3).toFixed(2)} mm`);
    setText('beamDir', endPt.collided ? 'e⁻ HIT PLATE' : 'Clear Plate Exit');
  } else {
    const sp = BEAM_SPECIES[p.beam];
    setText('beamName', sp.name);
    setText('beamQm', sp.qm === null ? 'Undefined (0/0)' : `${sp.qm.toExponential(3)} C/kg`);
    setText('beamExitY', `${(endPt.y_m * 1e3).toFixed(3)} mm`);
    setText('beamDir', endPt.collided ? 'PLATE COLLISION' : (p.E_kVm === 0 || sp.qm === null ? 'Straight (y = 0)' : 'Clear Exit'));
  }
}

bindSyncedPair($('sliderField'), $('numField'), -25, 25, () => { deflectionSim?.firePulse(); updateDeflectionUI(); });
bindSyncedPair($('sliderBeamV'), $('numBeamV'), 0.5, 6.0, () => { deflectionSim?.firePulse(); updateDeflectionUI(); });
on('beamSelect', 'change', () => { deflectionSim?.firePulse(); updateDeflectionUI(); });
on('deflectionScaleMode', 'change', () => { deflectionSim?.firePulse(); updateDeflectionUI(); });
on('fireRayBtn', 'click', () => deflectionSim?.firePulse());
updateDeflectionUI();

// ============================================================================
// 6. CHAPTER 2: RUTHERFORD & ATOMIC/NUCLEAR SCALE
// ============================================================================
function getRutherfordParams() {
  return {
    Z: parseInt($('selectRuthZ')?.value || '79', 10),
    K_MeV: clamp(parseFloat($('sliderRuthK')?.value ?? 5.5), 1.5, 20.0),
    b_fm: clamp(parseFloat($('sliderRuthB')?.value ?? 40), 0, 150)
  };
}

function updateRutherfordUI() {
  const p = getRutherfordParams();
  const r = computeRutherford(p.Z, p.K_MeV, p.b_fm);
  setText('ruthR0', `${r.r0.toFixed(2)} fm`);
  setText('ruthRmin', `${r.rMin.toFixed(2)} fm`);
  setText('ruthTheta', `${r.thetaDeg.toFixed(1)}°`);
  setText('ruthType', `±${r.extentFm.toFixed(0)} fm • ${r.regime}`);
  setText('ruthEcc', r.eccentricity.toFixed(2));
  setText('ruthAngMom', `${(r.L_angMom * 1e34).toFixed(2)} × 10⁻³⁴ J·s`);
  setText('ruthUmin', `${r.U_at_rMin_MeV.toFixed(2)} MeV`);
  setText('ruthKmin', `${r.K_at_rMin_MeV.toFixed(2)} MeV`);
}

bindSyncedPair($('sliderRuthK'), $('numRuthK'), 1.5, 20.0, updateRutherfordUI);
bindSyncedPair($('sliderRuthB'), $('numRuthB'), 0, 150, updateRutherfordUI);
on('selectRuthZ', 'change', updateRutherfordUI);

on('ruthFireBtn', 'click', async () => {
  const inst = await ensure3DStage('rutherford3d');
  const p = getRutherfordParams();
  inst?.launchParticle(p.Z, p.K_MeV, p.b_fm, 0x38bdf8);
});
on('ruthHeadOnBtn', 'click', async () => {
  if ($('sliderRuthB') && $('numRuthB')) { $('sliderRuthB').value = '0'; $('numRuthB').value = '0'; }
  updateRutherfordUI();
  const inst = await ensure3DStage('rutherford3d');
  inst?.reset();
  const p = getRutherfordParams();
  inst?.launchParticle(p.Z, p.K_MeV, 0, 0xfbbf24);
});
on('ruth90Btn', 'click', async () => {
  const p = getRutherfordParams();
  const r = computeRutherford(p.Z, p.K_MeV, 0);
  const b90 = clamp(r.r0 / 2, 0, 150);
  if ($('sliderRuthB') && $('numRuthB')) { $('sliderRuthB').value = b90.toFixed(1); $('numRuthB').value = b90.toFixed(1); }
  updateRutherfordUI();
  const inst = await ensure3DStage('rutherford3d');
  inst?.reset();
  inst?.launchParticle(p.Z, p.K_MeV, b90, 0x34d399);
});
on('ruthSprayBtn', 'click', async () => {
  const inst = await ensure3DStage('rutherford3d');
  inst?.reset();
  const p = getRutherfordParams();
  [10, 28, 55, 90, 130].forEach((bVal, idx) => {
    const pal = [0xf87171, 0xfbbf24, 0x38bdf8, 0x34d399, 0xa78bfa];
    inst?.launchParticle(p.Z, p.K_MeV, bVal, pal[idx % pal.length]);
  });
});
updateRutherfordUI();

// 2C Nuclear Scale
function updateScaleUI() {
  const A = Math.round(clamp(parseFloat($('sliderScaleA')?.value ?? 197), 1, 238));
  const rAtom = clamp(parseFloat($('sliderAtomRef')?.value ?? 1.44), 0.5, 2.6);
  const sc = computeNuclearScale(A, rAtom);

  setText('scaleNucR', `${sc.R_fm.toFixed(2)} fm`);
  setText('scaleRadRatio', `${Math.round(sc.radRatio).toLocaleString()}×`);
  setText('scaleVolRatio', `${sc.volRatio.toExponential(2)}`);
  setText('scaleNucRho', `${sc.rho.toExponential(2)} kg/m³`);
  setText('scaleZoomLabel', `Assumed R_atom = ${rAtom.toFixed(2)} Å`);
  const stadiumM = (0.01 * sc.radRatio).toFixed(0);
  setText('scaleAnalogyText', `If this A=${A} nucleus (${sc.R_fm.toFixed(2)} fm) were a 1 cm marble, the ${rAtom.toFixed(2)} Å electron cloud would span ~${stadiumM} m.`);
  if ($('nucleusDot')) $('nucleusDot').style.transform = `scale(${0.65 + Math.cbrt(A) * 0.24})`;
}

bindSyncedPair($('sliderScaleA'), $('numScaleA'), 1, 238, updateScaleUI);
bindSyncedPair($('sliderAtomRef'), $('numAtomRef'), 0.5, 2.6, updateScaleUI);
const setScalePreset = (a, ra) => {
  if ($('sliderScaleA') && $('numScaleA')) { $('sliderScaleA').value = String(a); $('numScaleA').value = String(a); }
  if ($('sliderAtomRef') && $('numAtomRef')) { $('sliderAtomRef').value = String(ra); $('numAtomRef').value = String(ra); }
  updateScaleUI();
};
on('presetScaleH', 'click', () => setScalePreset(1, 0.53));
on('presetScaleC', 'click', () => setScalePreset(12, 0.70));
on('presetScaleAu', 'click', () => setScalePreset(197, 1.44));
on('presetScaleU', 'click', () => setScalePreset(238, 1.56));
updateScaleUI();

// ============================================================================
// 7. CHAPTER 3: PHOTOELECTRIC, BLACKBODY & MAXWELL
// ============================================================================
function getPhotoParams() {
  return {
    phi_eV: parseFloat($('selectMetal')?.value || '2.28'),
    lambda_nm: clamp(parseFloat($('sliderPhotoLam')?.value ?? 350), 150, 750),
    flux: clamp(parseFloat($('sliderPhotoInt')?.value ?? 65), 0, 100),
    V_collector: clamp(parseFloat($('sliderPhotoV')?.value ?? 1.5), -6, 6)
  };
}

function updatePhotoUI() {
  const p = getPhotoParams();
  const pe = computePhotoelectric(p.phi_eV, p.lambda_nm, p.V_collector, p.flux);

  setText('photoE', `${pe.photonE_eV.toFixed(2)} eV`);
  setText('photoKmax', pe.aboveThreshold ? `${pe.kMax_eV.toFixed(2)} eV` : 'No emission');
  setText('photoV0', pe.aboveThreshold ? `${pe.V0.toFixed(2)} V` : 'No emission');
  setText('photoCurrent', `${pe.current_uA.toFixed(2)} μA`);
  setText('photoLam0', `${pe.lam0_nm.toFixed(1)} nm`);
  setText('photoFreq', `${pe.freq.toExponential(3)} Hz`);
  setText('photoEmitStatus', pe.emitLabel);

  if (photoIVCanvas && activeChapter === '3' && activeSubtabs['3'] === 'photoelectric') {
    renderPhotoelectricIVGraph(photoIVCanvas, p);
  }
}

bindSyncedPair($('sliderPhotoLam'), $('numPhotoLam'), 150, 750, updatePhotoUI);
bindSyncedPair($('sliderPhotoInt'), $('numPhotoInt'), 0, 100, updatePhotoUI);
bindSyncedPair($('sliderPhotoV'), $('numPhotoV'), -6, 6, updatePhotoUI);
on('selectMetal', 'change', updatePhotoUI);

on('presetPhotoUV', 'click', () => {
  if ($('sliderPhotoLam') && $('numPhotoLam')) { $('sliderPhotoLam').value = '250'; $('numPhotoLam').value = '250'; }
  if ($('sliderPhotoInt') && $('numPhotoInt')) { $('sliderPhotoInt').value = '75'; $('numPhotoInt').value = '75'; }
  if ($('sliderPhotoV') && $('numPhotoV')) { $('sliderPhotoV').value = '2.0'; $('numPhotoV').value = '2.0'; }
  updatePhotoUI();
});
on('presetPhotoStop', 'click', () => {
  const p = getPhotoParams();
  const pe = computePhotoelectric(p.phi_eV, p.lambda_nm, 0, p.flux);
  const vStop = clamp(-pe.V0, -6, 6);
  if ($('sliderPhotoV') && $('numPhotoV')) { $('sliderPhotoV').value = vStop.toFixed(2); $('numPhotoV').value = vStop.toFixed(2); }
  updatePhotoUI();
});
on('presetPhotoCutoff', 'click', () => {
  if ($('sliderPhotoLam') && $('numPhotoLam')) { $('sliderPhotoLam').value = '680'; $('numPhotoLam').value = '680'; }
  if ($('sliderPhotoInt') && $('numPhotoInt')) { $('sliderPhotoInt').value = '100'; $('numPhotoInt').value = '100'; }
  updatePhotoUI();
});
on('presetPhotoZero', 'click', () => {
  if ($('sliderPhotoInt') && $('numPhotoInt')) { $('sliderPhotoInt').value = '0'; $('numPhotoInt').value = '0'; }
  photoSim?.reset();
  updatePhotoUI();
});
updatePhotoUI();

// 3B Blackbody
function getBlackbodyOpts() {
  return {
    T_K: clamp(parseFloat($('sliderBBTemp')?.value ?? 5778), 1500, 10000),
    maxLam_nm: clamp(parseFloat($('sliderBBMaxLam')?.value ?? 2000), 1000, 4000),
    scaleMode: $('selectBBScale')?.value || 'linear',
    showOverlays: Boolean($('checkBBCompare')?.checked),
    hoverNormX: bbHoverNormX
  };
}

function updateBlackbodyUI() {
  const opts = getBlackbodyOpts();
  const sum = computeBlackbodySummary(opts.T_K);
  setText('bbTempRead', `${opts.T_K.toFixed(0)} K`);
  setText('bbPeakLam', `${sum.peakLam_nm.toFixed(1)} nm`);
  setText('bbPower', `${(sum.exitance_W_m2 / 1e6).toFixed(2)} MW/m²`);
  setText('bbPeakRad', `${sum.peakRadiance.toFixed(2)} kW/sr·m²·nm`);
  setHTML('bbColorName', `<span class="color-swatch" style="background:${sum.approxColor};"></span>${sum.glowLabel}`);
  if (bbCanvas && activeChapter === '3' && activeSubtabs['3'] === 'blackbody') {
    renderBlackbodyGraph(bbCanvas, opts);
  }
}

bindSyncedPair($('sliderBBTemp'), $('numBBTemp'), 1500, 10000, updateBlackbodyUI);
bindSyncedPair($('sliderBBMaxLam'), $('numBBMaxLam'), 1000, 4000, updateBlackbodyUI);
on('selectBBScale', 'change', updateBlackbodyUI);
on('checkBBCompare', 'change', updateBlackbodyUI);

if (bbCanvas) {
  bbCanvas.addEventListener('mousemove', (e) => {
    const rect = bbCanvas.getBoundingClientRect();
    const plotLeft = 66;
    const plotW = Math.max(40, rect.width - 66 - 24);
    const norm = (e.clientX - rect.left - plotLeft) / plotW;
    bbHoverNormX = (norm >= 0 && norm <= 1) ? norm : null;
    renderBlackbodyGraph(bbCanvas, getBlackbodyOpts());
  });
  bbCanvas.addEventListener('mouseleave', () => {
    bbHoverNormX = null;
    renderBlackbodyGraph(bbCanvas, getBlackbodyOpts());
  });
}

const setBBT = (t) => {
  if ($('sliderBBTemp') && $('numBBTemp')) { $('sliderBBTemp').value = String(t); $('numBBTemp').value = String(t); }
  updateBlackbodyUI();
};
on('presetBBFilament', 'click', () => setBBT(2800));
on('presetBBSun', 'click', () => setBBT(5778));
on('presetBBSirius', 'click', () => setBBT(9900));
updateBlackbodyUI();

function updatePlanckQuantaUI() {
  const q = computePlanckQuanta(parseFloat($('planckN')?.value) || 1, parseFloat($('planckLam')?.value) || 500);
  setText('planckEvOut', `${q.E_eV.toFixed(3)} eV`);
  setText('planckJOut', `${q.E_J.toExponential(3)} J`);
}
['planckN', 'planckLam'].forEach((id) => on(id, 'input', updatePlanckQuantaUI));
updatePlanckQuantaUI();

// 3C Maxwell
const larmorTau = computeClassicalLarmorLifetime();
let maxwellPhysTime = 0;
setText('mxLifetime', `${larmorTau.toExponential(2)} s`);
on('selectMaxwellMode', 'change', async () => {
  const mode = $('selectMaxwellMode')?.value || 'collapse';
  const inst = await ensure3DStage('maxwell3d');
  inst?.rebuildMode(mode);
  setText('mxRegime', mode === 'collapse' ? 'Larmor Decay' : 'Transverse E ⊥ B');
});
on('maxwellResetBtn', 'click', () => {
  maxwellPhysTime = 0;
  stages3D.maxwell3d?.reset();
});
function updateRelPhotonUI() {
  const r = computeRelativisticPhoton(parseFloat($('relLamInput')?.value) || 400);
  setText('relEOut', `${r.E_eV.toFixed(3)} eV`);
  setText('relPOut', `${r.p.toExponential(3)} N·s`);
}
on('relLamInput', 'input', updateRelPhotonUI);
updateRelPhotonUI();

// ============================================================================
// 8. CHAPTER 4: BOHR & SOMMERFELD
// ============================================================================
function getBohrParams() {
  return {
    mode: $('selectBohrMode')?.value || 'bohr',
    scaleMode: $('selectBohrScale')?.value || 'true',
    Z: Math.round(clamp(parseFloat($('sliderBohrZ')?.value ?? 1), 1, 4)),
    ni: parseInt($('selectNi')?.value || '3', 10),
    nf: parseInt($('selectNf')?.value || '2', 10),
    useReduced: Boolean($('checkBohrReduced')?.checked)
  };
}

function updateBohrUI() {
  const p = getBohrParams();
  const tr = computeBohrTransition(p.Z, p.ni, p.nf, p.useReduced);

  setText('bohrState', `n = ${stages3D.bohr3d?.currentN ?? p.ni}`);
  setText('bohrDeltaE', tr.lambda_nm > 0 ? `${tr.deltaE_eV.toFixed(4)} eV` : '0.0000 eV');
  setText('bohrLambda', tr.lambda_nm > 0 ? `${tr.lambda_nm.toFixed(2)} nm` : 'No Photon');
  setText('bohrRadius', `${tr.shellF.r_A.toFixed(3)} Å`);
  setText('bohrVel', `${tr.shellF.v_ms.toExponential(3)} m/s`);
  setText('bohrIon', `${tr.shellF.ionization_eV.toFixed(3)} eV`);
  setText('bohrRydUsed', tr.ryd.label);

  setText('specProcessTag', tr.process);
  setText('specSeriesTag', tr.lambda_nm > 0 ? `${tr.seriesName} (${tr.region}${tr.isFalseColor ? ' • False Color' : ''})` : 'NO SPECTRAL LINE');

  const marker = $('spectrumMarker');
  if (marker) {
    if (tr.lambda_nm > 0) {
      marker.style.opacity = '1';
      marker.style.left = `${tr.markerPct}%`;
      marker.style.backgroundColor = tr.color.css;
      marker.style.boxShadow = `0 0 12px ${tr.color.css}, 0 0 20px #ffffff`;
    } else {
      marker.style.opacity = '0';
    }
  }

  stages3D.bohr3d?.rebuildShells(p.mode, p.scaleMode, p.Z, p.ni, p.nf);
  if (bohrEnergyCanvas && activeChapter === '4') {
    renderBohrEnergyDiagram(bohrEnergyCanvas, p.Z, p.ni, p.nf, p.useReduced);
  }
}

bindSyncedPair($('sliderBohrZ'), $('numBohrZ'), 1, 4, updateBohrUI);
['selectBohrMode', 'selectBohrScale', 'selectNi', 'selectNf', 'checkBohrReduced'].forEach((id) => on(id, 'change', updateBohrUI));

async function runBohrTransition(ni, nf) {
  if ($('selectNi')) $('selectNi').value = String(ni);
  if ($('selectNf')) $('selectNf').value = String(nf);
  const p = getBohrParams();
  const inst = await ensure3DStage('bohr3d');
  inst?.setInitialState(ni);
  inst?.triggerJump(p.Z, ni, nf, p.useReduced);
  updateBohrUI();
}
on('bohrJumpBtn', 'click', () => { const p = getBohrParams(); runBohrTransition(p.ni, p.nf); });
on('presetLymanA', 'click', () => runBohrTransition(2, 1));
on('presetBalmerA', 'click', () => runBohrTransition(3, 2));
on('presetBalmerB', 'click', () => runBohrTransition(2, 4));
on('presetEqualN', 'click', () => runBohrTransition(2, 2));
updateBohrUI();

// ============================================================================
// 9. CHAPTER 5: DE BROGLIE & HEISENBERG DUAL-AXIS
// ============================================================================
function updateDebroglieUI() {
  const nVal = clamp(parseFloat($('sliderDbN')?.value ?? 4), 1, 7);
  const isInt = Math.abs(nVal - Math.round(nVal)) < 0.06;
  setText('dbNRead', nVal.toFixed(1));
  setText('dbCond', `2πr = ${nVal.toFixed(1)} λ`);
  setText('dbNodes', isInt ? `${Math.round(nVal) * 2} Nodes` : 'Non-Stationary');
  const st = $('dbStatus');
  if (st) {
    st.textContent = isInt ? 'CONSTRUCTIVE' : 'DESTRUCTIVE';
    st.className = `metric-value ${isInt ? 'status-ok' : 'status-warn'}`;
  }

  const massMap = { electron: CODATA.me, proton: CODATA.mp, neutron: CODATA.mn, baseball: 0.145 };
  const m = massMap[$('dbParticlePreset')?.value || 'electron'] || CODATA.me;
  const v = parseFloat($('dbVelInput')?.value) || 1;
  const db = computeDeBroglieWavelength(m, v);
  setText('dbMomOut', `${db.p_rel.toExponential(3)} N·s`);
  setText('dbLamOut', db.lambda_m < 1e-18 ? `${db.lambda_m.toExponential(2)} m` : `${db.lambda_A.toFixed(3)} Å`);
}
bindSyncedPair($('sliderDbN'), $('numDbN'), 1, 7, updateDebroglieUI);
['selectDbMode', 'dbParticlePreset', 'dbVelInput'].forEach((id) => on(id, 'input', updateDebroglieUI));
on('presetDbInt', 'click', () => { if ($('sliderDbN') && $('numDbN')) { $('sliderDbN').value = '4'; $('numDbN').value = '4'; } updateDebroglieUI(); });
on('presetDbFrac', 'click', () => { if ($('sliderDbN') && $('numDbN')) { $('sliderDbN').value = '3.5'; $('numDbN').value = '3.5'; } updateDebroglieUI(); });
updateDebroglieUI();

function updateHeisenbergUI() {
  const sx = clamp(parseFloat($('sliderHeisDx')?.value ?? 0.8), 0.15, 3.0);
  const h = computeHeisenberg(sx);
  setText('heisDx', `${h.sigmaX_A.toFixed(2)} Å`);
  setText('heisDp', `${h.sigmaP_SI.toExponential(2)} N·s`);
  setText('heisPeaks', `${h.peakPos_invA.toFixed(2)} Å⁻¹`);
  setText('heisDv', `${h.dv_electron.toExponential(2)} m/s`);
  if (activeChapter === '5' && activeSubtabs['5'] === 'heisenberg') {
    renderHeisenbergDualGraphs(heisXCanvas, heisPCanvas, sx);
  }
}
bindSyncedPair($('sliderHeisDx'), $('numHeisDx'), 0.15, 3.0, updateHeisenbergUI);
const setHeis = (v) => { if ($('sliderHeisDx') && $('numHeisDx')) { $('sliderHeisDx').value = String(v); $('numHeisDx').value = String(v); } updateHeisenbergUI(); };
on('presetHeisTight', 'click', () => setHeis(0.15));
on('presetHeisMid', 'click', () => setHeis(0.80));
on('presetHeisWide', 'click', () => setHeis(2.50));
updateHeisenbergUI();

// ============================================================================
// 10. CHAPTER 6: WEB WORKER 3D ORBITALS & 118-ELEMENT PERIODIC TABLE
// ============================================================================
let orbitalWorker = null;
let orbitalReqId = 0;
let orbitalDebounce = null;

function runSyncOrbitalFallback() {
  const key = $('selectOrbital')?.value || '2s';
  const count = Math.round(clamp(parseFloat($('sliderOrbPoints')?.value ?? 12000), 4000, 24000));
  const cutaway = $('checkOrbSlice') ? $('checkOrbSlice').checked : true;
  const Z = Math.round(clamp(parseFloat($('numOrbZ')?.value ?? 1), 1, 4));
  applyOrbitalSampleResult(sampleOrbitalUnbiased(key, count, cutaway, Z, 20260301));
}

function disableOrbitalWorkerAndFallback(reason) {
  console.warn('Orbital worker error, falling back to synchronous sampler:', reason);
  if (orbitalWorker) {
    try { orbitalWorker.terminate(); } catch {}
    orbitalWorker = null;
  }
  runSyncOrbitalFallback();
}

try {
  orbitalWorker = new Worker(new URL('./orbital.worker.js', import.meta.url), { type: 'module' });
  orbitalWorker.addEventListener('message', (e) => {
    const data = e.data;
    if (!data || data.requestId !== orbitalReqId) return;
    if (data.error) {
      disableOrbitalWorkerAndFallback(data.error);
      return;
    }
    applyOrbitalSampleResult(data);
  });
  orbitalWorker.addEventListener('error', (err) => {
    disableOrbitalWorkerAndFallback(err.message || err);
  });
  orbitalWorker.addEventListener('messageerror', () => {
    disableOrbitalWorkerAndFallback('Worker message deserialization failed');
  });
} catch (err) {
  console.warn('Orbital Web Worker unavailable, using synchronous fallback:', err.message);
  orbitalWorker = null;
}

function applyOrbitalSampleResult(res) {
  lastOrbitalResult = res;
  setText('orbTheoR', `${res.theoreticalMean_a0.toFixed(3)} a₀`);
  setText('orbSampR', `${res.sampledMean_a0.toFixed(3)} a₀`);
  stages3D.orbital3d?.applyCloudBuffers(res.positions, res.colors, res.placed);
}

function requestOrbitalCloud() {
  const key = $('selectOrbital')?.value || '2s';
  const spec = ORBITAL_SPECS[key] || ORBITAL_SPECS['2s'];
  const count = Math.round(clamp(parseFloat($('sliderOrbPoints')?.value ?? 12000), 4000, 24000));
  const cutaway = $('checkOrbSlice') ? $('checkOrbSlice').checked : true;
  const Z = Math.round(clamp(parseFloat($('numOrbZ')?.value ?? 1), 1, 4));

  setText('orbQnums', `n=${spec.n}, l=${spec.l}, ${spec.mLabel}`);
  setText('orbNodes', `${spec.radNodes} / ${spec.angNodes} (Total ${spec.radNodes + spec.angNodes})`);
  setText('orbTheoR', `${(spec.expMeanR_a0 / Z).toFixed(3)} a₀`);

  if (orbital2DCanvas && activeChapter === '6' && activeSubtabs['6'] === 'orbitals') {
    renderOrbital2DDiagnostic(orbital2DCanvas, key, $('selectOrb2DMode')?.value || 'radial', Z);
  }

  const reqId = ++orbitalReqId;
  clearTimeout(orbitalDebounce);
  orbitalDebounce = setTimeout(() => {
    if (reqId !== orbitalReqId) return;
    if (orbitalWorker) {
      try {
        orbitalWorker.postMessage({ requestId: reqId, orbKey: key, count, cutaway, Z, seed: 20260301 });
        return;
      } catch (err) {
        disableOrbitalWorkerAndFallback(err);
        return;
      }
    }
    applyOrbitalSampleResult(sampleOrbitalUnbiased(key, count, cutaway, Z, 20260301));
  }, 110);
}

bindSyncedPair($('sliderOrbPoints'), $('numOrbPoints'), 4000, 24000, requestOrbitalCloud);
['selectOrbital', 'selectOrb2DMode', 'numOrbZ', 'checkOrbSlice'].forEach((id) => on(id, 'change', requestOrbitalCloud));

// 6B: 118-Element Periodic Table
const ANOMALY_SET = new Set([24, 29, 41, 42, 44, 45, 46, 47, 57, 58, 64, 78, 79, 89, 90, 91, 92, 93, 96, 103]);

function buildPeriodicGrid() {
  const grid = $('periodicGrid');
  if (!grid || grid.childElementCount > 0) return;

  // Standard 18-column placement helper (rows 1..7 + f-block rows 9..10)
  const cells = Array.from({ length: 10 }, () => Array(18).fill(null));
  const place = (Z, r, c) => { cells[r - 1][c - 1] = Z; };

  place(1, 1, 1); place(2, 1, 18);
  place(3, 2, 1); place(4, 2, 2); for (let z = 5; z <= 10; z++) place(z, 2, z + 8);
  place(11, 3, 1); place(12, 3, 2); for (let z = 13; z <= 18; z++) place(z, 3, z);
  for (let z = 19; z <= 36; z++) place(z, 4, z - 18);
  for (let z = 37; z <= 54; z++) place(z, 5, z - 36);
  place(55, 6, 1); place(56, 6, 2);
  for (let z = 57; z <= 71; z++) place(z, 9, z - 54);
  for (let z = 72; z <= 86; z++) place(z, 6, z - 68);
  place(87, 7, 1); place(88, 7, 2);
  for (let z = 89; z <= 103; z++) place(z, 10, z - 86);
  for (let z = 104; z <= 118; z++) place(z, 7, z - 100);

  cells.forEach((row) => {
    row.forEach((z) => {
      if (!z) {
        const empty = document.createElement('div');
        empty.className = 'pt-empty';
        grid.appendChild(empty);
        return;
      }
      const el = ELEMENTS_118[z];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pt-cell ${ANOMALY_SET.has(z) ? 'anomaly' : ''}`;
      btn.dataset.z = String(z);
      btn.title = `${el.Z} ${el.name}`;
      btn.innerHTML = `<span class="pt-num">${el.Z}</span><span class="pt-sym">${el.sym}</span>`;
      btn.addEventListener('click', () => setAufbauZ(z));
      grid.appendChild(btn);
    });
  });
}

function setAufbauZ(z) {
  const zClamped = Math.round(clamp(z, 1, 118));
  if ($('sliderAufbauZ') && $('numAufbauZ')) {
    $('sliderAufbauZ').value = String(zClamped);
    $('numAufbauZ').value = String(zClamped);
  }
  updateAufbauUI();
}

function updateAufbauUI() {
  const Z = Math.round(clamp(parseFloat($('sliderAufbauZ')?.value ?? 24), 1, 118));
  const cfg = computeElectronicConfig(Z);

  setText('valAufbauName', `${cfg.element.name} (${cfg.element.sym})`);
  setHTML('aufbauConfig', cfg.notation);
  setText('aufbauUnpaired', `${cfg.unpaired}`);
  setText('aufbauExchange', `${cfg.dfExchangePairs} Pairs (${cfg.activeDFName})`);
  setText('aufbauMag', `${cfg.spinOnlyBM.toFixed(2)} BM`);

  document.querySelectorAll('.pt-cell').forEach((c) => {
    c.classList.toggle('active', parseInt(c.dataset.z, 10) === Z);
  });

  const stage = $('orbitalBoxStage');
  if (stage) {
    stage.innerHTML = '';
    // Show highest 4 occupied subshells for clean readability up to Z = 118
    const activeSubs = cfg.subshells.filter((s) => s.count > 0).slice(-4);
    activeSubs.forEach((sub) => {
      const row = document.createElement('div');
      row.className = 'subshell-row';
      row.innerHTML = `<div class="subshell-label">${sub.name} (${sub.count})</div>`;
      const boxes = document.createElement('div');
      boxes.className = 'orbital-boxes';
      for (let i = 0; i < sub.boxes; i++) {
        const hasUp = i < sub.nUp;
        const hasDown = i < sub.nDown;
        const box = document.createElement('div');
        box.className = `orb-box ${(hasUp || hasDown) ? 'filled' : ''} ${cfg.isAnomaly ? 'anomaly-box' : ''}`;
        if (hasUp) box.innerHTML += '<span class="spin-up">↑</span>';
        if (hasDown) box.innerHTML += '<span class="spin-down">↓</span>';
        boxes.appendChild(box);
      }
      row.appendChild(boxes);
      stage.appendChild(row);
    });
  }

  const alertEl = $('anomalyAlert');
  if (alertEl) {
    if (cfg.anomalyNote) {
      alertEl.style.display = 'block';
      const heading = cfg.isAnomaly
        ? '<strong>Verified Ground-State Exception:</strong> '
        : '<strong>Theoretical Prediction Note:</strong> ';
      alertEl.innerHTML = `${heading}${cfg.anomalyNote}`;
    } else {
      alertEl.style.display = 'none';
    }
  }
}

buildPeriodicGrid();
bindSyncedPair($('sliderAufbauZ'), $('numAufbauZ'), 1, 118, updateAufbauUI);
on('presetNBtn', 'click', () => setAufbauZ(7));
on('presetCrBtn', 'click', () => setAufbauZ(24));
on('presetCuBtn', 'click', () => setAufbauZ(29));
on('presetPdBtn', 'click', () => setAufbauZ(46));
on('presetAuBtn', 'click', () => setAufbauZ(79));
updateAufbauUI();

// ============================================================================
// 11. CHAPTER 7 & 8: TUNNELING, RESONANT, SCHRÖDINGER & DOUBLE-SLIT
// ============================================================================
function getTunnelParams() {
  return {
    E: clamp(parseFloat($('sliderTunE')?.value ?? 3.5), 0.2, 15.0),
    V0: clamp(parseFloat($('sliderTunV0')?.value ?? 5.0), 1.0, 15.0),
    L: clamp(parseFloat($('sliderTunL')?.value ?? 0.3), 0.05, 1.2),
    mass: parseFloat($('selectTunMass')?.value || '1')
  };
}
function updateTunnelUI() {
  const p = getTunnelParams();
  const r = computeRectangularTunneling(p.E, p.V0, p.L, p.mass);
  setText('tunT', `${(r.T * 100).toFixed(2)}%`);
  setText('tunR', `${(r.R * 100).toFixed(2)}%`);
  setText('tunSum', r.sum.toFixed(6));
  setText('tunRegime', r.regime);
  if (tunnelCanvas && activeChapter === '7' && activeSubtabs['7'] === 'tunneling') {
    renderTunnelingCanvas(tunnelCanvas, p.E, p.V0, p.L, p.mass);
  }
}
bindSyncedPair($('sliderTunE'), $('numTunE'), 0.2, 15.0, updateTunnelUI);
bindSyncedPair($('sliderTunV0'), $('numTunV0'), 1.0, 15.0, updateTunnelUI);
bindSyncedPair($('sliderTunL'), $('numTunL'), 0.05, 1.2, updateTunnelUI);
on('selectTunMass', 'change', updateTunnelUI);
updateTunnelUI();

function getResonantParams() {
  return {
    E: clamp(parseFloat($('sliderResE')?.value ?? 1.2), 0.1, 8.0),
    V: clamp(parseFloat($('sliderResV')?.value ?? 5.0), 1.5, 10.0),
    b: clamp(parseFloat($('sliderResB')?.value ?? 0.2), 0.08, 0.45),
    w: clamp(parseFloat($('sliderResW')?.value ?? 0.6), 0.25, 1.2)
  };
}
function updateResonantUI() {
  const p = getResonantParams();
  const r = computeDoubleBarrierTransmission(p.E, p.V, p.b, p.w);
  const peak = findNearestResonanceEnergy(p.V, p.b, p.w, 0.1, Math.min(p.V, 8.0), p.E);
  setText('resT', `${(r.T * 100).toFixed(2)}%`);
  setText('resR', `${(r.R * 100).toFixed(2)}%`);
  setText('resSum', r.sum.toFixed(6));
  setText('resPeakE', peak.found ? `${peak.peakE.toFixed(4)} eV` : 'No clear peak');
  if (resonantCanvas && activeChapter === '7' && activeSubtabs['7'] === 'resonant') {
    renderResonantCanvas(resonantCanvas, p.E, p.V, p.b, p.w);
  }
}
bindSyncedPair($('sliderResE'), $('numResE'), 0.1, 8.0, updateResonantUI);
bindSyncedPair($('sliderResV'), $('numResV'), 1.5, 10.0, updateResonantUI);
bindSyncedPair($('sliderResB'), $('numResB'), 0.08, 0.45, updateResonantUI);
bindSyncedPair($('sliderResW'), $('numResW'), 0.25, 1.2, updateResonantUI);
on('snapResPeakBtn', 'click', () => {
  const p = getResonantParams();
  const peak = findNearestResonanceEnergy(p.V, p.b, p.w, 0.1, Math.min(p.V, 8.0), p.E);
  if (!peak.found) return;
  if ($('sliderResE') && $('numResE')) {
    $('sliderResE').value = peak.peakE.toFixed(4);
    $('numResE').value = peak.peakE.toFixed(4);
  }
  updateResonantUI();
});
updateResonantUI();

function getSchrodParams() {
  return {
    model: $('selectSchrodModel')?.value || 'infwell',
    n: Math.round(clamp(parseFloat($('sliderSchrodN')?.value ?? 1), 1, 6)),
    L: clamp(parseFloat($('sliderSchrodL')?.value ?? 1.0), 0.4, 2.0)
  };
}
function updateSchrodUI() {
  const p = getSchrodParams();
  const st0 = evalSchrodingerState(p.model, p.n, p.L, 0);

  if (st0.bound === false || st0.E_eV === null) {
    setText('schrodE', 'Unbound (≥ V₀)');
    setText('schrodN', `n = ${p.n} (Unbound)`);
    setText('schrodNodes', '—');
    setText('schrodNorm', '— (Window: —)');
    if (schrodCanvas && activeChapter === '7' && activeSubtabs['7'] === 'schrodinger') {
      renderSchrodingerCanvas(schrodCanvas, p.model, p.n, p.L);
    }
    return;
  }

  const spanNm = Math.max(1.2, p.L * 1.15);
  const normInfo = getSchrodingerNormSummary(p.model, p.n, p.L, spanNm);

  setText('schrodE', `${st0.E_eV.toFixed(3)} eV`);
  setText('schrodN', p.model === 'qho' ? `v = ${p.n - 1}` : `n = ${p.n}`);
  setText('schrodNodes', `${st0.nodes}`);
  setText(
    'schrodNorm',
    `${normInfo.fullNorm.toFixed(4)} (Win ±${spanNm.toFixed(1)}nm: ${(normInfo.windowProb * 100).toFixed(1)}%)`
  );
  if (schrodCanvas && activeChapter === '7' && activeSubtabs['7'] === 'schrodinger') {
    renderSchrodingerCanvas(schrodCanvas, p.model, p.n, p.L);
  }
}
bindSyncedPair($('sliderSchrodN'), $('numSchrodN'), 1, 6, updateSchrodUI);
bindSyncedPair($('sliderSchrodL'), $('numSchrodL'), 0.4, 2.0, updateSchrodUI);
on('selectSchrodModel', 'change', updateSchrodUI);
updateSchrodUI();

// Chapter 8: Double-Slit
function getDoubleSlitParams() {
  return {
    lambda_nm: clamp(parseFloat($('sliderDsLam')?.value ?? 532), 380, 700),
    d_um: clamp(parseFloat($('sliderDsD')?.value ?? 60), 20, 150),
    a_um: clamp(parseFloat($('sliderDsA')?.value ?? 12), 4, 18),
    L_m: clamp(parseFloat($('sliderDsDist')?.value ?? 1.5), 0.5, 3.0),
    D_pct: clamp(parseFloat($('sliderDsPath')?.value ?? 0), 0, 100)
  };
}
function updateDoubleSlitUI() {
  const p = getDoubleSlitParams();
  const info = computeDoubleSlitIntensity(0, p.lambda_nm, p.d_um, p.a_um, p.L_m, p.D_pct);
  setText('dsCount', String(doubleSlitSim?.totalDetected ?? 0));
  setText('dsSpacing', `${info.fringeSpacing_mm.toFixed(2)} mm`);
  setText('dsVis', info.V.toFixed(2));
  setText('dsComp', info.compSum.toFixed(2));
}
['sliderDsLam', 'sliderDsD', 'sliderDsA', 'sliderDsDist', 'sliderDsPath'].forEach((sid) => {
  const nid = sid.replace('slider', 'num');
  const sEl = $(sid);
  bindSyncedPair(sEl, $(nid), parseFloat(sEl?.min || 0), parseFloat(sEl?.max || 100), () => {
    doubleSlitSim?.reset();
    updateDoubleSlitUI();
  });
});
on('dsBurstBtn', 'click', () => { doubleSlitSim?.addBurst(500, getDoubleSlitParams()); updateDoubleSlitUI(); });
on('dsWavePreset', 'click', () => {
  if ($('sliderDsPath') && $('numDsPath')) { $('sliderDsPath').value = '0'; $('numDsPath').value = '0'; }
  doubleSlitSim?.reset(); updateDoubleSlitUI();
});
on('dsPathPreset', 'click', () => {
  if ($('sliderDsPath') && $('numDsPath')) { $('sliderDsPath').value = '100'; $('numDsPath').value = '100'; }
  doubleSlitSim?.reset(); updateDoubleSlitUI();
});
updateDoubleSlitUI();

// ============================================================================
// 12. UNIVERSAL TOOLBAR WIRING, CAMERA PRESETS, CSV EXPORT & SHORTCUTS
// ============================================================================
function getEngineByKey(key) {
  if (key === 'millikan') return millikanSim;
  if (key === 'deflection') return deflectionSim;
  if (key === 'photoelectric') return photoSim;
  if (key === 'doubleslit') return doubleSlitSim;
  return stages3D[key] || null;
}

function resetLabByKey(key) {
  if (key === 'millikan') { millikanSim?.reset(); updateMillikanUI(); }
  else if (key === 'deflection') { deflectionSim?.reset(); updateDeflectionUI(); }
  else if (key === 'photoelectric') { photoSim?.reset(); updatePhotoUI(); }
  else if (key === 'doubleslit') { doubleSlitSim?.reset(); updateDoubleSlitUI(); }
  else if (key === 'rutherford3d') { stages3D.rutherford3d?.reset(); }
  else if (key === 'maxwell3d') { maxwellPhysTime = 0; stages3D.maxwell3d?.reset(); }
  else if (key === 'bohr3d') { stages3D.bohr3d?.reset(getBohrParams().ni); updateBohrUI(); }
}

function exportSimCSV(simKey) {
  if (simKey === 'millikan') {
    const p = getMillikanParams();
    const d = computeMillikanModel(p.E_1e4, p.m_1e15, p.n, p.advanced);
    downloadCSV('eigenfront-millikan.csv', [
      ['E_1e4_Vm', 'm_1e15_kg', 'n_e', 'q_C', 'mg_eff_N', 'Fe_N', 'v_terminal_mms', 'E_bal_1e4_Vm'],
      [p.E_1e4, p.m_1e15, p.n, d.qSigned, d.mgEff, d.Fe, d.vTerminal_mms, d.E_bal_1e4]
    ]);
  } else if (simKey === 'deflection') {
    const p = getDeflectionParams();
    const rows = [['x_cm', 'cathode_y_mm', 'anode_y_mm', 'alpha_y_mm', 'gamma_y_mm']];
    for (let x = 0; x <= 25; x += 1) {
      const xm = x * 1e-2;
      rows.push([
        x,
        (evaluateDeflectionTrajectory('cathode', p.E_kVm, p.v_1e7, xm).y_m * 1e3).toFixed(4),
        (evaluateDeflectionTrajectory('anode', p.E_kVm, p.v_1e7, xm).y_m * 1e3).toFixed(4),
        (evaluateDeflectionTrajectory('alpha', p.E_kVm, p.v_1e7, xm).y_m * 1e3).toFixed(4),
        '0.0000'
      ]);
    }
    downloadCSV('eigenfront-deflection.csv', rows);
  } else if (simKey === 'rutherford3d') {
    const p = getRutherfordParams();
    const r = computeRutherford(p.Z, p.K_MeV, p.b_fm);
    downloadCSV('eigenfront-rutherford.csv', [
      ['Z', 'K_MeV', 'b_fm', 'r0_fm', 'r_min_fm', 'theta_deg', 'eccentricity', 'L_Js'],
      [p.Z, p.K_MeV, p.b_fm, r.r0, r.rMin, r.thetaDeg, r.eccentricity, r.L_angMom]
    ]);
  } else if (simKey === 'scale') {
    const rAtom = clamp(parseFloat($('sliderAtomRef')?.value ?? 1.44), 0.5, 2.6);
    const rows = [['A', 'R_fm', 'R_atom_A', 'rad_ratio', 'vol_ratio', 'density_kg_m3']];
    for (let a = 1; a <= 238; a += 7) {
      const s = computeNuclearScale(a, rAtom);
      rows.push([s.A, s.R_fm.toFixed(4), rAtom, s.radRatio.toFixed(1), s.volRatio.toExponential(4), s.rho.toExponential(4)]);
    }
    downloadCSV('eigenfront-nuclear-scale.csv', rows);
  } else if (simKey === 'photoelectric') {
    const p = getPhotoParams();
    const rows = [['V_collector_V', 'photocurrent_uA', 'Kmax_eV', 'stopping_V0_V']];
    for (let vc = -6; vc <= 6; vc += 0.5) {
      const d = computePhotoelectric(p.phi_eV, p.lambda_nm, vc, p.flux);
      rows.push([vc.toFixed(2), d.current_uA.toFixed(4), d.kMax_eV.toFixed(4), d.V0.toFixed(4)]);
    }
    downloadCSV('eigenfront-photoelectric-iv.csv', rows);
  } else if (simKey === 'blackbody') {
    const opts = getBlackbodyOpts();
    const rows = [['wavelength_nm', 'planck_kW_sr_m2_nm', 'rayleigh_jeans_kW_sr_m2_nm']];
    for (let nm = 150; nm <= opts.maxLam_nm; nm += 25) {
      rows.push([nm, planckSpectralRadiance(nm, opts.T_K).toFixed(5), rayleighJeansRadiance(nm, opts.T_K).toFixed(5)]);
    }
    downloadCSV(`eigenfront-blackbody-${opts.T_K}K.csv`, rows);
  } else if (simKey === 'bohr3d') {
    const p = getBohrParams();
    const tr = computeBohrTransition(p.Z, p.ni, p.nf, p.useReduced);
    downloadCSV('eigenfront-bohr-transition.csv', [
      ['Z', 'ni', 'nf', 'reduced_mass', 'process', 'deltaE_eV', 'wavelength_nm', 'series', 'region'],
      [p.Z, p.ni, p.nf, p.useReduced, tr.process, tr.deltaE_eV, tr.lambda_nm, tr.seriesName, tr.region]
    ]);
  } else if (simKey === 'heisenberg') {
    const sx = clamp(parseFloat($('sliderHeisDx')?.value ?? 0.8), 0.15, 3.0);
    const info = computeHeisenberg(sx);
    downloadCSV('eigenfront-heisenberg.csv', [
      ['sigma_x_A', 'sigma_p_Ns', 'product_Js', 'hbar_half_Js'],
      [info.sigmaX_A, info.sigmaP_SI.toExponential(5), info.product.toExponential(5), (CODATA.hbar / 2).toExponential(5)]
    ]);
  } else if (simKey === 'aufbau') {
    const rows = [['Z', 'Symbol', 'Name', 'Config', 'Unpaired', 'ExchangePairs', 'IsAnomaly']];
    for (let z = 1; z <= 118; z++) {
      const c = computeElectronicConfig(z);
      rows.push([z, c.element.sym, c.element.name, c.notation.replace(/<[^>]+>/g, ''), c.unpaired, c.dfExchangePairs, c.isAnomaly]);
    }
    downloadCSV('eigenfront-periodic-z1-118.csv', rows);
  } else if (simKey === 'tunneling') {
    const p = getTunnelParams();
    const rows = [['E_eV', 'T', 'R', 'R_plus_T']];
    for (let e = 0.2; e <= 15.0; e += 0.2) {
      const r = computeRectangularTunneling(e, p.V0, p.L, p.mass);
      rows.push([e.toFixed(2), r.T.toFixed(6), r.R.toFixed(6), r.sum.toFixed(6)]);
    }
    downloadCSV('eigenfront-tunneling.csv', rows);
  } else if (simKey === 'resonant') {
    const p = getResonantParams();
    const rows = [['E_eV', 'T', 'R']];
    for (let e = 0.1; e <= 8.0; e += 0.05) {
      const r = computeDoubleBarrierTransmission(e, p.V, p.b, p.w);
      rows.push([e.toFixed(2), r.T.toFixed(6), r.R.toFixed(6)]);
    }
    downloadCSV('eigenfront-resonant-tunneling.csv', rows);
  } else if (simKey === 'schrodinger') {
    const p = getSchrodParams();
    const rows = [['x_nm', 'psi', 'prob_density']];
    for (let x = -1.5; x <= 1.5; x += 0.05) {
      const s = evalSchrodingerState(p.model, p.n, p.L, x);
      rows.push([x.toFixed(2), s.psi_per_nm_half.toFixed(6), s.prob_per_nm.toFixed(6)]);
    }
    downloadCSV(`eigenfront-schrodinger-${p.model}-n${p.n}.csv`, rows);
  } else if (simKey === 'doubleslit') {
    const p = getDoubleSlitParams();
    const rows = [['y_mm', 'relative_intensity']];
    for (let yMm = -15; yMm <= 15; yMm += 0.5) {
      const d = computeDoubleSlitIntensity(yMm * 1e-3, p.lambda_nm, p.d_um, p.a_um, p.L_m, p.D_pct);
      rows.push([yMm.toFixed(1), d.intensity.toFixed(5)]);
    }
    downloadCSV('eigenfront-doubleslit.csv', rows);
  }
}

document.querySelectorAll('.btn-tool[data-sim][data-action]').forEach((btn) => {
  const simKey = btn.dataset.sim;
  const action = btn.dataset.action;

  btn.addEventListener('click', () => {
    const eng = getEngineByKey(simKey);
    if (action === 'toggle-play' && eng) {
      eng.paused = !eng.paused;
      btn.textContent = eng.paused ? '▶ Play' : '⏸ Pause';
      btn.classList.toggle('is-paused', eng.paused);
    } else if (action === 'step' && simKey === 'millikan' && millikanSim) {
      millikanSim.paused = true;
      const playBtn = document.querySelector('.btn-tool[data-sim="millikan"][data-action="toggle-play"]');
      if (playBtn) { playBtn.textContent = '▶ Play'; playBtn.classList.add('is-paused'); }
      const res = millikanSim.step(0.05, getMillikanParams());
      millikanSim.render(getMillikanParams());
      updateMillikanUI(res.contact);
    } else if (action === 'reset') {
      resetLabByKey(simKey);
    } else if (action === 'reset-cam') {
      stages3D[simKey]?.setView?.('reset');
    } else if (action === 'notebook') {
      logExperimentToNotebook(simKey);
    } else if (action === 'csv') {
      exportSimCSV(simKey);
    } else if (action === 'fullscreen') {
      const card = btn.closest('.sim-card');
      if (!card) return;
      if (!document.fullscreenElement) card.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.().catch(() => {});
    }
  });
});

document.querySelectorAll('.btn-tool[data-sim][data-cam]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const inst = await ensure3DStage(btn.dataset.sim);
    inst?.setView?.(btn.dataset.cam);
  });
});

// Keyboard shortcuts (Space = Play/Pause, R = Reset, Esc = Close Overlays)
window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  const tag = activeEl?.tagName;
  const isFormField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

  if (e.key === 'Escape') {
    dismissIntro();
    [constOverlay, nbOverlay, benchOverlay, timelineOverlay, challengeOverlay, aboutOverlay].forEach((o) => o.close());
    return;
  }

  if (isFormField || tag === 'BUTTON') return;

  const activePlayBtn = document.querySelector(`#chapter-${activeChapter} .subtab-content.active .btn-tool[data-action="toggle-play"], #chapter-${activeChapter} > .lab-grid .btn-tool[data-action="toggle-play"]`);
  const activeResetBtn = document.querySelector(`#chapter-${activeChapter} .subtab-content.active .btn-tool[data-action="reset"], #chapter-${activeChapter} > .lab-grid .btn-tool[data-action="reset"]`);

  if (e.code === 'Space' && activePlayBtn) {
    e.preventDefault();
    activePlayBtn.click();
  } else if ((e.key === 'r' || e.key === 'R') && activeResetBtn) {
    activeResetBtn.click();
  }
});

// ============================================================================
// 13. MAIN ACTIVE-ONLY DELTA-TIME ANIMATION LOOP & VISIBILITY GUARD
// ============================================================================
window.addEventListener('resize', handleResize);
document.addEventListener('fullscreenchange', () => setTimeout(handleResize, 60));
handleResize();
updateBreadcrumb();
const verEl = $('appVersionBadge') || document.querySelector('.version-pill, .build-badge');
if (verEl) verEl.textContent = `v${APP_VERSION}`;

let lastTs = performance.now();

function animate(now) {
  const dt = document.hidden ? 0 : Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  if (dt > 0) {
    const sub = activeSubtabs[activeChapter];

    if (activeChapter === '1') {
      if (sub === 'millikan' && millikanSim) {
        const p = getMillikanParams();
        let contact = null;
        if (!millikanSim.paused) {
          const res = millikanSim.step(dt, p);
          contact = res.contact;
          updateMillikanUI(contact);
        }
        millikanSim.render(p);
      } else if (sub === 'deflection' && deflectionSim) {
        deflectionSim.step(dt);
        deflectionSim.render(getDeflectionParams());
      } else if (sub === 'dalton' && stages3D.dalton3d) {
        stages3D.dalton3d.step(dt);
        stages3D.dalton3d.render();
      }
    } else if (activeChapter === '2') {
      if (sub === 'rutherford' && stages3D.rutherford3d) {
        stages3D.rutherford3d.step(dt);
        stages3D.rutherford3d.render();
      } else if (sub === 'thomson' && stages3D.thomson3d) {
        stages3D.thomson3d.step(dt);
        stages3D.thomson3d.render();
      }
    } else if (activeChapter === '3') {
      if (sub === 'photoelectric' && photoSim) {
        const p = getPhotoParams();
        if (!photoSim.paused) photoSim.step(dt, p);
        photoSim.render(p);
      } else if (sub === 'maxwell' && stages3D.maxwell3d) {
        const cycleFrac = stages3D.maxwell3d.step(dt);
        stages3D.maxwell3d.render();
        if (stages3D.maxwell3d.mode === 'collapse' && !stages3D.maxwell3d.paused) {
          maxwellPhysTime = cycleFrac * larmorTau;
          const cur = evaluateLarmorDecayAtTime(maxwellPhysTime);
          setText('mxPhysT', `${(maxwellPhysTime * 1e12).toFixed(2)} ps`);
          setText('mxRadiusNow', `${cur.r_a0.toFixed(2)} a₀`);
          if (maxwellGraphCanvas) renderMaxwellDecayGraph(maxwellGraphCanvas, maxwellPhysTime);
        }
      }
    } else if (activeChapter === '4' && stages3D.bohr3d) {
      const p = getBohrParams();
      const prevN = stages3D.bohr3d.currentN;
      const nowN = stages3D.bohr3d.step(dt, p.scaleMode, p.Z);
      if (nowN !== prevN) setText('bohrState', `n = ${nowN}`);
      stages3D.bohr3d.render();
    } else if (activeChapter === '5') {
      if (sub === 'debroglie' && stages3D.debroglie3d) {
        stages3D.debroglie3d.step(dt, clamp(parseFloat($('sliderDbN')?.value ?? 4), 1, 7), $('selectDbMode')?.value || 'standing');
        stages3D.debroglie3d.render();
      }
    } else if (activeChapter === '6') {
      if (sub === 'orbitals' && stages3D.orbital3d) {
        stages3D.orbital3d.step(dt);
        stages3D.orbital3d.render();
      }
    } else if (activeChapter === '8' && doubleSlitSim) {
      const p = getDoubleSlitParams();
      if (!doubleSlitSim.paused) {
        doubleSlitSim.step(dt, p);
        setText('dsCount', String(doubleSlitSim.totalDetected));
      }
      doubleSlitSim.render(p);
    }
  }

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);