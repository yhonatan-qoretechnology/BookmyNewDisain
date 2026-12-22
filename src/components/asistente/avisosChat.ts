/* ============================================================
   Asistente Bookmy — avisos del chat
   ------------------------------------------------------------
   Sin React, aparte de los chats (ChatAsistente, el del negocio, y
   ChatPrueba, el de prueba de antes) para poder probarlo solo. Es
   lógica pura salvo vigilarCuenta, que usa los temporizadores y
   los eventos del navegador. Los avisos de fallo dicen lo que pasó
   al enviar (avisoDeFalloChat) y al pedir una conversación nueva
   (avisoDeFalloNueva).
============================================================ */
import { ApiError } from "@/api/http";
import { textoDeError } from "./errores";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** Si el 429 no dice cuánto esperar. */
const ESPERA_POR_DEFECTO = 10;

/** ¿Pudo llegar al servidor aunque aquí fallara? 409 (otro turno en
    marcha), 5xx (un proxy que se cansa antes que el turno) o sin
    respuesta (TypeError). Entonces el aviso del fallo espera a releer la
    conversación (comprobarEnvio, esperaRespuesta.ts). Un 400, 403 o 429
    se rechaza antes de guardar nada: el aviso va enseguida. */
export const pudoLlegar = (e: unknown): boolean =>
  e instanceof TypeError || (e instanceof ApiError && (e.status === 409 || e.status >= 500));

/** ¿El servidor dice que ya no se puede usar (403)? En el negocio pasa
    si, con el chat abierto, el superadmin lo apaga o el plan deja de
    ser Pro. El 403 se rechaza antes de guardar nada (no pudoLlegar): el
    aviso va enseguida, y la página vuelve a pedir el estado para
    enseñar por qué. */
export const esSinAcceso = (e: unknown): boolean => e instanceof ApiError && e.status === 403;

/** ¿El servidor dice que un turno de la conversación sigue en marcha
    (409)? Al enviar, o al pedir una conversación nueva. */
export const esOcupado = (e: unknown): boolean => e instanceof ApiError && e.status === 409;

/** El aviso cuando un envío falla:
    · 429: los segundos que diga el servidor (retryAfterSeconds).
    · 409: otro turno de esta conversación sigue en marcha. Siempre el
      texto del panel, en el idioma del panel: el del servidor va en el
      idioma de la cuenta, que puede no ser el mismo.
    · Lo demás, como cualquier error (textoDeError). */
export function avisoDeFalloChat(e: unknown, t: Traducir): string {
  if (e instanceof ApiError && e.status === 429) {
    const s = (e.body as { retryAfterSeconds?: unknown } | null)?.retryAfterSeconds;
    const segundos = typeof s === "number" && Number.isFinite(s) && s > 0 ? Math.ceil(s) : ESPERA_POR_DEFECTO;
    return t("asistente.esperar", { n: segundos });
  }
  if (e instanceof ApiError && e.status === 409) return t("asistente.ocupado");
  return textoDeError(e, t);
}

/** El aviso cuando «Nueva conversación» falla:
    · 409: un turno de la conversación sigue en marcha, y el servidor no
      la cierra hasta que acabe. Si la cerrara, lo que hiciera ese turno
      (una reserva, una cancelación…) quedaría en la conversación cerrada
      sin verse. Con el texto del panel, en el idioma del panel, como el
      409 de un envío.
    · Lo demás, como cualquier error (textoDeError). */
export function avisoDeFalloNueva(e: unknown, t: Traducir): string {
  if (esOcupado(e)) return t("asistenteNegocio.nuevaOcupada");
  return textoDeError(e, t);
}

/** «Te quedan 53 mensajes hoy», con lo que dijo el servidor en su
    última respuesta. Es el tope por usuario y día, que cuenta todos los
    canales; en el negocio, lo que quede antes entre ese y el del
    negocio. `espacio`: el bloque del diccionario con el texto, el del
    chat de prueba (asistente) o el del negocio (asistenteNegocio). */
export function textoRestantesHoy(
  n: number,
  t: Traducir,
  formato: (n: number) => string,
  espacio: "asistente" | "asistenteNegocio" = "asistente"
): string {
  if (n <= 0) return t(`${espacio}.restantesNinguno`);
  return t(n === 1 ? `${espacio}.restantesUno` : `${espacio}.restantes`, { n: formato(n) });
}

/** restantesHoy de una respuesta, si es un número que se pueda enseñar. */
export const restantesDe = (valor: unknown): number | null =>
  typeof valor === "number" && Number.isInteger(valor) && valor >= 0 ? valor : null;

/** Lo que dijo la última respuesta de los mensajes que quedan hoy. El
    servidor los cuenta por su día UTC al recibir el mensaje. Se guarda:
    · tope: el tope por usuario que había al enviar.
    · dia: ese día UTC del servidor (AAAA-MM-DD).
    · desfase: cuánto va el reloj del servidor por delante del de este
      navegador, en ms (negativo si va por detrás). */
export interface CuentaRestantes {
  n: number;
  tope: number;
  dia: string;
  desfase: number;
}

/** El día UTC (AAAA-MM-DD) de un instante, o null si no es una fecha
    válida. El backend cuenta el tope por usuario por día UTC. */
