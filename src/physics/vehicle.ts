import * as exact from '../math/exact';
import { Basis, Vec3, clamp, lerp } from '../math/vec3';
import type { GroundKind, Track } from '../track/track';
import { createFrame, createSurfacePoint, isClosedSection, isDive, isSteep } from '../track/track';
import type { DriveInput } from '../input/driveInput';
import { neutralInput } from '../input/driveInput';
import * as C from './constants';
import type { MachineStats } from './machine';
import { thrustAt, thrustEase } from './machine';
import type { Rules } from './rules';
import { OWN_RULES } from './rules';

/**
 * racing: en carrera · spinningOut: sin energía, en trompo antes de explotar ·
 * destroyed: explotó · falling: cae al vacío · lost: desapareció en la caída.
 */
/** pad: panel de la pista · energy: boost manual, pagado con energía. */
export type BoostKind = 'pad' | 'energy';
export type VehicleStatus = 'racing' | 'spinningOut' | 'destroyed' | 'falling' | 'lost';
export type AttackKind = 'none' | 'side' | 'spin';

/** Estado y simulación de una nave. Un `step` equivale a 1/60 s. */
export class Vehicle {
  readonly pos = new Vec3();
  readonly vel = new Vec3();
  readonly basis = new Basis();
  readonly gravityUp = new Vec3(0, 1, 0);
  /** Superficie de pista bajo la nave. */
  readonly surface = createSurfacePoint();

  speed = 0;
  /** Velocidad en ejes de la nave. */
  localForward = 0;
  localLateral = 0;
  thrust = 0;
  boostTimer = 0;
  /** Impulso de panel: igual que un boost C, pero sin gastar energía. */
  padTimer = 0;
  energy: number;
  recharging = false;
  /** Sobre la zona de energía, aunque la barra ya esté llena. */
  onPit = false;
  /** Pasos que dura el trompo antes de explotar. */
  spinOutSteps: number;
  /** Velocidad que llevaba al desaparecer: la heredan sus restos. */
  readonly finalVel = new Vec3();
  gripping = true;
  airborne = false;
  /** Hielo o barro bajo la nave. */
  ground: GroundKind | null = null;
  slideTurbo = 0;
  /** Velocidad lateral del último choque con el muro en este paso (0 si no hubo). */
  wallHit = 0;
  /** Ha pisado una mina en este paso. */
  mineHit = false;
  /** -1 muro derecho, +1 muro izquierdo. */
  wallSide = 0;
  strafeDir = 0;
  /** Giro aplicado en este paso, de -1 a 1 respecto al máximo. */
  turnLoad = 0;
  status: VehicleStatus = 'racing';
  /** El boost manual se abre en la segunda vuelta (racer.c, RACER_STATE_CAN_BOOST). */
  boostUnlocked = false;
  attack: AttackKind = 'none';
  /** 1 izquierda, -1 derecha. */
  attackDir = 1;
  /** Vuelta visual durante el giro o el trompo, en radianes. */
  spinAngle = 0;
  /** Multiplicador del motor. El jugador siempre va a 1; la IA lo usa para dosificar su ritmo (cpu.c, unk_1E8). */
  power = 1;
  /** Tras cruzar la meta la nave ya no sufre daños. */
  safe = false;
  /** Pasos sin agarre tras recibir un golpe. */
  slipTimer = 0;
  /** Motor en marcha. Aparcada en la parrilla está apagada hasta que quien la lleva pide gas (racer.c, RACER_STATE_FLAGS_8000). */
  awake = true;
  /** Lo que ha subido desde que se encendió: 0 posada y a oscuras, 1 a su altura y con todas las luces. */
  lit = 1;
  /** En el aire por una banda de salto: puede pasar sobre los muros y caer en otro tramo. */
  leaping = false;

