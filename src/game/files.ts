/** Lo más grande que se abre: una pista ocupa unos pocos kilobytes. */
const BIGGEST = 1 << 20;

/** Guarda un texto en un archivo, donde el navegador deje las descargas. */
export function saveFile(name: string, text: string): void {
  const link = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Lee un archivo que alguien ha elegido o soltado. @returns nada si es demasiado grande para ser una pista */
export const readFile = async (file: File): Promise<string | null> => (file.size > BIGGEST ? null : file.text());

/** Deja elegir archivos del disco. @returns falso si el navegador no lo permite ahora mismo: solo lo hace con el ratón o el teclado */
export function chooseFiles(extension: string, chosen: (files: readonly File[]) => void): boolean {
  if (navigator.userActivation?.isActive === false) return false;
  const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: extension });
  input.addEventListener('change', () => chosen([...input.files ?? []]));
  input.click();
  return true;
}
