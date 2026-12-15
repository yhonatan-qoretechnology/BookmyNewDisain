"use client";
/* ============================================================
   Tarjetas del Asistente Bookmy
   ------------------------------------------------------------
   Lo que el asistente enseña debajo de su mensaje: opciones,
   huecos, extra, resumen, confirmación… Salen de los datos
   reales del backend, no del texto del modelo.

   Con `onAccion`, los botones mandan la respuesta como si la
   hubiera escrito el usuario (texto visible + acción). Sin él
   (la transcripción del modal) se pintan, pero no hacen nada.
============================================================ */
import type { ApiAccionAsistente, ApiTarjetaAsistente } from "@/api/types";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import styles from "./asistente.module.css";

export type EnviarAccion = (texto: string, accion?: ApiAccionAsistente) => void;

/* Pantallas de la app que puede abrir una tarjeta «accion». Su nombre
   sale del diccionario (asistente.pantallas.*); una que no esté en la
   lista se enseña tal cual llega. */
const PANTALLAS = ["reserva", "sede", "mis_reservas", "perfil", "notificaciones", "metodos_pago"];

function Estrellas({ valor }: { valor: number | null }) {
  const { locale } = useI18n();
  if (valor == null) return null;
  const texto = new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(valor);
  return (
    <span className={styles.valoracion}>
      <Icon name="star" aria-hidden />
      {texto}
    </span>
  );
}

