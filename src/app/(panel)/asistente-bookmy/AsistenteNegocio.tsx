"use client";
/* ============================================================
   Asistente Bookmy del negocio — dueño y administrador de sede
   ------------------------------------------------------------
   Pide el estado (GET asistente-bookmy/negocio/estado) y enseña
   lo que toque (pantallaDelEstado, en components/asistente/
   negocio.ts):
   · El chat (ChatAsistente), si está disponible. Reserva, cancela
     y mueve citas y da de alta clientes DE VERDAD, siempre tras
     confirmar su tarjeta. En la cabecera, el nombre del asistente,
     el negocio (y la sede, para el admin de sede) y los mensajes
     que quedan hoy.
   · El candado de Pro con «sin_plan», como los demás módulos de
     pago. Normalmente el layout ya lo enseña antes de llegar aquí
     (la ruta está en RUTAS_DE_PAGO), pero la sesión puede no saber
     aún que el plan cambió.
   · Si no está disponible por otra cosa, por qué, con «Volver a
     comprobar». Si al volver a comprobar falla, se dice debajo.

   Si con el chat abierto el servidor dice que ya no se puede usar
   (403), el chat lo avisa y aquí se vuelve a pedir el estado, que
   enseña por qué. Si esa lectura falla, el chat ya no sirve y no se
   sabe por qué: se enseña el fallo, con «Reintentar»
   (vistaDeLaPagina, en components/asistente/negocio.ts).

   Los textos son del diccionario `asistenteNegocio`
   (i18n/dictionaries/asistente-negocio.es.ts y .en.ts).
============================================================ */
import { useCallback, useEffect, useRef, useState } from "react";
import { AsistenteNegocioApi } from "@/api/modules";
import type { ApiEstadoNegocio } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useI18n } from "@/i18n";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import PlanProLock from "@/components/plan/PlanProLock";
import { useReservaPopup } from "@/components/reservas/ReservaPopupContext";
import ChatAsistente, { type ApiDelChat } from "@/components/asistente/ChatAsistente";
import { accionDelNegocio } from "@/components/asistente/acciones";
import {
  contextoDelNegocio,
  denegadoTrasLeer,
  idDeReserva,
  vistaDeLaPagina,
  type Denegado,
} from "@/components/asistente/negocio";
import { BookingController } from "@/controllers/BookingController";
import EsqueletoNegocio from "./EsqueletoNegocio";
import styles from "./asistente-negocio.module.css";

/** El chat del negocio. Constante del módulo: el chat la quiere estable.
    Las tarjetas mandan su acción tal cual; aquí se pasa a la del
    negocio (accionDelNegocio).
    Tras cada turno, haya ido bien o no, se limpia la caché de «Nueva
    reserva» (BookingController.invalidateAll), como al reservar,
    cancelar o mover una cita a mano: el asistente puede haber cambiado
    la agenda o los clientes. Si no, durante un minuto «Nueva reserva»
    podría enseñar libre un hueco ya ocupado o no encontrar al cliente
    nuevo. */
const API_NEGOCIO: ApiDelChat = {
  conversacion: () => AsistenteNegocioApi.conversacion(),
  nueva: () => AsistenteNegocioApi.nueva(),
  chat: (texto, conversacionId, accion) =>
    AsistenteNegocioApi.chat(texto, conversacionId, accionDelNegocio(accion)).finally(() =>
      BookingController.invalidateAll()
    ),
};

/** Cuándo se vuelve a pedir el estado tras cambiar el idioma del panel
    (ms): pasado un momento y, por si el guardado del idioma tardó, otra
    vez más tarde. Como en el control del superadmin. */
const RELEER_ESTADO_MS = [1000, 5000];

/** No está disponible, o no se pudo cargar: el porqué en su sitio y,
    si sirve de algo, un botón para volver a pedirlo. */
