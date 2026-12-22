/* ============================================================
   Asistente Bookmy — el formulario de configuración
   ------------------------------------------------------------
   Lógica pura (sin React): pasar la config a campos de texto,
   validarlos con los mismos límites que el backend y armar el
   cuerpo del PUT. Si un campo no vale, NO se arregla solo: antes
   un número vacío se guardaba como 1, y con «días de retención»
   a 1 el cron de las 4:00 borraba las conversaciones.

   Los límites son los de ConfigAsistenteDto en el backend. Si
   cambian allí, cambian aquí.

   Los dos interruptores (`activo`, el de la app, y `activoNegocios`,
   el del panel de los negocios) no son del formulario: se guardan al
   momento, cada uno por su lado (ControlAsistente.tsx).
============================================================ */
import type { ApiConfigAsistente, ConfigAsistenteDto } from "@/api/types";

export const LIMITES = {
  nombre: { min: 2, max: 60 },
  saludo: { min: 2, max: 400 },
  sugerencia: { max: 60 },
  indicaciones: { max: 1500 },
  topeUsuarioDia: { min: 1, max: 1000 },
  topeDiario: { min: 1, max: 1_000_000 },
  topeNegocioDia: { min: 1, max: 10_000 },
  diasRetencion: { min: 7, max: 3650 },
  modelo: { max: 80 },
} as const;

/** Nombre de modelo: empieza por letra o número y sigue con hasta 79
    letras, números o . _ : / - (sin espacios). Vacío = el del servidor. */
export const MODELO_VALIDO = /^[A-Za-z0-9][A-Za-z0-9._:\/-]{0,79}$/;

export interface FormularioAsistente {
  nombre: string;
  saludo: string;
  /** Siempre 4 casillas; las vacías no se mandan. */
  sugerencias: string[];
  indicaciones: string;
  topeUsuarioDia: string;
  topeDiario: string;
  /** Mensajes del panel de un mismo negocio al día (todos sus usuarios). */
  topeNegocioDia: string;
  diasRetencion: string;
  modelo: string;
}

export type CampoValidado = "nombre" | "saludo" | "topeUsuarioDia" | "topeDiario" | "topeNegocioDia" | "diasRetencion" | "modelo";
export type ErroresFormulario = Partial<Record<CampoValidado, true>>;

export const aFormulario = (c: ApiConfigAsistente): FormularioAsistente => ({
  nombre: c.nombre,
  saludo: c.saludo,
  sugerencias: [0, 1, 2, 3].map((i) => c.sugerencias[i] ?? ""),
  indicaciones: c.indicaciones ?? "",
  topeUsuarioDia: String(c.topeUsuarioDia),
  topeDiario: String(c.topeDiario),
  /* Un backend sin el asistente del negocio no lo manda: el campo sale
     vacío (y marcado), no con «undefined» escrito. */
  topeNegocioDia: c.topeNegocioDia == null ? "" : String(c.topeNegocioDia),
  diasRetencion: String(c.diasRetencion),
  modelo: c.modelo ?? "",
});

/** ¿Hay algo escrito que no se ha guardado? */
export const mismoFormulario = (a: FormularioAsistente, b: FormularioAsistente): boolean =>
  a.nombre === b.nombre &&
  a.saludo === b.saludo &&
  a.indicaciones === b.indicaciones &&
  a.topeUsuarioDia === b.topeUsuarioDia &&
  a.topeDiario === b.topeDiario &&
  a.topeNegocioDia === b.topeNegocioDia &&
  a.diasRetencion === b.diasRetencion &&
  a.modelo === b.modelo &&
  a.sugerencias.length === b.sugerencias.length &&
  a.sugerencias.every((s, i) => s === b.sugerencias[i]);

/** El entero escrito, o null si el campo está vacío, no es un entero
    sin signo o se sale del rango. Nunca convierte "" en un número. */
export function enteroEnRango(texto: string, min: number, max: number): number | null {
  const limpio = texto.trim();
  if (!/^\d{1,9}$/.test(limpio)) return null;
  const n = Number(limpio);
  return n >= min && n <= max ? n : null;
}

