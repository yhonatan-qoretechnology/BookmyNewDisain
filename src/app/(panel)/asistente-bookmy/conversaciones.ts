/* ============================================================
   Asistente Bookmy — la tabla de conversaciones sin filas
   ------------------------------------------------------------
   Lógica pura (sin React). Sin filas no siempre quiere decir
   «aún no hay conversaciones»: con una búsqueda o un canal, es
   que nada coincide; y si el total es mayor que 0, es que la
   página se quedó vacía. Se dice cada cosa como es.

   Se decide con lo que trae la página que se ve (su filtro y su
   total), no con lo escrito ahora: mientras llega la nueva, se
   sigue viendo la anterior.

   Aquí están también las reglas del buscador (busquedaPorAplicar)
   y de «Limpiar filtros» (hayQueVolverAPedir), para poder probarlas
   sin navegador.
============================================================ */

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

export type CanalConversaciones = "" | "APP" | "PRUEBA";

export interface FiltroConversaciones {
  q: string;
  canal: CanalConversaciones;
}

const ETIQUETA_CANAL: Record<Exclude<CanalConversaciones, "">, string> = {
  APP: "asistente.canalApp",
  PRUEBA: "asistente.canalPrueba",
};

/** Lo buscado se repite en el texto: muy largo, se corta. */
const MAX_BUSCADO = 60;

const recortar = (texto: string): string => {
  const letras = Array.from(texto);
  return letras.length > MAX_BUSCADO ? letras.slice(0, MAX_BUSCADO).join("") + "…" : texto;
};

/** null si se pidió sin búsqueda ni canal (no hay ninguna todavía).
    Si no, el título y el porqué del vacío, para ofrecer quitar el filtro. */
export function vacioConFiltro(f: FiltroConversaciones, t: Traducir): { titulo: string; texto: string } | null {
  const q = f.q.trim();
  if (!q && !f.canal) return null;
  const canal = f.canal ? t(ETIQUETA_CANAL[f.canal]) : "";
  const texto =
    q && canal
      ? t("asistente.sinCoincidenciasAmbos", { q: recortar(q), c: canal })
      : q
        ? t("asistente.sinCoincidenciasQ", { q: recortar(q) })
        : t("asistente.sinCoincidenciasCanal", { c: canal });
  return { titulo: t("asistente.sinCoincidencias"), texto };
}

/** Por qué la página que se ve no tiene filas:
    · «pasada»: sí hay conversaciones (total > 0), pero ya no llegan a
      esta página. Pasa si se borran algunas (el cron de retención, a las
      4:00) estando en la página 2 o más y se pulsa «Actualizar». Se
      ofrece volver a la primera: sin filas no se pinta la paginación.
    · «filtro»: con búsqueda o canal, nada coincide (vacioConFiltro).
    · «vacio»: aún no hay ninguna. */
export type VacioTabla =
  | { tipo: "pasada"; titulo: string; texto: string }
  | { tipo: "filtro"; titulo: string; texto: string }
  | { tipo: "vacio"; titulo: string };

export function vacioDeLaTabla(pagina: { filtro: FiltroConversaciones; total: number }, t: Traducir): VacioTabla {
  if (pagina.total > 0) return { tipo: "pasada", titulo: t("asistente.paginaVacia"), texto: t("asistente.paginaVaciaTexto") };
  const conFiltro = vacioConFiltro(pagina.filtro, t);
  return conFiltro ? { tipo: "filtro", ...conFiltro } : { tipo: "vacio", titulo: t("asistente.vacio") };
}

/** El buscador espera un respiro antes de aplicar lo escrito, y al
    aplicarlo vuelve a la página 1. Devuelve lo que habrá que aplicar
    (sin espacios a los lados) o null si ya es la búsqueda aplicada: al
    montar la página, o justo tras «Limpiar filtros», no hay nada que
    esperar, y esperar desharía un cambio de página hecho mientras tanto. */
export function busquedaPorAplicar(escrita: string, aplicada: string): string | null {
  const e = escrita.trim();
  return e === aplicada ? null : e;
}

/** «Limpiar filtros» deja la lista sin búsqueda ni canal, en la página 1.
    Si ya se pidió así (la recarga falló y se sigue viendo el vacío de
    antes), poner los mismos valores no pediría nada: hay que volver a
    pedirla. */
export const hayQueVolverAPedir = (f: FiltroConversaciones & { pagina: number }): boolean =>
  !f.q && !f.canal && f.pagina === 1;
