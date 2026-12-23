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

   `modo` dice de qué chat es (acciones.ts). Por defecto, el de la
   app, que es también como se ve la transcripción. En el del
   negocio (el dueño o el admin de sede, en el panel):
   · Cada cita de la agenda se puede mover, además de cancelar, y
     el texto que se manda nombra al cliente. Solo las que aún se
     pueden cambiar (sePuedeCambiar): una que ya pasó o ya está
     atendida sale sin botones.
   · Lo que solo sirve en la app no manda nada: el extra sale sin
     botones, las opciones mandan solo el texto y el botón que abre
     una pantalla de la app no sale.
   Las tarjetas que solo manda el negocio (clientes, alta de un
   cliente, cliente creado, cambio de una cita y cita movida) y el
   cliente de cada cita se pintan en los dos modos: así también se
   ven en la transcripción de una conversación del negocio.

   «Ver la reserva» (en la reserva hecha y en la cita movida) sale
   solo con `onVerReserva`, y funciona en cualquier mensaje, no
   solo en el último: no manda nada al chat, abre el detalle de la
   reserva en el panel. Ese detalle no es un diálogo accesible (no
   lleva role="dialog" ni recibe el foco), así que el botón no se
   anuncia como uno.
============================================================ */
import { useId } from "react";
import type { ApiClienteEnTarjeta, ApiTarjetaNegocio } from "@/api/types";
import { useI18n } from "@/i18n";
import Icon from "@/components/ui/Icon";
import { sePuedeCambiar, textoDeCita, textoDeCliente, textoDeVisitas, type AccionTarjeta, type ModoTarjetas } from "./acciones";
import TextoConContactos from "./TextoConContactos";
import styles from "./asistente.module.css";

export type EnviarAccion = (texto: string, accion?: AccionTarjeta) => void;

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

/** Para quién es la cita, o de quién era: «Para Ana López · …678». El
    contacto llega enmascarado del backend y va entero, sin partirse
    entre «…» y «678» (TextoConContactos). */
function Cliente({ cliente, prefijo }: { cliente: ApiClienteEnTarjeta; prefijo?: string }) {
  return (
    <p className={styles.cliente}>
      <Icon name="user" aria-hidden />
      <span className={styles.clienteTexto}>
        {prefijo && `${prefijo} `}
        <b>{cliente.nombre}</b>
        {cliente.contacto && (
          <span className={styles.mudo}>
            {" · "}
            <TextoConContactos texto={cliente.contacto} />
          </span>
        )}
      </span>
    </p>
  );
}

/** Confirmar / Cambiar algo, debajo de una propuesta (una reserva, un
    cambio de cita o un alta). Confirmar manda la propuesta; Cambiar,
    solo el texto. */
function BotonesPropuesta({ propuesta, enviar }: { propuesta: string; enviar: EnviarAccion }) {
  const { t } = useI18n();
  return (
    <div className={styles.botones}>
      <button type="button" className={styles.botonPrincipal} onClick={() => enviar(t("asistente.textoConfirmar"), { tipo: "confirmar", ref: propuesta })}>
        <Icon name="check" aria-hidden />
        {t("asistente.confirmar")}
      </button>
      <button type="button" className={styles.botonSecundario} onClick={() => enviar(t("asistente.textoCambiar"))}>
        {t("asistente.cambiar")}
      </button>
    </div>
  );
}

/** «Ver la reserva»: abre su detalle en el panel (ReservaPopup). Sin
    aria-haspopup="dialog": ese detalle no es un diálogo accesible, y el
    lector de pantalla anunciaría uno que no llega. */
function VerReserva({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.botonSecundario} onClick={onClick}>
      <Icon name="calendar" aria-hidden />
      {texto}
    </button>
  );
}

