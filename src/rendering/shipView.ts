import * as THREE from 'three';
import { Basis, Vec3, clamp, lerp } from '../math/vec3';
import * as C from '../physics/constants';
import type { Vehicle } from '../physics/vehicle';
import type { Aura } from './overcharge';
import { TONES, createAura } from './overcharge';
import { ChargeShell } from './chargeShell';
import { settleDepth } from './meshBuilder';
import { PALETTE } from './palette';
import { reflective } from './reflections';
import { LIGHT_BLENDING } from './wetRoad';
import type { ShipLook } from './shipModel';
import { SHIP_SCALE, shipGeometry } from './shipModel';
import { hullTexture } from './textures';

const RECOIL_GAIN = 0.15; // racer.c, func_8008DCDC: balanceo al chocar con el muro.
const RECOIL_DECAY = 0.8;
/**
 * Pegada a la pista la nave se dibuja paralela al asfalto: el cabeceo solo se ve en vuelo, y aparece
 * poco a poco entre estas dos alturas.
 */
const NOSE_HIDDEN_HEIGHT = 18;
const NOSE_SHOWN_HEIGHT = 55;
/** Altura del centro de la nave aparcada, y rendija que queda entre su panza y el asfalto. */
const PARKED_HEIGHT = C.HOVER_HEIGHT - C.PARKED_DROP - C.GRAVITY / C.HOVER_SPRING;
const BELLY_GAP = 0.4;
/** Parte de la subida a partir de la que las luces dejan de parpadear. */
const LAMPS_STEADY = 0.62;

/** Acabados de la pintura, en el orden de FINISHES (shipyard/catalogue.ts): 1 mate, 2 metalizado, 3 cromado, 4 perlado y 5 gastado. */
const FINISH_NOISE = `
float grain( vec2 p ) { return fract( sin( dot( floor( p ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float smudge( vec2 p ) {
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( grain( p ), grain( p + vec2( 1.0, 0.0 ) ), f.x ), mix( grain( p + vec2( 0.0, 1.0 ) ), grain( p + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}`;
const FINISH_LOOK = `
  int coat = int( floor( vColor.a + 0.5 ) ) - 1;
  vec3 mirror = vec3( 1.0 );
  float gleam = 1.0;
  if ( coat > 0 ) {
    vec3 gaze = normalize( vViewPosition ), paint = diffuseColor.rgb;
    float facing = abs( dot( normal, gaze ) );
    if ( coat == 1 ) {
      specularStrength *= 0.1;
      mirror = vec3( 0.05 );
    } else if ( coat == 2 ) {
      // Laca con limaduras: clara de frente, honda de canto, y con el brillo de su color.
      float flake = grain( vMapUv * 900.0 );
      diffuseColor.rgb *= mix( 0.42, 1.12, facing * facing ) * ( 0.86 + 0.28 * flake );
      mirror = mix( vec3( 0.5 ), paint * 3.0, 0.7 );
      gleam = 2.2;
    } else if ( coat == 3 ) {
      // Espejo teñido: el horizonte se lee en la propia pieza, aunque aún no haya ciudad que reflejar.
      vec3 bounce = reflect( - gaze, normal );
      float up = dot( bounce, viewMatrix[ 1 ].xyz );
      float sky = up < 0.0 ? mix( 0.05, 0.42, smoothstep( -0.05, -0.9, up ) ) : mix( 1.5, 0.3, smoothstep( 0.02, 0.75, up ) );
      vec3 plate = mix( paint, vec3( dot( paint, vec3( 0.3, 0.6, 0.1 ) ) ), 0.12 ) + 0.03;
      diffuseColor.rgb = plate * sky;
      mirror = plate * 2.6 + 0.2;
      gleam = 3.0;
    } else if ( coat == 4 ) {
      // Nácar: de canto se va hacia el color de al lado.
      float shift = pow( max( 0.0, 1.0 - facing ), 1.4 );
      diffuseColor.rgb = mix( paint, mix( paint.brg, vec3( 0.55, 0.7, 1.0 ), 0.3 ), 0.85 * shift ) + 0.05 * shift;
      mirror = mix( vec3( 1.0 ), vec3( 0.8, 1.0, 1.3 ), shift );
      gleam = 1.7;
    } else {
      // Años de carreras: desconchones que enseñan la chapa, y roña en lo demás.
      float dirt = smudge( vMapUv * 9.0 ) * 0.6 + smudge( vMapUv * 31.0 ) * 0.4, chip = smoothstep( 0.66, 0.74, smudge( vMapUv * 15.0 + 7.0 ) * 0.5 + smudge( vMapUv * 41.0 ) * 0.3 + smudge( vMapUv * 97.0 ) * 0.2 );
      diffuseColor.rgb = mix( paint * mix( 0.55, 0.95, dirt ), mix( vec3( 0.16, 0.09, 0.05 ), vec3( 0.3, 0.31, 0.34 ), smudge( vMapUv * 23.0 ) ), chip );
      specularStrength *= 0.3;
      mirror = vec3( 0.18 );
    }
  }`;