export const modeloValido = (texto: string): boolean => {
  const limpio = texto.trim();
  return limpio === "" || MODELO_VALIDO.test(limpio);
};

/** El modelo que usa el servidor si el campo «Modelo» se deja vacío
    (ASISTENTE_BOOKMY_MODEL o, si no está, el del proveedor), o null si
    el backend no lo dice. */
export const modeloDelServidor = (c: ApiConfigAsistente): string | null => c.proveedor.modelo?.trim() || null;

/** El modelo que contesta ahora, según la configuración GUARDADA:
    · «config»: el que se guardó en el panel. Manda él: el del servidor
      no se nombra como el que se usa.
    · «servidor»: el campo está vacío y contesta el del servidor
      (null si el backend no dice cuál es). */
export type ModeloEnUso = { origen: "config"; modelo: string } | { origen: "servidor"; modelo: string | null };

export function modeloEnUso(c: ApiConfigAsistente): ModeloEnUso {
  const propio = c.modelo?.trim();
  return propio ? { origen: "config", modelo: propio } : { origen: "servidor", modelo: modeloDelServidor(c) };
}

/** Caracteres como los cuenta el backend (isLength de validator.js, que
    usa @MinLength): un emoji de dos unidades (par sustituto) cuenta uno,
    y un selector de variación (U+FE0E, U+FE0F) detrás de otro carácter
    no cuenta. Con .length, un nombre de un solo emoji pasaba aquí y el
    backend lo rechazaba. */
export function largo(texto: string): number {
  const variaciones = texto.match(/[^\uFE0F\uFE0E][\uFE0F\uFE0E]/g)?.length ?? 0;
  const pares = texto.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0;
  return texto.length - variaciones - pares;
}

export function validarFormulario(f: FormularioAsistente): ErroresFormulario {
  const e: ErroresFormulario = {};
  if (largo(f.nombre.trim()) < LIMITES.nombre.min) e.nombre = true;
  if (largo(f.saludo.trim()) < LIMITES.saludo.min) e.saludo = true;
  if (enteroEnRango(f.topeUsuarioDia, LIMITES.topeUsuarioDia.min, LIMITES.topeUsuarioDia.max) === null) e.topeUsuarioDia = true;
  if (enteroEnRango(f.topeDiario, LIMITES.topeDiario.min, LIMITES.topeDiario.max) === null) e.topeDiario = true;
  if (enteroEnRango(f.topeNegocioDia, LIMITES.topeNegocioDia.min, LIMITES.topeNegocioDia.max) === null) e.topeNegocioDia = true;
  if (enteroEnRango(f.diasRetencion, LIMITES.diasRetencion.min, LIMITES.diasRetencion.max) === null) e.diasRetencion = true;
  if (!modeloValido(f.modelo)) e.modelo = true;
  return e;
}

/** El cuerpo del PUT, o null si algún campo no vale (entonces no se manda nada).
    No lleva los interruptores: se guardan aparte, al momento. */
export function aConfigDto(f: FormularioAsistente): ConfigAsistenteDto | null {
  if (Object.keys(validarFormulario(f)).length > 0) return null;
  const topeUsuarioDia = enteroEnRango(f.topeUsuarioDia, LIMITES.topeUsuarioDia.min, LIMITES.topeUsuarioDia.max);
  const topeDiario = enteroEnRango(f.topeDiario, LIMITES.topeDiario.min, LIMITES.topeDiario.max);
  const topeNegocioDia = enteroEnRango(f.topeNegocioDia, LIMITES.topeNegocioDia.min, LIMITES.topeNegocioDia.max);
  const diasRetencion = enteroEnRango(f.diasRetencion, LIMITES.diasRetencion.min, LIMITES.diasRetencion.max);
  if (topeUsuarioDia === null || topeDiario === null || topeNegocioDia === null || diasRetencion === null) return null;
  return {
    nombre: f.nombre.trim(),
    saludo: f.saludo.trim(),
    sugerencias: f.sugerencias.map((s) => s.trim()).filter(Boolean),
    indicaciones: f.indicaciones.trim() || null,
    topeUsuarioDia,
    topeDiario,
    topeNegocioDia,
    diasRetencion,
    modelo: f.modelo.trim() || null,
  };
}