export default function TarjetaAsistente({
  tarjeta,
  onAccion,
}: {
  tarjeta: ApiTarjetaAsistente;
  onAccion?: EnviarAccion;
}) {
  const { t } = useI18n();
  const activa = !!onAccion;
  const enviar: EnviarAccion = (texto, accion) => onAccion?.(texto, accion);

  switch (tarjeta.tipo) {
    case "cliente":
      return (
        <p className={styles.etiqueta}>
          <Icon name="user" aria-hidden />
          {tarjeta.texto}
        </p>
      );

    case "opciones":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>{tarjeta.titulo}</p>
          <ul className={styles.lista}>
            {tarjeta.opciones.map((o) => (
              <li key={o.ref}>
                <button
                  type="button"
                  className={styles.opcion}
                  disabled={!activa}
                  onClick={() => enviar(t("asistente.textoOpcion", { s: o.servicio, l: o.sede }), { tipo: "elegir_opcion", ref: o.ref })}
                >
                  <span className={styles.opcionTexto}>
                    <b>{o.servicio}</b>
                    <span>
                      {o.sede}
                      {o.distancia ? ` · ${o.distancia}` : ""}
                    </span>
                  </span>
                  <span className={styles.opcionPrecio}>
                    <b>{o.precio}</b>
                    <span>{o.duracion}</span>
                  </span>
                  <Estrellas valor={o.valoracion} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      );

    case "sede":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>
            {tarjeta.nombre} <Estrellas valor={tarjeta.valoracion} />
          </p>
          {tarjeta.direccion && (
            <p className={styles.dato}>
              <Icon name="mapPin" aria-hidden />
              {tarjeta.direccion}
            </p>
          )}
          <p className={styles.dato}>
            <Icon name="clock" aria-hidden />
            {tarjeta.horario}
          </p>
          <ul className={`${styles.lineas} ${styles.carta}`}>
            {tarjeta.servicios.map((s) => (
              <li key={s.servicioId}>
                <span>{s.nombre}</span>
                <span className={styles.mudo}>{s.duracion}</span>
                <b>{s.precio}</b>
              </li>
            ))}
          </ul>
        </div>
      );

    case "huecos":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="calendar" aria-hidden />
            <span className={styles.capital}>{tarjeta.titulo}</span>
          </p>
          <p className={styles.mudo}>
            {tarjeta.servicio} · {tarjeta.sede}
          </p>
          <div className={styles.chips}>
            {tarjeta.huecos.map((h) => (
              <button
                key={h.ref}
                type="button"
                className={styles.chip}
                disabled={!activa}
                onClick={() => enviar(t("asistente.textoHueco", { h: h.hora, p: h.profesional }), { tipo: "elegir_hueco", ref: h.ref })}
              >
                <b>{h.hora}</b>
                <span>{h.profesional}</span>
              </button>
            ))}
          </div>
        </div>
      );

    case "extra":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.etiqueta}>
            <Icon name="star" aria-hidden />
            {tarjeta.etiqueta}
          </p>
          <div className={styles.extra}>
            <span>
              <b>{tarjeta.servicio}</b>
              <span className={styles.mudo}> · {tarjeta.duracion}</span>
            </span>
            <b>{tarjeta.precio}</b>
          </div>
          {activa && (
            <div className={styles.botones}>
              <button type="button" className={styles.botonPrincipal} onClick={() => enviar(t("asistente.textoSiExtra"), { tipo: "aceptar_extra", servicioId: tarjeta.servicioId })}>
                {t("asistente.si")}
              </button>
              <button type="button" className={styles.botonSecundario} onClick={() => enviar(t("asistente.textoNoExtra"), { tipo: "rechazar_extra" })}>
                {t("asistente.no")}
              </button>
            </div>
          )}
        </div>
      );

    case "resumen":
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaResumen}`}>
          <p className={styles.tarjetaTitulo}>
            <span className={styles.capital}>{tarjeta.fecha}</span>
          </p>
          <p className={styles.mudo}>
            {tarjeta.sede}
            {tarjeta.direccion ? ` · ${tarjeta.direccion}` : ""}
          </p>
          <ul className={styles.lineas}>
            {tarjeta.lineas.map((l, i) => (
              <li key={i}>
                <span className={styles.hora}>{l.hora}</span>
                <span>
                  {l.servicio}
                  <span className={styles.mudo}> · {l.profesional}</span>
                </span>
                <b>{l.precio}</b>
              </li>
            ))}
          </ul>
          <div className={styles.total}>
            <span>
              {t("asistente.total")} <span className={styles.mudo}>· {tarjeta.pago}</span>
            </span>
            <b>{tarjeta.total}</b>
          </div>
          {tarjeta.prueba && <p className={styles.notaPrueba}>{t("asistente.modoPrueba")}</p>}
          {activa && (
            <div className={styles.botones}>
              <button type="button" className={styles.botonPrincipal} onClick={() => enviar(t("asistente.textoConfirmar"), { tipo: "confirmar", ref: tarjeta.propuesta })}>
                <Icon name="check" aria-hidden />
                {t("asistente.confirmar")}
              </button>
              <button type="button" className={styles.botonSecundario} onClick={() => enviar(t("asistente.textoCambiar"))}>
                {t("asistente.cambiar")}
              </button>
            </div>
          )}
        </div>
      );

    case "confirmada":
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaOk}`}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="check" aria-hidden />
            {tarjeta.prueba ? t("asistente.reservaSimulada") : t("asistente.reservaHecha")}
          </p>
          <p className={styles.mudo}>
            <span className={styles.capital}>{tarjeta.fecha}</span> · {tarjeta.sede}
          </p>
          <ul className={styles.lineas}>
            {tarjeta.citas.map((c, i) => (
              <li key={c.id ?? i}>
                <span className={styles.hora}>{c.hora}</span>
                <span>
                  {c.servicio}
                  <span className={styles.mudo}> · {c.profesional}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className={styles.total}>
            <span>
              {t("asistente.total")} <span className={styles.mudo}>· {tarjeta.pago}</span>
            </span>
            <b>{tarjeta.total}</b>
          </div>
          {tarjeta.recordatorio && (
            <p className={styles.dato}>
              <Icon name="bell" aria-hidden />
              {tarjeta.recordatorio}
            </p>
          )}
          {tarjeta.avisos.map((a, i) => (
            <p key={i} className={styles.aviso}>
              {a}
            </p>
          ))}
        </div>
      );

    case "cancelacion":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>{t("asistente.cancelarPregunta")}</p>
          <p className={styles.mudo}>
            {tarjeta.cita.servicio} · {tarjeta.cita.sede}
          </p>
          <p className={styles.dato}>
            <Icon name="calendar" aria-hidden />
            {tarjeta.cita.fecha} · {tarjeta.cita.hora} · {tarjeta.cita.profesional}
          </p>
          {tarjeta.prueba && <p className={styles.notaPrueba}>{t("asistente.modoPrueba")}</p>}
          {activa && (
            <div className={styles.botones}>
              <button type="button" className={styles.botonPeligro} onClick={() => enviar(t("asistente.textoSiCancelar"), { tipo: "confirmar", ref: tarjeta.propuesta })}>
                {t("asistente.siCancelar")}
              </button>
              <button type="button" className={styles.botonSecundario} onClick={() => enviar(t("asistente.textoNoCancelar"))}>
                {t("asistente.noCancelar")}
              </button>
            </div>
          )}
        </div>
      );

    case "cancelada":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="close" aria-hidden />
            {tarjeta.prueba ? t("asistente.canceladaSimulada") : t("asistente.cancelada")}
          </p>
          <p className={styles.mudo}>
            {tarjeta.cita.servicio} · {tarjeta.cita.sede} · {tarjeta.cita.fecha} {tarjeta.cita.hora}
          </p>
        </div>
      );

    case "citas":
      return (
        <div className={styles.tarjeta}>
          <ul className={styles.lista}>
            {tarjeta.citas.map((c) => (
              <li key={c.ref} className={styles.cita}>
                <span className={styles.opcionTexto}>
                  <b>{c.servicio}</b>
                  <span>
                    {c.fecha} · {c.hora} · {c.sede}
                  </span>
                </span>
                {activa && (
                  <button
                    type="button"
                    className={styles.botonMini}
                    onClick={() => enviar(t("asistente.textoCancelarCita", { s: c.servicio, f: c.fecha }), { tipo: "cancelar_cita", ref: c.ref })}
                  >
                    {t("asistente.cancelarCita")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      );

    case "accion":
      return (
        <div className={styles.accion}>
          <span className={styles.botonFalso}>
            {tarjeta.texto}
            <Icon name="chevron" aria-hidden />
          </span>
          <span className={styles.mudo}>
            {t("asistente.abreEnApp", {
              p: PANTALLAS.includes(tarjeta.pantalla) ? t(`asistente.pantallas.${tarjeta.pantalla}`) : tarjeta.pantalla,
            })}
          </span>
        </div>
      );

    case "aviso":
      return <p className={styles.aviso}>{tarjeta.texto}</p>;

    default:
      return null;
  }
}
