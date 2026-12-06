// ============================================================================
// EIGENFRONT v3.1.1 — INTERACTIVE 3D RENDERING ENGINE (WITH SAFE FALLBACK)
// Dynamic Three.js loader, Top/Side/Iso camera views, analytical Rutherford
// hyperbolas & asymptotes, Bohr/Sommerfeld shells, de Broglie waves, and
// Web Worker-supplied |ψ|² hydrogenic probability clouds
// ============================================================================

import {
  computeRutherford,
  sampleRutherfordHyperbola,
  computeBohrTransition,
  clamp
} from './physics.js';

let THREE = null;
let OrbitControls = null;
let threeReady = false;

async function ensureThreeLoaded() {
  if (threeReady) return true;
  try {
    const tMod = await import('three');
    const cMod = await import('three/addons/controls/OrbitControls.js');
    THREE = tMod;
    OrbitControls = cMod.OrbitControls;
    threeReady = true;
    return true;
  } catch (err) {
    console.warn('EIGENFRONT 3D fallback active (Three.js/WebGL unavailable):', err.message || err);
    return false;
  }
}

function renderFallbackNotice(container, title, note) {
  if (!container) return;
  container.innerHTML = `
    <div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;color:#cbd5e1;font-family:'JetBrains Mono',monospace;">
      <div style="color:#38bdf8;font-size:13px;font-weight:700;margin-bottom:8px;">${title} — 2D FALLBACK MODE</div>
      <p style="max-width:460px;font-size:12px;color:#94a3b8;font-family:'Plus Jakarta Sans',sans-serif;">${note}</p>
    </div>
  `;
}

function createBaseScene(container, camPos = [0, 3.2, 8.8], fov = 44) {
  if (!threeReady || !THREE || !OrbitControls) return null;
  const w = Math.max(10, container.clientWidth);
  const h = Math.max(10, container.clientHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x03060c);

  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.1, 160);
  camera.position.set(...camPos);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.0;
  controls.maxDistance = 36;

  scene.add(new THREE.AmbientLight(0x94a3b8, 0.78));
  const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.55);
  keyLight.position.set(7, 10, 9);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x818cf8, 0.85);
  rimLight.position.set(-7, -4, -6);
  scene.add(rimLight);

  const grid = new THREE.GridHelper(12, 12, 0x1e3a5f, 0x0c1729);
  grid.position.y = -2.6;
  scene.add(grid);

  const axes = new THREE.AxesHelper(2.2);
  axes.position.y = -2.58;
  scene.add(axes);

  const defaultCamPos = [...camPos];

  const setPresetView = (preset) => {
    controls.target.set(0, 0, 0);
    if (preset === 'top') camera.position.set(0, 11.5, 0.01);
    else if (preset === 'side') camera.position.set(0, 0.6, 10.5);
    else if (preset === 'iso') camera.position.set(6.2, 5.2, 6.8);
    else camera.position.set(...defaultCamPos);
    controls.update();
  };

  const resize = () => {
    const nw = container.clientWidth;
    const nh = container.clientHeight;
    if (nw > 0 && nh > 0) {
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    }
  };

  const dispose = () => {
    controls.dispose();
    renderer.dispose();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { scene, camera, renderer, controls, setPresetView, resize, dispose };
}

// ============================================================================
// 1. DALTON 3D HISTORICAL SPHERE MODEL
// ============================================================================
export class Dalton3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.ctx = createBaseScene(container, [0, 1.3, 6.2]);
    if (!this.ctx) {
      renderFallbackNotice(container, 'Dalton 3D Sphere', 'WebGL/Three.js unavailable in this environment; historical & subatomic data tables remain fully interactive.');
      return;
    }

    this.sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.75, 48, 48),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.55 })
    );
    this.ctx.scene.add(this.sphere);

    const wire = new THREE.Mesh(
      new THREE.SphereGeometry(1.77, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.14 })
    );
    this.ctx.scene.add(wire);
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  step(dt) { if (!this.paused && this.sphere) this.sphere.rotation.y += dt * 0.35; }
  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() { this.ctx?.dispose(); }
}