// Compartidos por todas las naves.
const PLATING = hullTexture();
/** @param lamps brillo de las luces propias de la nave, de 0 a 1 */
export function hullMaterial(lamps = 1): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide, specular: 0x8899bb, shininess: 45, map: PLATING, specularMap: PLATING,
  });
  // El cuarto componente del color baja de 1 en las piezas que brillan con luz propia, y pasa de ahí en las que tienen otro acabado.
  material.onBeforeCompile = (shader) => {
    settleDepth(shader);
    shader.uniforms.lamps = { value: lamps };
    // Apagada, la pieza sigue siendo una lente de color oscuro.
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float lamps;${FINISH_NOISE}\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * max( 0.0, 1.0 - vColor.a ) * lamps;${FINISH_LOOK}`)
      .replace('#include <lights_phong_fragment>', '#include <lights_phong_fragment>\n  material.specularColor *= mix( vec3( 1.0 ), mirror, 0.6 ) * gleam;');
  };
  reflective(material, 0.55, 1, 0.22, 'mirror');
  return material;
}
export const HULL_MATERIAL = hullMaterial();
/** El mismo casco con las luces a medio encender, de apagado a casi todo. Comparten programa: cambiar de uno a otro no cuesta nada. */
const DIM_LEVELS = 8;
const DIM_HULLS = Array.from({ length: DIM_LEVELS }, (_, i) => hullMaterial(i / DIM_LEVELS));
const hullAt = (lamps: number): THREE.Material => DIM_HULLS[Math.floor(lamps * DIM_LEVELS)] ?? HULL_MATERIAL;
const EMBERS = { value: 0 };
export const glowEmbers = (seconds: number): void => { EMBERS.value = seconds; };
export type WreckMaterial = THREE.MeshLambertMaterial & { readonly fire: { value: number } };
/** Casco quemado: sin brillo, con el metal desgarrado al rojo, que late despacio, y la luz de su propio fuego (0 a 1). */
export function wreckMaterial(): WreckMaterial {
  const fire = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, map: PLATING });
  material.onBeforeCompile = (shader) => {
    settleDepth(shader);
    shader.uniforms.embers = EMBERS;
    shader.uniforms.fire = fire;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float embers;\nuniform float fire;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += vColor.rgb * max( 0.0, 1.0 - vColor.a ) * ( 0.75 + 0.25 * sin( embers * 5.0 + vViewPosition.x * 0.4 + vViewPosition.y * 0.3 ) );
        float flicker = 0.8 + 0.2 * sin( embers * 23.0 ) * sin( embers * 17.0 + 1.0 );
        totalEmissiveRadiance += vec3( 1.0, 0.42, 0.1 ) * fire * flicker * ( 0.12 + 0.88 * abs( normal.y ) ) * ( 0.1 + 1.6 * diffuseColor.rgb );`);
  };
  material.customProgramCacheKey = () => 'wreck';
  return Object.assign(material, { fire });
}
/** Da a los cascos el entorno que reflejan. */
export function reflectOnHulls(city: THREE.CubeTexture | null): void {
  for (const material of [HULL_MATERIAL, ...DIM_HULLS]) {
    material.envMap = city;
    material.needsUpdate = true;
  }
}
/** Parte que queda en cada paso de lo que se aparta el dibujo de su nave al corregirse la carrera, y lo más que puede apartarse: si es más, salta. */
const DRIFT_DECAY = 0.86;
const DRIFT_MOST = 260;
/** Distancias a la cámara a partir de las que la nave, o su sombra, ya no se distinguen. */
const VISIBLE_DISTANCE = 11000;
const SHADOW_DISTANCE = 2600;
const AURA_DISTANCE = 1600;
const SHADOW_GEOMETRY = new THREE.CircleGeometry(1, 12).scale(27 * SHIP_SCALE, 35 * SHIP_SCALE, 1);
const SHADOW_MATERIAL = new THREE.MeshBasicMaterial({
  color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false, ...LIGHT_BLENDING, blendDst: THREE.OneMinusSrcAlphaFactor,
});

