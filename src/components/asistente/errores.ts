/* ============================================================
   Asistente Bookmy — errores del API en palabras del usuario
   ------------------------------------------------------------
   Sin esto, un fallo de red salía tal cual («Failed to fetch») y
   un 5xx, en el inglés de NestJS («Internal server error»).
============================================================ */
import { ApiError } from "@/api/http";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** fetch rechaza con TypeError cuando ni siquiera llega al servidor. */
const sinRed = (e: unknown) => e instanceof TypeError;

/** Texto corto para un aviso: el mensaje del servidor si lo hay. */
export function textoDeError(e: unknown, t: Traducir): string {
  if (e instanceof ApiError) {
    /* http.ts pone «HTTP 502» cuando el cuerpo no trae mensaje */
    if (e.status >= 500 || /^HTTP \d+$/.test(e.message)) return t("asistente.errorServidor", { n: e.status });
    return e.message;
  }
  if (sinRed(e)) return t("asistente.sinConexion");
  return t("common.error");
}

/** Título y explicación cuando la página no puede ni cargar la configuración. */
export function falloDeCarga(e: unknown, t: Traducir): { titulo: string; texto: string } {
  if (e instanceof ApiError) {
    /* 404: el backend aún no tiene el módulo del asistente */
    if (e.status === 404) return { titulo: t("asistente.falloSinModulo"), texto: t("asistente.falloSinModuloTexto") };
    /* 5xx: suele ser la migración sin aplicar (la tabla no existe) */
    if (e.status >= 500) return { titulo: t("asistente.falloServidor"), texto: t("asistente.falloServidorTexto", { n: e.status }) };
    return { titulo: t("asistente.falloCarga"), texto: textoDeError(e, t) };
  }
  if (sinRed(e)) return { titulo: t("asistente.falloConexion"), texto: t("asistente.falloConexionTexto") };
  return { titulo: t("asistente.falloCarga"), texto: t("common.error") };
}
