import type { Vehicle } from '../physics/vehicle';
import type { Hitch } from '../game/frameLog';
import type { Ghost } from '../game/ghost';
import { createGhostPose } from '../game/ghost';
import type { Mode } from '../game/modes';
import { formatGap, formatMark, formatTime } from '../game/records';
import type { RaceView } from '../race/race';
import type { Racer } from '../race/racer';
import type { Track } from '../track/track';
import './hud.css';
import type { Tone } from './lettering';
import { lettering, starIcon } from './lettering';
import { Minimap } from './minimap';
import { shipIcons } from './shipIcon';
import type { Sign, SignName, Signs } from './signs';
import { ordinal } from './signs';

const TEMPLATE = `
  <div class="danger" data-id="danger"></div>
  <div class="race" data-id="race">
    <div class="place">
      <div class="position"><b data-id="position"></b><span data-id="total"></span></div>
      <div class="lap">Lap <b data-id="lap"></b></div>
      <div class="targets">Next targets</div>
      <ol class="near" data-id="near"></ol>
    </div>
    <div class="times">
      <div><span>Time</span><b data-id="time"></b></div>
      <div class="lapTime"><span>Lap</span><b data-id="lapTime"></b></div>
      <div><span>Best</span><b data-id="best"></b></div>
      <div class="ghost" data-id="ghostRow" hidden><span>Ghost</span><b data-id="ghost"></b></div>
    </div>
    <div class="kills"><span>KOs</span><div class="stars" data-id="stars"></div><div class="spares" data-id="spares" hidden></div></div>
    <div class="map" data-id="map"></div>
    <div class="threats" data-id="threats"></div>
    <div class="drive">
      <div class="grip" data-id="grip"></div>
      <div class="speed"><b data-id="speed"></b><span>km/h</span></div>
      <div class="energy"><i data-id="energy"></i></div>
      <div class="boost" data-id="boost"></div>
      <div class="turbo"><i data-id="turbo"></i></div>
    </div>
  </div>
  <div class="warning" data-id="warning"></div>
  <div class="banner" data-id="banner"></div>
  <div class="count" data-id="count"></div>
  <div class="ending" data-id="ending"></div>
  <div class="watching" data-id="watching"></div>`;

const TEXTS = ['position', 'total', 'lap', 'time', 'lapTime', 'best', 'ghost', 'grip', 'speed', 'boost', 'watching'] as const;
type Field = (typeof TEXTS)[number];

const NEAR_ROWS = 4;
/** La unidad de la pista son unos 10 cm (constants.ts). */
const UNITS_PER_METRE = 10;
/** A quien va hasta esta distancia por detrás se le da por alcanzable: en Death Race sale con los metros en negativo, no a una vuelta. */
const BESIDE = 1000;
const NEAR_REFRESH = 12;
const MAP_REFRESH = 3;
/** Las centésimas del fantasma no se leen si cambian en cada fotograma. */
const GHOST_REFRESH = 8;
/** Rivales por detrás que se avisan en el borde inferior, y desde qué distancia. */
const THREATS = 3;
const THREAT_DISTANCE = 700;
/** Duración de un rótulo en pantalla, en ms. */
const BANNER_MS = 2100;
const COUNT_MS = 950;
const WRONG_WAY = 'Wrong way!';
/** Altura de los rótulos montados con piezas. El de la vuelta sale en plena carrera, y es el más pequeño. */
export const LAP_TALL = 8.5;
export const TIME_TALL = 13;
/** Fotogramas seguidos en sentido contrario antes de avisar: un trompo no cuenta. */
const WRONG_WAY_FRAMES = 24;
/** Rótulos que conviene dibujar al cargar. */
export const KNOWN_NOTICES: ReadonlyArray<readonly [string, Tone]> = [
  ['Go!', 'fire'], ['Boost power!', 'steel'], ['Final lap!', 'fire'], ['Lap record!', 'gold'], ['Finish!', 'gold'], ['First place!', 'gold'],
  ['New record!', 'gold'], ['Destroyed', 'fire'], ['Game over', 'fire'], [WRONG_WAY, 'fire'],
];

/** Un rótulo: su texto y acabado, y la imagen del jugador que lo sustituye si existe. */
export interface Notice {
  readonly text: string;
  readonly tone: Tone;
  readonly sign?: SignName;
  /** Si se puede montar con las piezas del jugador (signs.ts, write), así de alto: en centésimas del ancho de la ventana. */
  readonly tall?: number;
  /** Línea pequeña debajo. */
  readonly detail?: string;
}

