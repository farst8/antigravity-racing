import type { Side } from './invite';
import { packInvite, unpackInvite } from './invite';

/** Servicios públicos y gratuitos que solo dicen a cada equipo con qué dirección se le ve desde fuera (STUN). Por ellos no pasa nada del juego. */
export const STUN = ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'];
/** Lo que se espera a tener todas las direcciones propias. Con las que haya entonces se sigue. */
const GATHER_MS = 2500;
/** Cada cuánto se mide lo que tarda un mensaje en ir y volver. */
const PING_MS = 400;
/** Sin oír nada del otro en este rato, se da por cortado. */
const SILENCE_MS = 20_000;
const PING = 1, PONG = 2;
/**
 * Los routers solo dejan entrar a quien antes se ha llamado desde dentro, y los navegadores se cansan de llamar a los quince segundos. Mientras una
 * respuesta viaja a mano puede pasar mucho más: se vuelve a llamar cada tanto, y así la puerta sigue abierta cuando por fin llega.
 */
const KNOCK_MS = 4000;
/** Lo que se insiste antes de darlo por imposible, si los dos están ya llamando a la vez. */
export const HURRY_MS = 25_000;
/** El primer byte de los paquetes de la carrera: todo lo demás es del propio enlace. */
export const RACE_PACKET = 3;

export type Message = { readonly type: string; readonly [key: string]: unknown };

/** Lo que se necesita de un enlace con otro equipo, para poder probarlo todo sin red. */
export interface Link {
  /** Los mensajes no van directos, sino por el puente (bridge.ts). */
  readonly bridged: boolean;
  /** Ida y vuelta, en ms. */
  readonly delay: number;
  onMessage: (message: Message) => void;
  onPacket: (packet: DataView<ArrayBuffer>) => void;
  onClose: () => void;
  /** Mensajes sueltos: llegan todos y en orden. */
  send(message: Message): void;
  /** Paquetes de la carrera: llegan cuanto antes, o no llegan. */
  sendPacket(packet: ArrayBuffer): void;
  close(): void;
}

/** Lo que tienen en común los enlaces, vayan por donde vayan: medir lo que tardan los mensajes, darse cuenta de que se ha cortado y repartir lo que llega. */
export abstract class Line implements Link {
  abstract readonly bridged: boolean;
  delay = 0;
  onPacket: (packet: DataView<ArrayBuffer>) => void = () => undefined;
  protected closed = false;
  private hear: ((message: Message) => void) | null = null;
  private fallen: (() => void) | null = null;
  /** Mensajes que han llegado antes de que hubiera quien los escuchara. */
  private readonly early: Message[] = [];
  private lost = false;
  private timer = 0;
  private heardAt = 0;

  abstract send(message: Message): void;
  abstract sendPacket(packet: ArrayBuffer): void;
  /** Cuelga de verdad. */
  protected abstract hangUp(): void;

  set onMessage(hear: (message: Message) => void) {
    this.hear = hear;
    for (const message of this.early.splice(0)) hear(message);
  }

  set onClose(fallen: () => void) {
    this.fallen = fallen;
    if (this.lost) queueMicrotask(fallen);
  }

  /** Ya se puede hablar. */
  protected begin(): void {
    this.heardAt = performance.now();
    this.timer = window.setInterval(() => this.beat(), PING_MS);
    this.ping(PING, performance.now());
  }

  /** Ha llegado un mensaje suelto. */
  protected hearText(data: unknown): void {
    let message: unknown = null;
    try { message = JSON.parse(String(data)); } catch { return; }
    if (typeof message !== 'object' || message === null || typeof (message as Message).type !== 'string') return;
    if (this.hear) this.hear(message as Message);
    else this.early.push(message as Message);
  }

  /** Ha llegado un paquete. */
  protected hearPacket(data: unknown): void {
    if (!(data instanceof ArrayBuffer) || data.byteLength === 0) return;
    const packet = new DataView(data), kind = packet.getUint8(0);
    this.heardAt = performance.now();
    if (kind === RACE_PACKET) this.onPacket(packet);
    else if (packet.byteLength !== 9) return;
    else if (kind === PING) this.ping(PONG, packet.getFloat64(1));
    else if (kind === PONG) {
      const took = performance.now() - packet.getFloat64(1);
      if (took >= 0 && took < 10_000) this.delay = this.delay === 0 ? took : this.delay + (took - this.delay) * 0.15;
    }
  }

  private beat(): void {
    const now = performance.now();
    if (now - this.heardAt > SILENCE_MS) this.fall();
    else this.ping(PING, now);
  }