  private readonly acc = new Vec3();
  private readonly tiltUp = new Vec3(0, 1, 0);
  /** Lo que queda del empujón de la banda (racer.c, jumpBoost). */
  private lift = 0;
  /** Lo mismo, pero sin banda: vuela tan alto que la pista ya no la sujeta. Solo con reglas de vuelo libre. */
  private roaming = false;
  /** Le ha dado otra nave o una mina, y aún no ha pasado un paso (racer.c, RACER_STATE_RECEIVED_DAMAGE). */
  private jolted = false;
  /** Con las ruedas en un panel de la pista. */
  private onPad = false;
  /** Por el aire tras una mina: hasta volver al asfalto no pisa otra. */
  private kicked = false;
  private gripTimer = 0;
  /** Empuje lateral del paso anterior. */
  private strafePush = 0;
  private slideSteps = 0;
  private attackSteps = 0;
  private spinRate = 0;
  private sinceLeft = C.DOUBLE_TAP_STEPS;
  private sinceRight = C.DOUBLE_TAP_STEPS;
  private statusSteps = 0;
  /** Fuera del borde en un tramo sin muros: no hay suelo debajo. */
  private overVoid = false;
  /** Ha volado de verdad y aún no ha vuelto a tocar el asfalto: mientras tanto, el borde perdona. */
  private flown = false;
  /** Indica si un punto cae dentro de un edificio: contra ellos se estrella quien vuela o cae fuera de la pista. */
  obstructed: ((pos: Vec3) => boolean) | null = null;
  private readonly coasting = neutralInput();

  constructor(private readonly track: Track, public stats: MachineStats, private readonly rules: Rules = OWN_RULES) {
    this.energy = stats.maxEnergy;
    this.spinOutSteps = rules.spinOut;
    this.reset(0);
  }

  /** Altura a la que la sostiene la suspensión. */
  private get hover(): number { return C.HOVER_HEIGHT - C.PARKED_DROP * (1 - this.lit); }

  get kmh(): number { return this.speed * C.KMH_PER_UNIT; }
  get s(): number { return this.surface.s; }
  get height(): number { return this.surface.height; }
  /** En pleno salto y sin pista debajo. */
  get aloft(): boolean { return (this.leaping || this.roaming) && this.overVoid; }
  /** Una banda de salto la está empujando hacia arriba. */
  get launching(): boolean { return this.lift > 0; }
  get boosting(): boolean { return this.boostTimer > 0 || this.padTimer > 0; }
  /** De dónde sale el empuje extra; si coinciden los dos, manda el último en encenderse. */
  get boostKind(): BoostKind | null { return !this.boosting ? null : this.padTimer >= this.boostTimer ? 'pad' : 'energy'; }

  /** Bajo techo: dentro de un túnel. */
  get covered(): boolean { return this.track.isCovered(this.surface.s); }

  get wrongWay(): boolean { return this.basis.forward.dot(this.surface.basis.forward) < -0.3; }

  /** Todavía ocupa sitio en la pista. */
  get present(): boolean { return this.status !== 'destroyed' && this.status !== 'lost'; }

  reset(s: number, lateral = 0): void {
    const { surface } = this;
    const start = this.track.sample(s, createFrame());
    this.pos.copy(start.pos).addScaled(start.basis.up, C.HOVER_HEIGHT).addScaled(start.basis.left, lateral);
    this.track.locate(this.pos, s, surface);
    this.basis.copy(surface.basis);
    this.gravityUp.copy(surface.basis.up);
    this.tiltUp.copy(surface.basis.up);
    this.vel.set(0, 0, 0);
    this.speed = this.localForward = this.localLateral = this.thrust = 0;
    this.boostTimer = this.padTimer = this.slideTurbo = this.gripTimer = this.slideSteps = this.strafePush = 0;
    this.wallHit = this.wallSide = this.strafeDir = 0;
    this.gripping = true;
    this.airborne = this.recharging = this.onPit = false;
    this.energy = this.stats.maxEnergy;
    this.status = 'racing';
    this.attack = 'none';
    this.spinAngle = this.slipTimer = this.attackSteps = this.statusSteps = 0;
    this.sinceLeft = this.sinceRight = C.DOUBLE_TAP_STEPS;
    this.boostUnlocked = this.overVoid = this.flown = this.safe = this.leaping = this.roaming = false;
    this.ground = null;
    this.mineHit = this.kicked = this.jolted = this.onPad = false;
    this.lift = 0;
    this.power = this.lit = 1;
    this.awake = true;
  }

  /** La deja posada y apagada donde está. */
  park(): void {
    this.awake = false;
    this.lit = 0;
    this.perch();
  }

  /** Enciende el motor: a partir de aquí se eleva sola. */
  rouse(): void { this.awake = true; }

  /** Un paso en la parrilla, antes de la salida: no se mueve del sitio, solo sube si está encendida. */
  idle(): void {
    if (this.lit === 1) return;
    this.rise();
    this.perch();
  }

