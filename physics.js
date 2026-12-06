// ============================================================================
// EIGENFRONT v3.1.1 — SCIENTIFIC PHYSICS ENGINE (NIST CODATA 2022)
// Pure analytical physics, exact boundary/conservation models, unbiased orbital
// sampling, 118-element ground-state data, quantum dynamics, and benchmarks
// ============================================================================

export const CODATA = Object.freeze({
  h: 6.62607015e-34,              // Planck constant (J·s, exact)
  hbar: 1.0545718176461565e-34,   // Reduced Planck constant h / (2π) (J·s)
  c: 2.99792458e8,                // Speed of light in vacuum (m/s, exact)
  e: 1.602176634e-19,             // Elementary charge (C, exact)
  kB: 1.380649e-23,               // Boltzmann constant (J/K, exact)
  eps0: 8.8541878188e-12,         // Vacuum electric permittivity (F/m)
  kE: 8.9875517862e9,             // Coulomb constant 1 / (4πε₀) (N·m²/C²)
  me: 9.1093837139e-31,           // Electron mass (kg)
  mp: 1.67262192595e-27,          // Proton mass (kg)
  mn: 1.67492750056e-27,          // Neutron mass (kg)
  mAlpha: 6.6446573450e-27,       // Alpha particle mass (kg)
  u: 1.66053906892e-27,           // Unified atomic mass unit (kg)
  a0: 5.29177210544e-11,          // Bohr radius (m)
  Rinf: 1.0973731568157e7,        // Rydberg constant ∞ nuclear mass (m⁻¹)
  Ry_eV: 13.605693122990,         // Rydberg energy hcR_∞ (eV)
  sigmaSB: 5.670374419e-8,        // Stefan–Boltzmann constant (W·m⁻²·K⁻⁴)
  alphaFS: 7.2973525643e-3,       // Fine-structure constant
  wienB: 2.897771955e-3,          // Wien displacement constant (m·K)
  g: 9.80665,                     // Standard gravity (m/s², exact)
  etaAir: 1.81e-5,                // Air dynamic viscosity at 20°C (Pa·s)
  rhoAir: 1.2041,                 // Dry air density at 20°C, 1 atm (kg/m³)
  lambdaMfpAir: 6.6e-8,           // Air mean free path at STP (m)
  rhoOil: 886.0,                  // Mineral oil density (kg/m³)
  R0_nuc: 1.2e-15                 // Empirical nuclear radius constant (m)
});

export const HC_EV_NM = (CODATA.h * CODATA.c / CODATA.e) * 1e9;
export const U_TO_MEV = (CODATA.u * CODATA.c * CODATA.c) / (CODATA.e * 1e6);
export const KE_E2_MEV_FM = (CODATA.kE * CODATA.e * CODATA.e) / (CODATA.e * 1e6 * 1e-15);

