/* ============================================================
   Asistente Bookmy del negocio — lo que dice el estado
   ------------------------------------------------------------
   Lógica pura (sin React) de la página del dueño y del admin de
   sede (app/(panel)/asistente-bookmy/AsistenteNegocio.tsx), aparte
   para poder probarla sola (pruebas/negocio.test.mjs).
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