  private rise(): void {
    if (!this.awake || this.lit === 1) return;
    this.lit += (1 - this.lit) * C.WAKE_RATE;
    if (this.lit > 0.998) this.lit = 1;
  }

  /** La pone a la altura en la que se quedaría flotando: donde la suspensión iguala a la gravedad. */
  private perch(): void {
    const { surface, pos } = this;
    pos.addScaled(surface.basis.up, this.hover - C.GRAVITY / C.HOVER_SPRING - surface.height);
    this.track.locate(pos, surface.s, surface);
  }

  /** Resta energía; al agotarla la nave entra en trompo y ya no se recupera (racer.c, Racer_ReceiveDamage). @param jolt por una mina u otra nave */
  damage(amount: number, jolt = false): void {
    if (jolt) this.jolted = true;
    if (this.status !== 'racing' || this.safe) return;
    this.energy = Math.max(0, this.energy - amount);
    if (this.energy > 0) return;
    this.status = 'spinningOut';
    this.statusSteps = 0;
    this.attack = 'none';
    this.boostTimer = this.padTimer = 0;
  }

  step(command: DriveInput): void {
    this.wallHit = 0;
    this.mineHit = false;
    if (!this.present) return;
    if (command.accelerate) this.rouse();
    this.rise();
    const input = this.status === 'racing' && this.awake ? command : this.coasting;
    if (this.status !== 'racing') this.advanceEnding();
    if (!this.present) return;
    this.acc.set(0, 0, 0);
    this.updateAttack(input);
    this.strafeDir = (input.strafeLeft ? 1 : 0) - (input.strafeRight ? 1 : 0);
    const { rules } = this, strafing = input.strafeLeft || input.strafeRight || (rules.attackSlips && this.attack !== 'none');
    const accelerate = input.accelerate || (rules.padTakesOver && this.onPad && this.status === 'racing');

    const directionChange = this.steer(input, strafing);
    this.applyDrag(input.brake);
    if (input.boostPressed && this.boostUnlocked && !this.boosting && this.energy > rules.reserve) this.boostTimer = C.BOOST_STEPS;
    this.applySuspension();
    this.applyLift();
    const strafeForce = this.applyStrafe();
    this.applyGrip(input, accelerate, strafing);
    this.applyThrust(accelerate, directionChange, strafeForce);
    this.applySlope();
    this.integrate();
    this.collideWithTrack(input.pitch);
    if ((this.aloft || this.status === 'falling') && this.obstructed?.(this.pos)) this.crash();
    this.applyZones();

    // Alineación progresiva con la superficie (racer.c, 0.19 · tiltUp).
    this.basis.up.addScaled(this.tiltUp, C.ALIGN_RATE);
    this.basis.orthonormalizeAroundUp();
    this.localForward = this.vel.dot(this.basis.forward);
    this.localLateral = this.vel.dot(this.basis.left);
  }

  private advanceEnding(): void {
    this.statusSteps++;
    if (this.status === 'spinningOut') {
      this.spinAngle += 0.3;
      // El trompo sigue el trazado: si no, se clavaría en el primer muro y la explosión quedaría fuera de cuadro.
      this.coasting.steer = clamp(this.basis.forward.dot(this.surface.basis.left) * C.WRECK_STEERING, -1, 1);
      if (this.statusSteps >= this.spinOutSteps) this.status = 'destroyed';
    } else if (this.pos.y <= this.track.ground + C.CRASH_HEIGHT || this.statusSteps >= C.FALL_STEPS) {
      this.status = 'lost';
    }
    if (!this.present) this.halt();
  }

  /** La nave deja de existir: quedan su último sitio y la velocidad que llevaba. */
  private halt(): void {
    this.finalVel.copy(this.vel);
    this.vel.set(0, 0, 0);
    this.speed = this.thrust = 0;
  }

  /** Choca de frente contra una fachada: revienta justo delante de ella. */
  private crash(): void {
    this.pos.addScaled(this.vel, -1);
    this.fall();
    this.status = 'lost';
    this.halt();
    this.finalVel.scale(-C.CRASH_REBOUND);
  }

