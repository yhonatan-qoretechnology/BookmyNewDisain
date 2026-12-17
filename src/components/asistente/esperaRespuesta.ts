/* ============================================================
   Asistente Bookmy — la respuesta que aún no ha llegado
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de ChatPrueba para poder
   probarla sola.

   Si la conversación guardada acaba en un mensaje del usuario,
   su respuesta aún no está: el chat se abrió a mitad de un turno,
   o un envío falló aquí pero el servidor sí lo guardó y sigue con
   él. Mientras tanto, ChatPrueba para los botones de las tarjetas
   y relee la conversación cada poco, para enseñar la respuesta en
   cuanto esté.
============================================================ */

/** Un mensaje del usuario de hace menos de esto aún puede tener la
    respuesta en camino; uno más viejo, no: su turno se cortó. Lo mismo
    que en la app. Un turno acaba en unos 90 s como mucho; lo demás es
    margen por si el reloj de este equipo va adelantado (la hora del
    mensaje es la del servidor). */
export const RECIENTE_MS = 5 * 60_000;

/** Lo más que se espera, contado desde que se ve el mensaje. Su turno
    empezó antes y acaba en unos 90 s como mucho (el cerrojo del backend
    caduca a los 2 min). Esto no depende del reloj de este equipo. */
export const ESPERA_MAXIMA_MS = 2 * 60_000;

/** La respuesta que se espera: la del mensaje `id` del usuario, como
    mucho hasta `hasta` (Date.now() de este equipo). */
export interface Espera {
  id: number;
  hasta: number;
}

/** Lo que hay que esperar con la lista que trae el servidor, o null.
    Solo si acaba en un mensaje del usuario ya guardado (el que aún va de
    camino lleva un id negativo) y reciente. El plazo acaba cuando deja de
    ser reciente o, como mucho, ESPERA_MAXIMA_MS desde ahora. Si su hora
    no se entiende, se espera el plazo entero. */
export function esperaDeRespuesta(
  lista: readonly { id: number; rol: string; createdAt: string }[],
  ahora: number
): Espera | null {
  const ultimo = lista[lista.length - 1];
  if (!ultimo || ultimo.rol !== "user" || ultimo.id <= 0) return null;
  const guardado = Date.parse(ultimo.createdAt);
  const hasta = Number.isFinite(guardado)
    ? Math.min(guardado + RECIENTE_MS, ahora + ESPERA_MAXIMA_MS)
    : ahora + ESPERA_MAXIMA_MS;
  return hasta > ahora ? { id: ultimo.id, hasta } : null;
}

/** La espera tras releer. Si sigue siendo la del mismo mensaje, se queda
    la de antes: releer no alarga el plazo. */
export const seguirEsperando = (antes: Espera | null, nueva: Espera | null): Espera | null =>
  antes && nueva && antes.id === nueva.id ? antes : nueva;

/** Pausa antes de la relectura número `n` (0, 1, 2…). Al principio
    seguido, porque un turno suele durar unos segundos; luego cada vez
    más espaciado, hasta 15 s. */
export const pausaDeRelectura = (n: number): number => Math.min(2000 * 1.5 ** n, 15_000);
