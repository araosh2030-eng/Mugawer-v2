export interface CardFloatTiming {
  durationSec: number;
  delaySec: number;
  amplitudePx: number;
}

const FLOAT_DURATIONS = [3.6, 4.2, 4.8, 3.9, 4.5, 5.1, 3.7, 4.4];
const FLOAT_DELAYS = [-0.4, -1.7, -2.9, -0.95, -2.35, -3.55, -1.25, -2.65];
const FLOAT_AMPLITUDES = [4.5, 5.5, 4.2, 5.0, 4.8, 5.2, 4.4, 5.0];

/**
 * Pure deterministic timing generator so neighboring cards float softly
 * out of sync with each other (matching the hero slider's calm anti-gravity motion).
 */
export function computeCardFloatTiming(seed: string, index = 0): CardFloatTiming {
  let hash = Math.abs(index) * 31 + 7;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 33 + seed.charCodeAt(i)) >>> 0;
  }
  const slot = (hash + Math.abs(index) * 3) % FLOAT_DURATIONS.length;
  const delaySlot = (hash + Math.abs(index) * 5 + 2) % FLOAT_DELAYS.length;
  return {
    durationSec: FLOAT_DURATIONS[slot],
    delaySec: FLOAT_DELAYS[delaySlot],
    amplitudePx: FLOAT_AMPLITUDES[slot],
  };
}

/**
 * Computes the CSS `top` offset (in px) for a `position: sticky` slide-over layer:
 * - If the panel fits within the viewport, it sticks cleanly at `0px`.
 * - If the panel is taller than the viewport, it sticks at `viewportHeight - panelHeight`
 *   so users can read all the way to the bottom of the panel before the next section rises over it.
 */
export function computeStickyTop(panelHeight: number, viewportHeight: number): number {
  if (!Number.isFinite(panelHeight) || !Number.isFinite(viewportHeight)) return 0;
  if (panelHeight <= 0 || viewportHeight <= 0) return 0;
  if (panelHeight <= viewportHeight) return 0;
  return Math.round(viewportHeight - panelHeight);
}