// ============================================================================
// 2. THOMSON 3D PLUM PUDDING MODEL
// ============================================================================
export class Thomson3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.time = 0;
    this.ctx = createBaseScene(container, [0, 1.3, 6.6]);
    if (!this.ctx) {
      renderFallbackNotice(container, 'Thomson 3D Model', 'WebGL/Three.js unavailable; see comparison table beside this panel.');
      return;
    }

    const posSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 48, 48),
      new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e, transparent: true, opacity: 0.24, roughness: 0.2, depthWrite: false
      })
    );
    this.ctx.scene.add(posSphere);

    this.electrons = [];
    const eGeo = new THREE.SphereGeometry(0.14, 18, 18);
    const eMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 });
    const coords = [
      [0.8, 0.6, 0.7], [-0.9, 0.4, 0.6], [0.5, -0.8, 0.8], [-0.6, -0.7, -0.7],
      [0.9, -0.3, -0.6], [-0.4, 0.9, -0.5], [0.0, 0.2, 1.1], [0.2, -0.2, -1.1]
    ];
    coords.forEach(([x, y, z], idx) => {
      const m = new THREE.Mesh(eGeo, eMat);
      m.position.set(x, y, z);
      this.ctx.scene.add(m);
      this.electrons.push({ mesh: m, base: new THREE.Vector3(x, y, z), phase: idx * 0.9 });
    });
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  step(dt) {
    if (!this.paused && this.ctx) {
      this.time += dt;
      this.electrons.forEach((e) => {
        const osc = 0.045 * Math.sin(this.time * 3.2 + e.phase);
        e.mesh.position.copy(e.base).addScaledVector(e.base.clone().normalize(), osc);
      });
    }
  }
  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() { this.ctx?.dispose(); }
}

// ============================================================================
// 3. RUTHERFORD 3D DYNAMIC-EXTENT ANALYTICAL SCATTERING
// ============================================================================
export class Rutherford3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.beams = [];
    this.ctx = createBaseScene(container, [0, 5.5, 9.8]);
    if (!this.ctx) {
      renderFallbackNotice(container, 'Rutherford 3D Scattering', 'WebGL/Three.js unavailable; analytical scattering telemetry and CSV export remain active.');
      return;
    }

    // Visually enlarged nucleus indicator (disclosed in UI)
    this.nucleus = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 28, 28),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.85 })
    );
    this.ctx.scene.add(this.nucleus);

    this.r0Ring = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1.03, 64),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.42 })
    );
    this.r0Ring.rotation.x = -Math.PI / 2;
    this.ctx.scene.add(this.r0Ring);

    this.rMinMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );
    this.ctx.scene.add(this.rMinMarker);

    this.trajectoryGroup = new THREE.Group();
    this.ctx.scene.add(this.trajectoryGroup);
  }

  _disposeObject3D(obj) {
    if (!obj) return;
    obj.traverse?.((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) {
        if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
        else node.material.dispose();
      }
    });
  }

  clearBeams() {
    this.beams = [];
    if (!this.trajectoryGroup) return;
    while (this.trajectoryGroup.children.length > 0) {
      const ch = this.trajectoryGroup.children.pop();
      this._disposeObject3D(ch);
    }
  }

  launchParticle(Z, K_MeV, b_fm, colorHex = 0x38bdf8) {
    if (!this.ctx || !THREE) return;
    const info = computeRutherford(Z, K_MeV, b_fm);
    const { pts, extentFm, rMinPt } = sampleRutherfordHyperbola(Z, K_MeV, b_fm, 200);
    if (pts.length < 2) return;

    const sceneRadius = 4.4;
    const scale = sceneRadius / extentFm;

    this.r0Ring.scale.setScalar(clamp(info.r0 * scale, 0.08, 4.2));
    this.rMinMarker.position.set(rMinPt.x * scale, 0.04, -rMinPt.y * scale);

    const vecPts = pts.map((p) => new THREE.Vector3(p.x * scale, 0, -p.y * scale));

    const asymGroup = new THREE.Group();
    const inLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-sceneRadius, 0, -b_fm * scale),
        new THREE.Vector3(sceneRadius * 0.35, 0, -b_fm * scale)
      ]),
      new THREE.LineBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.35 })
    );
    asymGroup.add(inLine);

    if (b_fm >= 0.05) {
      const outAng = info.thetaRad;
      const outDirX = Math.cos(outAng);
      const outDirZ = -Math.sin(outAng);
      const outLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(outDirX * sceneRadius * 0.85, 0, outDirZ * sceneRadius * 0.85)
        ]),
        new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.32 })
      );
      asymGroup.add(outLine);
    }
    this.trajectoryGroup.add(asymGroup);

    const activeGeo = new THREE.BufferGeometry();
    const activeLine = new THREE.Line(activeGeo, new THREE.LineBasicMaterial({ color: colorHex }));
    this.trajectoryGroup.add(activeLine);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    head.position.copy(vecPts[0]);
    this.trajectoryGroup.add(head);

    this.beams.push({ vecPts, progress: 0, activeGeo, activeLine, head, asymGroup });
    if (this.beams.length > 16) {
      const old = this.beams.shift();
      this.trajectoryGroup.remove(old.activeLine, old.head, old.asymGroup);
      this._disposeObject3D(old.activeLine);
      this._disposeObject3D(old.head);
      this._disposeObject3D(old.asymGroup);
    }
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  reset() { this.clearBeams(); }
  step(dt) {
    if (!this.ctx || this.paused) return;
    this.beams.forEach((b) => {
      if (b.progress < 1) {
        b.progress = Math.min(1, b.progress + dt * 0.65);
        const n = Math.max(2, Math.floor(b.vecPts.length * b.progress));
        const slice = b.vecPts.slice(0, n);
        b.activeGeo.setFromPoints(slice);
        b.head.position.copy(slice[slice.length - 1]);
      }
    });
  }
  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() { this.clearBeams(); this.ctx?.dispose(); }
}

