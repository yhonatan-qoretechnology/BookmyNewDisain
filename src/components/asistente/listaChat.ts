/* ============================================================
   Asistente Bookmy — la lista de mensajes del chat de prueba
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de ChatPrueba para poder
   probarla sola: cuándo se cambia la lista que se ve por la del
   servidor y cuándo baja sola hasta el final.
============================================================ */

/** Hasta cuántos px del final cuenta como «abajo del todo». */
export const MARGEN_ABAJO_PX = 48;

type ConId = { id: number };

/** ¿Los mismos mensajes y en el mismo orden? Basta con los ids: un
    mensaje guardado no cambia. Si son los mismos, la lista que se ve
    se deja como está. */
export const mismosMensajes = (a: readonly ConId[], b: readonly ConId[]): boolean =>
  a.length === b.length && a.every((m, i) => m.id === b[i].id);

/** ¿Llegó algo nuevo al final? El último de `despues` no estaba en
    `antes`: un mensaje enviado, una respuesta o la conversación al
    abrir. Quitar el mensaje de un envío que falló no cuenta. */
export function nuevoAlFinal(antes: readonly ConId[], despues: readonly ConId[]): boolean {
  const ultimo = despues[despues.length - 1];
  return ultimo !== undefined && !antes.some((m) => m.id === ultimo.id);
}

/** ¿Está la lista abajo del todo, o casi? Una lista que cabe entera,
    también. */
export const estaAbajo = (el: { scrollTop: number; scrollHeight: number; clientHeight: number }): boolean =>
  el.scrollHeight - el.scrollTop - el.clientHeight <= MARGEN_ABAJO_PX;
