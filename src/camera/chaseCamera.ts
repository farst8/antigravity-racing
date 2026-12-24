import { Vec3, clamp, lerp } from '../math/vec3';
import { KMH_PER_UNIT } from '../physics/constants';
import type { Vehicle } from '../physics/vehicle';

interface ViewPreset { readonly name: string; readonly fov: number; readonly distance: number; readonly pitch: number; readonly cockpit?: true }

const DEG = Math.PI / 180;

/**
 * Vistas y apertura por velocidad: camera.c (tablas de vista y Camera_UpdateRace). La normal es la del original; las
 * otras separan más las distancias, y la cabina es propia: mientras dura, la de persecución sigue calculándose detrás.
 */
const VIEWS: readonly ViewPreset[] = [
  { name: 'Normal', fov: 75, distance: 120, pitch: 35 },
  { name: 'Medium', fov: 75, distance: 94, pitch: 27 },
  { name: 'Close', fov: 75, distance: 76, pitch: 22 },
  { name: 'Far', fov: 78, distance: 205, pitch: 38 },
  { name: 'Cockpit', fov: 75, distance: 120, pitch: 35, cockpit: true },
];
export const VIEW_NAMES: readonly string[] = VIEWS.map((view) => view.name);
const FOV_MAX = 120;
const FOV_START_KMH = 550;
const FOV_END_KMH = 1000;
/**
 * Ajuste propio: al cerrarse el FOV en parado la nave llenaba la pantalla. Se parte de un FOV
 * mayor y la cámara retrocede lo justo para que la nave mida lo mismo hasta que empieza a abrirse. Desde ahí encoge
 * como en el original: a 850 km/h mide unas 0,6 veces lo que parada, y a 1300 unas 0,4.
 */
const FOV_MIN = 85;
const FRAMING_FOV = 88;
const framing = (fov: number): number =>
  Math.max(1, Math.tan((FRAMING_FOV * DEG) / 2) / Math.tan((fov * DEG) / 2));
/** El original deja de abrir a 1000 km/h; aquí sigue un poco más, porque en 16:9 los lados aún tienen sitio. */
const FOV_OVERDRIVE = 7;
const FOV_LIMIT_KMH = 1500;
/** Golpe de apertura mientras empuja un panel o el boost, y rapidez con la que entra. */
const BOOST_FOV = 6;
/**
 * Ajuste propio pedido tras probar la Fase 3: además de abrirse el FOV, la cámara retrocede con la
 * velocidad y da un tirón extra con el boost.
 */
const PULL_START_KMH = 250;
const PULL_END_KMH = 1100;
const SPEED_PULL = 0.34;
const BOOST_PULL = 0.24;
/** El tirón del boost entra de golpe; lo demás se aleja despacio y vuelve aún más despacio, para que no parezca un zoom. */
const PULL_LERP = 0.07;
const BOOST_LERP = 0.16;
/**
 * Al retroceder, la cámara subía, y desde más arriba el suelo parece ir más despacio: se perdía lo que ganaba la
 * nave. Ahora baja hacia el asfalto según se corre, y lo que se ve pasar crece bastante más deprisa que el velocímetro.
 */
const DIVE_START_KMH = 350;
const DIVE_END_KMH = 1400;
const DIVE = 0.6;
const DIVE_CURVE = 0.8;
const PITCH_MIN = 14;
/** Vibración de la nave a partir de esta velocidad, en unidades al llegar al final de la inmersión. */
const RUSH_START_KMH = 900;
const RUSH = 0.55;
const TREMOR_DECAY = 0.84;
/** Avance de la vibración en cada paso, en radianes: unos 11 ciclos por segundo. */
const TREMOR_RATE = 1.15;
/** Cabina: sitio de los ojos respecto a la nave, apertura parado y a fondo, y cuánto se inclina al girar. */
const EYE_HEIGHT = 9;
const EYE_FORWARD = 6;
const COCKPIT_FOV = 92;
const COCKPIT_FOV_FAST = 106;
const COCKPIT_LEAN = 0.2;
/** Con qué rapidez sigue la vista a la nave: suaviza los baches sin que se note retraso al girar. */
const GAZE_LERP = 0.4;
const COCKPIT_TREMOR = 0.22;
const SETTINGS_LERP = 0.2;
const UP_LERP = 0.2;

