/* ============================================================
   Asistente Bookmy — la respuesta que aún no ha llegado
   ------------------------------------------------------------
   Sin React, aparte de los chats (ChatAsistente y ChatPrueba)
   para poder probarlo solo. Es lógica pura salvo conPlazo, que
   usa un temporizador. Sus pruebas están en
   pruebas/esperaRespuesta.test.mjs.

   Si la conversación guardada acaba en un mensaje del usuario,
   su respuesta aún no está: el chat se abrió a mitad de un turno,
   o un envío falló aquí pero el servidor sí lo guardó y sigue con
   él. Mientras tanto, el chat para los botones de las tarjetas
   y relee la conversación cada poco, para enseñar la respuesta en
   cuanto esté.

   La espera no se apaga nunca callada: acaba cuando llega la
   respuesta o, al acabar el plazo, con un aviso. Si entonces no se
   puede leer la conversación, no se sabe si la respuesta está
   guardada: se avisa de eso (el mensaje sí llegó, no hace falta
   reenviarlo), los botones siguen parados y se sigue leyendo,
   despacio, hasta que se pueda (pasoTrasReleer). Una lectura que
   se cuelga cuenta como fallida (conPlazo) y no espera al final del
   plazo para avisar: ya tardó PLAZO_LECTURA_MS.

   También decide qué hacer con un envío que falló aquí pero pudo
   llegar al servidor (comprobarEnvio): hasta leer la conversación no
   se sabe si lo tiene.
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
    llegó: se vuelve a leer hasta estas veces más, seguido (con
    pausaDeRelectura), por si fue un corte de un momento. */
export const REINTENTOS_AL_FINAL = 3;

/** Si aun así no se puede leer, se sigue leyendo cada esto hasta que se
    pueda. */
export const RELEER_SIN_COMPROBAR_MS = 15_000;

/** Lo más que se espera a una relectura. fetch no tiene plazo (http.ts):
    con la conexión colgada no vuelve nunca, y la espera no acabaría. */
export const PLAZO_LECTURA_MS = 15_000;

/** La respuesta que se espera: la del mensaje `id` del usuario, como
    mucho hasta `hasta` (Date.now() de este equipo).
    sinComprobar: el plazo acabó sin poder leer la conversación; no se
    sabe si la respuesta llegó. Los botones siguen parados, pero ya no
    se dice «escribiendo…»: ese turno ya acabó. */