export default function TarjetaAsistente({
  tarjeta,
  onAccion,
  modo = "app",
  onVerReserva,
}: {
  tarjeta: ApiTarjetaNegocio;
  onAccion?: EnviarAccion;
  /** De qué chat es. Por defecto, el de la app (y la transcripción). */
  modo?: ModoTarjetas;
  /** Abre el detalle de una reserva del panel (con el id de la cita).
      Sin él, no sale «Ver la reserva». */
  onVerReserva?: (citaId: number) => void;
}) {
  const { t, locale } = useI18n();
  /* Para unir cada botón de una cita con lo que dice esa cita */
  const base = useId();
  const activa = !!onAccion;
  const negocio = modo === "negocio";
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
                  /* El chat del negocio no tiene «elegir_opcion»: manda solo el texto */
                  onClick={() => enviar(t("asistente.textoOpcion", { s: o.servicio, l: o.sede }), negocio ? undefined : { tipo: "elegir_opcion", ref: o.ref })}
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
          {/* El negocio no tiene extras: una reserva es un servicio */}
          {activa && !negocio && (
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
          {/* Antes que nada, para quién es: es lo que se confirma */}
          {tarjeta.cliente && <Cliente cliente={tarjeta.cliente} prefijo={t("asistenteNegocio.para")} />}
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
          {activa && <BotonesPropuesta propuesta={tarjeta.propuesta} enviar={enviar} />}
        </div>
      );

    case "confirmada": {
      /* Las citas creadas que se pueden abrir en el panel */
      const creadas = tarjeta.citas.filter((c): c is typeof c & { id: number } => c.id !== null);
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaOk}`}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="check" aria-hidden />
            {tarjeta.prueba ? t("asistente.reservaSimulada") : t("asistente.reservaHecha")}
          </p>
          {tarjeta.cliente && <Cliente cliente={tarjeta.cliente} prefijo={t("asistenteNegocio.para")} />}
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
          {onVerReserva && !tarjeta.prueba && creadas.length > 0 && (
            <div className={styles.botones}>
              {creadas.map((c) => (
                <VerReserva
                  key={c.id}
                  texto={creadas.length > 1 ? t("asistenteNegocio.verReservaHora", { h: c.hora }) : t("asistenteNegocio.verReserva")}
                  onClick={() => onVerReserva(c.id)}
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    case "cancelacion":
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>{t("asistente.cancelarPregunta")}</p>
          {tarjeta.cliente && <Cliente cliente={tarjeta.cliente} prefijo={t("asistenteNegocio.citaDe")} />}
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
          {tarjeta.cliente && <Cliente cliente={tarjeta.cliente} prefijo={t("asistenteNegocio.citaDe")} />}
          <p className={styles.mudo}>
            {tarjeta.cita.servicio} · {tarjeta.cita.sede} · {tarjeta.cita.fecha} {tarjeta.cita.hora}
          </p>
        </div>
      );

    case "citas":
      return (
        <div className={styles.tarjeta}>
          <ul className={styles.lista}>
            {tarjeta.citas.map((c) =>
              negocio ? (
                /* La agenda del negocio: hora, servicio, cliente y
                   profesional; «Mover» y «Cancelar» en cada una que aún
                   se pueda cambiar. Cada botón dice, con
                   aria-describedby, de qué cita es. */
                <li key={c.ref} className={`${styles.cita} ${styles.citaNegocio}`}>
                  <span id={`${base}-${c.ref}`} className={styles.opcionTexto}>
                    <b>
                      {c.hora} · {c.servicio}
                    </b>
                    <span>{[c.cliente?.nombre, c.profesional].filter(Boolean).join(" · ")}</span>
                    <span>
                      {c.fecha} · {c.sede} · {c.estado}
                    </span>
                  </span>
                  {activa && sePuedeCambiar(c) && (
                    <span className={styles.botonesCita}>
                      <button
                        type="button"
                        className={styles.botonMiniNeutro}
                        aria-describedby={`${base}-${c.ref}`}
                        onClick={() => enviar(textoDeCita("mover", c, t), { tipo: "mover_cita", ref: c.ref })}
                      >
                        {t("asistenteNegocio.mover")}
                      </button>
                      <button
                        type="button"
                        className={styles.botonMini}
                        aria-describedby={`${base}-${c.ref}`}
                        onClick={() => enviar(textoDeCita("cancelar", c, t), { tipo: "cancelar_cita", ref: c.ref })}
                      >
                        {t("asistente.cancelarCita")}
                      </button>
                    </span>
                  )}
                </li>
              ) : (
                <li key={c.ref} className={styles.cita}>
                  <span className={styles.opcionTexto}>
                    <b>{c.servicio}</b>
                    <span>
                      {c.fecha} · {c.hora} · {c.sede}
                    </span>
                    {c.cliente && <span>{c.cliente.nombre}</span>}
                  </span>
                  {activa && sePuedeCambiar(c) && (
                    <button
                      type="button"
                      className={styles.botonMini}
                      onClick={() => enviar(t("asistente.textoCancelarCita", { s: c.servicio, f: c.fecha }), { tipo: "cancelar_cita", ref: c.ref })}
                    >
                      {t("asistente.cancelarCita")}
                    </button>
                  )}
                </li>
              )
            )}
          </ul>
        </div>
      );

    case "clientes": {
      const numero = new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES");
      return (
        <div className={styles.tarjeta}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="users" aria-hidden />
            <span>{tarjeta.titulo}</span>
          </p>
          <ul className={styles.lista}>
            {tarjeta.clientes.map((c) => {
              const detalle = [c.contacto, textoDeVisitas(c.visitas, t, (n) => numero.format(n))].filter(Boolean).join(" · ");
              return (
                <li key={c.ref}>
                  <button
                    type="button"
                    className={styles.opcion}
                    disabled={!activa}
                    onClick={() => enviar(textoDeCliente(c), { tipo: "elegir_cliente", ref: c.ref })}
                  >
                    <span className={styles.opcionTexto}>
                      <b>{c.nombre}</b>
                      {detalle && (
                        <span>
                          <TextoConContactos texto={detalle} />
                        </span>
                      )}
                      {/* No es de la cartera: salió buscando su correo o su teléfono completos */}
                      {c.deFuera && <span className={styles.insignia}>{t("asistenteNegocio.deFuera")}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }

    case "alta_cliente":
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaResumen}`}>
          <p className={styles.tarjetaTitulo}>{t("asistenteNegocio.altaTitulo")}</p>
          <p className={styles.cliente}>
            <Icon name="user" aria-hidden />
            <b className={styles.clienteTexto}>{tarjeta.nombre}</b>
          </p>
          <p className={styles.dato}>
            <Icon name="phone" aria-hidden />
            <span className={styles.datoTexto}>{tarjeta.telefono}</span>
          </p>
          <p className={styles.dato}>
            <Icon name="mail" aria-hidden />
            <span className={styles.datoTexto}>{tarjeta.email}</span>
          </p>
          {/* Lo mismo que pide el alta de un cliente en el panel */}
          {tarjeta.aviso && <p className={styles.notaAlta}>{tarjeta.aviso}</p>}
          {activa && <BotonesPropuesta propuesta={tarjeta.propuesta} enviar={enviar} />}
        </div>
      );

    case "cliente_creado":
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaOk}`}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="check" aria-hidden />
            {t("asistenteNegocio.clienteCreado")}
          </p>
          <Cliente cliente={tarjeta.cliente} />
          {tarjeta.texto && <p className={styles.notaAlta}>{tarjeta.texto}</p>}
        </div>
      );

    case "cambio":
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaResumen}`}>
          <p className={styles.tarjetaTitulo}>{t("asistenteNegocio.cambioPregunta")}</p>
          {tarjeta.cliente && <Cliente cliente={tarjeta.cliente} prefijo={t("asistenteNegocio.citaDe")} />}
          <p className={styles.mudo}>
            {tarjeta.servicio} · {tarjeta.sede}
          </p>
          {/* Antes y después con su nombre, no solo con el color */}
          <dl className={styles.cambio}>
            <dt>{t("asistenteNegocio.antes")}</dt>
            <dd className={styles.antes}>
              {tarjeta.antes.fecha} · {tarjeta.antes.hora} · {tarjeta.antes.profesional}
            </dd>
            <dt>{t("asistenteNegocio.despues")}</dt>
            <dd className={styles.despues}>
              {tarjeta.despues.fecha} · {tarjeta.despues.hora} · {tarjeta.despues.profesional}
            </dd>
          </dl>
          {activa && <BotonesPropuesta propuesta={tarjeta.propuesta} enviar={enviar} />}
        </div>
      );

    case "cambiada":
      return (
        <div className={`${styles.tarjeta} ${styles.tarjetaOk}`}>
          <p className={styles.tarjetaTitulo}>
            <Icon name="check" aria-hidden />
            {t("asistenteNegocio.citaMovida")}
          </p>
          {tarjeta.cliente && <Cliente cliente={tarjeta.cliente} prefijo={t("asistenteNegocio.citaDe")} />}
          <p className={styles.mudo}>
            {tarjeta.servicio} · {tarjeta.sede}
          </p>
          <p className={styles.dato}>
            <Icon name="calendar" aria-hidden />
            <span className={styles.datoTexto}>
              {tarjeta.fecha} · {tarjeta.hora} · {tarjeta.profesional}
            </span>
          </p>
          {onVerReserva && (
            <div className={styles.botones}>
              <VerReserva texto={t("asistenteNegocio.verReserva")} onClick={() => onVerReserva(tarjeta.citaId)} />
            </div>
          )}
        </div>
      );

    case "accion":
      /* Abre una pantalla de la app: en el panel del negocio no hay nada que abrir */
      if (negocio) return null;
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
