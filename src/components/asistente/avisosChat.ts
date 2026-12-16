/* ============================================================
   Asistente Bookmy — avisos del chat de prueba
   ------------------------------------------------------------
   Lógica pura (sin React), aparte de ChatPrueba para poder
   probarla sola.
============================================================ */
import { ApiError } from "@/api/http";
import { textoDeError } from "./errores";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** Si el 429 no dice cuánto esperar. */
const ESPERA_POR_DEFECTO = 10;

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

/** «Te quedan 53 mensajes hoy», con lo que dijo el servidor en su
    última respuesta. Es el tope por usuario y día, que también cuenta
    los mensajes de prueba del superadmin. */
export function textoRestantesHoy(n: number, t: Traducir, formato: (n: number) => string): string {
  if (n <= 0) return t("asistente.restantesNinguno");
  return t(n === 1 ? "asistente.restantesUno" : "asistente.restantes", { n: formato(n) });
}

/** restantesHoy de una respuesta, si es un número que se pueda enseñar. */
export const restantesDe = (valor: unknown): number | null =>
  typeof valor === "number" && Number.isInteger(valor) && valor >= 0 ? valor : null;

/** Lo que dijo la última respuesta de los mensajes que quedan hoy, con
    el tope por usuario y el día (UTC) que había al enviar el mensaje: el
    servidor cuenta los de ese día. */
export interface CuentaRestantes {
  n: number;
  tope: number;
  dia: string;
}

/** El día UTC (AAAA-MM-DD) de un instante: el backend cuenta el tope
    por usuario por día UTC. */
export const diaUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Milisegundos que faltan para que empiece el siguiente día UTC. */
export function msHastaMananaUtc(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - ms;
}

/** La cuenta que se puede enseñar ahora, o null. Deja de valer si el
    tope por usuario ya no es el de cuando se envió (se guardó otro) o si
    ya es otro día UTC: no se sabe cuántos quedan hasta la siguiente
    respuesta. */
export function restantesVigentes(c: CuentaRestantes | null, tope: number, ahora: number): number | null {
  return c && c.tope === tope && c.dia === diaUtc(ahora) ? c.n : null;
}