/** Lo que la cámara necesita de unos restos. */
export interface WreckView { readonly pos: Vec3; readonly up: Vec3; readonly forward: Vec3; readonly lateral: number }
/** Plano de los restos: distancia, altura, giro lento alrededor y rapidez con que se coloca. */
const WRECK_DISTANCE = 112;
const WRECK_HEIGHT = 42;
const WRECK_TURN = 0.006;
const WRECK_ORBIT = 1.1;
const WRECK_LERP = 0.085;
const WRECK_FOV = 70;

/** Estado de cámara listo para dibujar; se interpola entre dos pasos. */
export interface CameraPose { readonly eye: Vec3; readonly target: Vec3; readonly up: Vec3; fov: number; /** Desde dentro de la nave del jugador. */ readonly cockpit: boolean }
export const createPose = (cockpit = false): CameraPose => ({ eye: new Vec3(), target: new Vec3(), up: new Vec3(0, 1, 0), fov: FOV_MIN, cockpit });

/** Inercia que conserva la cámara en cada paso de una caída. */
const FALL_DRIFT = 0.975;
/** Caída desde una pared o el techo: por debajo de esta vertical la cámara se endereza y baja detrás de la nave. */
const PLUNGE_UP = 0.6;
const PLUNGE_ROLL = 0.045;
/** Lo que se deja alejar a la nave antes de ir tras ella, y qué parte de lo que falta se recorre por paso. */
const PLUNGE_LEASH = 260;
const PLUNGE_LERP = 0.16;

/**
 * Cámara de persecución con inercia: un ancla se deja arrastrar a distancia fija
 * tras la nave, así que en las curvas la nave se ve de lado antes de alinearse. También lleva la vista de cabina.
 */
export class ChaseCamera {
  private readonly drift = new Vec3();
  private readonly chase = createPose();
  private readonly inside = createPose(true);
  /** Dentro de la cabina solo se está compitiendo: el final se ve siempre desde fuera. */
  private seated = false;
  private readonly gaze = new Vec3();
  private readonly crown = new Vec3(0, 1, 0);
  /** Vista elegida, por su posición en VIEW_NAMES. */
  view = 0;
  private distance = VIEWS[0].distance;
  private pitch = VIEWS[0].pitch;
  /** Apertura que toca por velocidad, sin el golpe del boost. */
  private lens = FOV_MIN;
  private pull = 0;
  private dive = 0;
  /** Tirón del boost, de 0 a 1. */
  private kick = 0;
  private orbit = 0;
  private tremor = 0;
  private tremorPhase = 0;
  private readonly up = new Vec3(0, 1, 0);
  private readonly back = new Vec3();
  private plunging = false;
  private readonly anchor = new Vec3();
  private readonly delta = new Vec3();

  get pose(): CameraPose { return this.seated ? this.inside : this.chase; }

  /** Sacudida al chocar, golpear o encender el boost; en unidades de la pista. */
  shake(amount: number): void { this.tremor = Math.max(this.tremor, amount); }

  reset(v: Vehicle): void {
    const preset = VIEWS[this.view];
    this.distance = preset.distance;
    this.pitch = preset.pitch;
    this.pull = this.dive = this.kick = this.tremor = this.orbit = 0;
    this.chase.fov = this.lens = Math.max(FOV_MIN, preset.fov);
    this.inside.fov = COCKPIT_FOV;
    this.gaze.copy(v.basis.forward);
    this.crown.copy(v.basis.up);
    this.up.copy(v.gravityUp);
    this.anchor.copy(v.pos).addScaled(v.basis.forward, -this.distance);
    this.step(v);
  }

  /** @param wreck restos de la nave, si ha sido destruida: la cámara los acompaña hasta que se paran */
  step(v: Vehicle, wreck: WreckView | null = null): void {
    this.seated = VIEWS[this.view].cockpit === true && v.status === 'racing';
    this.follow(v, wreck);
    if (this.seated) this.sit(v);
  }