  private ping(kind: number, stamp: number): void {
    const packet = new DataView(new ArrayBuffer(9));
    packet.setUint8(0, kind);
    packet.setFloat64(1, stamp);
    this.sendPacket(packet.buffer);
  }

  close(): void {
    this.closed = true;
    window.clearInterval(this.timer);
    this.hangUp();
  }

  /** Se ha cortado sin que nadie lo pidiera. */
  protected fall(): void {
    if (this.closed) return;
    this.close();
    this.lost = true;
    this.fallen?.();
  }
}

/** Conexión directa entre dos navegadores. Se establece intercambiando dos textos: la invitación de uno y la respuesta del otro. */
export class PeerLink extends Line {
  readonly bridged = false;
  /** Se cumple cuando se puede hablar, y falla si no se consigue. */
  readonly ready: Promise<void>;
  private readonly peer = new RTCPeerConnection({ iceServers: [{ urls: STUN }] });
  private readonly talk = this.peer.createDataChannel('talk', { negotiated: true, id: 1 });
  private readonly race = this.peer.createDataChannel('race', { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 });
  private opened = false;
  private knocking = 0;
  private refuse: (error: Error) => void = () => undefined;

  /** @param address otra dirección de este equipo, en una red privada, por la que también se le puede llamar */
  constructor(private readonly address = '') {
    super();
    const { peer, talk, race } = this;
    race.binaryType = 'arraybuffer';
    this.ready = new Promise((resolve, reject) => {
      this.refuse = reject;
      const check = (): void => {
        if (this.opened || talk.readyState !== 'open' || race.readyState !== 'open') return;
        this.opened = true;
        window.clearInterval(this.knocking);
        this.begin();
        resolve();
      };
      talk.onopen = race.onopen = check;
      peer.onconnectionstatechange = () => {
        // Antes de haber hablado nunca no es definitivo: se sigue llamando.
        if (peer.connectionState === 'failed' && this.opened) this.fall();
      };
    });
    this.ready.catch(() => undefined);
    talk.onclose = () => this.fall();
    talk.onmessage = ({ data }) => this.hearText(data);
    race.onmessage = ({ data }) => this.hearPacket(data);
  }

  /** Quien invita: el texto que hay que hacer llegar al otro. */
  async invite(): Promise<string> {
    await this.peer.setLocalDescription(await this.peer.createOffer());
    return this.describe('offer');
  }

  /** El invitado: con el texto del otro saca el que hay que devolverle. @param patience lo que puede tardar en llegarle, en ms */
  async reply(invite: string, patience = HURRY_MS): Promise<string> {
    await this.peer.setRemoteDescription(unpackInvite(invite));
    await this.peer.setLocalDescription(await this.peer.createAnswer());
    this.knock(patience);
    return this.describe('answer');
  }

  /** Quien invitó, con la respuesta ya en la mano. */
  async accept(answer: string): Promise<void> {
    await this.peer.setRemoteDescription(unpackInvite(answer));
    this.knock(HURRY_MS);
  }

  /** Insiste en llamar a todas las direcciones del otro. Con otro número, el navegador las toma por nuevas. */
  private knock(patience: number): void {
    const { peer } = this, until = performance.now() + patience, doors = (peer.remoteDescription?.sdp ?? '').split('\r\n').filter((line) => line.startsWith('a=candidate:')).map((line) => line.replace(/^a=candidate:\S+/, ''));
    let calls = 0;
    if (this.opened) return;
    this.knocking = window.setInterval(() => {
      if (performance.now() > until) {
        this.refuse(new Error('The two computers cannot reach each other directly'));
        this.fall();
        return;
      }
      calls++;
      doors.forEach((door, i) => { peer.addIceCandidate({ candidate: `candidate:${calls * 100 + i}${door}`, sdpMLineIndex: 0 }).catch(() => undefined); });
    }, KNOCK_MS);
  }

  private async describe(side: Side): Promise<string> {
    const { peer } = this;
    await new Promise<void>((done) => {
      if (peer.iceGatheringState === 'complete') done();
      peer.addEventListener('icegatheringstatechange', () => { if (peer.iceGatheringState === 'complete') done(); });
      setTimeout(done, GATHER_MS);
    });
    return packInvite(side, peer.localDescription?.sdp ?? '', this.address);
  }

  send(message: Message): void { if (this.talk.readyState === 'open') this.talk.send(JSON.stringify(message)); }

  sendPacket(packet: ArrayBuffer): void { if (this.race.readyState === 'open') this.race.send(packet); }

  protected hangUp(): void {
    window.clearInterval(this.knocking);
    this.peer.close();
  }
}
