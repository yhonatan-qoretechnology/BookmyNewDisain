/* ============================================================
   Asistente Bookmy — la tabla de conversaciones sin filas
   ------------------------------------------------------------
   Lógica pura (sin React). Sin filas no siempre quiere decir
   «aún no hay conversaciones»: con una búsqueda, un canal o un
   negocio, es que nada coincide; y si el total es mayor que 0,
   es que la página se quedó vacía. Se dice cada cosa como es.

   Se decide con lo que trae la página que se ve (su filtro y su
   total), no con lo escrito ahora: mientras llega la nueva, se
   sigue viendo la anterior.

   Aquí están también las reglas del buscador (busquedaPorAplicar),
   de «Limpiar filtros» (hayQueVolverAPedir) y de por dónde se parte
   un correo en la tabla (partesDelEmail), para poder probarlas sin
   navegador.
============================================================ */

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** APP: un cliente en la app. NEGOCIO: el dueño o un admin de sede en
    su panel. PRUEBA: las del chat de prueba de antes (ya no se crean;
    se ven hasta que caducan). "" = todas. */
export type CanalConversaciones = "" | "APP" | "NEGOCIO" | "PRUEBA";

/** Los canales del filtro, en el orden en que salen. */
export const CANALES: Exclude<CanalConversaciones, "">[] = ["APP", "NEGOCIO", "PRUEBA"];

/** Un negocio por el que se filtra: con su nombre, para decirlo en el
    aviso sin filas aunque la lista de negocios no haya llegado. */
export interface EmpresaFiltro {
  id: number;
  nombre: string;
}

export interface FiltroConversaciones {
  q: string;
  canal: CanalConversaciones;
  /** Solo las del panel de ese negocio; null = de cualquiera. */
  empresa: EmpresaFiltro | null;
}

const ETIQUETA_CANAL: Record<Exclude<CanalConversaciones, "">, string> = {
  APP: "asistente.canalApp",
  NEGOCIO: "asistente.canalNegocio",
  PRUEBA: "asistente.canalPrueba",
};

/** El nombre de un canal, para el filtro, los avisos y la transcripción.
    Uno que no se conozca sale tal cual llega (t() con una clave que no
    existe enseñaría la ruta de la clave). */
export const etiquetaCanal = (canal: Exclude<CanalConversaciones, "">, t: Traducir): string => {
  const clave = ETIQUETA_CANAL[canal] as string | undefined;
  return clave ? t(clave) : String(canal);
};

/** Lo buscado se repite en el texto: muy largo, se corta. */
const MAX_BUSCADO = 60;

export const recortar = (texto: string): string => {
  const letras = Array.from(texto);
  return letras.length > MAX_BUSCADO ? letras.slice(0, MAX_BUSCADO).join("") + "…" : texto;
};

/** Un correo en trozos, para partirlo solo delante de la «@» si no cabe
    en la línea («asistente.dueno2» / «@bookmy.test»). Sin esto, la
    tabla lo partía por cualquier letra («…@bookmy.te» / «st»). Sin «@»,
    o con ella al principio o al final, entero. */
export function partesDelEmail(email: string): string[] {
  const arroba = email.lastIndexOf("@");
  return arroba > 0 && arroba < email.length - 1 ? [email.slice(0, arroba), email.slice(arroba)] : [email];
}

/** null si se pidió sin búsqueda, canal ni negocio (no hay ninguna
    todavía). Si no, el título y el porqué del vacío, para ofrecer
    quitar el filtro. */
export function vacioConFiltro(f: FiltroConversaciones, t: Traducir): { titulo: string; texto: string } | null {
  const q = f.q.trim();
  if (!q && !f.canal && !f.empresa) return null;
  const vars = {
    q: recortar(q),
    c: f.canal ? etiquetaCanal(f.canal, t) : "",
    n: f.empresa ? recortar(f.empresa.nombre) : "",
  };
  /* Una frase por combinación: q (búsqueda), c (canal), n (negocio) */
  const clave =
    q && f.canal && f.empresa
      ? "sinCoincidenciasTodos"
      : q && f.canal
        ? "sinCoincidenciasAmbos"
        : q && f.empresa
          ? "sinCoincidenciasQNegocio"
          : f.canal && f.empresa
            ? "sinCoincidenciasCanalNegocio"
            : q
              ? "sinCoincidenciasQ"
              : f.canal
                ? "sinCoincidenciasCanal"
                : "sinCoincidenciasNegocio";
  return { titulo: t("asistente.sinCoincidencias"), texto: t(`asistente.${clave}`, vars) };
}

/** Por qué la página que se ve no tiene filas:
    · «pasada»: sí hay conversaciones (total > 0), pero ya no llegan a
      esta página. Pasa si se borran algunas (el cron de retención, a las
      4:00) estando en la página 2 o más y se pulsa «Actualizar». Se
      ofrece volver a la primera: sin filas no se pinta la paginación.
    · «filtro»: con búsqueda, canal o negocio, nada coincide (vacioConFiltro).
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

/** «Limpiar filtros» deja la lista sin búsqueda, canal ni negocio, en la
    página 1. Si ya se pidió así (la recarga falló y se sigue viendo el
    vacío de antes), poner los mismos valores no pediría nada: hay que
    volver a pedirla. */
export const hayQueVolverAPedir = (f: FiltroConversaciones & { pagina: number }): boolean =>
  !f.q && !f.canal && !f.empresa && f.pagina === 1;

/** «Ver sus conversaciones» desde «Uso por negocio»: las de ese negocio,
    sin búsqueda ni canal, desde la primera página. Si la lista ya se
    pidió así, poner los mismos valores no pediría nada: hay que volver
    a pedirla para que traiga lo último. */
export const mismaVistaDeNegocio = (f: FiltroConversaciones & { pagina: number }, empresaId: number): boolean =>
  !f.q && !f.canal && f.empresa?.id === empresaId && f.pagina === 1;

/** Los negocios del filtro, por nombre, con el elegido siempre dentro:
    si se eligió desde «Uso por negocio» y la lista de negocios aún no ha
    llegado (o falló), el desplegable tiene que poder enseñarlo. */
export function opcionesDeNegocio(
  empresas: EmpresaFiltro[],
  elegida: EmpresaFiltro | null,
  locale: string
): EmpresaFiltro[] {
  const lista = elegida && !empresas.some((e) => e.id === elegida.id) ? [...empresas, elegida] : empresas;
  const comparar = new Intl.Collator(locale === "en" ? "en-GB" : "es-ES", { sensitivity: "base", numeric: true }).compare;
  return [...lista].sort((a, b) => comparar(a.nombre, b.nombre) || a.id - b.id);
}
