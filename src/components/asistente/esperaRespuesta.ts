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

   La espera no se apaga nunca callada: acaba cuando llega la
   respuesta o, al acabar el plazo, con un aviso. Si entonces no se
   puede leer la conversación, el aviso es el del fallo de conexión,
   no «no hubo respuesta»: la respuesta puede estar guardada.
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

/** Acabado el plazo, si la relectura falla no se sabe si la respuesta
    llegó: se vuelve a leer hasta estas veces más (con pausaDeRelectura)
    antes de avisar del fallo de conexión. */
export const REINTENTOS_AL_FINAL = 3;

/** La respuesta que se espera: la del mensaje `id` del usuario, como
    mucho hasta `hasta` (Date.now() de este equipo). */
export interface Espera {
  id: number;
  hasta: number;
}

type Mensaje = { id: number; rol: string; createdAt: string };

/** Lo que hay que esperar con la lista que trae el servidor, o null.
    Solo si acaba en un mensaje del usuario ya guardado (el que aún va de
    camino lleva un id negativo) y reciente.
    · ahora: Date.now() de este equipo.
    · desfase: cuánto va el reloj del servidor por delante del de aquí,
      en ms, como en la cuenta de la cabecera (avisosChat.ts). 0 si van
      a la par; null si aún no se sabe.
    Sabiendo la hora del servidor, el plazo acaba cuando el mensaje deja
    de ser reciente o, como mucho, ESPERA_MAXIMA_MS desde ahora. Sin
    saberla, su edad se mide con el reloj de aquí, y ese puede ir
    adelantado: un mensaje de hace segundos parecería a punto de dejar
    de ser reciente y se dejaría de esperar en mitad de su turno. Por eso
    entonces se espera ESPERA_MAXIMA_MS entero desde que se ve. Si la
    hora del mensaje no se entiende, también. */
export function esperaDeRespuesta(
  lista: readonly Mensaje[],
  ahora: number,
  desfase: number | null = 0
): Espera | null {
  const ultimo = lista[lista.length - 1];
  if (!ultimo || ultimo.rol !== "user" || ultimo.id <= 0) return null;
  const maximo = ahora + ESPERA_MAXIMA_MS;
  const guardado = Date.parse(ultimo.createdAt);
  if (!Number.isFinite(guardado)) return { id: ultimo.id, hasta: maximo };
  /* Cuándo deja de ser reciente, en la hora de aquí */
  const finReciente = guardado + RECIENTE_MS - (desfase ?? 0);
  if (finReciente <= ahora) return null;
  return { id: ultimo.id, hasta: desfase === null ? maximo : Math.min(finReciente, maximo) };
}

/** La espera tras releer: la de antes, la nueva (esperaDeRespuesta con
    la lista releída) y esa lista.
    · Si es la del mismo mensaje, se queda la de antes: releer no alarga
      el plazo.
    · Si ya no hay nada que esperar pero la respuesta del de antes no
      está en la lista, se sigue esperando hasta su plazo, aunque el
      mensaje ya no parezca reciente (el reloj de aquí puede ir
      adelantado). Así la espera solo acaba con la respuesta o con el
      aviso del final del plazo.
    Sin la lista solo se puede comparar el mensaje: manda la nueva. */
export function seguirEsperando(
  antes: Espera | null,
  nueva: Espera | null,
  lista?: readonly Mensaje[]
): Espera | null {
  if (!antes) return nueva;
  if (nueva?.id === antes.id) return antes;
  const respondida = !lista || lista.some((m) => m.rol === "assistant" && m.id > antes.id);
  return nueva || respondida ? nueva : antes;
}

/** Pausa antes de la relectura número `n` (0, 1, 2…). Al principio
    seguido, porque un turno suele durar unos segundos; luego cada vez
    más espaciado, hasta 15 s. */
export const pausaDeRelectura = (n: number): number => Math.min(2000 * 1.5 ** n, 15_000);
