/* ============================================================
   Asistente Bookmy — «Uso por negocio» (lógica pura, sin React)
   ------------------------------------------------------------
   · Los periodos de la tabla y lo que hizo el asistente en el
     panel de cada negocio.
   · El interruptor de cada fila: se mueve en el acto, vuelve
     atrás si el servidor no lo acepta y dice por qué.

   Cómo se decide qué enseña un interruptor: la lista que se ve
   es una foto del servidor. Un cambio guardado después de esa
   foto manda sobre ella hasta que llega otra lista pedida cuando
   el cambio ya había acabado. Para saberlo hay un reloj de
   escrituras (lo lleva useUsoPorNegocio): avanza al empezar y al
   acabar cada PUT. Cada lista guarda la hora del reloj con la
   que salió (`marca`) y cada cambio, la de cuando acabó (`fin`).
   Una lista que salió antes de que acabara el PUT puede traer el
   valor de antes: no lo pisa.
============================================================ */
import type { ApiFilaNegocioAdmin } from "@/api/types";
import { recortar } from "../conversaciones";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** Periodos de la tabla, en días. El backend acepta hasta 90. */
export const PERIODOS = [7, 30, 90] as const;
export type Periodo = (typeof PERIODOS)[number];

export const esPeriodo = (n: number): n is Periodo => (PERIODOS as readonly number[]).includes(n);

/** Filas por página. */
export const POR_PAGINA_NEGOCIOS = 20;

/** Lo más largo que acepta la búsqueda de negocios en el backend
    (`q` de GET admin/negocios). Con más, responde 400 y la tabla se
    quedaría en el fallo hasta borrar la búsqueda. */
export const MAX_BUSQUEDA_NEGOCIO = 80;

/** Lo que se manda como búsqueda: lo escrito, como mucho
    MAX_BUSQUEDA_NEGOCIO caracteres. Se corta por caracteres enteros:
    un emoji no se parte por la mitad. */
export const busquedaDeNegocio = (q: string): string => Array.from(q).slice(0, MAX_BUSQUEDA_NEGOCIO).join("");

/* ── Lo que hizo el asistente en el panel ──────────────────── */

/** Reservas, cancelaciones, cambios de cita y altas de clientes. La
    clave es la de la cuenta en plural (la de 1 lleva «Uno» detrás). */
const ACCIONES = [
  ["reservas", "asistente.nReservas"],
  ["cancelaciones", "asistente.nCancelaciones"],
  ["cambios", "asistente.nCambios"],
  ["altas", "asistente.nAltas"],
] as const;

export type CampoAccion = (typeof ACCIONES)[number][0];

/** Solo las que pasaron (más de 0), en ese orden. Sin ninguna, vacío. */
export function accionesDelPanel(
  f: Pick<ApiFilaNegocioAdmin, CampoAccion>
): { campo: CampoAccion; clave: string; n: number }[] {
  return ACCIONES.filter(([campo]) => f[campo] > 0).map(([campo, clave]) => ({ campo, clave, n: f[campo] }));
}

/** El nombre del plan («Free», «Pro», «Platino»). */
export const clavePlan = (plan: ApiFilaNegocioAdmin["plan"]): string =>
  plan === "PLATINO" ? "asistente.planPlatino" : plan === "PRO" ? "asistente.planPro" : "asistente.planFree";

/* ── La tabla sin filas ────────────────────────────────────── */

/** Por qué la página que se ve no tiene filas:
    · «pasada»: hay negocios (total > 0), pero ya no llegan a esta
      página. Se ofrece volver a la primera.
    · «busqueda»: nada se llama así. Se ofrece limpiar la búsqueda.
    · «vacio»: aún no hay ningún negocio. */
export type VacioNegocios =
  | { tipo: "pasada"; titulo: string; texto: string }
  | { tipo: "busqueda"; titulo: string; texto: string }
  | { tipo: "vacio"; titulo: string };

/** Se decide con la búsqueda con la que se pidió la página que se ve. */
export function vacioDeNegocios(pagina: { q: string; total: number }, t: Traducir): VacioNegocios {
  if (pagina.total > 0) return { tipo: "pasada", titulo: t("asistente.paginaVacia"), texto: t("asistente.negPaginaVaciaTexto") };
  const q = pagina.q.trim();
  if (q) return { tipo: "busqueda", titulo: t("asistente.negSinCoincidencias"), texto: t("asistente.sinCoincidenciasQ", { q: recortar(q) }) };
  return { tipo: "vacio", titulo: t("asistente.negVacio") };
}

/* ── El interruptor de cada fila ───────────────────────────── */

export interface CambioActivo {
  /** Lo que se enseña: lo pedido mientras va el PUT; luego, lo que
      dijo el servidor (o lo de antes, si falló). */
  activo: boolean;
  guardando: boolean;
  /** Hora del reloj de escrituras al acabar el PUT (null mientras va). */
  fin: number | null;
  /** Por qué no se guardó el último intento (null si fue bien o aún va). */
  error: string | null;
}

/** Por empresa (empresaId). */
export type CambiosActivo = Readonly<Record<number, CambioActivo>>;

/** ¿Sigue mandando el cambio sobre la lista que se ve? Sí mientras va
    el PUT y si acabó después de que saliera la lista. */
const vigente = (c: CambioActivo | undefined, marcaLista: number): c is CambioActivo =>
  !!c && (c.guardando || c.fin === null || c.fin > marcaLista);

/** Lo que enseña el interruptor de la fila. */
export function activoDe(fila: Pick<ApiFilaNegocioAdmin, "empresaId" | "activo">, cambios: CambiosActivo, marcaLista: number): boolean {
  const c = cambios[fila.empresaId];
  return vigente(c, marcaLista) ? c.activo : fila.activo;
}

/** El error de la fila, mientras no llegue una lista más nueva o se vuelva a tocar. */
export function errorDe(fila: Pick<ApiFilaNegocioAdmin, "empresaId">, cambios: CambiosActivo, marcaLista: number): string | null {
  const c = cambios[fila.empresaId];
  return vigente(c, marcaLista) ? c.error : null;
}

export const guardandoDe = (fila: Pick<ApiFilaNegocioAdmin, "empresaId">, cambios: CambiosActivo): boolean =>
  !!cambios[fila.empresaId]?.guardando;

/** Al tocar: se mueve en el acto y queda guardando. */
export const alTocar = (cambios: CambiosActivo, empresaId: number, activo: boolean): CambiosActivo => ({
  ...cambios,
  [empresaId]: { activo, guardando: true, fin: null, error: null },
});

/** Guardado: manda lo que devolvió el servidor. */
export const alGuardar = (cambios: CambiosActivo, empresaId: number, activo: boolean, fin: number): CambiosActivo => ({
  ...cambios,
  [empresaId]: { activo, guardando: false, fin, error: null },
});

/** No se guardó: vuelve a lo que se enseñaba antes de tocar, con el porqué. */
export const alFallar = (cambios: CambiosActivo, empresaId: number, antes: boolean, fin: number, error: string): CambiosActivo => ({
  ...cambios,
  [empresaId]: { activo: antes, guardando: false, fin, error },
});
