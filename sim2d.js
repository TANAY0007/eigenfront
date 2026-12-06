// ============================================================================
// EIGENFRONT v3.1.1 — PRECISION 2D INSTRUMENTS, GRAPHS & QUANTUM VISUALIZERS
// Labeled axes, units, ticks, legends, hover inspection, and analytical motion
// ============================================================================

import {
  CODATA,
  CHAMBER_GEOM,
  BEAM_SPECIES,
  clamp,
  computeMillikanModel,
  evolveMillikanAnalytical,
  evaluateDeflectionTrajectory,
  computePhotoelectric,
  planckSpectralRadiance,
  rayleighJeansRadiance,
  computeBlackbodySummary,
  evaluateLarmorDecayAtTime,
  computeBohrTransition,
  computeHeisenberg,
  gaussianPDF,
  ORBITAL_SPECS,
  evalRadialR,
  evalHydrogenicPsi,
  solveRectangularScattering,
  computeRectangularTunneling,
  computeDoubleBarrierTransmission,
  evalSchrodingerState,
  computeDoubleSlitIntensity
} from './physics.js';

export function drawAxesFrame(ctx, w, h, opts = {}) {
  const {
    padLeft = 60,
    padRight = 24,
    padTop = 36,
    padBottom = 46,
    xLabel = '',
    yLabel = '',
    xTicks = [],
    yTicks = []
  } = opts;

  const plotW = Math.max(40, w - padLeft - padRight);
  const plotH = Math.max(40, h - padTop - padBottom);

  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) {
    const gx = padLeft + (plotW * i) / 8;
    ctx.beginPath();
    ctx.moveTo(gx, padTop);
    ctx.lineTo(gx, padTop + plotH);
    ctx.stroke();
  }
  for (let j = 0; j <= 6; j++) {
    const gy = padTop + (plotH * j) / 6;
    ctx.beginPath();
    ctx.moveTo(padLeft, gy);
    ctx.lineTo(padLeft + plotW, gy);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(padLeft, padTop);
  ctx.lineTo(padLeft, padTop + plotH);
  ctx.lineTo(padLeft + plotW, padTop + plotH);
  ctx.stroke();

  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  xTicks.forEach((t) => {
    const tx = padLeft + t.norm * plotW;
    ctx.beginPath();
    ctx.moveTo(tx, padTop + plotH);
    ctx.lineTo(tx, padTop + plotH + 5);
    ctx.stroke();
    ctx.fillText(t.label, tx, padTop + plotH + 16);
  });

  ctx.textAlign = 'right';
  yTicks.forEach((t) => {
    const ty = padTop + (1 - t.norm) * plotH;
    ctx.beginPath();
    ctx.moveTo(padLeft - 5, ty);
    ctx.lineTo(padLeft, ty);
    ctx.stroke();
    ctx.fillText(t.label, padLeft - 8, ty + 3.5);
  });

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 11px "Space Grotesk", sans-serif';
  if (xLabel) {
    ctx.textAlign = 'center';
    ctx.fillText(xLabel, padLeft + plotW / 2, h - 8);
  }
  if (yLabel) {
    ctx.save();
    ctx.translate(15, padTop + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
  }

  ctx.restore();
  return { padLeft, padRight, padTop, padBottom, plotW, plotH };
}

function drawArrow(ctx, x1, y1, x2, y2, color, label) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 3) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 7 * Math.cos(ang - 0.42), y2 - 7 * Math.sin(ang - 0.42));
  ctx.lineTo(x2 - 7 * Math.cos(ang + 0.42), y2 - 7 * Math.sin(ang + 0.42));
  ctx.closePath();
  ctx.fill();

  if (label) {
    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, x2 + 8, (y1 + y2) / 2 + 4);
  }
  ctx.restore();
}