export const diaUtc = (ms: number): string | null => {
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

/** Milisegundos que faltan para que empiece el siguiente día UTC. */
export function msHastaMananaUtc(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - ms;
}

/** Cuánto va el reloj del servidor por delante del de este navegador,
    en ms (negativo si va por detrás): `creado` es la hora a la que el
    servidor guardó una respuesta y `recibido`, Date.now() aquí al
    llegar. null si `creado` no se entiende. */
export function desfaseDelServidor(creado: string, recibido: number): number | null {
  const servidor = Date.parse(creado);
  return Number.isFinite(servidor) ? servidor - recibido : null;
}

/** La cuenta que trae una respuesta del chat, o null si no trae una que
    se pueda enseñar.
    · enviado, recibido: Date.now() al enviar el mensaje y al llegar la
      respuesta (el reloj de este navegador).
    · creado: createdAt de la respuesta, la hora del servidor al guardarla.
    El reloj de aquí puede ir adelantado o atrasado. Comparando `creado`
    con `recibido` se sabe cuánto, y la cuenta queda con el día del
    servidor al recibir el mensaje, que es el que cuenta. Así, si aquí ya
    es mañana y allí aún no, la cuenta de su día no pasa por la de hoy.
    Si `creado` no se entiende, manda el reloj de aquí. */
export function cuentaDeRespuesta(
  valor: unknown,
  tope: number,
  enviado: number,
  recibido: number,
  creado: string
): CuentaRestantes | null {
  const n = restantesDe(valor);
  if (n === null) return null;
  const desfase = desfaseDelServidor(creado, recibido) ?? 0;
  const dia = diaUtc(enviado + desfase);
  return dia === null ? null : { n, tope, dia, desfase };
}

/** La cuenta que trae una lectura (el estado, la conversación o la
    conversación nueva del negocio), o null si no trae una que se pueda
    enseñar. Una lectura no dice la hora del servidor: el día sale de
    `leido` (Date.now() aquí al pedirla) con el desfase ya conocido, el
    de la última respuesta del chat. Sin él, el reloj de aquí. */
export function cuentaDeLectura(valor: unknown, tope: number, leido: number, desfase: number | null): CuentaRestantes | null {
  const n = restantesDe(valor);
  if (n === null) return null;
  const d = desfase ?? 0;
  const dia = diaUtc(leido + d);
  return dia === null ? null : { n, tope, dia, desfase: d };
}

/** ¿Dicen lo mismo? Así una relectura que trae la misma cuenta no la
    cambia (ni vuelve a vigilarla). */
export const mismaCuenta = (a: CuentaRestantes | null, b: CuentaRestantes | null): boolean =>
  a === b || (!!a && !!b && a.n === b.n && a.tope === b.tope && a.dia === b.dia && a.desfase === b.desfase);

/** La cuenta cuando un envío falló aquí pero el servidor sí guardó el
    mensaje: ya cuenta para el tope, así que queda uno menos. Salvo un
    Confirmar: si repetía uno ya hecho no cuenta, y desde aquí no se
    sabe; entonces no se enseña ninguna hasta la siguiente respuesta. */
export function cuentaTrasGuardado(c: CuentaRestantes | null, confirmar: boolean): CuentaRestantes | null {
  if (!c || confirmar) return null;
  return { ...c, n: Math.max(0, c.n - 1) };
}

/** ¿Sigue siendo, en el servidor, el día de la cuenta? */
export const esDelDia = (c: CuentaRestantes, ahora: number): boolean => c.dia === diaUtc(ahora + c.desfase);

/** La cuenta que se puede enseñar ahora, o null. Deja de valer si el
    tope por usuario ya no es el de cuando se envió (se guardó otro) o si
    en el servidor ya es otro día UTC: no se sabe cuántos quedan hasta la
    siguiente respuesta. */
export function restantesVigentes(c: CuentaRestantes | null, tope: number, ahora: number): number | null {
  return c && c.tope === tope && esDelDia(c, ahora) ? c.n : null;
}

/** Llama a `alCaducar` cuando la cuenta deja de ser del día, aunque no
    se toque nada en la página. Devuelve cómo dejar de vigilar (para un
    useEffect).
    Un temporizador avisa en cuanto empieza el día siguiente en el
    servidor. Pero con el equipo dormido los temporizadores se paran, y
    al despertar ese llegaría horas tarde: por eso también se mira cada
    minuto, al volver a la pestaña y al volver a la ventana. */
export function vigilarCuenta(c: CuentaRestantes, alCaducar: () => void): () => void {
  const revisar = () => {
    if (!esDelDia(c, Date.now())) alCaducar();
  };
  const alAcabarElDia = setTimeout(revisar, msHastaMananaUtc(Date.now() + c.desfase) + 1000);
  const cadaMinuto = setInterval(revisar, 60_000);
  document.addEventListener("visibilitychange", revisar);
  window.addEventListener("focus", revisar);
  return () => {
    clearTimeout(alAcabarElDia);
    clearInterval(cadaMinuto);
    document.removeEventListener("visibilitychange", revisar);
    window.removeEventListener("focus", revisar);
  };
}
