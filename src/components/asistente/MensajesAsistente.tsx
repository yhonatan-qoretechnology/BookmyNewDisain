"use client";
/* ============================================================
   Mensajes del Asistente Bookmy (burbujas + tarjetas)
   ------------------------------------------------------------
   Solo pinta. Los botones de las tarjetas funcionan únicamente
   en la última respuesta del asistente (las anteriores ya no
   valen: el hueco o la propuesta pueden haber cambiado).
   «Ver la reserva» sí funciona en todas: no manda nada al chat,
   solo abre el detalle de la reserva (TarjetaAsistente).

   Pinta los mensajes de la app y los del negocio: los del negocio
   traen más tarjetas (ApiTarjetaNegocio), y las de la app son
   parte de ellas.
============================================================ */
import type { ApiConversacionAsistenteDetalle, ApiMensajeVisibleNegocio } from "@/api/types";
import { useI18n } from "@/i18n";
import TarjetaAsistente, { type EnviarAccion } from "./TarjetaAsistente";
import TextoConContactos from "./TextoConContactos";
import type { ModoTarjetas } from "./acciones";
import styles from "./asistente.module.css";

type MensajeConDetalle = ApiMensajeVisibleNegocio &
  Partial<Pick<ApiConversacionAsistenteDetalle["mensajes"][number], "herramientas" | "error" | "modelo" | "tokensEntrada" | "tokensSalida">>;
type Herramienta = NonNullable<MensajeConDetalle["herramientas"]>[number];

/** La marca que el backend deja en un Confirmar repetido (un doble toque
    o el botón de una tarjeta vieja): no se repite y no gasta el tope del
    día (CONFIRMAR_REPETIDO en asistente-bookmy.service.ts). No es una
    herramienta: se enseña como estado del mensaje, en el idioma del
    panel. Los resúmenes de las herramientas van tal cual los escribe el
    backend. */
const esConfirmarRepetido = (h: Herramienta) =>
  h.herramienta === "confirmar (botón)" && h.resumen === "repetido: no cuenta para el tope del día";

export default function MensajesAsistente({
  mensajes,
  onAccion,
  detalle = false,
  modo = "app",
  onVerReserva,
}: {
  mensajes: MensajeConDetalle[];
  /** Sin él, las tarjetas no tienen botones (transcripción). */
  onAccion?: EnviarAccion;
  /** Enseña qué herramientas usó cada respuesta (para el superadmin). */
  detalle?: boolean;
  /** De qué chat son las tarjetas (acciones.ts). Por defecto, el de la app. */
  modo?: ModoTarjetas;
  /** «Ver la reserva» en las tarjetas que la tienen, en todos los mensajes. */
  onVerReserva?: (citaId: number) => void;
}) {
  const { t, locale } = useI18n();
  const ultimoAsistente = [...mensajes].reverse().find((m) => m.rol === "assistant")?.id;
  const numero = new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES");
  const hora = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <>
      {mensajes.map((m) => {
        const usuario = m.rol === "user";
        const repetido = !!m.herramientas?.some(esConfirmarRepetido);
        const herramientas = m.herramientas?.filter((h) => !esConfirmarRepetido(h)) ?? [];
        return (
          <div key={m.id} className={`${styles.fila} ${usuario ? styles.filaUsuario : styles.filaAsistente}`}>
            {m.texto && (
              <div
                className={[
                  styles.burbuja,
                  usuario ? styles.burbujaUsuario : styles.burbujaAsistente,
                  m.error ? styles.burbujaError : "",
                ].filter(Boolean).join(" ")}
              >
                <TextoConContactos texto={m.texto} />
              </div>
            )}
            {m.tarjetas.map((tarjeta, i) => (
              <TarjetaAsistente
                key={`${m.id}-${i}`}
                tarjeta={tarjeta}
                onAccion={!usuario && m.id === ultimoAsistente ? onAccion : undefined}
                modo={modo}
                onVerReserva={onVerReserva}
              />
            ))}
            {detalle && (
              <span className={styles.metaMensaje}>
                {hora(m.createdAt)}
                {m.error ? ` · ${t("asistente.errorModelo")}` : ""}
                {repetido ? ` · ${t("asistente.confirmarRepetido")}` : ""}
                {m.tokensEntrada
                  ? ` · ${t("asistente.tokensMensaje", { e: numero.format(m.tokensEntrada), s: numero.format(m.tokensSalida ?? 0) })}`
                  : ""}
              </span>
            )}
            {detalle && herramientas.length > 0 && (
              <span className={styles.herramientas}>
                {t("asistente.herramientas", { h: herramientas.map((h) => h.resumen).join(" · ") })}
              </span>
            )}
          </div>
        );
      })}
    </>
  );
}