// ============================================================================
// 1. MILLIKAN OIL DROP CHAMBER (PHYSICAL POSITION, VELOCITY & TIME)
// ============================================================================
export class MillikanSim2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.paused = false;
    this.gapHeight_m = 5.0e-3; // 5.0 mm plate separation
    this.y_m = 3.2e-3;         // Height above bottom plate (0 to 5.0 mm)
    this.vy_ms = 0;            // Upward positive velocity (m/s)
    this.elapsedPhys_s = 0;    // Physical elapsed time (s)
    this.trail = [];
  }

  reset() {
    this.y_m = 3.2e-3;
    this.vy_ms = 0;
    this.elapsedPhys_s = 0;
    this.trail = [];
  }

  step(dtReal, params) {
    const model = computeMillikanModel(params.E_1e4, params.m_1e15, params.n, params.advanced);
    const speedMult = clamp(params.speedMult || 6, 1, 50);
    // Accelerated visualization time step (dt_sim = speedMult * dtReal)
    const dtSim = dtReal * speedMult;
    this.elapsedPhys_s += dtSim;

    const { yNext, vNext } = evolveMillikanAnalytical(this.y_m, this.vy_ms, dtSim, model);
    this.vy_ms = vNext;
    this.y_m = yNext;

    const margin = 0.08e-3;
    let contact = null;
    if (this.y_m >= this.gapHeight_m - margin) {
      this.y_m = this.gapHeight_m - margin;
      if (this.vy_ms > 0) this.vy_ms = 0;
      contact = 'TOP PLATE CONTACT';
    } else if (this.y_m <= margin) {
      this.y_m = margin;
      if (this.vy_ms < 0) this.vy_ms = 0;
      contact = 'BOTTOM PLATE CONTACT';
    }

    this.trail.push(this.y_m / this.gapHeight_m);
    if (this.trail.length > 55) this.trail.shift();

    const dragForce_N = -model.bDrag * this.vy_ms; // Upward positive
    return { model, dragForce_N, contact };
  }

  render(params) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const model = computeMillikanModel(params.E_1e4, params.m_1e15, params.n, params.advanced);
    const dragForce_N = -model.bDrag * this.vy_ms;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // y = 5.0 mm is TOP of chamber (norm = 0 on yTicks); y = 0.0 mm is BOTTOM (norm = 1 on yTicks)
    const frame = drawAxesFrame(ctx, w, h, {
      padLeft: 66,
      padRight: 36,
      padTop: 46,
      padBottom: 46,
      xLabel: 'Capacitor Cross-Section (+↑ Upward Force Convention)',
      yLabel: 'Height y Above Bottom Plate (mm)',
      xTicks: [
        { norm: 0, label: 'Left' },
        { norm: 0.5, label: 'Optical Axis' },
        { norm: 1, label: 'Right' }
      ],
      yTicks: [
        { norm: 0, label: '0.0 mm' },
        { norm: 0.5, label: '2.5 mm' },
        { norm: 1, label: '5.0 mm' }
      ]
    });

    const plateH = 18;
    const topY = frame.padTop - plateH;
    const botY = frame.padTop + frame.plotH;
    const chamberTop = frame.padTop + 4;
    const chamberBot = botY - 4;
    const chamberH = chamberBot - chamberTop;

    // Downward electric field lines when E > 0
    if (model.E > 0) {
      const alpha = clamp(0.08 + (params.E_1e4 / 65) * 0.25, 0.08, 0.33);
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
      ctx.lineWidth = 1.2;
      for (let i = 1; i < 7; i++) {
        const lx = frame.padLeft + (frame.plotW * i) / 7;
        ctx.beginPath();
        ctx.moveTo(lx, chamberTop + 4);
        ctx.lineTo(lx, chamberBot - 4);
        ctx.stroke();
      }
    }

    // Top (+V) & Bottom (0V) plates
    ctx.fillStyle = '#1b263b';
    ctx.strokeStyle = '#f87171';
    ctx.fillRect(frame.padLeft, topY, frame.plotW, plateH);
    ctx.strokeRect(frame.padLeft, topY, frame.plotW, plateH);

    ctx.fillStyle = '#1b263b';
    ctx.strokeStyle = '#38bdf8';
    ctx.fillRect(frame.padLeft, botY, frame.plotW, plateH);
    ctx.strokeRect(frame.padLeft, botY, frame.plotW, plateH);

    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('+ + + + + ANODE PLATE (+V, E ↓) + + + + +', frame.padLeft + frame.plotW / 2, topY + 13);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('− − − − − CATHODE PLATE (0 V) − − − − −', frame.padLeft + frame.plotW / 2, botY + 13);

    // Map height y_m in [0, 5mm] -> screen Y [chamberBot, chamberTop]
    const hFrac = clamp(this.y_m / this.gapHeight_m, 0, 1);
    const dropX = frame.padLeft + frame.plotW * 0.52;
    const dropY = chamberBot - hFrac * chamberH;
    const dropR = clamp(8 + (model.radius_um - 0.5) * 3.5, 8, 16);

    if (this.trail.length > 1) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      this.trail.forEach((hf, idx) => {
        const ty = chamberBot - hf * chamberH;
        const tx = dropX - (this.trail.length - 1 - idx) * 1.4;
        if (idx === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      });
      ctx.stroke();
    }

    const grad = ctx.createRadialGradient(dropX - 3, dropY - 3, 2, dropX, dropY, dropR + 2);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.55, '#fbbf24');
    grad.addColorStop(1, '#b45309');
    ctx.beginPath();
    ctx.arc(dropX, dropY, dropR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#030712';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.fillText(`−${model.n}e`, dropX, dropY + 3);

    // Force vectors: mg_eff downward (+screen y), Fe upward (-screen y), Drag opposite to velocity
    const baseUnit = 1e-14;
    const fgPx = clamp((model.mgEff / baseUnit) * 3.2, 18, 66);
    drawArrow(ctx, dropX, dropY + dropR + 2, dropX, dropY + dropR + 2 + fgPx, '#f87171', 'mg');

    if (model.Fe > 0) {
      const fePx = clamp((model.Fe / baseUnit) * 3.2, 10, 68);
      drawArrow(ctx, dropX, dropY - dropR - 2, dropX, dropY - dropR - 2 - fePx, '#34d399', 'qE');
    }

    if (Math.abs(dragForce_N) > 1e-18) {
      const dragPx = clamp((Math.abs(dragForce_N) / baseUnit) * 3.2, 8, 48);
      // Upward dragForce_N > 0 => negative screen-y offset
      const endY = dragForce_N > 0 ? dropY - dragPx : dropY + dragPx;
      drawArrow(ctx, dropX - dropR - 6, dropY, dropX - dropR - 6, endY, '#c084fc', 'Fd');
    }

    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f87171'; ctx.fillText('■ mg_eff (↓)', frame.padLeft + 10, chamberTop + 15);
    ctx.fillStyle = '#34d399'; ctx.fillText('■ |q|E (↑)', frame.padLeft + 10, chamberTop + 29);
    ctx.fillStyle = '#c084fc'; ctx.fillText('■ Stokes Drag Fd', frame.padLeft + 10, chamberTop + 43);
  }
}

// ============================================================================
// 2. PARTICLE & RAY DEFLECTION CHAMBER (THREE-REGION + PLATE COLLISION)
// ============================================================================
export class DeflectionSim2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.progress = 1.0;
  }

  firePulse() { this.progress = 0.0; }
  reset() { this.progress = 1.0; }

  step(dt) {
    if (this.progress < 1.0) {
      this.progress = Math.min(1.0, this.progress + dt * 0.75);
    }
  }

  render(params) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const frame = drawAxesFrame(ctx, w, h, {
      padLeft: 64,
      padRight: 30,
      padTop: 46,
      padBottom: 46,
      xLabel: 'Axial Position x (0 to 25 cm; Plates at 5–15 cm)',
      yLabel: 'Transverse Coordinate y (mm)',
      xTicks: [
        { norm: 0, label: '0 cm' },
        { norm: 0.2, label: '5 cm (In)' },
        { norm: 0.6, label: '15 cm (Out)' },
        { norm: 1.0, label: '25 cm' }
      ],
      yTicks: [
        { norm: 0, label: '−25 mm' },
        { norm: 0.5, label: '0 mm' },
        { norm: 1, label: '+25 mm' }
      ]
    });

    const g = CHAMBER_GEOM;
    const x0 = frame.padLeft;
    const xIn = x0 + (g.xEntry_m / g.totalLength_m) * frame.plotW;
    const xOut = x0 + (g.xExit_m / g.totalLength_m) * frame.plotW;
    const cy = frame.padTop + frame.plotH * 0.5;
    // Map ±25 mm (0.025 m) to half of plotH
    const pxPerM = (frame.plotH * 0.46) / g.halfGap_m;

    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 + frame.plotW, cy);
    ctx.stroke();
    ctx.restore();

    const yTopPlate = cy - g.halfGap_m * pxPerM;
    const yBotPlate = cy + g.halfGap_m * pxPerM;
    const plateThick = 12;
    const fieldPos = params.E_kVm >= 0;

    ctx.fillStyle = '#151e32';
    ctx.fillRect(xIn, yTopPlate - plateThick, xOut - xIn, plateThick);
    ctx.fillRect(xIn, yBotPlate, xOut - xIn, plateThick);
    ctx.strokeStyle = fieldPos ? '#f87171' : '#38bdf8';
    ctx.strokeRect(xIn, yTopPlate - plateThick, xOut - xIn, plateThick);
    ctx.strokeStyle = fieldPos ? '#38bdf8' : '#f87171';
    ctx.strokeRect(xIn, yBotPlate, xOut - xIn, plateThick);

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = fieldPos ? '#fca5a5' : '#7dd3fc';
    ctx.fillText(fieldPos ? '+ + + + + (+V) + + + + +' : '− − − − − (−V) − − − − −', (xIn + xOut) / 2, yTopPlate - 3);
    ctx.fillStyle = fieldPos ? '#7dd3fc' : '#fca5a5';
    ctx.fillText(fieldPos ? '− − − − − (0V) − − − − −' : '+ + + + + (0V) + + + + +', (xIn + xOut) / 2, yBotPlate + 10);

    const compareAll = params.beam === 'all';
    const keys = compareAll ? ['cathode', 'anode', 'alpha', 'gamma'] : [params.beam];
    const maxDrawM = g.totalLength_m * this.progress;

    keys.forEach((key) => {
      const sp = BEAM_SPECIES[key];
      const magFactor = (compareAll && params.scaleMode === 'magnified' && (key === 'anode' || key === 'alpha'))
        ? 100
        : 1;

      ctx.save();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = key === 'cathode' ? 2.5 : 2.1;
      ctx.beginPath();

      const steps = 110;
      let lastPx = x0;
      let lastPy = cy;

      for (let i = 0; i <= steps; i++) {
        const xm = (i / steps) * maxDrawM;
        const evalPt = evaluateDeflectionTrajectory(key, params.E_kVm, params.v_1e7, xm, g);
        const px = x0 + (evalPt.x_m / g.totalLength_m) * frame.plotW;
        const yPlotM = evalPt.collided ? evalPt.y_m : evalPt.y_m * magFactor;
        const py = clamp(cy - yPlotM * pxPerM, yTopPlate, yBotPlate);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
        lastPx = px;
        lastPy = py;
        if (evalPt.collided) break;
      }
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(lastPx, lastPy, 4.3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();

      if (this.progress > 0.65) {
        ctx.fillStyle = sp.color;
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        const suffix = magFactor > 1 ? ` (${magFactor}× vis)` : '';
        ctx.fillText(`${sp.short}${suffix}`, Math.min(x0 + frame.plotW - 86, lastPx + 6), clamp(lastPy - 6, yTopPlate + 12, yBotPlate - 6));
      }
    });
  }
}