  private sit(v: Vehicle): void {
    const { pose: { eye, target, up }, delta } = this, { basis, surface } = v, normal = surface.basis.up;
    // Sobre la pista la vista va paralela al asfalto, como la nave que se dibuja; en vuelo sigue al morro.
    const flight = v.airborne ? clamp((v.height - 18) / 37, 0, 1) : 0;
    delta.copy(basis.forward).addScaled(normal, -basis.forward.dot(normal) * (1 - flight)).normalize();
    this.gaze.lerpVectors(this.gaze, delta, GAZE_LERP).normalize();
    delta.copy(basis.up).addScaled(basis.left, -clamp(v.turnLoad, -1, 1) * COCKPIT_LEAN).normalize();
    this.crown.lerpVectors(this.crown, delta, GAZE_LERP * 0.45).normalize();
    const open = clamp((v.kmh - PULL_START_KMH) / (PULL_END_KMH - PULL_START_KMH), 0, 1);
    this.inside.fov = lerp(this.inside.fov, lerp(COCKPIT_FOV, COCKPIT_FOV_FAST, open) + (v.boosting ? 6 : 0), PULL_LERP);
    eye.copy(v.pos).addScaled(basis.up, EYE_HEIGHT).addScaled(this.gaze, EYE_FORWARD);
    target.copy(eye).addScaled(this.gaze, 100);
    up.copy(this.crown);
    const tremor = this.tremor * COCKPIT_TREMOR;
    if (tremor < 0.02) return;
    const sway = Math.sin(this.tremorPhase) * tremor, lift = Math.sin(this.tremorPhase * 1.37 + 1) * tremor;
    for (const point of [eye, target]) point.addScaled(basis.left, sway).addScaled(basis.up, lift);
  }

  private follow(v: Vehicle, wreck: WreckView | null): void {
    if (wreck) {
      this.followWreck(v, wreck);
      return;
    }
    // Al caer la cámara acompaña a la nave mientras pierde inercia y la ve hundirse; si explota, se queda quieta.
    if (v.status === 'falling' || !v.present) {
      this.drift.scale(FALL_DRIFT);
      if (v.status === 'falling') this.chase.eye.addScaled(this.drift, 1);
      this.chase.target.lerpVectors(this.chase.target, v.pos, 0.25);
      if (v.status === 'falling' && this.plunging) this.plunge(v);
      this.applyTremor(v);
      return;
    }
    this.plunging = v.surface.basis.up.y < PLUNGE_UP;
    this.drift.copy(v.vel);
    this.drift.y = 0;
    const preset = VIEWS[this.view];
    const kmh = v.speed * KMH_PER_UNIT;
    const open = clamp((kmh - FOV_START_KMH) / (FOV_END_KMH - FOV_START_KMH), 0, 1);
    const over = clamp((kmh - FOV_END_KMH) / (FOV_LIMIT_KMH - FOV_END_KMH), 0, 1);
    this.lens = lerp(this.lens, lerp(Math.max(FOV_MIN, preset.fov), FOV_MAX, open) + FOV_OVERDRIVE * over, SETTINGS_LERP);
    this.kick = lerp(this.kick, v.boosting ? 1 : 0, v.boosting ? BOOST_LERP : PULL_LERP / 2);
    this.chase.fov = this.lens + BOOST_FOV * this.kick;
    this.distance = lerp(this.distance, preset.distance, SETTINGS_LERP);
    this.pitch = lerp(this.pitch, preset.pitch, SETTINGS_LERP);

    // La vertical persigue a la gravedad con paso 0.2·|d|·d (camera.c); el 0.15 es propio y evita que se quede a medias.
    this.delta.subVectors(v.gravityUp, this.up);
    this.up.addScaled(this.delta, UP_LERP * Math.min(1, this.delta.length() + 0.15)).normalize();

    // El ancla acompaña el movimiento vertical y arrastra el resto.
    const climb = v.vel.dot(v.gravityUp);
    this.anchor.addScaled(v.gravityUp, climb);
    this.back.subVectors(this.anchor, v.pos);
    this.back.addScaled(this.up, -this.back.dot(this.up));
    if (this.back.length() < 1) this.back.copy(v.basis.forward).scale(-1);
    this.back.normalize();
    const pace = clamp((kmh - PULL_START_KMH) / (PULL_END_KMH - PULL_START_KMH), 0, 1);
    const pull = SPEED_PULL * pace;
    this.pull = lerp(this.pull, pull, pull > this.pull ? PULL_LERP : PULL_LERP / 2);
    const distance = this.distance * framing(this.lens) * (1 + this.pull + BOOST_PULL * this.kick);
    this.anchor.copy(v.pos).addScaled(this.back, distance);

    const dive = clamp((kmh - DIVE_START_KMH) / (DIVE_END_KMH - DIVE_START_KMH), 0, 1) ** DIVE_CURVE;
    this.dive = lerp(this.dive, dive, PULL_LERP);
    const angle = Math.max(PITCH_MIN, this.pitch * (1 - DIVE * this.dive)) * DEG;
    this.chase.eye.copy(v.pos)
      .addScaled(this.back, distance * Math.cos(angle))
      .addScaled(this.up, distance * Math.sin(angle));
    // Mira un paso por delante para anticipar la trayectoria.
    this.chase.target.copy(v.pos).addScaled(v.vel, 1).addScaled(v.gravityUp, -climb);
    this.chase.up.copy(this.up);
    if (!v.airborne) this.shake(RUSH * clamp((kmh - RUSH_START_KMH) / (DIVE_END_KMH - RUSH_START_KMH), 0, 1));
    this.applyTremor(v);
  }