  /**
   * Doble toque de L o R: golpe lateral. Con el otro lado mantenido, o con su botón, giro
   * (racer.c, zButtonTimer / rButtonTimer).
   */
  private updateAttack(input: DriveInput): void {
    this.sinceLeft++;
    this.sinceRight++;
    if (this.attack === 'none') {
      if (input.strafeLeftPressed && this.sinceLeft < C.DOUBLE_TAP_STEPS) this.startAttack(input.strafeRight ? 'spin' : 'side', 1);
      else if (input.strafeRightPressed && this.sinceRight < C.DOUBLE_TAP_STEPS) this.startAttack(input.strafeLeft ? 'spin' : 'side', -1);
      else if (input.spinPressed) this.startAttack('spin', input.steer > 0 ? -1 : 1);
    } else if (this.attack === 'side') {
      if (++this.attackSteps >= C.SIDE_ATTACK_STEPS) {
        this.attack = 'none';
        this.gripTimer = C.GRIP_TAP_STEPS;
      }
    } else {
      const turns = Math.floor(Math.abs(this.spinAngle) / (Math.PI * 2));
      this.spinAngle += this.spinRate * this.attackDir;
      this.spinRate -= C.SPIN_SLOWDOWN;
      const closed = Math.floor(Math.abs(this.spinAngle) / (Math.PI * 2)) > turns;
      if (closed && this.spinRate < C.SPIN_END_RATE) {
        this.attack = 'none';
        this.spinAngle = 0;
      }
    }
    if (input.strafeLeftPressed) this.sinceLeft = 0;
    if (input.strafeRightPressed) this.sinceRight = 0;
  }

  private startAttack(kind: AttackKind, dir: number): void {
    this.attack = kind;
    this.attackDir = dir;
    this.attackSteps = 0;
    this.spinAngle = 0;
    this.spinRate = C.SPIN_RATE;
  }

  /** Gira la nave y devuelve cuánto ha cambiado de dirección. */
  private steer(input: DriveInput, strafing: boolean): number {
    this.turnLoad = 0;
    if (Math.abs(input.steer) <= 0.1) return 0;
    const { turnGrip, turnSlide } = this.stats, { rules } = this;
    let rate = turnSlide;
    if (rules.attackSlips && this.attack !== 'none') {
      rate = lerp(turnGrip, turnSlide, C.ATTACK_TURN_MIX);
    } else if (strafing) {
      // Con L o R a la vez, o ya sin empuje lateral, se gira como derrapando (racer.c, driftAttackForce a 0).
      if (this.strafePush !== 0 && rules.strafeTurn < 1) rate = lerp(turnGrip, turnSlide, rules.strafeTurn);
    } else if (this.gripping) {
      // Soltar el acelerador cierra un poco más el giro (racer.c, factor 0.125).
      rate = input.accelerate ? turnGrip : lerp(turnGrip, turnSlide, 0.125);
    }
    this.turnLoad = (rate * input.steer) / turnSlide;
    const angle = exact.atan(rate * input.steer);
    this.basis.forward.addScaled(this.basis.left, -rate * input.steer);
    this.basis.orthonormalizeAroundUp();
    return 2 * Math.abs(exact.sin(angle / 2));
  }

  private applyDrag(brake: boolean): void {
    const { forward, up, left } = this.basis;
    const k = (brake ? C.DRAG_BRAKE : 1) * (this.ground === 'mud' && !this.boosting ? C.DRAG_MUD : 1);
    const f = this.vel.dot(forward) * C.DRAG_FORWARD * k;
    const u = this.vel.dot(up) * C.DRAG_VERTICAL;
    const l = this.vel.dot(left) * C.DRAG_LATERAL * k;
    this.vel.set(0, 0, 0).addScaled(forward, f).addScaled(up, u).addScaled(left, l);
  }

  private applySuspension(): void {
    this.acc.addScaled(this.gravityUp, this.status === 'falling' ? -this.rules.fallGravity : -C.GRAVITY);
    const { up } = this.surface.basis;
    const gap = this.hover - this.surface.height;
    if (gap > 0 && !this.overVoid) this.acc.addScaled(up, (gap - this.vel.dot(up)) * C.HOVER_SPRING);
  }

  /** Empujón de la banda de salto: perpendicular a la nave, así que con el morro abajo tira hacia delante. */
  private applyLift(): void {
    if (this.lift === 0) return;
    this.acc.addScaled(this.tiltUp, this.lift);
    this.lift *= C.LEAP_DECAY;
    if (this.lift < C.LEAP_END) this.lift = 0;
  }