// ============================================================================
// 3. PHOTOELECTRIC PHOTOTUBE & PHOTOCURRENT VS COLLECTOR VOLTAGE (I-V)
// ============================================================================
export class PhotoelectricSim2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.paused = false;
    this.photons = [];
    this.electrons = [];
    this.spawnAccum = 0;
  }

  reset() {
    this.photons = [];
    this.electrons = [];
    this.spawnAccum = 0;
  }

  step(dt, params) {
    const pe = computePhotoelectric(params.phi_eV, params.lambda_nm, params.V_collector, params.flux);
    // Strict zero flux => zero new photons
    if (params.flux > 0) {
      const ratePerSec = (params.flux / 100) * 22;
      this.spawnAccum += dt * ratePerSec;
      while (this.spawnAccum >= 1 && this.photons.length < 50) {
        this.spawnAccum -= 1;
        this.photons.push({
          xNorm: 0.05,
          yNorm: 0.16 + Math.random() * 0.68,
          color: pe.color.css,
          canEject: pe.aboveThreshold,
          vMax: pe.vMax,
          reaches: pe.current_uA > 0.05
        });
      }
    }

    for (let i = this.photons.length - 1; i >= 0; i--) {
      const ph = this.photons[i];
      ph.xNorm += dt * 0.88;
      if (ph.xNorm >= 0.34) {
        if (ph.canEject && this.electrons.length < 65) {
          const speedNorm = clamp(0.16 + (pe.kMax_eV / 5.0) * 0.62, 0.16, 0.9);
          this.electrons.push({
            xNorm: 0.35,
            yNorm: ph.yNorm,
            vxNorm: speedNorm,
            reaches: ph.reaches
          });
        }
        this.photons.splice(i, 1);
      }
    }

    for (let i = this.electrons.length - 1; i >= 0; i--) {
      const el = this.electrons[i];
      el.xNorm += el.vxNorm * dt;
      if (!el.reaches && el.xNorm > 0.52) {
        el.vxNorm -= dt * 2.4;
      }
      if (el.xNorm >= 0.80 || el.xNorm < 0.35 || el.xNorm > 1.02) {
        this.electrons.splice(i, 1);
      }
    }

    return pe;
  }

  render(params) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const pe = computePhotoelectric(params.phi_eV, params.lambda_nm, params.V_collector, params.flux);
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    drawAxesFrame(ctx, w, h, {
      padLeft: 56,
      padRight: 28,
      padTop: 42,
      padBottom: 46,
      xLabel: 'Phototube Chamber Axis (Light Source → Cathode → Collector)',
      yLabel: 'Chamber Cross-Section',
      xTicks: [
        { norm: 0.05, label: 'Source' },
        { norm: 0.34, label: 'Cathode (φ)' },
        { norm: 0.80, label: 'Collector (V_c)' }
      ],
      yTicks: []
    });

    const pLeft = 56;
    const pW = w - 56 - 28;
    const pTop = 42;
    const pH = h - 42 - 46;
    const catX = pLeft + 0.34 * pW;
    const colX = pLeft + 0.80 * pW;

    ctx.fillStyle = '#334155';
    ctx.fillRect(catX - 5, pTop + 16, 10, pH - 32);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(catX - 5, pTop + 16, 10, pH - 32);

    ctx.fillStyle = '#172554';
    ctx.fillRect(colX - 5, pTop + 28, 10, pH - 56);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(colX - 5, pTop + 28, 10, pH - 56);

    // Retarding/accelerating field indicator between cathode & collector
    if (Math.abs(params.V_collector) > 0.05) {
      ctx.save();
      ctx.strokeStyle = params.V_collector < 0 ? 'rgba(248, 113, 113, 0.25)' : 'rgba(52, 211, 153, 0.22)';
      ctx.setLineDash([4, 4]);
      for (let k = 1; k <= 4; k++) {
        const fy = pTop + (pH * k) / 5;
        ctx.beginPath();
        ctx.moveTo(catX + 6, fy);
        ctx.lineTo(colX - 6, fy);
        ctx.stroke();
      }
      ctx.restore();
    }

    this.photons.forEach((ph) => {
      const px = pLeft + ph.xNorm * pW;
      const py = pTop + ph.yNorm * pH;
      ctx.save();
      ctx.strokeStyle = ph.color;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = ph.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(px - 12, py);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.restore();
    });

    this.electrons.forEach((el) => {
      const ex = pLeft + el.xNorm * pW;
      const ey = pTop + el.yNorm * pH;
      ctx.beginPath();
      ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    if (params.flux === 0) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('0% PHOTON FLUX — NO INCIDENT PHOTONS', pLeft + pW * 0.55, pTop + 16);
    } else if (!pe.aboveThreshold) {
      ctx.fillStyle = '#f87171';
      ctx.fillText(`hν (${pe.photonE_eV.toFixed(2)} eV) < φ (${params.phi_eV.toFixed(2)} eV) — NO EMISSION`, pLeft + pW * 0.55, pTop + 16);
    }
  }
}

