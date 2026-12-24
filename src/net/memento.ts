type Bag = Record<string, unknown>;

/**
 * Fotografía de todo lo que cambia dentro de unos objetos, para volver a ese momento. Los recorre una vez, al crearse, y apunta dónde está cada
 * dato; después guardar y volver son dos pasadas por esa lista, sin crear nada. Lo que no cambia nunca hay que congelarlo o nombrarlo en
 * `fixed`: no se entra en ello. Un objeto que se cambie por otro nuevo vuelve a ser el que era, pero lo que se toque dentro del nuevo no se ve.
 */
export class Memento {
  private readonly owners: Bag[] = [];
  private readonly keys: string[] = [];
  private readonly values: unknown[] = [];
  private readonly lists: Array<{ readonly list: unknown[]; readonly copy: unknown[] }> = [];
  private readonly sets: Array<{ readonly set: Set<unknown>; readonly copy: unknown[] }> = [];

  constructor(roots: readonly object[], fixed: readonly object[]) {
    const seen = new Set<unknown>(fixed);
    const walk = (thing: unknown): void => {
      // Una función también puede llevar datos: el azar de la carrera es una (math/random.ts, Dice).
      if (thing === null || (typeof thing !== 'object' && typeof thing !== 'function') || seen.has(thing) || Object.isFrozen(thing) || ArrayBuffer.isView(thing)) return;
      seen.add(thing);
      if (thing instanceof Set) this.sets.push({ set: thing, copy: [] });
      else if (Array.isArray(thing)) {
        this.lists.push({ list: thing, copy: [] });
        thing.forEach(walk);
      } else {
        for (const [key, value] of Object.entries(thing)) {
          this.owners.push(thing as Bag);
          this.keys.push(key);
          walk(value);
        }
      }
    };
    roots.forEach(walk);
    this.save();
  }

  /** Cuántos datos sueltos guarda. */
  get size(): number { return this.keys.length; }

  save(): void {
    const { owners, keys, values, lists, sets } = this;
    for (let i = 0; i < keys.length; i++) values[i] = owners[i][keys[i]];
    for (const { list, copy } of lists) refill(copy, list);
    for (const { set, copy } of sets) {
      copy.length = 0;
      for (const value of set) copy.push(value);
    }
  }

  restore(): void {
    const { owners, keys, values, lists, sets } = this;
    for (let i = 0; i < keys.length; i++) owners[i][keys[i]] = values[i];
    for (const { list, copy } of lists) refill(list, copy);
    for (const { set, copy } of sets) {
      set.clear();
      for (const value of copy) set.add(value);
    }
  }
}

function refill(into: unknown[], from: readonly unknown[]): void {
  into.length = from.length;
  for (let i = 0; i < from.length; i++) into[i] = from[i];
}
