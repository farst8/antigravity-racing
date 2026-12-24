/**
 * Una descripción de conexión de WebRTC, que son unas quince líneas de texto, en lo mínimo que se puede copiar y pegar: la huella del
 * certificado, las dos claves de la conexión y las direcciones por las que se llega al equipo. Lo demás es igual siempre y se vuelve a poner.
 */
const PREFIX = { offer: 'AGR-', answer: 'AGA-' } as const;
export type Side = keyof typeof PREFIX;

/** Cómo viene escrita cada dirección: IPv4, IPv6 o un nombre de la red local, que es un número de 16 bytes seguido de «.local». */
const KINDS = { v4: 0, v6: 1, name: 2 } as const;
/** Direcciones propias o vistas desde fuera. Las de paso por un servidor no se usan. */
const TYPES = ['host', 'srflx'] as const;
/** Prioridad de cada tipo, la habitual (RFC 8445, 5.1.2.2). */
const PREFERENCE = { host: 126, srflx: 100 } as const;
/** Direcciones que caben, como mucho: con las primeras basta. */
const MOST_PLACES = 8;
const FINGERPRINT = 32;
const KEY = /^[A-Za-z0-9+/]{4,64}$/;
const NAME = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;

interface Place { readonly type: (typeof TYPES)[number]; readonly address: string; readonly port: number }

const hexOf = (bytes: ArrayLike<number>): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const bytesOf = (hex: string): number[] => (hex.match(/../g) ?? []).map((pair) => parseInt(pair, 16));

/** Ocho grupos, sin abreviar. */
function wordsOf(address: string): string[] | null {
  const [head, tail] = address.split('::'), left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const words = address.includes('::') ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return words.length === 8 && words.every((word) => /^[0-9a-f]{1,4}$/i.test(word)) ? words.map((word) => word.padStart(4, '0')) : null;
}

function packAddress(address: string): number[] | null {
  const name = NAME.exec(address);
  if (name) return [KINDS.name, ...bytesOf(name.slice(1).join(''))];
  const parts = address.split('.').map(Number);
  if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n < 256)) return [KINDS.v4, ...parts];
  const words = wordsOf(address);
  return words ? [KINDS.v6, ...bytesOf(words.join(''))] : null;
}

/** Suma de comprobación: un texto pegado a medias no debe parecer bueno. */
function checkOf(bytes: ArrayLike<number>): number {
  let sum = 0xffff;
  for (const byte of Array.from(bytes)) {
    sum ^= byte << 8;
    for (let i = 0; i < 8; i++) sum = (sum & 0x8000 ? (sum << 1) ^ 0x1021 : sum << 1) & 0xffff;
  }
  return sum;
}

/** Una dirección IPv4 bien escrita. */
export const isAddress = (text: string): boolean => /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && packAddress(text) !== null;

/**
 * @param sdp la descripción local, con sus direcciones ya puestas
 * @param extra otra dirección de este equipo que el navegador no cuenta, como la de una red privada. El navegador escucha en todas con la misma puerta
 */
export function packInvite(side: Side, sdp: string, extra = ''): string {
  const field = (name: string): string => new RegExp(`^a=${name}:(.+)$`, 'm').exec(sdp)?.[1].trim() ?? '';
  const fingerprint = bytesOf(field('fingerprint').replace(/^sha-256 /i, '').replaceAll(':', '')), user = field('ice-ufrag'), key = field('ice-pwd');
  if (fingerprint.length !== FINGERPRINT || !KEY.test(user) || !KEY.test(key)) throw new Error('This browser describes its connections in a way the game does not know');
  const places: number[][] = [];
  for (const [, protocol, address, port, type] of sdp.matchAll(/^a=candidate:\S+ 1 (\S+) \d+ (\S+) (\d+) typ (\S+)/gm)) {
    const kind = TYPES.indexOf(type as Place['type']);
    if (protocol.toLowerCase() !== 'udp' || kind < 0) continue;
    for (const where of [packAddress(address), type === 'host' && isAddress(extra) ? packAddress(extra) : null]) {
      if (where && places.length < MOST_PLACES) places.push([(kind << 4) | where[0], ...where.slice(1), Number(port) >> 8, Number(port) & 255]);
    }
  }
  const text = (value: string): number[] => [value.length, ...Array.from(value, (letter) => letter.charCodeAt(0))];
  const bytes = [...fingerprint, ...text(user), ...text(key), ...places.flat()], check = checkOf(bytes);
  return PREFIX[side] + btoa(String.fromCharCode(...bytes, check >> 8, check & 255)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** Busca una invitación en un texto pegado, aunque venga con otras cosas alrededor o partida en varias líneas. */
export function findInvite(side: Side, text: string): string | null {
  const shape = new RegExp(`${PREFIX[side]}[A-Za-z0-9_-]{60,}`);
  for (const version of [text, text.replace(/\s+/g, '')]) {
    const [found] = shape.exec(version) ?? [];
    try {
      if (found && unpackInvite(found)) return found;
    } catch { /* No está entera: puede que sí al juntar las líneas. */ }
  }
  return null;
}

/** La descripción que entiende el navegador. Viene de fuera: solo se deja pasar lo que tiene la forma debida. */
export function unpackInvite(invite: string): { readonly type: Side; readonly sdp: string } {
  const side: Side = invite.startsWith(PREFIX.offer) ? 'offer' : 'answer', wrong = (): never => { throw new Error('That invitation is not complete'); };
  if (!invite.startsWith(PREFIX[side])) wrong();
  const bytes = Uint8Array.from(atob(invite.slice(PREFIX[side].length).replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0));
  const end = bytes.length - 2;
  if (end < FINGERPRINT || checkOf(bytes.subarray(0, end)) !== ((bytes[end] << 8) | bytes[end + 1])) wrong();
  let at = 0;
  const take = (count: number): Uint8Array => {
    if (at + count > end) wrong();
    return bytes.subarray(at, at += count);
  };
  const key = (): string => { const value = String.fromCharCode(...take(take(1)[0])); return KEY.test(value) ? value : wrong(); };
  const fingerprint = hexOf(take(FINGERPRINT)).toUpperCase().match(/../g)?.join(':'), user = key(), password = key(), places: Place[] = [];
  while (at < end) {
    const [head] = take(1), type = TYPES[head >> 4], kind = head & 15;
    if (!type || kind > KINDS.name) wrong();
    const raw = take(kind === KINDS.v4 ? 4 : 16), hex = hexOf(raw), [high, low] = take(2);
    const address = kind === KINDS.v4 ? raw.join('.') : kind === KINDS.v6 ? (hex.match(/.{4}/g) ?? []).join(':') : `${[hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')}.local`;
    places.push({ type, address, port: (high << 8) | low });
  }
  const candidates = places.map(({ type, address, port }, i) =>
    `a=candidate:${i + 1} 1 udp ${PREFERENCE[type] * 2 ** 24 + (65535 - i) * 256 + 255} ${address} ${port} typ ${type}${type === 'srflx' ? ' raddr 0.0.0.0 rport 0' : ''}`);
  return {
    type: side,
    sdp: [
      'v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
      ...candidates, 'a=end-of-candidates', `a=ice-ufrag:${user}`, `a=ice-pwd:${password}`, `a=fingerprint:sha-256 ${fingerprint}`, `a=setup:${side === 'offer' ? 'actpass' : 'active'}`,
      'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
    ].join('\r\n'),
  };
}
