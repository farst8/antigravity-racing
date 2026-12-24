/** Generador pseudoaleatorio con semilla: decorado y sonido son siempre los mismos. */
export function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un azar con semilla cuyo estado se ve y se puede guardar: con él se rebobina una carrera (net/memento.ts). */
export interface Dice {
  (): number;
  state: number;
}

/** Da los mismos números que `seededRandom`. */
export function rollDice(seed: number): Dice {
  const dice: Dice = Object.assign((): number => {
    const a = (dice.state + 0x6d2b79f5) | 0;
    dice.state = a;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }, { state: seed | 0 });
  return dice;
}