// Photocurrent (μA) vs Collector Voltage (V_c from -6 V to +6 V)
export function renderPhotoelectricIVGraph(canvas, params) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const pe = computePhotoelectric(params.phi_eV, params.lambda_nm, params.V_collector, params.flux);
  const maxI = 11.0; // μA

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 56,
    padRight: 22,
    padTop: 38,
    padBottom: 46,
    xLabel: 'Collector Voltage V_c (V)',
    yLabel: 'Photocurrent I (μA)',
    xTicks: [
      { norm: 0, label: '−6 V' },
      { norm: 0.5, label: '0 V' },
      { norm: 1.0, label: '+6 V' }
    ],
    yTicks: [
      { norm: 0, label: '0' },
      { norm: 0.5, label: '5.5' },
      { norm: 1.0, label: '11 μA' }
    ]
  });

  const yBase = frame.padTop + frame.plotH;
  ctx.save();

  // Plot I(V_c) curve across [-6, +6] V
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) {
    const f = i / 160;
    const vc = -6 + f * 12;
    const pt = computePhotoelectric(params.phi_eV, params.lambda_nm, vc, params.flux);
    const px = frame.padLeft + f * frame.plotW;
    const py = yBase - (clamp(pt.current_uA, 0, maxI) / maxI) * frame.plotH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Stopping potential marker at V_c = -V0
  if (pe.aboveThreshold && pe.V0 > 0 && pe.V0 <= 6) {
    const stopNorm = clamp((-pe.V0 + 6) / 12, 0, 1);
    const sx = frame.padLeft + stopNorm * frame.plotW;
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sx, frame.padTop);
    ctx.lineTo(sx, yBase);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fde68a';
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`−V₀=${(-pe.V0).toFixed(2)}V`, sx, frame.padTop + 12);
  }

  // Current operating point
  const curNorm = clamp((params.V_collector + 6) / 12, 0, 1);
  const dx = frame.padLeft + curNorm * frame.plotW;
  const dy = yBase - (clamp(pe.current_uA, 0, maxI) / maxI) * frame.plotH;
  ctx.beginPath();
  ctx.arc(dx, dy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#34d399';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// 4. BLACKBODY GRAPH (AUTO/FIXED/LOG, MULTI-T OVERLAYS, HOVER & OUT-OF-RANGE)
// ============================================================================
export function renderBlackbodyGraph(canvas, opts) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const { T_K, maxLam_nm = 2000, scaleMode = 'linear', showOverlays = false, hoverNormX = null } = opts;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const minLam = 150;
  const { peakLam_nm, peakRadiance } = computeBlackbodySummary(T_K);

  const isLog = scaleMode === 'log';
  const minLog = -4;
  const maxLog = 3;

  let yMax = 20;
  if (scaleMode === 'fixed') yMax = 40;
  else yMax = Math.max(0.5, peakRadiance * 1.38);

  const visStartNorm = clamp((380 - minLam) / (maxLam_nm - minLam), 0, 1);
  const visEndNorm = clamp((750 - minLam) / (maxLam_nm - minLam), 0, 1);

  const yTicks = isLog
    ? [
        { norm: 0, label: '10⁻⁴' },
        { norm: 0.5, label: '10⁻⁰·⁵' },
        { norm: 1, label: '10³' }
      ]
    : [
        { norm: 0, label: '0' },
        { norm: 0.5, label: (yMax * 0.5).toFixed(1) },
        { norm: 1, label: yMax.toFixed(1) }
      ];

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 66,
    padRight: 24,
    padTop: 40,
    padBottom: 46,
    xLabel: 'Wavelength λ (nm)',
    yLabel: isLog ? 'log₁₀[B_λ (kW·sr⁻¹·m⁻²·nm⁻¹)]' : 'Spectral Radiance B_λ (kW·sr⁻¹·m⁻²·nm⁻¹)',
    xTicks: [
      { norm: 0, label: `${minLam}` },
      { norm: visStartNorm, label: '380' },
      { norm: visEndNorm, label: '750' },
      { norm: 1, label: `${maxLam_nm}` }
    ],
    yTicks
  });

  const toY = (val) => {
    if (isLog) {
      const safe = Math.max(1e-4, val);
      const l = clamp(Math.log10(safe), minLog, maxLog);
      return frame.padTop + frame.plotH - ((l - minLog) / (maxLog - minLog)) * frame.plotH;
    }
    return frame.padTop + frame.plotH - (clamp(val, 0, yMax) / yMax) * frame.plotH;
  };

  ctx.save();
  // Shaded visible region [380, 750 nm]
  const vx1 = frame.padLeft + visStartNorm * frame.plotW;
  const vx2 = frame.padLeft + visEndNorm * frame.plotW;
  ctx.fillStyle = 'rgba(56, 189, 248, 0.065)';
  ctx.fillRect(vx1, frame.padTop, Math.max(1, vx2 - vx1), frame.plotH);

  // Optional comparison temperature curves (3000K, 5778K, 8500K)
  if (showOverlays) {
    [3000, 5778, 8500].forEach((tComp, idx) => {
      const colors = ['#f97316', '#34d399', '#a78bfa'];
      ctx.strokeStyle = colors[idx % colors.length];
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const f = i / 180;
        const lam = minLam + f * (maxLam_nm - minLam);
        const px = frame.padLeft + f * frame.plotW;
        const py = toY(planckSpectralRadiance(lam, tComp));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  // Primary Planck curve
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.7;
  ctx.beginPath();
  for (let i = 0; i <= 220; i++) {
    const f = i / 220;
    const lam = minLam + f * (maxLam_nm - minLam);
    const px = frame.padLeft + f * frame.plotW;
    const py = toY(planckSpectralRadiance(lam, T_K));
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Rayleigh-Jeans curve with explicit top out-of-range marker if clipped
  let clippedCount = 0;
  ctx.strokeStyle = '#f87171';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let i = 0; i <= 220; i++) {
    const f = i / 220;
    const lam = minLam + f * (maxLam_nm - minLam);
    const rj = rayleighJeansRadiance(lam, T_K);
    const rawY = toY(rj);
    const px = frame.padLeft + f * frame.plotW;
    if (rawY < frame.padTop) {
      clippedCount++;
      ctx.lineTo(px, frame.padTop);
    } else {
      if (i === 0) ctx.moveTo(px, rawY);
      else ctx.lineTo(px, rawY);
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);

  if (clippedCount > 0) {
    ctx.fillStyle = '#fca5a5';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('▲ Rayleigh–Jeans exceeds plot ceiling (UV divergence)', frame.padLeft + 8, frame.padTop + 14);
  }

  // Wien peak marker
  if (peakLam_nm >= minLam && peakLam_nm <= maxLam_nm) {
    const pxPeak = frame.padLeft + ((peakLam_nm - minLam) / (maxLam_nm - minLam)) * frame.plotW;
    const pyPeak = toY(peakRadiance);
    ctx.beginPath();
    ctx.arc(pxPeak, pyPeak, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
  }

  // Interactive hover coordinate inspection
  if (hoverNormX !== null && hoverNormX >= 0 && hoverNormX <= 1) {
    const lamH = minLam + hoverNormX * (maxLam_nm - minLam);
    const pH = planckSpectralRadiance(lamH, T_K);
    const rjH = rayleighJeansRadiance(lamH, T_K);
    const hx = frame.padLeft + hoverNormX * frame.plotW;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(hx, frame.padTop);
    ctx.lineTo(hx, frame.padTop + frame.plotH);
    ctx.stroke();

    ctx.fillStyle = 'rgba(11, 17, 31, 0.92)';
    ctx.fillRect(Math.min(w - 220, hx + 8), frame.padTop + 22, 206, 44);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(Math.min(w - 220, hx + 8), frame.padTop + 22, 206, 44);
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`λ = ${lamH.toFixed(0)} nm`, Math.min(w - 212, hx + 14), frame.padTop + 36);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`Planck: ${pH.toFixed(2)} | RJ: ${rjH > 1e5 ? '↑∞' : rjH.toFixed(2)}`, Math.min(w - 212, hx + 14), frame.padTop + 52);
  }

  ctx.restore();
}

// ============================================================================
// 5. MAXWELL LARMOR DECAY GRAPH (RADIUS r(t)/a₀ & ENERGY VS TIME)
// ============================================================================
export function renderMaxwellDecayGraph(canvas, currentTime_s) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const info0 = evaluateLarmorDecayAtTime(0);
  const tau = info0.tau;

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 58,
    padRight: 22,
    padTop: 38,
    padBottom: 46,
    xLabel: 'Classical Elapsed Time t / τ (τ ≈ 15.6 ps)',
    yLabel: 'Normalized Radius r(t) / a₀',
    xTicks: [
      { norm: 0, label: '0' },
      { norm: 0.5, label: '0.5 τ' },
      { norm: 1, label: '1.0 τ' }
    ],
    yTicks: [
      { norm: 0, label: '0' },
      { norm: 0.5, label: '0.5 a₀' },
      { norm: 1, label: '1.0 a₀' }
    ]
  });

  const yBase = frame.padTop + frame.plotH;
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const f = i / 120;
    const d = evaluateLarmorDecayAtTime(f * tau);
    const px = frame.padLeft + f * frame.plotW;
    const py = yBase - clamp(d.r_a0, 0, 1) * frame.plotH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  const cur = evaluateLarmorDecayAtTime(currentTime_s);
  const fNow = clamp(currentTime_s / tau, 0, 1);
  const cx = frame.padLeft + fNow * frame.plotW;
  const cy = yBase - clamp(cur.r_a0, 0, 1) * frame.plotH;
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.restore();
}

