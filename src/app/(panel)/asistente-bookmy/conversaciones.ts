/* ============================================================
   Asistente Bookmy — la tabla de conversaciones sin filas
   ------------------------------------------------------------
   Lógica pura (sin React). Sin filas no siempre quiere decir
   «aún no hay conversaciones»: con una búsqueda o un canal, es
   que nada coincide, y se dice así.

   Se decide con el filtro con el que se PIDIÓ la página que se
   ve, no con lo escrito ahora: mientras llega la nueva, se sigue
   viendo la anterior.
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