export interface Espera {
  id: number;
  hasta: number;
  sinComprobar?: boolean;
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

/** Cómo fue una relectura:
    · leida: se leyó la conversación.
    · fallo: no se pudo leer (sin red, un 5xx…).
    · colgada: no volvió a tiempo (PLAZO_LECTURA_MS). */
export type Lectura = "leida" | "fallo" | "colgada";

/** Lo siguiente en la espera:
    · leer: volver a leer dentro de `en` ms. `reintento`: es de los
      seguidos tras el plazo (cuentan para REINTENTOS_AL_FINAL).
    · sinComprobar: no se puede leer (una lectura colgada, o el plazo
      acabó sin poder leer). Se avisa de que no se pudo comprobar y la
      espera sigue así (Espera.sinComprobar).
    · seguir: sin comprobar, una lectura salió bien sin la respuesta y
      aún queda plazo. La espera vuelve a ser la de siempre: el turno
      puede seguir en marcha.
    · sinRespuesta: acabó el plazo y la respuesta no está. Se avisa y la
      espera acaba. */
export type Paso = { que: "leer"; en: number; reintento?: boolean } | { que: "sinComprobar" } | { que: "seguir" } | { que: "sinRespuesta" };

/** Cuándo leer por primera vez en una espera: enseguida (sin pasar del
    plazo) o, si ya no se pudo comprobar, despacio. */
export const primeraRelectura = (e: Espera, ahora: number): number =>
  e.sinComprobar ? RELEER_SIN_COMPROBAR_MS : Math.max(0, Math.min(pausaDeRelectura(0), e.hasta - ahora));

/** Lo siguiente tras una relectura que no trajo la respuesta (si la
    trae, la espera acaba sola: seguirEsperando).
    · lecturas: cuántas van en esta espera, contando esta.
    · reintentos: cuántas van seguidas tras el plazo sin poder leer.
    Una lectura colgada da sinComprobar enseguida, quede plazo o no: ya
    tardó PLAZO_LECTURA_MS, y con la conexión colgada las siguientes
    también tardarían eso. Sin esto, «escribiendo…» seguía hasta el
    final del plazo (más de 2 min) sin decir nada.
    Si no, antes del plazo se vuelve a leer, cada vez más espaciado y sin
    pasar del plazo. Acabado el plazo:
    · Si se leyó, no hubo respuesta.
    · Si no se pudo leer, se reintenta seguido, por si fue un corte de un
      momento.
    · Si aun así no se puede, sinComprobar. Avisar de que no hubo
      respuesta sería falso si está guardada, y quien prueba la mandaría
      otra vez: un segundo turno, quizá contra una tarjeta vieja.
    Sin comprobar, se lee cada RELEER_SIN_COMPROBAR_MS hasta que se pueda;
    entonces, lo normal: si aún queda plazo, se sigue esperando como
    siempre (seguir); si no, el aviso de que no hubo respuesta. */
export function pasoTrasReleer(e: Espera, lectura: Lectura, ahora: number, lecturas: number, reintentos: number): Paso {
  const queda = e.hasta - ahora;
  if (e.sinComprobar) {
    if (lectura !== "leida") return { que: "leer", en: RELEER_SIN_COMPROBAR_MS };
    return queda > 0 ? { que: "seguir" } : { que: "sinRespuesta" };
  }
  if (lectura === "colgada") return { que: "sinComprobar" };
  if (queda > 0) return { que: "leer", en: Math.min(pausaDeRelectura(lecturas), queda) };
  if (lectura === "leida") return { que: "sinRespuesta" };
  if (reintentos < REINTENTOS_AL_FINAL) return { que: "leer", en: pausaDeRelectura(reintentos), reintento: true };
  return { que: "sinComprobar" };
}

/** Lo que dice una relectura de un envío que falló aquí pero pudo llegar
    al servidor (pudoLlegar, avisosChat.ts). Hasta saberlo, ni se quita el
    mensaje ni se invita a reenviarlo: sería pagar dos turnos.
    · nuevos: los mensajes posteriores al envío, o null si no se pudo
      leer (falló o se colgó).
    · llego: el servidor tiene el mensaje. Se enseña lo guardado y, si
      falta su respuesta, se espera como siempre.
    · noLlego: no lo tiene. Solo entonces se avisa del fallo («Inténtalo
      de nuevo») y vuelven el texto o las tarjetas.
    · sinComprobar: no se sabe. Los botones siguen parados y se vuelve a
      leer cada RELEER_SIN_COMPROBAR_MS hasta que se pueda. */
export function comprobarEnvio(nuevos: readonly { rol: string; texto: string | null }[] | null, texto: string): "llego" | "noLlego" | "sinComprobar" {
  if (!nuevos) return "sinComprobar";
  return nuevos.some((m) => m.rol === "user" && m.texto === texto) ? "llego" : "noLlego";
}

/** El fallo de una relectura que no volvió a tiempo (conPlazo). */
export class LecturaColgada extends Error {
  constructor(ms: number) {
    super(`La conversación no llegó en ${ms / 1000} s`);
    this.name = "LecturaColgada";
  }
}

/** La promesa, o el fallo LecturaColgada si no acaba en `ms`. Lo que
    traiga después ya no cuenta. No la corta: http.ts no deja pasar una
    señal para cancelar, y esto no cambia lo que comparte el panel. */
export function conPlazo<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((ok, mal) => {
    const reloj = setTimeout(() => mal(new LecturaColgada(ms)), ms);
    promesa.then(
      (valor) => {
        clearTimeout(reloj);
        ok(valor);
      },
      (error: unknown) => {
        clearTimeout(reloj);
        mal(error);
      }
    );
  });
}