/** Las sombras de todas las naves y de sus restos, en un solo dibujo. */
export class ShipShadows extends THREE.InstancedMesh {
  constructor(private readonly casters: readonly THREE.Object3D[]) {
    super(SHADOW_GEOMETRY, SHADOW_MATERIAL, casters.length);
    this.frustumCulled = false;
    this.renderOrder = -1; // Debajo de las luces que caen sobre la pista.
  }

  update(): void {
    this.count = 0;
    for (const shadow of this.casters) {
      if (!shadow.visible) continue;
      shadow.updateMatrix();
      this.setMatrixAt(this.count++, shadow.matrix);
    }
    this.instanceMatrix.needsUpdate = true;
  }
}

export class ShipView {
  readonly group = new THREE.Group();
  /** Sitio de la sombra; la dibuja ShipShadows. */
  readonly shadow = new THREE.Object3D();
  private readonly body = new THREE.Group();
  private readonly basisMatrix = new THREE.Matrix4();
  private readonly axisX = new THREE.Vector3();
  private readonly axisY = new THREE.Vector3();
  private readonly axisZ = new THREE.Vector3();
  private roll = 0;
  private prevRoll = 0;
  private recoil = 0;
  private nose = 0;
  private prevNose = 0;
  private charge = 0;
  /** Sobrecarga del turbo y su color. */
  private surge = 0;
  private tone = TONES.pad;
  private spin = 0;
  private prevSpin = 0;
  /** Ángulo dibujado del giro y cuánto avanzó en el último paso. */
  spinAngle = 0;
  spinSpeed = 0;
  private prevHeight = 0;
  private readonly prevPos = new Vec3();
  /** Lo que aún se aparta el dibujo de donde está la nave, ahora y en el paso anterior. */
  private readonly drift = new Vec3();
  private readonly prevDrift = new Vec3();
  private readonly prevBasis = new Basis();
  /** Si la nave y su sombra se distinguen desde alguna cámara. */
  private inSight = false;
  private shaded = false;
  /** Pose interpolada del último dibujo. */
  readonly pos = new Vec3();
  readonly basis = new Basis();
  private readonly hull: THREE.Mesh;
  /** Lo que baja el dibujo, con el motor apagado, para que la panza descanse en el asfalto. */
  private sink = 0;
  /** Tamaño respecto al de siempre: la sombra encoge con la nave. */
  private size = 1;
  /** Brillo de sus luces mientras arranca, de 0 a 1. */
  private lamps = 1;
  private prevLit = 1;
  private readonly highlight: THREE.Mesh;
  private readonly aura: Aura;
  private readonly shell = new ChargeShell();
  private readonly highlightMaterial = new THREE.MeshBasicMaterial({
    color: PALETTE.arrow, transparent: true, opacity: 0.55, ...LIGHT_BLENDING, depthWrite: false,
  });

