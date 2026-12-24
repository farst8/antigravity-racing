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

/** ¿Tiene el equipo su propio menú de compartir, como los teléfonos? */
export const canShare = (): boolean => typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;

/** Abre ese menú con un texto, para mandarlo por WhatsApp o por donde se quiera. Cerrarlo sin elegir nada no es un fallo. */
export async function shareText(text: string): Promise<void> {
  try { await navigator.share({ text }); } catch { /* cerrado sin elegir */ }
}