// ============================================================================
// 4. MAXWELL 3D LARMOR SPIRAL DECAY & TRANSVERSE EM WAVE
// ============================================================================
export class Maxwell3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.phase = 0;
    this.mode = 'collapse';
    this.ctx = createBaseScene(container, [0, 2.6, 8.2]);
    if (!this.ctx) {
      renderFallbackNotice(container, 'Maxwell 3D Model', 'WebGL/Three.js unavailable; Larmor decay plot and relativistic calculator remain active.');
      return;
    }

    this.group = new THREE.Group();
    this.ctx.scene.add(this.group);
    this.rebuildMode('collapse');
  }

  rebuildMode(mode) {
    this.mode = mode;
    if (!this.ctx || !THREE) return;
    while (this.group.children.length > 0) {
      const ch = this.group.children.pop();
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }

    if (mode === 'collapse') {
      const nuc = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.85 })
      );
      this.group.add(nuc);

      const pts = [];
      const turns = 6.0;
      const samples = 240;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const angle = t * turns * Math.PI * 2;
        const r = 3.2 * Math.cbrt(1 - t * 0.92);
        pts.push(new THREE.Vector3(r * Math.cos(angle), (0.5 - t) * 0.5, r * Math.sin(angle)));
      }
      this.spiralPts = pts;
      this.group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.42 })
      ));

      this.electronDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      this.group.add(this.electronDot);
    } else {
      this.group.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4.5, 0, 0), new THREE.Vector3(4.5, 0, 0)]),
        new THREE.LineBasicMaterial({ color: 0x64748b })
      ));
      this.eWaveGeo = new THREE.BufferGeometry();
      this.bWaveGeo = new THREE.BufferGeometry();
      this.group.add(new THREE.Line(this.eWaveGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 })));
      this.group.add(new THREE.Line(this.bWaveGeo, new THREE.LineBasicMaterial({ color: 0xfbbf24 })));
      this.updateEmrWave();
    }
  }

  updateEmrWave() {
    if (!this.eWaveGeo || !this.bWaveGeo || !THREE) return;
    const ePts = [];
    const bPts = [];
    for (let i = 0; i <= 120; i++) {
      const f = i / 120;
      const x = -4.2 + f * 8.4;
      const arg = f * Math.PI * 4 - this.phase;
      ePts.push(new THREE.Vector3(x, 1.35 * Math.sin(arg), 0));
      bPts.push(new THREE.Vector3(x, 0, 1.35 * Math.sin(arg)));
    }
    this.eWaveGeo.setFromPoints(ePts);
    this.bWaveGeo.setFromPoints(bPts);
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  reset() {
    this.phase = 0;
    if (this.mode === 'emr') this.updateEmrWave();
  }

  step(dt) {
    if (!this.ctx || this.paused) return;
    this.phase = (this.phase + dt * 2.2) % (Math.PI * 200);
    if (this.mode === 'collapse' && this.spiralPts && this.electronDot) {
      const cycleT = (this.phase * 0.12) % 1;
      const idx = Math.min(this.spiralPts.length - 1, Math.floor(cycleT * (this.spiralPts.length - 1)));
      this.electronDot.position.copy(this.spiralPts[idx]);
      return cycleT;
    }
    if (this.mode === 'emr') this.updateEmrWave();
    return 0;
  }

  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() { this.ctx?.dispose(); }
}

