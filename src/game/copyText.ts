/** Copia un texto al portapapeles. @returns falso si el navegador no lo permite */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Sin permiso, o abierto desde el disco en un navegador que no ofrece el portapapeles moderno.
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  }
}