  /** Empuje lateral de L, R o un ataque. @returns con cuánta fuerza, que es lo que pierde el motor */
  private applyStrafe(): number {
    this.strafePush = this.strafe();
    return this.strafePush;
  }

  private strafe(): number {
    if (this.attack !== 'none') {
      const side = this.attack === 'side';
      const peak = side ? C.SIDE_ATTACK_FORCE : C.SPIN_ATTACK_FORCE;
      const top = side ? C.SIDE_ATTACK_LATERAL : C.SPIN_ATTACK_LATERAL;
      const push = peak * clamp(1 - (this.localLateral * this.attackDir) / top, 0, 1);
      this.addTangentAcceleration(this.basis.left, push * this.attackDir);
      return push;
    }
    if (this.strafeDir === 0) return 0;
    const already = this.localLateral * this.strafeDir, peak = this.ground === 'ice' ? C.STRAFE_FORCE * C.ICE_STRAFE : C.STRAFE_FORCE;
    const force = already < 0 ? peak : Math.max(0, peak * (1 - already / C.STRAFE_MAX_LATERAL));
    this.addTangentAcceleration(this.basis.left, force * this.strafeDir);
    return force;
  }

  /** Rozamiento lateral con tope: alto con agarre, bajo al deslizar (racer.c, unk_1F8 / unk_1FC). */
  private applyGrip(input: DriveInput, accelerate: boolean, strafing: boolean): void {
    const jolted = this.jolted && this.rules.contactSlips;
    this.jolted = false;
    if (this.ground === 'ice') {
      this.gripping = false;
      this.slideSteps = 0;
      return;
    }
    if (input.acceleratePressed) this.gripTimer = C.GRIP_TAP_STEPS;
    const lateral = this.vel.dot(this.basis.left);
    const amount = Math.abs(lateral);
    const { gripLimit, slideLimit } = this.stats;

    if (this.slipTimer > 0) this.slipTimer--;
    if (strafing || jolted || this.airborne || this.slipTimer > 0) {
      this.gripping = false;
    } else if (this.gripTimer > 0 || !accelerate) {
      this.gripping = true;
    } else {
      this.gripping = amount <= (this.gripping ? gripLimit : slideLimit);
    }
    if (this.gripTimer > 0) this.gripTimer--;

    const removed = Math.min(amount, this.gripping ? gripLimit : slideLimit);
    this.vel.addScaled(this.basis.left, -Math.sign(lateral) * removed);

    // Carga del turbo por derrape.
    if (Math.abs(this.localLateral) > C.SLIDE_CHARGE_LATERAL && !this.airborne) {
      this.slideSteps++;
      const charge = this.slideSteps / C.SLIDE_CHARGE_STEPS;
      if (charge >= 1) this.slideTurbo = this.stats.slideTurboMax;
      else if (this.slideTurbo < charge) this.slideTurbo = this.stats.slideTurboMax * charge;
    } else {
      this.slideSteps = 0;
    }
  }

  private applyThrust(accelerate: boolean, directionChange: number, strafeForce: number): void {
    const st = this.stats;
    let low = st.thrustLow;
    let factor = 1;
    if (this.slideTurbo > 0) {
      low = st.thrustLowSlide;
      factor = 1 + (st.slideTurboFactor - 1) * this.slideTurbo;
      this.slideTurbo = Math.max(0, this.slideTurbo - st.slideTurboDecay);
    }
    if (this.boostTimer > 0) {
      factor = Math.max(factor, st.boostFactor);
      this.boostTimer--;
      // Cada paso de boost gasta el 0,15 % de la energía (racer.c, sInitialBoostTimer).
      this.energy -= st.maxEnergy * C.BOOST_ENERGY_COST;
      if (this.energy <= this.rules.reserve) {
        this.energy = this.rules.reserve;
        this.boostTimer = 0;
      }
    }
    if (this.padTimer > 0) {
      factor = Math.max(factor, st.slideTurboFactor);
      this.padTimer--;
    }
    if (!accelerate || this.speed >= this.rules.thrustCeiling) {
      this.thrust = 0;
      return;
    }

    factor *= this.power;
    low *= factor;
    const high = st.thrustHigh * factor;
    // Atravesada sobre el hielo, la nave no recupera el empuje de quien va despacio (racer.c: usa la velocidad total).
    const v = this.ground === 'ice' ? this.speed : Math.max(0, this.localForward);
    const target = thrustAt(st, v, low, high) - (directionChange * C.TURN_THRUST_LOSS + strafeForce * C.STRAFE_THRUST_LOSS);

    if (target <= 0) this.thrust = 0;
    else if (target <= this.thrust) this.thrust = target;
    else this.thrust += (target - this.thrust) * thrustEase(st, v);
    this.addTangentAcceleration(this.basis.forward, this.thrust);
  }

