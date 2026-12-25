/* ============================================================
   Asistente Bookmy del negocio — lo que dice el estado
   ------------------------------------------------------------
   Lógica pura (sin React) de la página del dueño y del admin de
   sede (app/(panel)/asistente-bookmy/AsistenteNegocio.tsx), aparte
   para poder probarla sola (pruebas/negocio.test.mjs): qué enseña
   con el estado, y qué pasa si no se puede volver a leer.
============================================================ */
import type { ApiEstadoNegocio, ApiMotivoNegocio } from "@/api/types";

type Traducir = (clave: string, vars?: Record<string, string | number>) => string;

/** Por qué no está disponible, sin el null. */
export type MotivoNegocio = Exclude<ApiMotivoNegocio, null>;

/** Los motivos que se explican con un aviso, cada uno con su texto
    (asistenteNegocio.motivos.*). «sin_plan» no: enseña el candado. */
export type MotivoDeAviso = Exclude<MotivoNegocio, "sin_plan">;
const AVISOS: readonly MotivoDeAviso[] = ["apagado", "sin_proveedor", "negocio_apagado", "sin_alcance"];

/** Lo que enseña la página con el estado:
    · chat: está disponible.
    · candado: «sin_plan». El candado de Pro, como los demás módulos de
      pago.
    · aviso: no está disponible, con el texto de su motivo. */
export type PantallaNegocio = { que: "chat" } | { que: "candado" } | { que: "aviso"; motivo: MotivoDeAviso };

/** Qué pantalla toca. Con un motivo, nunca el chat, aunque diga que está
    disponible. Si no está disponible sin decir por qué, o el motivo es
    uno que el panel aún no conoce, el aviso general («sin_proveedor»:
    ahora mismo no puede contestar). */
export function pantallaDelEstado(e: Pick<ApiEstadoNegocio, "disponible" | "motivo">): PantallaNegocio {
  if (e.motivo === "sin_plan") return { que: "candado" };
  if (e.motivo) return { que: "aviso", motivo: AVISOS.find((m) => m === e.motivo) ?? "sin_proveedor" };
  if (!e.disponible) return { que: "aviso", motivo: "sin_proveedor" };
  return { que: "chat" };
}

/** Si se volvió a pedir el estado porque el servidor dijo que ya no se
    puede usar (un 403 con el chat abierto):
    · releyendo: mientras llega, se sigue viendo lo de antes (el chat).
    · fallo: no se pudo leer. El chat ya no sirve (el servidor lo niega):
      se enseña el fallo, con «Reintentar», hasta que una lectura salga
      bien.
    null: nada de eso. */
export type Denegado = "releyendo" | "fallo" | null;

/** Cómo queda `denegado` al acabar una lectura del estado: si salió
    bien, se olvida (el estado nuevo dice qué enseñar); si falló, el fallo. */
export const denegadoTrasLeer = (d: Denegado, fallo: boolean): Denegado => (d && fallo ? "fallo" : null);

/** Lo que enseña la página:
    · esqueleto: aún no hay estado.
    · fallo: no se pudo leer el estado, con «Reintentar».
    · lo que diga el estado (pantallaDelEstado). En el aviso de por qué
      no está disponible, `falloAlComprobar`: la última vez que se pidió
      («Volver a comprobar») falló. useData guarda el estado de antes y
      solo rellena el error: sin esto, el botón dejaba de estar ocupado y
      todo seguía igual, sin decir nada. */
export type VistaNegocio =
  | { que: "esqueleto" }
  | { que: "fallo" }
  | { que: "chat" }
  | { que: "candado" }
  | { que: "aviso"; motivo: MotivoDeAviso; falloAlComprobar: boolean };

/** Qué vista toca con lo que dice useData del estado (`error`: el de la
    última lectura, si falló; se borra al empezar otra) y con `denegado`.
    Tras un 403, si la relectura falla, el fallo: el chat ya no se puede
    usar y no se sabe por qué. Si se reintenta desde ahí, el fallo sigue
    a la vista (con el botón ocupado) hasta saber algo: volver a pintar el
    chat mientras tanto lo cargaría para nada. */
export function vistaDeLaPagina(d: {
  estado: Pick<ApiEstadoNegocio, "disponible" | "motivo"> | null;
  error: unknown;
  loading: boolean;
  denegado: Denegado;
}): VistaNegocio {
  if (!d.estado) return d.error ? { que: "fallo" } : { que: "esqueleto" };
  if (d.denegado && (d.error || (d.denegado === "fallo" && d.loading))) return { que: "fallo" };
  const p = pantallaDelEstado(d.estado);
  return p.que === "aviso" ? { ...p, falloAlComprobar: !!d.error } : p;
}

/** La línea de la cabecera del chat que dice con qué negocio trabaja: el
    nombre del negocio y, para el admin de sede, también su sede. El
    dueño trabaja con todas las de su negocio. null sin negocio. */
export function contextoDelNegocio(e: Pick<ApiEstadoNegocio, "negocio" | "rol">, t: Traducir): string | null {
  if (!e.negocio) return null;
  const sede = e.rol === "BRANCH_ADMIN" ? e.negocio.sedes[0] : undefined;
  return sede ? `${e.negocio.nombre} · ${t("asistenteNegocio.sede", { sede: sede.nombre })}` : e.negocio.nombre;
}

/** El id con que se abre el detalle de una reserva en el panel
    (useReservaPopup().open): el mismo que Reserva.id en api/mappers.ts. */
export const idDeReserva = (citaId: number): string => `R-${citaId}`;