const GO: Notice = { text: 'Go!', tone: 'fire', sign: 'go' };

const GROUND_NAMES = { ice: 'Ice', mud: 'Mud' } as const;

/** Un mismo rótulo puede estar puesto a la vez en las dos mitades de la pantalla: la segunda lleva una copia. */
function spare(art: HTMLCanvasElement): HTMLCanvasElement {
  if (!art.isConnected) return art;
  const copy = document.createElement('canvas');
  copy.width = art.width;
  copy.height = art.height;
  copy.getContext('2d')?.drawImage(art, 0, 0);
  return copy;
}

/** Información de carrera de un jugador, sobre su parte de la imagen. Solo toca el DOM cuando algo cambia. */
export class Hud {
  private readonly root = document.createElement('div');
  private readonly fields = {} as Record<Field, HTMLElement>;
  private readonly shown = new Map<Field, string>();
  private readonly turbo: HTMLElement;
  private readonly energy: HTMLElement;
  private readonly danger: HTMLElement;
  private readonly race: HTMLElement;
  private readonly stars: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly counter: HTMLElement;
  private readonly ending: HTMLElement;
  private readonly warning: HTMLElement;
  /** Rótulo que espera a que se vaya el que está puesto. */
  private waiting: Notice | null = null;
  private wrongFrames = 0;
  private readonly near: ReadonlyArray<{ readonly row: HTMLElement; readonly cells: readonly HTMLElement[] }>;
  private readonly threats: readonly HTMLElement[];
  private readonly map: Minimap;
  private readonly ghostRow: HTMLElement;
  /** Fantasma contra el que se corre, y por dónde va. */
  private ghost: Ghost | null = null;
  private readonly ghostPose = createGhostPose();
  private kills = -1;
  private readonly spareRow: HTMLElement;
  /** En el campeonato, naves de repuesto que se enseñan y rival más cercano en puntos; -1, ninguno. */
  private spares = -1;
  private nemesis = -1;
  private tick = 0;
  private readonly trackLength: number;

  /** @param id puesto del jugador en la lista de la carrera */
  constructor(container: HTMLElement, track: Track, private readonly id: number, private readonly signs: Signs) {
    this.trackLength = track.length;
    this.root.className = 'hud seat';
    this.root.innerHTML = TEMPLATE;
    container.appendChild(this.root);
    const find = (id: string): HTMLElement => {
      const el = this.root.querySelector<HTMLElement>(`[data-id="${id}"]`);
      if (!el) throw new Error(`Missing HUD element ${id}`);
      return el;
    };
    for (const id of TEXTS) this.fields[id] = find(id);
    this.turbo = find('turbo');
    this.energy = find('energy');
    this.danger = find('danger');
    this.race = find('race');
    this.stars = find('stars');
    this.spareRow = find('spares');
    this.banner = find('banner');
    this.counter = find('count');
    this.ending = find('ending');
    this.warning = find('warning');
    this.ghostRow = find('ghostRow');
    this.near = Array.from({ length: NEAR_ROWS }, () => {
      const row = document.createElement('li'), cells = [0, 1, 2].map(() => document.createElement('span'));
      row.append(...cells);
      find('near').append(row);
      return { row, cells };
    });
    this.threats = Array.from({ length: THREATS }, () => {
      const mark = document.createElement('i');
      find('threats').append(mark);
      return mark;
    });
    this.map = new Minimap(track, id);
    find('map').append(this.map.canvas);
    this.showKills(0);
  }

  /** Se cambia de pista: estos marcadores ya no sirven. */
  dispose(): void { this.root.remove(); }

  /** Parte de la pantalla que ocupa, o ninguna si no juega. */
  set side(side: 'whole' | 'left' | 'right' | 'top' | 'bottom' | null) {
    this.root.hidden = side === null;
    this.root.dataset.side = side ?? '';
  }

  /** Tirones que se marcan en el minimapa. */
  set hitches(hitches: readonly Hitch[]) { this.map.hitches = hitches; }

  /** Debajo del rótulo final, a quién sigue la cámara de quien ya no corre. */
  set watching(text: string) { this.text('watching', text); }

