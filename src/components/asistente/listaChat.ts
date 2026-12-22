/* ============================================================
   Asistente Bookmy — la lista de mensajes del chat
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de los chats (ChatAsistente y
   ChatPrueba) para poder probarla sola: cuándo se cambia la lista
   que se ve por la del servidor y cuándo baja sola hasta el final.
   Sus pruebas están en pruebas/listaChat.test.mjs.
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

/** Las medidas de la lista que cuentan aquí. */
type Medidas = { scrollTop: number; scrollHeight: number; clientHeight: number };

/** ¿Está la lista abajo del todo, o casi? Una lista que cabe entera,
    también. */
export const estaAbajo = (el: Medidas): boolean => el.scrollHeight - el.scrollTop - el.clientHeight <= MARGEN_ABAJO_PX;

/** Lo que dice un evento scroll de la lista: si cuenta como abajo y si
    la sigue bajando el chat.
    El chat la baja con desplazamiento suave (scroll-behavior: smooth en
    .mensajes, unos 300 ms). Mientras dura, sus eventos scroll la ven aún
    lejos del final. Si contaran, una relectura que mete en medio una
    respuesta que no se había visto llegaría con la lista «arriba»: no
    bajaría más y la respuesta, con sus botones, quedaría por debajo.
    · bajando: dónde estaba la lista en el evento anterior mientras la
      baja el chat; null si no la está bajando.
    · Abajo del todo: abajo, y la bajada acabó.
    · La baja el chat y no ha subido: es su animación, sigue contando
      como abajo. Un píxel de margen: con zoom, scrollTop lleva decimales.
    · Si no, la ha movido quien prueba (al subir se corta la animación):
      manda dónde está. */
export function trasDesplazar(el: Medidas, bajando: number | null): { abajo: boolean; bajando: number | null } {
  if (estaAbajo(el)) return { abajo: true, bajando: null };
  if (bajando !== null && el.scrollTop >= bajando - 1) return { abajo: true, bajando: el.scrollTop };
  return { abajo: false, bajando: null };
}
