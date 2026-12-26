import * as THREE from 'three';
import { seededRandom } from '../../math/random';
import { Vec3, clamp } from '../../math/vec3';
import type { Vehicle } from '../../physics/vehicle';
import type { TrackFrame } from '../../track/track';
import { Track, createFrame } from '../../track/track';
import type { Spot } from '../nearest';
import { nearest } from '../nearest';
import { WALL_WIDTH } from '../roadShape';
import type { JungleLand } from './land';

/** Una hoja cada tantas unidades de tramo, y tramos en que se reparten para encontrarlas deprisa. */
const EVERY = 4.5;
const BUCKET = 110;
/** Semilargo de la menor y de la mayor. */
const SMALL = 7;
const LARGE = 13;
/** Nadie ve moverse las hojas desde más lejos, ni las tumbadas desde aún más. */
const LIVELY = 4200;
const SEEN = 5200;
/** A qué distancia de la nave, de lado y en alto, la arrastra el aire. */
const WAKE = 84;
const WAKE_HIGH = 70;
const SLOW = 8;
/** Caída suave de una hoja, y lo que tarda en frenarla el aire. */
const SINK = 1.15;
const DRAG = 0.955;
/** Cada cuántos pasos mira una hoja al vuelo qué tiene debajo. */
const GLANCE = 8;
/** Pasos que tarda en volver a caer de los árboles, y la altura de la que cae. */
const AWAY = 420;
const BOUGH = 330;
/** Las que no se quedan quietas: caen, posan un rato y vuelven a caer. */
const RESTLESS = 0.2;
const REPOSE = 500;
/** Junto a la cámara encogen, para que ninguna tape la pista. */
const CLOSE = 60;
const CLEAR = 210;
/** Luz propia. */
const GLEAM = 0.3;

/** Posada en el asfalto, en el aire o ya fuera de la vista. */
type State = 'resting' | 'flying' | 'gone';

interface Leaf {
  readonly homeS: number;
  readonly homeLateral: number;
  readonly restless: boolean;
  readonly size: number;
  /** Con qué ritmo y hacia dónde se balancea. */
  readonly phase: number;
  readonly pos: Vec3;
  readonly vel: Vec3;
  /** El asfalto que tiene debajo. */
  readonly up: Vec3;
  readonly under: Vec3;
  s: number;
  state: State;
  /** Pasos que faltan para lo siguiente. */
  wait: number;
  age: number;
  /** ¿Sigue teniendo pista debajo? */
  over: boolean;
}

/** Hoja doblada por el nervio, a lo largo de X y con el nervio en el suelo. */
function leafGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), p = [[-1, 0, 0], [-0.15, 0.2, 0.5], [0.45, 0.14, 0.38], [1, 0.05, 0], [0.45, 0.14, -0.38], [-0.15, 0.2, -0.5], [0.15, 0, 0]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3));
  g.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 0, 6, 5, 5, 6, 4, 4, 6, 3]);
  g.computeVertexNormals();
  return g;
}

