/** Ritmo y agresividad de los rivales. */
export interface Difficulty {
  /** Con él se guardan los récords, así que no cambia: el nivel más alto se llamó Expert hasta que hubo cuatro. */
  readonly id: 'novato' | 'estandar' | 'avanzado' | 'experto' | 'caza';
  readonly name: string;
  /** Velocidad media prevista del mejor rival: en la primera vuelta y en el resto, en km/h. */
  readonly firstLapKmh: number;
  readonly raceKmh: number;
  /** Segundos que pierde cada puesto con el anterior: el primero, y cuánto crece por puesto (cpu.c, D_i3_8013E9F0). */
  readonly gap: number;
  readonly gapGrowth: number;
  /** Rivales que se pegan al jugador en vez de seguir su plan (cpu.c, unk_352). */
  readonly hunters: number;
  /** Potencia extra máxima para recuperar terreno. */
  readonly maxPower: number;
  /** Parte de la velocidad límite que se atreven a llevar en curva. */
  readonly cornering: number;
  /** Probabilidad de atacar en cada decisión, con alguien a tiro (cpu.c, D_i3_8013EBD0 y D_i3_8013EC30). */
  readonly sideAttack: number;
  readonly spinAttack: number;
  /** Desde Expert buscan los paneles de velocidad (cpu.c, segmentDash). */
  readonly seeksPads: boolean;
  /** Probabilidad de atajar por el aire en cada banda de salto que lo permita; el doble si van retrasados. */
  readonly leaps: number;
}

/**
 * La misma dificultad en una pista más rápida, de las que viven de los paneles: allí todos los rivales los buscan.
 * @param pace velocidad media respecto a una pista normal
 */
export const paced = (level: Difficulty, pace: number): Difficulty => (pace === 1 ? level : {
  ...level, firstLapKmh: level.firstLapKmh * pace, raceKmh: level.raceKmh * pace, maxPower: level.maxPower * pace, seeksPads: true,
});

/** Los cuatro niveles del original (menus.c, gDifficultyNames). Expert queda entre sus vecinos, a un 60 % del camino de Standard a Master. */
export const DIFFICULTIES: readonly Difficulty[] = [
  { id: 'novato', name: 'Novice', firstLapKmh: 640, raceKmh: 700, gap: 0.86, gapGrowth: 0.03, hunters: 2, maxPower: 1.06, cornering: 0.94, sideAttack: 0, spinAttack: 0, seeksPads: false, leaps: 0.08 },
  { id: 'estandar', name: 'Standard', firstLapKmh: 720, raceKmh: 800, gap: 0.68, gapGrowth: 0.02, hunters: 3, maxPower: 1.16, cornering: 1, sideAttack: 0.012, spinAttack: 0.004, seeksPads: false, leaps: 0.16 },
  { id: 'avanzado', name: 'Expert', firstLapKmh: 762, raceKmh: 860, gap: 0.61, gapGrowth: 0.017, hunters: 4, maxPower: 1.255, cornering: 1.03, sideAttack: 0.026, spinAttack: 0.009, seeksPads: true, leaps: 0.23 },
  { id: 'experto', name: 'Master', firstLapKmh: 790, raceKmh: 900, gap: 0.56, gapGrowth: 0.015, hunters: 5, maxPower: 1.32, cornering: 1.05, sideAttack: 0.035, spinAttack: 0.012, seeksPads: true, leaps: 0.28 },
];

/**
 * Death Race tiene una sola dificultad, y los rivales no corren contra el reloj: dan vueltas más despacio que un jugador lanzado, en
 * grupos, y se defienden a golpes como los del nivel más alto (main_menu.c la fija en MASTER; cpu.c les pone el motor casi todo en aceleración,
 * así que su velocidad punta es baja).
 */
export const HUNTED: Difficulty = {
  id: 'caza', name: 'Death Race', firstLapKmh: 740, raceKmh: 740, gap: 0.7, gapGrowth: 0.017, hunters: 6, maxPower: 1.2, cornering: 1, sideAttack: 0.05, spinAttack: 0.016, seeksPads: false, leaps: 0,
};
