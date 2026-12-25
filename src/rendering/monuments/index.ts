import { BROKEN_SPANS } from './brokenSpans';
import { CRATER } from './crater';
import { HELIX_AXIS } from './helixAxis';
import { HOURGLASS } from './hourglass';
import { MAINFRAME_CORE } from './mainframeCore';
import type { MonumentPlan } from './monument';

/** Los que hay: el procesador, el reloj de arena, el eje de la hélice, el puente partido y el volcán. */
export type MonumentKind = 'core' | 'hourglass' | 'axis' | 'spans' | 'crater';

export const MONUMENTS: Record<MonumentKind, MonumentPlan> = { core: MAINFRAME_CORE, hourglass: HOURGLASS, axis: HELIX_AXIS, spans: BROKEN_SPANS, crater: CRATER };