// ============================================================================
// 5. BOHR & SOMMERFELD 3D ATOM (SINGLE SHARED RADIUS SCALE + FOCUS ELLIPSES)
// ============================================================================
export class Bohr3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.angle = 0;
    this.currentN = 3;
    this.transitioning = false;
    this.transProgress = 0;
    this.fromN = 3;
    this.toN = 2;
    this.photonMesh = null;
    this.photonDir = 1;

    this.ctx = createBaseScene(container, [0, 4.4, 9.8]);
    if (!this.ctx) {
      renderFallbackNotice(container, 'Bohr 3D Atom', 'WebGL/Three.js unavailable; energy-level diagram and spectral calculations remain active.');
      return;
    }

    this.shellGroup = new THREE.Group();
    this.ctx.scene.add(this.shellGroup);

    const nuc = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.85 })
    );
    this.ctx.scene.add(nuc);

    this.electron = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 })
    );
    this.ctx.scene.add(this.electron);

    this.rebuildShells('bohr', 'true', 1, 3, 2);
  }

  // Single shared scene-scaling factor (no per-shell clamping so r ∝ n²/Z holds!)
  sharedOrbitRadius(n, Z, scaleMode) {
    if (scaleMode === 'true') {
      // n=6 at Z=1 => 36 * 0.12 = 4.32 scene units; Z scales down by 1/Z
      return (0.12 * n * n) / Math.max(1, Z);
    }
    return 0.65 * n;
  }

  rebuildShells(mode, scaleMode, Z, ni, nf) {
    if (!this.ctx || !THREE) return;
    while (this.shellGroup.children.length > 0) {
      const ch = this.shellGroup.children.pop();
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }

    for (let n = 1; n <= 6; n++) {
      const r = this.sharedOrbitRadius(n, Z, scaleMode);
      const pts = [];
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        pts.push(new THREE.Vector3(r * Math.cos(a), 0, r * Math.sin(a)));
      }
      const highlight = (n === ni || n === nf);
      this.shellGroup.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: highlight ? 0x38bdf8 : 0x334155,
          transparent: true,
          opacity: highlight ? 0.85 : 0.35
        })
      ));

      // Sommerfeld ellipse with nucleus at one focus: x = a*cos(u) - c, where c = sqrt(a² - b²)
      if (mode === 'sommerfeld' && n > 1) {
        for (let k = 1; k < n; k++) {
          const aSemi = r;
          const bSemi = r * (k / n);
          const focalC = Math.sqrt(Math.max(0, aSemi * aSemi - bSemi * bSemi));
          const ePts = [];
          for (let i = 0; i <= 80; i++) {
            const u = (i / 80) * Math.PI * 2;
            ePts.push(new THREE.Vector3(aSemi * Math.cos(u) - focalC, 0, bSemi * Math.sin(u)));
          }
          const eLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(ePts),
            new THREE.LineBasicMaterial({ color: 0x818cf8, transparent: true, opacity: 0.48 })
          );
          eLine.rotation.y = k * 0.65;
          this.shellGroup.add(eLine);
        }
      }
    }
  }

  setInitialState(ni) {
    this.currentN = ni;
    this.transitioning = false;
    this.transProgress = 0;
    this.removePhoton();
  }

  triggerJump(Z, ni, nf, useReducedMass = false) {
    if (!this.ctx || !THREE || ni === nf) return;
    const info = computeBohrTransition(Z, ni, nf, useReducedMass);
    this.fromN = ni;
    this.toN = nf;
    this.transitioning = true;
    this.transProgress = 0;
    this.photonDir = ni > nf ? 1 : -1;

    this.removePhoton();
    this.photonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshBasicMaterial({ color: info.color.hex || 0xfbbf24 })
    );
    this.ctx.scene.add(this.photonMesh);
  }

  removePhoton() {
    if (this.photonMesh && this.ctx) {
      this.ctx.scene.remove(this.photonMesh);
      this.photonMesh.geometry.dispose();
      this.photonMesh.material.dispose();
      this.photonMesh = null;
    }
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  reset(ni) {
    this.setInitialState(ni);
    this.ctx?.setPresetView('reset');
  }

  step(dt, scaleMode, Z) {
    if (!this.ctx) return this.currentN;
    if (!this.paused) this.angle += dt * 1.9;

    let activeN = this.currentN;
    if (this.transitioning && !this.paused) {
      this.transProgress = Math.min(1, this.transProgress + dt * 0.95);
      activeN = this.fromN + (this.toN - this.fromN) * this.transProgress;

      if (this.photonMesh) {
        const rStart = this.sharedOrbitRadius(this.fromN, Z, scaleMode);
        const pDist = this.photonDir > 0
          ? rStart + this.transProgress * 3.5
          : Math.max(0.22, rStart + (1 - this.transProgress) * 3.5);
        this.photonMesh.position.set(
          pDist * Math.cos(this.angle + 0.4),
          0.35 * Math.sin(this.transProgress * Math.PI),
          pDist * Math.sin(this.angle + 0.4)
        );
      }

      if (this.transProgress >= 1) {
        this.transitioning = false;
        this.currentN = this.toN;
        activeN = this.toN;
        this.removePhoton();
      }
    }

    const rNow = this.sharedOrbitRadius(activeN, Z, scaleMode);
    this.electron.position.set(rNow * Math.cos(this.angle), 0, rNow * Math.sin(this.angle));
    return Math.round(activeN);
  }

  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() { this.removePhoton(); this.ctx?.dispose(); }
}

