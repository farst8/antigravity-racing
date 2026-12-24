import { clamp } from '../math/vec3';
import { STEPS_PER_SECOND } from '../physics/constants';
import type { Link } from './link';
import { RACE_PACKET } from './link';
import { MOST_AHEAD, SUM_EVERY } from './netRace';
import type { NetRace } from './netRace';

const STEP_MS = 1000 / STEPS_PER_SECOND;
/** Clase, número de carrera, pasos que se han recibido del otro, primer paso que va, cuántos, lo que se le saca, y el último resumen: paso y número. */
const HEADER = 1 + 1 + 4 + 4 + 1 + 2 + 4 + 4;
/** Órdenes que caben en un paquete: las que el otro aún no ha dicho que tiene. */
const MOST_ORDERS = 120;
/** Sin noticias, a partir de aquí se dice que se le está esperando, y a partir de aquí se sigue sin él. */
const QUIET_MS = 900;
const LOST_MS = 6000;
/** Quien va por delante del otro afloja: por cada paso de ventaja, este tanto por uno, y nunca más de lo que no se nota. */
const EASE = 0.012;
const MOST_EASE = 0.06;
/** Pasos de ventaja que no importan. */
const SLACK = 0.5;
/** Las ventajas se mandan con décimas. */
const TENTHS = 10;

/** Cómo va la conversación con otro jugador. */
interface Peer {
  /** Su número en la carrera. */
  readonly player: number;
  readonly link: Link;
  /** Pasos míos que ya tiene. */
  has: number;
  /** Cuándo llegó lo último, y por qué paso iba entonces. */
  heardAt: number;
  reached: number;
  /** Pasos que le saco, según se ve desde aquí y según lo ve él. */
  lead: number;
  theirLead: number;
}

/** Lo que pasa con los demás y hay que contar en la pantalla. */
export interface WireNews {
  /** Un jugador se ha ido, y desde ahora lleva su nave el piloto automático. @param player el que tiene en la carrera */
  readonly left: (player: number) => void;
  /** Las dos carreras han dejado de ser la misma. */
  readonly split: () => void;
  /** Ha llegado algo: aunque la ventana esté tapada y no haya fotogramas, el tiempo pasa. */
  readonly heard?: () => void;
}

/** Lleva y trae las órdenes de una carrera entre los equipos, y procura que todos vayan por el mismo paso. */
export class Wire {
  private readonly peers: readonly Peer[];
  private split = false;
  /** Últimos resúmenes que han mandado los demás. */
  private readonly claims = new Map<number, number>();

  /** @param round número de esta carrera, para no hacer caso a paquetes rezagados de la anterior */
  constructor(private readonly net: NetRace, private readonly round: number, links: ReadonlyArray<{ readonly player: number; readonly link: Link }>, private readonly news: WireNews, private readonly now: () => number = () => performance.now()) {
    this.peers = links.map(({ player, link }) => ({ player, link, has: 0, heardAt: now(), reached: 0, lead: 0, theirLead: 0 }));
    for (const peer of this.peers) {
      peer.link.onPacket = (packet) => {
        this.take(peer, packet);
        news.heard?.();
      };
    }
  }

  /** Vuelta a empezar a contar el silencio: hasta ahora se estaba cargando la pista. */
  begin(): void { for (const peer of this.peers) peer.heardAt = this.now(); }

  /** A qué ritmo hay que correr para que los demás no se queden atrás: 1, o algo menos. */
  get tempo(): number {
    const lead = this.present.reduce((most, peer) => Math.max(most, (peer.lead - peer.theirLead) / 2), 0);
    return 1 - clamp((lead - SLACK) * EASE, 0, MOST_EASE);
  }

  /** Jugador del que hace rato que no se sabe nada, o -1. */
  get awaited(): number { return this.present.find(({ heardAt }) => this.now() - heardAt > QUIET_MS)?.player ?? -1; }

  /** Lo que tarda en llegar algo al jugador que más lejos está, en ms. */
  get delay(): number { return this.present.reduce((most, { link }) => Math.max(most, link.delay / 2), 0); }

  private get present(): readonly Peer[] { return this.peers.filter(({ player }) => !this.net.hasLeft(player)); }

  /** Después de cada paso, se haya podido dar o no: manda lo propio y mira si falta alguien. */
  flush(): void {
    const { net } = this, now = this.now();
    for (const peer of this.present) {
      if (now - peer.heardAt > LOST_MS) this.lose(peer.player);
      else this.post(peer);
    }
    if (net.guessed < MOST_AHEAD) return;
    // Parado esperando: la ventaja que se lleva es de verdad, aunque el paso no avance.
    for (const peer of this.present) peer.lead = Math.max(peer.lead, SLACK * 2);
  }

  /** Ese jugador ya no está. */
  lose(player: number): void {
    if (this.net.hasLeft(player)) return;
    this.net.part(player);
    this.news.left(player);
  }

  /** Deja de escuchar: la carrera se ha acabado aquí. */
  hangUp(): void { for (const { link } of this.peers) link.onPacket = () => undefined; }

  private post({ player, link, has, lead }: Peer): void {
    const { net, round } = this, orders = net.since(has).slice(0, MOST_ORDERS), packet = new DataView(new ArrayBuffer(HEADER + orders.length * 4)), step = net.settledSteps - (net.settledSteps % SUM_EVERY);
    packet.setUint8(0, RACE_PACKET);
    packet.setUint8(1, round & 255);
    packet.setUint32(2, net.heard(player), true);
    packet.setUint32(6, has, true);
    packet.setUint8(10, orders.length);
    packet.setInt16(11, Math.round(clamp(lead, -300, 300) * TENTHS), true);
    packet.setUint32(13, step, true);
    packet.setUint32(17, net.sumAt(step) ?? 0, true);
    orders.forEach((order, i) => packet.setUint32(HEADER + i * 4, order, true));
    link.sendPacket(packet.buffer);
  }

  private take(peer: Peer, packet: DataView): void {
    const { net, round } = this;
    if (packet.byteLength < HEADER || packet.getUint8(1) !== (round & 255)) return;
    const has = packet.getUint32(2, true), first = packet.getUint32(6, true), count = packet.getUint8(10);
    if (packet.byteLength !== HEADER + count * 4 || has > net.steps) return;
    const orders = Array.from({ length: count }, (_, i) => packet.getUint32(HEADER + i * 4, true));
    peer.heardAt = this.now();
    peer.has = Math.max(peer.has, has);
    net.hear(peer.player, first, orders);
    if (first + count >= peer.reached) {
      peer.reached = first + count;
      peer.theirLead = packet.getInt16(11, true) / TENTHS;
      // Por dónde irá ahora: por donde iba, más lo que ha tardado en llegar.
      const lead = net.steps - (peer.reached + peer.link.delay / 2 / STEP_MS);
      peer.lead += (lead - peer.lead) * 0.08;
    }
    const step = packet.getUint32(13, true);
    if (step > 0) this.claims.set(step, packet.getUint32(17, true));
    this.compare();
  }

  private compare(): void {
    for (const [step, claim] of this.claims) {
      const own = this.net.sumAt(step);
      if (own === undefined) continue;
      this.claims.delete(step);
      if (own === claim || this.split) continue;
      this.split = true;
      this.news.split();
    }
  }
}