  constructor(look: ShipLook, private readonly material: THREE.Material = HULL_MATERIAL) {
    this.hull = new THREE.Mesh(shipGeometry(look), material);
    // Silueta ampliada que se enciende al atacar (racer.c, attackHighlightScale 1,075).
    this.highlight = new THREE.Mesh(shipGeometry(look), this.highlightMaterial);
    this.highlight.scale.setScalar(1.075);
    this.aura = createAura(shipGeometry(look));
    this.body.add(this.hull, this.highlight, this.aura.mesh, this.shell.mesh);
    this.setLook(look);
    this.group.add(this.body);
  }

  setLook(look: ShipLook): void {
    this.size = look.size ?? 1;
    this.hull.geometry = this.highlight.geometry = this.aura.mesh.geometry = shipGeometry(look);
    this.shell.fit(this.hull.geometry);
    const { boundingBox } = this.hull.geometry;
    this.sink = PARKED_HEIGHT + (boundingBox?.min.y ?? 0) - BELLY_GAP;
  }

  /** Sitio y postura del casco en el último dibujo. */
  get placement(): THREE.Matrix4 { return this.body.matrixWorld; }

  /** Alabeo, cabeceo y trompo con que se dibujó la nave por última vez. */
  get attitude(): THREE.Quaternion { return this.body.quaternion; }

  /** Con varias cámaras, cada una puede esconder las naves que no le tocan. */
  reveal(shown: boolean): void {
    this.group.visible = shown && this.inSight;
    this.shadow.visible = shown && this.shaded;
  }

  /** La carrera ha cambiado de sitio la nave: el dibujo sigue de momento donde estaba. */
  shift({ x, y, z }: Vec3): void {
    const { drift } = this;
    drift.set(drift.x + x, drift.y + y, drift.z + z);
    if (drift.length() > DRIFT_MOST) drift.set(0, 0, 0);
  }

  /** Guarda el estado anterior; se llama justo antes de cada paso. */
  capture(v: Vehicle): void {
    this.prevDrift.copy(this.drift);
    this.drift.scale(DRIFT_DECAY);
    this.prevPos.copy(v.pos);
    this.prevBasis.copy(v.basis);
    this.prevHeight = v.height;
    this.prevLit = v.lit;
    this.prevSpin = v.spinAngle;
  }

  /** Animación propia de la nave, a paso fijo. */
  step(v: Vehicle, steer: number): void {
    this.prevRoll = this.roll;
    this.prevNose = this.nose;
    // Al arrancar, las luces parpadean hasta que coge corriente.
    this.lamps = v.lit < LAMPS_STEADY && Math.random() < 0.4 ? 0.12 : Math.min(1, v.lit * 1.4);
    this.spin = v.spinAngle;
    // Al cerrar la última vuelta el ángulo pasa a cero: se evita interpolar hacia atrás.
    if (Math.abs(this.spin - this.prevSpin) > Math.PI) this.prevSpin = this.spin;
    if (v.wallHit > 0) this.recoil = -v.wallSide * RECOIL_GAIN * Math.min(v.wallHit, 6);
    this.recoil *= RECOIL_DECAY;
    this.roll += (-v.leanTarget(steer) * 0.55 - this.roll) * 0.16;
    const flight = v.airborne ? clamp((v.height - NOSE_HIDDEN_HEIGHT) / (NOSE_SHOWN_HEIGHT - NOSE_HIDDEN_HEIGHT), 0, 1) : 0;
    const noseAngle = Math.asin(clamp(v.basis.forward.dot(v.surface.basis.up), -1, 1));
    this.nose = v.status === 'racing' ? -noseAngle * (1 - flight) : 0;
    this.charge += ((v.onPit ? 1 : 0) - this.charge) * 0.18;
    this.shell.step(v.onPit, v.energy / v.stats.maxEnergy);
    if (v.boostKind) this.tone = TONES[v.boostKind];
    this.surge += ((v.boosting ? 1 : 0) - this.surge) * (v.boosting ? 0.4 : 0.1);
    this.spinSpeed = this.spin - this.prevSpin;
  }