// ============================================================================
// 6. DE BROGLIE 3D STANDING VS TRAVELING WAVE
// ============================================================================
export class DeBroglie3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.omegaT = 0;
    this.ctx = createBaseScene(container, [0, 3.8, 7.6]);
    if (!this.ctx) {
      renderFallbackNotice(container, 'de Broglie 3D Wave', 'WebGL/Three.js unavailable; wavelength & momentum calculator remains active.');
      return;
    }

    const basePts = [];
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      basePts.push(new THREE.Vector3(2.3 * Math.cos(a), 0, 2.3 * Math.sin(a)));
    }
    this.ctx.scene.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(basePts),
      new THREE.LineBasicMaterial({ color: 0x475569 })
    ));

    this.waveGeo = new THREE.BufferGeometry();
    this.waveLine = new THREE.Line(this.waveGeo, new THREE.LineBasicMaterial({ color: 0x34d399 }));
    this.ctx.scene.add(this.waveLine);
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  step(dt, nVal, mode) {
    if (!this.ctx || !THREE) return;
    if (!this.paused) this.omegaT += dt * 3.4;

    const isInt = Math.abs(nVal - Math.round(nVal)) < 0.06;
    this.waveLine.material.color.setHex(isInt ? 0x34d399 : 0xfbbf24);

    const baseR = 2.3;
    const pts = [];
    const cosFactor = Math.cos(this.omegaT);

    for (let i = 0; i <= 240; i++) {
      const theta = (i / 240) * Math.PI * 2;
      const amp = mode === 'standing'
        ? 0.36 * Math.sin(nVal * theta) * cosFactor
        : 0.32 * Math.sin(nVal * theta - this.omegaT);
      const r = baseR + amp;
      const yLift = mode === 'standing' ? 0.16 * Math.sin(nVal * theta) * cosFactor : 0;
      pts.push(new THREE.Vector3(r * Math.cos(theta), yLift, r * Math.sin(theta)));
    }
    this.waveGeo.setFromPoints(pts);
  }
  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() { this.ctx?.dispose(); }
}

// ============================================================================
// 7. 3D HYDROGENIC ORBITAL PROBABILITY CLOUD (WORKER-SUPPLIED BUFFERS)
// ============================================================================
export class Orbital3D {
  constructor(container) {
    this.container = container;
    this.paused = false;
    this.pointsObj = null;
    this.ctx = createBaseScene(container, [0, 1.8, 8.8]);
    if (!this.ctx) {
      renderFallbackNotice(container, '3D Hydrogenic Orbital Cloud', 'WebGL/Three.js unavailable; see the 2D Radial Probability & Cross-Section panel beside this stage.');
      return;
    }

    const nuc = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.ctx.scene.add(nuc);
  }

  applyCloudBuffers(positions, colors, placed) {
    if (!this.ctx || !THREE) return;
    if (this.pointsObj) {
      this.ctx.scene.remove(this.pointsObj);
      this.pointsObj.geometry.dispose();
      this.pointsObj.material.dispose();
      this.pointsObj = null;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions.slice(0, placed * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors.slice(0, placed * 3), 3));

    const mat = new THREE.PointsMaterial({
      size: 0.085,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false
    });

    this.pointsObj = new THREE.Points(geo, mat);
    this.ctx.scene.add(this.pointsObj);
  }

  setView(preset) { this.ctx?.setPresetView(preset); }
  step(dt) { if (!this.paused && this.pointsObj) this.pointsObj.rotation.y += dt * 0.22; }
  render() { if (this.ctx) { this.ctx.controls.update(); this.ctx.renderer.render(this.ctx.scene, this.ctx.camera); } }
  resize() { this.ctx?.resize(); }
  dispose() {
    if (this.pointsObj) {
      this.pointsObj.geometry.dispose();
      this.pointsObj.material.dispose();
    }
    this.ctx?.dispose();
  }
}

export async function init3DStage(Factory, containerId) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  await ensureThreeLoaded();
  try {
    return new Factory(container);
  } catch (err) {
    renderFallbackNotice(container, '3D Stage Fallback', err.message || String(err));
    return null;
  }
}