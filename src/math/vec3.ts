/** Vector mutable mínimo: la física no depende de Three.js ni crea objetos en cada paso. */
export class Vec3 {
  constructor(public x = 0, public y = 0, public z = 0) {}

  set(x: number, y: number, z: number): this {
    this.x = x; this.y = y; this.z = z;
    return this;
  }
  copy(v: Vec3): this { return this.set(v.x, v.y, v.z); }
  addScaled(v: Vec3, k: number): this {
    this.x += v.x * k; this.y += v.y * k; this.z += v.z * k;
    return this;
  }
  scale(k: number): this { return this.set(this.x * k, this.y * k, this.z * k); }
  dot(v: Vec3): number { return this.x * v.x + this.y * v.y + this.z * v.z; }
  length(): number { return Math.sqrt(this.dot(this)); }
  normalize(): this {
    const n = this.length();
    return n > 1e-9 ? this.scale(1 / n) : this;
  }
  /** this = a - b */
  subVectors(a: Vec3, b: Vec3): this { return this.set(a.x - b.x, a.y - b.y, a.z - b.z); }
  /** this = a × b (admite que a o b sean this) */
  crossVectors(a: Vec3, b: Vec3): this {
    return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  }
  /** this = a + (b - a)·t */
  lerpVectors(a: Vec3, b: Vec3, t: number): this {
    return this.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  }
}

/** Base ortonormal: adelante, arriba, izquierda (misma convención de ejes que racer.c). */
export class Basis {
  readonly forward = new Vec3(0, 0, -1);
  readonly up = new Vec3(0, 1, 0);
  readonly left = new Vec3(-1, 0, 0);

  copy(b: Basis): this {
    this.forward.copy(b.forward); this.up.copy(b.up); this.left.copy(b.left);
    return this;
  }
  // Las dos siguientes se llaman cientos de veces por paso: con números sueltos no dejan basura en memoria.
  /** Conserva `up` y corrige los otros dos ejes. */
  orthonormalizeAroundUp(): this {
    const { forward: f, up: u, left: l } = this;
    let k = 1 / Math.max(1e-9, Math.sqrt(u.x * u.x + u.y * u.y + u.z * u.z));
    const ux = u.x * k, uy = u.y * k, uz = u.z * k;
    let lx = uy * f.z - uz * f.y, ly = uz * f.x - ux * f.z, lz = ux * f.y - uy * f.x;
    k = 1 / Math.max(1e-9, Math.sqrt(lx * lx + ly * ly + lz * lz));
    lx *= k; ly *= k; lz *= k;
    u.x = ux; u.y = uy; u.z = uz;
    l.x = lx; l.y = ly; l.z = lz;
    f.x = ly * uz - lz * uy; f.y = lz * ux - lx * uz; f.z = lx * uy - ly * ux;
    return this;
  }
  /** Conserva `forward` y corrige los otros dos ejes. */
  orthonormalizeAroundForward(): this {
    const { forward: f, up: u, left: l } = this;
    let k = 1 / Math.max(1e-9, Math.sqrt(f.x * f.x + f.y * f.y + f.z * f.z));
    const fx = f.x * k, fy = f.y * k, fz = f.z * k;
    let lx = u.y * fz - u.z * fy, ly = u.z * fx - u.x * fz, lz = u.x * fy - u.y * fx;
    k = 1 / Math.max(1e-9, Math.sqrt(lx * lx + ly * ly + lz * lz));
    lx *= k; ly *= k; lz *= k;
    f.x = fx; f.y = fy; f.z = fz;
    l.x = lx; l.y = ly; l.z = lz;
    u.x = fy * lz - fz * ly; u.y = fz * lx - fx * lz; u.z = fx * ly - fy * lx;
    return this;
  }
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
