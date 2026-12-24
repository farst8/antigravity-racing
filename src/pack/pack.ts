/**
 * El pack del jugador: su música, sus voces, sus dibujos y su cartucho, que el juego no trae. Con el juego abierto desde el disco son las carpetas
 * `Audio` y `Rotulos` que hay junto a la suya, y se leen solas. Servido desde una web no se puede mirar en el disco: el jugador elige la carpeta una
 * vez y el navegador guarda una copia. Nada de eso sale de su equipo.
 */
export interface PackFile {
  /** Dónde estaba, desde la carpeta elegida incluida: `FZeroX/Audio/Music/01. Title.mp3`. */
  readonly path: string;
  readonly file: File;
}

/** Lo que vale de cada carpeta. */
const SOUND = /\.mp3$/, PICTURE = /\.(png|jpe?g|webp)$/, CARTRIDGE = /\.(z64|n64|v64)$/, EXTRACT = 'pistas-originales.js';
/** Carpetas que puede haber por encima de las que se buscan. Más adentro ya son copias u otras cosas. */
const DEEPEST = 2;
/** Lo mayor que se guarda de un archivo: el tema más largo ronda los doce megas. */
const BIGGEST = 40 << 20;

/** Una ruta, siempre escrita igual: los discos no se ponen de acuerdo ni en las mayúsculas ni en los acentos. */
const plain = (path: string): string => path.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Dónde va un archivo dentro del pack, o nada si no es de los suyos. */
export function placeOf(path: string): string | null {
  const steps = plain(path).split('/'), name = steps[steps.length - 1];
  for (let i = 0; i <= DEEPEST && i < steps.length - 1; i++) {
    const inside = steps.slice(i), [first] = inside;
    // También vale elegir directamente la carpeta de la música o la de las voces.
    if (i === 0 && (first === 'music' || first === 'voice')) inside.unshift('audio');
    const [top, folder] = inside, depth = inside.length;
    if (top === 'audio') return depth === 3 && (folder === 'music' || folder === 'voice') && SOUND.test(name) ? inside.join('/') : null;
    if (top === 'rotulos') return (depth === 2 || (depth === 3 && folder === 'cifras')) && PICTURE.test(name) ? inside.join('/') : null;
  }
  return null;
}

/** Lo que saca del cartucho `jugar-con-nvidia.sh`. */
export const isExtract = (path: string): boolean => plain(path).split('/').pop() === EXTRACT;
/** El cartucho, o lo que se haya sacado de él, si está suelto en la carpeta. */
export const isCartridge = (path: string): boolean => path.split('/').length <= DEEPEST + 1 && (CARTRIDGE.test(plain(path)) || isExtract(path));

/** Carpetas en las que se entra al soltar una encima, además de las dos primeras: así no se recorre un disco entero. */
const WANTED: ReadonlySet<string> = new Set(['audio', 'music', 'voice', 'rotulos', 'cifras']);

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

const BASE = 'pack', STORE = 'files';
/** Ya se ha pedido que el pack se quede. */
const ASKED = 'pack-fijo';
const done = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error ?? new Error('The browser storage failed'));
});
function openBase(): Promise<IDBDatabase> {
  const request = indexedDB.open(BASE, 1);
  request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
  return done(request);
}

export class Pack {
  /** Cómo va la copia, o por qué no ha podido ser. */
  news = '';
  busy = false;
  /** Lo guardado: su sitio en el pack y la dirección con la que lo pide el navegador. */
  private readonly held = new Map<string, string>();

  /** @param served el juego viene de una web, y no del disco */
  constructor(readonly served = /^https?:$/.test(globalThis.location?.protocol ?? '')) {}

