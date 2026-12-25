/* ============================================================
   Asistente Bookmy — las cifras de uso (lógica pura, sin React)
   ------------------------------------------------------------
   Del resumen del backend salen dos tarjetas que se comparan lado
   a lado, la app de clientes y el panel de los negocios, y la barra
   de hoy frente al tope de toda la plataforma.
   · Los campos de siempre del resumen cuentan solo la app; lo del
     panel va en `negocio`. `hoy` suma los dos.
   · Un backend sin el asistente del negocio no manda `negocio` ni
     `costeEstimado`: entonces `hoy` es solo la app, y el panel no
     tiene cifras (null).
   · El gasto es una ESTIMACIÓN por los tokens guardados y el precio
     de cada modelo; null si el modelo no tiene precio conocido.
============================================================ */
import type { ApiResumenAsistente } from "@/api/types";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** Lo que tienen las dos tarjetas, para compararlas fila a fila. */
export interface CifrasCanal {
  conversaciones: number;
  usuarios: number;
  /** Mensajes escritos hoy (día UTC, como el tope) */
  mensajesHoy: number;
  reservas: number;
  tokensEntrada: number;
  tokensSalida: number;
  /** Respuestas sin IA (el modelo falló) */
  errores: number;
  /** USD estimados; null sin estimación */
  gasto: number | null;
}

export interface CifrasApp extends CifrasCanal {
  /** % de las conversaciones que acabaron en reserva */
  conversion: number;
  extras: number;
}

export interface CifrasNegocio extends CifrasCanal {
  /** Negocios que lo usaron en el periodo */
  negocios: number;
  cancelaciones: number;
  cambios: number;
  altas: number;
}

/** Hoy en toda la plataforma (app y panel) frente a topeDiario. */
export interface CifrasHoy {
  mensajes: number;
  tope: number;
  /** De 0 a 100: lo lleno de la barra */
  ancho: number;
  /** «alto» desde AVISO_HOY del tope; «lleno» al llegar: el asistente
      ya no contesta más hoy, ni en la app ni en el panel. */
  nivel: "normal" | "alto" | "lleno";
}

/** Desde qué parte del tope avisa la barra. */
export const AVISO_HOY = 0.8;

const numeroONull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function cifrasDeHoy(mensajes: number, tope: number): CifrasHoy {
  const proporcion = tope > 0 ? mensajes / tope : 0;
  return {
    mensajes,
    tope,
    ancho: Math.min(100, Math.max(0, proporcion * 100)),
    nivel: tope > 0 && proporcion >= 1 ? "lleno" : proporcion >= AVISO_HOY ? "alto" : "normal",
  };
}

export function cifrasDeUso(r: ApiResumenAsistente): { app: CifrasApp; negocio: CifrasNegocio | null; hoy: CifrasHoy } {
  /* Puede faltar con un backend de antes del asistente del negocio */
  const n = (r.negocio as ApiResumenAsistente["negocio"] | undefined) ?? null;
  const coste = (r.costeEstimado as ApiResumenAsistente["costeEstimado"] | undefined) ?? null;
  const app: CifrasApp = {
    conversaciones: r.conversaciones,
    usuarios: r.usuarios,
    /* `hoy` suma la app y el panel: lo de la app es lo que queda */
    mensajesHoy: n ? Math.max(0, r.hoy.mensajes - n.mensajesHoy) : r.hoy.mensajes,
    reservas: r.reservas,
    tokensEntrada: r.tokens.entrada,
    tokensSalida: r.tokens.salida,
    errores: r.errores,
    gasto: numeroONull(coste?.app),
    conversion: r.conversion,
    extras: r.extras,
  };
  const negocio: CifrasNegocio | null = n
    ? {
        conversaciones: n.conversaciones,
        usuarios: n.usuarios,
        mensajesHoy: n.mensajesHoy,
        reservas: n.reservas,
        tokensEntrada: n.tokens.entrada,
        tokensSalida: n.tokens.salida,
        errores: n.errores,
        gasto: numeroONull(coste?.negocio),
        negocios: n.negociosConUso,
        cancelaciones: n.cancelaciones,
        cambios: n.cambios,
        altas: n.altas,
      }
    : null;
  return { app, negocio, hoy: cifrasDeHoy(r.hoy.mensajes, r.hoy.tope) };
}

/** Dólares con el formato del idioma del panel («1,23 US$», «US$1.23»). */
export const formatoUsd = (locale: string): Intl.NumberFormat =>
  new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES", { style: "currency", currency: "USD" });

/** El gasto para enseñarlo, o null si no hay estimación. Por debajo de
    un céntimo, «menos de 0,01 US$»: con dos decimales saldría «0,00» y
    parecería que no gastó nada. */
export function textoGasto(valor: number | null, formato: Intl.NumberFormat, t: Traducir): string | null {
  if (valor === null || !Number.isFinite(valor)) return null;
  if (valor > 0 && valor < 0.01) return t("asistente.gastoMenorQue", { n: formato.format(0.01) });
  return formato.format(valor);
}