// ============================================================================
// 6. BOHR ENERGY-LEVEL LADDER DIAGRAM (n = 1..6)
// ============================================================================
export function renderBohrEnergyDiagram(canvas, Z, ni, nf, useReducedMass) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const tr = computeBohrTransition(Z, ni, nf, useReducedMass);
  const maxAbsE = Math.max(13.6, Math.abs(tr.shellI.E_eV), Math.abs(tr.shellF.E_eV)) * Z * Z * 1.05;

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 64,
    padRight: 24,
    padTop: 38,
    padBottom: 44,
    xLabel: 'Stationary Quantum Shells (n = 1 to 6)',
    yLabel: 'Energy E_n (eV)',
    xTicks: [
      { norm: 0.12, label: 'n=1' },
      { norm: 0.30, label: 'n=2' },
      { norm: 0.48, label: 'n=3' },
      { norm: 0.66, label: 'n=4' },
      { norm: 0.84, label: 'n=5' }
    ],
    yTicks: [
      { norm: 0, label: `−${maxAbsE.toFixed(0)}` },
      { norm: 0.5, label: `−${(maxAbsE * 0.5).toFixed(0)}` },
      { norm: 1, label: '0 eV' }
    ]
  });

  const yTopZero = frame.padTop;
  const yBotMin = frame.padTop + frame.plotH;
  const coords = {};

  ctx.save();
  for (let n = 1; n <= 5; n++) {
    const eVal = -(tr.ryd.E_Ry_eV * Z * Z) / (n * n);
    const fracFromZero = clamp(Math.abs(eVal) / maxAbsE, 0, 1);
    const ly = yTopZero + fracFromZero * (yBotMin - yTopZero);
    const lx1 = frame.padLeft + (0.06 + (n - 1) * 0.18) * frame.plotW;
    const lx2 = lx1 + 0.13 * frame.plotW;
    coords[n] = { xMid: (lx1 + lx2) / 2, y: ly, eVal };

    const active = (n === ni || n === nf);
    ctx.strokeStyle = active ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = active ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(lx1, ly);
    ctx.lineTo(lx2, ly);
    ctx.stroke();

    ctx.fillStyle = active ? '#e0f2fe' : '#94a3b8';
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${eVal.toFixed(1)}`, (lx1 + lx2) / 2, ly - 5);
  }

  if (ni !== nf && coords[ni] && coords[nf]) {
    const a = coords[ni];
    const b = coords[nf];
    ctx.strokeStyle = tr.process === 'EMISSION' ? '#fbbf24' : '#34d399';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.xMid, a.y);
    ctx.lineTo(b.xMid, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// ============================================================================
// 7. HEISENBERG DUAL INDEPENDENTLY SCALED GAUSSIAN GRAPHS
// ============================================================================
export function renderHeisenbergDualGraphs(canvasX, canvasP, sigmaX_A) {
  const info = computeHeisenberg(sigmaX_A);

  // Graph 1: Position probability density |ψ(x)|² in Å⁻¹
  if (canvasX && canvasX.clientWidth > 0 && canvasX.clientHeight > 0) {
    const w = canvasX.clientWidth;
    const h = canvasX.clientHeight;
    const ctx = canvasX.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const xMaxA = 3.5;
    const yPeakX = Math.max(0.25, info.peakPos_invA * 1.2);

    const frame = drawAxesFrame(ctx, w, h, {
      padLeft: 62,
      padRight: 20,
      padTop: 38,
      padBottom: 46,
      xLabel: 'Position x (Å)',
      yLabel: '|ψ(x)|² (Å⁻¹)',
      xTicks: [
        { norm: 0, label: '−3.5' },
        { norm: 0.5, label: '0' },
        { norm: 1.0, label: '+3.5' }
      ],
      yTicks: [
        { norm: 0, label: '0' },
        { norm: 0.5, label: (yPeakX * 0.5).toFixed(2) },
        { norm: 1.0, label: yPeakX.toFixed(2) }
      ]
    });

    const yBase = frame.padTop + frame.plotH;
    const toPx = (xA) => frame.padLeft + ((xA + xMaxA) / (2 * xMaxA)) * frame.plotW;
    const toPy = (val) => yBase - (clamp(val, 0, yPeakX) / yPeakX) * frame.plotH;

    ctx.save();
    // ±1σ shaded region (68.27% area)
    const sLeft = toPx(-info.sigmaX_A);
    const sRight = toPx(info.sigmaX_A);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.fillRect(sLeft, frame.padTop, Math.max(1, sRight - sLeft), frame.plotH);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const xA = -xMaxA + (i / 200) * (2 * xMaxA);
      const px = toPx(xA);
      const py = toPy(gaussianPDF(xA, info.sigmaX_A));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`±1σ_x = ±${info.sigmaX_A.toFixed(2)} Å (68.3% area)`, frame.padLeft + 8, frame.padTop + 14);
    ctx.restore();
  }

  // Graph 2: Momentum probability density |φ(p)|² in (10⁻²⁵ N·s)⁻¹
  if (canvasP && canvasP.clientWidth > 0 && canvasP.clientHeight > 0) {
    const w = canvasP.clientWidth;
    const h = canvasP.clientHeight;
    const ctx = canvasP.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const sigmaP_U = info.sigmaP_SI * 1e25;
    const pMaxU = Math.max(12, sigmaP_U * 4.2);
    const yPeakP = Math.max(0.1, info.peakMom_invUnit * 1.2);

    const frame = drawAxesFrame(ctx, w, h, {
      padLeft: 62,
      padRight: 20,
      padTop: 38,
      padBottom: 46,
      xLabel: 'Momentum p (×10⁻²⁵ N·s)',
      yLabel: '|φ(p)|² ((10⁻²⁵ N·s)⁻¹)',
      xTicks: [
        { norm: 0, label: `−${pMaxU.toFixed(0)}` },
        { norm: 0.5, label: '0' },
        { norm: 1.0, label: `+${pMaxU.toFixed(0)}` }
      ],
      yTicks: [
        { norm: 0, label: '0' },
        { norm: 0.5, label: (yPeakP * 0.5).toFixed(2) },
        { norm: 1.0, label: yPeakP.toFixed(2) }
      ]
    });

    const yBase = frame.padTop + frame.plotH;
    const toPx = (pU) => frame.padLeft + ((pU + pMaxU) / (2 * pMaxU)) * frame.plotW;
    const toPy = (val) => yBase - (clamp(val, 0, yPeakP) / yPeakP) * frame.plotH;

    ctx.save();
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.fillRect(toPx(-sigmaP_U), frame.padTop, Math.max(1, toPx(sigmaP_U) - toPx(-sigmaP_U)), frame.plotH);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const pU = -pMaxU + (i / 200) * (2 * pMaxU);
      const px = toPx(pU);
      const py = toPy(gaussianPDF(pU, Math.max(0.05, sigmaP_U)));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`±1σ_p = ±${sigmaP_U.toFixed(2)} × 10⁻²⁵ N·s`, frame.padLeft + 8, frame.padTop + 14);
    ctx.restore();
  }
}

// ============================================================================
// 8. CHAPTER 6A 2D DIAGNOSTIC: RADIAL P(r) = r²|R(r)|² OR CROSS-SECTION SLICE
// ============================================================================
export function renderOrbital2DDiagnostic(canvas, orbKey, mode, Z = 1) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const spec = ORBITAL_SPECS[orbKey] || ORBITAL_SPECS['2s'];
  const maxRho = spec.maxR;

  if (mode === 'heatmap') {
    const frame = drawAxesFrame(ctx, w, h, {
      padLeft: 56,
      padRight: 20,
      padTop: 36,
      padBottom: 44,
      xLabel: 'x / (a₀/Z)',
      yLabel: 'z / (a₀/Z)',
      xTicks: [{ norm: 0, label: `−${maxRho}` }, { norm: 0.5, label: '0' }, { norm: 1, label: `+${maxRho}` }],
      yTicks: [{ norm: 0, label: `−${maxRho}` }, { norm: 0.5, label: '0' }, { norm: 1, label: `+${maxRho}` }]
    });

    const cols = 64;
    const rows = 54;
    const cellW = frame.plotW / cols;
    const cellH = frame.plotH / rows;
    let peakSq = 1e-12;
    const grid = [];

    for (let rIdx = 0; rIdx < rows; rIdx++) {
      const zVal = maxRho - ((rIdx + 0.5) / rows) * (2 * maxRho);
      const rowArr = [];
      for (let cIdx = 0; cIdx < cols; cIdx++) {
        const xVal = -maxRho + ((cIdx + 0.5) / cols) * (2 * maxRho);
        const psi = evalHydrogenicPsi(orbKey, xVal, 0, zVal);
        const pSq = psi * psi;
        if (pSq > peakSq) peakSq = pSq;
        rowArr.push({ psi, pSq });
      }
      grid.push(rowArr);
    }

    ctx.save();
    for (let rIdx = 0; rIdx < rows; rIdx++) {
      for (let cIdx = 0; cIdx < cols; cIdx++) {
        const { psi, pSq } = grid[rIdx][cIdx];
        const mag = Math.pow(pSq / peakSq, 0.35);
        if (mag < 0.02) continue;
        ctx.fillStyle = psi >= 0
          ? `rgba(56, 189, 248, ${clamp(mag * 0.9, 0.05, 0.95)})`
          : `rgba(251, 191, 36, ${clamp(mag * 0.9, 0.05, 0.95)})`;
        ctx.fillRect(
          frame.padLeft + cIdx * cellW,
          frame.padTop + rIdx * cellH,
          cellW + 0.5,
          cellH + 0.5
        );
      }
    }
    ctx.restore();
    return;
  }

  // Radial probability distribution P(rho) ∝ rho² |R(rho)|²
  let maxP = 1e-12;
  const samples = 180;
  const vals = [];
  for (let i = 0; i <= samples; i++) {
    const rho = (i / samples) * maxRho;
    const R = evalRadialR(orbKey, rho);
    const P = rho * rho * R * R;
    if (P > maxP) maxP = P;
    vals.push({ rho, P });
  }

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 58,
    padRight: 20,
    padTop: 38,
    padBottom: 46,
    xLabel: `Radius r / (a₀ / Z)   [Z = ${Z}]`,
    yLabel: 'Radial Probability Density P(r) (arb.)',
    xTicks: [
      { norm: 0, label: '0' },
      { norm: 0.5, label: (maxRho * 0.5).toFixed(1) },
      { norm: 1.0, label: maxRho.toFixed(1) }
    ],
    yTicks: [
      { norm: 0, label: '0' },
      { norm: 0.5, label: '0.5 max' },
      { norm: 1.0, label: '1.0 max' }
    ]
  });

  const yBase = frame.padTop + frame.plotH;
  ctx.save();
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  vals.forEach((v, idx) => {
    const px = frame.padLeft + (v.rho / maxRho) * frame.plotW;
    const py = yBase - (v.P / maxP) * frame.plotH;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Theoretical ⟨r⟩ vertical marker
  const meanNorm = clamp(spec.expMeanR_a0 / maxRho, 0, 1);
  const mx = frame.padLeft + meanNorm * frame.plotW;
  ctx.strokeStyle = '#fbbf24';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(mx, frame.padTop);
  ctx.lineTo(mx, yBase);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`⟨r⟩=${spec.expMeanR_a0}a₀`, mx, frame.padTop + 13);
  ctx.restore();
}

// ============================================================================
// 9. CHAPTER 7 & 8 2D PLOTS (TUNNELING, RESONANT, SCHRÖDINGER, DOUBLE-SLIT)
// ============================================================================
export function renderTunnelingCanvas(canvas, E_eV, V0_eV, width_nm, massFactor) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const scat = solveRectangularScattering(E_eV, V0_eV, width_nm, massFactor);
  const xSpan = 0.8;
  const vMaxAxis = Math.max(16, V0_eV * 1.25, E_eV * 1.2);

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 60,
    padRight: 22,
    padTop: 38,
    padBottom: 46,
    xLabel: 'Position x (nm) — Barrier Centered at 0 nm',
    yLabel: 'Energy / Potential (eV)',
    xTicks: [
      { norm: 0, label: '−0.8' },
      { norm: 0.5, label: '0.0' },
      { norm: 1.0, label: '+0.8' }
    ],
    yTicks: [
      { norm: 0, label: '0' },
      { norm: 0.5, label: (vMaxAxis * 0.5).toFixed(1) },
      { norm: 1.0, label: `${vMaxAxis.toFixed(0)} eV` }
    ]
  });

  const yBase = frame.padTop + frame.plotH;
  const toX = (xNm) => frame.padLeft + ((xNm + xSpan) / (2 * xSpan)) * frame.plotW;
  const toY = (ev) => yBase - (clamp(ev, 0, vMaxAxis) / vMaxAxis) * frame.plotH;

  ctx.save();
  // Potential barrier V(x)
  const bLeft = toX(-width_nm / 2);
  const bRight = toX(width_nm / 2);
  const bTop = toY(V0_eV);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.fillRect(bLeft, bTop, Math.max(2, bRight - bLeft), yBase - bTop);
  ctx.strokeRect(bLeft, bTop, Math.max(2, bRight - bLeft), yBase - bTop);

  // Incident energy level E
  const ey = toY(E_eV);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(frame.padLeft, ey);
  ctx.lineTo(frame.padLeft + frame.plotW, ey);
  ctx.stroke();
  ctx.setLineDash([]);

  const ampScalePx = 24;
  const samples = [];
  let maxProb = 1e-6;
  for (let i = 0; i <= 280; i++) {
    const xNm = -xSpan + (i / 280) * (2 * xSpan);
    const wv = scat.evalWave(xNm);
    if (wv.probDensity > maxProb) maxProb = wv.probDensity;
    samples.push({ xNm, ...wv });
  }

  // Normalized probability density |ψ(x)|² along baseline
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  samples.forEach((s, idx) => {
    const px = toX(s.xNm);
    const py = yBase - clamp(s.probDensity / maxProb, 0, 1) * (frame.plotH * 0.25);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Im[ψ(x)] scaled overlay around E
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  samples.forEach((s, idx) => {
    const px = toX(s.xNm);
    const py = ey - clamp(s.im * ampScalePx, -65, 65);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Re[ψ(x)] scaled overlay around E
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  samples.forEach((s, idx) => {
    const px = toX(s.xNm);
    const py = ey - clamp(s.re * ampScalePx, -65, 65);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('Re[ψ] (cyan) & Im[ψ] (indigo) offset around E; |ψ|² norm. at base (green)', frame.padLeft + 8, frame.padTop + 16);

  ctx.fillStyle = '#34d399';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`T = ${(scat.T * 100).toFixed(2)}% | R = ${(scat.R * 100).toFixed(2)}%`, frame.padLeft + frame.plotW - 8, frame.padTop + 16);
  ctx.restore();
}

export function renderResonantCanvas(canvas, E_eV, V_eV, b_nm, w_nm) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const eMin = 0.1;
  const eMax = 8.0;

  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 60,
    padRight: 22,
    padTop: 38,
    padBottom: 46,
    xLabel: 'Incident Electron Energy E (eV)',
    yLabel: 'Transmission Probability T(E)',
    xTicks: [
      { norm: 0, label: '0.1 eV' },
      { norm: 0.5, label: '4.0 eV' },
      { norm: 1.0, label: '8.0 eV' }
    ],
    yTicks: [
      { norm: 0, label: '0.0' },
      { norm: 0.5, label: '0.5' },
      { norm: 1.0, label: '1.0' }
    ]
  });

  const yBase = frame.padTop + frame.plotH;
  ctx.save();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i <= 320; i++) {
    const f = i / 320;
    const eVal = eMin + f * (eMax - eMin);
    const { T } = computeDoubleBarrierTransmission(eVal, V_eV, b_nm, w_nm);
    const px = frame.padLeft + f * frame.plotW;
    const py = yBase - clamp(T, 0, 1) * frame.plotH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  const cur = computeDoubleBarrierTransmission(E_eV, V_eV, b_nm, w_nm);
  const cx = frame.padLeft + clamp((E_eV - eMin) / (eMax - eMin), 0, 1) * frame.plotW;
  const cy = yBase - cur.T * frame.plotH;
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fbbf24';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

export function renderSchrodingerCanvas(canvas, model, n, L_nm) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (w <= 0 || h <= 0) return;

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const spanNm = Math.max(1.2, L_nm * 1.15);
  const frame = drawAxesFrame(ctx, w, h, {
    padLeft: 60,
    padRight: 22,
    padTop: 38,
    padBottom: 46,
    xLabel: 'Coordinate x (nm)',
    yLabel: 'ψ_n(x) [nm⁻¹ᐟ²] & |ψ_n(x)|² [nm⁻¹]',
    xTicks: [
      { norm: 0, label: `−${spanNm.toFixed(1)}` },
      { norm: 0.5, label: '0' },
      { norm: 1.0, label: `+${spanNm.toFixed(1)}` }
    ],
    yTicks: [
      { norm: 0, label: '−' },
      { norm: 0.5, label: '0' },
      { norm: 1.0, label: '+' }
    ]
  });

const boundCheck = evalSchrodingerState(model, n, L_nm, 0);
  if (boundCheck.bound === false) {
    ctx.save();
    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `State n = ${n} is UNBOUND (E ≥ 12 eV) for L = ${L_nm.toFixed(2)} nm`,
      frame.padLeft + frame.plotW / 2,
      frame.padTop + frame.plotH / 2
    );
    ctx.restore();
    return;
  }

  const samples = [];
  let maxAbsPsi = 1e-6;
  let maxProb = 1e-9;
  for (let i = 0; i <= 240; i++) {
    const xNm = -spanNm + (i / 240) * (2 * spanNm);
    const st = evalSchrodingerState(model, n, L_nm, xNm);
    if (Math.abs(st.psi_per_nm_half) > maxAbsPsi) maxAbsPsi = Math.abs(st.psi_per_nm_half);
    if (st.prob_per_nm > maxProb) maxProb = st.prob_per_nm;
    samples.push({ xNm, ...st });
  }

  const cy = frame.padTop + frame.plotH * 0.5;
  const yBase = frame.padTop + frame.plotH;

  ctx.save();
  // Probability density |ψ|²
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  samples.forEach((s, idx) => {
    const px = frame.padLeft + ((s.xNm + spanNm) / (2 * spanNm)) * frame.plotW;
    const py = yBase - (s.prob_per_nm / maxProb) * (frame.plotH * 0.42);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Wavefunction ψ(x)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  samples.forEach((s, idx) => {
    const px = frame.padLeft + ((s.xNm + spanNm) / (2 * spanNm)) * frame.plotW;
    const py = cy - (s.psi_per_nm_half / maxAbsPsi) * (frame.plotH * 0.38);
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

export class DoubleSlitSim2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.paused = false;
    this.hits = [];
    this.totalDetected = 0;
    this.spawnAccum = 0;
  }

  reset() {
    this.hits = [];
    this.totalDetected = 0;
    this.spawnAccum = 0;
  }

  addBurst(count, params) {
    for (let k = 0; k < count; k++) {
      this._sampleSingleHit(params);
    }
  }

  _sampleSingleHit(params) {
    const yMaxM = 0.015;
    const maxI = 4.0;
    for (let guard = 0; guard < 50; guard++) {
      const yCand = (Math.random() * 2 - 1) * yMaxM;
      const { intensity } = computeDoubleSlitIntensity(
        yCand, params.lambda_nm, params.d_um, params.a_um, params.L_m, params.D_pct
      );
      if (Math.random() * maxI <= intensity) {
        this.hits.push(yCand / yMaxM);
        this.totalDetected += 1;
        if (this.hits.length > 4000) this.hits.shift();
        return;
      }
    }
  }

  step(dt, params) {
    this.spawnAccum += dt * 140;
    while (this.spawnAccum >= 1) {
      this.spawnAccum -= 1;
      this._sampleSingleHit(params);
    }
  }

  render(params) {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w <= 0 || h <= 0) return;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // Left 46%: Single-quantum impact screen; Right 54%: Intensity profile I(y) + bin histogram
    const splitX = Math.floor(w * 0.46);
    drawAxesFrame(ctx, splitX, h, {
      padLeft: 56,
      padRight: 16,
      padTop: 38,
      padBottom: 46,
      xLabel: 'Detector Plane Width',
      yLabel: 'Screen Position y (mm)',
      xTicks: [],
      yTicks: [
        { norm: 0, label: '−15 mm' },
        { norm: 0.5, label: '0 mm' },
        { norm: 1, label: '+15 mm' }
      ]
    });

    const pLeft = 56;
    const pW = splitX - 56 - 16;
    const pTop = 38;
    const pH = h - 38 - 46;

    ctx.save();
    ctx.fillStyle = '#38bdf8';
    this.hits.forEach((yn, idx) => {
      const py = pTop + ((1 - yn) * 0.5) * pH;
      const fracX = ((idx * 73) % 100) / 100;
      const px = pLeft + 6 + fracX * Math.max(8, pW - 12);
      ctx.fillRect(px, py, 2.2, 2.2);
    });
    ctx.restore();

    // Right sub-region: draw axes relative to right panel width (w - splitX)
    const rightW = w - splitX;
    ctx.save();
    ctx.translate(splitX, 0);

    const gFrame = drawAxesFrame(ctx, rightW, h, {
      padLeft: 52,
      padRight: 18,
      padTop: 38,
      padBottom: 46,
      xLabel: 'Rel. Bin Peak (Amber) & Norm. I(y) (Green)',
      yLabel: 'y (mm)',
      xTicks: [{ norm: 0, label: '0' }, { norm: 0.5, label: '0.5' }, { norm: 1, label: '1.0' }],
      yTicks: [
        { norm: 0, label: '−15 mm' },
        { norm: 0.5, label: '0 mm' },
        { norm: 1, label: '+15 mm' }
      ]
    });

    const gx0 = gFrame.padLeft;
    const bins = 30;
    const counts = new Array(bins).fill(0);
    this.hits.forEach((yn) => {
      const bIdx = Math.min(bins - 1, Math.max(0, Math.floor(((1 - yn) * 0.5) * bins)));
      counts[bIdx] += 1;
    });

    const maxCount = Math.max(1, ...counts);
    const binH = gFrame.plotH / bins;

    ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
    for (let b = 0; b < bins; b++) {
      const barW = (counts[b] / maxCount) * gFrame.plotW;
      ctx.fillRect(gx0, gFrame.padTop + b * binH, barW, Math.max(1, binH - 1));
    }

    const curvePts = [];
    let maxCurveI = 1e-6;
    for (let i = 0; i <= 240; i++) {
      const f = i / 240;
      const yNorm = 1 - 2 * f;
      const yM = yNorm * 0.015;
      const { intensity } = computeDoubleSlitIntensity(
        yM, params.lambda_nm, params.d_um, params.a_um, params.L_m, params.D_pct
      );
      if (intensity > maxCurveI) maxCurveI = intensity;
      curvePts.push({ f, intensity });
    }

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    curvePts.forEach((pt, i) => {
      const px = gx0 + clamp(pt.intensity / maxCurveI, 0, 1) * gFrame.plotW;
      const py = gFrame.padTop + pt.f * gFrame.plotH;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }
}