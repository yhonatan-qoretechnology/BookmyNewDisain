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
