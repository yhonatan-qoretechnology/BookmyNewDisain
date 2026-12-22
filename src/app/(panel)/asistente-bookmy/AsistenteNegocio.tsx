"use client";
/* ============================================================
   Asistente Bookmy del negocio — dueño y administrador de sede
   ------------------------------------------------------------
   PROVISIONAL: por ahora solo pide el estado (GET
   asistente-bookmy/negocio/estado) y lo enseña: su nombre, con
   qué agenda trabaja (el negocio entero o una sede), el saludo,
   las sugerencias y los mensajes que quedan hoy. Si no está
   disponible, dice por qué. El chat de verdad (reservar, cancelar
   y mover citas y dar de alta clientes, siempre tras una
   confirmación) llega en el siguiente paso.

   «sin_plan» enseña el candado de Pro, como los demás módulos de
   pago. Normalmente el layout ya lo enseña antes de llegar aquí
   (la ruta está en RUTAS_DE_PAGO), pero la sesión puede no saber
   aún que el plan cambió.

   Los textos son del diccionario `asistenteNegocio`
   (i18n/dictionaries/asistente-negocio.es.ts y .en.ts).
============================================================ */
import { useMemo } from "react";
import { AsistenteNegocioApi } from "@/api/modules";
import type { ApiEstadoNegocio, ApiMotivoNegocio } from "@/api/types";
import { useData } from "@/hooks/useData";
import { useI18n } from "@/i18n";
import Panel from "@/components/ui/Panel";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import PlanProLock from "@/components/plan/PlanProLock";
import EsqueletoNegocio from "./EsqueletoNegocio";
import styles from "./asistente-negocio.module.css";

type Motivo = Exclude<ApiMotivoNegocio, null>;

/** No está disponible, o no se pudo cargar: el porqué en su sitio y,
    si sirve de algo, «Reintentar». */
function Aviso({
  titulo,
  texto,
  alerta = false,
  onReintentar,
}: {
  titulo: string;
  texto: string;
  /** Un fallo se anuncia en el acto; un motivo es el contenido de la página. */
  alerta?: boolean;
  onReintentar?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className={styles.pagina}>
      <Panel>
        <div className={styles.aviso} role={alerta ? "alert" : undefined}>
          <Icon name="bot" strokeWidth={1.5} aria-hidden />
          <h2 className={styles.avisoTitulo}>{titulo}</h2>
          <p className={styles.avisoTexto}>{texto}</p>
          {onReintentar && (
            <Button onClick={onReintentar}>
              <Icon name="refresh" /> {t("asistenteNegocio.reintentar")}
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}

export default function AsistenteNegocio() {
  const { t, locale } = useI18n();
  const { data: estado, error, reload } = useData<ApiEstadoNegocio | null>(() => AsistenteNegocioApi.estado(), [], null);
  const numero = useMemo(() => new Intl.NumberFormat(locale === "en" ? "en-GB" : "es-ES"), [locale]);

  if (!estado) {
    if (error) {
      return (
        <Aviso
          titulo={t("asistenteNegocio.falloTitulo")}
          texto={t("asistenteNegocio.falloTexto")}
          alerta
          onReintentar={() => void reload()}
        />
      );
    }
    return <EsqueletoNegocio />;
  }

  if (estado.motivo === "sin_plan") return <PlanProLock modulo="asistente" />;
  if (!estado.disponible || estado.motivo) {
    /* Sin motivo no debería pasar: se dice que no está disponible y ya */
    const motivo: Motivo = estado.motivo ?? "sin_proveedor";
    return (
      <Aviso
        titulo={t(`asistenteNegocio.motivos.${motivo}.titulo`)}
        texto={t(`asistenteNegocio.motivos.${motivo}.texto`)}
      />
    );
  }

  /* «Te quedan 53 mensajes hoy»: el tope por usuario o el del negocio,
     lo que quede antes. Sin un número que se pueda enseñar, nada. */
  const restantes = estado.restantesHoy;
  const textoRestantes =
    typeof restantes !== "number" || !Number.isInteger(restantes) || restantes < 0
      ? null
      : restantes === 0
        ? t("asistenteNegocio.restantesNinguno")
        : t(restantes === 1 ? "asistenteNegocio.restantesUno" : "asistenteNegocio.restantes", { n: numero.format(restantes) });

  /* El dueño trabaja con todas las sedes de su negocio; el admin de
     sede, con la suya. */
  const negocio = estado.negocio;
  const sedes = negocio?.sedes ?? [];
  const textoSedes =
    sedes.length === 0
      ? null
      : sedes.length === 1
        ? t("asistenteNegocio.sede", { sede: sedes[0].nombre })
        : t("asistenteNegocio.sedes", { sedes: sedes.map((s) => s.nombre).join(", ") });

  return (
    <div className={styles.pagina}>
      <Panel>
        <div className={styles.cabecera}>
          <span className={styles.avatar} aria-hidden />
          <div className={styles.identidad}>
            <b>{estado.nombre}</b>
            <span className={styles.lineaEstado}>
              <span className={styles.enLinea}>
                <span className={styles.punto} aria-hidden />
                {t("asistenteNegocio.enLinea")}
              </span>
              {textoRestantes && <span>{textoRestantes}</span>}
            </span>
          </div>
        </div>

        <div className={styles.cuerpo}>
          {negocio && (
            <p className={styles.agenda}>
              {[t("asistenteNegocio.agendaNegocio", { negocio: negocio.nombre }), textoSedes].filter(Boolean).join(" · ")}
            </p>
          )}
          {estado.saludo && <p className={styles.saludo}>{estado.saludo}</p>}
          {estado.sugerencias.length > 0 && (
            <div className={styles.ejemplos}>
              <p>{t("asistenteNegocio.ejemplos")}</p>
              <ul>
                {estado.sugerencias.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <p className={styles.nota}>{t("asistenteNegocio.proximamente")}</p>
        </div>
      </Panel>
    </div>
  );
}