  /** La dirección de un archivo, o nada si se sabe que no está. @param path como `Audio/Music/01. Title.mp3` */
  url(path: string): string | null {
    return this.served ? this.held.get(plain(path)) ?? null : `../${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  /** Busca lo guardado la otra vez. Hay que esperarlo antes de pedir nada. */
  async open(): Promise<void> {
    if (!this.served) return;
    try {
      const base = await openBase(), files = base.transaction(STORE).objectStore(STORE), [keys, blobs] = await Promise.all([done(files.getAllKeys()), done<Blob[]>(files.getAll())]);
      keys.forEach((key, i) => this.held.set(String(key), URL.createObjectURL(blobs[i])));
      base.close();
      if (keys.length > 0) this.settle();
    } catch (error) { console.warn('Your pack could not be opened:', error); }
  }

  /** Pide al navegador que no lo borre cuando ande justo de sitio. Firefox se lo pregunta al jugador: se hace una sola vez, y sin esperar la respuesta. */
  private settle(): void {
    try {
      if (localStorage.getItem(ASKED)) return;
      localStorage.setItem(ASKED, 'si');
      navigator.storage?.persist?.().catch(() => undefined);
    } catch { /* Sin almacenamiento no hay pack que guardar. */ }
  }

  get empty(): boolean { return this.held.size === 0; }

  /** Qué hay, en una frase; vacía si no hay nada. @param courses pistas sacadas del cartucho, que se guardan aparte */
  describe(courses: number): string {
    const many = (folder: string): number => [...this.held.keys()].filter((path) => path.startsWith(folder)).length;
    const parts = [[many('audio/music/'), 'song'], [many('audio/voice/'), 'voice'], [many('rotulos/'), 'picture'], [courses, 'original course']] as const;
    return parts.filter(([n]) => n > 0).map(([n, one]) => count(n, one)).join(', ');
  }

  /**
   * Guarda en el navegador lo que valga de una carpeta, junto a lo que ya hubiera.
   * @param readCourses saca las pistas del cartucho, si lo hay entre los archivos
   * @param changed hay algo nuevo que contar
   * @returns si hay que volver a abrir el juego para que se note
   */
  async take(files: readonly PackFile[], readCourses: (files: readonly PackFile[]) => Promise<boolean>, changed: () => void): Promise<boolean> {
    if (this.busy) return false;
    const chosen = files.flatMap(({ path, file }) => { const place = placeOf(path); return place && file.size <= BIGGEST ? [{ place, file }] : []; });
    const tell = (news: string): void => { this.news = news; changed(); };
    this.busy = true;
    let kept = 0;
    try {
      const courses = await readCourses(files);
      if (chosen.length === 0 && !courses) {
        tell('There is no Audio or Rotulos folder in there, nor a cartridge file');
        return false;
      }
      if (chosen.length > 0) {
        const base = await openBase();
        try {
          // De uno en uno: así se puede contar cómo va, y si se acaba el sitio queda lo anterior.
          for (const { place, file } of chosen) {
            tell(`Copying ${kept + 1} of ${chosen.length}…`);
            await done(base.transaction(STORE, 'readwrite').objectStore(STORE).put(file, place));
            kept++;
          }
        } finally { base.close(); }
      }
      return true;
    } catch (error) {
      console.error('The pack could not be kept:', error);
      tell(error instanceof DOMException && error.name === 'QuotaExceededError' ? `There is only room for ${count(kept, 'file')}: free some disk space and try again` : 'This browser would not keep the files. A private window will not');
      return false;
    } finally { this.busy = false; }
  }

  /** Borra del navegador la copia. Lo que haya en el disco no se toca. */
  async forget(): Promise<void> {
    const base = await openBase();
    try { await done(base.transaction(STORE, 'readwrite').objectStore(STORE).clear()); } finally { base.close(); }
    for (const url of this.held.values()) URL.revokeObjectURL(url);
    this.held.clear();
  }
}

/** El de este juego: solo hay uno, y lo consultan la música, los rótulos y la portada. */
export const pack = new Pack();

/**
 * La ruta que tendría un archivo suelto si viniera en su carpeta. Hay navegadores de teléfono que solo dejan elegir archivos, y no dicen de dónde salen.
 * @param voices nombres de las grabaciones que son voces: las demás son música
 */
export function homeOf(name: string, voices: readonly string[]): string {
  const known = plain(name);
  if (PICTURE.test(known)) return `Rotulos/${name}`;
  if (!SOUND.test(known)) return name;
  return `Audio/${voices.some((voice) => plain(`${voice}.mp3`) === known) ? 'Voice' : 'Music'}/${name}`;
}

/** Deja elegir archivos sueltos, de varios en varios. @param home su ruta en el pack. @returns falso, como `chooseFolder` */
export function chooseFiles(home: (name: string) => string, chosen: (files: readonly PackFile[]) => void): boolean {
  if (navigator.userActivation?.isActive === false) return false;
  const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true });
  input.addEventListener('change', () => chosen([...input.files ?? []].map((file) => ({ path: home(file.name), file }))));
  input.click();
  return true;
}

/** Deja elegir una carpeta. @returns falso si el navegador no lo permite ahora mismo: solo lo hace con el ratón o el teclado */
export function chooseFolder(chosen: (files: readonly PackFile[]) => void): boolean {
  if (navigator.userActivation?.isActive === false) return false;
  const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, webkitdirectory: true });
  input.addEventListener('change', () => chosen([...input.files ?? []].map((file) => ({ path: file.webkitRelativePath || file.name, file }))));
  input.click();
  return true;
}

/** Los archivos de lo que se haya soltado encima, carpetas incluidas. Hay que llamarla en el mismo instante en que se sueltan. */
export async function readDropped(items: DataTransferItemList): Promise<PackFile[]> {
  const entries = [...items].flatMap((item) => item.webkitGetAsEntry() ?? []), found: PackFile[] = [];
  const walk = async (entry: FileSystemEntry, depth: number): Promise<void> => {
    if (entry.isFile) {
      const path = entry.fullPath.slice(1), read = entry as FileSystemFileEntry;
      if (placeOf(path) || isCartridge(path)) found.push({ path, file: await new Promise<File>((resolve, reject) => { read.file(resolve, reject); }) });
      return;
    }
    if (depth > 1 && !WANTED.has(plain(entry.name))) return;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // Las da por tandas, y una vacía es que no hay más.
    for (;;) {
      const some = await new Promise<FileSystemEntry[]>((resolve, reject) => { reader.readEntries(resolve, reject); });
      if (some.length === 0) return;
      for (const one of some) await walk(one, depth + 1);
    }
  };
  for (const entry of entries) await walk(entry, 0);
  return found;
}
