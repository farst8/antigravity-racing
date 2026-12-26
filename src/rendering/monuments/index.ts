import { BROKEN_SPANS } from './brokenSpans';
import { CRATER } from './crater';
import { DAM_WORKS } from './dam';
import { HELIX_AXIS } from './helixAxis';
import { HOURGLASS } from './hourglass';
import { FALLEN_GIANTS } from './logs';
import { MAINFRAME_CORE } from './mainframeCore';
import type { MonumentPlan } from './monument';
import { TEMPLE_RUINS } from './temple';
import { WATERFALLS } from './waterfalls';
import { WORLD_TREE } from './worldTree';
import { WRECK } from './wreck';

/**
 * Los que hay: el procesador, el reloj de arena, el eje de la hélice, el puente partido y el volcán; y en la selva, la nave perdida, las
 * cataratas, el árbol del mundo, la pirámide, los troncos caídos y la presa.
 */
export type MonumentKind = 'core' | 'hourglass' | 'axis' | 'spans' | 'crater' | 'wreck' | 'falls' | 'tree' | 'temple' | 'logs' | 'dam';

export const MONUMENTS: Record<MonumentKind, MonumentPlan> = {
  core: MAINFRAME_CORE, hourglass: HOURGLASS, axis: HELIX_AXIS, spans: BROKEN_SPANS, crater: CRATER,
  wreck: WRECK, falls: WATERFALLS, tree: WORLD_TREE, temple: TEMPLE_RUINS, logs: FALLEN_GIANTS, dam: DAM_WORKS,
};