  /** En la pantalla de elegir nave y en la clasificación los datos de carrera estorban. */
  setRacing(visible: boolean): void { this.race.hidden = !visible; }

  /** A solas no hay puestos, derribos ni nadie a quien vigilar; en Death Race no hay puestos ni vueltas, sino los que quedan. */
  setMode(mode: Mode): void {
    this.root.classList.toggle('solo', mode === 'trial');
    this.root.classList.toggle('hunt', mode === 'death');
    this.map.hunt = mode === 'death';
  }

  /** Datos del campeonato, o nada fuera de él. */
  setCup(cup: { readonly spares: number; readonly nemesis: number } | null): void {
    const { spares, nemesis } = cup ?? { spares: -1, nemesis: -1 };
    this.nemesis = this.map.nemesis = nemesis;
    if (spares === this.spares) return;
    this.spares = spares;
    this.spareRow.hidden = spares < 0;
    this.spareRow.innerHTML = shipIcons(Math.max(0, spares));
    this.spareRow.setAttribute('aria-label', `${spares} spare ships`);
  }

  /** Corre contra un fantasma, o contra nadie. */
  setGhost(ghost: Ghost | null): void {
    this.ghost = ghost;
    this.ghostRow.hidden = ghost === null;
  }

  /** Rótulo grande de los momentos importantes. @param queued espera su turno en vez de quitar el que haya */
  proclaim(notice: Notice, queued = false): void {
    if (queued && this.banner.firstChild) this.waiting = notice;
    else this.slam(this.banner, notice, BANNER_MS);
  }

  /** La salida. Los números de la cuenta atrás los lleva la pantalla voladora (rendering/startScreen.ts). */
  shoutGo(): void { this.slam(this.counter, GO, COUNT_MS); }

  clear(): void {
    this.wrongFrames = 0;
    this.waiting = null;
    this.watching = '';
    for (const place of [this.banner, this.counter, this.ending, this.warning]) place.replaceChildren();
    this.showKills(0);
  }

  /** @param pulse intensidad del borde rojo de energía baja, de 0 a 1 */
  update(race: RaceView, best: number, pulse: number): void {
    const you = race.racers[this.id], v = you.vehicle, { standings } = race;
    this.tick++;
    this.danger.style.opacity = pulse < 0.02 ? '0' : pulse.toFixed(2);
    this.warn(race.started && v.status === 'racing' && you.finishSteps === 0 && v.wrongWay);
    if (this.race.hidden) return;
    this.text('position', String(race.hunt ? race.left : you.position));
    this.text('total', race.hunt ? 'left' : `/${race.racers.length}`);
    this.text('lap', race.endless ? String(you.lap) : `${Math.min(you.lap, standings.laps)}/${standings.laps}`);
    this.text('time', formatTime(you.finishSteps || race.clock));
    this.text('lapTime', formatTime(race.clock - you.lapSteps.reduce((sum, n) => sum + n, 0)));
    this.text('best', formatMark(best));
    this.showKills(you.kos);
    this.updateDrive(v);
    this.updateThreats(race);
    if (this.tick % NEAR_REFRESH === 0) {
      if (race.hunt) this.updateTargets(race, you);
      else this.updateNear(race, you);
    }
    if (this.tick % GHOST_REFRESH === 0) this.updateGhost(race, you);
    if (this.tick % MAP_REFRESH === 0) {
      const { ghost } = this, visible = ghost !== null && race.started && race.clock <= ghost.steps;
      this.map.draw(standings.order, race.players, visible ? ghost.at(race.clock, this.ghostPose).pos : null);
    }
  }

  /** Cuánto se le saca al fantasma en el punto de la pista en el que está el jugador. */
  private updateGhost(race: RaceView, you: Racer): void {
    const { ghost } = this;
    if (!ghost) return;
    const gap = race.clock - ghost.timeAt(you.distance);
    this.text('ghost', formatGap(gap));
    this.ghostRow.dataset.state = Math.abs(gap) < 1 ? 'level' : gap < 0 ? 'ahead' : 'behind';
  }

  /** Rótulo del final, que se queda. Sin él, se quita el que haya. */
  showEnding(notice: Notice | null): void {
    this.waiting = null;
    this.banner.replaceChildren();
    this.warning.replaceChildren();
    if (notice) this.slam(this.ending, notice, 0);
    else this.ending.replaceChildren();
  }

