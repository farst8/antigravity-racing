import type { Message } from './link';
import { Line, RACE_PACKET } from './link';

/**
 * El puente: un programa pequeño (carpeta bridge/) que pasa los mensajes de un jugador al otro cuando sus redes no se dejan llamar directamente. Aquí va
 * su dirección, wss://…; vacía, el juego se las arregla solo con conexiones directas.
 */
export const BRIDGE: string = 'wss://antigravity-bridge.farst8.workers.dev';

/** Cada cuánto se da señales de vida, para que no se dé por libre el asiento, y cuántas pueden quedar sin contestar antes de llamar otra vez. */
const ALIVE_MS = 4000;
const MOST_UNANSWERED = 3;
/** Si se corta mientras se espera al otro, se vuelve a llamar, cada vez con más calma. */
const REDIAL_MS = 1000;
const LONGEST_REDIAL_MS = 15_000;
/** Con qué cuelga el puente a quien llega a una sala llena. */
const TAKEN = 4001;
/**
 * Lo que puede haber esperando a salir antes de callarse. Por el puente todo llega y en orden, así que un paquete de carrera viejo retrasaría a los
 * nuevos; y cada uno lleva todo lo que el otro aún no ha dicho que tiene.
 */
const MOST_WAITING = 1024;

/** Lo que se dicen los dos equipos hasta tener un enlace. */
export type Letter = { readonly invite: string } | { readonly reply: string } | { readonly direct: true } | { readonly through: true };

/** Un enlace que pasa por el puente. */
class BridgeLink extends Line {
  readonly bridged = true;
  private skip = false;

  constructor(private readonly socket: WebSocket, private readonly farewell: () => void) {
    super();
    socket.onmessage = ({ data }) => {
      if (typeof data !== 'string') this.hearPacket(data);
      else if (data === '!1') this.fall();
      else if (!data.startsWith('!')) this.hearText(data);
    };
    socket.onclose = () => this.fall();
    this.begin();
  }

  send(message: Message): void { if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message)); }

  /** De los de la carrera sale uno de cada dos: lo que falta en uno va en el siguiente, y el plan gratuito del puente dura el doble. */
  sendPacket(packet: ArrayBuffer): void {
    const { socket } = this;
    if (socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > MOST_WAITING) return;
    if (new Uint8Array(packet)[0] === RACE_PACKET && (this.skip = !this.skip)) return;
    socket.send(packet);
  }

  protected hangUp(): void { this.farewell(); }
}

export interface BridgeNews {
  /** El otro ha llegado a la sala, o se ha ido. */
  readonly partner: (here: boolean) => void;
  readonly letter: (letter: Letter) => void;
  /** Ya hay otras dos personas con ese código. */
  readonly full: () => void;
}

/** La sala del puente: sirve para encontrarse y, si hace falta, para correr. */
export class Bridge {
  /** El otro está también en el puente. */
  partnered = false;
  private socket: WebSocket | null = null;
  private left = false;
  /** Ya ha tenido su asiento: si lo encuentra ocupado al volver, es por su propia llamada anterior, que aún no se ha dado por muerta. */
  private seated = false;
  private unanswered = 0;
  private redials = 0;
  private timer = 0;
  private alive = 0;

  constructor(private readonly address: string, private readonly news: BridgeNews) { this.dial(); }

  get open(): boolean { return this.socket?.readyState === WebSocket.OPEN; }

  private dial(): void {
    let socket: WebSocket;
    try { socket = new WebSocket(this.address); } catch (error) {
      console.error('The address of the bridge is wrong:', error);
      return;
    }
    socket.binaryType = 'arraybuffer';
    socket.onmessage = ({ data }) => {
      this.unanswered = 0;
      if (typeof data === 'string') this.take(data);
    };
    socket.onclose = ({ code }) => {
      if (code === TAKEN && !this.seated) this.news.full();
      else this.redial();
    };
    window.clearInterval(this.alive);
    this.unanswered = 0;
    this.alive = window.setInterval(() => {
      if (!this.open) return;
      // Si se cambia de red, la llamada se queda abierta pero muerta, y el navegador tarda minutos en darse cuenta.
      if (this.unanswered++ < MOST_UNANSWERED) socket.send('!ping');
      else {
        socket.onclose = socket.onmessage = null;
        socket.close();
        this.redial();
      }
    }, ALIVE_MS);
    this.socket = socket;
  }

  private redial(): void {
    window.clearInterval(this.alive);
    this.meet(false);
    if (!this.left) this.timer = window.setTimeout(() => this.dial(), Math.min(LONGEST_REDIAL_MS, REDIAL_MS * 2 ** this.redials++));
  }

  private take(data: string): void {
    if (data.startsWith('!')) {
      if (!/^!\d$/.test(data)) return;
      this.seated = true;
      this.redials = 0;
      this.meet(data !== '!1');
      return;
    }
    let letter: unknown = null;
    try { letter = JSON.parse(data); } catch { return; }
    if (typeof letter === 'object' && letter !== null) this.news.letter(letter as Letter);
  }

  private meet(here: boolean): void {
    if (here === this.partnered) return;
    this.partnered = here;
    this.news.partner(here);
  }

  send(letter: Letter): void { if (this.open) this.socket?.send(JSON.stringify(letter)); }

  /** De la espera a la sala: desde ahora, todo lo que llegue es del enlace. */
  link(): Line | null {
    const { socket } = this;
    if (!socket || !this.open) return null;
    // De si sigue viva se encarga ya el enlace, que mide a cada momento lo que tardan los mensajes; esto solo guarda el asiento.
    window.clearInterval(this.alive);
    this.alive = window.setInterval(() => { if (this.open) socket.send('!ping'); }, ALIVE_MS);
    return new BridgeLink(socket, () => this.leave());
  }

  leave(): void {
    this.left = true;
    window.clearInterval(this.alive);
    window.clearTimeout(this.timer);
    this.socket?.close();
  }
}

/** Dónde está una sala en el puente. */
export const seatAt = (bridge: string, code: string, host: boolean): string => `${bridge.replace(/\/+$/, '')}/room/${code}?seat=${host ? 'host' : 'guest'}`;