  /**
   * En las pistas que lo piden, la cuesta frena al subir y empuja al bajar. Es propio: en el original la gravedad apunta siempre
   * al asfalto (racer.c, unk_17C) y las pendientes solo cuentan en el aire.
   */
  private applySlope(): void {
    const pull = this.track.pull * this.rules.slope, { forward } = this.surface.basis;
    if (pull > 0 && !this.airborne && this.status !== 'falling') this.acc.addScaled(forward, -pull * forward.y);
  }

  /** Acelera en `dir` sin componente contra la gravedad. */
  private addTangentAcceleration(dir: Vec3, amount: number): void {
    this.acc.addScaled(dir, amount).addScaled(this.gravityUp, -amount * dir.dot(this.gravityUp));
  }

  private integrate(): void {
    this.vel.addScaled(this.acc, 1);
    if (this.status === 'falling') {
      this.vel.x *= this.rules.fallDrag;
      this.vel.z *= this.rules.fallDrag;
    }
    this.speed = this.vel.length();
    if (this.speed > C.MAX_SPEED) {
      this.vel.scale(C.MAX_SPEED / this.speed);
      this.speed = C.MAX_SPEED;
    }
    this.pos.addScaled(this.vel, 1);
  }

  private collideWithTrack(pitch: number): void {
    const { surface, rules } = this;
    // En un salto, en cuanto se supera la altura de los muros, vale cualquier tramo que quede debajo.
    if ((this.leaping || this.roaming) && this.status !== 'falling' && (this.overVoid || surface.height > C.LEAP_CLEARANCE)) {
      const { s } = surface;
      if (!this.track.locateBelow(this.pos, surface, rules.landingDepth, C.AIR_BLEND_HEIGHT, C.LANDING_MARGIN, rules.openMargin)) {
        // Sobre un hueco se sabe por dónde iría la pista: se sigue avanzando por ella.
        if (this.track.zones.gaps.length > 0) this.track.locate(this.pos, s, surface);
        this.soar(pitch);
        return;
      }
    } else {
      this.track.locate(this.pos, surface.s, surface);
      if (this.status !== 'falling' && this.track.isGap(surface.s)) {
        // Se acaba el asfalto: hasta donde vuelva a empezar, volando (racer.c, func_80090490).
        this.leaping = true;
        this.soar(pitch);
        return;
      }
    }
    const { up } = surface.basis, bare = this.track.isOpen(surface.s);
    const beyondEdge = !isClosedSection(surface.bend) && Math.abs(surface.lateral) > surface.halfWidth;
    // Por encima de un muro bajo ya no hay quien sujete a la nave: puede volver a la pista, o caer en otro tramo (racer.c, func_8008E54C).
    const free = rules.freeFlight && this.status === 'racing' && this.isFree(bare);
    const over = beyondEdge && this.status === 'racing' && !isSteep(up) && surface.height > this.track.wallTop(surface.s), open = over || bare || (free && beyondEdge);
    if (over) this.leaping = true;
    if (free) this.roaming = true;
    if (surface.height > C.AIR_BLEND_HEIGHT) this.flown = true;
    // Volviendo de un vuelo, el borde recoge a quien cae rozándolo; quien se sale rodando, cae como siempre.
    const caught = this.flown && beyondEdge && this.status !== 'falling' && Math.abs(surface.lateral) < surface.halfWidth + (bare ? rules.openMargin : C.LANDING_MARGIN)
      && surface.height < C.AIR_BLEND_HEIGHT && surface.height > -rules.landingDepth;
    this.overVoid = this.status === 'falling' || (open && beyondEdge && !caught);
    // En una pared o en un techo, quien se sale no se hunde bajo la pista: cae a lo largo de ella o se separa. Se da por perdido al alejarse de lado.
    const held = !rules.freeFlight, steep = held && isSteep(up) && Math.abs(surface.bend) < C.TUBE_GRAVITY_BEND;
    const strayed = steep && Math.abs(surface.lateral) > surface.halfWidth + C.STEEP_STRAY;
    // Volando libre, quien se sale por un lado puede caer aún en cualquier tramo que quede debajo.
    if (this.overVoid && !held) this.roaming = this.status === 'racing';
    if (this.overVoid && (surface.height < -rules.fallDepth || strayed)) this.fall();
    // Fuera de un cilindro la pista atrae hasta cierta altura; más allá se cae, salvo que la pista quede debajo.
    // Lo mismo en una carretera puesta de canto o boca abajo: quien se separa demasiado ya no vuelve.
    // Quien sale volando por lo alto de una bajada a plomo no está perdido: la pista sigue debajo, y vuela como sobre cualquier otra.
    const soaring = steep && surface.height > C.STEEP_HOLD && isDive(surface.basis);
    const loose = steep ? surface.height > C.STEEP_HOLD && !soaring : surface.bend < -C.TUBE_GRAVITY_BEND && surface.height > C.CYLINDER_HOLD;
    if (loose && held && (steep || up.y < 0)) this.fall();
    if (this.overVoid) {
      // Sin suelo: la gravedad tira hacia abajo y el morro cae con la trayectoria.
      this.airborne = true;
      this.gravityUp.set(0, 1, 0);
      this.tiltUp.copy(this.basis.up);
      return;
    }

    if (surface.height < 0) {
      this.pos.addScaled(up, -surface.height);
      surface.height = 0;
      const into = this.vel.dot(up);
      if (into < 0) this.vel.addScaled(up, -into);
    }

    this.airborne = surface.height > C.AIRBORNE_HEIGHT;
    if (this.airborne && (loose || Math.abs(surface.bend) < C.TUBE_GRAVITY_BEND)) {
      this.pitchInFlight(pitch);
      // En vuelo la gravedad vuelve a la vertical del mundo; con la pista de canto sigue tirando hacia ella.
      if (steep && !soaring) this.gravityUp.copy(up);
      else this.levelGravity();
      if (surface.height < C.AIR_BLEND_HEIGHT) {
        const t = (surface.height - C.AIRBORNE_HEIGHT) / (C.AIR_BLEND_HEIGHT - C.AIRBORNE_HEIGHT);
        this.gravityUp.lerpVectors(up, this.gravityUp, t);
        // Recién despegada, el morro responde más, no menos (racer.c, func_8008E54C entre 15 y 30).
        this.tiltUp.addScaled(this.tiltUp, t).addScaled(up, -t).normalize();
      }
    } else {
      // Sobre la pista, dentro de los tubos y alrededor de los cilindros la gravedad apunta siempre a la superficie.
      this.gravityUp.copy(up);
      this.tiltUp.copy(up);
      // Por fuera de un cilindro o de un lomo, quien se despega puede bajar el morro, respecto a la superficie, para volver antes (propio).
      if (this.airborne && surface.bend < 0 && pitch < 0) this.tiltUp.addScaled(this.basis.forward, -C.RIDGE_PITCH * pitch).normalize();
      if (this.lift === 0) this.leaping = this.roaming = false;
    }

    if (beyondEdge) this.hitWall(Math.sign(surface.lateral), surface.halfWidth);
    if (caught) this.scrapeEdge(Math.sign(surface.lateral));
    if (!this.airborne) this.flown = false;
  }

