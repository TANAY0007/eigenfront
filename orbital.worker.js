// ============================================================================
// EIGENFRONT v3.1.1 — BACKGROUND WEB WORKER FOR HYDROGENIC ORBITAL SAMPLING
// Offloads inverse-CDF radial & spherical sampling from the UI thread
// ============================================================================

import { sampleOrbitalUnbiased } from './physics.js';

self.addEventListener('message', (event) => {
  const { requestId, orbKey, count, cutaway, Z, seed } = event.data || {};
  try {
    const result = sampleOrbitalUnbiased(
      orbKey || '2s',
      count || 12000,
      Boolean(cutaway),
      Z || 1,
      seed || 20260301
    );

    self.postMessage(
      {
        requestId,
        positions: result.positions,
        colors: result.colors,
        placed: result.placed,
        requested: result.requested,
        maxRho: result.maxRho,
        sampleCountUsed: result.sampleCountUsed,
        sampledMean_a0: result.sampledMean_a0,
        theoreticalMean_a0: result.theoreticalMean_a0
        
      },
      [result.positions.buffer, result.colors.buffer]
    );
  } catch (err) {
    self.postMessage({
      requestId,
      error: err instanceof Error ? err.message : String(err)
    });
  }
});