/** De noche, los focos de las naves y los bordes de la pista las siguen dejando ver. */
function leafSkin(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * ${GLEAM.toFixed(2)};`);
  };
  return material;
}

/** Un tramo de pista cubierto de hojas. */
class Drift {
  readonly mesh: THREE.InstancedMesh;
  private readonly leaves: Leaf[] = [];
  private readonly buckets: Leaf[][];
  private readonly middle = new THREE.Vector3();
  private readonly frame: TrackFrame = createFrame();
  private readonly push = new Vec3();
  private readonly gap = new Vec3();
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly top = new THREE.Vector3(0, 1, 0);
  private readonly normal = new THREE.Vector3();
  private readonly at = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private lively = false;
  private tick = 0;

  constructor(private readonly track: Track, private readonly from: number, private readonly length: number, colors: readonly number[], seed: number) {
    const random = seededRandom(seed), count = Math.round(length / EVERY), f = this.frame, tone = new THREE.Color();
    this.buckets = Array.from({ length: Math.ceil(length / BUCKET) }, () => []);
    this.mesh = new THREE.InstancedMesh(leafGeometry(), leafSkin(), count);
    for (let i = 0; i < count; i++) {
      const along = random() * length, homeS = track.wrap(from + along), side = random() < 0.5 ? -1 : 1;
      track.sample(homeS, f);
      // El paso de las naves las va arrinconando: hay más junto a los bordes.
      const homeLateral = side * (f.halfWidth - WALL_WIDTH - 12) * random() ** 0.42;
      const leaf: Leaf = {
        homeS, homeLateral, restless: random() < RESTLESS, size: SMALL + (LARGE - SMALL) * random() ** 1.6, phase: random() * Math.PI * 2,
        pos: new Vec3(), vel: new Vec3(), up: new Vec3(0, 1, 0), under: new Vec3(), s: homeS, state: 'resting', wait: random() * REPOSE, age: 0, over: true,
      };
      this.leaves.push(leaf);
      this.home(leaf);
      this.rest(leaf);
      this.mesh.setColorAt(i, tone.set(colors[Math.floor(random() * colors.length)]).multiplyScalar(0.55 + 0.6 * random()));
    }
    track.sample(track.wrap(from + length / 2), f);
    this.middle.set(f.pos.x, f.pos.y, f.pos.z);
    // Las que vuelan se salen del sitio en que se posaron.
    this.mesh.frustumCulled = false;
    this.leaves.forEach((leaf, i) => this.place(leaf, i, 1));
  }

  /** La devuelve a su sitio. */
  private home(leaf: Leaf): void {
    const f = this.track.sample(leaf.homeS, this.frame);
    Track.sectionPoint(f, leaf.homeLateral, 1.6, leaf.pos);
    leaf.up.copy(f.basis.up);
    leaf.s = leaf.homeS;
    leaf.vel.set(0, 0, 0);
    leaf.over = true;
  }

  private rest(leaf: Leaf): void {
    leaf.state = 'resting';
    leaf.wait = REPOSE * (0.6 + 0.8 * Math.random());
    const bucket = this.bucketOf(leaf.s);
    if (bucket) bucket.push(leaf); else { leaf.state = 'gone'; leaf.wait = AWAY; }
  }

  private bucketOf(s: number): Leaf[] | undefined { return this.buckets[Math.floor(this.track.wrap(s - this.from) / BUCKET)]; }

  /** Deja de estar posada. */
  private pluck(leaf: Leaf): void {
    const bucket = this.bucketOf(leaf.s), i = bucket?.indexOf(leaf) ?? -1;
    if (bucket && i >= 0) bucket.splice(i, 1);
  }

  /** El aire de una nave que pasa levanta las que tiene cerca. */
  private stir(v: Vehicle): void {
    if (!v.present || v.speed < SLOW || v.height > WAKE_HIGH) return;
    const { forward, left, up } = v.surface.basis, reach = v.speed + 30, last = this.buckets.length - 1, near = Math.floor(this.track.wrap(v.s - this.from) / BUCKET);
    if (near > last + 1) return;
    const force = clamp(v.speed / 46, 0.25, 1.35) * (v.boosting ? 1.2 : 1);
    for (let k = Math.max(0, near - 1); k <= Math.min(last, near + 1); k++) {
      const bucket = this.buckets[k];
      for (let i = bucket.length - 1; i >= 0; i--) {
        const leaf = bucket[i], gap = this.gap.subVectors(leaf.pos, v.pos), ahead = gap.dot(forward), aside = gap.dot(left);
        if (ahead < -reach || ahead > 26 || Math.abs(aside) > WAKE * (0.8 + 0.4 * force)) continue;
        bucket[i] = bucket[bucket.length - 1];
        bucket.pop();
        const pull = 1 - Math.abs(aside) / (WAKE * 1.5), out = aside === 0 ? 1 : Math.sign(aside);
        // Va tras la nave un momento, se abre hacia fuera y sube.
        leaf.vel.copy(forward).scale(v.speed * (0.22 + 0.5 * Math.random()) * pull)
          .addScaled(left, out * (1.4 + 3.4 * Math.random()) * force).addScaled(up, (2 + 5.2 * Math.random()) * force);
        leaf.state = 'flying';
        leaf.age = 0;
        this.look(leaf);
      }
    }
  }

  /** Mira qué pista tiene debajo. */
  private look(leaf: Leaf): void {
    const f = this.track.sample(leaf.s, this.frame), gap = this.gap.subVectors(leaf.pos, f.pos);
    leaf.s = this.track.wrap(leaf.s + gap.dot(f.basis.forward));
    leaf.up.copy(f.basis.up);
    leaf.under.copy(f.pos);
    leaf.over = Math.abs(gap.dot(f.basis.left)) < f.halfWidth;
  }

  private fly(leaf: Leaf, tick: number): void {
    leaf.age++;
    if ((leaf.age + tick) % GLANCE === 0) this.look(leaf);
    const { vel, pos, up } = leaf, sway = leaf.phase + leaf.age * 0.12;
    vel.scale(DRAG);
    // Se mece de un lado a otro mientras baja.
    this.push.set(Math.sin(sway) * 0.09, 0, Math.cos(sway * 0.83) * 0.09);
    vel.addScaled(this.push, 1).addScaled(up, -SINK * (1 - DRAG));
    pos.addScaled(vel, 1);
    const high = this.gap.subVectors(pos, leaf.under).dot(up);
    if (leaf.over && high < 1.6) {
      pos.addScaled(up, 1.6 - high);
      vel.set(0, 0, 0);
      this.rest(leaf);
    } else if (high < -300 || leaf.age > 900) {
      leaf.state = 'gone';
      leaf.wait = AWAY * (0.5 + Math.random());
    }
  }

  /** Cae otra vez de los árboles, encima de su sitio. */
  private shed(leaf: Leaf): void {
    this.home(leaf);
    leaf.pos.addScaled(leaf.up, BOUGH * (0.35 + 0.65 * Math.random()));
    leaf.state = 'flying';
    leaf.age = 0;
    this.look(leaf);
  }

  step(vehicles: readonly Vehicle[], eyes: readonly Spot[]): void {
    this.tick++;
    this.lively = nearest(this.middle, eyes) < LIVELY + this.length / 2;
    if (!this.lively) return;
    for (const v of vehicles) this.stir(v);
    for (const leaf of this.leaves) {
      if (leaf.state === 'flying') { this.fly(leaf, this.tick); continue; }
      if (leaf.state === 'resting' && !leaf.restless) continue;
      if (--leaf.wait > 0) continue;
      if (leaf.state === 'resting') this.pluck(leaf);
      this.shed(leaf);
    }
  }

  /** @param past fracción de paso que falta para llegar a donde está */
  private place(leaf: Leaf, i: number, size: number, past = 0): void {
    const { pos, vel, up, phase } = leaf, age = leaf.age - past;
    this.turn.setFromUnitVectors(this.top, this.normal.set(up.x, up.y, up.z));
    // Posadas, cada una con un canto algo levantado; al vuelo, dando vueltas.
    if (leaf.state === 'flying') this.euler.set(phase + age * 0.17, phase * 2 + age * 0.11, age * 0.13);
    else this.euler.set(0.16 * Math.sin(phase * 5), phase, 0.2 * Math.cos(phase * 3));
    this.turn.multiply(this.tilt.setFromEuler(this.euler));
    this.mesh.setMatrixAt(i, this.matrix.compose(this.at.set(pos.x - vel.x * past, pos.y - vel.y * past, pos.z - vel.z * past), this.turn, this.scale.setScalar(size * leaf.size)));
  }

  draw(eyes: readonly Spot[], t: number): void {
    this.mesh.visible = nearest(this.middle, eyes) < SEEN + this.length / 2;
    if (!this.lively || !this.mesh.visible) return;
    this.leaves.forEach((leaf, i) => {
      if (leaf.state === 'gone') { this.place(leaf, i, 0); return; }
      this.place(leaf, i, clamp((nearest(leaf.pos, eyes) - CLOSE) / (CLEAR - CLOSE), 0, 1), 1 - t);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Todas a su sitio, para otra salida. */
  clear(): void {
    for (const bucket of this.buckets) bucket.length = 0;
    for (const leaf of this.leaves) { this.home(leaf); this.rest(leaf); }
  }
}

/** Hojas caídas en el asfalto, que las naves levantan al pasar. Son solo dibujo: no frenan, no chocan y no tapan la trazada. */
export class Litter {
  readonly group = new THREE.Group();
  private readonly drifts: readonly Drift[];

  constructor(track: Track, { litter: { spans, colors }, seed }: JungleLand) {
    this.drifts = spans.map(([from, to], i) => new Drift(track, from * track.length, (to - from) * track.length, colors, seed + 40 + i));
    for (const { mesh } of this.drifts) this.group.add(mesh);
  }

  step(vehicles: readonly Vehicle[], eyes: readonly Spot[]): void { for (const drift of this.drifts) drift.step(vehicles, eyes); }
  /** @param t fracción entre el paso anterior (0) y el actual (1) */
  draw(eyes: readonly Spot[], t: number): void { for (const drift of this.drifts) drift.draw(eyes, t); }
  clear(): void { for (const drift of this.drifts) drift.clear(); }
}