  /** Aterrizaje rozando el borde: se nota y cuesta un poco, pero la nave se queda en la pista. */
  private scrapeEdge(side: number): void {
    this.wallHit = Math.max(this.wallHit, C.LANDING_BUMP);
    this.wallSide = side;
    this.damage(C.LANDING_DAMAGE);
  }

  /** En pleno salto sin pista debajo: se pilota igual que sobre ella, y se cae cuando ya no queda asfalto al que llegar. */
  private soar(pitch: number): void {
    this.overVoid = this.airborne = this.flown = true;
    this.pitchInFlight(pitch);
    this.levelGravity();
    this.surface.height = this.pos.y - Math.min(this.track.lowestAround(this.pos, C.LEAP_REACH), this.track.farSide(this.surface.s));
    if (this.surface.height < -this.rules.fallDepth) this.fall();
  }

  /** Vuela tan alto que la pista ya no la sujeta (racer.c, func_8008E54C: 40 sobre los muros y 30 donde no los hay; func_8008F550: 200 sobre un cilindro). */
  private isFree(bare: boolean): boolean {
    const { bend, height, s } = this.surface;
    if (bend < -C.TUBE_GRAVITY_BEND) return height > C.CYLINDER_HOLD;
    return bend < C.TUBE_GRAVITY_BEND && height > (bare ? C.AIR_BLEND_HEIGHT : Math.min(C.WALL_TOP, this.track.wallTop(s)));
  }