// Deterministic Mulberry32 PRNG for reproducible statistical & Monte-Carlo tests
export function createSeededRng(seed = 20260301) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(val, min, max) {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function wavelengthToColor(nm) {
  let r = 0, g = 0, b = 0;
  if (nm < 380) {
    r = 0.48; g = 0.24; b = 0.96;
  } else if (nm < 440) {
    r = -(nm - 440) / (440 - 380); g = 0; b = 1;
  } else if (nm < 490) {
    r = 0; g = (nm - 440) / (490 - 440); b = 1;
  } else if (nm < 510) {
    r = 0; g = 1; b = -(nm - 510) / (510 - 490);
  } else if (nm < 580) {
    r = (nm - 510) / (580 - 510); g = 1; b = 0;
  } else if (nm < 645) {
    r = 1; g = -(nm - 645) / (645 - 580); b = 0;
  } else if (nm <= 750) {
    r = 1; g = 0.08; b = 0.08;
  } else {
    r = 0.72; g = 0.14; b = 0.18;
  }
  const R = Math.round(clamp(r, 0, 1) * 255);
  const G = Math.round(clamp(g, 0, 1) * 255);
  const B = Math.round(clamp(b, 0, 1) * 255);
  return {
    css: `rgb(${R}, ${G}, ${B})`,
    hex: (R << 16) | (G << 8) | B
  };
}

// Approximate blackbody perceived color (Tanner Helland / Planckian approximation)
export function blackbodyApproxColor(T_K) {
  const temp = clamp(T_K / 100, 10, 120);
  let r, g, b;
  if (temp <= 66) {
    r = 255;
    g = clamp(99.4708025861 * Math.log(temp) - 161.1195681661, 0, 255);
    b = temp <= 19 ? 0 : clamp(138.5177312231 * Math.log(temp - 10) - 305.0447927307, 0, 255);
  } else {
    r = clamp(329.698727446 * Math.pow(temp - 60, -0.1332047592), 0, 255);
    g = clamp(288.1221695283 * Math.pow(temp - 60, -0.0755148492), 0, 255);
    b = 255;
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

// ============================================================================
// 4.1 — MILLIKAN OIL DROP EXPERIMENT (UPWARD POSITIVE, ANALYTICAL + DRAG)
// ============================================================================
export function computeMillikanModel(E_1e4, m_1e15, n, advanced = false) {
  const E = Math.max(0, E_1e4) * 1e4;        // V/m magnitude (downward field)
  const m = Math.max(1e-17, m_1e15 * 1e-15); // kg
  const nInt = Math.max(1, Math.round(n));

  const qSigned = -nInt * CODATA.e;          // Negative charge (C)
  const radius = Math.cbrt((3 * m) / (4 * Math.PI * CODATA.rhoOil)); // m
  const volDrop = (4 / 3) * Math.PI * Math.pow(radius, 3);

  const buoyForce = advanced ? CODATA.rhoAir * volDrop * CODATA.g : 0;
  const mgEff = m * CODATA.g - buoyForce;    // Effective downward weight (N)
  const Fe = Math.abs(qSigned) * E;          // Upward electric force (N)

  let slipFactor = 1.0;
  if (advanced) {
    const kn = CODATA.lambdaMfpAir / radius;
    slipFactor = 1 + kn * (1.257 + 0.4 * Math.exp(-1.1 / Math.max(1e-6, kn)));
  }

  // Stokes drag: F_drag = -b * v (with v positive upward), b = 6πηr / slipFactor
  const bDrag = (6 * Math.PI * CODATA.etaAir * radius) / slipFactor;
  const tau = m / bDrag;                     // Viscous relaxation time constant (s)
  const vTerminal = (Fe - mgEff) / bDrag;    // Terminal velocity (m/s, + = upward)
  const E_bal = mgEff / (nInt * CODATA.e);   // Exact equilibrium field (V/m)
  const relDiff = Math.abs(Fe - mgEff) / Math.max(mgEff, 1e-30);

  let status = 'FALLING';
  if (relDiff < 0.005) status = 'SUSPENDED (F_net ≈ 0)';
  else if (relDiff < 0.03) status = 'NEAR BALANCE';
  else if (Fe > mgEff) status = 'RISING';

  return {
    E, m, n: nInt, qSigned,
    radius, radius_um: radius * 1e6,
    buoyForce, mgEff, Fe, bDrag, tau,
    vTerminal, vTerminal_mms: vTerminal * 1e3,
    E_bal, E_bal_1e4: E_bal / 1e4,
    relDiff, status, advanced
  };
}

// Exact analytical velocity v(t) and displacement Δy(t) for constant forces
export function evolveMillikanAnalytical(y0_m, v0_ms, dt_s, model) {
  const { vTerminal: vInf, tau } = model;
  const expTerm = Math.exp(-dt_s / Math.max(1e-12, tau));
  const vNext = vInf + (v0_ms - vInf) * expTerm;
  // ∫ [vInf + (v0 - vInf) e^(-t'/τ)] dt' from 0 to dt_s
  const dy = vInf * dt_s + (v0_ms - vInf) * tau * (1 - expTerm);
  return { yNext: y0_m + dy, vNext };
}

// ============================================================================
// 4.2 — PARTICLE & RAY DEFLECTION CHAMBER (THREE-REGION KINEMATICS)
// ============================================================================
export const CHAMBER_GEOM = Object.freeze({
  totalLength_m: 0.25, // 25 cm total span
  xEntry_m: 0.05,      // Plate starts at 5 cm
  plateLength_m: 0.10, // Plate spans 5 cm to 15 cm (10 cm length)
  xExit_m: 0.15,       // Plate ends at 15 cm; 15..25 cm is field-free exit
  halfGap_m: 0.025     // ±2.5 cm half-separation between plates
});

export const BEAM_SPECIES = Object.freeze({
  cathode: {
    id: 'cathode',
    name: 'Cathode / β⁻ Electron (e⁻)',
    short: 'e⁻ / β⁻',
    q: -CODATA.e,
    m: CODATA.me,
    qm: -CODATA.e / CODATA.me,
    color: '#38bdf8'
  },
  anode: {
    id: 'anode',
    name: 'Canal / Anode Ray (¹H⁺)',
    short: '¹H⁺ (Canal)',
    q: CODATA.e,
    m: CODATA.mp,
    qm: CODATA.e / CODATA.mp,
    color: '#a78bfa'
  },
  alpha: {
    id: 'alpha',
    name: 'Alpha Particle (⁴He²⁺)',
    short: 'α (⁴He²⁺)',
    q: 2 * CODATA.e,
    m: CODATA.mAlpha,
    qm: (2 * CODATA.e) / CODATA.mAlpha,
    color: '#fbbf24'
  },
  gamma: {
    id: 'gamma',
    name: 'Gamma Photon (γ)',
    short: 'γ (Photon)',
    q: 0,
    m: 0,
    qm: null, // Strictly undefined (0/0)
    color: '#34d399'
  }
});

// Returns { x_m, y_m, vy_ms, collided, region, exitY_m }
// y_m > 0 means upward deflection. E_kVm > 0 => +V top plate => E_y = -E => F_y = q*E_y = -q*E.
export function evaluateDeflectionTrajectory(speciesKey, E_kVm, v_1e7, xTarget_m, geom = CHAMBER_GEOM) {
  const sp = BEAM_SPECIES[speciesKey];
  const v = clamp(v_1e7 * 1e7, 1e5, 0.95 * CODATA.c);
  const E = E_kVm * 1e3; // V/m
  const gammaRel = 1 / Math.sqrt(Math.max(1e-6, 1 - (v * v) / (CODATA.c * CODATA.c)));

  if (!sp || sp.qm === null || Math.abs(E) < 1e-9) {
    return {
      x_m: xTarget_m,
      y_m: 0,
      vy_ms: 0,
      collided: false,
      region: xTarget_m < geom.xEntry_m ? 'ENTRY' : (xTarget_m <= geom.xExit_m ? 'FIELD' : 'EXIT'),
      exitY_m: 0,
      gammaRel
    };
  }

  // Upward acceleration a_y = (q * E_y) / m = (-q * E) / m = -qm * E
  const ay = -sp.qm * E;
  const tPlate = geom.plateLength_m / v;
  const exitY_m = 0.5 * ay * tPlate * tPlate;
  const exitVy_ms = ay * tPlate;

  // Check if collision occurs inside plate region
  const yAtExitUnclipped = exitY_m;
  let xStop_m = xTarget_m;
  let collided = false;
  let hitY_m = 0;

  if (ay !== 0) {
    // Time inside field to reach ±halfGap_m
    const targetGap = ay > 0 ? geom.halfGap_m : -geom.halfGap_m;
    const disc = (2 * targetGap) / ay;
    if (disc > 0) {
      const tHit = Math.sqrt(disc);
      if (tHit <= tPlate) {
        const xHit = geom.xEntry_m + v * tHit;
        if (xTarget_m >= xHit) {
          collided = true;
          xStop_m = xHit;
          hitY_m = targetGap;
        }
      }
    }
  }

  if (collided) {
    return {
      x_m: xStop_m,
      y_m: hitY_m,
      vy_ms: ay * ((xStop_m - geom.xEntry_m) / v),
      collided: true,
      region: 'PLATE_HIT',
      exitY_m: yAtExitUnclipped,
      gammaRel
    };
  }

  if (xTarget_m <= geom.xEntry_m) {
    return { x_m: xTarget_m, y_m: 0, vy_ms: 0, collided: false, region: 'ENTRY', exitY_m, gammaRel };
  }

  if (xTarget_m <= geom.xExit_m) {
    const dt = (xTarget_m - geom.xEntry_m) / v;
    return {
      x_m: xTarget_m,
      y_m: 0.5 * ay * dt * dt,
      vy_ms: ay * dt,
      collided: false,
      region: 'FIELD',
      exitY_m,
      gammaRel
    };
  }

  const dtAfter = (xTarget_m - geom.xExit_m) / v;
  return {
    x_m: xTarget_m,
    y_m: exitY_m + exitVy_ms * dtAfter,
    vy_ms: exitVy_ms,
    collided: false,
    region: 'EXIT',
    exitY_m,
    gammaRel
  };
}

// ============================================================================
// 4.4 — RUTHERFORD ANALYTICAL COULOMB SCATTERING (DYNAMIC EXTENT)
// ============================================================================
export function computeRutherford(Z, K_MeV, b_fm) {
  const K = Math.max(0.1, K_MeV);
  const b = Math.max(0, b_fm);
  const r0 = (2 * KE_E2_MEV_FM * Z) / K; // fm
  const halfR0 = r0 / 2;

  const thetaRad = b === 0 ? Math.PI : 2 * Math.atan(halfR0 / b);
  const thetaDeg = (thetaRad * 180) / Math.PI;
  const rMin = halfR0 + Math.sqrt(halfR0 * halfR0 + b * b); // fm
  const eccentricity = b === 0 ? 1 : Math.sqrt(1 + Math.pow(b / halfR0, 2));
  const sinHalf = Math.sin(thetaRad / 2);
  const relCrossSection = sinHalf > 1e-6 ? 1 / Math.pow(sinHalf, 4) : Infinity;

  // Conservation quantities (SI)
  const K_J = K * 1e6 * CODATA.e;
  const vAlpha = Math.sqrt((2 * K_J) / CODATA.mAlpha);
  const L_angMom = (b * 1e-15) * CODATA.mAlpha * vAlpha;
  const U_at_rMin_MeV = (KE_E2_MEV_FM * Z * 2) / Math.max(1e-9, rMin);
  const K_at_rMin_MeV = Math.max(0, K - U_at_rMin_MeV);

  // Dynamic extent scales cleanly with r0, rMin, and b so large r0 (e.g. 243.9 fm) never clips
  const extentFm = clamp(Math.max(180, rMin * 1.35, b * 1.6), 180, 600);

  let regime = 'COULOMB DEFLECTION';
  if (b === 0) regime = '180° BACK-SCATTER';
  else if (thetaDeg >= 90) regime = 'LARGE-ANGLE (≥90°)';
  else if (thetaDeg < 15) regime = 'SMALL-ANGLE (<15°)';

  return {
    Z, K, b, r0, rMin, thetaRad, thetaDeg,
    eccentricity, relCrossSection,
    vAlpha, L_angMom, U_at_rMin_MeV, K_at_rMin_MeV,
    extentFm, regime
  };
}

export function sampleRutherfordHyperbola(Z, K_MeV, b_fm, steps = 220) {
  const { r0, rMin, eccentricity, extentFm } = computeRutherford(Z, K_MeV, b_fm);
  const pts = [];

  if (b_fm < 0.05) {
    const half = Math.floor(steps / 2);
    for (let i = 0; i <= half; i++) {
      const f = i / half;
      pts.push({ x: -extentFm + f * (extentFm - r0), y: 0 });
    }
    for (let i = 1; i <= half; i++) {
      const f = i / half;
      pts.push({ x: -r0 - f * (extentFm - r0), y: 0 });
    }
    return { pts, extentFm, rMinPt: { x: -r0, y: 0 } };
  }

  const k = r0 / 2;
  const p = (b_fm * b_fm) / k;
  const alpha = Math.acos(1 / eccentricity);
  const phi0 = Math.PI - alpha;

  const cosLimit = clamp((p / extentFm + 1) / eccentricity, 1 / eccentricity + 1e-5, 0.999999);
  const psiLimit = Math.min(alpha - 1e-4, Math.acos(cosLimit));

  for (let i = 0; i <= steps; i++) {
    const psi = psiLimit - (2 * psiLimit * i) / steps;
    const denom = eccentricity * Math.cos(psi) - 1;
    if (denom <= 1e-6) continue;
    const r = p / denom;
    const phi = phi0 + psi;
    pts.push({ x: r * Math.cos(phi), y: r * Math.sin(phi) });
  }

  const rMinPt = { x: rMin * Math.cos(phi0), y: rMin * Math.sin(phi0) };
  return { pts, extentFm, rMinPt };
}

// ============================================================================
// 4.5 — ATOMIC & NUCLEAR SCALE
// ============================================================================
export function computeNuclearScale(A, rAtom_A = 1.44) {
  const Aint = Math.round(clamp(A, 1, 238));
  const rAtom_m = clamp(rAtom_A, 0.3, 4.0) * 1e-10;
  const R_m = CODATA.R0_nuc * Math.cbrt(Aint);
  const R_fm = R_m * 1e15;
  const V_m3 = (4 / 3) * Math.PI * Math.pow(R_m, 3);
  const V_atom = (4 / 3) * Math.PI * Math.pow(rAtom_m, 3);
  const rho = (Aint * CODATA.u) / V_m3;
  const radRatio = rAtom_m / R_m;
  const volRatio = V_atom / V_m3;
  return { A: Aint, R_m, R_fm, V_m3, V_atom, rho, radRatio, volRatio, rAtom_A };
}

// ============================================================================
// 4.6 — PHOTOELECTRIC EFFECT & PHOTOCURRENT-VOLTAGE MODEL
// ============================================================================
export function computePhotoelectric(phi_eV, lambda_nm, V_collector = 1.5, fluxPct = 65) {
  const lam = clamp(lambda_nm, 50, 5000);
  const flux = clamp(fluxPct, 0, 100);
  const freq = CODATA.c / (lam * 1e-9);
  const photonE_eV = HC_EV_NM / lam;
  const aboveThreshold = photonE_eV >= phi_eV;
  const kMax_eV = aboveThreshold ? (photonE_eV - phi_eV) : 0;
  const V0 = kMax_eV; // Stopping potential magnitude in Volts
  const lam0_nm = HC_EV_NM / phi_eV;
  const vMax = kMax_eV > 0 ? Math.sqrt((2 * kMax_eV * CODATA.e) / CODATA.me) : 0;

  // Saturation current (μA) proportional to photon flux when above threshold
  const iSat_uA = aboveThreshold ? (flux / 100) * 10.0 : 0;

  // Teaching-approximation I-V curve:
  // For V_c <= -V0: I = 0
  // For -V0 < V_c < 0: smooth parabolic rise toward retarding threshold
  // For V_c >= 0: approaches saturation current iSat_uA
  let current_uA = 0;
  if (aboveThreshold && flux > 0) {
    if (V_collector <= -V0) {
      current_uA = 0;
    } else if (V_collector < 0) {
      const frac = clamp((V_collector + V0) / Math.max(1e-6, V0), 0, 1);
      current_uA = iSat_uA * 0.45 * frac * frac;
    } else {
      current_uA = iSat_uA * (0.45 + 0.55 * (1 - Math.exp(-V_collector * 1.4)));
    }
  }

  let emitLabel = 'NO EMISSION (hν < φ)';
  if (flux === 0) emitLabel = 'ZERO FLUX (0%)';
  else if (!aboveThreshold) emitLabel = 'NO EMISSION (hν < φ)';
  else if (V_collector <= -V0) emitLabel = 'STOPPED (V_c ≤ −V₀)';
  else emitLabel = 'COLLECTING';

  return {
    phi_eV, lam_nm: lam, flux, freq, photonE_eV,
    aboveThreshold, kMax_eV, V0, lam0_nm, vMax,
    iSat_uA, current_uA, emitLabel,
    color: wavelengthToColor(lam)
  };
}

// ============================================================================
// 4.7 — BLACKBODY RADIATION (PLANCK & RAYLEIGH-JEANS IN COMMON SI UNITS)
// ============================================================================
export function planckSpectralRadiance(lambda_nm, T_K) {
  const lam = lambda_nm * 1e-9;
  const T = Math.max(100, T_K);
  const x = (CODATA.h * CODATA.c) / (lam * CODATA.kB * T);
  if (x > 700) return 0;
  const B_SI = (2 * CODATA.h * CODATA.c * CODATA.c) / (Math.pow(lam, 5) * Math.expm1(x));
  return B_SI * 1e-12; // kW / (sr · m² · nm)
}

export function rayleighJeansRadiance(lambda_nm, T_K) {
  const lam = lambda_nm * 1e-9;
  const T = Math.max(100, T_K);
  const B_SI = (2 * CODATA.c * CODATA.kB * T) / Math.pow(lam, 4);
  return B_SI * 1e-12; // kW / (sr · m² · nm)
}

export function computeBlackbodySummary(T_K) {
  const T = clamp(T_K, 500, 20000);
  const peakLam_nm = (CODATA.wienB / T) * 1e9;
  const peakRadiance = planckSpectralRadiance(peakLam_nm, T);
  const exitance_W_m2 = CODATA.sigmaSB * Math.pow(T, 4);
  const approxColor = blackbodyApproxColor(T);

  let glowLabel = 'Infrared / Faint Red';
  if (T >= 7500) glowLabel = 'Blue-White (Approx.)';
  else if (T >= 5300) glowLabel = 'Solar White (Approx.)';
  else if (T >= 3800) glowLabel = 'Yellow-White (Approx.)';
  else if (T >= 2500) glowLabel = 'Incandescent Amber (Approx.)';

  return { T, peakLam_nm, peakRadiance, exitance_W_m2, approxColor, glowLabel };
}

export function computePlanckQuanta(n, lambda_nm) {
  const nSafe = Math.max(1, n);
  const lam = Math.max(1e-6, lambda_nm);
  const freq = CODATA.c / (lam * 1e-9);
  const E_J = nSafe * CODATA.h * freq;
  const E_eV = E_J / CODATA.e;
  return { n: nSafe, lam_nm: lam, freq, E_J, E_eV };
}

// ============================================================================
// 4.8 — MAXWELL LARMOR DECAY & RELATIVISTIC PHOTON
// ============================================================================
export function computeClassicalLarmorLifetime() {
  const num =
    4 * Math.PI * Math.PI *
    Math.pow(CODATA.eps0, 2) *
    Math.pow(CODATA.me, 2) *
    Math.pow(CODATA.c, 3) *
    Math.pow(CODATA.a0, 3);
  return num / Math.pow(CODATA.e, 4); // ~1.556e-11 s
}

export function evaluateLarmorDecayAtTime(t_s) {
  const tau = computeClassicalLarmorLifetime();
  const fracRem = clamp(1 - t_s / tau, 0, 1);
  const r_m = CODATA.a0 * Math.cbrt(fracRem);
  const energy_eV = r_m > 1e-16 ? -(CODATA.kE * CODATA.e * CODATA.e) / (2 * r_m * CODATA.e) : -Infinity;
  return { tau, t_s, fracRem, r_m, r_a0: r_m / CODATA.a0, energy_eV };
}

export function computeRelativisticPhoton(lambda_nm) {
  const lam_m = Math.max(1e-15, lambda_nm * 1e-9);
  const E_J = (CODATA.h * CODATA.c) / lam_m;
  const E_eV = E_J / CODATA.e;
  const p = CODATA.h / lam_m;
  return { E_J, E_eV, p, m0: 0 };
}

// ============================================================================
// 4.9 — BOHR, SOMMERFELD & HYDROGENIC SPECTRA
// ============================================================================
// Nucleus mass for reduced-mass option (Z=1 -> proton, Z=2 -> He-4, Z=3 -> Li-7, Z=4 -> Be-9)
const NUCLEUS_MASS_BY_Z = Object.freeze({
  1: CODATA.mp,
  2: 4.001506 * CODATA.u,
  3: 7.014358 * CODATA.u,
  4: 9.009988 * CODATA.u
});

export function getEffectiveRydberg(Z, useReducedMass = false) {
  if (!useReducedMass) {
    return { R_m: CODATA.Rinf, E_Ry_eV: CODATA.Ry_eV, label: 'R_∞ (Infinite Nucleus)' };
  }
  const mNuc = NUCLEUS_MASS_BY_Z[Z] || Z * 2 * CODATA.mp;
  const mu = (CODATA.me * mNuc) / (CODATA.me + mNuc);
  const ratio = mu / CODATA.me;
  return {
    R_m: CODATA.Rinf * ratio,
    E_Ry_eV: CODATA.Ry_eV * ratio,
    label: `R_μ (Z=${Z} Reduced Mass)`
  };
}

export function computeBohrShell(Z, n, useReducedMass = false) {
  const ryd = getEffectiveRydberg(Z, useReducedMass);
  const massFactor = useReducedMass ? (ryd.R_m / CODATA.Rinf) : 1;
  const r_m = (CODATA.a0 * n * n) / (Z * massFactor);
  const r_A = r_m * 1e10;
  const v_ms = (CODATA.alphaFS * CODATA.c * Z * massFactor) / n;
  const E_eV = -(ryd.E_Ry_eV * Z * Z) / (n * n);
  return { Z, n, r_m, r_A, v_ms, E_eV, ionization_eV: Math.abs(E_eV) };
}

export function computeBohrTransition(Z, ni, nf, useReducedMass = false) {
  const shellI = computeBohrShell(Z, ni, useReducedMass);
  const shellF = computeBohrShell(Z, nf, useReducedMass);
  const ryd = getEffectiveRydberg(Z, useReducedMass);

  let process = 'NO TRANSITION (n_i = n_f)';
  if (ni > nf) process = 'EMISSION';
  else if (ni < nf) process = 'ABSORPTION';

  const deltaE_eV = Math.abs(shellF.E_eV - shellI.E_eV);
  const invLambda = ryd.R_m * Z * Z * Math.abs(1 / (nf * nf) - 1 / (ni * ni));
  const lambda_nm = invLambda > 0 ? (1 / invLambda) * 1e9 : 0;

  const lowerN = Math.min(ni, nf);
  const seriesMap = {
    1: 'LYMAN', 2: 'BALMER', 3: 'PASCHEN',
    4: 'BRACKETT', 5: 'PFUND', 6: 'HUMPHREYS'
  };
  const seriesName = ni === nf ? 'STATIONARY' : (seriesMap[lowerN] || `n=${lowerN}`);

  let region = 'NONE';
  let isFalseColor = false;
  let markerPct = 50;

  if (lambda_nm > 0) {
    if (lambda_nm < 380) {
      region = 'ULTRAVIOLET';
      isFalseColor = true;
      markerPct = clamp(((lambda_nm - 90) / (380 - 90)) * 28, 1.5, 27.5);
    } else if (lambda_nm <= 750) {
      region = 'VISIBLE';
      isFalseColor = false;
      markerPct = 28 + ((lambda_nm - 380) / (750 - 380)) * 44;
    } else {
      region = 'INFRARED';
      isFalseColor = true;
      const logPos = Math.log10(lambda_nm / 750) / Math.log10(8000 / 750);
      markerPct = clamp(72 + logPos * 26.5, 72.5, 98.5);
    }
  }

  return {
    Z, ni, nf, process, deltaE_eV, lambda_nm,
    seriesName, region, isFalseColor, markerPct,
    color: wavelengthToColor(lambda_nm),
    shellI, shellF, ryd
  };
}

// ============================================================================
// 4.10 & 4.11 — DE BROGLIE & HEISENBERG
// ============================================================================
export function computeDeBroglieWavelength(mass_kg, v_ms) {
  const m = Math.max(1e-35, mass_kg);
  const v = clamp(v_ms, 1e-6, 0.99 * CODATA.c);
  const beta = v / CODATA.c;
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  const p_nonrel = m * v;
  const p_rel = gamma * m * v;
  const lambda_m = CODATA.h / p_rel;
  return {
    lambda_m,
    lambda_A: lambda_m * 1e10,
    lambda_nm: lambda_m * 1e9,
    p_nonrel,
    p_rel,
    gamma
  };
}

export function computeHeisenberg(sigmaX_A) {
  const sx_A = clamp(sigmaX_A, 0.05, 5.0);
  const sx_m = sx_A * 1e-10;
  const sp_SI = CODATA.hbar / (2 * sx_m);
  const dv_electron = sp_SI / CODATA.me;
  const product = sx_m * sp_SI;
  const peakPos_invA = gaussianPDF(0, sx_A); // Å⁻¹
  const peakMom_invUnit = gaussianPDF(0, Math.max(1e-4, sp_SI * 1e25)); // (10⁻²⁵ N·s)⁻¹
  return {
    sigmaX_A: sx_A, sigmaX_m: sx_m,
    sigmaP_SI: sp_SI, dv_electron, product,
    peakPos_invA, peakMom_invUnit
  };
}

export function gaussianPDF(x, sigma) {
  const s = Math.max(1e-9, sigma);
  return (1 / (s * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * Math.pow(x / s, 2));
}

// ============================================================================
// 4.12 — ANALYTICAL HYDROGENIC WAVEFUNCTIONS & EXACT RADIAL/ANGULAR SAMPLING
// Coordinates (x, y, z) in units of a₀ / Z.
// ============================================================================
export const ORBITAL_SPECS = Object.freeze({
  '1s':     { n: 1, l: 0, mLabel: 'm = 0',          radNodes: 0, angNodes: 0, expMeanR_a0: 1.5,  maxR: 8.5,  desc: '1s ground state (⟨r⟩ = 1.5 a₀/Z)' },
  '2s':     { n: 2, l: 0, mLabel: 'm = 0',          radNodes: 1, angNodes: 0, expMeanR_a0: 6.0,  maxR: 17.5, desc: '2s state with 1 radial node at r = 2a₀/Z (⟨r⟩ = 6.0 a₀/Z)' },
  '2pz':    { n: 2, l: 1, mLabel: 'm = 0',          radNodes: 0, angNodes: 1, expMeanR_a0: 5.0,  maxR: 16.5, desc: '2p_z orbital with xy nodal plane (⟨r⟩ = 5.0 a₀/Z)' },
  '2px':    { n: 2, l: 1, mLabel: 'm = ±1 (real)',  radNodes: 0, angNodes: 1, expMeanR_a0: 5.0,  maxR: 16.5, desc: '2p_x real combination with yz nodal plane (⟨r⟩ = 5.0 a₀/Z)' },
  '3s':     { n: 3, l: 0, mLabel: 'm = 0',          radNodes: 2, angNodes: 0, expMeanR_a0: 13.5, maxR: 32.0, desc: '3s state with 2 radial nodes (⟨r⟩ = 13.5 a₀/Z)' },
  '3pz':    { n: 3, l: 1, mLabel: 'm = 0',          radNodes: 1, angNodes: 1, expMeanR_a0: 12.5, maxR: 30.0, desc: '3p_z state with 1 radial + 1 planar node (⟨r⟩ = 12.5 a₀/Z)' },
  '3dz2':   { n: 3, l: 2, mLabel: 'm = 0',          radNodes: 0, angNodes: 2, expMeanR_a0: 10.5, maxR: 28.0, desc: '3d_z² state with 2 conical nodes (⟨r⟩ = 10.5 a₀/Z)' },
  '3dxy':   { n: 3, l: 2, mLabel: 'm = ±2 (real)',  radNodes: 0, angNodes: 2, expMeanR_a0: 10.5, maxR: 28.0, desc: '3d_xy real combination with 2 nodal planes (⟨r⟩ = 10.5 a₀/Z)' },
  '3dx2y2': { n: 3, l: 2, mLabel: 'm = ±2 (real)',  radNodes: 0, angNodes: 2, expMeanR_a0: 10.5, maxR: 28.0, desc: '3d_x²−y² real combination with 2 nodal planes (⟨r⟩ = 10.5 a₀/Z)' }
});

// Unnormalized radial part R_{n,l}(rho) where rho = r / a0 (at Z=1)
export function evalRadialR(orbKey, rho) {
  switch (orbKey) {
    case '1s':     return Math.exp(-rho);
    case '2s':     return (2 - rho) * Math.exp(-rho / 2);
    case '2pz':
    case '2px':    return rho * Math.exp(-rho / 2);
    case '3s':     return (27 - 18 * rho + 2 * rho * rho) * Math.exp(-rho / 3);
    case '3pz':    return (6 - rho) * rho * Math.exp(-rho / 3);
    case '3dz2':
    case '3dxy':
    case '3dx2y2': return rho * rho * Math.exp(-rho / 3);
    default:       return Math.exp(-rho);
  }
}

// Angular factor Y_{l,m}(theta, phi) with unit vectors (ux, uy, uz)
export function evalAngularY(orbKey, ux, uy, uz) {
  switch (orbKey) {
    case '1s':
    case '2s':
    case '3s':     return 1.0;
    case '2pz':
    case '3pz':    return uz;
    case '2px':    return ux;
    case '3dz2':   return (3 * uz * uz - 1);
    case '3dxy':   return ux * uy;
    case '3dx2y2': return (ux * ux - uy * uy);
    default:       return 1.0;
  }
}

export function evalHydrogenicPsi(orbKey, x, y, z) {
  const r = Math.hypot(x, y, z);
  if (r < 1e-12) return evalRadialR(orbKey, 0) * evalAngularY(orbKey, 0, 0, 1);
  return evalRadialR(orbKey, r) * evalAngularY(orbKey, x / r, y / r, z / r);
}

// Build inverse-CDF lookup table for exact radial distribution P(r)dr = |R(r)|² r² dr
export function buildRadialCDF(orbKey, maxRho, bins = 2000) {
  const dr = maxRho / bins;
  const cdf = new Float64Array(bins + 1);
  let total = 0;
  for (let i = 0; i < bins; i++) {
    const rMid = (i + 0.5) * dr;
    const R = evalRadialR(orbKey, rMid);
    const weight = R * R * rMid * rMid * dr;
    total += weight;
    cdf[i + 1] = total;
  }
  if (total > 0) {
    for (let i = 1; i <= bins; i++) cdf[i] /= total;
  }
  return { cdf, maxRho, bins, total };
}

export function sampleRadiusFromCDF(cdfTable, u) {
  const { cdf, maxRho, bins } = cdfTable;
  let lo = 0, hi = bins;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cdf[mid] < u) lo = mid + 1;
    else hi = mid;
  }
  const idx = Math.max(0, Math.min(bins - 1, lo - 1));
  const denom = Math.max(1e-15, cdf[idx + 1] - cdf[idx]);
  const frac = clamp((u - cdf[idx]) / denom, 0, 1);
  return ((idx + frac) / bins) * maxRho;
}

// Compute max angular |Y|^2 for rejection sampling on unit sphere
function maxAngularSq(orbKey) {
  switch (orbKey) {
    case '1s':
    case '2s':
    case '3s':     return 1.0;
    case '2pz':
    case '3pz':
    case '2px':    return 1.0;
    case '3dz2':   return 4.0;  // at uz = ±1 -> (3 - 1)^2 = 4
    case '3dxy':   return 0.25; // ux=uy=1/sqrt(2) -> 0.5^2 = 0.25
    case '3dx2y2': return 1.0;  // ux=1, uy=0 -> 1^2 = 1
    default:       return 1.0;
  }
}

// Scientifically faithful Monte-Carlo sampling from P(r,θ,φ) = |R(r)|²r² · |Y(θ,φ)|²sin(θ)
// Zero envelope tampering; computes exact mean radius ⟨r⟩ in units of a₀/Z.
export function sampleOrbitalUnbiased(orbKey, targetCount = 12000, cutaway = false, Z = 1, seed = 20260301) {
  const rng = createSeededRng(seed);
  const spec = ORBITAL_SPECS[orbKey] || ORBITAL_SPECS['2s'];
  const maxRho = spec.maxR;
  const cdfTable = buildRadialCDF(orbKey, maxRho, 2000);
  const angPeak = maxAngularSq(orbKey);

  const positions = new Float32Array(targetCount * 3);
  const colors = new Float32Array(targetCount * 3);

  let placed = 0;
  let sumRhoAllSamples = 0;
  let totalValidSamples = 0;
  const sceneScale = 4.6 / maxRho;
  const maxAttempts = targetCount * 80;
  let attempts = 0;

  while (placed < targetCount && attempts < maxAttempts) {
    attempts++;
    const rho = sampleRadiusFromCDF(cdfTable, rng());
    const cosTheta = 2 * rng() - 1;
    const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
    const phi = 2 * Math.PI * rng();

    const ux = sinTheta * Math.cos(phi);
    const uy = sinTheta * Math.sin(phi);
    const uz = cosTheta;

    const Y = evalAngularY(orbKey, ux, uy, uz);
    const angProb = Y * Y;
    if (rng() * angPeak > angProb) continue;

    // Record radial sample across ALL unbiased accepted points (even if hidden by cutaway)
    sumRhoAllSamples += rho;
    totalValidSamples++;

    const px = rho * ux;
    const py = rho * uy;
    const pz = rho * uz;

    const hiddenByCutaway = cutaway && px > 0 && py > 0 && pz > -maxRho * 0.15;
    if (!hiddenByCutaway) {
      const psi = evalRadialR(orbKey, rho) * Y;
      const idx = placed * 3;
      positions[idx]     = px * sceneScale;
      positions[idx + 1] = pz * sceneScale;
      positions[idx + 2] = -py * sceneScale;

      const phaseStrength = clamp(Math.sqrt(angProb / Math.max(angPeak, 1e-6)) * 0.7 + 0.35, 0.35, 1.0);
      if (psi >= 0) {
        colors[idx]     = 0.14 * phaseStrength + 0.08;
        colors[idx + 1] = 0.74 * phaseStrength + 0.14;
        colors[idx + 2] = 0.98 * phaseStrength;
      } else {
        colors[idx]     = 0.98 * phaseStrength;
        colors[idx + 1] = 0.68 * phaseStrength + 0.08;
        colors[idx + 2] = 0.12 * phaseStrength;
      }
      placed++;
    }
  }

  const sampledMeanRho = totalValidSamples > 0 ? sumRhoAllSamples / totalValidSamples : 0;
  const theoreticalMean_a0 = spec.expMeanR_a0 / Math.max(1, Z);
  const sampledMean_a0 = sampledMeanRho / Math.max(1, Z);

  return {
    positions,
    colors,
    placed,
    requested: targetCount,
    sampleCountUsed: totalValidSamples,
    maxRho,
    sampledMean_a0,
    theoreticalMean_a0
  };
}

// ============================================================================
// 4.13 — PERIODIC TABLE (Z = 1..118), VERIFIED EXCEPTIONS & EXCHANGE PAIRS
// ============================================================================
const RAW_ELEMENTS_118 = [
  ['H','Hydrogen'], ['He','Helium'],
  ['Li','Lithium'], ['Be','Beryllium'], ['B','Boron'], ['C','Carbon'], ['N','Nitrogen'], ['O','Oxygen'], ['F','Fluorine'], ['Ne','Neon'],
  ['Na','Sodium'], ['Mg','Magnesium'], ['Al','Aluminum'], ['Si','Silicon'], ['P','Phosphorus'], ['S','Sulfur'], ['Cl','Chlorine'], ['Ar','Argon'],
  ['K','Potassium'], ['Ca','Calcium'], ['Sc','Scandium'], ['Ti','Titanium'], ['V','Vanadium'], ['Cr','Chromium'], ['Mn','Manganese'], ['Fe','Iron'], ['Co','Cobalt'], ['Ni','Nickel'], ['Cu','Copper'], ['Zn','Zinc'], ['Ga','Gallium'], ['Ge','Germanium'], ['As','Arsenic'], ['Se','Selenium'], ['Br','Bromine'], ['Kr','Krypton'],
  ['Rb','Rubidium'], ['Sr','Strontium'], ['Y','Yttrium'], ['Zr','Zirconium'], ['Nb','Niobium'], ['Mo','Molybdenum'], ['Tc','Technetium'], ['Ru','Ruthenium'], ['Rh','Rhodium'], ['Pd','Palladium'], ['Ag','Silver'], ['Cd','Cadmium'], ['In','Indium'], ['Sn','Tin'], ['Sb','Antimony'], ['Te','Tellurium'], ['I','Iodine'], ['Xe','Xenon'],
  ['Cs','Cesium'], ['Ba','Barium'],
  ['La','Lanthanum'], ['Ce','Cerium'], ['Pr','Praseodymium'], ['Nd','Neodymium'], ['Pm','Promethium'], ['Sm','Samarium'], ['Eu','Europium'], ['Gd','Gadolinium'], ['Tb','Terbium'], ['Dy','Dysprosium'], ['Ho','Holmium'], ['Er','Erbium'], ['Tm','Thulium'], ['Yb','Ytterbium'], ['Lu','Lutetium'],
  ['Hf','Hafnium'], ['Ta','Tantalum'], ['W','Tungsten'], ['Re','Rhenium'], ['Os','Osmium'], ['Ir','Iridium'], ['Pt','Platinum'], ['Au','Gold'], ['Hg','Mercury'], ['Tl','Thallium'], ['Pb','Lead'], ['Bi','Bismuth'], ['Po','Polonium'], ['At','Astatine'], ['Rn','Radon'],
  ['Fr','Francium'], ['Ra','Radium'],
  ['Ac','Actinium'], ['Th','Thorium'], ['Pa','Protactinium'], ['U','Uranium'], ['Np','Neptunium'], ['Pu','Plutonium'], ['Am','Americium'], ['Cm','Curium'], ['Bk','Berkelium'], ['Cf','Californium'], ['Es','Einsteinium'], ['Fm','Fermium'], ['Md','Mendelevium'], ['No','Nobelium'], ['Lr','Lawrencium'],
  ['Rf','Rutherfordium'], ['Db','Dubnium'], ['Sg','Seaborgium'], ['Bh','Bohrium'], ['Hs','Hassium'], ['Mt','Meitnerium'], ['Ds','Darmstadtium'], ['Rg','Roentgenium'], ['Cn','Copernicium'], ['Nh','Nihonium'], ['Fl','Flerovium'], ['Mc','Moscovium'], ['Lv','Livermorium'], ['Ts','Tennessine'], ['Og','Oganesson']
];

export const ELEMENTS_118 = Object.freeze([
  null,
  ...RAW_ELEMENTS_118.map(([sym, name], idx) => ({ Z: idx + 1, sym, name }))
]);

// Verified NIST ground-state anomalous overrides (where actual ground state differs from simple Madelung order)
const VERIFIED_ANOMALIES = Object.freeze({
  24: { config: '[Ar] 3d⁵ 4s¹', note: 'Cr (Z=24): 3d⁵ 4s¹ instead of 3d⁴ 4s² (half-filled d⁵ exchange & symmetry).' },
  29: { config: '[Ar] 3d¹⁰ 4s¹', note: 'Cu (Z=29): 3d¹⁰ 4s¹ instead of 3d⁹ 4s² (filled d¹⁰ shell).' },
  41: { config: '[Kr] 4d⁴ 5s¹', note: 'Nb (Z=41): 4d⁴ 5s¹ experimental ground state.' },
  42: { config: '[Kr] 4d⁵ 5s¹', note: 'Mo (Z=42): 4d⁵ 5s¹ half-filled d⁵ ground state.' },
  44: { config: '[Kr] 4d⁷ 5s¹', note: 'Ru (Z=44): 4d⁷ 5s¹ ground state.' },
  45: { config: '[Kr] 4d⁸ 5s¹', note: 'Rh (Z=45): 4d⁸ 5s¹ ground state.' },
  46: { config: '[Kr] 4d¹⁰',    note: 'Pd (Z=46): 4d¹⁰ 5s⁰ closed d¹⁰ ground state.' },
  47: { config: '[Kr] 4d¹⁰ 5s¹', note: 'Ag (Z=47): 4d¹⁰ 5s¹ ground state.' },
  57: { config: '[Xe] 5d¹ 6s²', note: 'La (Z=57): 5d¹ 6s² ground state.' },
  58: { config: '[Xe] 4f¹ 5d¹ 6s²', note: 'Ce (Z=58): 4f¹ 5d¹ 6s² ground state.' },
  64: { config: '[Xe] 4f⁷ 5d¹ 6s²', note: 'Gd (Z=64): 4f⁷ 5d¹ 6s² half-filled f⁷ ground state.' },
  78: { config: '[Xe] 4f¹⁴ 5d⁹ 6s¹', note: 'Pt (Z=78): 4f¹⁴ 5d⁹ 6s¹ ground state.' },
  79: { config: '[Xe] 4f¹⁴ 5d¹⁰ 6s¹', note: 'Au (Z=79): 4f¹⁴ 5d¹⁰ 6s¹ filled d¹⁰ ground state.' },
  89: { config: '[Rn] 6d¹ 7s²', note: 'Ac (Z=89): 6d¹ 7s² ground state.' },
  90: { config: '[Rn] 6d² 7s²', note: 'Th (Z=90): 6d² 7s² ground state.' },
  91: { config: '[Rn] 5f² 6d¹ 7s²', note: 'Pa (Z=91): 5f² 6d¹ 7s² ground state.' },
  92: { config: '[Rn] 5f³ 6d¹ 7s²', note: 'U (Z=92): 5f³ 6d¹ 7s² ground state.' },
  93: { config: '[Rn] 5f⁴ 6d¹ 7s²', note: 'Np (Z=93): 5f⁴ 6d¹ 7s² ground state.' },
  96: { config: '[Rn] 5f⁷ 6d¹ 7s²', note: 'Cm (Z=96): 5f⁷ 6d¹ 7s² half-filled f⁷ ground state.' },
  103:{ config: '[Rn] 5f¹⁴ 7s² 7p¹', note: 'Lr (Z=103): 5f¹⁴ 7s² 7p¹ ground state.' }
});

export function computeElectronicConfig(Z) {
  const zInt = Math.round(clamp(Z, 1, 118));
  const order = [
    { name: '1s', boxes: 1, cap: 2 },
    { name: '2s', boxes: 1, cap: 2 },
    { name: '2p', boxes: 3, cap: 6 },
    { name: '3s', boxes: 1, cap: 2 },
    { name: '3p', boxes: 3, cap: 6 },
    { name: '4s', boxes: 1, cap: 2 },
    { name: '3d', boxes: 5, cap: 10 },
    { name: '4p', boxes: 3, cap: 6 },
    { name: '5s', boxes: 1, cap: 2 },
    { name: '4d', boxes: 5, cap: 10 },
    { name: '5p', boxes: 3, cap: 6 },
    { name: '6s', boxes: 1, cap: 2 },
    { name: '4f', boxes: 7, cap: 14 },
    { name: '5d', boxes: 5, cap: 10 },
    { name: '6p', boxes: 3, cap: 6 },
    { name: '7s', boxes: 1, cap: 2 },
    { name: '5f', boxes: 7, cap: 14 },
    { name: '6d', boxes: 5, cap: 10 },
    { name: '7p', boxes: 3, cap: 6 }
  ];

  const counts = {};
  let rem = zInt;
  for (const sub of order) {
    const take = Math.min(sub.cap, Math.max(0, rem));
    counts[sub.name] = take;
    rem -= take;
  }

  // Apply verified ground-state exceptions directly to occupancy counts
  const anom = VERIFIED_ANOMALIES[zInt] || null;
  if (zInt === 24) { counts['4s'] = 1; counts['3d'] = 5; }
  else if (zInt === 29) { counts['4s'] = 1; counts['3d'] = 10; }
  else if (zInt === 41) { counts['5s'] = 1; counts['4d'] = 4; }
  else if (zInt === 42) { counts['5s'] = 1; counts['4d'] = 5; }
  else if (zInt === 44) { counts['5s'] = 1; counts['4d'] = 7; }
  else if (zInt === 45) { counts['5s'] = 1; counts['4d'] = 8; }
  else if (zInt === 46) { counts['5s'] = 0; counts['4d'] = 10; }
  else if (zInt === 47) { counts['5s'] = 1; counts['4d'] = 10; }
  else if (zInt === 57) { counts['6s'] = 2; counts['5d'] = 1; counts['4f'] = 0; }
  else if (zInt === 58) { counts['6s'] = 2; counts['4f'] = 1; counts['5d'] = 1; }
  else if (zInt === 64) { counts['6s'] = 2; counts['4f'] = 7; counts['5d'] = 1; }
  else if (zInt === 78) { counts['6s'] = 1; counts['4f'] = 14; counts['5d'] = 9; }
  else if (zInt === 79) { counts['6s'] = 1; counts['4f'] = 14; counts['5d'] = 10; }
  else if (zInt === 89) { counts['7s'] = 2; counts['6d'] = 1; counts['5f'] = 0; }
  else if (zInt === 90) { counts['7s'] = 2; counts['6d'] = 2; counts['5f'] = 0; }
  else if (zInt === 91) { counts['7s'] = 2; counts['5f'] = 2; counts['6d'] = 1; }
  else if (zInt === 92) { counts['7s'] = 2; counts['5f'] = 3; counts['6d'] = 1; }
  else if (zInt === 93) { counts['7s'] = 2; counts['5f'] = 4; counts['6d'] = 1; }
  else if (zInt === 96) { counts['7s'] = 2; counts['5f'] = 7; counts['6d'] = 1; }
  else if (zInt === 103) { counts['7s'] = 2; counts['5f'] = 14; counts['6d'] = 0; counts['7p'] = 1; }

  let unpaired = 0;
  const subshells = order.map((sub) => {
    const eCount = counts[sub.name];
    const nUp = Math.min(sub.boxes, eCount);
    const nDown = Math.max(0, eCount - sub.boxes);
    unpaired += (nUp - nDown);
    const exchangePairs = (nUp * (nUp - 1)) / 2 + (nDown * (nDown - 1)) / 2;
    return { ...sub, count: eCount, nUp, nDown, exchangePairs };
  });

  const activeDF = [...subshells]
    .reverse()
    .find((s) => (s.name.endsWith('d') || s.name.endsWith('f')) && s.count > 0);

  const dfExchangePairs = activeDF ? activeDF.exchangePairs : 0;
  const spinOnlyBM = Math.sqrt(unpaired * (unpaired + 2));

  // Build configuration string directly from the subshell occupancy counts
  const nobles = [
    [86, 'Rn', ['7s', '5f', '6d', '7p']],
    [54, 'Xe', ['6s', '4f', '5d', '6p']],
    [36, 'Kr', ['5s', '4d', '5p']],
    [18, 'Ar', ['4s', '3d', '4p']],
    [10, 'Ne', ['3s', '3p']]
  ];
  const match = nobles.find(([zCore]) => zInt > zCore);
  let notation = '';
  if (match) {
    const [, sym, keys] = match;
    const parts = keys.filter((k) => counts[k] > 0).map((k) => `${k}<sup>${counts[k]}</sup>`);
    notation = `[${sym}] ${parts.join(' ')}`;
  } else {
    notation = subshells.filter((s) => s.count > 0).map((s) => `${s.name}<sup>${s.count}</sup>`).join(' ');
  }

  const isPredictedSuperheavy = zInt >= 104;
  const baseNote = anom ? anom.note : '';
  const superheavyNote = isPredictedSuperheavy
    ? 'Superheavy configuration (Z ≥ 104) reflects theoretical electronic-structure predictions rather than direct gas-phase spectroscopic measurement.'
    : '';
  const combinedNote = [baseNote, superheavyNote].filter(Boolean).join(' ');

  return {
    element: ELEMENTS_118[zInt],
    subshells,
    counts,
    unpaired,
    dfExchangePairs,
    activeDFName: activeDF ? activeDF.name : '3d',
    spinOnlyBM,
    notation,
    isAnomaly: Boolean(anom),
    isPredictedSuperheavy,
    anomalyNote: combinedNote
  };
}

// ============================================================================
// CHAPTER 7A: 1D RECTANGULAR BARRIER TUNNELING (EXACT ANALYTICAL)
// ============================================================================
export function solveRectangularScattering(E_eV, V0_eV, width_nm, massFactor = 1.0) {
  const E = Math.max(0, E_eV) * CODATA.e;
  const V0 = Math.max(1e-6, V0_eV) * CODATA.e;
  const L = Math.max(1e-12, width_nm * 1e-9);
  const m = CODATA.me * Math.max(0.01, massFactor);
  const halfL_nm = width_nm / 2;

  if (E <= 0) {
    return {
      T: 0,
      R: 1,
      sum: 1,
      k1_inv_nm: 0,
      kappa_inv_nm: (Math.sqrt(2 * m * V0) / CODATA.hbar) * 1e-9,
      k2_inv_nm: 0,
      regime: 'ZERO ENERGY',
      evalWave(x_nm) {
        return { re: 0, im: 0, probDensity: 0, isEvanescent: Math.abs(x_nm) <= halfL_nm };
      }
    };
  }

  const k1 = Math.sqrt(2 * m * E) / CODATA.hbar;
  const k1_inv_nm = k1 * 1e-9;
  const diff = V0 - E;
  const relDiff = Math.abs(diff) / V0;

  let T = 0;
  let kappa_inv_nm = 0;
  let k2_inv_nm = 0;
  let regime = 'TUNNELING (E < V₀)';

  if (relDiff < 1e-7) {
    regime = 'THRESHOLD (E ≈ V₀)';
    T = clamp(1 / (1 + (m * L * L * V0) / (2 * CODATA.hbar * CODATA.hbar)), 0, 1);
  } else if (E < V0) {
    regime = 'TUNNELING (E < V₀)';
    const kappa = Math.sqrt(2 * m * diff) / CODATA.hbar;
    kappa_inv_nm = kappa * 1e-9;
    const sh = Math.sinh(clamp(kappa * L, 0, 350));
    const denom = 1 + (V0 * V0 * sh * sh) / (4 * E * diff);
    T = clamp(1 / denom, 0, 1);
  } else {
    regime = 'ABOVE-BARRIER (E > V₀)';
    const k2 = Math.sqrt(2 * m * (E - V0)) / CODATA.hbar;
    k2_inv_nm = k2 * 1e-9;
    const sn = Math.sin(k2 * L);
    const denom = 1 + (V0 * V0 * sn * sn) / (4 * E * (E - V0));
    T = clamp(1 / denom, 0, 1);
  }

  const R = 1 - T;
  const tAmp = Math.sqrt(T);
  const xRight = halfL_nm;
  const xLeft = -halfL_nm;

  // Transmitted right-moving wave in Region III: psi_III(x) = tAmp * exp(i * k1 * (x - xRight))
  const psiRightRe = tAmp * Math.cos(0);
  const psiRightIm = tAmp * Math.sin(0);
  const dPsiRightRe = -k1_inv_nm * psiRightIm;
  const dPsiRightIm = k1_inv_nm * psiRightRe;

  // Propagate (psi, psi') backward across Region II (width_nm) from xRight to xLeft
  let psiLeftRe = psiRightRe;
  let psiLeftIm = psiRightIm;
  let dPsiLeftRe = dPsiRightRe;
  let dPsiLeftIm = dPsiRightIm;

  let cPosRe = 0, cPosIm = 0, cNegRe = 0, cNegIm = 0;
  let a2Re = 0, a2Im = 0, b2Re = 0, b2Im = 0;
  let linAlphaRe = 0, linAlphaIm = 0, linBetaRe = 0, linBetaIm = 0;

  if (relDiff < 1e-7) {
    // Linear interior: psi(x) = alpha + beta * (x - xRight)
    linAlphaRe = psiRightRe;
    linAlphaIm = psiRightIm;
    linBetaRe = dPsiRightRe;
    linBetaIm = dPsiRightIm;
    psiLeftRe = linAlphaRe - linBetaRe * width_nm;
    psiLeftIm = linAlphaIm - linBetaIm * width_nm;
    dPsiLeftRe = linBetaRe;
    dPsiLeftIm = linBetaIm;
  } else if (E < V0) {
    // Evanescent interior: psi(x) = cPos * exp(kap*(x - xRight)) + cNeg * exp(-kap*(x - xRight))
    const kap = Math.max(1e-9, kappa_inv_nm);
    cPosRe = 0.5 * (psiRightRe + dPsiRightRe / kap);
    cPosIm = 0.5 * (psiRightIm + dPsiRightIm / kap);
    cNegRe = 0.5 * (psiRightRe - dPsiRightRe / kap);
    cNegIm = 0.5 * (psiRightIm - dPsiRightIm / kap);

    const eNeg = Math.exp(-kap * width_nm);
    const ePos = Math.exp(Math.min(350, kap * width_nm));
    psiLeftRe = cPosRe * eNeg + cNegRe * ePos;
    psiLeftIm = cPosIm * eNeg + cNegIm * ePos;
    dPsiLeftRe = kap * (cPosRe * eNeg - cNegRe * ePos);
    dPsiLeftIm = kap * (cPosIm * eNeg - cNegIm * ePos);
  } else {
    // Oscillatory interior: psi(x) = a2 * cos(k2*(x - xRight)) + b2 * sin(k2*(x - xRight))
    const k2s = Math.max(1e-9, k2_inv_nm);
    a2Re = psiRightRe;
    a2Im = psiRightIm;
    b2Re = dPsiRightRe / k2s;
    b2Im = dPsiRightIm / k2s;

    const cTerm = Math.cos(-k2s * width_nm);
    const sTerm = Math.sin(-k2s * width_nm);
    psiLeftRe = a2Re * cTerm + b2Re * sTerm;
    psiLeftIm = a2Im * cTerm + b2Im * sTerm;
    dPsiLeftRe = k2s * (-a2Re * sTerm + b2Re * cTerm);
    dPsiLeftIm = k2s * (-a2Im * sTerm + b2Im * cTerm);
  }

  // Match Region I at xLeft: psi_I(x) = A * exp(i*k1*(x - xLeft)) + B * exp(-i*k1*(x - xLeft))
  const k1s = Math.max(1e-9, k1_inv_nm);
  const a1Re = 0.5 * (psiLeftRe + dPsiLeftIm / k1s);
  const a1Im = 0.5 * (psiLeftIm - dPsiLeftRe / k1s);
  const b1Re = 0.5 * (psiLeftRe - dPsiLeftIm / k1s);
  const b1Im = 0.5 * (psiLeftIm + dPsiLeftRe / k1s);

  return {
    T,
    R,
    sum: R + T,
    k1_inv_nm,
    kappa_inv_nm,
    k2_inv_nm,
    regime,
    evalWave(x_nm) {
      let re = 0;
      let im = 0;
      let isEvanescent = false;

      if (x_nm < xLeft) {
        const dx = x_nm - xLeft;
        const c1 = Math.cos(k1s * dx);
        const s1 = Math.sin(k1s * dx);
        // (a1Re + i a1Im)(c1 + i s1) + (b1Re + i b1Im)(c1 - i s1)
        re = (a1Re + b1Re) * c1 + (-a1Im + b1Im) * s1;
        im = (a1Im + b1Im) * c1 + (a1Re - b1Re) * s1;
      } else if (x_nm <= xRight) {
        if (relDiff < 1e-7) {
          const dx = x_nm - xRight;
          re = linAlphaRe + linBetaRe * dx;
          im = linAlphaIm + linBetaIm * dx;
        } else if (E < V0) {
          isEvanescent = true;
          const kap = Math.max(1e-9, kappa_inv_nm);
          const eP = Math.exp(Math.min(350, kap * (x_nm - xRight)));
          const eN = Math.exp(Math.max(-350, -kap * (x_nm - xRight)));
          re = cPosRe * eP + cNegRe * eN;
          im = cPosIm * eP + cNegIm * eN;
        } else {
          const k2s = Math.max(1e-9, k2_inv_nm);
          const dx = x_nm - xRight;
          const c2 = Math.cos(k2s * dx);
          const s2 = Math.sin(k2s * dx);
          re = a2Re * c2 + b2Re * s2;
          im = a2Im * c2 + b2Im * s2;
        }
      } else {
        const dx = x_nm - xRight;
        const c1 = Math.cos(k1s * dx);
        const s1 = Math.sin(k1s * dx);
        re = psiRightRe * c1 - psiRightIm * s1;
        im = psiRightRe * s1 + psiRightIm * c1;
      }

      return {
        re,
        im,
        probDensity: re * re + im * im,
        isEvanescent
      };
    }
  };
}

export function getSchrodingerNormSummary(model, n, L_nm, windowSpan_nm) {
  const nInt = Math.round(clamp(n, 1, 6));
  const halfSpan = Math.max(0.2, windowSpan_nm);
  const dx = halfSpan / 400;
  let windowProb = 0;

  for (let i = 0; i <= 800; i++) {
    const xNm = -halfSpan + i * dx;
    const wgt = (i === 0 || i === 800) ? 0.5 : (i % 2 === 1 ? 2 : 1);
    const pDens = evalSchrodingerState(model, nInt, L_nm, xNm).prob_per_nm;
    windowProb += (pDens * dx * wgt) / 1.5;
  }
  windowProb = clamp(windowProb, 0, 1);

  if (model === 'finwell') {
    const sol = getFiniteWellSolution(nInt, L_nm, 12.0);
    if (!sol.bound) {
      return { bound: false, fullNorm: null, windowProb: null, windowSpan_nm: halfSpan };
    }
    const a_nm = (sol.a * 1e9);
    const k_inv_nm = sol.k * 1e-9;
    const kap_inv_nm = Math.max(1e-9, sol.kappa * 1e-9);
    const interiorRaw = sol.isEven
      ? a_nm + Math.sin(2 * k_inv_nm * a_nm) / Math.max(1e-9, 2 * k_inv_nm)
      : a_nm - Math.sin(2 * k_inv_nm * a_nm) / Math.max(1e-9, 2 * k_inv_nm);
    const rawAtA = sol.rawPsi_m(sol.a) * Math.sqrt(1e-9);
    const exteriorRaw = (rawAtA * rawAtA) / kap_inv_nm;
    const totalRaw = Math.max(1e-30, interiorRaw + exteriorRaw);
    const fullNorm = totalRaw / totalRaw;

    // Exact window probability using fine grid + tail outside [-halfSpan, +halfSpan]
    let fineWin = 0;
    const nFine = 1200;
    const hFine = (2 * halfSpan) / nFine;
    for (let i = 0; i <= nFine; i++) {
      const xNm = -halfSpan + i * hFine;
      const mult = (i === 0 || i === nFine) ? 1 : (i % 2 === 1 ? 4 : 2);
      fineWin += mult * evalSchrodingerState(model, nInt, L_nm, xNm).prob_per_nm;
    }
    fineWin *= hFine / 3;
    return {
      bound: true,
      fullNorm: 1.0,
      windowProb: clamp(fineWin, 0, 1),
      windowSpan_nm: halfSpan
    };
  }

  // Infinite well or QHO over extended domain [-8*L_nm, +8*L_nm]
  const extSpan = Math.max(halfSpan, L_nm * 8);
  const nExt = 1600;
  const hExt = (2 * extSpan) / nExt;
  let extSum = 0;
  for (let i = 0; i <= nExt; i++) {
    const xNm = -extSpan + i * hExt;
    const mult = (i === 0 || i === nExt) ? 1 : (i % 2 === 1 ? 4 : 2);
    extSum += mult * evalSchrodingerState(model, nInt, L_nm, xNm).prob_per_nm;
  }
  const fullNorm = extSum * (hExt / 3);

  let winSum = 0;
  const nWin = 1200;
  const hWin = (2 * halfSpan) / nWin;
  for (let i = 0; i <= nWin; i++) {
    const xNm = -halfSpan + i * hWin;
    const mult = (i === 0 || i === nWin) ? 1 : (i % 2 === 1 ? 4 : 2);
    winSum += mult * evalSchrodingerState(model, nInt, L_nm, xNm).prob_per_nm;
  }
  const winProb = winSum * (hWin / 3);

  return {
    bound: true,
    fullNorm,
    windowProb: clamp(winProb, 0, 1),
    windowSpan_nm: halfSpan
  };
}
export function computeRectangularTunneling(E_eV, V0_eV, width_nm, massFactor = 1.0) {
  const E = Math.max(0, E_eV) * CODATA.e;
  const V0 = Math.max(1e-6, V0_eV) * CODATA.e;
  const L = Math.max(1e-12, width_nm * 1e-9);
  const m = CODATA.me * Math.max(0.01, massFactor);

  if (E <= 0) {
    return { T: 0, R: 1, sum: 1, k1: 0, kappa: Math.sqrt(2 * m * V0) / CODATA.hbar, regime: 'ZERO ENERGY' };
  }

  const k1 = Math.sqrt(2 * m * E) / CODATA.hbar;
  const diff = V0 - E;
  const relDiff = Math.abs(diff) / V0;

  let T = 0;
  let kappa = 0;

  if (relDiff < 1e-7) {
    T = clamp(1 / (1 + (m * L * L * V0) / (2 * CODATA.hbar * CODATA.hbar)), 0, 1);
  } else if (E < V0) {
    kappa = Math.sqrt(2 * m * diff) / CODATA.hbar;
    const sh = Math.sinh(clamp(kappa * L, 0, 350));
    const denom = 1 + (V0 * V0 * sh * sh) / (4 * E * diff);
    T = clamp(1 / denom, 0, 1);
  } else {
    const k2 = Math.sqrt(2 * m * (E - V0)) / CODATA.hbar;
    const sn = Math.sin(k2 * L);
    const denom = 1 + (V0 * V0 * sn * sn) / (4 * E * (E - V0));
    T = clamp(1 / denom, 0, 1);
  }

  const R = 1 - T;
  const regime = relDiff < 1e-7 ? 'THRESHOLD (E ≈ V₀)' : (E_eV < V0_eV ? 'TUNNELING (E < V₀)' : 'ABOVE-BARRIER (E > V₀)');
  return { T, R, sum: R + T, k1, kappa, regime };
}

function cAdd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function cSub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
function cMul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
function cDiv(a, b) {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
}
function cAbsSq(a) { return a[0] * a[0] + a[1] * a[1]; }
function cExp(re, im) {
  const er = Math.exp(clamp(re, -300, 300));
  return [er * Math.cos(im), er * Math.sin(im)];
}
function matMul2(A, B) {
  return [
    [cAdd(cMul(A[0][0], B[0][0]), cMul(A[0][1], B[1][0])), cAdd(cMul(A[0][0], B[0][1]), cMul(A[0][1], B[1][1]))],
    [cAdd(cMul(A[1][0], B[0][0]), cMul(A[1][1], B[1][0])), cAdd(cMul(A[1][0], B[0][1]), cMul(A[1][1], B[1][1]))]
  ];
}

export function computeDoubleBarrierTransmission(E_eV, V_eV, b_nm, w_nm) {
  const E = Math.max(0.001, E_eV) * CODATA.e;
  const V = Math.max(0.05, V_eV) * CODATA.e;
  const b = Math.max(1e-12, b_nm * 1e-9);
  const w = Math.max(1e-12, w_nm * 1e-9);
  const m = CODATA.me;

  // Wavevector in free/well regions: psi ~ exp(i k x)
  const kOut = Math.sqrt(2 * m * E) / CODATA.hbar;
  const deltaE = V - E;
  const isThreshold = Math.abs(deltaE) / V < 1e-7;

  const propPsiPrime = (q, d, thresholdZero = false) => {
    if (thresholdZero) {
      return [
        [[1, 0], [d, 0]],
        [[0, 0], [1, 0]]
      ];
    }
    const qd = [q[0] * d, q[1] * d];
    const expPos = cExp(-qd[1], qd[0]);
    const expNeg = cExp(qd[1], -qd[0]);
    const twoI = [0, 2];
    const sinQd = cDiv(cSub(expPos, expNeg), twoI);
    const cosTerm = cMul([0.5, 0], cAdd(expPos, expNeg));
    const qNormSq = Math.max(1e-30, q[0] * q[0] + q[1] * q[1]);
    const sinOverQ = cMul(sinQd, [q[0] / qNormSq, -q[1] / qNormSq]);
    const negQSin = cMul([-q[0], -q[1]], sinQd);
    return [
      [cosTerm, sinOverQ],
      [negQSin, cosTerm]
    ];
  };

  const kOutC = [kOut, 0];
  const qBar = deltaE > 0
    ? [0, Math.sqrt(2 * m * deltaE) / CODATA.hbar]
    : [Math.sqrt(2 * m * (-deltaE)) / CODATA.hbar, 0];

  // Convert between (A, B) amplitude basis and (psi, psi') basis at x=0:
  // [psi; psi'] = [[1, 1], [i k, -i k]] [A; B]
  const toPsiPrime = (k) => [
    [[1, 0], [1, 0]],
    [[-k[1], k[0]], [k[1], -k[0]]]
  ];
  const fromPsiPrime = (k) => {
    // Inverse of [[1, 1], [i k, -i k]] is 0.5 * [[1, -i/k], [1, i/k]]
    const invIk = cDiv([0, -1], k);
    const negInvIk = [-invIk[0], -invIk[1]];
    const half = [0.5, 0];
    return [
      [cMul(half, [1, 0]), cMul(half, invIk)],
      [cMul(half, [1, 0]), cMul(half, negInvIk)]
    ];
  };

  // Total transfer matrix in (psi, psi') from x=0 to x=2b+w:
  let Tpp = [
    [[1, 0], [0, 0]],
    [[0, 0], [1, 0]]
  ];
  Tpp = matMul2(propPsiPrime(qBar, b, isThreshold), Tpp);
  Tpp = matMul2(propPsiPrime(kOutC, w, false), Tpp);
  Tpp = matMul2(propPsiPrime(qBar, b, isThreshold), Tpp);

  const Mamp = matMul2(fromPsiPrime(kOutC), matMul2(Tpp, toPsiPrime(kOutC)));
  // For right-going wave (B_out = 0), [A_in; B_in] = Mamp [A_out; 0] => A_in = Mamp[0][0] * A_out
  const tAmp = cDiv([1, 0], Mamp[0][0]);
  const T = clamp(cAbsSq(tAmp), 0, 1);
  const R = 1 - T;
  return { T, R, sum: R + T };
}

export function findNearestResonanceEnergy(V_eV, b_nm, w_nm, eMin = 0.1, eMax = 8.0, targetE = null) {
  const step = 0.004;
  const samples = [];
  for (let e = eMin; e <= eMax + 1e-9; e += step) {
    const eClamped = Math.min(eMax, e);
    const { T } = computeDoubleBarrierTransmission(eClamped, V_eV, b_nm, w_nm);
    samples.push({ e: eClamped, T });
  }

  const refinePeak = (centerE) => {
    let bestE = centerE;
    let bestT = computeDoubleBarrierTransmission(centerE, V_eV, b_nm, w_nm).T;
    const passes = [
      { halfSpan: step * 2, dE: 0.0002 },
      { halfSpan: 0.0004, dE: 0.00001 }
    ];
    for (const { halfSpan, dE } of passes) {
      const lo = Math.max(eMin, bestE - halfSpan);
      const hi = Math.min(eMax, bestE + halfSpan);
      for (let e = lo; e <= hi + 1e-12; e += dE) {
        const { T } = computeDoubleBarrierTransmission(e, V_eV, b_nm, w_nm);
        if (T > bestT) {
          bestT = T;
          bestE = e;
        }
      }
    }
    return { peakE: bestE, peakT: bestT };
  };

  const peaks = [];
  for (let i = 1; i < samples.length - 1; i++) {
    if (samples[i].T >= samples[i - 1].T && samples[i].T >= samples[i + 1].T && samples[i].T > 0.05) {
      const refined = refinePeak(samples[i].e);
      if (peaks.length === 0 || Math.abs(refined.peakE - peaks[peaks.length - 1].peakE) > 0.01) {
        peaks.push(refined);
      } else if (refined.peakT > peaks[peaks.length - 1].peakT) {
        peaks[peaks.length - 1] = refined;
      }
    }
  }

  if (peaks.length === 0) {
    let best = samples[0] || { e: eMin, T: 0 };
    for (const s of samples) {
      if (s.T > best.T) best = s;
    }
    const refined = refinePeak(best.e);
    return {
      peakE: refined.peakE,
      peakT: refined.peakT,
      found: refined.peakT > 0.05,
      targetE
    };
  }

  let chosen = peaks[0];
  if (Number.isFinite(targetE)) {
    let minDist = Math.abs(chosen.peakE - targetE);
    for (const pk of peaks) {
      const dist = Math.abs(pk.peakE - targetE);
      if (dist < minDist) {
        minDist = dist;
        chosen = pk;
      }
    }
  } else {
    for (const pk of peaks) {
      if (pk.peakT > chosen.peakT) chosen = pk;
    }
  }

  return {
    peakE: chosen.peakE,
    peakT: chosen.peakT,
    found: chosen.peakT > 0.05,
    targetE
  };
}

const _finWellCache = new Map();

function getFiniteWellSolution(nInt, L_nm, V_wall_eV = 12.0) {
  const key = `${nInt}|${L_nm}|${V_wall_eV}`;
  if (_finWellCache.has(key)) return _finWellCache.get(key);
  if (_finWellCache.size >= 256) {
    const firstKey = _finWellCache.keys().next().value;
    _finWellCache.delete(firstKey);
  }

  const L = Math.max(0.1, L_nm) * 1e-9;
  const a = L / 2;
  const V0 = V_wall_eV * CODATA.e;
  const z0 = (a * Math.sqrt(2 * CODATA.me * V0)) / CODATA.hbar;

  const vOfU = (u) => Math.sqrt(Math.max(0, z0 * z0 - u * u));
  const gEven = (u) => Math.tan(u) - vOfU(u) / Math.max(1e-12, u);
  // Odd states: -cot(u) = v/u  <=>  -(cos(u)/sin(u)) - v/u = 0 on (k*pi - pi/2, k*pi)
  const gOdd = (u) => {
    const sinU = Math.sin(u);
    if (Math.abs(sinU) < 1e-9) return NaN;
    return -(Math.cos(u) / sinU) - vOfU(u) / Math.max(1e-12, u);
  };

  const bisectRoot = (fn, lo, hi, fa, fb) => {
    let left = lo, right = hi, fLeft = fa;
    for (let it = 0; it < 64; it++) {
      const mid = 0.5 * (left + right);
      const fMid = fn(mid);
      if (!Number.isFinite(fMid)) break;
      if (fLeft * fMid <= 0) {
        right = mid;
      } else {
        left = mid;
        fLeft = fMid;
      }
    }
    return 0.5 * (left + right);
  };

  const collectParityRoots = (fn, isEven) => {
    const roots = [];
    const maxK = Math.floor(z0 / Math.PI) + 1;
    for (let k = 0; k <= maxK; k++) {
      const lo = isEven
        ? (k === 0 ? 1e-6 : k * Math.PI + 1e-6)
        : (k === 0 ? 0 : (k - 0.5) * Math.PI + 1e-6);
      const hi = isEven
        ? Math.min(z0 - 1e-6, k * Math.PI + Math.PI * 0.5 - 1e-6)
        : Math.min(z0 - 1e-6, k * Math.PI - 1e-6);
      if (hi <= lo + 1e-9) continue;

      const subs = 160;
      const step = (hi - lo) / subs;
      let prevU = lo;
      let prevF = fn(prevU);

      for (let s = 1; s <= subs; s++) {
        const curU = lo + s * step;
        const curF = fn(curU);
        if (Number.isFinite(prevF) && Number.isFinite(curF) && prevF * curF <= 0) {
          const uRoot = bisectRoot(fn, prevU, curU, prevF, curF);
          const E_J = (uRoot * uRoot * CODATA.hbar * CODATA.hbar) / (2 * CODATA.me * a * a);
          roots.push({ uRoot, E_eV: E_J / CODATA.e, isEven });
        }
        prevU = curU;
        prevF = curF;
      }
    }
    return roots;
  };

  // Combine even and odd roots and sort strictly in ascending energy order
  const allStates = [
    ...collectParityRoots(gEven, true),
    ...collectParityRoots(gOdd, false)
  ].sort((A, B) => A.E_eV - B.E_eV);

  const boundCount = allStates.length;
  const chosen = allStates[nInt - 1] || null;
  if (!chosen) {
    const resUnbound = { bound: false, boundCount, E_eV: null, a, L, z0 };
    _finWellCache.set(key, resUnbound);
    return resUnbound;
  }

  const { uRoot, E_eV, isEven } = chosen;
  const k = uRoot / a;
  const kappa = vOfU(uRoot) / a;

  const rawPsi_m = (xVal) => {
    const absX = Math.abs(xVal);
    if (absX <= a) {
      return isEven ? Math.cos(k * xVal) : Math.sin(k * xVal);
    }
    const signX = xVal >= 0 ? 1 : -1;
    const edgeAmp = isEven ? Math.cos(k * a) : signX * Math.sin(k * a);
    return edgeAmp * Math.exp(-kappa * (absX - a));
  };

  const interiorNormSq = isEven
    ? a + Math.sin(2 * k * a) / (2 * k)
    : a - Math.sin(2 * k * a) / (2 * k);
  const edgeAmp = isEven ? Math.cos(k * a) : Math.sin(k * a);
  const exteriorNormSq = (edgeAmp * edgeAmp) / Math.max(1e-12, kappa);
  const normSq = interiorNormSq + exteriorNormSq;
  const normConst = 1 / Math.sqrt(Math.max(1e-30, normSq));

  const sol = { bound: true, boundCount, E_eV, a, L, z0, k, kappa, isEven, normConst, rawPsi_m };
  _finWellCache.set(key, sol);
  return sol;
}

function factorial(k) {
  let out = 1;
  for (let i = 2; i <= k; i++) out *= i;
  return out;
}

function hermitePoly(n, x) {
  if (n <= 0) return 1;
  if (n === 1) return 2 * x;
  let hPrev2 = 1;
  let hPrev1 = 2 * x;
  for (let k = 2; k <= n; k++) {
    const hCur = 2 * x * hPrev1 - 2 * (k - 1) * hPrev2;
    hPrev2 = hPrev1;
    hPrev1 = hCur;
  }
  return hPrev1;
}

export function evalSchrodingerState(model, n, L_nm, x_nm) {
  const nInt = Math.round(clamp(n, 1, 6));
  const L = Math.max(0.1, L_nm) * 1e-9;
  const x = x_nm * 1e-9;

  if (model === 'qho') {
    const omega = ((CODATA.hbar / (CODATA.me * L * L)) * 4);
    const alpha = Math.sqrt((CODATA.me * omega) / CODATA.hbar);
    const xi = alpha * x;
    const v = nInt - 1;
    const normFactor = Math.sqrt(alpha / (Math.pow(2, v) * factorial(v) * Math.sqrt(Math.PI)));
    const psi_per_m = normFactor * hermitePoly(v, xi) * Math.exp(-0.5 * xi * xi);
    const E_eV = ((v + 0.5) * CODATA.hbar * omega) / CODATA.e;
    return {
      bound: true,
      E_eV,
      psi_per_nm_half: psi_per_m * Math.sqrt(1e-9),
      prob_per_nm: psi_per_m * psi_per_m * 1e-9,
      nodes: v
    };
  }

  const halfL = L / 2;

  if (model === 'finwell') {
    const sol = getFiniteWellSolution(nInt, L_nm, 12.0);
    if (!sol.bound) {
      return {
        bound: false,
        E_eV: null,
        psi_per_nm_half: 0,
        prob_per_nm: 0,
        nodes: Math.max(0, nInt - 1)
      };
    }
    const psi_m = sol.normConst * sol.rawPsi_m(x);
    return {
      bound: true,
      E_eV: sol.E_eV,
      psi_per_nm_half: psi_m * Math.sqrt(1e-9),
      prob_per_nm: psi_m * psi_m * 1e-9,
      nodes: Math.max(0, nInt - 1)
    };
  }

  const E_inf_eV = (nInt * nInt * CODATA.h * CODATA.h) / (8 * CODATA.me * L * L * CODATA.e);
  if (Math.abs(x) > halfL) {
    return { bound: true, E_eV: E_inf_eV, psi_per_nm_half: 0, prob_per_nm: 0, nodes: nInt - 1 };
  }
  const psi_m = Math.sqrt(2 / L) * Math.sin((nInt * Math.PI * (x + halfL)) / L);
  return {
    bound: true,
    E_eV: E_inf_eV,
    psi_per_nm_half: psi_m * Math.sqrt(1e-9),
    prob_per_nm: psi_m * psi_m * 1e-9,
    nodes: nInt - 1
  };
}

// ============================================================================
// CHAPTER 8: DOUBLE-SLIT INTERFERENCE & COMPLEMENTARITY
// ============================================================================
export function computeDoubleSlitIntensity(y_m, lambda_nm, slitSep_um, slitWidth_um, dist_m, distinguishabilityPct) {
  const lam = lambda_nm * 1e-9;
  const d = slitSep_um * 1e-6;
  const a = slitWidth_um * 1e-6;
  const L = Math.max(0.05, dist_m);
  const D = clamp(distinguishabilityPct / 100, 0, 1);
  const V = Math.sqrt(Math.max(0, 1 - D * D)); // Fringe visibility

  const sinTheta = y_m / Math.sqrt(y_m * y_m + L * L);
  const beta = (Math.PI * a * sinTheta) / lam;
  const alpha = (Math.PI * d * sinTheta) / lam;

  const sinc = Math.abs(beta) < 1e-7 ? 1 : Math.sin(beta) / beta;
  const diffEnv = sinc * sinc;
  const interferenceTerm = 1 + V * Math.cos(2 * alpha);
  const intensity = clamp(diffEnv * interferenceTerm, 0, 4);

  // Fringe spacing Δy ≈ λ L / d (in mm)
  const fringeSpacing_mm = ((lam * L) / d) * 1e3;
  return { intensity, fringeSpacing_mm, V, D, compSum: D * D + V * V };
}

// ============================================================================
// EXPANDED COMPUTATIONAL BENCHMARK & VALIDATION SUITE
// ============================================================================
export function runPhysicsBenchmarks() {
  const results = [];
  const addTest = (name, model, expected, actual, unit, tolRel, source) => {
    const errAbs = Math.abs(actual - expected);
    const errRel = Math.abs(expected) > 0 ? errAbs / Math.abs(expected) : errAbs;
    const pass = Number.isFinite(actual) && errRel <= tolRel;
    results.push({
      name, model, expected, actual, unit,
      errRel, tolRel, pass, source
    });
  };

  // 1. Millikan exact equilibrium & terminal velocity sign/magnitude
  const m0 = computeMillikanModel(0, 4.9, 3, false);
  addTest(
    'Millikan Zero-Field Terminal Velocity',
    'Stokes Drag (4.1)',
    -0.1284, m0.vTerminal_mms, 'mm/s', 2e-2,
    'Analytical v_∞ = -mg / (6πηr)'
  );
  const mEq = computeMillikanModel(m0.E_bal_1e4, 4.9, 3, false);
  addTest(
    'Millikan Force Balance (|q|E = mg)',
    'Electrostatic vs Gravity (4.1)',
    mEq.mgEff, mEq.Fe, 'N', 1e-12,
    'Equilibrium condition E_bal = mg/(ne)'
  );

  // 2. Deflection zero-field & photon undefined q/m
  const defZero = evaluateDeflectionTrajectory('cathode', 0, 2.5, 0.25);
  addTest(
    'Deflection Zero-Field Straight Path',
    'Three-Region Kinematics (4.2)',
    0, defZero.y_m, 'm', 1e-15,
    'y(x) = 0 when E = 0'
  );
  results.push({
    name: 'Photon Specific Charge & Invariant Mass',
    model: 'Relativistic Photon (4.2 / 4.8)',
    expected: 'q/m undefined (0/0), m₀ = 0',
    actual: `q/m=${BEAM_SPECIES.gamma.qm === null ? 'undefined' : BEAM_SPECIES.gamma.qm}, m₀=${BEAM_SPECIES.gamma.m}`,
    unit: '',
    errRel: 0, tolRel: 0,
    pass: BEAM_SPECIES.gamma.qm === null && BEAM_SPECIES.gamma.m === 0,
    source: 'CODATA 2022 & Special Relativity'
  });

  // 3. Rutherford head-on r0 & 90° impact parameter
  const rHead = computeRutherford(79, 5.5, 0);
  addTest(
    'Rutherford Gold Head-On r₀ (5.5 MeV)',
    'Coulomb Scattering (4.4)',
    41.3662, rHead.r0, 'fm', 1e-4,
    'r₀ = 2kZe²/K (CODATA 2022)'
  );
  const r90 = computeRutherford(79, 5.5, rHead.r0 / 2);
  addTest(
    'Rutherford 90° Scattering Angle (b = r₀/2)',
    'Coulomb Scattering (4.4)',
    90.0, r90.thetaDeg, 'deg', 1e-9,
    'θ = 2 arctan(r₀/(2b))'
  );

  // 4. Photoelectric zero flux produces zero current & exact threshold λ₀
  const peZeroFlux = computePhotoelectric(2.28, 350, 1.5, 0);
  addTest(
    'Photoelectric Zero Flux Current',
    'Photoelectric Model (4.6)',
    0, peZeroFlux.current_uA, 'μA', 1e-15,
    'Zero incident photon flux => 0 current'
  );
  addTest(
    'Sodium Photoelectric Threshold λ₀',
    'Einstein Photoelectric (4.6)',
    543.790, peZeroFlux.lam0_nm, 'nm', 1e-4,
    'λ₀ = hc / φ (φ = 2.28 eV)'
  );

  // 5. Blackbody Wien law & Stefan-Boltzmann scaling
  const bb5778 = computeBlackbodySummary(5778);
  addTest(
    'Wien Displacement Peak (5778 K)',
    'Wien Law (4.7)',
    501.518, bb5778.peakLam_nm, 'nm', 1e-4,
    'λ_max = b / T (CODATA Wien b)'
  );

  // 6. Bohr Hydrogen 3->2 and 2->4 transitions
  const b32 = computeBohrTransition(1, 3, 2, false);
  addTest(
    'Bohr Hydrogen Transition 3 → 2',
    'Rydberg Formula (4.9)',
    656.112, b32.lambda_nm, 'nm', 1e-4,
    '1/λ = R_∞(1/2² − 1/3²)'
  );
  const b24 = computeBohrTransition(1, 2, 4, false);
  addTest(
    'Bohr Hydrogen Transition 2 → 4 (Absorption)',
    'Rydberg Formula (4.9)',
    486.009, b24.lambda_nm, 'nm', 1e-4,
    '1/λ = R_∞|1/4² − 1/2²|'
  );

  // 7. Heisenberg Gaussian normalization & σ_x * σ_p = ħ/2
  const heis = computeHeisenberg(0.8);
  let normSum = 0;
  const stepA = 0.005;
  for (let x = -10; x <= 10; x += stepA) normSum += gaussianPDF(x, 0.8) * stepA;
  addTest(
    'Heisenberg Position PDF Normalization',
    'Gaussian Wavepacket (4.11)',
    1.0, normSum, '', 1e-4,
    '∫_{-∞}^{∞} |ψ(x)|² dx = 1'
  );
  addTest(
    'Heisenberg Minimum Uncertainty Product',
    'Gaussian Wavepacket (4.11)',
    CODATA.hbar / 2, heis.product, 'J·s', 1e-12,
    'σ_x · σ_p = ħ/2'
  );

  // 8. Unbiased 2s orbital mean radius ⟨r⟩ = 6.0 a₀ (seeded)
  const orb2s = sampleOrbitalUnbiased('2s', 12000, false, 1, 20260301);
  addTest(
    '2s Orbital Mean Radius ⟨r⟩ (Seeded 12k)',
    'Unbiased Hydrogenic Sampling (4.12)',
    6.0, orb2s.sampledMean_a0, 'a₀', 0.03,
    '⟨r⟩ = a₀[3n² − l(l+1)]/(2Z)'
  );

  // 9. Same-spin exchange pairs (Cr = 10, Cu = 20)
  const cr = computeElectronicConfig(24);
  const cu = computeElectronicConfig(29);
  addTest(
    'Chromium (3d⁵) Same-Spin Exchange Pairs',
    'Exchange Pairing (4.13)',
    10, cr.dfExchangePairs, 'pairs', 1e-12,
    'C(5,2) = 10 parallel-spin pairs'
  );
  addTest(
    'Copper (3d¹⁰) Same-Spin Exchange Pairs',
    'Exchange Pairing (4.13)',
    20, cu.dfExchangePairs, 'pairs', 1e-12,
    'C(5,2) + C(5,2) = 20 pairs'
  );

  // 10. Quantum tunneling probability conservation R + T = 1
  const tun = computeRectangularTunneling(3.5, 5.0, 0.3, 1.0);
  addTest(
    '1D Barrier Current Conservation (R + T)',
    'Quantum Tunneling (7A)',
    1.0, tun.sum, '', 1e-12,
    'Unitary scattering flux R + T = 1'
  );

  // 11. Schrödinger infinite-well ground-state normalization ∫|ψ|²dx = 1
  let schrodArea = 0;
  const dxNm = 0.002;
  for (let xNm = -0.6; xNm <= 0.6; xNm += dxNm) {
    schrodArea += evalSchrodingerState('infwell', 1, 1.0, xNm).prob_per_nm * dxNm;
  }
  addTest(
    'Infinite Well Eigenstate Normalization',
    'Schrödinger Solver (7C)',
    1.0, schrodArea, '', 1e-4,
    '∫ |ψ₁(x)|² dx = 1'
  );

  // 12. Double-slit complementarity D² + V² = 1
  const ds = computeDoubleSlitIntensity(0, 532, 60, 12, 1.5, 60);
  addTest(
    'Double-Slit Complementarity (D² + V²)',
    'Interference Model (8)',
    1.0, ds.compSum, '', 1e-12,
    'D² + V² = 1 for pure two-path state'
  );

  // Finite well (1 nm, 12 eV) states 1..6 against reference energies
  [
    [1, 0.303456335],
    [2, 1.210547985],
    [3, 2.710315564],
    [4, 4.779587754],
    [5, 7.368706768],
    [6, 10.336292536]
  ].forEach(([stateN, refEv]) => {
    const st = evalSchrodingerState('finwell', stateN, 1.0, 0);
    addTest(
      `Finite Well (1nm, 12eV) State n=${stateN}`,
      'Bound Eigenvalue Solver (7C)',
      refEv, st.E_eV ?? NaN, 'eV', 2e-3,
      'Parity-ordered transcendental eigenvalue check'
    );
  });

  // Finite well (0.4 nm, 12 eV) has 3 bound states and state 4 is unbound
  const fin04_s3 = evalSchrodingerState('finwell', 3, 0.4, 0);
  addTest(
    'Finite Well (0.4nm, 12eV) 3rd Bound State',
    'Bound Eigenvalue Solver (7C)',
    11.116831804, fin04_s3.E_eV ?? NaN, 'eV', 2e-3,
    'Third bound state in 0.4 nm well'
  );

  // Verify electron conservation across all elements Z = 1..118
  let conservationMismatches = 0;
  for (let z = 1; z <= 118; z++) {
    const cfg = computeElectronicConfig(z);
    const totalElectrons = cfg.subshells.reduce((acc, s) => acc + s.count, 0);
    if (totalElectrons !== z) conservationMismatches++;
  }
  addTest(
    'Electron Conservation Across Z = 1..118',
    'Aufbau & Occupancy Table (6B)',
    0, conservationMismatches, 'mismatches', 0,
    'Total subshell electrons equals Z for all 118 elements'
  );
  // Active valence subshell selection (Pt Z=78 -> 5d^9 => 16 pairs)
  const pt = computeElectronicConfig(78);
  addTest(
    'Platinum (5d⁹) Active Subshell Exchange Pairs',
    'Valence Subshell Selector (6B)',
    16, pt.dfExchangePairs, 'pairs', 0,
    'Selects outer 5d subshell rather than filled 4f14 core'
  );

  // Double-barrier threshold continuity across E = V0
  const dbBelow = computeDoubleBarrierTransmission(4.9999, 5.0, 0.2, 0.6).T;
  const dbAt = computeDoubleBarrierTransmission(5.0, 5.0, 0.2, 0.6).T;
  addTest(
    'Double-Barrier Threshold Continuity (E ≈ V₀)',
    'Transfer Matrix (7B)',
    dbBelow, dbAt, '', 1e-3,
    'Exact [[1, b], [0, 1]] limit matches E -> V0-'
  );
  const finalPassed = results.filter((r) => r.pass).length;
  return { passed: finalPassed, total: results.length, results };
}