function Aviso({
  titulo,
  texto,
  alerta = false,
  fallo,
  boton,
  ocupado = false,
  onBoton,
}: {
  titulo: string;
  texto: string;
  /** Un fallo se anuncia en el acto; un motivo es el contenido de la página. */
  alerta?: boolean;
  /** Volver a pedirlo falló: se dice debajo del porqué, y se anuncia */
  fallo?: string | null;
  boton?: string;
  /** Mientras se vuelve a pedir, el botón se apaga */
  ocupado?: boolean;
  onBoton?: () => void;
}) {
  return (
    <div className={styles.pagina}>
      <Panel>
        <div className={styles.aviso} role={alerta ? "alert" : undefined}>
          <Icon name="bot" strokeWidth={1.5} aria-hidden />
          <h2 className={styles.avisoTitulo}>{titulo}</h2>
          <p className={styles.avisoTexto}>{texto}</p>
          {fallo && (
            <p className={styles.falloAlComprobar} role="alert">
              <Icon name="circle-x" aria-hidden />
              {fallo}
            </p>
          )}
          {boton && onBoton && (
            <Button onClick={onBoton} disabled={ocupado} aria-busy={ocupado || undefined}>
              <Icon name="refresh" aria-hidden /> {boton}
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}

export default function AsistenteNegocio() {
  const { t, locale } = useI18n();
  const { open } = useReservaPopup();
  const { data: estado, loading, error, reload } = useData<ApiEstadoNegocio | null>(() => AsistenteNegocioApi.estado(), [], null);

  /* El saludo y las sugerencias llegan del estado en el idioma de la
     cuenta. Al cambiar el idioma del panel, I18nContext lo guarda en la
     cuenta a la vez, sin esperar: el estado pedido enseguida aún saldría
     en el de antes. Por eso se vuelve a pedir pasado un momento. */
  const idiomaDelEstado = useRef(locale);
  useEffect(() => {
    if (locale === idiomaDelEstado.current) return;
    const releer = () => {
      idiomaDelEstado.current = locale;
      void reload();
    };
    const relojes = RELEER_ESTADO_MS.map((ms) => setTimeout(releer, ms));
    return () => relojes.forEach(clearTimeout);
  }, [locale, reload]);

  /* «Ver la reserva»: el detalle de la reserva del panel */
  const verReserva = useCallback((citaId: number) => void open(idDeReserva(citaId)), [open]);
  /* El servidor dijo que ya no se puede usar: el estado dirá por qué.
     Si esa lectura falla, se enseña el fallo (Denegado). */
  const [denegado, setDenegado] = useState<Denegado>(null);
  const sinAcceso = useCallback(() => {
    setDenegado("releyendo");
    void reload();
  }, [reload]);
  /* Al acabar cada lectura del estado, bien o mal */
  useEffect(() => {
    if (!loading) setDenegado((d) => denegadoTrasLeer(d, !!error));
  }, [loading, error]);

  const vista = vistaDeLaPagina({ estado, error, loading, denegado });
  if (vista.que === "esqueleto") return <EsqueletoNegocio />;
  if (vista.que === "fallo") {
    return (
      <Aviso
        titulo={t("asistenteNegocio.falloTitulo")}
        texto={t("asistenteNegocio.falloTexto")}
        alerta
        boton={t("asistenteNegocio.reintentar")}
        ocupado={loading}
        onBoton={() => void reload()}
      />
    );
  }
  if (vista.que === "candado") return <PlanProLock modulo="asistente" />;
  if (vista.que === "aviso") {
    return (
      <Aviso
        titulo={t(`asistenteNegocio.motivos.${vista.motivo}.titulo`)}
        texto={t(`asistenteNegocio.motivos.${vista.motivo}.texto`)}
        fallo={vista.falloAlComprobar ? t("asistenteNegocio.falloComprobar") : null}
        boton={t("asistenteNegocio.comprobar")}
        ocupado={loading}
        onBoton={() => void reload()}
      />
    );
  }
  /* El chat: la vista solo lo da con un estado */
  if (!estado) return <EsqueletoNegocio />;

  return (
    <ChatAsistente
      api={API_NEGOCIO}
      modo="negocio"
      nombre={estado.nombre}
      contexto={contextoDelNegocio(estado, t)}
      saludo={estado.saludo}
      sugerencias={estado.sugerencias}
      restantesIniciales={estado.restantesHoy}
      onVerReserva={verReserva}
      onSinAcceso={sinAcceso}
    />
  );
}