  /** La palanca inclina el morro en el aire (racer.c, func_8008E54C). */
  private pitchInFlight(pitch: number): void {
    this.tiltUp.copy(this.basis.up)
      .addScaled(this.basis.forward, -C.AIR_PITCH * pitch * this.gravityUp.dot(this.tiltUp))
      .normalize();
  }

  private levelGravity(): void {
    this.gravityUp.x *= 1 - C.AIR_GRAVITY_LERP;
    this.gravityUp.y += (1 - this.gravityUp.y) * C.AIR_GRAVITY_LERP;
    this.gravityUp.z *= 1 - C.AIR_GRAVITY_LERP;
  }

  private fall(): void {
    this.overVoid = true;
    if (this.status === 'falling') return;
    this.status = 'falling';
    this.statusSteps = 0;
    this.attack = 'none';
    this.boostTimer = this.padTimer = this.lift = 0;
    this.leaping = this.roaming = false;
  }

  private hitWall(side: number, half: number): void {
    const { surface } = this;
    const { left } = surface.basis;
    this.pos.addScaled(left, side * half - surface.lateral);
    surface.lateral = side * half;
    const lateral = this.vel.dot(left);
    if (lateral * side <= 0) return;
    this.vel.addScaled(left, -C.WALL_BOUNCE * lateral).scale(C.WALL_FRICTION);
    this.speed = this.vel.length();
    this.wallHit = Math.abs(lateral);
    this.wallSide = side;
    this.damage(this.wallHit * C.WALL_DAMAGE);
  }

  /** Una banda de salto la lanza hacia arriba: más, cuanto más rápido llega (racer.c, jumpBoost). */
  leapOff(): void {
    this.leaping = true;
    this.lift = this.speed * C.LEAP_PER_SPEED + C.LEAP_BASE;
  }

  private applyZones(): void {
    this.recharging = this.onPit = this.onPad = false;
    this.ground = this.airborne || this.overVoid ? null : this.track.groundAt(this.surface.s, this.surface.lateral);
    if (this.status !== 'racing' || this.overVoid) return;
    const { s, lateral, height } = this.surface;
    const { boostPads, pits, leaps, mines } = this.track.zones;
    // La banda es estrecha: a más de una nave por paso se cruzaría sin tocarla, y se cuenta también lo recorrido.
    if (!this.leaping && height < C.LEAP_PAD_HEIGHT && leaps.some((l) => this.track.wrap(s - l.start) < l.length + this.speed && Math.abs(lateral - l.lateral) < l.halfWidth)) this.leapOff();
    if (!this.airborne) this.kicked = false;
    // Como con la banda, se cuenta lo recorrido en el paso.
    if (!this.kicked && height < C.MINE_REACH && mines.some((m) => this.track.wrap(s - m.s + C.MINE_REACH) < 2 * C.MINE_REACH + this.speed && Math.abs(lateral - m.lateral) < C.MINE_REACH)) {
      this.kicked = this.mineHit = true;
      this.vel.addScaled(this.tiltUp, C.MINE_KICK);
      this.damage(C.MINE_DAMAGE, true);
    }
    this.onPit = height < C.AIR_BLEND_HEIGHT && this.track.isInside(pits, s, lateral);
    this.recharging = this.onPit && this.energy < this.stats.maxEnergy;
    if (this.recharging) {
      this.energy = Math.min(this.stats.maxEnergy, this.energy + this.stats.maxEnergy * C.PIT_RECHARGE);
    }
    this.onPad = !this.airborne && this.track.isInside(boostPads, s, lateral);
    if (!this.onPad) return;
    this.padTimer = C.BOOST_STEPS;
    // racer.c, RACER_STATE_DASH_PAD_BOOST: hay un solo contador, así que el del panel sustituye al que se estaba pagando.
    if (this.rules.padTakesOver) this.boostTimer = 0;
  }

  /** Dirección de giro visual: -1 izquierda, 1 derecha. */
  leanTarget(steer: number): number {
    return clamp(steer * 0.6 - this.strafeDir * 0.55 - this.localLateral * 0.02, -1.1, 1.1);
  }
}