  /** Puesto en la meta. */
  showPlace(position: number): void {
    if (position === 1) this.showEnding({ text: 'First place!', tone: 'gold', sign: 'first-place' });
    else {
      this.showEnding(null);
      this.slam(this.ending, { text: ordinal(position), tone: position <= 3 ? 'gold' : 'steel' }, 0, this.signs.figure(position));
    }
  }

  private warn(wrongWay: boolean): void {
    this.wrongFrames = wrongWay ? this.wrongFrames + 1 : 0;
    if (this.wrongFrames === WRONG_WAY_FRAMES) this.slam(this.warning, { text: WRONG_WAY, tone: 'fire', sign: 'wrong-way' }, 0);
    else if (!wrongWay && this.warning.firstChild) this.warning.replaceChildren();
  }

  /**
   * Un rótulo entra de golpe: cae desde muy grande, destella al clavarse y tiembla.
   * @param duration en ms; con 0 se queda hasta que se quite
   * @param figure número ya compuesto con las cifras del jugador, que sustituye al texto
   */
  private slam(place: HTMLElement, { text, tone, sign: name, tall, detail }: Notice, duration: number, figure: HTMLCanvasElement | null = null): void {
    const box = document.createElement('div'), sign: Sign | null = name ? this.signs.get(name) : tall ? this.signs.write(text, tall) : null;
    const art = spare(sign?.art ?? figure ?? lettering(text, tone));
    box.className = sign ? 'metal sign' : text.length > 4 ? 'metal' : 'metal short';
    if (sign) {
      box.style.setProperty('--wide', String(sign.spec.width));
      box.style.setProperty('--tall', String(sign.spec.tall));
    }
    art.setAttribute('aria-label', text);
    // Una copia encima, que se apaga enseguida: es el fogonazo del golpe.
    const flash = document.createElement('i');
    box.append(art, flash);
    if (detail) box.append(Object.assign(document.createElement('span'), { textContent: detail }));
    place.replaceChildren(box);
    const hold = duration || 1200, at = (ms: number): number => Math.min(1, ms / hold);
    const frames: Keyframe[] = [
      { offset: 0, opacity: 0, transform: 'scale(2.7) rotate(-5deg)', easing: 'cubic-bezier(.6, 0, 1, .7)' },
      { offset: at(130), opacity: 1, transform: 'scale(.95) rotate(.6deg)' },
      { offset: at(175), opacity: 1, transform: 'scale(1.04) translate(6px, -4px)' },
      { offset: at(220), opacity: 1, transform: 'scale(.99) translate(-4px, 3px)' },
      { offset: at(280), opacity: 1, transform: 'scale(1)' },
    ];
    if (duration) {
      frames.push({ offset: 0.84, opacity: 1, transform: 'scale(1.035)', easing: 'cubic-bezier(.5, 0, 1, .6)' }, { offset: 1, opacity: 0, transform: 'scale(1.5) translateY(-6%)' });
    }
    const motion = box.animate(frames, { duration: hold, fill: 'forwards' });
    if (duration) {
      motion.addEventListener('finish', () => {
        // Si otro rótulo lo ha quitado antes de tiempo, el que espera sale cuando acabe ese otro.
        if (!box.isConnected) return;
        box.remove();
        if (place !== this.banner || !this.waiting) return;
        const next = this.waiting;
        this.waiting = null;
        this.proclaim(next);
      });
    }
    flash.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }], { duration: 430, fill: 'forwards' });
  }

  /** Una estrella por nave destruida; sin ninguna, el hueco de la primera. */
  private showKills(kills: number): void {
    if (kills === this.kills) return;
    const added = kills > this.kills && this.kills >= 0 ? kills - this.kills : 0;
    this.kills = kills;
    this.stars.dataset.empty = String(kills === 0);
    this.stars.innerHTML = starIcon().repeat(Math.max(1, kills));
    this.stars.setAttribute('aria-label', `${kills} ships destroyed`);
    [...this.stars.children].slice(kills - added).forEach((star) => {
      if (kills > 0) star.animate(
        [{ opacity: 0, transform: 'scale(5) rotate(-200deg)' }, { opacity: 1, transform: 'scale(.8) rotate(8deg)', offset: 0.6 }, { transform: 'scale(1.25)', offset: 0.78 }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 620, easing: 'ease-in', fill: 'backwards' });
    });
  }

  private updateDrive(v: Vehicle): void {
    this.text('speed', String(Math.round(v.kmh)));
    // Encendido, su color dice de dónde sale: del panel o de la energía propia.
    if (this.text('boost', v.boostKind ? (v.boostKind === 'pad' ? 'Turbo' : 'Boost') : !v.boostUnlocked ? 'Boost on lap 2' : '')) this.fields.boost.dataset.kind = v.boostKind ?? '';
    const state = v.status !== 'racing' ? '' : v.airborne ? 'Airborne' : v.ground ? GROUND_NAMES[v.ground] : v.gripping ? 'Grip' : 'Slide';
    if (this.text('grip', state)) this.fields.grip.dataset.state = state;
    this.turbo.style.transform = `scaleX(${(v.slideTurbo / v.stats.slideTurboMax).toFixed(3)})`;
    const level = v.energy / v.stats.maxEnergy;
    this.energy.style.transform = `scaleX(${level.toFixed(3)})`;
    this.energy.dataset.level = v.recharging ? 'recharging' : level < 0.32 ? 'low' : 'normal';
  }

  /** El líder, los dos de delante del jugador y el que le sigue, con la diferencia en segundos. */
  private updateNear(race: RaceView, you: Racer): void {
    const { standings: { order } } = race;
    const mine = you.position - 1;
    const first = Math.max(1, Math.min(mine - 1, order.length - NEAR_ROWS + 1));
    this.near.forEach(({ row, cells }, i) => {
      const r = order[i === 0 ? 0 : first + i - 1];
      row.hidden = !r;
      if (!r) return;
      row.className = r === you ? 'you' : r.retiredAt > 0 ? 'out' : r.id === this.nemesis ? 'nemesis' : '';
      const seconds = (r.distance - you.distance) / Math.max(12, you.vehicle.speed) / 60;
      const tenths = Math.abs(seconds).toFixed(1), sign = tenths === '0.0' ? '' : seconds > 0 ? '−' : '+';
      const gap = r === you ? '' : r.retiredAt > 0 ? 'Out' : Math.abs(r.distance - you.distance) > this.trackLength ? '1 lap' : sign + tenths;
      [String(r.position), r === you ? 'You' : race.nameOf(r.id), gap].forEach((text, k) => {
        if (cells[k].textContent !== text) cells[k].textContent = text;
      });
    });
  }

  /** En Death Race, los que tiene por delante, del más cercano al más lejano, y a cuántos metros. */
  private updateTargets(race: RaceView, you: Racer): void {
    const ahead = race.racers.filter(({ id, vehicle }) => id >= race.players && vehicle.status === 'racing')
      .map(({ id, vehicle }) => ({ id, away: (vehicle.s - you.vehicle.s + this.trackLength + BESIDE) % this.trackLength - BESIDE }))
      .sort((a, b) => a.away - b.away);
    this.near.forEach(({ row, cells }, i) => {
      const target = ahead[i];
      row.hidden = !target;
      if (!target) return;
      row.className = '';
      ['', race.nameOf(target.id), `${Math.round(target.away / UNITS_PER_METRE)} m`].forEach((text, k) => {
        if (cells[k].textContent !== text) cells[k].textContent = text;
      });
    });
  }

  /** Marcas en el borde inferior: dónde viene quien aprieta por detrás. */
  private updateThreats(race: RaceView): void {
    const player = race.ships[this.id];
    let used = 0;
    for (const { vehicle: v, id } of race.racers) {
      if (id === this.id || used >= THREATS || !v.present || !player.present) continue;
      const gap = -race.gap(player, v);
      if (gap < 60 || gap > THREAT_DISTANCE) continue;
      const mark = this.threats[used++], aside = (player.surface.lateral - v.surface.lateral) / player.surface.halfWidth;
      mark.style.opacity = (0.25 + 0.75 * (1 - gap / THREAT_DISTANCE)).toFixed(2);
      mark.style.transform = `translateX(${(Math.max(-1, Math.min(1, aside)) * 30).toFixed(1)}cqw)`;
    }
    for (let i = used; i < THREATS; i++) this.threats[i].style.opacity = '0';
  }

  private text(id: Field, value: string): boolean {
    if (this.shown.get(id) === value) return false;
    this.shown.set(id, value);
    this.fields[id].textContent = value;
    return true;
  }
}