  /** Quien cae boca abajo tarda en llegar a la calle: la vista gira hasta poner el suelo abajo y la nave no se pierde de vista. */
  private plunge(v: Vehicle): void {
    const { chase: { eye, target, up }, delta, back } = this;
    delta.subVectors(v.pos, eye);
    const gap = delta.length();
    if (gap > PLUNGE_LEASH) eye.addScaled(delta, (1 - PLUNGE_LEASH / gap) * PLUNGE_LERP);
    // Giro sobre el eje de la mirada: interpolar entre dos verticales opuestas pasaría por cero.
    delta.subVectors(target, eye).normalize();
    up.addScaled(delta, -up.dot(delta)).normalize();
    back.crossVectors(delta, up);
    const angle = Math.atan2(back.y, up.y), turn = clamp(angle, -PLUNGE_ROLL, PLUNGE_ROLL);
    up.scale(Math.cos(turn)).addScaled(back, Math.sin(turn)).normalize();
    this.up.copy(up);
  }

  private followWreck(v: Vehicle, { pos, up, forward, lateral }: WreckView): void {
    // Se abre siempre hacia el centro de la pista: por el otro lado se metería en el muro.
    this.orbit = Math.min(WRECK_ORBIT, this.orbit + WRECK_TURN);
    const c = Math.cos(this.orbit), s = Math.sin(this.orbit) * (lateral > 0 ? -1 : 1);
    this.delta.crossVectors(up, forward);
    this.back.copy(pos).addScaled(forward, -WRECK_DISTANCE * c).addScaled(this.delta, WRECK_DISTANCE * s).addScaled(up, WRECK_HEIGHT);
    this.chase.eye.lerpVectors(this.chase.eye, this.back, WRECK_LERP);
    this.chase.target.lerpVectors(this.chase.target, pos, 0.2);
    this.chase.up.lerpVectors(this.chase.up, up, WRECK_LERP).normalize();
    this.chase.fov = lerp(this.chase.fov, WRECK_FOV, 0.03);
    this.applyTremor(v);
  }

  private applyTremor(v: Vehicle): void {
    this.tremor *= TREMOR_DECAY;
    this.tremorPhase += TREMOR_RATE;
    if (this.tremor < 0.05) return;
    // Vibración continua: con saltos al azar parecía que se perdían fotogramas.
    const sway = Math.sin(this.tremorPhase) * this.tremor, lift = Math.sin(this.tremorPhase * 1.37 + 1) * this.tremor;
    for (const point of [this.chase.eye, this.chase.target]) point.addScaled(v.basis.left, sway).addScaled(this.up, lift);
  }
}
