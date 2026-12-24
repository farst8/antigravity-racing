import * as exact from '../math/exact';
import { lerp } from '../math/vec3';
import { DRAG_FORWARD, KMH_PER_UNIT, STEPS_PER_SECOND } from './constants';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';

export interface MachineSpec {
  readonly name: string;
  readonly body: Grade;
  readonly boost: Grade;
  readonly grip: Grade;
  /** De 780 (ligera) a 2340 (pesada). */
  readonly weight: number;
}

/** Valores ya calculados que consume la física. */
export interface MachineStats {
  readonly maxEnergy: number;
  readonly thrustLow: number;
  readonly thrustLowSlide: number;
  readonly thrustHigh: number;
  readonly kneeSpeed: number;
  readonly thrustCurve: number;
  readonly thrustRamp: number;
  readonly boostFactor: number;
  readonly slideTurboFactor: number;
  readonly slideTurboMax: number;
  readonly slideTurboDecay: number;
  readonly gripLimit: number;
  readonly slideLimit: number;
  readonly turnGrip: number;
  readonly turnSlide: number;
  /** Masa en los choques: quien pesa más recibe menos daño y se desplaza menos. */
  readonly mass: number;
}

/** Nave equilibrada de la Fase 1 (cuerpo B, boost C, agarre B). */
export const BALANCED: MachineSpec = { name: 'Balanced', body: 'B', boost: 'C', grip: 'B', weight: 1260 };

const gradeIndex = (g: Grade): number => 'ABCDE'.indexOf(g);

// Tablas por letra A-E (racer.c, D_800CF174 / D_800CF188 / D_800CF19C).
const BODY_ENERGY = [190, 178, 166, 154, 142];
const BOOST_THRUST = [0.21, 0.207, 0.204, 0.201, 0.198];
const GRIP_LIMIT = [1.277, 1.237, 1.197, 1.157, 1.117];
const SLIDE_LIMIT = [0.397, 0.367, 0.337, 0.307, 0.277];

/** [motor en aceleración: ligera, pesada; motor en velocidad: ligera, pesada] */
type Corners = readonly [number, number, number, number];

// Extremos que Racer_InitMachineStats (racer.c) interpola según peso y ajuste de motor.
const THRUST_LOW: Corners = [2.204, 1.7, 0.135, 0.131];
const THRUST_LOW_SLIDE: Corners = [1.702, 1.7, 0.135, 0.131];
const THRUST_HIGH: Corners = [0.1, 0.102, 0.129, 0.131];
const KNEE_SPEED: Corners = [33, 33, 39, 39];
const SLIDE_TURBO: Corners = [0.066, 0.065, 0.49, 0.48];
const SLIDE_TURBO_STEPS: Corners = [15, 10, 60, 50];
const GRIP_OFFSET: Corners = [0.02, 0, 0.04, 0.02];
const SLIDE_OFFSET: Corners = [0.015, 0, 0.03, 0.015];
const BOOST_OFFSET: Corners = [0.002, 0, 0.003, 0.001];

// Curva del mando de motor (racer.c, func_8008960C y su inversa func_80089654).
const ENGINE_K = 0.69;
const engineCurve = (v: number): number => (v > 0 ? 1 / ((1 + ENGINE_K) / v - ENGINE_K) : 0);
const engineCurveInverse = (v: number): number => (v > 0 ? (1 + ENGINE_K) / (1 / v + ENGINE_K) : 0);

/** @param engine 0 = máxima aceleración, 1 = máxima velocidad */
export function computeStats(spec: MachineSpec, engine: number): MachineStats {
  const e = engineCurve(engine);
  const w = (spec.weight - 780) / 1560;
  const bulge = 0.2 * (1 - exact.square(2 * e - 1));
  const mix = (c: Corners, curve = 0): number => {
    const accel = lerp(c[0], c[1], w);
    const speed = lerp(c[2], c[3], w);
    return lerp(accel, speed, e) + curve * bulge * (speed - accel);
  };

  const thrustLow = mix(THRUST_LOW, -1);
  const thrustHigh = mix(THRUST_HIGH);
  const slideTurboMax = mix(SLIDE_TURBO, 1);
  const boostOffset = mix(BOOST_OFFSET);
  const ramp = engineCurveInverse(engineCurveInverse(engineCurveInverse(e)));

  return {
    maxEnergy: BODY_ENERGY[gradeIndex(spec.body)],
    thrustLow,
    thrustLowSlide: mix(THRUST_LOW_SLIDE, -1),
    thrustHigh,
    kneeSpeed: mix(KNEE_SPEED),
    thrustCurve: (0.5 - e) * 0.5,
    thrustRamp: 1 - 0.9 * ramp,
    boostFactor: (BOOST_THRUST[gradeIndex(spec.boost)] + boostOffset) / thrustHigh,
    // El turbo por derrape usa siempre el empuje de boost C (unk_1C4).
    slideTurboFactor: (BOOST_THRUST[2] + boostOffset) / thrustHigh,
    slideTurboMax,
    slideTurboDecay: slideTurboMax / mix(SLIDE_TURBO_STEPS, 1),
    gripLimit: GRIP_LIMIT[gradeIndex(spec.grip)] + mix(GRIP_OFFSET),
    slideLimit: SLIDE_LIMIT[gradeIndex(spec.grip)] + mix(SLIDE_OFFSET),
    // Giro por paso en radianes (racer.c, unk_1E4 y unk_1E0).
    turnGrip: 0.03 - 0.005 * w,
    turnSlide: 0.054 - 0.005 * w,
    // racer.c, collidingStrength: cuenta más el chasis que el peso.
    mass: 780 + 312 * (4 - gradeIndex(spec.body)) + 312 * w,
  };
}

/** Empuje que busca el motor a una velocidad: baja en curva desde el de parado hasta el de punta (racer.c, unk_320). */
export function thrustAt({ kneeSpeed, thrustCurve }: MachineStats, v: number, low: number, high: number): number {
  if (v >= kneeSpeed) return high;
  const t = v / kneeSpeed;
  return lerp(low, high, t) + (1 - exact.square(2 * t - 1)) * Math.abs(high - low) * thrustCurve;
}

/** Parte de lo que le falta al empuje que se gana en cada paso: con el motor en velocidad, tarda más en subir de vueltas. */
export const thrustEase = ({ kneeSpeed, thrustRamp }: MachineStats, v: number): number => lerp(thrustRamp, 1, Math.min(1, v / (2 * kneeSpeed)));

/** Velocidad punta en llano, en km/h: aquella a la que el rozamiento se come todo el empuje. */
export const topSpeed = ({ thrustHigh }: MachineStats): number => (thrustHigh / (1 - DRAG_FORWARD)) * KMH_PER_UNIT;

/** Segundos que tarda en llegar desde parado a una velocidad, en llano y a fondo. */
export function sprint(stats: MachineStats, kmh: number): number {
  let v = 0, thrust = 0, steps = 0;
  while (v * KMH_PER_UNIT < kmh && steps < 60 * STEPS_PER_SECOND) {
    const target = thrustAt(stats, v, stats.thrustLow, stats.thrustHigh);
    thrust = target <= thrust ? target : thrust + (target - thrust) * thrustEase(stats, v);
    v = v * DRAG_FORWARD + thrust;
    steps++;
  }
  return steps / STEPS_PER_SECOND;
}