  /** Punto del modelo (x derecha, y arriba, z atrás) en el mundo, según el último dibujo. */
  toWorld(x: number, y: number, z: number, out: Vec3): Vec3 {
    const p = this.axisX.set(x, y, z).applyMatrix4(this.body.matrixWorld);
    return out.set(p.x, p.y, p.z);
  }

  /**
   * @param t fracción entre el paso anterior (0) y el actual (1)
   * @param distance hasta la cámara más cercana
   */
  draw(v: Vehicle, t: number, distance: number): void {
    const { pos, basis } = this;
    pos.lerpVectors(this.prevPos, v.pos, t).addScaled(this.prevDrift, 1 - t).addScaled(this.drift, t);
    basis.forward.lerpVectors(this.prevBasis.forward, v.basis.forward, t);
    basis.up.lerpVectors(this.prevBasis.up, v.basis.up, t);
    basis.orthonormalizeAroundUp();
    const { forward, up, left } = basis;
    const off = 1 - lerp(this.prevLit, v.lit, t), sunk = this.sink * off;
    pos.addScaled(up, -sunk);
    const height = lerp(this.prevHeight, v.height, t) - sunk;
    if (this.material === HULL_MATERIAL) this.hull.material = hullAt(v.lit === 0 || v.lit === 1 ? v.lit : this.lamps);
    this.inSight = v.present && distance < VISIBLE_DISTANCE;
    this.shaded = v.present && distance < SHADOW_DISTANCE && v.status !== 'falling' && !v.aloft && height > -1;
    this.reveal(true);
    if (!v.present) return;

    this.basisMatrix.makeBasis(
      this.axisX.set(-left.x, -left.y, -left.z), this.axisY.set(up.x, up.y, up.z),
      this.axisZ.set(-forward.x, -forward.y, -forward.z));
    this.group.quaternion.setFromRotationMatrix(this.basisMatrix);
    this.group.position.set(pos.x, pos.y, pos.z);
    const wreck = v.status === 'spinningOut' ? 0.35 : 0;
    this.body.rotation.x = lerp(this.prevNose, this.nose, t);
    this.body.rotation.y = lerp(this.prevSpin, this.spin, t);
    this.body.rotation.z = lerp(this.prevRoll, this.roll, t) + this.recoil + Math.sin(this.spin * 1.7) * wreck;
    this.spinAngle = lerp(this.prevSpin, this.spin, t);
    this.body.updateWorldMatrix(true, false);
    this.highlight.visible = v.attack !== 'none' || this.charge > 0.03;
    this.highlightMaterial.opacity = 0.42;
    // En el giro el brillo late entre amarillo y rojo; en el golpe es rojo fijo; al recargar, rosa.
    if (v.attack === 'spin') this.highlightMaterial.color.setRGB(1, 0.75 * Math.abs(Math.cos(this.spin)), 0.05);
    else if (v.attack === 'side') this.highlightMaterial.color.set(PALETTE.arrow);
    else {
      this.highlightMaterial.color.set(PALETTE.pit);
      this.highlightMaterial.opacity = this.charge * (0.24 + 0.14 * Math.sin(performance.now() / 70));
    }

    this.aura.show(this.tone, distance < AURA_DISTANCE ? this.surge * (0.58 + 0.16 * Math.sin(performance.now() / 23)) : 0, performance.now() / 1000);

    this.shell.draw(distance < AURA_DISTANCE, performance.now() / 1000);

    // Sombra pegada al asfalto: da la altura de un vistazo.
    const n = v.surface.basis.up;
    const h = Math.max(0, height);
    this.shadow.position.set(pos.x - n.x * (h - 1), pos.y - n.y * (h - 1), pos.z - n.z * (h - 1));
    this.axisY.set(forward.x, forward.y, forward.z)
      .addScaledVector(this.axisZ.set(n.x, n.y, n.z), -forward.dot(n)).normalize();
    this.axisX.crossVectors(this.axisY, this.axisZ);
    this.shadow.quaternion.setFromRotationMatrix(this.basisMatrix.makeBasis(this.axisX, this.axisY, this.axisZ));
    this.shadow.scale.setScalar(this.size / (1 + h * 0.008));
  }
}
