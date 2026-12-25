// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seatAt } from '../src/net/bridge';
import type { Link } from '../src/net/link';
import { RACE_PACKET } from '../src/net/link';
import type { Trouble } from '../src/net/meeting';
import { DIRECT_MS, meet } from '../src/net/meeting';
import { judge } from '../src/net/outlook';

/** Los repetidores públicos, callados: aquí todo pasa por el puente. */
vi.mock('trystero', () => ({
  getRelaySockets: () => ({}),
  joinRoom: () => ({ makeAction: () => ({ send: () => Promise.resolve(), onMessage: () => undefined }), onError: () => undefined, onPeerJoin: () => undefined, onPeerLeave: () => undefined, leave: () => Promise.resolve() }),
}));

/** El puente de mentira: hace con los asientos y los mensajes lo mismo que bridge/src/bridge.js. */
const seats = new Map<string, Socket>();
const present = (): Socket[] => [...seats.values()];
const count = (): void => { for (const socket of present()) socket.hear(`!${seats.size}`); };

class Socket {
  static readonly OPEN = 1;
  readyState = 0;
  bufferedAmount = 0;
  binaryType = '';
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  readonly sent: unknown[] = [];
  private readonly seat: string;

  constructor(url: string) {
    this.seat = new URL(url).searchParams.get('seat') ?? '';
    setTimeout(() => {
      if (seats.has(this.seat)) {
        this.readyState = 3;
        this.onclose?.({ code: 4001 });
        return;
      }
      this.readyState = Socket.OPEN;
      seats.set(this.seat, this);
      count();
    }, 20);
  }

  hear(data: unknown): void { setTimeout(() => this.onmessage?.({ data }), 5); }

  send(data: unknown): void {
    this.sent.push(data);
    if (data === '!ping') this.hear('!pong');
    else for (const other of present()) if (other !== this) other.hear(data);
  }

  close(code = 1000): void {
    if (this.readyState === 3) return;
    this.readyState = 3;
    if (seats.get(this.seat) === this) seats.delete(this.seat);
    setTimeout(() => this.onclose?.({ code }), 5);
    count();
  }
}

const HEX = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':');
/** Un navegador que nunca consigue llamar al otro directamente. */
class DeafPeer {
  iceGatheringState = 'complete';
  connectionState = 'new';
  localDescription: { sdp: string } | null = null;
  remoteDescription: { sdp: string } | null = null;
  createDataChannel(): object { return { readyState: 'connecting' }; }
  async createOffer(): Promise<object> { return {}; }
  async createAnswer(): Promise<object> { return {}; }
  async setLocalDescription(): Promise<void> { this.localDescription = { sdp: `a=ice-ufrag:abcd\r\na=ice-pwd:abcdefghijklmnopqrstuv\r\na=fingerprint:sha-256 ${HEX}\r\na=candidate:1 1 udp 1 203.0.113.5 4000 typ srflx\r\n` }; }
  async setRemoteDescription(description: { sdp: string }): Promise<void> { this.remoteDescription = description; }
  async addIceCandidate(): Promise<void> { /* No sirve de nada. */ }
  addEventListener(): void { /* Ya las tiene todas. */ }
  close(): void { this.connectionState = 'closed'; }
}

const BRIDGE = 'wss://bridge.example';
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', Socket);
  vi.stubGlobal('RTCPeerConnection', DeafPeer);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  seats.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Los dos quedan con el mismo código, y se espera a que haya enlace. */
async function pair(): Promise<{ readonly links: readonly [Link, Link]; readonly troubles: readonly Trouble[][] }> {
  const troubles: Trouble[][] = [[], []], links: Link[] = [];
  [true, false].forEach((host, i) => { void meet('ABCDEF', host, (what) => troubles[i].push(what), { bridge: BRIDGE }).link.then((link) => { links[i] = link; }); });
  await vi.advanceTimersByTimeAsync(DIRECT_MS + 1000);
  return { links: [links[0], links[1]], troubles };
}

describe('el puente', () => {
  it('cuando la conexión directa no sale, los dos siguen por él', async () => {
    const { links: [host, guest], troubles } = await pair(), heard: unknown[] = [];
    expect([host.bridged, guest.bridged]).toEqual([true, true]);
    expect(troubles).toEqual([['searching'], ['searching']]);
    guest.onMessage = (message) => heard.push(message);
    host.send({ type: 'hello', version: '1' });
    await vi.advanceTimersByTimeAsync(50);
    expect(heard).toEqual([{ type: 'hello', version: '1' }]);
    expect(host.delay).toBeGreaterThan(0);
  });

  it('de los paquetes de la carrera manda la mitad, y ninguno si la salida está atascada', async () => {
    const { links: [host, guest] } = await pair(), take = vi.fn(), packet = (): ArrayBuffer => new Uint8Array([RACE_PACKET, 1]).buffer;
    guest.onPacket = take;
    for (let i = 0; i < 10; i++) host.sendPacket(packet());
    await vi.advanceTimersByTimeAsync(50);
    expect(take).toHaveBeenCalledTimes(5);
    (seats.get('host') as Socket).bufferedAmount = 1e6;
    for (let i = 0; i < 10; i++) host.sendPacket(packet());
    await vi.advanceTimersByTimeAsync(50);
    expect(take).toHaveBeenCalledTimes(5);
  });

  it('si uno se va, el otro lo sabe', async () => {
    const { links: [host, guest] } = await pair(), gone = vi.fn();
    guest.onClose = gone;
    host.close();
    await vi.advanceTimersByTimeAsync(50);
    expect(gone).toHaveBeenCalledOnce();
  });

  it('quien espera vuelve a llamar si se le corta, y no pierde la sala', async () => {
    let linked: Link | null = null;
    void meet('ABCDEF', true, () => undefined, { bridge: BRIDGE }).link.then((link) => { linked = link; });
    await vi.advanceTimersByTimeAsync(100);
    (seats.get('host') as Socket).close(1006);
    await vi.advanceTimersByTimeAsync(3000);
    expect(seats.has('host')).toBe(true);
    void meet('ABCDEF', false, () => undefined, { bridge: BRIDGE });
    await vi.advanceTimersByTimeAsync(DIRECT_MS + 1000);
    expect(linked).not.toBeNull();
  });

  it('a quien llega a una sala llena se le dice', async () => {
    await pair();
    const trouble = vi.fn();
    meet('ABCDEF', false, trouble, { bridge: BRIDGE });
    await vi.advanceTimersByTimeAsync(100);
    expect(trouble).toHaveBeenCalledWith('full');
  });

  it('sabe dónde está cada sala', () => {
    expect(seatAt('wss://bridge.example/', 'ABCDEF', true)).toBe('wss://bridge.example/room/ABCDEF?seat=host');
  });
});

describe('cómo es la red', () => {
  const door = (address: string, port: number) => ({ address, port });
  it('si todos ven la misma puerta, se puede llamar; si cada uno ve otra, no', () => {
    expect(judge([door('203.0.113.5', 4000), door('203.0.113.5', 4000)])).toBe('open');
    expect(judge([door('203.0.113.5', 4000), door('203.0.113.5', 4731)])).toBe('strict');
    expect(judge([door('203.0.113.5', 4000), door('2001:db8::5', 4002)])).toBe('open');
    expect(judge([])).toBe('shut');
  });
});
